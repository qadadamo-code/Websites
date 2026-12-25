'use client';
import { useEffect, useRef, useState } from 'react';
import { MODELS, MODEL_KEYS, modelKey, FREE_MAX_CREDITS } from '@/lib/models';
import { useUI } from './providers';

/** Price level vs. the default fast model: usage is billed live, so we show how pricey a model is, not a fixed price. */
function level(credits: number, t: (a: string, b: string) => string) {
  const x = credits / MODELS.fast.credits;
  const label = x <= 0.75 ? t('منخفض', 'Cheap') : x <= 1.4 ? t('متوسط', 'Standard') : x <= 4 ? t('مرتفع', 'Pricey') : t('مرتفع جداً', 'Very pricey');
  return { label, mult: x < 1 ? x.toFixed(1) : x < 10 ? x.toFixed(1).replace(/\.0$/, '') : Math.round(x).toString() };
}

export function ModelPicker({ value, onChange, disabled, free, auto }: { value: string; onChange: (k: string) => void; disabled?: boolean; free?: boolean; auto?: boolean }) {
  const { t } = useUI();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close); return () => document.removeEventListener('mousedown', close);
  }, []);
  const isAuto = !!auto && value === 'auto';
  const cur = MODELS[modelKey(value)];
  return (
    <div className="mp" ref={box}>
      <button type="button" className="mp-btn" onClick={() => setOpen(!open)} disabled={disabled} aria-expanded={open}>
        <span className="mp-dot" />
        <span className="mp-name">{isAuto ? t('تلقائي', 'Automatic') : t(cur.ar, cur.en)}</span>
        {!isAuto && <span className="mp-cost">{level(cur.credits, t).label}</span>}
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ transform: open ? 'rotate(180deg)' : 'none', transition: '.2s' }}><path d="M6 9l6 6 6-6" /></svg>
      </button>
      {open && (
        <div className="mp-menu" role="listbox">
          <div className="mp-head">{t('اختر النموذج الذي يبني مشروعك', 'Choose the AI model that builds your site')}</div>
          {auto && (
            <button type="button" role="option" aria-selected={isAuto} className={'mp-item' + (isAuto ? ' on' : '')} onClick={() => { onChange('auto'); setOpen(false); }}>
              <div className="mp-row"><b>{t('تلقائي', 'Automatic')}</b><span className="mp-tag">{t('مُوصى به', 'Recommended')}</span></div>
              <p>{t('يختار نجم لكل طلب النموذج الأنسب لنوعه وحجمه ورصيدك.', 'Najm picks the best model for each request, its size and your balance.')}</p>
            </button>
          )}
          {MODEL_KEYS.map((k) => {
            const m = MODELS[k]; const on = modelKey(value) === k; const locked = !!free && m.credits > FREE_MAX_CREDITS;
            return (
              <button key={k} type="button" role="option" aria-selected={on} className={'mp-item' + (on ? ' on' : '')} disabled={locked} style={locked ? { opacity: .5 } : undefined} onClick={() => { if (locked) return; onChange(k); setOpen(false); }}>
                <div className="mp-row">
                  <b>{t(m.ar, m.en)}</b>
                  <span className="mp-tag">{locked ? t('للباقات المدفوعة', 'Paid plans') : t(m.tagAr, m.tagEn)}</span>
                  <span className="mp-cr">{level(m.credits, t).label} · ×{level(m.credits, t).mult}</span>
                </div>
                <div className="mp-by">{m.by}</div>
                <p>{t(m.noteAr, m.noteEn)}</p>
              </button>
            );
          })}
          <div className="mp-foot">{t('تُحسب النجوم حسب الاستهلاك الفعلي. الرقم (×) يوضح كلفة النموذج مقارنة بنجم السريع للعمل نفسه. إذا لم يتوفر النموذج، يكمل نجم بنموذج أقل كلفة وتدفع حسبه.', 'You pay for actual usage. (×) shows how much pricier a model is than Najm Fast for the same work. If a model is unavailable, Najm falls back to a cheaper one and bills that.')}</div>
        </div>
      )}
    </div>
  );
}
