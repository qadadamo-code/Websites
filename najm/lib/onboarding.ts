// Welcome questions shown once after sign-up. Answers personalise the first screen and feed an anonymous survey for the admin.
export type ObOpt = { id: string; ar: string; en: string; icon: string };
export type ObStep = { key: 'role' | 'goal' | 'field' | 'source'; ar: string; en: string; subAr: string; subEn: string; opts: ObOpt[] };

export const OB_STEPS: ObStep[] = [
  { key: 'role', ar: 'ما الذي يصفك؟', en: 'Which describes you best?', subAr: 'لأعرض لك ما يناسب عملك.', subEn: 'So I show what fits your work.', opts: [
    { id: 'business', ar: 'صاحب نشاط', en: 'Business owner', icon: 'store' },
    { id: 'brand', ar: 'صاحب علامة', en: 'Brand owner', icon: 'gem' },
    { id: 'marketer', ar: 'مسوّق', en: 'Marketer', icon: 'megaphone' },
    { id: 'dev', ar: 'مبرمج', en: 'Developer', icon: 'code' },
    { id: 'designer', ar: 'مصمم', en: 'Designer', icon: 'pen' },
    { id: 'other', ar: 'غير ذلك', en: 'Something else', icon: 'user' },
  ] },
  { key: 'goal', ar: 'ما أول شيء تريد بناءه؟', en: 'What do you want to build first?', subAr: 'سأجهّز لك مثالاً قريباً منه.', subEn: 'I will prepare a close example.', opts: [
    { id: 'website', ar: 'موقع تعريفي', en: 'Website', icon: 'globe' },
    { id: 'store', ar: 'متجر', en: 'Store', icon: 'bag' },
    { id: 'menu', ar: 'قائمة مطعم', en: 'Restaurant menu', icon: 'utensils' },
    { id: 'booking', ar: 'حجوزات', en: 'Bookings', icon: 'calendar' },
    { id: 'system', ar: 'نظام إدارة', en: 'Business system', icon: 'layout' },
    { id: 'unsure', ar: 'لم أقرر بعد', en: 'Not sure yet', icon: 'sparkles' },
  ] },
  { key: 'field', ar: 'ما مجال عملك؟', en: 'What is your field?', subAr: 'لأقترح أفكاراً من مجالك.', subEn: 'So my ideas come from your field.', opts: [
    { id: 'food', ar: 'مطاعم وكافيهات', en: 'Restaurants and cafes', icon: 'coffee' },
    { id: 'retail', ar: 'متاجر وتجزئة', en: 'Retail', icon: 'bag' },
    { id: 'services', ar: 'خدمات ومكاتب', en: 'Services', icon: 'briefcase' },
    { id: 'health', ar: 'صحة وتجميل', en: 'Health and beauty', icon: 'heart' },
    { id: 'education', ar: 'تعليم وتدريب', en: 'Education', icon: 'book' },
    { id: 'other', ar: 'مجال آخر', en: 'Another field', icon: 'grid' },
  ] },
  { key: 'source', ar: 'كيف عرفت نجم؟', en: 'How did you hear about Najm?', subAr: 'آخر سؤال.', subEn: 'Last one.', opts: [
    { id: 'social', ar: 'وسائل التواصل', en: 'Social media', icon: 'share' },
    { id: 'ad', ar: 'إعلان', en: 'An ad', icon: 'megaphone' },
    { id: 'friend', ar: 'صديق أو زميل', en: 'A friend', icon: 'users' },
    { id: 'search', ar: 'بحث على الإنترنت', en: 'Web search', icon: 'search' },
    { id: 'other', ar: 'طريقة أخرى', en: 'Another way', icon: 'grid' },
  ] },
];

// One ready request per goal and field, typed into the home box after the questions.
const FIELD_AR: Record<string, string> = { food: 'مطعم', retail: 'متجر ملابس', services: 'مكتب خدمات', health: 'عيادة تجميل', education: 'مركز تدريب', other: 'نشاط تجاري' };
const FIELD_EN: Record<string, string> = { food: 'a restaurant', retail: 'a clothing shop', services: 'a services office', health: 'a beauty clinic', education: 'a training centre', other: 'a business' };
export function obStarter(goal: string | null, field: string | null, lang: 'ar' | 'en'): { kind: string; text: string } | null {
  if (!goal || goal === 'unsure' || !field) return null;
  const a = FIELD_AR[field] || FIELD_AR.other, e = FIELD_EN[field] || FIELD_EN.other;
  const ar: Record<string, string> = {
    website: `موقع تعريفي ل${a}: من نحن، الخدمات بالصور، آراء العملاء، وزر تواصل عبر واتساب`,
    store: `متجر إلكتروني ل${a}: أقسام المنتجات بالصور والأسعار، سلة مشتريات، وتوصيل مع دفع عند الاستلام`,
    menu: `قائمة إلكترونية ل${a}: الأصناف بالصور والأسعار، عروض اليوم، وطلب عبر واتساب`,
    booking: `نظام حجز ل${a}: اختيار الخدمة والموعد المتاح، تأكيد فوري، وتذكير قبل الموعد`,
    system: `نظام إدارة ل${a}: العملاء، الفواتير، المخزون، وتقرير يومي بالأرقام`,
  };
  const en: Record<string, string> = {
    website: `A website for ${e}: about, services with photos, customer reviews and a WhatsApp contact button`,
    store: `An online store for ${e}: product sections with photos and prices, cart, delivery and cash on delivery`,
    menu: `A digital menu for ${e}: items with photos and prices, daily offers and WhatsApp ordering`,
    booking: `A booking system for ${e}: pick a service and a free slot, instant confirmation and a reminder`,
    system: `A management system for ${e}: customers, invoices, stock and a daily report`,
  };
  const text = (lang === 'ar' ? ar : en)[goal];
  return text ? { kind: goal, text } : null;
}
