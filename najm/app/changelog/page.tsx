'use client';
import { SiteHeader, SiteFooter, PageHero } from '@/components/SiteChrome';
import { useUI } from '@/components/providers';

// Only things that are live on the site. Add newest first.
const LOG: { d: string; ar: [string, string][]; en: [string, string][] }[] = [
  { d: '2026-12-10', ar: [
    ['أدوات مجانية', 'منشئ فواتير، مولّد رمز QR، ضغط الصور وألوان الشعار. تعمل داخل المتصفح بلا حساب.'],
    ['نجم كتطبيق', 'ثبّت نجم على الجوال أو سطح المكتب وافتحه كأي تطبيق.'],
    ['نجم يختار النموذج المناسب', 'لم تعد تختار النموذج بنفسك. نجم يحدد الأنسب لكل طلب: نموذج للتصميم، وآخر للمنطق والحسابات، ونموذج مختلف يراجع النتيجة.'],
    ['التزام أدق بطلباتك', 'نجم يحتفظ بقائمة متطلباتك في كل مشروع ويراجعها عند كل بناء وتعديل، ويتذكر رابطك وشعارك الحقيقي.'],
    ['صفحة خاصة لكل شريك أو موظف', 'في الأنظمة: لكل شخص رمز دخول خاص، ولا يرى إلا بياناته. العزل يتم على الخادم لا في الصفحة.'],
    ['تشديد الحماية', 'مواقع العملاء تُعرض من نطاق مستقل عن حسابات المنصة، مع فحص الروابط والملفات المرفوعة، وكلمات مرور أقوى، وترويسات حماية للمتصفح.'],
    ['دعوة أعضاء إلى المشروع', 'صاحب المشروع يدعو حتى خمسة أشخاص بالبريد ليعدّلوا معه في المنشئ.'],
    ['طلب نطاق خاص من داخل نجم', 'ابحث عن النطاق من «إدارة النشاط» واطلبه، ويُربط بموقعك بعد مراجعة الدفع.'],
    ['تعديل النص مباشرة', 'اضغط أي نص في المعاينة وعدّله دون استهلاك نجوم.'],
    ['فحص الأمان وتعديل الكود', 'افحص كود صفحتك بحثاً عن أخطاء أمنية شائعة، وعدّل الكود بنفسك في باقتي «احترافي» و«أعمال».'],
    ['مقالات وإعلانات Google ورسائل بريدية', 'أضيفت إلى أدوات المحتوى في «إدارة النشاط».'],
    ['نقاش قبل التنفيذ', 'فعّل «نقاش أولاً» في المحادثة لتحصل على خطة من نجم قبل أي تعديل في موقعك، ثم نفّذها بضغطة.'],
    ['نسخ المشروع والمجلدات', 'أنشئ نسخة من أي مشروع، ورتّب مشاريعك في مجلدات.'],
    ['سجل النسخ والألوان من الشعار', 'استرجع أي نسخة سابقة من موقعك، واستخرج ألوان هويتك من شعارك تلقائياً.'],
    ['صفحة الدفع الجديدة', 'الباقة والإضافات في طلب واحد، مع صفحة تتابع حالة الدفع لحظياً.'],
    ['اتجاه الكتابة التلقائي', 'كل حقل نص يتبع لغة ما تكتبه: العربية من اليمين والإنجليزية من اليسار.'],
  ], en: [
    ['Free tools', 'Invoice maker, QR code generator, image compressor and logo colours. They run in the browser with no account.'],
    ['Najm as an app', 'Install Najm on your phone or desktop and open it like any app.'],
    ['Najm picks the right model', 'You no longer choose a model. Najm picks the best one for each request: one for design, another for logic and calculations, and a different one to review the result.'],
    ['Closer to what you asked', 'Najm keeps a list of your requirements per project and checks it on every build and edit, and remembers your link and your real logo.'],
    ['A private page per partner or employee', 'In systems: each person gets a personal PIN and sees only their own data. Isolation is enforced on the server, not in the page.'],
    ['Security hardening', 'Customer sites are served from an origin separate from platform accounts, with checks on links and uploaded files, stronger passwords and browser protection headers.'],
    ['Invite members to a project', 'The owner invites up to five people by email to edit together in the builder.'],
    ['Order a custom domain inside Najm', 'Search for a domain under Business and order it. It is linked to your site after the payment is reviewed.'],
    ['Edit text directly', 'Click any text in the preview and change it without spending stars.'],
    ['Safety scan and code editing', 'Scan your page code for common safety mistakes, and edit the code yourself on Pro and Business.'],
    ['Blog articles, Google ads and emails', 'Added to the content tools under Business.'],
    ['Discuss before building', 'Turn on Discuss first in the chat to get a plan from Najm before anything changes, then carry it out in one click.'],
    ['Copy projects and folders', 'Create a copy of any project and organise projects in folders.'],
    ['Version history and colours from your logo', 'Restore any earlier version of your site, and pull brand colours from your logo automatically.'],
    ['New checkout', 'Plan and add-ons in one order, with a page that follows the payment status live.'],
    ['Automatic text direction', 'Every text field follows the language you type.'],
  ] },
  { d: '2026-12-09', ar: [
    ['مراجعة الجودة بعد كل بناء', 'يفحص نجم الموقع بعد كل بناء أو تعديل ويصلح الأخطاء الشائعة قبل عرضه.'],
    ['الإبلاغ عن خطأ', 'أبلغ عن خطأ من داخل المشروع ليُصلَح مجاناً أو تُعاد النجوم.'],
    ['صور مولَّدة لكل عنصر', 'صور الموقع تُولَّد لتطابق منتجاتك بدل الصور الجاهزة.'],
    ['إرفاق الملفات والروابط', 'أرفق صوراً وملفات وروابط في المحادثة ليبني نجم عليها.'],
    ['الاحتساب بحسب الاستهلاك الفعلي', 'تُخصم النجوم بحسب حجم العمل المنفَّذ، مع عدّاد مباشر في المحادثة.'],
  ], en: [
    ['Quality review after every build', 'Najm checks the site after each build or edit and fixes common errors before showing it.'],
    ['Report a problem', 'Report an error from inside the project to have it fixed for free or the stars returned.'],
    ['Generated images per item', 'Site images are generated to match your products instead of stock photos.'],
    ['Attach files and links', 'Attach images, files and links in the chat for Najm to build on.'],
    ['Usage-based charging', 'Stars are charged by the work actually done, with a live meter in the chat.'],
  ] },
];

export default function Changelog() {
  const { t, lang } = useUI();
  return (
    <div className="site pg">
      <SiteHeader />
      <main>
        <PageHero pill={t('التحديثات', 'Updates')} title={t('ما الجديد في نجم', 'What is new in Najm')} sub={t('ما أُضيف إلى المنصة ويعمل الآن، الأحدث أولاً.', 'What was added to the platform and works now, newest first.')} />
        <section className="sx cl-wrap">
          {LOG.map((g) => (
            <div key={g.d} className="cl-day">
              <time>{new Date(g.d + 'T12:00:00').toLocaleDateString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</time>
              <div className="cl-items">{(lang === 'ar' ? g.ar : g.en).map(([h, b]) => <div key={h} className="cl-it"><b>{h}</b><p>{b}</p></div>)}</div>
            </div>))}
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
