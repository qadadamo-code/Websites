import { safeFetch, readCapped } from './safeFetch';

// Reads a business's public profile from its social media links: name, bio, logo (profile picture), cover,
// contact details and a few recent post images. Each platform is read in the way it allows:
// - official APIs where the platform requires them (Instagram and Facebook through Meta's Graph API,
//   YouTube through the Data API when a key is set, TikTok through its public oEmbed endpoint);
// - otherwise the public page's share tags (Open Graph and JSON-LD), and only when robots.txt allows it.
// Platforms that forbid automated reading and offer no usable API (X, LinkedIn) are reported as such, so the
// client can upload the logo and paste the bio instead.

export type Platform = 'instagram' | 'facebook' | 'tiktok' | 'youtube' | 'x' | 'linkedin' | 'telegram' | 'snapchat' | 'threads' | 'pinterest' | 'behance' | 'linktree' | 'whatsapp' | 'website';
export type Status = 'ok' | 'partial' | 'needs_key' | 'unsupported' | 'blocked' | 'failed';
export type Post = { image: string; caption: string };
export type Profile = {
  platform: Platform; url: string; handle: string; status: Status; via: string;
  name: string; bio: string; avatar: string; cover: string; website: string; phone: string; email: string; address: string; category: string;
  followers: number; posts: Post[]; links: string[];
};

const UA = 'Mozilla/5.0 (compatible; NajmBot/1.0; +https://najm.theplanetco.com)';
const GRAPH = 'https://graph.facebook.com/v21.0';

const HOSTS: [RegExp, Platform][] = [
  [/(^|\.)instagram\.com$/, 'instagram'], [/(^|\.)(facebook|fb)\.com$|(^|\.)fb\.me$/, 'facebook'], [/(^|\.)tiktok\.com$/, 'tiktok'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'youtube'], [/(^|\.)(x|twitter)\.com$/, 'x'], [/(^|\.)linkedin\.com$/, 'linkedin'],
  [/(^|\.)(t\.me|telegram\.me)$/, 'telegram'], [/(^|\.)snapchat\.com$/, 'snapchat'], [/(^|\.)threads\.(net|com)$/, 'threads'],
  [/(^|\.)pinterest\.[a-z.]+$/, 'pinterest'], [/(^|\.)behance\.net$/, 'behance'], [/(^|\.)(linktr\.ee|linktree\.com)$/, 'linktree'],
  [/(^|\.)(wa\.me|whatsapp\.com)$/, 'whatsapp'],
];

/** Turns what the client typed (a link, a bare domain, or @handle with a platform word) into a platform and a clean link. */
export function parseLink(raw: string): { platform: Platform; url: string; handle: string } | null {
  let s = String(raw || '').trim().slice(0, 400);
  if (!s) return null;
  if (/^@?[a-z0-9._]{2,30}$/i.test(s) && !s.includes('.')) s = 'https://www.instagram.com/' + s.replace(/^@/, '');
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  let u: URL; try { u = new URL(s); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) return null;
  u.protocol = 'https:'; u.hash = '';
  const host = u.hostname.toLowerCase().replace(/^m\./, 'www.');
  const platform = HOSTS.find(([re]) => re.test(host.replace(/^www\./, '')))?.[1] || 'website';
  const seg = u.pathname.split('/').filter(Boolean);
  let handle = '';
  if (platform === 'youtube') handle = seg[0]?.startsWith('@') ? seg[0] : seg[0] === 'channel' || seg[0] === 'c' || seg[0] === 'user' ? seg.slice(0, 2).join('/') : '';
  else if (platform === 'tiktok' || platform === 'threads') handle = (seg[0] || '').replace(/^@/, '');
  else if (platform === 'facebook') handle = seg[0] === 'profile.php' ? (u.searchParams.get('id') || '') : seg[0] === 'pages' ? (seg[2] || seg[1] || '') : (seg[0] || '');
  else if (platform === 'linkedin') handle = seg.slice(0, 2).join('/');
  else if (platform === 'whatsapp') handle = (seg[0] || u.searchParams.get('phone') || '').replace(/\D/g, '');
  else if (platform !== 'website') handle = (seg[0] === 'add' ? seg[1] : seg[0]) || '';
  handle = handle.slice(0, 80);
  if (platform !== 'website' && platform !== 'whatsapp' && !handle) return null;
  if (platform === 'instagram' && /^(p|reel|reels|stories|explore)$/.test(handle)) return null;
  // the profile itself, never a single post, so every link points at the account
  const url = platform === 'website' ? u.href
    : platform === 'instagram' ? `https://www.instagram.com/${handle}/`
    : platform === 'tiktok' ? `https://www.tiktok.com/@${handle}`
    : platform === 'youtube' ? `https://www.youtube.com/${handle}`
    : platform === 'threads' ? `https://www.threads.net/@${handle}`
    : platform === 'whatsapp' ? `https://wa.me/${handle}`
    : platform === 'facebook' && /^\d+$/.test(handle) ? `https://www.facebook.com/profile.php?id=${handle}`
    : `https://${host}/${platform === 'linkedin' ? handle : encodeURIComponent(handle)}`;
  return { platform, url, handle };
}

