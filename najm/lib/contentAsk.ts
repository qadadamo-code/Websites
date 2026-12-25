const AR_END = '(?![\\u0600-\\u06FF])';
const THING = '(منشور|بوست|إعلان|اعلان|ستوري|قصة|مقال|مقالة|ريل|فكرة|رسالة|مسودة|بريد|إيميل|ايميل)';
const THINGS = '(منشورات|بوستات|إعلانات|اعلانات|قصص|مقالات|أفكار|افكار|رسائل|مسودات|ريلز|posts|stories|ads|reels|articles|ideas|emails|drafts)';
const NUM_WORD: Record<string, number> = { 'واحد': 1, 'واحدة': 1, 'اثنين': 2, 'اثنتين': 2, 'ثلاث': 3, 'ثلاثة': 3, 'ثلاثه': 3, 'اربع': 4, 'أربع': 4, 'اربعة': 4, 'أربعة': 4, 'خمس': 5, 'خمسة': 5, 'ست': 6, 'ستة': 6, 'سبع': 7, 'سبعة': 7, 'ثمان': 8, 'ثماني': 8, 'ثمانية': 8, 'تسع': 9, 'تسعة': 9, 'عشر': 10, 'عشرة': 10,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const latin = (s: string) => s.replace(/[٠-٩]/g, (c) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)));
const numOf = (s: string) => { const v = latin(s.trim().toLowerCase()); return /^\d+$/.test(v) ? Number(v) : NUM_WORD[v] ?? null; };
const NUM = '(\\d{1,2}|' + Object.keys(NUM_WORD).join('|') + ')';

/** A number the owner wrote in the topic wins over the default count ("منشور واحد", "one post", "4 منشورات", "مسودة واحدة"). */
export function askedCount(topic: string | undefined): number | null {
  const v = latin(String(topic || ''));
  if (new RegExp(THING + '\\s+(\\S+\\s+){0,2}?(واحد|واحدة)' + AR_END + '|\\b(one|single|1|a single)\\s+(\\w+\\s+){0,2}?(post|story|ad|reel|article|idea|email|draft)\\b|(واحد|واحدة)\\s+فقط', 'i').test(v)) return 1;
  const m = v.match(new RegExp('(?:^|[^\\d\\u0600-\\u06FFa-z])' + NUM + '\\s*' + THINGS, 'i'));
  const n = m ? numOf(m[1]) : null;
  return n && n >= 2 && n <= 6 ? n : null;
}
/** "مقال عن كذا", "فكرة ريل": one thing named in the singular, with no plural beside it, means one. */
export function askedOne(topic: string | undefined): boolean {
  const v = String(topic || '');
  if (new RegExp(THINGS, 'i').test(v)) return false;
  return new RegExp('(^|\\s)(اكتب\\s+|اعمل\\s+|أريد\\s+|اريد\\s+)?(مقال|مقالة|فكرة|رسالة|مسودة|منشور|بوست)' + AR_END + '|\\b(an?|one)\\s+(\\w+\\s+)?(article|idea|email|draft|post|reel)\\b', 'i').test(v);
}
/** Slides the owner asked for ("3 شرائح", "ثلاث شرائح", "5 slides"), 2 to 12. */
export function askedSlides(topic: string | undefined): number | null {
  const v = latin(String(topic || ''));
  if (/شريحتين|شريحتان/.test(v)) return 2;
  const m = v.match(new RegExp('(?:^|[^\\d\\u0600-\\u06FFa-z])' + NUM + '\\s*(شرائح|شريحة|slides?)', 'i'));
  const n = m ? numOf(m[1]) : null;
  return n && n >= 2 && n <= 12 ? n : null;
}
/** Points per slide the owner asked for ("نقطتين لكل شريحة", "3 نقاط", "2 bullets"), 1 to 6. */
export function askedBullets(topic: string | undefined): number | null {
  const v = latin(String(topic || ''));
  if (/نقطتين|نقطتان/.test(v)) return 2;
  if (/نقطة\s+واحدة|one\s+(bullet|point)\b/i.test(v)) return 1;
  const m = v.match(new RegExp('(?:^|[^\\d\\u0600-\\u06FFa-z])' + NUM + '\\s*(نقاط|نقط|bullets?|points?)', 'i'));
  const n = m ? numOf(m[1]) : null;
  return n && n >= 1 && n <= 6 ? n : null;
}
/** The owner asked for words only: no picture is made for the post. */
export const TEXT_ONLY = /نصي|نصية|بدون\s+صور|بلا\s+صور|text[- ]only|no\s+images?/i;

/** Characters as an ad platform counts them (a letter with its marks is one). */
export const adLen = (s: string) => Array.from(String(s || '').normalize('NFC').replace(/[\u064B-\u0652\u0670]/g, '')).length;
const tidyAd = (s: string) => String(s || '').replace(/#[^\s#]+/g, ' ').replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
/** Cuts at a word boundary so the line fits, never in the middle of a word. */
export function fitAd(s: string, max: number): string {
  const v = tidyAd(s);
  if (adLen(v) <= max) return v;
  const words = v.split(' '); let out = '';
  for (const w of words) { const next = out ? out + ' ' + w : w; if (adLen(next) > max) break; out = next; }
  return (out || Array.from(v).slice(0, max).join('')).replace(/[\s،,:;\-–|]+$/g, '');
}
/** From the model's candidates: the lines that already fit come first, then shortened ones, with no repeats. */
export function pickAds(cands: string[], max: number, want: number): string[] {
  const seen = new Set<string>(); const fit: string[] = [], cut: string[] = [];
  for (const c of cands || []) {
    const v = tidyAd(c); if (!v) continue;
    const line = adLen(v) <= max ? v : fitAd(v, max);
    if (!line || seen.has(line)) continue; seen.add(line);
    (adLen(v) <= max ? fit : cut).push(line);
  }
  return [...fit, ...cut].slice(0, want);
}
/** Lines of a slide, at most the number of points the owner asked for. */
export const capLines = (text: string, max: number | null) => { const l = String(text || '').split('\n').map((x) => x.trim()).filter(Boolean); return (max ? l.slice(0, max) : l).join('\n'); };
/** What the owner ruled out in their own words. */
export const BANS = {
  hashtags: /(بدون|بلا|لا)\s+(أي\s+|اي\s+)?(هاشتاق|هاشتاج|هاشتاغ|وسوم)|no\s+hashtags?/i,
  cta: /(بدون|بلا|دون)\s+(أي\s+|اي\s+)?(دعوة|cta)|لا\s+دعوة|no\s+(cta|call\s+to\s+action)|without\s+(a\s+)?(cta|call\s+to\s+action)/i,
};
