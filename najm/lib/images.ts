export const IMG_BASE = 'https://najm.theplanetco.com/api/img';

const STOP = new Set(('a an the and or of with in on at for to from by cut pieces piece close up closeup photo photography professional restaurant appetizing warm lighting light studio food style high quality hd 4k 8k shot top view angle background served plate bowl glass fresh delicious authentic tasty beautiful modern detailed realistic image picture bokeh dark cinematic soft natural sharp focus lens dslr macro wooden table premium luxury elegant').split(' '));

/** Turns a long photo description into 2-4 searchable keywords. */
export function keywords(prompt: string, max = 4): string[] {
  return prompt.toLowerCase().replace(/%20|[-_+,.;:|/()"']/g, ' ').split(/\s+/).filter((w) => w.length > 1 && !STOP.has(w) && !/^\d+$/.test(w)).slice(0, max);
}

/** Rewrites an image.pollinations.ai URL to Najm's own image endpoint. */
export function fromPollinations(url: string): string {
  try {
    const u = new URL(url);
    const prompt = decodeURIComponent(u.pathname.replace(/^\/prompt\//, ''));
    const q = keywords(prompt).join(' ');
    const p = new URLSearchParams({ q, w: u.searchParams.get('width') || '800', h: u.searchParams.get('height') || '600', seed: u.searchParams.get('seed') || '1' });
    return `${IMG_BASE}?${p.toString()}`;
  } catch { return url; }
}

export function rewriteImages(html: string): string {
  return html.replace(/https:\/\/image\.pollinations\.ai\/prompt\/[^"'`)\s<>]+/g, (m) => fromPollinations(m.replace(/&amp;/g, '&')));
}
