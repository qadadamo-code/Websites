import { getVercelOidcToken } from '@vercel/oidc';
import { createHmac } from 'crypto';

/** AI image generation for Najm sites: every photo is generated for exactly the item it shows. */
export const IMG_MODEL = process.env.NAJM_IMG_MODEL || 'bfl/flux-3.1-image';
export const IMG_CREDITS = 25; // credits charged per generated image
const STYLE = 'Professional commercial photograph, photorealistic, true-to-life colours, natural soft light, clean composition, shallow depth of field. No text, no letters, no words, no logos, no watermark, no frame.';

const RATIOS: [string, number][] = [['1:1', 1], ['4:3', 4 / 3], ['3:2', 1.5], ['16:9', 16 / 9], ['21:9', 21 / 9], ['3:4', 3 / 4], ['2:3', 2 / 3], ['9:16', 9 / 16]];
export function ratioFor(w: number, h: number): `${number}:${number}` {
  const r = w / h;
  return RATIOS.reduce((a, b) => (Math.abs(Math.log(b[1] / r)) < Math.abs(Math.log(a[1] / r)) ? b : a))[0] as `${number}:${number}`;
}

export function fullPrompt(desc: string) {
  return `${desc.trim().replace(/\s+/g, ' ').slice(0, 900)}. ${STYLE}`;
}

/** Size near 1 megapixel with the requested shape, multiples of 32. */
function sizeFor(w: number, h: number) {
  const r = Math.max(0.4, Math.min(2.5, w / h));
  const H = Math.round(Math.sqrt(1_000_000 / r) / 32) * 32, W = Math.round((H * r) / 32) * 32;
  return `${W}x${H}`;
}

export async function genImage(desc: string, w: number, h: number, seed: number, timeoutMs = 50_000): Promise<{ bytes: Uint8Array; type: string }> {
  const key = process.env.AI_GATEWAY_API_KEY || (await getVercelOidcToken());
  const r = await fetch('https://ai-gateway.vercel.sh/v1/images/generations', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ model: IMG_MODEL, prompt: fullPrompt(desc), n: 1, size: sizeFor(w, h), response_format: 'b64_json', providerOptions: { blackForestLabs: { outputFormat: 'jpeg', seed: seed % 2147483647 } } }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const j = (await r.json().catch(() => ({}))) as { data?: { b64_json?: string }[]; error?: { message?: string } | string };
  const b64 = j.data?.[0]?.b64_json;
  if (!r.ok || !b64) throw new Error(`img ${r.status}: ${typeof j.error === 'string' ? j.error : j.error?.message || 'no image'}`.slice(0, 300));
  const bytes = Uint8Array.from(Buffer.from(b64, 'base64'));
  const type = bytes[0] === 0x89 ? 'image/png' : bytes[0] === 0x52 ? 'image/webp' : 'image/jpeg';
  return { bytes, type };
}

/** Parses Najm image URLs (/api/img?p=...&w=&h=&seed=) found in a page. */
export type ImgRef = { url: string; desc: string; w: number; h: number; seed: number };
export function findImgRefs(html: string): ImgRef[] {
  const out = new Map<string, ImgRef>();
  const re = /https:\/\/najm\.theplanetco\.com\/api\/img\?[^"'`)\s<>]+/g;
  for (const m of html.match(re) || []) {
    try {
      const u = new URL(m.replace(/&amp;/g, '&'));
      const desc = u.searchParams.get('p') || u.searchParams.get('q') || '';
      if (!desc) continue;
      out.set(m, { url: m, desc, w: Number(u.searchParams.get('w')) || 800, h: Number(u.searchParams.get('h')) || 600, seed: Math.abs(Number(u.searchParams.get('seed')) || 1) });
    } catch { /* skip */ }
  }
  return [...out.values()];
}

export function hashKey(s: string) {
  let h1 = 0x811c9dc5, h2 = 0x1234567;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619); h2 = Math.imul(h2 ^ c, 2246822507); }
  return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36);
}

/** Runs tasks with a small concurrency limit. */
export async function pool<T, R>(items: T[], n: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const res: R[] = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; res[k] = await fn(items[k]); } }));
  return res;
}

/** Only signed image URLs may spend money on AI generation (stops strangers from generating on our bill). */
export function signImg(desc: string, w: number, h: number, seed: number) {
  const key = process.env.NAJM_CRON_SECRET || process.env.CRON_SECRET || 'najm';
  return createHmac('sha256', key).update(`${desc}|${w}|${h}|${seed}`).digest('base64url').slice(0, 16);
}
export function signedUrl(r: { desc: string; w: number; h: number; seed: number }) {
  const p = new URLSearchParams({ p: r.desc, w: String(r.w), h: String(r.h), seed: String(r.seed) });
  p.set('sig', signImg(r.desc, r.w, r.h, r.seed));
  return `https://najm.theplanetco.com/api/img?${p.toString()}`;
}
