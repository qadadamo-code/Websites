// NAJM design directions: before the first build the owner sees three looks suited to the request and picks one.
// The pick is kept in the project's brain, so every later build and edit keeps to it unless the owner asks otherwise.
// Curated, not generated: choosing costs no stars and always shows the same, tested colour and font pairs.

export type Direction = {
  id: string; ar: string; en: string; moodAr: string; moodEn: string;
  /** background, surface, primary, accent, text */
  colors: [string, string, string, string, string];
  head: string; body: string; dark: boolean; layout: string; match: RegExp;
};

export const DIRECTIONS: Direction[] = [
  { id: 'calm-lux', ar: 'هادئ وفاخر', en: 'Calm and premium', moodAr: 'مساحات واسعة وتفاصيل ذهبية وصور كبيرة', moodEn: 'Generous space, gold details, large photos',
    colors: ['#FAF7F2', '#FFFFFF', '#1F2A44', '#B8945A', '#1B1B1F'], head: 'Amiri / Playfair Display', body: 'IBM Plex Sans Arabic / Inter', dark: false,
    layout: 'generous white space, thin hairline dividers, a centred hero over one large photograph, elegant serif headings, few strong calls to action',
    match: /فاخر|فخم|راقي|ذهب|مجوهر|عطور|فندق|منتجع|عقار|luxury|premium|jewel|perfume|hotel|resort|real estate|villa|فلل|ساعات|تجميل|سبا|spa|bridal|زفاف/i },
  { id: 'bold-modern', ar: 'جريء وعصري', en: 'Bold and modern', moodAr: 'خطوط ضخمة وتباين قوي وألوان نيون', moodEn: 'Huge type, strong contrast, neon colour',
    colors: ['#0E0E12', '#1A1A22', '#C6FF3D', '#7C5CFF', '#F5F5F7'], head: 'Cairo Black / Space Grotesk', body: 'Cairo / Inter', dark: true,
    layout: 'oversized headlines, an asymmetric grid, full-width colour blocks, bold numbers, sharp corners and confident motion',
    match: /جيم|رياض|لياق|ستريت|ملابس|أزياء|ازياء|موضة|ألعاب|العاب|gaming|gym|fitness|sport|streetwear|fashion|agency|وكالة|استوديو|studio|music|موسيقى|ستارت|startup/i },
  { id: 'warm-friendly', ar: 'دافئ وودود', en: 'Warm and friendly', moodAr: 'زوايا دائرية وألوان ترابية وإحساس قريب', moodEn: 'Rounded corners, earthy colours, a close feel',
    colors: ['#FFF8F0', '#FFFFFF', '#D4572F', '#6B8F4E', '#2D2420'], head: 'Tajawal ExtraBold / Nunito', body: 'Tajawal / Nunito', dark: false,
    layout: 'rounded cards, soft shadows, friendly photos of people, short sentences, a warm welcome line and visible contact buttons',
    match: /مطعم|كافيه|قهوة|مخبز|حلويات|أكل|اكل|طبخ|عائل|بيت|منزل|حضان|restaurant|cafe|coffee|bakery|food|family|home|nursery|pet|حيوان|ورد|زهور|flowers/i },
  { id: 'clean-pro', ar: 'نظيف ومهني', en: 'Clean and professional', moodAr: 'شبكة منظمة وأزرق موثوق وأرقام واضحة', moodEn: 'Ordered grid, trusted blue, clear numbers',
    colors: ['#F7F9FC', '#FFFFFF', '#1D5BD8', '#0EA5A4', '#0F172A'], head: 'IBM Plex Sans Arabic SemiBold / Inter', body: 'IBM Plex Sans Arabic / Inter', dark: false,
    layout: 'a structured 12-column grid, clear section titles, trust badges and client logos, statistics, tidy tables and forms',
    match: /شرك|محاسب|استشار|محام|قانون|تأمين|بنك|مال|نظام|إدارة|ادارة|عياد|طب|مستشفى|crm|erp|company|consult|law|legal|finance|insurance|clinic|medical|dental|أسنان|اسنان|system|dashboard/i },
  { id: 'fresh-nature', ar: 'طبيعي ومنعش', en: 'Fresh and natural', moodAr: 'أخضر ورملي وصور مشرقة وهواء', moodEn: 'Green and sand, bright photos, airy',
    colors: ['#F6FAF5', '#FFFFFF', '#2F7D4F', '#E3B04B', '#1E2B22'], head: 'Almarai ExtraBold / Outfit', body: 'Almarai / Outfit', dark: false,
    layout: 'airy sections with organic curved dividers, bright natural photography, leaf-like accents, calm calls to action',
    match: /عضوي|طبيعي|أعشاب|اعشاب|زراع|مزرع|نبات|بيئ|صحة|تغذية|يوغا|organic|natural|herbal|farm|plant|eco|health|nutrition|yoga|wellness|عسل|honey/i },
  { id: 'playful-color', ar: 'مرح وملوّن', en: 'Playful and colourful', moodAr: 'ألوان زاهية وأشكال مرحة وحركة خفيفة', moodEn: 'Bright colours, playful shapes, light motion',
    colors: ['#FFFDF5', '#FFFFFF', '#FF5C8A', '#2EC4F1', '#26213A'], head: 'Baloo Bhaijaan 2 / Fredoka', body: 'Tajawal / Nunito', dark: false,
    layout: 'bouncy rounded shapes, sticker-like badges, bright colour sections, playful icons and cheerful micro-animations',
    match: /أطفال|اطفال|طفل|مدرس|تعليم|حفلات|مناسبات|هدايا|العاب أطفال|kids|children|school|education|party|events|gift|toys|candy|ice cream|آيس|ايس/i },
  { id: 'editorial', ar: 'تحريري أنيق', en: 'Editorial', moodAr: 'إحساس مجلة وعناوين نسخ وأحمر لافت', moodEn: 'Magazine feel, serif titles, a striking red',
    colors: ['#FBFAF7', '#FFFFFF', '#111111', '#D7263D', '#111111'], head: 'Noto Naskh Arabic Bold / Lora', body: 'Noto Naskh Arabic / Source Serif', dark: false,
    layout: 'a magazine layout with columns, big pull quotes, numbered articles, black rules and one red highlight colour',
    match: /مدون|مقال|مجلة|أخبار|اخبار|كاتب|كتاب|نشر|بودكاست|blog|magazine|news|writer|author|book|publish|podcast|portfolio|معرض أعمال|مصور|photograph/i },
  { id: 'tech-dark', ar: 'تقني داكن', en: 'Dark tech', moodAr: 'خلفية داكنة وتدرجات زرقاء وبنفسجية وزجاج', moodEn: 'Dark background, blue-violet gradients, glass',
    colors: ['#0B1020', '#131A2E', '#38BDF8', '#A855F7', '#E6EAF5'], head: 'Readex Pro Bold / Inter', body: 'Readex Pro / Inter', dark: true,
    layout: 'dark sections with soft gradient glows, glass-like cards, product screenshots, feature grids and code-like details',
    match: /تقني|برمج|تطبيق|ذكاء|منصة|سحاب|أمن|امن|بيانات|saas|software|app|ai|platform|cloud|security|data|crypto|tech|developer|api|hosting|استضافة/i },
  { id: 'heritage', ar: 'تراثي أصيل', en: 'Heritage', moodAr: 'زخارف هندسية ولون رملي وفيروزي', moodEn: 'Geometric patterns, sand and turquoise',
    colors: ['#F4ECDF', '#FFFAF2', '#6B3E26', '#1F8A8A', '#2A1D14'], head: 'Reem Kufi / Amiri', body: 'Almarai / Inter', dark: false,
    layout: 'subtle Arabic geometric patterns as section backgrounds, arched image frames, calligraphic headings and warm sand tones',
    match: /تراث|تراثي|عرب|خيام|تمور|تمر|بخور|عود|سجاد|حرف يدوي|سياح|رمضان|heritage|arabic|dates|oud|incense|carpet|handmade|craft|tour|desert|صحراء/i },
];

