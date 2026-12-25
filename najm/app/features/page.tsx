'use client';
import Link from 'next/link';
import {
  Hammer, PencilLine, Rocket, Activity, Wallet, ShieldCheck,
  Globe, ShoppingBag, UtensilsCrossed, CalendarCheck, Megaphone, Smartphone, LayoutDashboard,
  MessageSquareText, Paperclip, Mic, Cpu, Image as ImageIcon, FileCode2, Eye, Languages, 
  Link as Link2, Sparkles, Download, Server, ClipboardList, KeyRound, BarChart3, Bot, MessageCircle, PenTool, Brain,
  Gauge, Receipt, Gift, Lock, BadgeCheck, Flag, ScanEye, History, Palette, FileSpreadsheet, LineChart, Search, Users, Layers, Split, Building2, MessageSquareQuote, Check, Loader, FingerprintPattern as Fingerprint, UserCheck, Trash as Trash2,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { SiteHeader, SiteFooter, PageHero, SecHead, CtaBand, useReveal } from '@/components/SiteChrome';
import { useUI } from '@/components/providers';

type F = { I: LucideIcon; ar: string; en: string; dAr: string; dEn: string; soon?: boolean; plan?: [string, string] };
type G = { id: string; I: LucideIcon; ar: string; en: string; dAr: string; dEn: string; items: F[] };

const GROUPS: G[] = [
  { id: 'build', I: Hammer, ar: 'البناء', en: 'Building', dAr: 'تصف ما تريد بجملة، ويكتب نجم صفحة كاملة بأقسامها ومحتواها وصورها.', dEn: 'Describe what you want in a sentence and Najm writes a complete page with sections, copy and images.',
    items: [
      { I: Globe, ar: 'مواقع تعريفية', en: 'Business websites', dAr: 'صفحة رئيسية، من نحن، الخدمات، الأعمال، الأسئلة الشائعة، الخريطة، ونموذج تواصل.', dEn: 'Home, about, services, portfolio, FAQ, map and a contact form.' },
      { I: ShoppingBag, ar: 'متاجر', en: 'Stores', dAr: 'منتجات بتصنيفات وبحث وعرض سريع، سلة، وطلب عبر واتساب أو نموذج.', dEn: 'Products with categories, search and quick view, a cart, and ordering via WhatsApp or a form.' },
      { I: UtensilsCrossed, ar: 'قوائم مطاعم', en: 'Restaurant menus', dAr: 'أقسام بالصور والأسعار، سلة، طلب، ورمز QR للطاولات.', dEn: 'Sections with photos and prices, a cart, ordering and table QR codes.' },
      { I: CalendarCheck, ar: 'حجوزات', en: 'Bookings', dAr: 'اختيار الخدمة والتاريخ والوقت، وتسجيل كل حجز في لوحة المشروع.', dEn: 'Pick a service, date and time; every booking is recorded in the project panel.' },
      { I: Megaphone, ar: 'صفحات هبوط', en: 'Landing pages', dAr: 'صفحة حملة بعرض واضح ونموذج لجمع العملاء المحتملين.', dEn: 'A campaign page with a clear offer and a lead form.' },
      { I: LayoutDashboard, ar: 'أنظمة إدارة', en: 'Business systems', dAr: 'طلبات، عملاء، مخزون، فواتير، وتقارير، برمز دخول للموظفين.', dEn: 'Orders, customers, stock, invoices and reports, with a staff access code.' },
      { I: Smartphone, ar: 'تطبيقات جوال', en: 'Mobile apps', dAr: 'واجهة تطبيق تعمل على الجوال مباشرة من المتصفح، ويمكن إضافتها للشاشة الرئيسية.', dEn: 'An app interface that runs on the phone from the browser and can be added to the home screen.' },
      { I: ImageIcon, ar: 'صور لكل عنصر', en: 'A photo for every item', dAr: 'كل صورة تُنشأ بالذكاء الاصطناعي للعنصر الذي تعرضه تحديداً، بأسلوب تصوير موحّد للموقع كله.', dEn: 'Every photo is generated for the exact item it shows, in one consistent style.' },
    ] },
  { id: 'edit', I: PencilLine, ar: 'التعديل', en: 'Editing', dAr: 'تحادث نجم كما تحادث مصمماً: اطلب التغيير وشاهده فوراً.', dEn: 'Talk to Najm like you would to a designer: ask for a change and see it immediately.',
    items: [
      { I: MessageSquareText, ar: 'تعديل بالمحادثة', en: 'Edit by chat', dAr: '«أضف قسماً للعروض» أو «اجعل الأزرار خضراء». يعدّل نجم الجزء المطلوب فقط.', dEn: '“Add an offers section” or “make the buttons green”. Najm changes only that part.' },
      { I: Paperclip, ar: 'مرفقات', en: 'Attachments', dAr: 'أرفق شعارك وصور منتجاتك وملفاتك، أو الصق رابطاً ليُستخدم مرجعاً.', dEn: 'Attach your logo, product photos and files, or paste a link as a reference.' },
      { I: Mic, ar: 'رسائل صوتية', en: 'Voice input', dAr: 'سجّل طلبك بصوتك بالعربية أو الإنجليزية، ويُحوَّل إلى نص.', dEn: 'Record your request in Arabic or English and it becomes text.' },
      { I: Cpu, ar: 'النموذج الأنسب لكل طلب', en: 'The right model for each request', dAr: 'نجم يختار تلقائياً النموذج الأنسب لكل طلب حسب نوعه وحجمه، دون أن تشغل نفسك بالتفاصيل.', dEn: 'Najm picks the best model for each request by its kind and size, so you never have to think about it.' },
      { I: Eye, ar: 'مشاهدة البناء مباشرة', en: 'Watch it build', dAr: 'خطة العمل أولاً، ثم الأقسام وهي تُبنى، ثم ملخص بما تم وكلفته.', dEn: 'The plan first, then sections as they are built, then a summary with the cost.' },
      { I: Languages, ar: 'لغتان ووضعان', en: 'Two languages, two modes', dAr: 'كل موقع بالعربية والإنجليزية، مع الوضع الفاتح والداكن.', dEn: 'Every site in Arabic and English, with light and dark modes.' },
      { I: History, ar: 'سجل النسخ', en: 'Version history', dAr: 'كل تعديل يُحفظ نسخة مستقلة، وتعود إلى أي نسخة سابقة بضغطة.', dEn: 'Every edit is saved as a version, and you can go back to any of them in one click.' },
      { I: Palette, ar: 'هوية من الشعار', en: 'Brand from your logo', dAr: 'ارفع شعارك فيستخرج نجم ألوانه ويطبقها على الموقع كله.', dEn: 'Upload your logo and Najm extracts its colours and applies them across the site.' },
    ] },
  { id: 'quality', I: BadgeCheck, ar: 'الجودة', en: 'Quality', dAr: 'كل نسخة تمر بفحص قبل أن تصلك، وإن فاتنا خطأ فإصلاحه على حسابنا.', dEn: 'Every version is checked before you see it, and if we miss an error, fixing it is on us.',
    items: [
      { I: ScanEye, ar: 'فحص تلقائي لكل نسخة', en: 'Automatic check on every version', dAr: 'يراجع الأرقام والروابط والأكواد والنصوص الناقصة واتجاه الكتابة، ويصلح ما يجده قبل عرض النتيجة.', dEn: 'Checks numbers, links, code, missing text and direction, and fixes what it finds before showing the result.' },
      { I: Smartphone, ar: 'حماية تنسيق الجوال', en: 'Mobile layout guard', dAr: 'قواعد تمنع خروج العناصر عن الشاشة، وتضبط النماذج والأزرار على الشاشات الصغيرة.', dEn: 'Rules that keep elements on screen and fit forms and buttons on small screens.' },
      { I: Flag, ar: 'الإبلاغ عن خطأ', en: 'Report a problem', dAr: 'زر داخل المحرر: اختر إصلاحاً مجانياً أو استرداداً تلقائياً للنجوم المخصومة.', dEn: 'A button in the editor: choose a free fix or an automatic refund of the stars charged.' },
    ] },
  { id: 'publish', I: Rocket, ar: 'النشر', en: 'Publishing', dAr: 'من المعاينة إلى رابط حي بضغطة واحدة.', dEn: 'From preview to a live link in one click.',
    items: [
      { I: Link2, ar: 'رابط فوري', en: 'Instant link', dAr: 'يُنشر الموقع على رابط خاص بك فور الضغط على «انشر»، ويمكنك إيقافه متى شئت.', dEn: 'The site goes live on your own link as soon as you press Publish, and you can unpublish anytime.' },
      { I: Server, ar: 'نطاق خاص', en: 'Custom domain', dAr: 'اربط نطاقك (مثل mybrand.com) بموقعك.', dEn: 'Connect your own domain (like mybrand.com) to your site.', plan: ['من باقة «بداية»', 'From Start'] },
      { I: Download, ar: 'تنزيل الكود', en: 'Code download', dAr: 'ملف واحد كامل يمكنك استضافته في أي مكان.', dEn: 'One complete file you can host anywhere.', plan: ['من باقة «احترافي»', 'From Pro'] },
      { I: FileCode2, ar: 'عرض الكود', en: 'Code view', dAr: 'شاهد الكود الناتج أثناء البناء وبعده.', dEn: 'See the generated code during and after the build.' },
  { I: Search, ar: 'الظهور في جوجل', en: 'Google visibility', dAr: 'عنوان ووصف وصورة مشاركة لكل صفحة، مع معاينة لشكل موقعك في نتائج البحث.', dEn: 'Title, description and share image per page, with a preview of your search result.' },
    ] },
  { id: 'run', I: Activity, ar: 'التشغيل بعد النشر', en: 'After launch', dAr: 'المشروع لا ينتهي عند النشر: كل طلب وحجز يصل إلى لوحة المشروع.', dEn: 'The project does not end at launch: every order and booking reaches the project panel.',
    items: [
      { I: ClipboardList, ar: 'الطلبات والحجوزات', en: 'Orders and bookings', dAr: 'سجل كامل بالعميل والتفاصيل والمبلغ والحالة، مع ملخص اليوم.', dEn: 'A full log with customer, details, amount and status, plus today’s summary.' },
      { I: KeyRound, ar: 'رمز دخول للنظام', en: 'System access code', dAr: 'يفتح موظفوك النظام برمز تحدده، دون الدخول إلى حسابك.', dEn: 'Your staff open the system with a code you set, without your account.' },
      { I: Brain, ar: 'ذاكرة المشروع', en: 'Project memory', dAr: 'أسعارك وساعات العمل وسياسة التوصيل، تُكتب مرة وتستخدم في كل تعديل وكل رد.', dEn: 'Prices, hours and delivery policy, written once and used in every edit and reply.' },
      { I: BarChart3, ar: 'اسأل بياناتك', en: 'Ask your data', dAr: 'أسئلة مثل «ما أكثر يوم طلباً؟» تُجاب من أرقامك الفعلية.', dEn: 'Questions like “Which day gets most orders?” answered from your real numbers.' },
      { I: Bot, ar: 'مساعد للزوار', en: 'Visitor assistant', dAr: 'نجم يجيب عن أسئلة زوار موقعك من ذاكرة المشروع.', dEn: 'Najm answers your visitors’ questions from the project memory.' },
      { I: PenTool, ar: 'محتوى للتسويق', en: 'Marketing copy', dAr: 'منشورات وإعلانات جاهزة عن عرض أو منتج أو افتتاح.', dEn: 'Ready posts and ads about an offer, a product or an opening.' },
      { I: Gauge, ar: 'تقرير يومي وأسبوعي', en: 'Daily and weekly report', dAr: 'نجم يرسل ملخص المبيعات والحجوزات والتقييمات كل ليلة الساعة العاشرة.', dEn: 'Najm sends a summary of sales, bookings and reviews every night at 10 PM.' },
  { I: Layers, ar: 'معرض المشاريع', en: 'Community gallery', dAr: 'تصاميم يشاركها أصحابها وتراجعها نجم، أغلبها مجاني وبعضها بالنجوم، تبدأ من أي منها وتعدّله لنشاطك.', dEn: 'Designs shared by their owners and reviewed by Najm, most free and some for stars; start from any of them and adapt it.' },
  { I: MessageSquareQuote, ar: 'رابط مراجعة للعميل', en: 'Client review link', dAr: 'أرسل رابطاً لعميلك ليكتب ملاحظاته على أي جزء من الموقع، وينفذها نجم.', dEn: 'Send your client a link to comment on any part of the site, and Najm applies the notes.' },
  { I: Users, ar: 'العمل كفريق', en: 'Team workspace', dAr: 'ادعُ زملاءك بصلاحيات محددة، وتعملون على المشروع معاً وترون من يعدّل الآن.', dEn: 'Invite teammates with set permissions and work on the project together, seeing who is editing now.' },
  { I: LineChart, ar: 'تحليلات الزوار', en: 'Visitor analytics', dAr: 'الزيارات ومصادرها والصفحات الأكثر مشاهدة ونسبة الطلبات، داخل لوحة المشروع.', dEn: 'Visits, sources, top pages and order rate, inside the project panel.' },
      { I: Split, ar: 'اختبار عنوانين', en: 'Headline A/B test', dAr: 'جرّب عنواناً ثانياً لصفحتك: يرى نصف الزوار كل صيغة، ويريك نجم أيّهما يجلب طلبات أكثر لتعتمدها بضغطة.', dEn: 'Try a second headline: half the visitors see each version, Najm shows which brings more orders, and you adopt it with one press.' },
      { I: MessageCircle, ar: 'نجم على واتساب', en: 'Najm on WhatsApp', dAr: 'تنبيه بكل طلب، تقارير، تصميم إعلانات، وتعديل الموقع برسالة.', dEn: 'Alerts for every order, reports, ad designs and site edits by message.', soon: true },
    ] },
  { id: 'pay', I: Wallet, ar: 'النجوم والدفع', en: 'Stars and payment', dAr: 'رصيدك بالنجوم، ويُخصم حسب الاستهلاك الفعلي.', dEn: 'Your balance is in stars, charged by actual usage.',
    items: [
      { I: Gauge, ar: 'عدّاد مباشر', en: 'Live meter', dAr: 'ترى كلفة الطلب وهو يعمل، ثم الكلفة النهائية في الملخص.', dEn: 'See the cost while the request runs, then the final cost in the summary.' },
      { I: Receipt, ar: 'دفع محلي', en: 'Local payment', dAr: 'إنستاباي وفودافون كاش وتحويل بنكي، مع رفع الإيصال من حسابك.', dEn: 'InstaPay, Vodafone Cash and bank transfer, with receipt upload from your account.' },
      { I: Gift, ar: 'دعوة الأصدقاء', en: 'Invite friends', dAr: 'رابط دعوة خاص بك، ونجوم إضافية عند تسجيل من تدعوه.', dEn: 'Your own invite link, with extra stars when someone signs up.' },
    ] },
  { id: 'secure', I: ShieldCheck, ar: 'الأمان والخصوصية', en: 'Security and privacy', dAr: 'حسابك ومشاريعك محمية، ولا يصل إليها غيرك.', dEn: 'Your account and projects are protected and only you can reach them.',
    items: [
      { I: Lock, ar: 'عزل البيانات', en: 'Data isolation', dAr: 'سياسات على مستوى قاعدة البيانات تمنع أي حساب من قراءة مشاريع حساب آخر.', dEn: 'Database-level policies stop any account from reading another account’s projects.' },
      { I: Fingerprint, ar: 'مفاتيح المرور', en: 'Passkeys', dAr: 'دخول ببصمة الإصبع أو الوجه بدل كلمة المرور.', dEn: 'Sign in with fingerprint or face instead of a password.' },
      { I: UserCheck, ar: 'إيصالات خاصة', en: 'Private receipts', dAr: 'إيصالات الدفع محفوظة في مخزن خاص لا يصل إليه إلا أنت والإدارة.', dEn: 'Payment receipts are kept in private storage only you and our admins can access.' },
      { I: Trash2, ar: 'حذف البيانات', en: 'Data deletion', dAr: 'من صفحة حسابك تنزّل نسخة كاملة من بياناتك، وتغلق حسابك وتحذف كل مشاريعه بنفسك.', dEn: 'From your account page you download a full copy of your data, and close your account and delete all its projects yourself.' },
    ] },
];

const NEXT: { I: LucideIcon; ar: string; en: string; dAr: string; dEn: string; wip?: boolean }[] = [
  { I: Globe, ar: 'شراء النطاق من داخل نجم', en: 'Buy a domain inside Najm', dAr: 'ابحث عن اسم نطاقك واعرف سعره واشترِه، ويُربط بموقعك تلقائياً.', dEn: 'Search a domain, see its price, buy it, and it connects to your site automatically.', wip: true },
  { I: FileSpreadsheet, ar: 'استيراد المنتجات', en: 'Import products', dAr: 'من ملف Excel أو صورة قائمة الطعام، تتحول البنود إلى منتجات بأسعارها وصورها.', dEn: 'From an Excel file or a photo of your menu, items become products with prices and photos.' },
  { I: Building2, ar: 'نجم للوكالات', en: 'Najm for agencies', dAr: 'لوحة لعملائك باسم وكالتك وشعارها، وفوترة منفصلة لكل عميل.', dEn: 'A client panel under your agency’s name and logo, with separate billing per client.' },
  { I: Megaphone, ar: 'حملة من موقعك', en: 'A campaign from your site', dAr: 'منشورات وإعلانات بمقاسات المنصات، مولّدة من منتجات موقعك وعروضه.', dEn: 'Posts and ads in platform sizes, generated from your site’s products and offers.' },
];

export default function Features() {
  const { t } = useUI();
  useReveal();
  const [on, setOn] = useState('build');
  useEffect(() => {
    const els = GROUPS.map((g) => document.getElementById(g.id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) setOn(e.target.id); }), { rootMargin: '-30% 0px -60% 0px' });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);
  return (
    <div className="site pg">
      <SiteHeader />
      <main>
        <PageHero pill={t('المزايا', 'Features')} title={<>{t('من جملة واحدة إلى ', 'From one sentence to ')}<em>{t('مشروع يعمل', 'a working business')}</em></>}
          sub={t('نجم يبني الموقع، ويفحص جودته، وينشره، ثم يستقبل طلباتك ويكتب تقاريرك. هذه قائمة كاملة بما يعمل اليوم وما نعمل عليه.', 'Najm builds the site, checks it, publishes it, then receives your orders and writes your reports. Here is everything that works today and what is coming.')}>
          <Link href="/" className="sb sb-pri sb-lg">{t('جرّب مجاناً', 'Try free')}</Link><Link href="/pricing" className="sb sb-ghost sb-lg">{t('الأسعار', 'Pricing')}</Link>
        </PageHero>

        <section className="sx">
          <div className="bento">
            <div className="pg-card bn w4 rv">
              <div className="bn-art"><div className="mk">
                <div className="mk-b me">{t('موقع لمطعم مشويات في الإسكندرية، مع قائمة وطلب عبر واتساب', 'A grill restaurant site in Alexandria with a menu and WhatsApp ordering')}</div>
                <div className="mk-b">{t('سأبني لك:', 'Here is my plan:')}</div>
                <div className="mk-step"><i><Check size={10} strokeWidth={3} /></i>{t('واجهة بصورة الطبق الرئيسي', 'Hero with your signature dish')}</div>
                <div className="mk-step run"><i />{t('قائمة بالأقسام والأسعار والصور', 'Menu with sections, prices and photos')}</div>
                <div className="mk-step wait"><i />{t('سلة وطلب عبر واتساب', 'Cart and WhatsApp ordering')}</div>
              </div></div>
              <div className="bn-tx"><b>{t('صف فكرتك كما تحكيها', 'Describe it the way you’d say it')}</b><p>{t('بالعربية أو الإنجليزية، كتابة أو صوتاً. يعرض نجم خطته أولاً، ثم يبني ويشرح ما فعل.', 'In Arabic or English, typed or spoken. Najm shows its plan first, then builds and explains what it did.')}</p></div>
            </div>
            <div className="pg-card bn w2 rv">
              <div className="bn-art"><div className="mk"><div className="mk-code">{'<'}<u>section</u> class=<em>"menu"</em>{'>'}<br />&nbsp;&nbsp;{'<'}<u>h2</u>{'>'}Grill menu{'</'}<u>h2</u>{'>'}<br />&nbsp;&nbsp;{'<'}<u>p</u> class=<em>"price"</em>{'>'}185 EGP{'</'}<u>p</u>{'>'}<br />&nbsp;&nbsp;{'<'}<u>div</u> class=<em>"items"</em>{'>'}<br />&nbsp;&nbsp;&nbsp;&nbsp;{'<'}<u>article</u>{'>'}…</div></div></div>
              <div className="bn-tx"><b>{t('يُبنى أمامك', 'Built in front of you')}</b><p>{t('تشاهد الكود والأقسام وهي تظهر، وعداد الكلفة يعمل مباشرة.', 'Watch code and sections appear with a live cost meter.')}</p></div>
            </div>
            <div className="pg-card bn w2 rv">
              <div className="bn-art"><div className="mk">
                <div className="mk-check"><Check size={16} strokeWidth={2.6} /><span>{t('الأرقام والروابط', 'Numbers and links')}</span><small>{t('سليمة', 'OK')}</small></div>
                <div className="mk-check"><Check size={16} strokeWidth={2.6} /><span>{t('تنسيق الجوال', 'Mobile layout')}</span><small>{t('أُصلح 2', '2 fixed')}</small></div>
                <div className="mk-check"><Loader size={16} /><span>{t('مراجعة المحتوى', 'Content review')}</span><small>…</small></div>
              </div></div>
              <div className="bn-tx"><b>{t('فحص قبل التسليم', 'Checked before delivery')}</b><p>{t('مراجعة آلية لكل نسخة، وإصلاح مجاني أو استرداد إن فاتها شيء.', 'An automatic review of every version, with a free fix or refund if it misses something.')}</p></div>
            </div>
            <div className="pg-card bn w2 rv">
              <div className="bn-art"><div className="mk">
                <div className="mk-url"><Lock size={14} /><span>najm.theplanetco.com/s/<b>grill-alex</b></span></div>
                <div className="mk-row" style={{ justifyContent: 'space-between' }}><span className="mk-live"><i />{t('منشور', 'Live')}</span><small style={{ color: 'var(--muted)' }}>{t('قبل دقيقة', 'a minute ago')}</small></div>
              </div></div>
              <div className="bn-tx"><b>{t('انشر بضغطة', 'Publish in one click')}</b><p>{t('رابط فوري لموقعك، ثم نطاقك الخاص متى أردت.', 'An instant link, then your own domain whenever you like.')}</p></div>
            </div>
            <div className="pg-card bn w2 rv">
              <div className="bn-art"><div className="mk">
                <div className="mk-kpi"><div><small>{t('طلبات اليوم', 'Orders')}</small><b>24</b></div><div><small>{t('حجوزات', 'Bookings')}</small><b>9</b></div><div><small>{t('تقييم', 'Rating')}</small><b>4.8</b></div></div>
                <div className="mk-bars">{[40, 62, 48, 70, 92, 58, 66].map((h, i) => <i key={i} style={{ height: h + '%' }} />)}</div>
              </div></div>
              <div className="bn-tx"><b>{t('يعمل بعد النشر', 'Works after launch')}</b><p>{t('الطلبات والحجوزات في لوحة واحدة، وتقرير كل ليلة.', 'Orders and bookings in one panel, and a report every night.')}</p></div>
            </div>
          </div>
          <p className="kpi-note">{t('الأمثلة أعلاه توضيحية لطريقة العمل.', 'The examples above illustrate how it works.')}</p>
        </section>

        <nav className="jump" aria-label={t('أقسام المزايا', 'Feature sections')} style={{ marginTop: 'var(--sec)' }}>
          <div className="sx jump-in">{GROUPS.map((g) => <a key={g.id} href={'#' + g.id} className={on === g.id ? 'on' : ''}><g.I size={16} strokeWidth={1.9} />{t(g.ar, g.en)}</a>)}<a href="#next"><Sparkles size={16} strokeWidth={1.9} />{t('قيد التطوير', 'Coming next')}</a></div>
        </nav>

        <div className="sx">
          {GROUPS.map((g) => (
            <section key={g.id} id={g.id} className="fgrp">
              <div className="fgrp-h rv"><div><span className="pg-ic"><g.I size={24} strokeWidth={1.8} /></span><div><h2>{t(g.ar, g.en)}</h2><p>{t(g.dAr, g.dEn)}</p></div></div></div>
              <div className="fl">{g.items.map((f) => (
                <div key={f.ar} className="pg-card fx rv">
                  <div className="fx-h"><span className="pg-ic"><f.I size={19} strokeWidth={1.9} /></span>{f.soon ? <span className="pg-tag soon">{t('يتطلب التفعيل', 'Needs activation')}</span> : f.plan ? <span className="pg-tag plan">{t(f.plan[0], f.plan[1])}</span> : <span className="pg-tag">{t('متاح', 'Live')}</span>}</div>
                  <b>{t(f.ar, f.en)}</b>
                  <p>{t(f.dAr, f.dEn)}</p>
                </div>))}</div>
            </section>
          ))}

          <section id="next" className="fgrp">
            <SecHead k={t('قيد التطوير', 'Coming next')} title={t('ما نعمل عليه الآن', 'What we are building now')} sub={t('مزايا في خطة التطوير القريبة. نعلن كل ميزة هنا عند إطلاقها.', 'Features on our near-term roadmap. Each one is announced here when it ships.')} />
            <div className="rm">{NEXT.map((f) => (
              <div key={f.ar} className="pg-card fx rv">
                <div className="fx-h"><span className="pg-ic"><f.I size={19} strokeWidth={1.9} /></span><span className="pg-tag soon">{f.wip ? t('قيد التنفيذ', 'In progress') : t('قريباً', 'Soon')}</span></div>
                <b>{t(f.ar, f.en)}</b><p>{t(f.dAr, f.dEn)}</p>
              </div>))}</div>
          </section>
        </div>

        <CtaBand title={t('ابدأ بمعاينة مجانية لشكل موقعك', 'Start with a free preview of your site')} sub={t('ثم اختر الباقة المناسبة لإكماله ونشره وتشغيله.', 'Then pick a plan to finish, publish and run it.')} />
      </main>
      <SiteFooter />
    </div>
  );
}
