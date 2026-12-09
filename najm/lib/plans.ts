export type Plan = { id: string; ar: string; en: string; price: number; credits: number; featuresAr: string[]; featuresEn: string[]; highlight?: boolean };
export const PLANS: Plan[] = [
  { id: 'free', ar: 'مجاني', en: 'Free', price: 0, credits: 60,
    featuresAr: ['60 كريدت للتجربة (3 بناء أو تعديل بالموديل السريع)', 'موقع منشور على رابط najm', 'شارة «مبني بنجم»'],
    featuresEn: ['60 credits to try (3 fast builds or edits)', 'Published on a najm link', '“Built with Najm” badge'] },
  { id: 'start', ar: 'بداية', en: 'Start', price: 299, credits: 300,
    featuresAr: ['300 كريدت شهرياً', 'ربط دومينك الخاص', 'بدون شارة نجم', 'دعم على الواتساب'],
    featuresEn: ['300 credits / month', 'Connect your own domain', 'No Najm badge', 'WhatsApp support'], highlight: true },
  { id: 'pro', ar: 'برو', en: 'Pro', price: 799, credits: 940,
    featuresAr: ['940 كريدت شهرياً', 'مواقع ومشاريع بلا حدود', 'تنزيل الكود كامل', 'أولوية بالدعم الفني'],
    featuresEn: ['940 credits / month', 'Unlimited projects', 'Full code download', 'Priority support'] },
  { id: 'business', ar: 'بزنس', en: 'Business', price: 1999, credits: 2350,
    featuresAr: ['2350 كريدت شهرياً', 'كل مزايا برو', 'تقارير وفريق ذكي لكل مشاريعك', 'مدير حساب من بلانت'],
    featuresEn: ['2,350 credits / month', 'Everything in Pro', 'Reports & AI team for all projects', 'Planet account manager'] },
];
export const DFY_PRICE = 5455;
