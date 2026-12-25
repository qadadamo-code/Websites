export type Plan = { id: string; ar: string; en: string; price: number; credits: number; featuresAr: string[]; featuresEn: string[]; highlight?: boolean };
export const PLANS: Plan[] = [
  { id: 'free', ar: 'مجاني', en: 'Free', price: 0, credits: 1000,
    featuresAr: ['تصميم موقعك: الهوية والواجهة الرئيسية', 'نشر تصميمك الأول مجاناً 7 أيام بشارة نجم', 'بالنماذج الاقتصادية فقط', 'التعديل وتفعيل المزايا في الباقات المدفوعة'],
    featuresEn: ['Your site design: identity and main screen', 'Publish your first design free for 7 days with the Najm badge', 'Economical models only', 'Editing and features on paid plans'] },
  { id: 'start', ar: 'بداية', en: 'Start', price: 499, credits: 3000,
    featuresAr: ['3,000 نجمة شهرياً', 'ربط نطاقك الخاص', 'بلا شارة نجم', 'دعم داخل المنصة'],
    featuresEn: ['3,000 stars / month', 'Connect your own domain', 'No Najm badge', 'In-app support'], highlight: true },
  { id: 'pro', ar: 'احترافي', en: 'Pro', price: 999, credits: 9000,
    featuresAr: ['9,000 نجمة شهرياً', 'موقع أو نظام بمزايا متقدمة', 'تنزيل الكود كاملاً', 'أولوية في الدعم الفني'],
    featuresEn: ['9,000 stars / month', 'A site or system with advanced features', 'Full code download', 'Priority support'] },
  { id: 'business', ar: 'أعمال', en: 'Business', price: 2450, credits: 24000,
    featuresAr: ['24,000 نجمة شهرياً', 'جميع مزايا الاحترافي', 'تقارير ونجم مساعداً لكل مشاريعك', 'أولوية قصوى في الدعم'],
    featuresEn: ['24,000 stars / month', 'Everything in Pro', 'Reports and Najm for all projects', 'Top-priority support'] },
];
// Add-on (not a main plan): Najm team on WhatsApp
export const WA_ADDON = { id: 'wa', ar: 'نجم على واتساب', en: 'Najm on WhatsApp', price: 1199, msgs: 600, designs: 25 };
export const DFY_PRICE = 9299;

// Star top-up packs (one-off, no plan change) and annual billing (pay 10 months, get 12).
export const PACKS = [
  { id: 'p1', stars: 1000, price: 249 },
  { id: 'p3', stars: 3000, price: 649 },
  { id: 'p8', stars: 8000, price: 1499 },
];
export const ANNUAL_PAID_MONTHS = 10;

// How many built sites a paid plan covers at one time. Free accounts and admins are not limited here (free is limited by its balance).
export const SITE_LIMIT: Record<string, number> = { start: 1, pro: 1, business: 5 };
export function siteLimit(plan: string | null | undefined, isAdmin?: boolean | null): number | null {
  if (isAdmin) return null;
  return SITE_LIMIT[String(plan || '')] ?? null;
}
