// Models available through Vercel AI Gateway. Order of ALL = fallback order.
type M = { id: string; ar: string; en: string; by: string; credits: number; tagAr: string; tagEn: string; noteAr: string; noteEn: string; max?: number };
// Credits per build/edit ≈ gateway cost of a typical build (15k in + 25k out tokens) × 4,250, rounded, min 150 (keeps ~70% margin).
export const MODELS = {
  fast: { id: 'google/gemini-3-flash', ar: 'نجم السريع', en: 'Najm Fast', by: 'Google Gemini 3 Flash', credits: 350, tagAr: 'الافتراضي', tagEn: 'Default', noteAr: 'سريع ومتوازن، بتصميم جيد وكلفة منخفضة. الأنسب لمعظم المواقع.', noteEn: 'Fast and balanced, good design for little. Best for most sites.' },
  haiku: { id: 'anthropic/claude-haiku-5.5', ar: 'Claude Haiku', en: 'Claude Haiku', by: 'Anthropic', credits: 150, tagAr: 'الأوفر', tagEn: 'Cheapest', noteAr: 'الأقل كلفة والأسرع. مناسب للتعديلات الصغيرة والنصوص العربية.', noteEn: 'Cheapest and fastest. Great for small edits and Arabic copy.' },
  deepseek: { id: 'deepseek/deepseek-v4-flash', ar: 'DeepSeek V4', en: 'DeepSeek V4', by: 'DeepSeek', credits: 150, tagAr: 'اقتصادي', tagEn: 'Budget', noteAr: 'اقتصادي جداً وقوي في الكود والمنطق. مناسب للأنظمة البسيطة.', noteEn: 'Very cheap and strong at code and logic. Good for simple systems.' },
  qwen: { id: 'alibaba/qwen3.7-plus', ar: 'Qwen Plus', en: 'Qwen Plus', by: 'Alibaba', credits: 200, tagAr: 'اقتصادي', tagEn: 'Budget', noteAr: 'منخفض الكلفة وجيد في العربية والصفحات الطويلة.', noteEn: 'Cheap, decent Arabic and long pages.' },
  gptmini: { id: 'openai/gpt-5-mini', ar: 'GPT-5 mini', en: 'GPT-5 mini', by: 'OpenAI', credits: 250, tagAr: 'اقتصادي', tagEn: 'Budget', noteAr: 'نسخة خفيفة من GPT، دقيق في تنفيذ الطلبات المحددة.', noteEn: 'Light ChatGPT, precise at following specific requests.' },
  mistral: { id: 'mistral/mistral-large-4', ar: 'Mistral Large', en: 'Mistral Large', by: 'Mistral', credits: 300, tagAr: 'متوازن', tagEn: 'Balanced', noteAr: 'متوازن وسريع، بكتابة دقيقة بالإنجليزية والفرنسية.', noteEn: 'Balanced and fast, clean English/French copy.' },
  minimax: { id: 'minimax/minimax-m4', ar: 'MiniMax M4', en: 'MiniMax M4', by: 'MiniMax', credits: 400, tagAr: 'متوازن', tagEn: 'Balanced', noteAr: 'قوي في الواجهات والتفاعلات بكلفة معتدلة.', noteEn: 'Strong at UI and interactions, fair price.' },
  gemini38: { id: 'google/gemini-3.8-flash', ar: 'Gemini 3.8 Flash', en: 'Gemini 3.8 Flash', by: 'Google', credits: 450, tagAr: 'أحدث Flash', tagEn: 'Newest Flash', noteAr: 'أحدث نماذج Flash من Google، أفضل من السريع في التصميم والصور.', noteEn: 'Newest Google Flash, smarter design than Fast.' },
  kimi: { id: 'moonshotai/kimi-k2.6', ar: 'Kimi K2.6', en: 'Kimi K2.6', by: 'Moonshot', credits: 500, tagAr: 'كود قوي', tagEn: 'Strong code', noteAr: 'قوي جداً في الكود الطويل والأنظمة ولوحات التحكم.', noteEn: 'Very strong at long code, systems and dashboards.' },
  gemini: { id: 'google/gemini-3.1-pro-preview', ar: 'Gemini Pro', en: 'Gemini Pro', by: 'Google', credits: 1300, tagAr: 'احترافي', tagEn: 'Pro', noteAr: 'دقيق وشامل، ويفهم الصور والملفات والقوائم المرفقة جيداً.', noteEn: 'Smart and thorough, great with attached images, files and menus.' },
  claude: { id: 'anthropic/claude-sonnet-5.5', ar: 'Claude Sonnet', en: 'Claude Sonnet', by: 'Anthropic', credits: 1300, tagAr: 'أفضل تصميم', tagEn: 'Best design', noteAr: 'الأفضل في التصميم والكتابة العربية الطبيعية. يُنصح به للمواقع المهمة.', noteEn: 'Best taste in design and natural Arabic copy. Recommended for important sites.' },
  opus: { id: 'anthropic/claude-opus-5.5', ar: 'Claude Opus', en: 'Claude Opus', by: 'Anthropic', credits: 2400, tagAr: 'متقدم', tagEn: 'Premium', noteAr: 'تصميم راقٍ وتفاصيل دقيقة، للمواقع الكبيرة والأنظمة المعقدة.', noteEn: 'Premium, very detailed, for big sites and complex systems.' },
  gpt: { id: 'openai/gpt-5.5', ar: 'ChatGPT 5.5', en: 'ChatGPT 5.5', by: 'OpenAI', credits: 3000, tagAr: 'منطق وأنظمة', tagEn: 'Logic & systems', noteAr: 'الأقوى في المنطق والحسابات، مناسب لأنظمة المحاسبة والمخزون وتخطيط الموارد.', noteEn: 'Strongest at logic and calculations, great for accounting, stock and ERP.' },
  fable: { id: 'anthropic/claude-fable-5.2', ar: 'Claude Fable', en: 'Claude Fable', by: 'Anthropic', credits: 4800, tagAr: 'الأقوى', tagEn: 'Most powerful', noteAr: 'أقوى نموذج متاح، لأعلى جودة ممكنة.', noteEn: 'The most capable model. When you want the very best, no compromise.' },
} satisfies Record<string, M>;
export type ModelKey = keyof typeof MODELS | 'auto';
export const MODEL_KEYS = (Object.keys(MODELS) as (keyof typeof MODELS)[]).sort((a, b) => MODELS[a].credits - MODELS[b].credits);

