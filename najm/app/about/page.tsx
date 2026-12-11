'use client';
import { useEffect, useRef, useState } from 'react';
import { Users, FolderKanban, Globe, Eye, ShieldCheck, Languages, Wallet, Headset, ExternalLink, Briefcase, Sparkles, Rocket } from 'lucide-react';
import { SiteHeader, SiteFooter, PageHero, SecHead, CtaBand, useReveal, usePresence } from '@/components/SiteChrome';
import { useUI } from '@/components/providers';
import { WORKS, WORK_URL } from '@/lib/showcase';

type Stats = { users: number; projects: number; published: number; events: number };

/** Counts up smoothly to the target number when it changes. */
function Count({ to }: { to: number }) {
  const [v, setV] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const start = performance.now(), a = from.current, d = 900;
    let raf = 0;
    const step = (now: number) => { const k = Math.min(1, (now - start) / d); const e = 1 - Math.pow(1 - k, 3); setV(Math.round(a + (to - a) * e)); if (k < 1) raf = requestAnimationFrame(step); else from.current = to; };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to]);
  return <>{v.toLocaleString('en-US')}</>;
}

export default function About() {
  const { t, lang } = useUI();
  const [s, setS] = useState<Stats | null>(null);
  const live = usePresence();
  const [all, setAll] = useState(false);
  useReveal(all);
  useEffect(() => {
    const load = () => fetch('/api/stats').then((r) => r.json()).then(setS).catch(() => {});
    load(); const id = setInterval(load, 60000);
    return () => clearInterval(id);
  }, []);

  const values = [
    { I: ShieldCheck, h: t('بياناتك لك', 'Your data is yours'), p: t('كل مشروع مرتبط بحسابك وحدك، ولا يطّلع عليه أحد غيرك. لا نبيع البيانات ولا نشاركها.', 'Every project belongs to your account only. We never sell or share data.') },
    { I: Languages, h: t('العربية أولاً', 'Arabic first'), p: t('الواجهة والمواقع الناتجة تدعم العربية والإنجليزية، مع اتجاه الكتابة الصحيح في كل لغة.', 'The interface and the generated sites support Arabic and English with correct text direction.') },
    { I: Wallet, h: t('تدفع على ما تستخدمه', 'Pay for what you use'), p: t('تُحسب النجوم حسب الاستهلاك الفعلي لكل طلب، والطلب الذي لا يكتمل لا يُخصم.', 'Stars are charged by the actual usage of each request; failed requests cost nothing.') },
    { I: Headset, h: t('دعم داخل المنصة', 'Support inside the product'), p: t('محادثة الدعم داخل نجم تجيب عن أسئلتك، وزر «الإبلاغ عن خطأ» يصلح العيب مجاناً أو يعيد النجوم.', 'The support chat inside Najm answers your questions, and “Report a problem” fixes a defect for free or returns the stars.') },
  ];

  return (
    <div className="site pg">
      <SiteHeader />
      <main>
        <PageHero pill={t('عن نجم', 'About Najm')} title={<>{t('منصة تبني موقعك بالذكاء الاصطناعي، ', 'A platform that builds your site with AI, ')}<em>{t('وأنت تديرها بنفسك', 'and you run it yourself')}</em></>}
          sub={t('نجم منصة برمجية ذاتية الخدمة من بلانت كرييتيف ماركتينج. تكتب ما تريد، فيبني الذكاء الاصطناعي موقعك أو نظامك آلياً، وتعدّله وتنشره بنفسك من حسابك.', 'Najm is a self-serve software platform by Planet Creative Marketing. You describe what you want, the AI builds your site or system automatically, and you edit and publish it yourself from your account.')} />

        <section className="sx">
          {(() => {
            const cards = [
              { k: 'live', I: null, v: live, l: t('يتصفحون الآن', 'Browsing now') },
              { k: 'users', I: Users, v: s?.users || 0, l: t('المستخدمون', 'Users') },
              { k: 'projects', I: FolderKanban, v: s?.projects || 0, l: t('المشاريع المُنشأة', 'Projects created') },
              { k: 'published', I: Globe, v: s?.published || 0, l: t('المواقع المنشورة', 'Published sites') },
            ].filter((c) => c.v > 0);
            if (!cards.length) return null;
            return (
              <div className="kpi">
                {cards.map((c) => (
                  <div key={c.k} className="pg-card"><small>{c.I ? <c.I size={15} /> : <span className="live-dot" />}{c.l}</small><b><Count to={c.v} /></b></div>
                ))}
              </div>
            );
          })()}
          {(s?.events || 0) > 0 && <p className="kpi-note"><Eye size={14} />{t(`أرقام حقيقية تُحدَّث تلقائياً. سُجّل عبر المواقع المبنية بنجم ${(s?.events || 0).toLocaleString('en-US')} طلباً وحجزاً وتقييماً.`, `Real numbers, updated live. ${(s?.events || 0).toLocaleString('en-US')} orders, bookings and reviews recorded through Najm sites.`)}</p>}
        </section>

        <section className="pg-sec sx">
          <div className="story">
            <div className="rv">
              <span className="pg-k">{t('لماذا بنينا نجم', 'Why we built Najm')}</span>
              <h2>{t('الموقع الجيد كان يحتاج ميزانية كبيرة ووقتاً طويلاً', 'A good website used to need a big budget and a long wait')}</h2>
              <p>{t('بناء موقع جيد يمر بخطوات متكررة: فهم النشاط، كتابة المحتوى، اختيار الصور، بناء الصفحات، ثم ربط الطلبات والتقارير. نجم ينفّذ هذه الخطوات آلياً بالذكاء الاصطناعي، ليحصل صاحب المطعم الصغير والمتجر الناشئ على موقع متكامل خلال دقائق وبكلفة اشتراك شهري.', 'Building a good site repeats the same steps: understand the business, write the copy, pick the photos, build the pages, then connect orders and reports. Najm does these steps automatically with AI, so a small restaurant or a new store gets a complete site in minutes for a monthly subscription.')}</p>
            </div>
            <div className="pg-card story-vis rv">{[
              [Briefcase, t('اكتب ما تريد', 'Describe it'), t('جملة واحدة تكفي، ويمكنك إرفاق شعارك أو رابط نشاطك.', 'One sentence is enough; attach your logo or a link to your business.')],
              [Sparkles, t('يبني نجم آلياً', 'Najm builds it automatically'), t('تصميم ومحتوى وصور وصفحات، ثم مراجعة جودة آلية قبل التسليم.', 'Design, copy, images and pages, then an automatic quality review before delivery.')],
              [Rocket, t('عدّل وانشر بنفسك', 'Edit and publish yourself'), t('تعديلات بالمحادثة، وسجل نسخ، ونشر بضغطة، على مدار الساعة.', 'Edits by chat, version history and one-click publishing, around the clock.')],
            ].map(([I, h, p]) => { const Ic = I as typeof Briefcase; return <div key={h as string} className="tl"><span className="pg-ic"><Ic size={18} strokeWidth={1.9} /></span><div><b>{h as string}</b><p>{p as string}</p></div></div>; })}</div>
          </div>
        </section>

        <section className="pg-sec sx">
          <SecHead k={t('مبادئ العمل', 'How we work')} title={t('أربعة التزامات لا نتنازل عنها', 'Four commitments we keep')} />
          <div className="vals">{values.map(({ I, h, p }) => <div key={h} className="pg-card rv"><span className="pg-ic"><I size={20} strokeWidth={1.8} /></span><b>{h}</b><p>{p}</p></div>)}</div>
        </section>

        <CtaBand title={t('مشروعك التالي يبدأ بجملة', 'Your next project starts with a sentence')} sub={t('اكتب ما تريد، وشاهد شكل موقعك خلال دقيقة.', 'Write what you want and see your site in a minute.')} />
      </main>
      <SiteFooter />
    </div>
  );
}
