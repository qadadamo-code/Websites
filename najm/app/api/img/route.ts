import { keywords } from '@/lib/images';

/**
 * Najm image endpoint: /api/img?q=chicken shawarma&w=800&h=600&seed=3
 * Finds a real photo for the keywords (Openverse, then Wikimedia Commons) and redirects to it.
 * The CDN caches each URL for 30 days, so upstream sources are hit once per image.
 */
type Hit = { url: string; w: number; h: number };
const UA = 'najm-image-bot/1.0 (+https://najm.theplanetco.com)';

async function openverse(q: string): Promise<Hit[]> {
  const u = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&page_size=20&mature=false&category=photograph&license_type=commercial`;
  const r = await fetch(u, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(6000) });
  if (!r.ok) return [];
  const j = (await r.json()) as { results?: { url: string; width?: number; height?: number; filetype?: string }[] };
  return (j.results || []).filter((x) => x.url && /^https:/.test(x.url) && (x.width || 0) >= 500 && !/\.(gif|svg)/i.test(x.url)).map((x) => ({ url: x.url, w: x.width || 0, h: x.height || 0 }));
}

async function wikimedia(q: string, w: number): Promise<Hit[]> {
  const u = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q + ' filetype:bitmap')}&gsrnamespace=6&gsrlimit=20&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=${Math.min(1600, w)}&format=json&origin=*`;
  const r = await fetch(u, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(6000) });
  if (!r.ok) return [];
  const j = (await r.json()) as { query?: { pages?: Record<string, { index?: number; imageinfo?: { thumburl?: string; width?: number; height?: number; mime?: string }[] }> } };
  return Object.values(j.query?.pages || {}).sort((a, b) => (a.index || 0) - (b.index || 0))
    .map((p) => p.imageinfo?.[0]).filter((i): i is NonNullable<typeof i> => !!i?.thumburl && /jpeg|png|webp/.test(i.mime || '') && (i.width || 0) >= 500)
    .map((i) => ({ url: i.thumburl as string, w: i.width || 0, h: i.height || 0 }));
}

function placeholder(w: number, h: number, label: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3ede4"/><stop offset="1" stop-color="#e6dccd"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><text x="50%" y="50%" text-anchor="middle" dominant-baseline="middle" font-family="system-ui,sans-serif" font-size="${Math.round(Math.min(w, h) / 14)}" fill="#a8977f">${label.replace(/[<&>]/g, '')}</text></svg>`;
  return new Response(svg, { headers: { 'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=300, s-maxage=3600' } });
}

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const words = keywords(sp.get('q') || '', 5);
  const w = Math.max(200, Math.min(2000, Number(sp.get('w')) || 800));
  const h = Math.max(200, Math.min(2000, Number(sp.get('h')) || 600));
  const seed = Math.abs(Number(sp.get('seed')) || 0);
  if (!words.length) return placeholder(w, h, '');
  const wantWide = w >= h;
  for (let n = Math.min(4, words.length); n >= 1; n--) {
    const q = words.slice(0, n).join(' ');
    for (const src of [() => openverse(q), () => wikimedia(q, w)]) {
      let hits: Hit[] = [];
      try { hits = await src(); } catch { hits = []; }
      if (!hits.length) continue;
      // prefer photos with the same orientation as the slot
      const fit = hits.filter((x) => !x.w || !x.h || (x.w >= x.h) === wantWide);
      const pool = fit.length >= 3 ? fit : hits;
      const pick = pool[seed % pool.length];
      return new Response(null, { status: 302, headers: { location: pick.url, 'cache-control': 'public, max-age=86400, s-maxage=2592000, stale-while-revalidate=604800' } });
    }
  }
  return placeholder(w, h, words.slice(0, 2).join(' '));
}