// 'auto' = best value (fast). Fallbacks never go to a model that costs more credits than the chosen one.
export function modelKey(key: string | null | undefined): keyof typeof MODELS {
  return key && key !== 'auto' && key in MODELS ? (key as keyof typeof MODELS) : 'fast';
}
export function creditsFor(key: string | null | undefined): number {
  return MODELS[modelKey(key)].credits;
}
export function modelChain(key: string | null | undefined): string[] {
  const k = modelKey(key);
  const max = MODELS[k].credits;
  // One quick, capable stand-in, then the default, then the safety net. Every extra model in a chain is a full extra bill
  // when the one before it fails, so the chain is short and holds only models that answer in about a minute.
  const steps = [MODELS[k].id, ...(max > MODELS.gemini38.credits ? [MODELS.gemini38.id] : []), ...(max >= MODELS.fast.credits ? [MODELS.fast.id] : []), 'google/gemini-2.5-flash'];
  return steps.filter((m, i, a) => a.indexOf(m) === i);
}
// Credits for the light AI actions (Gemini Flash; ~70%+ margin at 10 credits = 0.83 EGP, 1 USD = 52 EGP)
export const ACTION_CREDITS = { ask: 35, content: 85, chat: 17, report: 17 };
export const FAST_MODEL = MODELS.fast.id;
/** Short answers (reports, chat replies, help): the fast model thinks before it writes and that thinking is counted inside
 *  maxOutputTokens, so with a small limit the visible answer was cut after a line or two. Keep the thinking small. */
export const LIGHT_THINKING = { google: { thinkingConfig: { thinkingLevel: 'low' } }, vertex: { thinkingConfig: { thinkingLevel: 'low' } } };
/** True when a model stopped because it was done, not because it ran out of room or failed. */
export const finishedWell = (reason: unknown) => reason === 'stop' || reason === 'tool-calls';
/** Free accounts may only use models up to this listed price (fast, Haiku, DeepSeek, Qwen, GPT mini, Mistral, MiniMax, Gemini 3.8 Flash). */
export const FREE_MAX_CREDITS = 450;
export const VOICE_MODEL = 'google/gemini-2.5-flash';

export function gatewayErrorCode(e: unknown): string {
  const s = String((e as { message?: string })?.message || e);
  if (/^BROKEN$/.test(s)) return 'BROKEN';
  if (/TIMEOUT|aborted|timed out/i.test(s)) return 'TIMEOUT';
  if (/free tier|credit|top-up|insufficient|payment|quota/i.test(s)) return 'GATEWAY_CREDIT';
  return 'FAILED';
}

/** Smallest share of the model price an edit can cost (a tiny text change). */
export const EDIT_MIN_SHARE = 0.2;
export function editMinFor(key: string | null | undefined): number {
  return Math.max(30, Math.round((creditsFor(key) * EDIT_MIN_SHARE) / 10) * 10);
}
/** How much of the page an edit really changed, 0..1 (line based, cheap). */
export function changeRatio(before: string, after: string): number {
  const norm = (h: string) => h.split('\n').map((l) => l.trim()).filter(Boolean);
  const a = norm(before), b = norm(after);
  const setA = new Set(a), setB = new Set(b);
  let changed = 0, total = 0;
  for (const l of b) { total += l.length; if (!setA.has(l)) changed += l.length; }
  for (const l of a) { if (!setB.has(l)) changed += l.length * 0.5; }
  return total ? Math.min(1, changed / total) : 1;
}
/** Edits are billed by the size of the change: min share for tiny edits, full price once ~45% of the page changed. */
export function editCost(key: string | null | undefined, ratio: number): number {
  const full = creditsFor(key), min = editMinFor(key);
  const c = min + (full - min) * Math.min(1, ratio / 0.45);
  return Math.min(full, Math.max(min, Math.round(c / 10) * 10));
}

/** A full site build is about this many output tokens: that build costs the model's listed price. */
export const REF_OUT_TOKENS = 16000;
/** Reading (input) tokens cost 1/15 of writing tokens. */
export const IN_SHARE = 1 / 15;
/** Real cost of one run from the tokens the model actually used (no cap). */
export function usageCost(key: string | null | undefined, inTok: number, outTok: number): number {
  const full = creditsFor(key), per = full / REF_OUT_TOKENS;
  return Math.max(5, Math.ceil(outTok * per + inTok * per * IN_SHARE));
}
/** Live estimate while streaming (about 3.6 characters per token). */
export function liveCost(key: string | null | undefined, inChars: number, outChars: number): number {
  return usageCost(key, inChars / 3.6, outChars / 3.6);
}
