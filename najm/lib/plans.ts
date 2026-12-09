export type Plan = { id: string; ar: string; en: string; price: number; credits: number; featuresAr: string[]; featuresEn: string[]; highlight?: boolean };
export const PLANS: Plan[] = [
  { id: 'free', ar: 'مجاني', en: 'Free', price: 0, credits: 1000,
    featuresAr: ['معاينة لشكل موقعك العام: الواجهة وقسم واحد', 'بالنماذج الاقتصادية فقط', 'التعديل والنشر وتفعيل المزايا في الباقات المدفوعة'],
    featuresEn: ['A preview of your site’s general look: hero + one section', 'Economical models only', 'Editing, publishing and features on paid plans'] },
  { id: 'start', ar: 'بداية', en: 'Start', price: 499, credits: 3000,
    featuresAr: ['3,000 نجمة شهرياً', 'ربط نطاقك الخاص', 'بلا شارة نجم', 'دعم فني عبر واتساب'],
    featuresEn: ['3,000 stars / month', 'Connect your own domain', 'No Najm badge', 'WhatsApp support'], highlight: true },
  { id: 'pro', ar: 'احترافي', en: 'Pro', price: 999, credits: 9000,
    featuresAr: ['9,000 نجمة شهرياً', 'مشاريع بلا حد', 'تنزيل الكود كاملاً', 'أولوية في الدعم الفني'],
    featuresEn: ['9,000 stars / month', 'Unlimited projects', 'Full code download', 'Priority support'] },
  { id: 'business', ar: 'أعمال', en: 'Business', price: 2450, credits: 24000,
    featuresAr: ['24,000 نجمة شهرياً', 'جميع مزايا الاحترافي', 'تقارير ومساعدون أذكياء لكل مشاريعك', 'مدير حساب من بلانت'],
    featuresEn: ['24,000 stars / month', 'Everything in Pro', 'Reports & AI team for all projects', 'Planet account manager'] },
];
// Add-on (not a main plan): Najm team on WhatsApp
export const WA_ADDON = { id: 'wa', ar: 'فريق نجم على واتساب', en: 'Najm team on WhatsApp', price: 1199, msgs: 600, designs: 25 };
export const DFY_PRICE = 9299;
