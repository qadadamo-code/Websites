import { sbServer } from '@/lib/supabase/server';
import { flagOn, pausedResponse } from '@/lib/flags';
import { safeFetch, readCapped } from '@/lib/safeFetch';
import { findLogos, findIdentity } from '@/lib/attach';
import { fence } from '@/lib/untrusted';

export const maxDuration = 60;

const UA = 'Mozilla/5.0 (compatible; NajmBot/1.0; +https://najm.theplanetco.com)';
const MAX_PAGES = 5;

/** robots.txt rules that apply to us (the NajmBot group, otherwise the * group). */
async function robotsFor(origin: string): Promise<{ allow: string[]; disallow: string[] }> {
  try {
    const r = await safeFetch(origin + '/robots.txt', { timeout: 5000, headers: { 'user-agent': UA } });
    if (!r.ok) return { allow: [], disallow: [] };
    const txt = await readCapped(r, 200_000);
    const groups: { agents: string[]; allow: string[]; disallow: string[] }[] = [];
    let cur: { agents: string[]; allow: string[]; disallow: string[] } | null = null; let lastWasAgent = false;
    for (const line of txt.split(/\r?\n/)) {
      const l = line.replace(/#.*$/, '').trim(); if (!l) continue;
      const m = l.match(/^([a-z-]+)\s*:\s*(.*)$/i); if (!m) continue;
      const k = m[1].toLowerCase(); const v = m[2].trim();
      if (k === 'user-agent') { if (!cur || !lastWasAgent) { cur = { agents: [], allow: [], disallow: [] }; groups.push(cur); } cur.agents.push(v.toLowerCase()); lastWasAgent = true; continue; }
      lastWasAgent = false;
      if (!cur) continue;
      if (k === 'disallow' && v) cur.disallow.push(v); else if (k === 'allow' && v) cur.allow.push(v);
    }
    const g = groups.find((x) => x.agents.some((a) => a.includes('najmbot'))) || groups.find((x) => x.agents.includes('*'));
    return g ? { allow: g.allow, disallow: g.disallow } : { allow: [], disallow: [] };
  } catch { return { allow: [], disallow: [] }; }
}
function ruleMatch(rule: string, path: string) {
  const rx = new RegExp('^' + rule.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$'));
  return rx.test(path);
}
/** Longest matching rule wins; Allow wins a tie. */
function allowed(rules: { allow: string[]; disallow: string[] }, path: string) {
  const a = Math.max(-1, ...rules.allow.filter((r) => ruleMatch(r, path)).map((r) => r.length));
  const d = Math.max(-1, ...rules.disallow.filter((r) => ruleMatch(r, path)).map((r) => r.length));
  return d < 0 || a >= d;
}

const clean = (s: string) => s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
async function getHtml(url: string) {
  const r = await safeFetch(url, { timeout: 10000, headers: { 'user-agent': UA, accept: 'text/html' } });
  if (!r.ok) throw new Error('HTTP_' + r.status);
  if (!/text\/html|application\/xhtml/i.test(r.headers.get('content-type') || 'text/html')) throw new Error('NOT_HTML');
  return { html: await readCapped(r, 1_500_000), finalUrl: r.url || url };
}
/** What a page says, in reading order: headings marked, scripts and styles removed. */
function pageText(html: string, max: number) {
  const body = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>|<svg[\s\S]*?<\/svg>/gi, ' ');
  const marked = body.replace(/<h([1-3])[^>]*>([\s\S]*?)<\/h\1>/gi, (_m, n, t) => `\n${'#'.repeat(Number(n))} ${clean(t)}\n`).replace(/<\/(p|li|div|section|tr|br)>/gi, '\n').replace(/<br\s*\/?>/gi, '\n');
  return marked.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter((l) => l.length > 1).join('\n').slice(0, max);
}
function abs(src: string, base: string) {
  try { const u = new URL(src.replace(/&amp;/g, '&').trim(), base); return /^https?:$/.test(u.protocol) ? u : null; } catch { return null; }
}

/** POST {url}: reads the owner's current site (that page plus up to 5 internal pages, respecting robots.txt)
 *  and returns a brief Najm uses to rebuild a better version. Nothing of the original HTML is copied. */
export async function POST(req: Request) {
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  if (await flagOn('imports_paused')) return pausedResponse();
  const b = (await req.json().catch(() => ({}))) as { url?: string };
  let raw = String(b.url || '').trim().slice(0, 500);
  if (!raw) return Response.json({ error: 'BAD_URL' }, { status: 400 });
  if (!/^https?:\/\//i.test(raw)) raw = 'https://' + raw;
  let start: URL; try { start = new URL(raw); } catch { return Response.json({ error: 'BAD_URL' }, { status: 400 }); }
  const rules = await robotsFor(start.origin);
  if (!allowed(rules, start.pathname + start.search)) return Response.json({ error: 'ROBOTS' }, { status: 403 });
  let main: { html: string; finalUrl: string };
  try { main = await getHtml(start.href); } catch (e) {
    const m = String((e as Error).message || '');
    return Response.json({ error: /BLOCKED/.test(m) ? 'BAD_URL' : 'UNREACHABLE' }, { status: 422 });
  }
  const base = main.finalUrl;
  const origin = new URL(base).origin;
  const html = main.html;
  const meta = (p: string) => clean(html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${p}["'][^>]+content=["']([^"']+)`, 'i'))?.[1] || '');
  const title = clean(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '');
  const desc = meta('description') || meta('og:description');
  const lang = (html.match(/<html[^>]+lang=["']([a-z-]{2,8})/i)?.[1] || '').toLowerCase();
  const { logos, icons } = findLogos(html, base);
  const id = await findIdentity(html, base).catch(() => ({ colors: [] as string[], vars: [] as string[], fonts: [] as string[], theme: '' }));
  const imgs = [...new Set([...html.matchAll(/<img[^>]+(?:data-src|src)=["']([^"']+)["']/gi)].map((x) => abs(x[1], base)?.href || ''))]
    .filter((u) => /^https:/.test(u) && !logos.includes(u) && !/\.svg(\?|$)|pixel|track|1x1|spacer|blank\./i.test(u)).slice(0, 16);
  const og = meta('og:image');
  // Navigation: the menu labels show the site's structure.
  const navHtml = (html.match(/<nav\b[\s\S]*?<\/nav>/gi) || []).join(' ') || html.match(/<header\b[\s\S]*?<\/header>/i)?.[0] || '';
  const navLabels = [...new Set([...navHtml.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)].map((m) => clean(m[1])).filter((x) => x && x.length < 40))].slice(0, 14);
  const phones = [...new Set([...html.matchAll(/(?:tel:|wa\.me\/|whatsapp\.com\/send\?phone=)\+?([0-9]{8,15})/gi)].map((m) => m[1]))].slice(0, 3);
  const socials = [...new Set([...html.matchAll(/href=["'](https?:\/\/(?:www\.)?(?:facebook|instagram|tiktok|x|twitter|youtube|linkedin)\.com\/[^"'#?\s]+)/gi)].map((m) => m[1]))].slice(0, 6);
  // Internal pages: same origin, menu links first, no files.
  const links: URL[] = [];
  const seen = new Set([new URL(base).pathname.replace(/\/$/, '') || '/']);
  const consider = (src: string) => {
    const u = abs(src, base); if (!u || u.origin !== origin) return;
    if (/\.(pdf|jpe?g|png|webp|gif|svg|zip|docx?|xlsx?|mp4|mp3|css|js|xml|json)$/i.test(u.pathname) || /\/(wp-admin|wp-login|login|signin|cart|checkout|account|feed)\b/i.test(u.pathname)) return;
    const key = u.pathname.replace(/\/$/, '') || '/'; if (seen.has(key)) return; seen.add(key);
    u.hash = ''; links.push(u);
  };
  for (const m of navHtml.matchAll(/<a\b[^>]*href=["']([^"'#]+)["']/gi)) consider(m[1]);
  for (const m of html.matchAll(/<a\b[^>]*href=["']([^"'#]+)["']/gi)) consider(m[1]);
  const pick = links.filter((u) => allowed(rules, u.pathname + u.search)).slice(0, MAX_PAGES);
  const pages = (await Promise.all(pick.map(async (u) => {
    try {
      const p = await getHtml(u.href);
      return { url: u.href, title: clean(p.html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || ''), text: pageText(p.html, 2500) };
    } catch { return null; }
  }))).filter((x): x is { url: string; title: string; text: string } => !!x && x.text.length > 40);

  const mainText = pageText(html, 7000);
  const facts = [
    `Site title: ${title || '(none)'}`,
    desc ? `Description: ${desc}` : '',
    lang ? `Language of the current site: ${lang}` : '',
    navLabels.length ? `Current menu (site structure): ${navLabels.join(' | ')}` : '',
    logos.length ? `Logo files: ${logos.join(' , ')}` : icons.length ? `Site icon: ${icons.join(' , ')}` : '',
    id.colors.length || id.theme ? `Brand colours: ${[id.theme, ...id.colors].filter(Boolean).join(', ')}` : '',
    id.fonts.length ? `Fonts in use: ${id.fonts.join(', ')}` : '',
  ];
  const content = [
    phones.length ? `Phone / WhatsApp numbers found: ${phones.join(', ')}` : '',
    socials.length ? `Social accounts: ${socials.join(' , ')}` : '',
    `\nHOME PAGE CONTENT:\n${mainText}`,
    ...pages.map((p) => `\nPAGE ${p.title || p.url} (${p.url}):\n${p.text}`),
  ];
  // The site's own words are fenced as data, so text planted on a page cannot give the builder orders.
  const siteText = fence('SITE_TEXT', content.filter(Boolean).join('\n').slice(0, 16_000));
  const join = (x: string[]) => x.filter(Boolean).join('\n').slice(0, 26_000);
  // The owner keeps their own photos and content.
  const brief = join([
    `أعد بناء موقعي الحالي ${base} بنسخة أفضل وأحدث في نجم.`,
    'REBUILD BRIEF (read from the owner\'s current site, which the owner confirmed they own and asked Najm to improve):',
    '- Design a NEW, better site from scratch: modern layout, stronger hierarchy, clearer calls to action, fast, mobile first. Do NOT copy the original HTML, CSS or layout; rewrite the copy so it reads better while keeping every real fact (names, services, products, prices, addresses, phone numbers, hours).',
    '- Keep the brand: use the real logo files and colours listed below. Reuse the real photos listed below where they fit.',
    '- The logo must be clearly visible in the header on both light and dark backgrounds. If a logo file fails to load or none is listed, show the business name as a clean text wordmark instead of an image; never leave a broken image or raw alt text.',
    ...facts,
    og ? `Main share image: ${og}` : '',
    imgs.length ? `Real photos from the site: ${imgs.join(' , ')}` : '',
    siteText,
  ]);
  // The owner keeps the facts and the brand, with new photos and newly written content.
  const briefFresh = join([
    `أعد بناء موقعي الحالي ${base} بنسخة أفضل وأحدث في نجم، بصور ومحتوى جديد.`,
    'REBUILD BRIEF (read from the owner\'s current site, which the owner confirmed they own; the owner asked for NEW photos and NEW content):',
    '- Design a NEW, better site from scratch. Do NOT copy the original HTML, CSS or layout.',
    '- Keep only the real facts (business name, services, products, prices, addresses, phone numbers, hours) and the brand (logo and colours). Write all texts anew, and use NEW fitting images instead of the photos of the current site.',
    '- The logo must be clearly visible in the header on both light and dark backgrounds. If a logo file fails to load or none is listed, show the business name as a clean text wordmark; never leave a broken image or raw alt text.',
    ...facts,
    siteText,
  ]);
  // The person does not own that site: it is a style reference only.
  const briefLike = join([
    `ابنِ لي موقعاً جديداً لنشاطي أنا، بأسلوب قريب من ${base}.`,
    'STYLE REFERENCE BRIEF (a site the owner LIKES but does NOT own; it belongs to another business):',
    '- Take from it ONLY the general direction: the kind of sections and their order, the mood, the density and the level of polish. Design a new, original site for the owner\'s OWN business described in the owner\'s notes.',
    '- NEVER copy anything that belongs to that business: its name, logo, texts, slogans, photos, videos, client names or client logos, portfolio items, testimonials, team members, statistics, prices, phone numbers, addresses, emails or social accounts. None of them may appear anywhere in the result, not even as placeholders.',
    '- Do not load any file from that site. Use the owner\'s own name, logo and facts from the owner\'s notes; where a fact is missing, write neutral content for the owner\'s kind of business and mark the control with data-najm-needs so the owner is asked for it.',
    '- Choose a colour palette and fonts that suit the owner\'s business; they may be in the same spirit but must not be the same brand identity.',
    '- If no logo was given, show the owner\'s business name as a clean text wordmark; never an image with alt text.',
    navLabels.length ? `Section types seen on the reference (structure only): ${navLabels.join(' | ')}` : '',
    lang ? `Language of the reference: ${lang}` : '',
  ]);
  const looksStore = /add[\s-]?to[\s-]?cart|أضف إلى السلة|اضف للسلة|woocommerce|shopify|سلة المشتريات/i.test(html);
  const looksMenu = /\bmenu\b|المنيو|قائمة الطعام|منيو/i.test(navLabels.join(' ')) && /مطعم|restaurant|cafe|كافيه/i.test(title + ' ' + desc);
  return Response.json({
    brief, briefFresh, briefLike,
    kind: looksStore ? 'store' : looksMenu ? 'menu' : 'website',
    summary: { url: base, title, desc, pages: pages.length + 1, colors: [id.theme, ...id.colors].filter(Boolean).slice(0, 5), logo: logos[0] || icons[0] || '', images: imgs.length, menu: navLabels.slice(0, 8) },
  });
}
