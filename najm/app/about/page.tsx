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
    { I: Headset, h: t('فريق حقيقي خلفك', 'A real team behind you'), p: t('فريق بلانت متاح على واتساب لأي تطوير أو تصميم يتجاوز ما يقدمه البناء الآلي.', 'Planet’s team is on WhatsApp for any design or development beyond automatic building.') },
  ];

  return (
    <div className="site pg">
      <SiteHeader />
      <main>
        <PageHero pill={t('عن نجم', 'About Najm')} title={<>{t('خبرة وكالة كاملة، ', 'A full agency’s experience, ')}<em>{t('في متناول الجميع', 'within everyone’s reach')}</em></>}
          sub={t('نجم منتج من بلانت كرييتيف ماركتينج، وكالة تسويق متكاملة في القاهرة. حوّلنا طريقة عمل فريق سلّم عشرات المواقع والأنظمة إلى منصة يستطيع أي شخص أن يبني بها مشروعه.', 'Najm is a product of Planet Creative Marketing, a full-service agency in Cairo. We turned the way our team delivered dozens of sites and systems into a platform anyone can build with.')} />

        <section className="sx">
          <div className="kpi">
            <div className="pg-card rv"><small><span className="live-dot" />{t('يتصفحون الآن', 'Browsing now')}</small><b><Count to={Math.max(1, live)} /></b></div>
            <div className="pg-card rv"><small><Users size={15} />{t('المستخدمون', 'Users')}</small><b><Count to={s?.users || 0} /></b></div>
            <div className="pg-card rv"><small><FolderKanban size={15} />{t('المشاريع المُنشأة', 'Projects created')}</small><b><Count to={s?.projects || 0} /></b></div>
            <div className="pg-card rv"><small><Globe size={15} />{t('المواقع المنشورة', 'Published sites')}</small><b><Count to={s?.published || 0} /></b></div>
          </div>
          <p className="kpi-note"><Eye size={14} />{t(`أرقام حقيقية تُحدَّث تلقائياً. سُجّل عبر المواقع المبنية بنجم ${(s?.events || 0).toLocaleString('en-US')} طلباً وحجزاً وتقييماً.`, `Real numbers, updated live. ${(s?.events || 0).toLocaleString('en-US')} orders, bookings and reviews recorded through Najm sites.`)}</p>
        </section>

        <section className="pg-sec sx">
          <div className="story">
            <div className="rv">
              <span className="pg-k">{t('لماذا بنينا نجم', 'Why we built Najm')}</span>
              <h2>{t('الموقع الجيد كان حكراً على من يملك ميزانية وكالة', 'A good website used to need an agency budget')}</h2>
              <p>{t('في كل مشروع سلّمناه كانت الخطوات نفسها تتكرر: فهم النشاط، كتابة المحتوى، اختيار الصور، بناء الصفحات، ثم ربط الطلبات والتقارير. جمعنا هذه الخبرة في نجم، ليحصل صاحب المطعم الصغير والمتجر الناشئ على النتيجة نفسها بجزء بسيط من الكلفة والوقت.', 'Every project we delivered repeated the same steps: understand the business, write the copy, pick the photos, build the pages, then connect orders and reports. We put that experience into Najm, so a small restaurant or a new store gets the same result at a fraction of the cost and time.')}</p>
            </div>
            <div className="pg-card story-vis rv">{[
              [Briefcase, t('بلانت كرييتيف ماركتينج', 'Planet Creative Marketing'), t('وكالة تسويق متكاملة: تسويق، إدارة منصات، هوية، مواقع، وتطبيقات.', 'A full agency: marketing, social media, branding, websites and apps.')],
              [Sparkles, t('عشرات المشاريع المسلّمة', 'Dozens of delivered projects'), t('مطاعم، متاجر، شركات، وأنظمة إدارة لعملاء في مصر والخليج وأوروبا.', 'Restaurants, stores, companies and systems for clients in Egypt, the Gulf and Europe.')],
              [Rocket, t('نجم', 'Najm'), t('الخبرة نفسها في منصة تعمل على مدار الساعة، بالعربية أولاً.', 'The same experience in a platform that works around the clock, Arabic first.')],
            ].map(([I, h, p]) => { const Ic = I as typeof Briefcase; return <div key={h as string} className="tl"><span className="pg-ic"><Ic size={18} strokeWidth={1.9} /></span><div><b>{h as string}</b><p>{p as string}</p></div></div>; })}</div>
          </div>
        </section>

        <section className="pg-sec sx">
          <SecHead k={t('مبادئ العمل', 'How we work')} title={t('أربعة التزامات لا نتنازل عنها', 'Four commitments we keep')} />
          <div className="vals">{values.map(({ I, h, p }) => <div key={h} className="pg-card rv"><span className="pg-ic"><I size={20} strokeWidth={1.8} /></span><b>{h}</b><p>{p}</p></div>)}</div>
        </section>

        <section className="pg-sec sx">
          <SecHead k={t('أعمال الفريق', 'Our team’s work')} title={t('مواقع وأنظمة منشورة الآن', 'Sites and systems live right now')} sub={t(`${WORKS.length} مشروعاً سلّمها فريق بلانت، ويمكنك فتح أي منها.`, `${WORKS.length} projects delivered by Planet’s team; open any of them.`)} />
          <div className="wk">{(all ? WORKS : WORKS.slice(0, 12)).map((w) => (
            <a key={w.slug} href={WORK_URL(w)} target="_blank" rel="noopener" className="rv">
              <img src={`/work/${w.slug}-s.webp`} alt={lang === 'ar' ? w.ar : w.en} loading="lazy" width={320} height={200} />
              <span>{lang === 'ar' ? w.ar : w.en}<ExternalLink size={14} /></span>
            </a>))}</div>
          {!all && WORKS.length > 12 && <div className="pg-cta"><button className="sb sb-ghost sb-lg" onClick={() => setAll(true)}>{t(`اعرض كل المشاريع (${WORKS.length})`, `Show all ${WORKS.length} projects`)}</button></div>}
        </section>

        <CtaBand title={t('مشروعك التالي يبدأ بجملة', 'Your next project starts with a sentence')} sub={t('اكتب ما تريد، وشاهد شكل موقعك خلال دقيقة.', 'Write what you want and see your site in a minute.')} />
      </main>
      <SiteFooter />
    </div>
  );
}
