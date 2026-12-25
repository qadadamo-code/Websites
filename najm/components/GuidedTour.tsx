'use client';
import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useUI } from '@/components/providers';

// A short first-visit tour: each step points at one element marked data-tour="<key>", with a ring around it and a
// card beside it. Steps whose element is hidden (another tab, a small screen) are skipped. It shows once per screen
// and device; the "najm-tour" window event starts it again. Escape or Skip closes it, the arrow keys move.
export type TourStep = { key: string; ar: string; en: string; titleAr: string; titleEn: string };

const visible = (el: Element | null): el is HTMLElement => {
  if (!el) return false;
  const r = (el as HTMLElement).getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
};

export function GuidedTour({ id, steps, ready = true }: { id: string; steps: TourStep[]; ready?: boolean }) {
  const { t, lang } = useUI();
  const store = 'najm-tour-' + id;
  const [on, setOn] = useState(false);
  const [i, setI] = useState(0);
  const [box, setBox] = useState<DOMRect | null>(null);

  const shown = useCallback(() => steps.filter((s) => visible(document.querySelector(`[data-tour="${s.key}"]`))), [steps]);
  const [list, setList] = useState<TourStep[]>([]);

  const start = useCallback(() => { const l = shown(); if (!l.length) return; setList(l); setI(0); setOn(true); }, [shown]);
  const stop = useCallback(() => { setOn(false); try { localStorage.setItem(store, '1'); } catch { /* private mode */ } }, [store]);

  useEffect(() => {
    if (!ready) return;
    let seen = '1';
    try { seen = localStorage.getItem(store) || ''; } catch { /* private mode */ }
    const tm = seen ? null : setTimeout(start, 900);
    const again = () => start();
    window.addEventListener('najm-tour', again);
    return () => { if (tm) clearTimeout(tm); window.removeEventListener('najm-tour', again); };
  }, [ready, store, start]);

  const step = on ? list[i] : null;
  useLayoutEffect(() => {
    if (!step) return;
    const el = document.querySelector(`[data-tour="${step.key}"]`);
    if (!visible(el)) { setBox(null); return; }
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const place = () => setBox(el.getBoundingClientRect());
    place();
    window.addEventListener('resize', place); window.addEventListener('scroll', place, true);
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); };
  }, [step]);

  useEffect(() => {
    if (!on) return;
    const key = (e: KeyboardEvent) => {
      const fwd = lang === 'ar' ? 'ArrowLeft' : 'ArrowRight', back = lang === 'ar' ? 'ArrowRight' : 'ArrowLeft';
      if (e.key === 'Escape') stop();
      else if (e.key === fwd) setI((x) => (x + 1 < list.length ? x + 1 : x));
      else if (e.key === back) setI((x) => Math.max(0, x - 1));
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [on, list.length, lang, stop]);

  if (!step) return null;
  const pad = 6, W = 300;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1000, vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  let top = vh / 2 - 80, left = vw / 2 - W / 2;
  if (box) {
    const below = box.bottom + 12 + 170 < vh;
    top = below ? box.bottom + 12 : Math.max(12, box.top - 12 - 170);
    left = Math.min(Math.max(12, box.left + box.width / 2 - W / 2), vw - W - 12);
  }
  const last = i === list.length - 1;
  return (
    <div className="tour" role="dialog" aria-modal="true" aria-labelledby="tour-h">
      {box ? <div className="tour-ring" style={{ top: box.top - pad, left: box.left - pad, width: box.width + pad * 2, height: box.height + pad * 2 }} /> : <div className="tour-dim" />}
      <div className="tour-card" style={{ top, left, width: W }}>
        <button className="tour-x" onClick={stop} aria-label={t('إغلاق الجولة', 'Close the tour')}><X size={15} /></button>
        <small className="muted">{i + 1} / {list.length}</small>
        <b id="tour-h">{t(step.titleAr, step.titleEn)}</b>
        <p>{t(step.ar, step.en)}</p>
        <div className="tour-act">
          <button className="btn btn-ghost sm" onClick={stop}>{t('تخطَّ', 'Skip')}</button>
          <span style={{ flex: 1 }} />
          {i > 0 && <button className="btn btn-ghost sm" onClick={() => setI(i - 1)}>{t('السابق', 'Back')}</button>}
          <button className="btn btn-mint sm" autoFocus onClick={() => (last ? stop() : setI(i + 1))}>{last ? t('ابدأ العمل', 'Got it') : t('التالي', 'Next')}</button>
        </div>
      </div>
    </div>
  );
}
