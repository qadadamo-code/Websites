'use client';
import { API, SB_ANON, SB_URL, BUCKET } from './sb';

const KEY = 'tam_token';
export const getToken = () => (typeof window === 'undefined' ? null : localStorage.getItem(KEY));
export const setToken = (t: string | null) => { if (t) localStorage.setItem(KEY, t); else localStorage.removeItem(KEY); };

export class ApiError extends Error { code: string; extra?: string;
  constructor(code: string, extra?: string) { super(code); this.code = code; this.extra = extra; } }

export async function rpc<T = any>(fn: string, args: Record<string, unknown> = {}, auth = true): Promise<T> {
  const t = getToken();
  if (auth && !t) throw new ApiError('AUTH');
  let r: Response;
  try {
    r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SB_ANON, Authorization: `Bearer ${SB_ANON}`, ...(t ? { 'x-tam-token': t } : {}) },
      body: JSON.stringify({ fn, args }) });
  } catch { throw new ApiError('NETWORK'); }
  const j = await r.json().catch(() => ({ error: 'NETWORK' }));
  if (j.error) {
    const [code, extra] = String(j.error).split(':');
    if (code === 'AUTH' || code === 'BLOCKED') setToken(null);
    throw new ApiError(/^[A-Z_]+$/.test(code) ? code : 'NETWORK', extra);
  }
  return j.data as T;
}

/** Shrink an image in the browser before upload (long edge, JPEG). */
export async function shrink(file: File | Blob, max = 1600, q = 0.82): Promise<Blob> {
  if (!(file.type || '').startsWith('image/')) return file;
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) return file;
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  return await new Promise<Blob>((r) => c.toBlob((b) => r(b || file), 'image/jpeg', q));
}

export async function toDataUrl(file: File | Blob, max = 1200): Promise<string> {
  const b = await shrink(file, max, 0.78);
  return await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(String(fr.result)); fr.readAsDataURL(b); });
}

/** Upload to the public media bucket through a one-time signed URL from the API. Returns the public URL. */
export async function upload(file: File | Blob, folder = 'orders'): Promise<string> {
  const isImg = (file.type || '').startsWith('image/');
  const body = isImg ? await shrink(file) : file;
  const ty = file.type || '';
  const ext = isImg ? 'jpg' : ty.includes('webm') ? 'webm' : ty.includes('mp4') ? 'mp4' : ty.includes('ogg') ? 'ogg' : ty.includes('m4a') || ty.includes('aac') ? 'm4a' : ty.includes('mpeg') ? 'mp3' : 'bin';
  const u = await rpc<{ path: string; token: string; url: string }>('tam_upload_url', { ext, folder });
  const r = await fetch(`${SB_URL}/storage/v1/object/upload/sign/${BUCKET}/${u.path}?token=${encodeURIComponent(u.token)}`, {
    method: 'PUT', headers: { 'Content-Type': isImg ? 'image/jpeg' : ty || 'application/octet-stream', apikey: SB_ANON, 'x-upsert': 'false' }, body,
  }).catch(() => null);
  if (!r || !r.ok) throw new ApiError('UPLOAD');
  return u.url;
}