const empty = (platform: Platform, url: string, handle: string, status: Status, via: string): Profile =>
  ({ platform, url, handle, status, via, name: '', bio: '', avatar: '', cover: '', website: '', phone: '', email: '', address: '', category: '', followers: 0, posts: [], links: [] });
const txt = (s: unknown, n = 600) => String(s ?? '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&#x27;/g, "'").replace(/\s+/g, ' ').trim().slice(0, n);
const httpsUrl = (s: unknown) => { try { const u = new URL(String(s || '')); return u.protocol === 'https:' ? u.href : ''; } catch { return ''; } };

async function getJson(url: string, timeout = 10000): Promise<Record<string, unknown> | null> {
  try {
    const r = await safeFetch(url, { timeout, headers: { 'user-agent': UA, accept: 'application/json' } });
    const body = await readCapped(r, 1_500_000);
    const j = JSON.parse(body) as Record<string, unknown>;
    return r.ok ? j : { __error: j?.error ?? r.status };
  } catch { return null; }
}

// ---------- robots.txt (same rules as "start from my current site") ----------
async function robotsAllows(u: URL): Promise<boolean> {
  try {
    const r = await safeFetch(u.origin + '/robots.txt', { timeout: 5000, headers: { 'user-agent': UA } });
    if (r.status >= 400 && r.status < 500) return true; // no robots file: reading is allowed
    if (!r.ok) return false;
    const lines = (await readCapped(r, 300_000)).split(/\r?\n/);
    const groups: { agents: string[]; allow: string[]; disallow: string[] }[] = [];
    let cur: (typeof groups)[number] | null = null; let lastAgent = false;
    for (const line of lines) {
      const m = line.replace(/#.*$/, '').trim().match(/^([a-z-]+)\s*:\s*(.*)$/i); if (!m) continue;
      const k = m[1].toLowerCase(); const v = m[2].trim();
      if (k === 'user-agent') { if (!cur || !lastAgent) { cur = { agents: [], allow: [], disallow: [] }; groups.push(cur); } cur.agents.push(v.toLowerCase()); lastAgent = true; continue; }
      lastAgent = false; if (!cur) continue;
      if (k === 'disallow' && v) cur.disallow.push(v); else if (k === 'allow' && v) cur.allow.push(v);
    }
    const g = groups.find((x) => x.agents.some((a) => a.includes('najmbot'))) || groups.find((x) => x.agents.includes('*'));
    if (!g) return true;
    const path = u.pathname + u.search;
    const hit = (rule: string) => new RegExp('^' + rule.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$')).test(path);
    const a = Math.max(-1, ...g.allow.filter(hit).map((x) => x.length));
    const d = Math.max(-1, ...g.disallow.filter(hit).map((x) => x.length));
    return d < 0 || a >= d;
  } catch { return false; }
}

/** The public page's share tags and structured data. Only used where robots.txt allows reading the page. */
async function readPage(p: Profile): Promise<Profile> {
  const u = new URL(p.url);
  if (!(await robotsAllows(u))) return { ...p, status: p.status === 'ok' || p.status === 'partial' ? p.status : 'blocked' };
  let html = ''; let base = p.url;
  try {
    const r = await safeFetch(p.url, { timeout: 10000, headers: { 'user-agent': UA, accept: 'text/html', 'accept-language': 'ar,en;q=0.8' } });
    if (!r.ok) return { ...p, status: p.status === 'partial' ? 'partial' : 'failed' };
    html = await readCapped(r, 1_500_000); base = r.url || p.url;
  } catch { return { ...p, status: p.status === 'partial' ? 'partial' : 'failed' }; }
  const meta = (k: string) => txt(html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${k}["'][^>]*content=["']([^"']*)`, 'i'))?.[1]
    || html.match(new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${k}["']`, 'i'))?.[1] || '', 1000);
  const abs = (s: string) => { try { return httpsUrl(new URL(s.replace(/&amp;/g, '&'), base).href); } catch { return ''; } };
  const out: Profile = { ...p };
  out.name ||= meta('og:title') || txt(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '', 120);
  out.bio ||= meta('og:description') || meta('description');
  out.avatar ||= abs(meta('og:image') || meta('twitter:image'));
  // JSON-LD: organisations and local businesses often list their logo, phone and address
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const j = JSON.parse(m[1]); const list = (Array.isArray(j) ? j : j['@graph'] || [j]) as Record<string, unknown>[];
      for (const o of list) {
        if (!o || typeof o !== 'object') continue;
        const logo = typeof o.logo === 'string' ? o.logo : (o.logo as { url?: string } | undefined)?.url;
        if (logo && !out.avatar) out.avatar = abs(logo);
        if (typeof o.telephone === 'string' && !out.phone) out.phone = txt(o.telephone, 30);
        if (typeof o.email === 'string' && !out.email) out.email = txt(o.email, 80);
        const ad = o.address as Record<string, string> | string | undefined;
        if (ad && !out.address) out.address = typeof ad === 'string' ? txt(ad, 200) : txt([ad.streetAddress, ad.addressLocality, ad.addressCountry].filter(Boolean).join('، '), 200);
      }
    } catch { /* not valid JSON */ }
  }
  out.phone ||= html.match(/(?:tel:|wa\.me\/)\+?([0-9]{8,15})/i)?.[1] || '';
  out.email ||= html.match(/mailto:([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})/i)?.[1] || '';
  // link-in-bio pages: the outgoing links are the business's other accounts and pages
  if (p.platform === 'linktree' || p.platform === 'website') {
    const own = new URL(base).hostname;
    out.links = [...new Set([...html.matchAll(/href=["'](https:\/\/[^"'\s]+)["']/gi)].map((x) => httpsUrl(x[1].replace(/&amp;/g, '&'))).filter((h) => h && !h.includes(own) && !/linktr\.ee|cdn|static|\.(css|js|png|jpe?g|svg|webp)(\?|$)/i.test(h)))].slice(0, 12);
  }
  out.name = out.name.replace(/\s*[|•·-]\s*(Instagram|Facebook|TikTok|YouTube|Telegram|Linktree|Snapchat|Pinterest|Behance|Threads).*$/i, '').trim().slice(0, 120);
  out.status = out.name || out.bio || out.avatar ? (p.status === 'partial' ? 'partial' : 'ok') : 'failed';
  out.via = p.via || 'page';
  return out;
}