const BY_ID = new Map(DIRECTIONS.map((d) => [d.id, d]));
export const directionById = (id: unknown) => (typeof id === 'string' ? BY_ID.get(id) || null : null);

/** Three different directions that suit this request, best match first. */
export function pickDirections(text: string, kind = 'website'): Direction[] {
  const t = String(text || '').slice(0, 4000);
  const scored = DIRECTIONS.map((d, i) => ({ d, s: (d.match.test(t) ? 10 : 0) + (kind === 'system' && ['clean-pro', 'tech-dark'].includes(d.id) ? 6 : 0) + (kind === 'store' && ['bold-modern', 'warm-friendly'].includes(d.id) ? 2 : 0) - i * 0.01 }));
  scored.sort((a, b) => b.s - a.s);
  const out: Direction[] = [];
  for (const x of scored) if (x.s > 0 && out.length < 3) out.push(x.d);
  // always three different moods: fill with a light, a bold and a warm default
  for (const id of ['clean-pro', 'bold-modern', 'warm-friendly', 'calm-lux']) {
    if (out.length >= 3) break;
    const d = BY_ID.get(id)!;
    if (!out.includes(d)) out.push(d);
  }
  for (const d of DIRECTIONS) { if (out.length >= 3) break; if (!out.includes(d)) out.push(d); }
  return out.slice(0, 3);
}

/** The brief line for the chosen direction (English, for the model). */
export function directionBlock(id: unknown): string {
  const d = directionById(id);
  if (!d) return '';
  const [bg, surface, primary, accent, text] = d.colors;
  return `\n\nDESIGN DIRECTION CHOSEN BY THE OWNER: "${d.en}" (${d.moodEn}). Keep the whole project in this direction on every build and edit, unless the owner asks for a different look in this message. Colours: background ${bg}, surfaces ${surface}, primary ${primary}, accent ${accent}, text ${text} (derive tints, shades and hover states from them and keep WCAG AA contrast). Fonts: headings ${d.head}, body ${d.body} (load them from Google Fonts with Arabic subsets where they exist). Layout: ${d.layout}.${d.dark ? ' This is a dark design: dark backgrounds with light text.' : ''} When the owner's logo or brand kit gives colours, the logo colours win for primary and accent and this direction sets the mood, fonts and layout.`;
}
