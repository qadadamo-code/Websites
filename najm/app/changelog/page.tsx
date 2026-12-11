'use client';
import { SiteHeader, SiteFooter, PageHero } from '@/components/SiteChrome';
import { useUI } from '@/components/providers';

// Only things that are live on the site. Add newest first.
const LOG: { d: string; ar: [string, string][]; en: [string, string][] }[] = [
  { d: '2026-12-11', ar: [
    ['تجربة مجانية بالنشر', 'الحساب المجاني ينشر تصميمه الأول كما بناه نجم على رابط نجم لمدة 7 أيام بشارة نجم، دون نجوم إضافية، ثم يتوقف النشر ما لم يشترك.'],
    ['برنامج الوكالات', 'الوكالات التي تبني لعملائها على نجم تقدّم من صفحة الحساب، وبعد اعتمادها تأخذ عمولة أعلى من مدفوعات عملائها، وترى قائمتهم، ويظهر اسمها وشعارها لعملائها بعبارة «بإدارة».'],
    ['Bitbucket أيضاً', 'اربط مستودعك على Bitbucket، وارفع ملفات مشروعك إليه أو اسحبها منه كما مع GitHub وGitLab.'],
    ['GitLab بجانب GitHub', 'اربط مستودعك على GitLab، وارفع ملفات مشروعك إليه في التزام واحد أو اسحبها منه، من تبويب الملفات والكود.'],
    ['ربط Odoo', 'اربط حسابك في Odoo بمفتاح API، وأضف خطوة في الأتمتة تجعل كل عميل يراسلك من موقعك عميلاً محتملاً في Odoo CRM.'],
    ['طلبات تجريبية منفصلة', 'الطلبات المدفوعة بمفاتيح Paymob أو Stripe التجريبية تظهر بعلامة «تجريبي» في الطلبات، وتحذفها كلها بضغطة دون أن تمس الطلبات الحقيقية.'],
    ['مدة الاحتفاظ بالبيانات', 'من تبويب البيانات تختار كم يحتفظ موقعك برسائل الزوار والزيارات والحجوزات وخرائط النقر، ويُحذف الأقدم كل ليلة. الطلبات والتقييمات لا تُحذف.'],
    ['عرض تقديمي قابل للتعديل', 'من أدوات المحتوى اطلب عرضاً تقديمياً عن نشاطك، ثم عدّل كل شريحة وأضف وأعد الترتيب، واعرضه بملء الشاشة أو احفظه PDF أو نزّله ملفاً واحداً.'],
    ['استيراد من Google Sheets', 'الصق رابط جدول Google Sheets مشارَك أو رابط ملف CSV، فينشئ نجم منه جدول بيانات في مشروعك.'],
    ['تأثيرات مرور المؤشر', 'في المحرر البصري اختر كيف يتفاعل أي عنصر عند مرور المؤشر عليه: يرتفع أو يكبر أو تظهر حوله هالة أو يخفت أو يظهر خط تحت النص.'],
    ['اسأل موقعك بصوتك', 'زر الميكروفون في مساعد موقعك: يسأل الزائر بصوته فيسمع الرد مقروءاً، في المتصفحات التي تدعم ذلك.'],
    ['شجرة الطبقات في المحرر البصري', 'كل عناصر الصفحة في شجرة واحدة، تضغط أي عنصر فيُحدَّد في المعاينة لتعدّله.'],
    ['تنسيق الكود وفحصه', 'في الملفات زران: «تنسيق الكود» يرتّبه، و«افحص الكود» يكشف الأخطاء والوسوم غير المغلقة والمعرّفات المكررة والصور بلا وصف.'],
    ['السماح لفريق الدعم بالاطلاع', 'من تبويب الأعضاء تسمح لفريق نجم بالاطلاع على مشروعك للقراءة فقط لساعات محددة، وترى كل اطلاع وتُنهي السماح متى شئت.'],
    ['بريد ورسائل من حساباتك', 'اربط Resend ليخرج بريد عملائك وأكواد الدخول من نطاقك، وTwilio لرسائل SMS، وHubSpot لإضافة عملائك إلى جهات الاتصال تلقائياً من الأتمتة.'],
    ['منتجات من متجرك الحالي', 'الصق رابط متجرك على Shopify أو WooCommerce، فينشئ نجم جدول منتجات بالأسماء والأسعار والصور.'],
    ['أوضاع جديدة في المحادثة', '«راجع» يفحص موقعك ويعدّد المشاكل بالأولوية دون تغيير شيء، و«حسّن» يرفع السرعة والظهور في البحث وسهولة الوصول دون تغيير الشكل، و«وكيل» ينفّذ الطلب الكبير من أوله لآخره ويتحقق من كل خطوة.'],
    ['نجم يقرأ ملفات Word وExcel وPowerPoint', 'أرفق قائمة أسعار أو منيو أو عرضاً تقديمياً، فيقرأ نجم نصوصه وجداوله ويبني منها مباشرة.'],
    ['تنزيل المشروع كاملاً', 'التنزيل صار ملفاً مضغوطاً فيه كل الصفحات والملفات وجداول البيانات بصيغة JSON ودليل قصير لاستضافته في أي مكان.'],
    ['أدوات أكثر في المحرر البصري', 'نوع الخط وتباعد الأحرف والظلال والإطارات والهوامش والخلفيات المتدرجة.'],
    ['صفحة متطلبات لكل مشروع', 'كل القواعد الثابتة التي يلتزم بها نجم في مشروعك في صفحة واحدة تعدّلها وتحذف منها وتضيف إليها، ويراجعها نجم في كل بناء وتعديل.'],
    ['اختر اتجاه التصميم قبل البناء', 'قبل أول بناء يعرض نجم ثلاثة اتجاهات تناسب نشاطك بألوانها وخطوطها، فتختار واحداً أو تترك له الاختيار، ويحافظ عليه في كل تعديل.'],
    ['مكتبتي', 'كل صورة وشعار وملف ترفعه يُحفظ في مكتبة واحدة تستخدمها في أي مشروع، من المحادثة أو من المحرر البصري.'],
    ['المحرر البصري أقوى', 'اسحب الأقسام وأفلتها لترتيبها، وأضف حركات ظهور جاهزة لأي عنصر، وأقساماً جاهزة، واحفظ أي قسم لتعيد استخدامه في مشاريعك الأخرى.'],
    ['مدونة حقيقية لموقعك', 'انشر مقالات أدوات المحتوى في مدونة موقعك بضغطة، بصفحة لكل مقال وعنوان ووصف لمحركات البحث وخريطة موقع، وألغِ النشر متى شئت.'],
    ['منشورات جاهزة للنشر', 'نزّل صورة المنشور وانسخ نصه، أو انسخهما معاً، أو شاركهما مباشرة من الجوال إلى إنستغرام وفيسبوك وواتساب.'],
    ['ابدأ من موقعك الحالي', 'الصق رابط موقعك، فيقرأ نجم محتواه وألوانه وشعاره وصوره ويبني نسخة جديدة أفضل منه. أو ارفع صورة تصميم أو ملف PDF ليبني على روحه.'],
    ['مصمم الشعار', 'شعارات بصيغة SVG من اسم نشاطك ومجاله وألوانك، بمعاينة على خلفية فاتحة وداكنة، واجعل أحدها شعار موقعك وأيقونته أو نزّله SVG أو PNG.'],
    ['أدوار لأعضاء المشروع', 'لكل عضو دور: محرّر يعدّل الموقع، أو مسؤول طلبات يرى الطلبات والحجوزات فقط، أو مشاهد يطّلع دون تعديل. والصلاحيات مطبّقة على الخادم.'],
    ['البحث في مشاريعك', 'ابحث في لوحة التحكم باسم المشروع أو رابطه أو مجلده.'],
    ['فيديو إعلاني قصير', 'إعلان متحرك مدته 8 ثوانٍ بمقاس الستوري من صورك ونصك، يُسجَّل داخل متصفحك وتنزّله ملف فيديو مجاناً.'],
  ], en: [
    ['Free trial with publishing', 'A free account can publish the first design Najm built on a Najm link for 7 days with the Najm badge, with no extra stars; then it stops unless the owner subscribes.'],
    ['Agency program', 'Agencies that build for clients on Najm apply from their account. Once approved they earn a higher commission on their clients\' payments, see their client list, and show their name and logo to clients as "managed by".'],
    ['Bitbucket too', 'Connect your Bitbucket repository and push or pull your project files, as with GitHub and GitLab.'],
    ['GitLab next to GitHub', 'Connect your GitLab repository and push your project files to it in one commit, or pull them back, from the Files and code tab.'],
    ['Connect Odoo', 'Connect your Odoo account with an API key and add an automation step that turns every customer who contacts you from your site into a lead in Odoo CRM.'],
    ['Test orders kept apart', 'Orders paid with Paymob or Stripe test keys carry a Test label in Orders, and you can delete them all in one click without touching real orders.'],
    ['Data retention', 'In the Data tab, choose how long your site keeps visitor messages, visits, bookings and click maps; older ones are deleted nightly. Orders and reviews are kept.'],
    ['Editable presentations', 'Ask the content tools for a presentation about your business, edit every slide, add and reorder slides, then present full screen, save as PDF or download one file.'],
    ['Import from Google Sheets', 'Paste a shared Google Sheets link or a CSV link and Najm creates a data table in your project from it.'],
    ['Hover effects', 'In the visual editor, choose how any element reacts under the pointer: lift, grow, glow, dim or underline.'],
    ['Ask your site by voice', 'A microphone in your site assistant: visitors ask by voice and hear the answer read aloud, in browsers that support it.'],
    ['Layers tree in the visual editor', 'Every element of the page in one tree; click any element to select it in the preview and edit it.'],
    ['Format and check code', 'Two buttons in Files: Format tidies the code, and Check finds errors, unclosed tags, duplicate ids and images without a description.'],
    ['Let Najm support look', 'From the Members tab, let the Najm team view your project read-only for a set number of hours, see every look, and end it anytime.'],
    ['Email and texts from your own accounts', 'Connect Resend so customer emails and sign-in codes come from your domain, Twilio for SMS, and HubSpot to add customers to your contacts from automations.'],
    ['Products from your current store', 'Paste your Shopify or WooCommerce store link and Najm creates a products table with names, prices and images.'],
    ['New chat modes', 'Review checks your site and lists problems by priority without changing anything; Optimize improves speed, search and accessibility without changing the look; Agent carries out a large request end to end and checks each step.'],
    ['Najm reads Word, Excel and PowerPoint', 'Attach a price list, a menu or a deck and Najm reads its text and tables and builds from them.'],
    ['Download the whole project', 'The download is now a zip with every page and file, the data tables as JSON, and a short guide to host it anywhere.'],
    ['More visual editor tools', 'Font, letter spacing, shadows, borders, margins and gradient backgrounds.'],
    ['A requirements page per project', 'Every lasting rule Najm keeps for your project on one page you can edit, remove from and add to; Najm checks it on every build and edit.'],
    ['Pick a design direction first', 'Before the first build Najm shows three directions that suit your business, with their colours and fonts. Pick one or let Najm choose; it keeps to it on every edit.'],
    ['My library', 'Every image, logo and file you upload is kept in one library to reuse in any project, from the chat or the visual editor.'],
    ['A stronger visual editor', 'Drag and drop sections to reorder them, add ready entrance animations to any element, insert ready sections, and save any section to reuse in your other projects.'],
    ['A real blog for your site', 'Publish articles from the content tools to your site’s blog in one tap, with a page per article, search title and description and a sitemap. Unpublish anytime.'],
    ['Posts ready to publish', 'Download the post image and copy its text, copy both together, or share them from your phone straight to Instagram, Facebook and WhatsApp.'],
    ['Start from your current site', 'Paste your site link and Najm reads its content, colours, logo and photos, then builds a new, better version. Or upload a design image or PDF to build on its style.'],
    ['Logo maker', 'SVG logos from your business name, field and colours, previewed on light and dark, set one as your site logo and icon or download it as SVG or PNG.'],
    ['Roles for project members', 'Each member has a role: editor changes the site, orders sees orders and bookings only, viewer looks without changing anything. Enforced on the server.'],
    ['Search your projects', 'Search the dashboard by project name, link or folder.'],
    ['Short promo video', 'An 8 second animated Story-size promo from your photos and words, recorded in your browser and downloaded as a video file, free.'],
  ] },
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
