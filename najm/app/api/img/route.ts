import { keywords } from '@/lib/images';
import { genImage, signImg } from '@/lib/genimg';

export const maxDuration = 60;

/**
 * Najm image endpoint: /api/img?q=chicken shawarma&w=800&h=600&seed=3
 * Finds a real photo for the keywords (Openverse, then Wikimedia Commons) and redirects to it.
 * The CDN caches each URL for 30 days, so upstream sources are hit once per image.
 */
type Hit = { url: string; w: number; h: number; text: string };
const UA = 'najm-image-bot/1.0 (+https://najm.theplanetco.com)';

async function openverse(q: string): Promise<Hit[]> {
  const u = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&page_size=20&mature=false&category=photograph&license_type=commercial`;
  const r = await fetch(u, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(6000) });
  if (!r.ok) return [];
  const j = (await r.json()) as { results?: { url: string; width?: number; height?: number; title?: string; tags?: { name: string }[] }[] };
  return (j.results || []).filter((x) => x.url && /^https:/.test(x.url) && (x.width || 0) >= 640 && !/\.(gif|svg)/i.test(x.url))
    .map((x) => ({ url: x.url, w: x.width || 0, h: x.height || 0, text: ((x.title || '') + ' ' + (x.tags || []).map((g) => g.name).join(' ')).toLowerCase() }));
}

async function wikimedia(q: string, w: number): Promise<Hit[]> {
  const u = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q + ' filetype:bitmap')}&gsrnamespace=6&gsrlimit=20&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=${Math.min(1600, w)}&format=json&origin=*`;
  const r = await fetch(u, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(6000) });
  if (!r.ok) return [];
  const j = (await r.json()) as { query?: { pages?: Record<string, { index?: number; title?: string; imageinfo?: { thumburl?: string; width?: number; height?: number; mime?: string }[] }> } };
  return Object.values(j.query?.pages || {}).sort((a, b) => (a.index || 0) - (b.index || 0))
    .filter((p) => !!p.imageinfo?.[0]?.thumburl && /jpeg|webp/.test(p.imageinfo[0].mime || '') && (p.imageinfo[0].width || 0) >= 640 && !/(logo|map|flag|diagram|icon|stamp|poster|sign|menu)/i.test(p.title || ''))
    .map((p) => ({ url: p.imageinfo![0].thumburl as string, w: p.imageinfo![0].width || 0, h: p.imageinfo![0].height || 0, text: (p.title || '').toLowerCase().replace(/[_-]/g, ' ') }));
}

function placeholder(w: number, h: number, label: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3ede4"/><stop offset="1" stop-color="#e6dccd"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><text x="50%" y="50%" text-anchor="middle" dominant-baseline="middle" font-family="system-ui,sans-serif" font-size="${Math.round(Math.min(w, h) / 14)}" fill="#a8977f">${label.replace(/[<&>]/g, '')}</text></svg>`;
  return new Response(svg, { headers: { 'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=300, s-maxage=3600' } });
}

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const desc = (sp.get('p') || '').trim();
  const words = keywords(desc || sp.get('q') || '', 5);
  const w = Math.max(200, Math.min(2000, Number(sp.get('w')) || 800));
  const h = Math.max(200, Math.min(2000, Number(sp.get('h')) || 600));
  const seed = Math.abs(Number(sp.get('seed')) || 0);
  if (!words.length && !desc) return placeholder(w, h, '');
  // AI photo made for exactly this item (sites built before the save step, or images added by hand).
  if (desc && sp.get('sig') && sp.get('sig') === signImg(desc, Number(sp.get('w')) || 800, Number(sp.get('h')) || 600, seed || 1)) {
    try {
      const img = await genImage(desc, w, h, seed || 1, 45_000);
      return new Response(Buffer.from(img.bytes), { headers: { 'content-type': img.type, 'x-najm-img': 'ai', 'cache-control': 'public, max-age=31536000, s-maxage=31536000, immutable' } });
    } catch (e) { console.error('najm img ai failed', String((e as Error)?.message || e).slice(0, 300)); }
  } else if (desc) {
    // still being built: a calm placeholder while the real photo is generated (never a wrong stock photo)
    return placeholder(w, h, '');
  }
  const wantWide = w >= h;
  // candidate queries: full phrase, then shorter windows (adjectives usually come first, the dish name later)
  const w4 = words.slice(0, 4), cands: string[][] = [];
  for (let size = w4.length; size >= 1; size--) for (let start = w4.length - size; start >= 0; start--) cands.push(w4.slice(start, start + size));
  for (const qw of cands.slice(0, 8)) {
    const q = qw.join(' ');
    for (const src of [() => openverse(q), () => wikimedia(q, w)]) {
      let hits: Hit[] = [];
      try { hits = await src(); } catch { hits = []; }
      if (!hits.length) continue;
      // relevance first: every keyword of this query should appear in the photo's title/tags
      const score = (x: Hit) => qw.filter((w) => x.text.includes(w)).length * 10 + ((x.w >= x.h) === wantWide ? 3 : 0) + Math.min(3, x.w / 1000);
      const relevant = hits.filter((x) => qw.every((w) => x.text.includes(w)));
      if (!relevant.length) continue;
      const pool = relevant.sort((a, b) => score(b) - score(a)).slice(0, 8);
      const pick = pool[seed % pool.length];
      return new Response(null, { status: 302, headers: { location: pick.url, 'cache-control': 'public, max-age=86400, s-maxage=2592000, stale-while-revalidate=604800' } });
    }
  }
  return placeholder(w, h, words.slice(0, 2).join(' '));
}
