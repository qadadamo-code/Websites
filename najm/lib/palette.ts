/** Brand colours from a logo, in the browser (no upload round-trip, no CORS). */
export type Palette = { colors: string[]; alpha: boolean };

const hex = (r: number, g: number, b: number) => '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
function hsl(r: number, g: number, b: number) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  const s = mx === mn ? 0 : l > 0.5 ? (mx - mn) / (2 - mx - mn) : (mx - mn) / (mx + mn);
  return { s, l };
}

export async function extractPalette(file: Blob): Promise<Palette | null> {
  try {
    const bmp = await createImageBitmap(file);
    const W = 72, H = Math.max(1, Math.round((bmp.height / bmp.width) * 72)) || 72;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d', { willReadFrequently: true }); if (!x) return null;
    x.drawImage(bmp, 0, 0, W, H);
    const d = x.getImageData(0, 0, W, H).data;
    const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
    let transparent = 0, total = 0;
    for (let i = 0; i < d.length; i += 4) {
      total++;
      if (d[i + 3] < 200) { transparent++; continue; }
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
      const k = buckets.get(key) || { n: 0, r: 0, g: 0, b: 0 };
      k.n++; k.r += r; k.g += g; k.b += b; buckets.set(key, k);
    }
    const list = [...buckets.values()].map((k) => {
      const r = Math.round(k.r / k.n), g = Math.round(k.g / k.n), b = Math.round(k.b / k.n);
      const { s, l } = hsl(r, g, b);
      const plain = l > 0.93 || (l > 0.85 && s < 0.12); // paper-white background
      return { r, g, b, n: k.n, s, l, score: plain ? 0 : k.n * (0.35 + s) * (l < 0.08 ? 0.6 : 1) };
    }).filter((c) => c.score > 0).sort((a, b) => b.score - a.score);
    const picked: typeof list = [];
    for (const c of list) {
      if (picked.every((p) => Math.hypot(p.r - c.r, p.g - c.g, p.b - c.b) > 60)) picked.push(c);
      if (picked.length === 4) break;
    }
    if (!picked.length) return null;
    return { colors: picked.map((p) => hex(p.r, p.g, p.b)), alpha: transparent / total > 0.05 };
  } catch { return null; }
}

/** Likely a logo: named so, or a transparent image. */
export const looksLikeLogo = (name: string, p: Palette | null) => /logo|شعار|brand|mark|icon/i.test(name) || !!p?.alpha;