// ---------- platform readers ----------
function metaToken() {
  const t = process.env.META_ACCESS_TOKEN || '';
  if (t) return t;
  return process.env.META_APP_ID && process.env.META_APP_SECRET ? `${process.env.META_APP_ID}|${process.env.META_APP_SECRET}` : '';
}

async function instagram(p: Profile): Promise<Profile> {
  const token = process.env.META_ACCESS_TOKEN; const ig = process.env.META_IG_USER_ID;
  if (!token || !ig) return { ...p, status: 'needs_key', via: 'meta' };
  if (!/^[a-z0-9._]{1,30}$/i.test(p.handle)) return { ...p, status: 'failed', via: 'meta' };
  const f = `business_discovery.username(${p.handle}){username,name,biography,website,profile_picture_url,followers_count,media.limit(12){media_type,media_url,thumbnail_url,caption}}`;
  const j = await getJson(`${GRAPH}/${encodeURIComponent(ig)}?fields=${encodeURIComponent(f)}&access_token=${encodeURIComponent(token)}`);
  const d = (j?.business_discovery || null) as Record<string, unknown> | null;
  // personal (non-business) accounts are not visible through the API
  if (!d) return { ...p, status: j && '__error' in j ? 'unsupported' : 'failed', via: 'meta' };
  const media = ((d.media as { data?: Record<string, string>[] } | undefined)?.data || [])
    .map((m) => ({ image: httpsUrl(m.media_type === 'VIDEO' ? m.thumbnail_url : m.media_url), caption: txt(m.caption, 300) }))
    .filter((m) => m.image).slice(0, 9);
  return { ...p, status: 'ok', via: 'meta', name: txt(d.name || d.username, 120), bio: txt(d.biography, 1000), avatar: httpsUrl(d.profile_picture_url), website: httpsUrl(d.website), followers: Number(d.followers_count) || 0, posts: media };
}

async function facebook(p: Profile): Promise<Profile> {
  const token = metaToken();
  if (!token) return { ...p, status: 'needs_key', via: 'meta' };
  if (!/^[a-z0-9.\-]{2,80}$/i.test(p.handle)) return { ...p, status: 'failed', via: 'meta' };
  const f = 'name,about,description,category,phone,emails,website,single_line_address,picture.type(large){url},cover{source},followers_count';
  const j = await getJson(`${GRAPH}/${encodeURIComponent(p.handle)}?fields=${encodeURIComponent(f)}&access_token=${encodeURIComponent(token)}`);
  if (!j || '__error' in j) return { ...p, status: j ? 'unsupported' : 'failed', via: 'meta' };
  const pic = (j.picture as { data?: { url?: string } } | undefined)?.data?.url;
  return {
    ...p, status: 'ok', via: 'meta', name: txt(j.name, 120), bio: txt(j.about || j.description, 1000), category: txt(j.category, 80),
    phone: txt(j.phone, 30), email: txt((j.emails as string[] | undefined)?.[0], 80), website: httpsUrl(j.website), address: txt(j.single_line_address, 200),
    avatar: httpsUrl(pic), cover: httpsUrl((j.cover as { source?: string } | undefined)?.source), followers: Number(j.followers_count) || 0,
  };
}

