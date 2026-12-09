// Models available through Vercel AI Gateway. Order of ALL = fallback order.
export const MODELS = {
  claude: { id: 'anthropic/claude-sonnet-5.5', ar: 'Claude', en: 'Claude', note: 'تصميم وكتابة عربي ممتازين', credits: 75 },
  gpt: { id: 'openai/gpt-5.5', ar: 'ChatGPT', en: 'ChatGPT', note: 'قوي بالمنطق والأنظمة', credits: 180 },
  gemini: { id: 'google/gemini-3.1-pro-preview', ar: 'Gemini', en: 'Gemini', note: 'قوي ومتوازن', credits: 75 },
  fast: { id: 'google/gemini-3-flash', ar: 'سريع', en: 'Fast', note: 'الأسرع والأوفر', credits: 18 },
} as const;
export type ModelKey = keyof typeof MODELS | 'auto';
export const MODEL_KEYS: (keyof typeof MODELS)[] = ['fast', 'gemini', 'claude', 'gpt'];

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
  const rest = (Object.keys(MODELS) as (keyof typeof MODELS)[])
    .filter((x) => x !== k && MODELS[x].credits <= max)
    .sort((a, b) => MODELS[b].credits - MODELS[a].credits)
    .map((x) => MODELS[x].id);
  return [MODELS[k].id, ...rest, 'google/gemini-2.5-flash'].filter((m, i, a) => a.indexOf(m) === i);
}
// Credits for the light AI actions (Gemini Flash; ~70% margin at 1 credit = 0.85 EGP, 1 USD = 52 EGP)
export const ACTION_CREDITS = { ask: 2, content: 4, chat: 1, report: 1 };
export const FAST_MODEL = MODELS.fast.id;
export const VOICE_MODEL = 'google/gemini-2.5-flash';

export function gatewayErrorCode(e: unknown): string {
  const s = String((e as { message?: string })?.message || e);
  if (/free tier|credit|top-up|insufficient|payment|quota/i.test(s)) return 'GATEWAY_CREDIT';
  return 'FAILED';
}
