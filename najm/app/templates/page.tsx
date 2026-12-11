'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Header } from '@/components/Header';
import { useUI } from '@/components/providers';
import { TEMPLATES, TPL_CATS, type Template } from '@/lib/templates';
import { GalleryList } from '@/components/GalleryList';

export default function Templates() {
  const { t } = useUI(); const router = useRouter();
  const [cat, setCat] = useState<Template['cat'] | 'all'>('all');
  const list = TEMPLATES.filter((x) => cat === 'all' || x.cat === cat);
  function use(x: Template) {
    try { localStorage.setItem('najm-pending', JSON.stringify({ prompt: x.prompt, kind: x.kind })); } catch { /* storage blocked */ }
    router.push('/new');
  }
  return (
    <>
      <Header minimal />
      <main className="wrap">
        <header className="tpl-top">
          <h1>{t('ابدأ من قالب', 'Start from a template')}</h1>
          <p className="muted">{t('اختر قالباً فيبنيه نجم لك، ثم عدّل الاسم والمحتوى والألوان بالمحادثة.', 'Pick one and Najm builds it, then change the name, content and colours by chat.')}</p>
        </header>
        <div className="tpl-filt">{TPL_CATS.map(([k, ar, en]) => <button key={k} className={cat === k ? 'on' : ''} onClick={() => setCat(k)}>{t(ar, en)}</button>)}</div>
        <div className="tpl-grid">
          {list.map((x) => (
            <button key={x.id} className="tpl" onClick={() => use(x)}>
              <div className="tpl-art" style={{ background: x.bg, color: x.fg }} aria-hidden="true">
                <div className="n"><i style={{ background: x.ac }} /><i /><i /><i /></div>
                <div className="h" /><div className="h2" /><div className="t" />
                <div className="b" style={{ background: x.ac }} />
                <div className="s" style={{ background: x.ac }} />
              </div>
              <div className="tpl-b"><b>{t(x.ar, x.en)}</b><small>{t(x.dAr, x.dEn)}</small><em>{x.kind === 'system' ? t('نظام', 'System') : x.kind === 'landing' ? t('صفحة هبوط', 'Landing page') : t('موقع', 'Website')}</em></div>
            </button>
          ))}
        </div>
        <GalleryList />
      </main>
    </>
  );
}
