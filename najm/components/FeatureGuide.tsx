'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { MessagesSquare, Bot, Workflow, PenLine, BarChart3, Search, ShoppingBag, Users } from 'lucide-react';
import { useUI } from '@/components/providers';

// What a subscription unlocks, shown on the dashboard so nobody has to discover it tab by tab.
// Every card opens the matching tab of the chosen project's business page (/p/<id>?tab=...).

type P = { id: string; name: string; published: boolean; html?: string | null };
const ITEMS: { tab: string; icon: typeof Bot; ar: string; en: string; dar: string; den: string }[] = [
  { tab: 'inbox', icon: MessagesSquare, ar: 'الرد على الرسائل والتعليقات', en: 'Messages and comments', dar: 'اربط واتساب وإنستغرام وماسنجر وتيليجرام ومحادثة موقعك. نجم يرد على عملائك، وكل المحادثات في صندوق واحد.', den: 'Connect WhatsApp, Instagram, Messenger, Telegram and your site chat. Najm answers your customers, all in one inbox.' },
  { tab: 'agents', icon: Bot, ar: 'أدوار نجم والاجتماع', en: 'Najm roles and meeting', dar: 'نجم يعمل لك بأدوار: محلل الأداء، المالية، شؤون الفريق، متابعة الطلبات والتقييمات. واعقد اجتماعاً يجمع تقاريرها في إجابة واحدة.', den: 'Najm works in roles: performance, finance, team affairs, orders and reviews. Hold a meeting that gathers their reports into one answer.' },
  { tab: 'flows', icon: Workflow, ar: 'الأتمتة', en: 'Automation', dar: 'خطوات تعمل وحدها عند كل طلب أو حجز أو رسالة: إشعار، بريد، إضافة سجل.', den: 'Steps that run on their own for every order, booking or message.' },
  { tab: 'content', icon: PenLine, ar: 'المحتوى والتصاميم', en: 'Content and designs', dar: 'منشورات وإعلانات وعروض جاهزة بالنص والصورة من بيانات نشاطك.', den: 'Posts, ads and decks with text and image, from your business data.' },
  { tab: 'reports', icon: BarChart3, ar: 'التقارير', en: 'Reports', dar: 'تقرير يومي وأسبوعي بأهم الأرقام واقتراح للخطوة التالية.', den: 'Daily and weekly reports with the key numbers and a next step.' },
  { tab: 'ask', icon: Search, ar: 'اسأل بياناتك', en: 'Ask your data', dar: 'اسأل بالعربية عن طلباتك وعملائك وتقييماتك، ونجم يجيب من بياناتك الفعلية.', den: 'Ask in plain words about your orders, customers and reviews.' },
  { tab: 'store', icon: ShoppingBag, ar: 'المتجر والطلبات', en: 'Store and orders', dar: 'المنتجات والمخزون والطلبات ونقطة البيع والدفع الإلكتروني.', den: 'Products, stock, orders, point of sale and online payment.' },
  { tab: 'members', icon: Users, ar: 'فريقك', en: 'Your team', dar: 'أضف موظفيك وحدّد لكل واحد ما يراه: الطلبات، البيانات، أو المحادثات.', den: 'Add your staff and choose what each one sees.' },
];

export function FeatureGuide({ projects }: { projects: P[] }) {
  const { t } = useUI();
  const built = useMemo(() => projects.filter((p) => p.html), [projects]);
  const first = useMemo(() => (built.find((p) => p.published) || built[0])?.id || '', [built]);
  const [pick, setPick] = useState('');
  const pid = pick && built.some((p) => p.id === pick) ? pick : first;

  return (
    <section className="fg" aria-labelledby="fg-h">
      <div className="fg-head">
        <div><h2 id="fg-h">{t('ما يفعله نجم لنشاطك', 'What Najm does for your business')}</h2>
          <p className="muted">{pid ? t('كل ميزة تعمل على مشروع محدد. اختر المشروع ثم افتح الميزة.', 'Each feature works on one project. Choose the project, then open the feature.') : t('هذه المزايا تعمل على مشروعك. ابنِ مشروعك الأول لتفتحها.', 'These features work on your project. Build your first project to open them.')}</p></div>
        {built.length > 1 && (
          <label className="fg-pick"><span className="muted">{t('المشروع', 'Project')}</span>
            <select className="input" value={pid} onChange={(e) => setPick(e.target.value)} dir="auto">{built.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>)}
        {!pid && <Link href="/" className="btn btn-mint">{t('ابنِ أول مشروع', 'Build your first project')}</Link>}
      </div>
      <div className="fg-grid">
        {ITEMS.map((it) => {
          const Icon = it.icon;
          const body = (<><span className="fg-ic" aria-hidden><Icon size={20} /></span><b>{t(it.ar, it.en)}</b><span className="fg-d">{t(it.dar, it.den)}</span></>);
          return pid
            ? <Link key={it.tab} href={`/p/${pid}?tab=${it.tab}`} className="card fg-c">{body}<span className="fg-go">{t('افتح', 'Open')}</span></Link>
            : <div key={it.tab} className="card fg-c off">{body}</div>;
        })}
      </div>
    </section>
  );
}
