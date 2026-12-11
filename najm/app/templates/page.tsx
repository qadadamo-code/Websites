'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Header } from '@/components/Header';
import { useUI } from '@/components/providers';
import { TEMPLATES, TPL_CATS, type Template, type TplCat } from '@/lib/templates';
import { ACCENTS, normAr } from '@/lib/categories';
import { GalleryList } from '@/components/GalleryList';
import { TplArt } from '@/components/TplArt';

export default function Templates() {
  const { t } = useUI(); const router = useRouter();
  const [cat, setCat] = useState<TplCat | 'all'>('all');
  const [q, setQ] = useState('');
  const [ac, setAc] = useState('');
  const list = useMemo(() => {
    const words = normAr(q).split(/\s+/).filter(Boolean);
    return TEMPLATES.filter((x) => (cat === 'all' || x.cat === cat) && words.every((w) => normAr(`${x.ar} ${x.en} ${x.dAr} ${x.dEn} ${x.tags}`).includes(w)));
  }, [cat, q]);
  function use(x: Template) {
    const prompt = ac ? `${x.prompt}\nاللون المميز للهوية: ${ac} (استخدمه للأزرار والعناوين البارزة بدل اللون المذكور أعلاه).` : x.prompt;
    try { localStorage.setItem('najm-pending', JSON.stringify({ prompt, kind: x.kind })); } catch { /* storage blocked */ }
    router.push('/new');
  }
  return (
    <>
      <Header minimal />
      <main className="wrap">
        <header className="tpl-top">
          <h1>{t('ابدأ من قالب', 'Start from a template')}</h1>
          <p className="muted">{t(`${TEMPLATES.length} قالباً جاهزاً. اختر واحداً فيبنيه نجم لك، ثم عدّل الاسم والمحتوى والألوان بالمحادثة.`, `${TEMPLATES.length} ready templates. Pick one and Najm builds it, then change the name, content and colours by chat.`)}</p>
        </header>
        <div className="tpl-tools">
          <input className="input tpl-search" type="search" dir="auto" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('ابحث: مطعم، عيادة، متجر، حجز…', 'Search: restaurant, clinic, store, booking…')} aria-label={t('بحث في القوالب', 'Search templates')} />
          <div className="tpl-acc" role="radiogroup" aria-label={t('اللون المميز', 'Accent colour')}>
            <span>{t('لونك:', 'Your colour:')}</span>
            <button className={'acc-dot none' + (!ac ? ' on' : '')} role="radio" aria-checked={!ac} title={t('ألوان القالب', 'Template colours')} onClick={() => setAc('')} />
            {ACCENTS.slice(0, 8).map((c) => <button key={c} className={'acc-dot' + (ac === c ? ' on' : '')} role="radio" aria-checked={ac === c} style={{ background: c }} title={c} onClick={() => setAc(c)} />)}
            <input className="acc-pick" type="color" value={ac || '#5B2EFF'} onChange={(e) => setAc(e.target.value)} aria-label={t('لون آخر', 'Another colour')} />
          </div>
        </div>
        <div className="tpl-filt">{TPL_CATS.map(([k, ar, en]) => <button key={k} className={cat === k ? 'on' : ''} onClick={() => setCat(k)}>{t(ar, en)}</button>)}</div>
        <p className="tpl-count">{t(`${list.length} قالب`, `${list.length} templates`)}</p>
        {list.length === 0 ? <p className="tpl-empty">{t('لا يوجد قالب بهذا الاسم. صِف مشروعك من الصفحة الرئيسية وسيبنيه نجم من الصفر.', 'No template matches. Describe your project on the home page and Najm builds it from scratch.')}</p> : (
          <div className="tpl-grid">
            {list.map((x) => (
              <button key={x.id} className="tpl" onClick={() => use(x)}>
                <TplArt x={x} label={t(x.ar, x.en)} ac={ac || undefined} />
                <div className="tpl-b"><b>{t(x.ar, x.en)}</b><small>{t(x.dAr, x.dEn)}</small><em>{x.kind === 'system' ? t('نظام', 'System') : x.kind === 'landing' ? t('صفحة هبوط', 'Landing page') : t('موقع', 'Website')}</em></div>
              </button>
            ))}
          </div>
        )}
        <GalleryList />
      </main>
    </>
  );
}
