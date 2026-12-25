'use client';
import { useEffect, useState } from 'react';
import { useUI } from '@/components/providers';
import { WORKS as ALL, WORK_URL } from '@/lib/showcase';

export default function WorkShowcase() {
  const { t, lang } = useUI();
  const [i, setI] = useState(0);
  // random order on every visit, so restaurants, furniture, companies... are mixed
  const [WORKS, setWorks] = useState(ALL);
  useEffect(() => {
    const a = [...ALL];
    for (let k = a.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; }
    setWorks(a);
  }, []);
  const [hold, setHold] = useState(false);
  useEffect(() => {
    if (hold) return;
    const id = setInterval(() => setI((x) => (x + 1) % WORKS.length), 4200);
    return () => clearInterval(id);
  }, [hold]);
  const w = WORKS[i];
  const name = lang === 'ar' ? w.ar : w.en;
  return (
    <>
      <div className="shot-top"><i /><i /><i /><span className="u">web.theplanetco.com/{w.path}</span></div>
      <div className="shot-body" onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)}>
        <div className="shot-chat">
          <div className="ws-tag">{t('من أعمالنا الحقيقية', 'Real work by our team')} · {i + 1}/{WORKS.length}</div>
          <div className="bub u" key={'u' + i}>{lang === 'ar' ? w.pAr : w.pEn}</div>
          <div className="bub a" key={'a' + i}><b>✦ {t('نجم', 'Najm')}:</b> {t(`جاهز! هاد موقع «${name}» شغال هلق، بلغتين ووضع ليلي ونهاري وطلب على الواتساب.`, `Done! "${name}" is live, bilingual, with day/night mode and WhatsApp ordering.`)}</div>
          <a className="ws-open" href={WORK_URL(w)} target="_blank" rel="noopener">{t('افتح الموقع الحقيقي ↗', 'Open the live site ↗')}</a>
          <div className="typebox">{t('شو بدك نغيّر؟', 'What should we change?')}</div>
        </div>
        <div className="shot-site ws-site">
          {WORKS.map((x, k) => (
            <img key={x.slug} src={`/work/${x.slug}.webp`} alt={lang === 'ar' ? x.ar : x.en} className={k === i ? 'on' : ''} loading={k < 2 ? 'eager' : 'lazy'} />
          ))}
          <div className="scan" />
        </div>
      </div>
      <div className="ws-rail" dir="ltr">
        {WORKS.map((x, k) => (
          <button key={x.slug} className={k === i ? 'on' : ''} onClick={() => { setI(k); setHold(true); }} title={lang === 'ar' ? x.ar : x.en}>
            <img src={`/work/${x.slug}-s.webp`} alt="" loading="lazy" />
            <span>{lang === 'ar' ? x.ar : x.en}</span>
          </button>
        ))}
      </div>
    </>
  );
}
