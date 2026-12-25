import { sbAnon } from '@/lib/supabase/server';
import { allow, visitorKey } from '@/lib/rateLimit';

/** POST {kind: 'error' | 'vitals' | 'heat', data}: a published site's script errors and speed, sent by visitors' browsers. */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug.toLowerCase();
  const secret = process.env.NAJM_CRON_SECRET;
  if (!secret || !/^[a-z0-9-]{1,60}$/.test(slug)) return new Response(null, { status: 204 });
  const raw = await req.text();
  if (raw.length > 4000) return new Response(null, { status: 413 });
  let b: { kind?: string; data?: Record<string, unknown> } = {};
  try { b = JSON.parse(raw); } catch { return new Response(null, { status: 400 }); }
  if (b.kind !== 'error' && b.kind !== 'vitals' && b.kind !== 'heat') return new Response(null, { status: 400 });
  if (!(await allow('health:' + visitorKey(req), 600, 12)) || !(await allow('health:s:' + slug, 3600, 3000))) return new Response(null, { status: 429 });
  const d = b.data && typeof b.data === 'object' ? b.data : {};
  if (b.kind === 'heat') {
    const pairs = (Array.isArray(d.c) ? d.c : []).slice(0, 40).filter((x): x is [number, number] => Array.isArray(x) && x.length === 2 && x.every((n) => Number.isInteger(n)));
    const path = typeof d.path === 'string' && /^\/[a-z0-9/_.-]{0,119}$/i.test(d.path) ? d.path.toLowerCase() : '/';
    const depth = Number.isInteger(d.d) && (d.d as number) >= 0 && (d.d as number) <= 100 ? (d.d as number) : null;
    await sbAnon().rpc('najm_heat_save', { p_secret: secret, p_slug: slug, p_path: path, p_mobile: d.m === 1, p_clicks: pairs, p_depth: depth });
    return new Response(null, { status: 204 });
  }
  const clean = b.kind === 'error'
    ? { msg: String(d.msg || '').replace(/\s+/g, ' ').slice(0, 300), src: String(d.src || '').replace(/[?#].*$/, '').slice(0, 300) }
    : { lcp: num(d.lcp), cls: num(d.cls, 3), inp: num(d.inp), ttfb: num(d.ttfb), m: d.m === 1 || d.m === '1' ? '1' : '0' };
  await sbAnon().rpc('najm_health_save', { p_secret: secret, p_slug: slug, p_kind: b.kind, p_data: clean });
  return new Response(null, { status: 204 });
}
function num(v: unknown, digits = 0) { const n = Number(v); return Number.isFinite(n) && n >= 0 ? Number(n.toFixed(digits)) : null; }
