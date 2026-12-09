import { SUPABASE_URL } from './env';

export type Attachment = { url: string; name: string; type: string; size: number };
type Part = { type: 'text'; text: string } | { type: 'image'; image: URL } | { type: 'file'; data: URL; mediaType: string; filename?: string };

const UPLOAD_PREFIX = `${SUPABASE_URL}/storage/v1/object/public/najm-uploads/`;
const TEXT_EXT = /\.(txt|md|csv|tsv|json|html?|xml|ya?ml|css|js|ts)$/i;
const MODEL_FILE_MAX = 20 * 1024 * 1024; // what we hand to the model directly; bigger files are still stored and linked

export function cleanAttachments(list: unknown): Attachment[] {
  if (!Array.isArray(list)) return [];
  return list
    .filter((a): a is Attachment => !!a && typeof a.url === 'string' && a.url.startsWith(UPLOAD_PREFIX))
    .slice(0, 20)
    .map((a) => ({ url: a.url, name: String(a.name || 'file').slice(0, 120), type: String(a.type || ''), size: Number(a.size) || 0 }));
}

function privateHost(h: string) {
  return /^(localhost|0\.|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1\]?|metadata)/i.test(h) || h.endsWith('.internal') || h.endsWith('.local');
}

export function findLinks(text: string): string[] {
  const m = text.match(/https?:\/\/[^\s<>"')]+/gi) || [];
  return [...new Set(m)].filter((u) => { try { const x = new URL(u); return !privateHost(x.hostname); } catch { return false; } }).slice(0, 3);
}

async function fetchText(url: string, max: number) {
  const r = await fetch(url, { signal: AbortSignal.timeout(12000), redirect: 'follow', headers: { 'user-agent': 'Mozilla/5.0 (compatible; NajmBot/1.0)' } });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return (await r.text()).slice(0, max);
}

async function readLink(url: string) {
  try {
    const html = await fetchText(url, 600_000);
    const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() || '';
    const meta = (p: string) => html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${p}["'][^>]+content=["']([^"']+)`, 'i'))?.[1] || '';
    const imgs = [...html.matchAll(/<img[^>]+src=["']([^"']+)["']/gi)].map((x) => { try { return new URL(x[1], url).href; } catch { return ''; } })
      .filter((u) => /^https:/.test(u) && !/\.svg|data:|pixel|track|1x1/i.test(u)).slice(0, 12);
    const og = meta('og:image');
    const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 14000);
    return `LINK ${url}\nTitle: ${title}\nDescription: ${meta('description') || meta('og:description')}\n${og ? `Main image: ${og}\n` : ''}${imgs.length ? `Images found on the page (you may use them in the site): ${imgs.join(' , ')}\n` : ''}Page text:\n${text}`;
  } catch (e) {
    return `LINK ${url}\n(could not be opened: ${(e as Error).message}. Use what the owner said about it.)`;
  }
}

/** Builds the extra message parts for attachments and links found in the owner's text. */
export async function attachmentParts(atts: Attachment[], text: string): Promise<Part[]> {
  const parts: Part[] = [];
  const notes: string[] = [];
  for (const a of atts) {
    const isImg = a.type.startsWith('image/');
    const isPdf = a.type === 'application/pdf' || /\.pdf$/i.test(a.name);
    if (isImg) {
      notes.push(`IMAGE "${a.name}": ${a.url} (shown to you below). If it is a logo, product, dish, place or team photo, USE this exact URL in the site where it fits; if it is a reference/screenshot, follow its style.`);
      if (a.size <= MODEL_FILE_MAX) parts.push({ type: 'image', image: new URL(a.url) });
    } else if (isPdf && a.size <= MODEL_FILE_MAX) {
      notes.push(`PDF "${a.name}": ${a.url} (attached below). Read it fully and use its real content (menu items, prices, services, texts).`);
      parts.push({ type: 'file', data: new URL(a.url), mediaType: 'application/pdf', filename: a.name });
    } else if (TEXT_EXT.test(a.name) || a.type.startsWith('text/') || a.type === 'application/json') {
      try { notes.push(`FILE "${a.name}" content:\n${await fetchText(a.url, 60000)}`); } catch { notes.push(`FILE "${a.name}": ${a.url}`); }
    } else if (a.type.startsWith('video/')) {
      notes.push(`VIDEO "${a.name}": ${a.url}. Use it as a <video autoplay muted loop playsinline> (e.g. hero background) where it fits.`);
    } else {
      notes.push(`FILE "${a.name}" (${a.type || 'file'}, ${Math.round(a.size / 1024)} KB): ${a.url}. Link to it from the site if relevant (e.g. a "download menu/profile" button).`);
    }
  }
  const links = findLinks(text);
  if (links.length) notes.push(...(await Promise.all(links.map(readLink))));
  if (notes.length) parts.unshift({ type: 'text', text: `\nMATERIAL FROM THE OWNER (attachments and links). Treat it as the source of truth for names, items, prices, colors and images:\n${notes.join('\n\n')}` });
  return parts;
}

/** Stored with the user message so the chat can show the attachments again. */
export function attachmentFooter(atts: Attachment[]) {
  return atts.length ? '\n\n[[att]]' + JSON.stringify(atts.map(({ url, name, type }) => ({ url, name, type }))) : '';
}
