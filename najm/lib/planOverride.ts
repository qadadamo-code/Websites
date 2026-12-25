import { PLANS, PACKS, WA_ADDON, type Plan } from './plans';

// Plan prices and stars can be changed from the admin console without a deploy. The override lives in
// najm_settings ('plans_override') and is read through the public RPC najm_plans_public. Anything missing
// from it falls back to the defaults in lib/plans.ts. Card (Paddle) prices are fixed in Paddle: the
// override changes transfer prices (EGP) and the stars a plan or pack gives, nothing on the card side.
export type PlansDoc = {
  plans?: Record<string, { price: number; credits: number }>;
  packs?: Record<string, { stars: number; price: number }>;
  wa?: { price: number };
  updated_at?: string;
};
export type Pack = (typeof PACKS)[number];
export type EffectivePlans = { PLANS: Plan[]; PACKS: Pack[]; WA_ADDON: typeof WA_ADDON; doc: PlansDoc | null; overridden: boolean };

const num = (v: unknown, min: number) => (typeof v === 'number' && Number.isFinite(v) && v >= min ? Math.round(v) : null);
const starsLine = (n: number): [string, string] => [`${n.toLocaleString('en-US')} نجمة شهرياً`, `${n.toLocaleString('en-US')} stars / month`];

/** Defaults from lib/plans.ts with the admin override applied on top. */
export function effectivePlans(raw: unknown): EffectivePlans {
  const doc = raw && typeof raw === 'object' ? (raw as PlansDoc) : null;
  if (!doc) return { PLANS, PACKS: [...PACKS], WA_ADDON, doc: null, overridden: false };
  const plans = PLANS.map((p) => {
    const o = doc.plans?.[p.id];
    if (!o || p.id === 'free') return p;
    const price = num(o.price, 1) ?? p.price; const credits = num(o.credits, 0) ?? p.credits;
    // the first feature line of a paid plan states its monthly stars: keep it in step with the override
    const [ar, en] = starsLine(credits);
    return { ...p, price, credits, featuresAr: [ar, ...p.featuresAr.slice(1)], featuresEn: [en, ...p.featuresEn.slice(1)] };
  });
  const packs = PACKS.map((k) => {
    const o = doc.packs?.[k.id];
    return o ? { ...k, stars: num(o.stars, 1) ?? k.stars, price: num(o.price, 1) ?? k.price } : k;
  });
  const wa = { ...WA_ADDON, price: num(doc.wa?.price, 1) ?? WA_ADDON.price };
  return { PLANS: plans, PACKS: packs, WA_ADDON: wa, doc, overridden: true };
}

/** Full override document for the current values (what the admin editor saves). */
export function toDoc(e: { PLANS: Plan[]; PACKS: Pack[]; WA_ADDON: { price: number } }): PlansDoc {
  return {
    plans: Object.fromEntries(e.PLANS.filter((p) => p.id !== 'free').map((p) => [p.id, { price: p.price, credits: p.credits }])),
    packs: Object.fromEntries(e.PACKS.map((k) => [k.id, { stars: k.stars, price: k.price }])),
    wa: { price: e.WA_ADDON.price },
  };
}
