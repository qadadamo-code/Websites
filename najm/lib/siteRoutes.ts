// Owner-set redirects and language alternates for a published site, kept as plain text lines in project memory:
//   memory.redirects : one per line "old-path new-target", new-target is a path in the site or an https address
//   memory.seo_alt   : one per line "lang https://address" for other-language versions (hreflang)

const PATH_RE = /^[a-z0-9][a-z0-9_./-]{0,120}$/;
const LANG_RE = /^[a-z]{2}(-[a-z]{2})?$/;

/** "/Old-Page/" -> "old-page"; "/" or "" -> "" (the home page). Returns null when it is not a usable path. */
export function normPath(p: string): string | null {
  let s = (p || '').trim().toLowerCase().split(/[?#]/)[0];
  s = s.replace(/^https?:\/\/[^/]+/, '').replace(/^\/+/, '').replace(/\/+$/, '');
  if (s === '') return '';
  if (s.includes('..') || s.includes('//') || !PATH_RE.test(s)) return null;
  return s;
}

function httpsUrl(u: string): string | null {
  try { const x = new URL(u); return x.protocol === 'https:' && !x.username && !x.password ? x.toString() : null; } catch { return null; }
}

export type Redirect = { from: string; to: string; external: boolean };

/** Parses the owner's redirect lines; invalid lines are skipped, at most 100 kept, no rule may point to itself. */
export function parseRedirects(text: unknown): Redirect[] {
  if (typeof text !== 'string' || !text.trim()) return [];
  const out: Redirect[] = []; const seen = new Set<string>();
  for (const line of text.split(/\r?\n/)) {
    const [a, b] = line.trim().split(/\s+/);
    if (!a || !b) continue;
    const from = normPath(a);
    if (from === null || from === '' || seen.has(from)) continue;
    let to: string | null; let external = false;
    if (/^https:\/\//i.test(b)) { to = httpsUrl(b); external = true; } else if (/^[a-z][a-z0-9+.-]*:/i.test(b)) { continue; } else { to = normPath(b); }
    if (to === null || (!external && to === from)) continue;
    seen.add(from); out.push({ from, to, external });
    if (out.length >= 100) break;
  }
  return out;
}

/** The address to send a visitor to for this path, or null. Matches with and without ".html". */
export function findRedirect(list: Redirect[], path: string, slug: string): string | null {
  const p = normPath(path); if (p === null || p === '') return null;
  const alt = p.endsWith('.html') ? p.slice(0, -5) : p + '.html';
  const r = list.find((x) => x.from === p) || list.find((x) => x.from === alt);
  if (!r) return null;
  if (r.external) return r.to;
  return `/s/${slug}${r.to ? '/' + r.to : ''}`;
}

export type Alternate = { lang: string; url: string };

/** Parses "lang https://address" lines (at most 10). */
export function parseAlternates(text: unknown): Alternate[] {
  if (typeof text !== 'string' || !text.trim()) return [];
  const out: Alternate[] = []; const seen = new Set<string>();
  for (const line of text.split(/\r?\n/)) {
    const [a, b] = line.trim().split(/\s+/);
    if (!a || !b) continue;
    const lang = a.toLowerCase(); const url = httpsUrl(b);
    if (!LANG_RE.test(lang) || !url || seen.has(lang)) continue;
    seen.add(lang); out.push({ lang, url });
    if (out.length >= 10) break;
  }
  return out;
}
