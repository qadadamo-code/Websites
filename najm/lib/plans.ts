export type Plan = { id: string; ar: string; en: string; price: number; credits: number; featuresAr: string[]; featuresEn: string[]; highlight?: boolean };
export const PLANS: Plan[] = [
  { id: 'free', ar: 'مجاني', en: 'Free', price: 0, credits: 1000,
    featuresAr: ['1,000 كريدت للتجربة (بناء وتعديل بالموديل السريع)', 'موقع منشور على رابط najm', 'شارة «مبني بنجم»'],
    featuresEn: ['1,000 credits to try (a fast build and an edit)', 'Published on a najm link', '“Built with Najm” badge'] },
  { id: 'start', ar: 'بداية', en: 'Start', price: 499, credits: 3000,
    featuresAr: ['3,000 كريدت شهرياً', 'ربط دومينك الخاص', 'بدون شارة نجم', 'دعم على الواتساب'],
    featuresEn: ['3,000 credits / month', 'Connect your own domain', 'No Najm badge', 'WhatsApp support'], highlight: true },
  { id: 'pro', ar: 'برو', en: 'Pro', price: 999, credits: 9000,
    featuresAr: ['9,000 كريدت شهرياً', 'مواقع ومشاريع بلا حدود', 'تنزيل الكود كامل', 'أولوية بالدعم الفني'],
    featuresEn: ['9,000 credits / month', 'Unlimited projects', 'Full code download', 'Priority support'] },
  { id: 'business', ar: 'بزنس', en: 'Business', price: 2450, credits: 24000,
    featuresAr: ['24,000 كريدت شهرياً', 'كل مزايا برو', 'تقارير وفريق ذكي لكل مشاريعك', 'مدير حساب من بلانت'],
    featuresEn: ['24,000 credits / month', 'Everything in Pro', 'Reports & AI team for all projects', 'Planet account manager'] },
];
// Add-on (not a main plan): Najm team on WhatsApp
export const WA_ADDON = { id: 'wa', ar: 'فريق نجم على واتساب', en: 'Najm team on WhatsApp', price: 1199, msgs: 600, designs: 25 };
export const DFY_PRICE = 9299;
