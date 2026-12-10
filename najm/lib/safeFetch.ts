import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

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

export async function safeFetch(raw: string, init: { timeout?: number; headers?: Record<string, string>; maxRedirects?: number } = {}): Promise<Response> {
  let url = raw;
  const signal = AbortSignal.timeout(init.timeout ?? 12000);
  for (let hop = 0; hop <= (init.maxRedirects ?? 4); hop++) {
    const u = await assertPublicUrl(url);
    const r = await fetch(u, { redirect: 'manual', signal, headers: init.headers, cache: 'no-store' });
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
