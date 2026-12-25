// Search-readiness check of a built page before it goes live. Pure string checks in the browser, costs nothing.
export type SeoItem = { id: string; ok: boolean; ar: string; en: string; fixAr?: string; fixEn?: string; where: 'settings' | 'page' };

const txt = (s: string) => s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

export function seoCheck(html: string, memory: Record<string, unknown> | null | undefined): SeoItem[] {
  const m = memory || {};
  const title = str(m.seo_title) || txt((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '');
  const metaDesc = (html.match(/<meta[^>]+name=["']description["'][^>]*>/i) || [''])[0];
  const desc = str(m.seo_desc) || ((metaDesc.match(/content=["']([^"']*)["']/i) || [])[1] || '').trim();
  const ogImg = /^https:\/\//.test(str(m.seo_image)) || /<meta[^>]+property=["']og:image["'][^>]+content=["']https?:\/\//i.test(html);
  const h1 = (html.match(/<h1[\s>]/gi) || []).length;
  const imgs = html.match(/<img\b[^>]*>/gi) || [];
  const noAlt = imgs.filter((i) => !/\balt=["'][^"']+["']/i.test(i)).length;
  const lang = /<html[^>]+\blang=["'][a-z-]{2,}["']/i.test(html);
  const icon = /^https:\/\//.test(str(m.seo_icon));
  return [
    { id: 'title', where: 'settings', ok: title.length >= 10 && title.length <= 65,
      ar: !title ? 'عنوان الصفحة غير موجود' : title.length < 10 ? 'عنوان الصفحة قصير جداً' : title.length > 65 ? 'عنوان الصفحة أطول من اللازم' : 'عنوان الصفحة مناسب', en: !title ? 'Page title is missing' : title.length < 10 ? 'Page title is too short' : title.length > 65 ? 'Page title is too long' : 'Page title is good',
      fixAr: 'اكتب عنواناً من 10 إلى 65 حرفاً يذكر اسم نشاطك وما يقدمه.', fixEn: 'Write a 10 to 65 character title naming your business and what it offers.' },
    { id: 'desc', where: 'settings', ok: desc.length >= 50 && desc.length <= 170,
      ar: !desc ? 'وصف الصفحة غير موجود' : desc.length < 50 ? 'وصف الصفحة قصير جداً' : desc.length > 170 ? 'وصف الصفحة أطول من اللازم' : 'وصف الصفحة مناسب', en: !desc ? 'Description is missing' : desc.length < 50 ? 'Description is too short' : desc.length > 170 ? 'Description is too long' : 'Description is good',
      fixAr: 'اكتب وصفاً من 50 إلى 170 حرفاً يظهر تحت العنوان في نتائج البحث.', fixEn: 'Write a 50 to 170 character description shown under the title in search results.' },
    { id: 'image', where: 'settings', ok: ogImg, ar: ogImg ? 'صورة المشاركة موجودة' : 'لا توجد صورة مشاركة', en: ogImg ? 'Share image is set' : 'No share image',
      fixAr: 'أضف صورة تظهر عند مشاركة الرابط في واتساب ووسائل التواصل.', fixEn: 'Add an image shown when the link is shared on WhatsApp and social media.' },
    { id: 'icon', where: 'settings', ok: icon, ar: icon ? 'أيقونة الموقع موجودة' : 'لا توجد أيقونة خاصة بموقعك', en: icon ? 'Site icon is set' : 'No site icon of your own',
      fixAr: 'ارفع شعارك ليظهر في تبويب المتصفح.', fixEn: 'Upload your logo to show in the browser tab.' },
    { id: 'h1', where: 'page', ok: h1 === 1, ar: h1 === 0 ? 'لا يوجد عنوان رئيسي في الصفحة' : h1 === 1 ? 'عنوان رئيسي واحد' : `عناوين رئيسية في الصفحة: ${h1}`, en: h1 === 0 ? 'No main heading' : h1 === 1 ? 'One main heading' : `${h1} main headings on the page`,
      fixAr: 'اجعل في الصفحة عنواناً رئيسياً واحداً فقط (h1) وحوّل الباقي إلى عناوين فرعية، دون تغيير الشكل.', fixEn: 'Keep exactly one main heading (h1) and turn the rest into sub headings without changing the look.' },
    { id: 'alt', where: 'page', ok: noAlt === 0, ar: noAlt ? `صور بلا وصف بديل: ${noAlt}` : 'كل الصور لها وصف بديل', en: noAlt ? `${noAlt} images without alt text` : 'All images have alt text',
      fixAr: 'أضف وصفاً بديلاً (alt) مناسباً لكل صورة في الصفحة دون تغيير أي شيء آخر.', fixEn: 'Add fitting alt text to every image on the page without changing anything else.' },
    { id: 'lang', where: 'page', ok: lang, ar: lang ? 'لغة الصفحة محددة' : 'لغة الصفحة غير محددة', en: lang ? 'Page language is set' : 'Page language is not set',
      fixAr: 'حدّد لغة الصفحة في وسم html (lang و dir) دون تغيير أي شيء آخر.', fixEn: 'Set the page language on the html tag (lang and dir) without changing anything else.' },
  ];
}
