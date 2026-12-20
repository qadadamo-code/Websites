import { briefMessage } from './prompt';
import { craftFor } from './craft';

// Real-model benchmark of the studio craft guide: the same fixed briefs are built twice, with the craft text and
// without it, and the two pages are measured the same way. The briefs are Najm's own; no customer text is used.

export type BenchBrief = { id: string; kind: 'website' | 'store' | 'menu' | 'booking' | 'landing' | 'system'; ar: string };
export type BenchVariant = 'craft' | 'plain';

export const BENCH_BRIEFS: BenchBrief[] = [
  { id: 'shawarma', kind: 'menu', ar: 'مطعم شاورما سوري في مدينة نصر اسمه «ركن الشام»: منيو بالأصناف والأسعار، عروض الوجبات، وطلب عبر واتساب' },
  { id: 'dental', kind: 'booking', ar: 'عيادة أسنان في المعادي اسمها «ابتسامة»: الخدمات، الأطباء، حجز موعد، وأسئلة شائعة' },
  { id: 'lawfirm', kind: 'website', ar: 'مكتب محاماة في الإسكندرية متخصص في قضايا الشركات والعقود: مجالات العمل، الفريق، وطلب استشارة' },
  { id: 'abaya', kind: 'store', ar: 'متجر عبايات اسمه «دار ليان»: تشكيلات بالألوان والمقاسات، سلة، وتوصيل داخل مصر مع الدفع عند الاستلام' },
  { id: 'gym', kind: 'landing', ar: 'صفحة هبوط لحملة إعلانية لصالة رياضية نسائية في التجمع: عرض اشتراك 3 شهور، ونموذج تسجيل' },
  { id: 'furniture', kind: 'website', ar: 'ورشة أثاث مودرن في دمياط تصنع غرف نوم وسفرة حسب الطلب: معرض أعمال، خطوات التنفيذ، وطلب معاينة' },
  { id: 'clinic-system', kind: 'system', ar: 'نظام لإدارة عيادة جلدية: مواعيد، ملفات المرضى، الفواتير والمدفوعات، وتقرير يومي' },
  { id: 'parts-system', kind: 'system', ar: 'نظام مخزون وفواتير لمحل قطع غيار سيارات: الأصناف والكميات، تنبيه النقص، فواتير البيع، العملاء والآجل' },
];

/** The build message for a brief. `plain` is the same message with the studio craft text taken out. */
export function benchMessage(b: BenchBrief, variant: BenchVariant): string {
  const full = briefMessage(b.ar, b.kind, null, null);
  if (variant === 'craft') return full;
  const craft = craftFor(b.kind, false);
  if (!full.includes(craft)) throw new Error('craft text not found in the brief');
  return full.replace(craft, '');
}

export type Signals = {
  bytes: number; sections: number; inlineSvg: number; images: number; keyframes: number; mediaQueries: number;
  scrollWork: boolean; sticky: boolean; forms: number; buttons: number; needs: number; hasViewport: boolean; rtl: boolean;
  bilingual: boolean; darkMode: boolean; dbCollections: number; scriptBytes: number; styleBytes: number; visibleChars: number; fakeProof: number;
};

const count = (s: string, re: RegExp) => (s.match(re) || []).length;

/** Countable facts about a built page. They describe what is in the code, not whether it looks good. */
export function signals(html: string): Signals {
  const h = html || '';
  const scripts = [...h.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]).join('\n');
  const styles = [...h.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join('\n');
  const visible = h.replace(/<(style|script|svg)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return {
    bytes: h.length,
    sections: count(h, /<section\b/gi),
    inlineSvg: count(h, /<svg\b/gi),
    images: count(h, /<img\b/gi),
    keyframes: count(styles, /@keyframes\b/g),
    mediaQueries: count(styles, /@media\b/g),
    scrollWork: /addEventListener\(\s*['"]scroll['"]|IntersectionObserver|animation-timeline/.test(scripts + styles),
    sticky: /position\s*:\s*sticky/.test(styles + h),
    forms: count(h, /<form\b/gi),
    buttons: count(h, /<button\b/gi),
    needs: count(h, /\sdata-najm-needs\b/g),
    hasViewport: /<meta[^>]+name=["']viewport["']/i.test(h),
    rtl: /<html[^>]*\sdir=["']rtl["']/i.test(h),
    bilingual: /data-(en|ar)=|setLang|toggleLang|data-lang/i.test(h),
    darkMode: /data-theme|prefers-color-scheme|\.dark\b/.test(h),
    dbCollections: new Set([...scripts.matchAll(/najm\.db\.(?:list|add|update|remove)\(\s*['"]([a-z][a-z0-9_]*)['"]/g)].map((m) => m[1])).size,
    scriptBytes: scripts.length,
    styleBytes: styles.length,
    visibleChars: visible.length,
    // Invented proof with no owner marker nearby: "+500 عميل", "10 سنوات خبرة", five-star quotes. A rough count, read with the page open.
    fakeProof: count(visible, /\+\s?\d{2,}|\d{2,}\s?\+|\d+\s*(سنة|سنوات|عام)\s*(خبرة|من الخبرة)|★★★★★/g),
  };
}

// Spending limit. Prices are the AI Gateway list prices per million tokens read on 20 Dec 2026 (upper regional
// price). The owner allowed 5 USD in total for this benchmark; the server refuses a run that could pass it.
export const BENCH_BUDGET_USD = 5;
export const BENCH_PRICE: Record<string, { in: number; out: number }> = {
  claude: { in: 2.2, out: 11 },
  gemini38: { in: 0.825, out: 4.125 },
};
export const BENCH_MAX_OUT = 48000;
const BENCH_IN_GUESS = 12000;

/** The most one run of this model can cost. */
export function benchWorstCase(model: string): number {
  const p = BENCH_PRICE[model];
  return p ? (BENCH_IN_GUESS * p.in + BENCH_MAX_OUT * p.out) / 1e6 : Infinity;
}

/** Estimated cost of a stored run. A run that failed without a token count is counted at the worst case, because a dropped request is still billed. */
export function benchCost(r: { model: string; in_tok: number; out_tok: number; outcome: string }): number {
  const p = BENCH_PRICE[r.model];
  if (!p) return 0;
  if (!r.in_tok && !r.out_tok) return r.outcome === 'ok' ? 0 : benchWorstCase(r.model);
  return (r.in_tok * p.in + r.out_tok * p.out) / 1e6;
}

/** May another run of this model start, given everything spent so far? */
export function benchAllowed(spentUsd: number, model: string): boolean {
  return spentUsd + benchWorstCase(model) <= BENCH_BUDGET_USD;
}
