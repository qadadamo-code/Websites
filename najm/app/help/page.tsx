'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { Header } from '@/components/Header';
import { useUI } from '@/components/providers';
import { HELP, HELP_CATS, type HelpCat } from '@/lib/helpKb';
import { normAr } from '@/lib/categories';

/** Najm's help centre: every answer in one searchable page, grouped by subject. A link with #id opens that answer. */
export default function HelpPage() {
  const { t } = useUI();
  const [q, setQ] = useState(''); const [cat, setCat] = useState<HelpCat | 'all'>('all');
  const [open, setOpen] = useState('');
  useEffect(() => { const h = decodeURIComponent(location.hash.slice(1)); if (h) setOpen(h); }, []);
  const list = useMemo(() => {
    const words = normAr(q.toLowerCase()).split(/\s+/).filter(Boolean);
    return HELP.filter((h) => (cat === 'all' || h.cat === cat) && words.every((w) => normAr(`${h.qAr} ${h.qEn} ${h.aAr} ${h.aEn} ${h.keys}`.toLowerCase()).includes(w)));
  }, [q, cat]);
  return (
    <>
      <Header minimal />
      <main className="wrap hc">
        <header className="hc-top">
          <h1>{t('مركز المساعدة', 'Help centre')}</h1>
          <p className="muted">{t('إجابات قصيرة عن أكثر ما يُسأل عنه في نجم. لم تجد إجابتك؟ اسأل مساعد نجم أو فريق الدعم من زر نجم.', 'Short answers to what people ask most about Najm. Not here? Ask Najm\'s assistant or the support team from the Najm button.')}</p>
        </header>
        <label className="hc-search"><Search size={18} aria-hidden="true" /><input type="search" dir="auto" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('ابحث: النجوم، النشر، النطاق، الدفع…', 'Search: stars, publishing, domain, payments…')} aria-label={t('بحث في المساعدة', 'Search help')} /></label>
        <div className="tpl-filt">
          <button className={cat === 'all' ? 'on' : ''} onClick={() => setCat('all')}>{t('الكل', 'All')}</button>
          {HELP_CATS.map(([k, ar, en]) => <button key={k} className={cat === k ? 'on' : ''} onClick={() => setCat(k)}>{t(ar, en)}</button>)}
        </div>
        {list.length === 0 ? <p className="muted">{t('لا توجد إجابة بهذه الكلمات. جرّب كلمة أخرى، أو اسأل الدعم من زر نجم.', 'No answer matches. Try another word, or ask support from the Najm button.')}</p> : (
          <div className="hc-list">
            {list.map((h) => (
              <details key={h.id} id={h.id} open={open === h.id} onToggle={(e) => { if ((e.target as HTMLDetailsElement).open) setOpen(h.id); }}>
                <summary>{t(h.qAr, h.qEn)}</summary>
                <p>{t(h.aAr, h.aEn)}</p>
                {h.link && <Link href={h.link} className="hc-more">{t('افتح الصفحة', 'Open the page')}</Link>}
              </details>
            ))}
          </div>
        )}
      </main>
    </>
  );
}