async function youtube(p: Profile): Promise<Profile> {
  const key = process.env.YOUTUBE_API_KEY;
  if (key) {
    const q = p.handle.startsWith('@') ? `forHandle=${encodeURIComponent(p.handle)}` : p.handle.startsWith('channel/') ? `id=${encodeURIComponent(p.handle.slice(8))}` : p.handle.startsWith('user/') ? `forUsername=${encodeURIComponent(p.handle.slice(5))}` : '';
    if (q) {
      const j = await getJson(`https://www.googleapis.com/youtube/v3/channels?part=snippet,brandingSettings,statistics&${q}&key=${encodeURIComponent(key)}`);
      const it = ((j?.items as Record<string, Record<string, unknown>>[] | undefined) || [])[0];
      if (it) {
        const sn = it.snippet as { title?: string; description?: string; country?: string; thumbnails?: Record<string, { url?: string }> };
        const banner = ((it.brandingSettings as { image?: { bannerExternalUrl?: string } } | undefined)?.image?.bannerExternalUrl) || '';
        const th = sn.thumbnails || {};
        return { ...p, status: 'ok', via: 'youtube_api', name: txt(sn.title, 120), bio: txt(sn.description, 1000), address: txt(sn.country, 40),
          avatar: httpsUrl(th.high?.url || th.medium?.url || th.default?.url), cover: httpsUrl(banner ? banner + '=w1600' : ''), followers: Number((it.statistics as { subscriberCount?: string } | undefined)?.subscriberCount) || 0 };
      }
    }
  }
  return readPage({ ...p, via: 'page' });
}

async function tiktok(p: Profile): Promise<Profile> {
  // TikTok's public oEmbed endpoint describes creator profiles without a key
  const j = await getJson(`https://www.tiktok.com/oembed?url=${encodeURIComponent(p.url)}`);
  const base: Profile = j && !('__error' in j) && (j.author_name || j.title)
    ? { ...p, status: 'partial', via: 'oembed', name: txt(j.author_name || j.title, 120), avatar: httpsUrl(j.thumbnail_url) }
    : { ...p, via: 'oembed' };
  const page = await readPage(base);
  return page.status === 'blocked' || page.status === 'failed' ? (base.name ? base : page) : page;
}

/** Reads one profile; never throws. */
export async function readProfile(raw: string): Promise<Profile | null> {
  const l = parseLink(raw); if (!l) return null;
  const p = empty(l.platform, l.url, l.handle, 'failed', '');
  try {
    switch (l.platform) {
      case 'instagram': return await instagram(p);
      case 'facebook': return await facebook(p);
      case 'youtube': return await youtube(p);
      case 'tiktok': return await tiktok(p);
      case 'x': case 'linkedin': return { ...p, status: 'unsupported', via: 'none' };
      case 'whatsapp': return { ...p, status: l.handle.length >= 8 ? 'ok' : 'failed', via: 'link', phone: l.handle };
      default: return await readPage({ ...p, via: 'page' });
    }
  } catch { return p; }
}

/** Which keys the platform readers can use, so the page can say what works today. */
export function socialKeys() {
  return { meta: !!metaToken(), instagram: !!(process.env.META_ACCESS_TOKEN && process.env.META_IG_USER_ID), youtube: !!process.env.YOUTUBE_API_KEY };
}

export const PLATFORM_NAMES: Record<Platform, [string, string]> = {
  instagram: ['إنستغرام', 'Instagram'], facebook: ['فيسبوك', 'Facebook'], tiktok: ['تيك توك', 'TikTok'], youtube: ['يوتيوب', 'YouTube'], x: ['إكس', 'X'],
  linkedin: ['لينكدإن', 'LinkedIn'], telegram: ['تيليجرام', 'Telegram'], snapchat: ['سناب شات', 'Snapchat'], threads: ['ثريدز', 'Threads'], pinterest: ['بنترست', 'Pinterest'],
  behance: ['بيهانس', 'Behance'], linktree: ['لينكتري', 'Linktree'], whatsapp: ['واتساب', 'WhatsApp'], website: ['موقع', 'Website'],
};
