'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Users, FolderKanban, Globe, Eye, ShieldCheck, Languages, Wallet, Headset, ExternalLink } from 'lucide-react';
import { SiteHeader, SiteFooter, PageHead, usePresence } from '@/components/SiteChrome';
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
    <div className="site">
      <SiteHeader />
      <main className="sx">
        <PageHead eyebrow={t('عن نجم', 'About Najm')} title={t('منصة واحدة لبناء المواقع والمتاجر والأنظمة.', 'One platform for websites, stores and systems.')}
          sub={t('نجم منتج من بلانت كرييتيف ماركتينج، وكالة تسويق متكاملة في القاهرة. بُني على خبرة فريق سلّم عشرات المواقع والأنظمة لعملاء في مصر والخليج وأوروبا، ليجعل هذه الخبرة متاحة لكل من يحتاج حضوراً رقمياً.', 'Najm is a product of Planet Creative Marketing, a full-service agency in Cairo. It is built on the experience of a team that has delivered dozens of websites and systems for clients in Egypt, the Gulf and Europe.')} />

        <section className="blk" style={{ paddingTop: 8 }}>
          <div className="blk-head"><h2>{t('نجم الآن', 'Najm right now')}</h2><p>{t('أرقام حقيقية تُحدَّث تلقائياً من قاعدة البيانات.', 'Real numbers, updated automatically from the database.')}</p></div>
          <div className="stats">
            <div className="stat"><small><span className="live-dot" />{t('يتصفحون الآن', 'Browsing now')}</small><b><Count to={Math.max(1, live)} /></b></div>
            <div className="stat"><small><Users size={15} />{t('المستخدمون', 'Users')}</small><b><Count to={s?.users || 0} /></b></div>
            <div className="stat"><small><FolderKanban size={15} />{t('المشاريع المُنشأة', 'Projects created')}</small><b><Count to={s?.projects || 0} /></b></div>
            <div className="stat"><small><Globe size={15} />{t('المواقع المنشورة', 'Published sites')}</small><b><Count to={s?.published || 0} /></b></div>
          </div>
          <p className="muted" style={{ fontSize: 13.5, marginTop: 12, display: 'flex', alignItems: 'center', gap: 6 }}><Eye size={14} />{t(`سُجّل عبر المواقع المبنية بنجم ${(s?.events || 0).toLocaleString('en-US')} طلباً وحجزاً وتقييماً.`, `${(s?.events || 0).toLocaleString('en-US')} orders, bookings and reviews recorded through sites built with Najm.`)}</p>
        </section>

        <section className="blk">
          <div className="blk-head"><h2>{t('مبادئ العمل', 'How we work')}</h2></div>
          <div className="grid2">{values.map(({ I, h, p }) => <div key={h} className="box"><span className="who-ic"><I size={20} strokeWidth={1.8} /></span><h3>{h}</h3><p>{p}</p></div>)}</div>
        </section>

        <section className="blk">
          <div className="blk-head row">
            <div><h2>{t('أعمال سابقة', 'Previous work')}</h2><p>{t(`${WORKS.length} موقعاً ونظاماً سلّمها فريق بلانت، جميعها منشورة ويمكن فتحها الآن.`, `${WORKS.length} sites and systems delivered by Planet’s team, all live right now.`)}</p></div>
            <Link href="/signup" className="sb sb-pri">{t('ابدأ مشروعك', 'Start your project')}</Link>
          </div>
          <div className="work-grid">{WORKS.map((w) => (
            <a key={w.slug} href={WORK_URL(w)} target="_blank" rel="noopener" className="work-c">
              <img src={`/work/${w.slug}-s.webp`} alt={lang === 'ar' ? w.ar : w.en} loading="lazy" width={320} height={200} />
              <span>{lang === 'ar' ? w.ar : w.en}<ExternalLink size={13} /></span>
            </a>))}</div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
