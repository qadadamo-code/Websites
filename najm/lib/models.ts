// Models available through Vercel AI Gateway. Order of ALL = fallback order.
export const MODELS = {
  claude: { id: 'anthropic/claude-sonnet-5.5', ar: 'Claude', en: 'Claude', note: 'تصميم وكتابة عربي ممتازين' },
  gpt: { id: 'openai/gpt-5.5', ar: 'ChatGPT', en: 'ChatGPT', note: 'قوي بالمنطق والأنظمة' },
  gemini: { id: 'google/gemini-3.1-pro-preview', ar: 'Gemini', en: 'Gemini', note: 'سريع ومتوازن' },
  fast: { id: 'google/gemini-3-flash', ar: 'سريع', en: 'Fast', note: 'الأسرع والأوفر' },
} as const;
export type ModelKey = keyof typeof MODELS | 'auto';
export const MODEL_KEYS: ModelKey[] = ['auto', 'claude', 'gpt', 'gemini', 'fast'];

export function modelChain(key: string | null | undefined): string[] {
  const primary = process.env.NAJM_MODEL || MODELS.claude.id;
  const all = [primary, MODELS.claude.id, MODELS.gpt.id, MODELS.gemini.id, MODELS.fast.id];
  const first = key && key !== 'auto' && key in MODELS ? MODELS[key as keyof typeof MODELS].id : primary;
  return [first, ...all.filter((m) => m !== first)].filter((m, i, a) => a.indexOf(m) === i);
}
export const FAST_MODEL = MODELS.fast.id;
export const VOICE_MODEL = 'google/gemini-2.5-flash';

export function gatewayErrorCode(e: unknown): string {
  const s = String((e as { message?: string })?.message || e);
  if (/free tier|credit|top-up|insufficient|payment|quota/i.test(s)) return 'GATEWAY_CREDIT';
  return 'FAILED';
}
