import { lookup } from 'node:dns/promises';
import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import { isIP } from 'node:net';
import { Readable } from 'node:stream';

// Server-side fetch for URLs that came from a user (links in the chat, files found on their page).
// Blocks internal and cloud-metadata addresses, checks every redirect hop, limits size and time.

function privateIp(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
  }
  if (v === 6) {
    const x = ip.toLowerCase();
    if (x === '::' || x === '::1') return true;
    const m = x.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/); if (m) return privateIp(m[1]);
    if (x.startsWith('::ffff:')) return true;
    return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(x) || x.startsWith('64:ff9b:') || x.startsWith('2002:');
  }
  return true;
}

/** Throws unless the URL is plain public http(s) on a default port and its host resolves only to public addresses. */
export async function assertPublicUrl(raw: string): Promise<URL> {
  const u = new URL(raw);
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error('BLOCKED_SCHEME');
  if (u.username || u.password) throw new Error('BLOCKED_CREDENTIALS');
  if (u.port && !['80', '443'].includes(u.port)) throw new Error('BLOCKED_PORT');
  const host = u.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!host || host === 'localhost' || /\.(local|internal|localhost|lan|home|corp|intranet)$/.test(host) || host === 'metadata.google.internal') throw new Error('BLOCKED_HOST');
  if (isIP(host)) { if (privateIp(host)) throw new Error('BLOCKED_IP'); return u; }
  if (!host.includes('.') || /^[0-9.]+$/.test(host) || /^0x/i.test(host)) throw new Error('BLOCKED_HOST');
  const addrs = await lookup(host, { all: true, verbatim: true });
  if (!addrs.length || addrs.some((a) => privateIp(a.address))) throw new Error('BLOCKED_IP');
  return u;
}

/**
 * The connection itself re-checks every address it is about to use, so a host that answered with a public address
 * for the check above cannot switch to an internal one for the real request (DNS rebinding).
 */
function guardedLookup(hostname: string, options: dns.LookupOptions, cb: (err: NodeJS.ErrnoException | null, address?: string | dns.LookupAddress[], family?: number) => void) {
  dns.lookup(hostname, { ...options, all: true }, (err, list) => {
    if (err) return cb(err);
    const addrs = list as unknown as dns.LookupAddress[];
    if (!addrs.length || addrs.some((a) => privateIp(a.address))) return cb(Object.assign(new Error('BLOCKED_IP'), { code: 'EBLOCKED' }));
    if (options && (options as { all?: boolean }).all) return cb(null, addrs);
    cb(null, addrs[0].address, addrs[0].family);
  });
}

/** A fetch whose connection only goes to public addresses. Redirects are never followed here. */
export function pinnedFetch(u: URL, init: { method?: string; headers?: Record<string, string>; body?: string; signal?: AbortSignal } = {}): Promise<Response> {
  return new Promise((resolve, reject) => {
    const mod = u.protocol === 'https:' ? https : http;
    const req = mod.request(u, { method: init.method || 'GET', headers: init.headers, signal: init.signal, lookup: guardedLookup as unknown as typeof dns.lookup }, (res) => {
      const h = new Headers();
      for (const [k, v] of Object.entries(res.headers)) { if (Array.isArray(v)) v.forEach((x) => h.append(k, x)); else if (v != null) h.set(k, String(v)); }
      const status = res.statusCode || 502;
      const empty = status === 204 || status === 304 || (init.method || 'GET') === 'HEAD';
      if (empty) res.resume();
      resolve(new Response(empty ? null : (Readable.toWeb(res) as unknown as ReadableStream), { status: status >= 200 && status <= 599 ? status : 502, headers: h }));
    });
    req.on('error', (e) => reject(/BLOCKED/.test(String((e as Error).message)) ? new Error('BLOCKED_IP') : e));
    if (init.body) req.write(init.body);
    req.end();
  });
}

export async function safeFetch(raw: string, init: { timeout?: number; headers?: Record<string, string>; maxRedirects?: number } = {}): Promise<Response> {
  let url = raw;
  const signal = AbortSignal.timeout(init.timeout ?? 12000);
  for (let hop = 0; hop <= (init.maxRedirects ?? 4); hop++) {
    const u = await assertPublicUrl(url);
    const r = await pinnedFetch(u, { signal, headers: init.headers });
    if (r.status >= 300 && r.status < 400 && r.headers.get('location')) {
      try { await r.body?.cancel(); } catch { /* ignore */ }
      url = new URL(r.headers.get('location')!, u).href;
      continue;
    }
    return r;
  }
  throw new Error('TOO_MANY_REDIRECTS');
}

/** Reads at most `max` bytes of a text response, so a huge or endless body cannot exhaust memory. */
export async function readCapped(r: Response, max: number): Promise<string> {
  const reader = r.body?.getReader(); if (!reader) return '';
  const chunks: Uint8Array[] = []; let n = 0;
  while (n < max) { const { done, value } = await reader.read(); if (done || !value) break; chunks.push(value); n += value.length; }
  try { await reader.cancel(); } catch { /* ignore */ }
  return new TextDecoder().decode(Buffer.concat(chunks).subarray(0, max));
}
