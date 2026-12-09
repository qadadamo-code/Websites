export type Plan = { id: string; ar: string; en: string; price: number; credits: number; featuresAr: string[]; featuresEn: string[]; highlight?: boolean };
export const COST = { create: 10, edit: 3 };
export const PLANS: Plan[] = [
  { id: 'free', ar: 'مجاني', en: 'Free', price: 0, credits: 30,
    featuresAr: ['30 كريدت للتجربة', 'موقع منشور على رابط najm', 'شارة «مبني بنجم»'],
    featuresEn: ['30 credits to try', 'Published on a najm link', '“Built with Najm” badge'] },
  { id: 'start', ar: 'بداية', en: 'Start', price: 299, credits: 300,
    featuresAr: ['300 كريدت شهرياً', 'ربط دومينك الخاص', 'بدون شارة نجم', 'دعم على الواتساب'],
    featuresEn: ['300 credits / month', 'Connect your own domain', 'No Najm badge', 'WhatsApp support'], highlight: true },
  { id: 'pro', ar: 'برو', en: 'Pro', price: 799, credits: 1000,
    featuresAr: ['1000 كريدت شهرياً', 'مواقع ومشاريع بلا حدود', 'تنزيل الكود كامل', 'أولوية بالدعم الفني'],
    featuresEn: ['1,000 credits / month', 'Unlimited projects', 'Full code download', 'Priority support'] },
];
export const DFY_PRICE = 5455;
