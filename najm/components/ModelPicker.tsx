'use client';
import { useEffect, useRef, useState } from 'react';
import { MODELS, MODEL_KEYS, modelKey } from '@/lib/models';
import { useUI } from './providers';

export function ModelPicker({ value, onChange, disabled }: { value: string; onChange: (k: string) => void; disabled?: boolean }) {
  const { t } = useUI();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close); return () => document.removeEventListener('mousedown', close);
  }, []);
  const cur = MODELS[modelKey(value)];
  return (
    <div className="mp" ref={box}>
      <button type="button" className="mp-btn" onClick={() => setOpen(!open)} disabled={disabled} aria-expanded={open}>
        <span className="mp-dot" />
        <span className="mp-name">{t(cur.ar, cur.en)}</span>
        <span className="mp-cost">{cur.credits.toLocaleString('en-US')} {t('كريدت', 'cr')}</span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ transform: open ? 'rotate(180deg)' : 'none', transition: '.2s' }}><path d="M6 9l6 6 6-6" /></svg>
      </button>
      {open && (
        <div className="mp-menu" role="listbox">
          <div className="mp-head">{t('اختار الموديل اللي بيبني موقعك', 'Choose the AI model that builds your site')}</div>
          {MODEL_KEYS.map((k) => {
            const m = MODELS[k]; const on = modelKey(value) === k;
            return (
              <button key={k} type="button" role="option" aria-selected={on} className={'mp-item' + (on ? ' on' : '')} onClick={() => { onChange(k); setOpen(false); }}>
                <div className="mp-row">
                  <b>{t(m.ar, m.en)}</b>
                  <span className="mp-tag">{t(m.tagAr, m.tagEn)}</span>
                  <span className="mp-cr">{m.credits.toLocaleString('en-US')}</span>
                </div>
                <div className="mp-by">{m.by}</div>
                <p>{t(m.noteAr, m.noteEn)}</p>
              </button>
            );
          })}
          <div className="mp-foot">{t('إذا الموديل مش متاح، نجم بيكمّل بموديل أرخص تلقائياً وبيخصم سعره هو بس.', 'If a model is unavailable, Najm falls back to a cheaper one and charges only that.')}</div>
        </div>
      )}
    </div>
  );
}
