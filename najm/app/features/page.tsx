'use client';
import Link from 'next/link';
import {
  Hammer, PencilLine, Rocket, Activity, Wallet, ShieldCheck,
  Globe, ShoppingBag, UtensilsCrossed, CalendarCheck, Megaphone, Smartphone, LayoutDashboard,
  MessageSquareText, Paperclip, Mic, Cpu, Image as ImageIcon, FileCode2, Eye, Languages, 
  Link as Link2, Download, Server, ClipboardList, KeyRound, BarChart3, Bot, MessageCircle, PenTool, Brain,
  Gauge, Receipt, Gift, Lock, FingerprintPattern as Fingerprint, UserCheck, Trash as Trash2,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { SiteHeader, SiteFooter, PageHead } from '@/components/SiteChrome';
import { useUI } from '@/components/providers';

type F = { I: LucideIcon; ar: string; en: string; dAr: string; dEn: string; soon?: boolean; plan?: [string, string] };
type G = { I: LucideIcon; ar: string; en: string; dAr: string; dEn: string; items: F[] };

const GROUPS: G[] = [
  { I: Hammer, ar: 'البناء', en: 'Building', dAr: 'تصف ما تريد بجملة، ويكتب نجم صفحة كاملة بأقسامها ومحتواها وصورها.', dEn: 'Describe what you want in a sentence and Najm writes a complete page with sections, copy and images.',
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
  { I: PencilLine, ar: 'التعديل', en: 'Editing', dAr: 'تحادث نجم كما تحادث مصمماً: اطلب التغيير وشاهده فوراً.', dEn: 'Talk to Najm like you would to a designer: ask for a change and see it immediately.',
    items: [
      { I: MessageSquareText, ar: 'تعديل بالمحادثة', en: 'Edit by chat', dAr: '«أضف قسماً للعروض» أو «اجعل الأزرار خضراء». يعدّل نجم الجزء المطلوب فقط.', dEn: '“Add an offers section” or “make the buttons green”. Najm changes only that part.' },
      { I: Paperclip, ar: 'مرفقات', en: 'Attachments', dAr: 'أرفق شعارك وصور منتجاتك وملفاتك، أو الصق رابطاً ليُستخدم مرجعاً.', dEn: 'Attach your logo, product photos and files, or paste a link as a reference.' },
      { I: Mic, ar: 'رسائل صوتية', en: 'Voice input', dAr: 'سجّل طلبك بصوتك بالعربية أو الإنجليزية، ويُحوَّل إلى نص.', dEn: 'Record your request in Arabic or English and it becomes text.' },
      { I: Cpu, ar: 'اختيار النموذج', en: 'Model choice', dAr: 'نموذج سريع واقتصادي للتعديلات، ونماذج أقوى مثل Claude وGPT للمشاريع الكبيرة.', dEn: 'A fast, economical model for edits, and stronger models like Claude and GPT for big projects.' },
      { I: Eye, ar: 'مشاهدة البناء مباشرة', en: 'Watch it build', dAr: 'خطة العمل أولاً، ثم الأقسام وهي تُبنى، ثم ملخص بما تم وكلفته.', dEn: 'The plan first, then sections as they are built, then a summary with the cost.' },
      { I: Languages, ar: 'لغتان ووضعان', en: 'Two languages, two modes', dAr: 'كل موقع بالعربية والإنجليزية، مع الوضع الفاتح والداكن.', dEn: 'Every site in Arabic and English, with light and dark modes.' },
    ] },
  { I: Rocket, ar: 'النشر', en: 'Publishing', dAr: 'من المعاينة إلى رابط حي بضغطة واحدة.', dEn: 'From preview to a live link in one click.',
    items: [
      { I: Link2, ar: 'رابط فوري', en: 'Instant link', dAr: 'يُنشر الموقع على رابط خاص بك فور الضغط على «انشر»، ويمكنك إيقافه متى شئت.', dEn: 'The site goes live on your own link as soon as you press Publish, and you can unpublish anytime.' },
      { I: Server, ar: 'نطاق خاص', en: 'Custom domain', dAr: 'يربط فريقنا نطاقك (مثل mybrand.com) بموقعك.', dEn: 'Our team connects your domain (like mybrand.com) to your site.', plan: ['من باقة «بداية»', 'From Start'] },
      { I: Download, ar: 'تنزيل الكود', en: 'Code download', dAr: 'ملف واحد كامل يمكنك استضافته في أي مكان.', dEn: 'One complete file you can host anywhere.', plan: ['من باقة «احترافي»', 'From Pro'] },
      { I: FileCode2, ar: 'عرض الكود', en: 'Code view', dAr: 'شاهد الكود الناتج أثناء البناء وبعده.', dEn: 'See the generated code during and after the build.' },
    ] },
  { I: Activity, ar: 'التشغيل بعد النشر', en: 'After launch', dAr: 'المشروع لا ينتهي عند النشر: كل طلب وحجز يصل إلى لوحة المشروع.', dEn: 'The project does not end at launch: every order and booking reaches the project panel.',
    items: [
      { I: ClipboardList, ar: 'الطلبات والحجوزات', en: 'Orders and bookings', dAr: 'سجل كامل بالعميل والتفاصيل والمبلغ والحالة، مع ملخص اليوم.', dEn: 'A full log with customer, details, amount and status, plus today’s summary.' },
      { I: KeyRound, ar: 'رمز دخول للنظام', en: 'System access code', dAr: 'يفتح موظفوك النظام برمز تحدده، دون الدخول إلى حسابك.', dEn: 'Your staff open the system with a code you set, without your account.' },
      { I: Brain, ar: 'ذاكرة المشروع', en: 'Project memory', dAr: 'أسعارك وساعات العمل وسياسة التوصيل، تُكتب مرة وتستخدم في كل تعديل وكل رد.', dEn: 'Prices, hours and delivery policy, written once and used in every edit and reply.' },
      { I: BarChart3, ar: 'اسأل بياناتك', en: 'Ask your data', dAr: 'أسئلة مثل «ما أكثر يوم طلباً؟» تُجاب من أرقامك الفعلية.', dEn: 'Questions like “Which day gets most orders?” answered from your real numbers.' },
      { I: Bot, ar: 'مساعد للزوار', en: 'Visitor assistant', dAr: 'سهيل يجيب عن أسئلة زوار موقعك من ذاكرة المشروع.', dEn: 'Suhail answers your visitors’ questions from the project memory.' },
      { I: PenTool, ar: 'محتوى للتسويق', en: 'Marketing copy', dAr: 'منشورات وإعلانات جاهزة عن عرض أو منتج أو افتتاح.', dEn: 'Ready posts and ads about an offer, a product or an opening.' },
      { I: Gauge, ar: 'تقرير يومي وأسبوعي', en: 'Daily and weekly report', dAr: 'شهاب يرسل ملخص المبيعات والحجوزات والتقييمات كل ليلة الساعة العاشرة.', dEn: 'Shehab sends a summary of sales, bookings and reviews every night at 10 PM.' },
      { I: MessageCircle, ar: 'فريق نجم على واتساب', en: 'Najm team on WhatsApp', dAr: 'تنبيه بكل طلب، تقارير، تصميم إعلانات، وتعديل الموقع برسالة.', dEn: 'Alerts for every order, reports, ad designs and site edits by message.', soon: true },
    ] },
  { I: Wallet, ar: 'النجوم والدفع', en: 'Stars and payment', dAr: 'رصيدك بالنجوم، ويُخصم حسب الاستهلاك الفعلي.', dEn: 'Your balance is in stars, charged by actual usage.',
    items: [
      { I: Gauge, ar: 'عدّاد مباشر', en: 'Live meter', dAr: 'ترى كلفة الطلب وهو يعمل، ثم الكلفة النهائية في الملخص.', dEn: 'See the cost while the request runs, then the final cost in the summary.' },
      { I: Receipt, ar: 'دفع محلي', en: 'Local payment', dAr: 'إنستاباي وفودافون كاش وتحويل بنكي، مع رفع الإيصال من حسابك.', dEn: 'InstaPay, Vodafone Cash and bank transfer, with receipt upload from your account.' },
      { I: Gift, ar: 'دعوة الأصدقاء', en: 'Invite friends', dAr: 'رابط دعوة خاص بك، ونجوم إضافية عند تسجيل من تدعوه.', dEn: 'Your own invite link, with extra stars when someone signs up.' },
    ] },
  { I: ShieldCheck, ar: 'الأمان والخصوصية', en: 'Security and privacy', dAr: 'حسابك ومشاريعك محمية، ولا يصل إليها غيرك.', dEn: 'Your account and projects are protected and only you can reach them.',
    items: [
      { I: Lock, ar: 'عزل البيانات', en: 'Data isolation', dAr: 'سياسات على مستوى قاعدة البيانات تمنع أي حساب من قراءة مشاريع حساب آخر.', dEn: 'Database-level policies stop any account from reading another account’s projects.' },
      { I: Fingerprint, ar: 'مفاتيح المرور', en: 'Passkeys', dAr: 'دخول ببصمة الإصبع أو الوجه بدل كلمة المرور.', dEn: 'Sign in with fingerprint or face instead of a password.' },
      { I: UserCheck, ar: 'إيصالات خاصة', en: 'Private receipts', dAr: 'إيصالات الدفع محفوظة في مخزن خاص لا يصل إليه إلا أنت والإدارة.', dEn: 'Payment receipts are kept in private storage only you and our admins can access.' },
      { I: Trash2, ar: 'حذف البيانات', en: 'Data deletion', dAr: 'يمكنك طلب حذف حسابك وكل مشاريعه نهائياً في أي وقت.', dEn: 'Request permanent deletion of your account and all its projects at any time.' },
    ] },
];

export default function Features() {
  const { t } = useUI();
  return (
    <div className="site">
      <SiteHeader />
      <main className="sx">
        <PageHead eyebrow={t('المزايا', 'Features')} title={t('كل ما يقدمه نجم، بالتفصيل.', 'Everything Najm does, in detail.')}
          sub={t('من وصف المشروع إلى موقع منشور يستقبل الطلبات، ثم تقارير ومتابعة. هذه قائمة كاملة بما يعمل اليوم.', 'From a project description to a live site that receives orders, then reports and follow-up. This is the full list of what works today.')} />
        {GROUPS.map((g) => (
          <section key={g.ar} className="fg">
            <div className="fg-h">
              <div className="fg-t"><span className="who-ic"><g.I size={22} strokeWidth={1.8} /></span><h2>{t(g.ar, g.en)}</h2><p>{t(g.dAr, g.dEn)}</p></div>
              <div className="fg-l">{g.items.map((f) => (
                <div key={f.ar} className="fc">
                  <div className="fc-h"><b><f.I size={18} strokeWidth={1.9} />{t(f.ar, f.en)}</b>{f.soon ? <span className="tag">{t('يتطلب التفعيل', 'Needs activation')}</span> : f.plan ? <span className="tag">{t(f.plan[0], f.plan[1])}</span> : null}</div>
                  <p>{t(f.dAr, f.dEn)}</p>
                </div>))}</div>
            </div>
          </section>
        ))}
        <div className="box row-split" style={{ marginBottom: 48 }}>
          <div><h3>{t('جاهز للبدء؟', 'Ready to start?')}</h3><p>{t('ابدأ بمعاينة مجانية لشكل موقعك، ثم اختر الباقة المناسبة لإكماله ونشره.', 'Start with a free preview of your site’s look, then pick a plan to finish and publish it.')}</p></div>
          <Link href="/" className="sb sb-pri sb-lg">{t('ابدأ مشروعاً', 'Start a project')}</Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
