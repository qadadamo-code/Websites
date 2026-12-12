'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Header } from '@/components/Header';
import { useUI } from '@/components/providers';
import { TEMPLATES, TPL_CATS, type Template, type TplCat } from '@/lib/templates';
import { ACCENTS, normAr } from '@/lib/categories';
import { GalleryList } from '@/components/GalleryList';
import { TplArt } from '@/components/TplArt';
import { tplParts, tplPreviewHtml } from '@/lib/tplPreview';
import { Monitor, Smartphone, X } from 'lucide-react';
import { tplBuilt, tplSlug } from '@/lib/tplBuilt';
import { TplLive } from '@/components/TplLive';
import { SITES_ORIGIN } from '@/lib/env';

export default function Templates() {
  const { t } = useUI(); const router = useRouter();
  const [cat, setCat] = useState<TplCat | 'all'>('all');
  const [q, setQ] = useState('');
  const [ac, setAc] = useState('');
  // Pressing a template only opens its preview; work starts when the owner presses «Start with this template».
  const [pv, setPv] = useState<Template | null>(null);
  const [dev, setDev] = useState<'pc' | 'phone'>('pc');
  const pvHtml = useMemo(() => (pv ? tplPreviewHtml(pv, ac || undefined) : ''), [pv, ac]);
  useEffect(() => {
    if (!pv) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setPv(null); };
    window.addEventListener('keydown', k); document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = ''; };
  }, [pv]);
  const list = useMemo(() => {
    const words = normAr(q).split(/\s+/).filter(Boolean);
    return TEMPLATES.filter((x) => (cat === 'all' || x.cat === cat) && words.every((w) => normAr(`${x.ar} ${x.en} ${x.dAr} ${x.dEn} ${x.tags}`).includes(w)));
  }, [cat, q]);
  const [starting, setStarting] = useState(false);
  async function use(x: Template) {
    // A built template opens at once as a complete site; the owner then makes it theirs. Otherwise Najm builds it from its brief.
    if (tplBuilt(x.id)) {
      setStarting(true);
      try {
        const r = await fetch('/api/templates/use', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: x.id }) });
        const j = await r.json().catch(() => ({}));
        if (r.ok && j.id) { router.push('/build/' + j.id + '?setup=1'); return; }
      } catch { /* falls back to building from the brief */ }
      setStarting(false);
    }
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
          <p className="muted">{t(`${TEMPLATES.length} قالباً جاهزاً. عاين أي قالب، وحين تقرر ابدأ به فيبنيه نجم لك، ثم عدّل الاسم والمحتوى والألوان بالمحادثة.`, `${TEMPLATES.length} ready templates. Preview one, then start with it and Najm builds it; change the name, content and colours by chat.`)}</p>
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
              <button key={x.id} className="tpl" onClick={() => { setDev(typeof window !== 'undefined' && window.innerWidth < 720 ? 'phone' : 'pc'); setPv(x); }} aria-haspopup="dialog">
                {tplBuilt(x.id) ? <TplLive id={x.id} label={t(x.ar, x.en)} /> : <TplArt x={x} label={t(x.ar, x.en)} ac={ac || undefined} />}
                <div className="tpl-b"><b>{t(x.ar, x.en)}</b>{tplBuilt(x.id) && <i className="tpl-real">{t('موقع كامل جاهز', 'Complete ready site')}</i>}<small>{t(x.dAr, x.dEn)}</small><em>{x.kind === 'system' ? t('نظام', 'System') : x.kind === 'landing' ? t('صفحة هبوط', 'Landing page') : t('موقع', 'Website')}</em></div>
              </button>
            ))}
          </div>
        )}
        <GalleryList />
        {pv && (
          <div className="modal-bg tpv-bg" onClick={() => setPv(null)}>
            <div className="card modal wide tpv" role="dialog" aria-modal="true" aria-label={t(pv.ar, pv.en)} onClick={(e) => e.stopPropagation()}>
              <div className="tpv-h">
                <div><h3>{t(pv.ar, pv.en)}</h3><small className="muted">{t(pv.dAr, pv.dEn)}</small></div>
                <div className="tpv-dev" role="radiogroup" aria-label={t('حجم المعاينة', 'Preview size')}>
                  <button type="button" role="radio" aria-checked={dev === 'pc'} className={dev === 'pc' ? 'on' : ''} onClick={() => setDev('pc')} title={t('حاسوب', 'Desktop')}><Monitor size={16} /></button>
                  <button type="button" role="radio" aria-checked={dev === 'phone'} className={dev === 'phone' ? 'on' : ''} onClick={() => setDev('phone')} title={t('هاتف', 'Phone')}><Smartphone size={16} /></button>
                </div>
                <button type="button" className="tpv-x" onClick={() => setPv(null)} aria-label={t('إغلاق', 'Close')}><X size={18} /></button>
              </div>
              <div className={'tpv-frame ' + dev}>{tplBuilt(pv.id) ? <iframe src={`${SITES_ORIGIN}/s/${tplSlug(pv.id)}`} sandbox="allow-scripts allow-same-origin allow-forms" title={t('معاينة القالب', 'Template preview')} /> : <iframe srcDoc={pvHtml} sandbox="" title={t('معاينة القالب', 'Template preview')} />}</div>
              <div className="tpv-info">
                <b>{t('ماذا يتضمن', 'What it includes')}</b>
                <ul>{tplParts(pv).map((p) => <li key={p}>{p}</li>)}</ul>
                <small className="muted">{tplBuilt(pv.id) ? t('هذا موقع كامل وحقيقي تجرّبه الآن كما سيراه زوارك. حين تبدأ به يصبح مشروعك فوراً، ثم تضع اسمك وشعارك ورقمك وألوانك وتبدّل أي صورة بضغطات قليلة.', 'This is a complete, real site you can try now as your visitors will see it. When you start, it becomes your project at once; then add your name, logo, number and colours and swap any image in a few clicks.') : t('هذه معاينة لشكل القالب وترتيبه وألوانه. حين تبدأ به يكتب نجم المحتوى ويضيف الصور والمزايا الحقيقية باسم مشروعك.', 'This shows the template’s layout and colours. When you start, Najm writes the content and adds real photos and features for your business.')}</small>
              </div>
              <div className="tpv-act">
                <button type="button" className="btn btn-dark" disabled={starting} onClick={() => use(pv)}>{starting ? <span className="spin" /> : t('ابدأ بهذا القالب', 'Start with this template')}</button>
                <button type="button" className="btn btn-ghost" onClick={() => setPv(null)}>{t('رجوع للقوالب', 'Back to templates')}</button>
              </div>
            </div>
          </div>
        )}
      </main>
    </>
  );
}
