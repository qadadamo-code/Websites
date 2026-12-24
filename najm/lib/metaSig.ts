import { createHmac, timingSafeEqual } from 'crypto';

/** Meta signs every notification with the app secret: header X-Hub-Signature-256 = "sha256=" + HMAC of the raw body. */
export function metaSigOk(raw: string, header: string | null, appSecret: string): boolean {
  if (!header || !appSecret || !header.startsWith('sha256=')) return false;
  const want = Buffer.from(createHmac('sha256', appSecret).update(raw, 'utf8').digest('hex')), got = Buffer.from(header.slice(7).toLowerCase());
  return want.length === got.length && timingSafeEqual(want, got);
}
/** Proof that a call made with a token comes from the app that owns the secret; Graph refuses a wrong one. */
export const appProof = (token: string, appSecret: string) => createHmac('sha256', appSecret).update(token).digest('hex');
export const sameKey = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
