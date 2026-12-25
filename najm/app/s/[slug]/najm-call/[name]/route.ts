import { visitorKey, allowStrict } from '@/lib/rateLimit';
import { secretUse, targetUrl, withKey, type Method } from '@/lib/secrets';
import { assertPublicUrl, pinnedFetch, readCapped } from '@/lib/safeFetch';

export const dynamic = 'force-dynamic';
export const maxDuration = 20;

const MAX_IN = 50_000, MAX_OUT = 1_000_000;

/**
 * POST {path, method, query, body}: the published site calls an outside service with one of the owner's secrets.
 * The key is added here and never reaches the browser; the call goes only under the address the owner set, only with
 * the methods the owner allowed, and only for secrets the owner opened to the site. Rate limited per visitor and per secret.
 */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string; name: string }> }) {
  const { slug: rawSlug, name: rawName } = await params;
  const slug = rawSlug.toLowerCase(), name = rawName.toUpperCase();
  if (!/^[a-z0-9-]{2,64}$/.test(slug)) return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
  const raw = await req.text();
  if (raw.length > MAX_IN) return Response.json({ error: 'TOO_LARGE' }, { status: 413 });
  let b: { path?: string; method?: string; query?: Record<string, unknown>; body?: unknown };
  try { b = JSON.parse(raw || '{}'); } catch { return Response.json({ error: 'BAD_INPUT' }, { status: 400 }); }
  const vk = visitorKey(req);
  if (!(await allowStrict('scall:v:' + slug + ':' + vk, 60, 30))) return Response.json({ error: 'RATE' }, { status: 429 });
  if (!(await allowStrict('scall:s:' + slug + ':' + name, 3600, 3000))) return Response.json({ error: 'RATE' }, { status: 429 });
  const sx = await secretUse({ slug }, name);
  if (!sx) return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
  const method = String(b.method || 'GET').toUpperCase() as Method;
  if (!sx.methods.includes(method)) return Response.json({ error: 'METHOD_NOT_ALLOWED' }, { status: 405 });
  const u = targetUrl(sx.base_url, String(b.path || ''), b.query && typeof b.query === 'object' ? b.query : undefined);
  if (!u) return Response.json({ error: 'BAD_PATH' }, { status: 400 });
  const headers: Record<string, string> = { 'user-agent': 'Najm-Site/1.0 (+' + slug + ')', accept: 'application/json, text/plain, */*' };
  let body: string | undefined;
  if (method !== 'GET' && method !== 'DELETE' && b.body !== undefined) {
    body = typeof b.body === 'string' ? b.body : JSON.stringify(b.body);
    headers['content-type'] = typeof b.body === 'string' ? 'text/plain; charset=utf-8' : 'application/json';
    headers['content-length'] = String(Buffer.byteLength(body));
  }
  withKey(sx, u, headers);
  try {
    await assertPublicUrl(u.href);
    const r = await pinnedFetch(u, { method, headers, body, signal: AbortSignal.timeout(15000) });
    if (r.status >= 300 && r.status < 400) { try { await r.body?.cancel(); } catch { /* ignore */ } return Response.json({ error: 'REDIRECT_NOT_FOLLOWED', status: r.status }, { status: 502 }); }
    const type = (r.headers.get('content-type') || '').toLowerCase();
    const text = await readCapped(r, MAX_OUT);
    // The service might echo the key back (some error pages do); it never reaches the page.
    const safe = sx.value.length >= 6 ? text.split(sx.value).join('[hidden]') : text;
    const json = /json/.test(type);
    return new Response(safe, { status: r.status, headers: { 'content-type': json ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
  } catch (e) {
    return Response.json({ error: /BLOCKED/.test(String((e as Error).message)) ? 'BLOCKED' : 'UNREACHABLE' }, { status: 502 });
  }
}
