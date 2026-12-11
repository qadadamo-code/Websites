'use client';
// Large photos are turned into WebP in the browser before they are uploaded: the same picture at a fraction of the
// size, so built sites load faster. Small files, animations, vector images and anything that does not shrink stay as they are.
export async function toWebp(f: File, maxSide = 2400): Promise<File> {
  if (!/^image\/(jpeg|png|bmp|tiff)$/i.test(f.type) || f.size < 250 * 1024 || typeof createImageBitmap !== 'function') return f;
  try {
    const bmp = await createImageBitmap(f);
    const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); if (!g) return f;
    g.drawImage(bmp, 0, 0, w, h); bmp.close?.();
    const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/webp', 0.84));
    if (!blob || blob.type !== 'image/webp' || blob.size >= f.size * 0.9) return f;
    return new File([blob], f.name.replace(/\.\w+$/, '') + '.webp', { type: 'image/webp' });
  } catch { return f; }
}
