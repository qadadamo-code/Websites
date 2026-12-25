'use client';
import { useEffect, useRef, useState } from 'react';

/** One tooltip for the whole app: hovering or focusing any icon button shows what it is, right away.
 *  It reads the element's own title or aria-label, so every control that is named for screen readers is also named on screen. */
export function Tips() {
  const [tip, setTip] = useState<{ text: string; x: number; y: number; below: boolean } | null>(null);
  const cur = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (window.matchMedia('(hover: none)').matches) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const hide = () => {
      clearTimeout(timer);
      const el = cur.current;
      if (el?.dataset.tipTitle) { el.setAttribute('title', el.dataset.tipTitle); delete el.dataset.tipTitle; }
      cur.current = null; setTip(null);
    };
    const show = (el: HTMLElement) => {
      const text = (el.getAttribute('title') || el.dataset.tipTitle || el.getAttribute('aria-label') || '').trim();
      if (!text || text.length > 160) return;
      // a control that already says the same thing in words needs no tooltip
      const own = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (own && (own === text || own.length > 28)) return;
      // the browser's own slow tooltip would show the same text twice
      if (el.hasAttribute('title')) { el.dataset.tipTitle = el.getAttribute('title') || ''; el.removeAttribute('title'); }
      const r = el.getBoundingClientRect();
      const below = r.top < 54;
      cur.current = el;
      setTip({ text, x: Math.min(window.innerWidth - 12, Math.max(12, r.left + r.width / 2)), y: below ? r.bottom + 8 : r.top - 8, below });
    };
    const find = (t: EventTarget | null) => (t instanceof Element ? (t.closest('button,a,[role="button"],[role="switch"],[role="tab"],summary,label[title],span[title],i[title]') as HTMLElement | null) : null);
    const over = (e: Event) => {
      const el = find(e.target);
      if (el === cur.current) return;
      hide();
      if (el && (el.hasAttribute('title') || el.hasAttribute('aria-label'))) timer = setTimeout(() => show(el), e.type === 'focusin' ? 0 : 280);
    };
    const out = (e: MouseEvent) => { const to = find(e.relatedTarget); if (to !== cur.current) hide(); };
    document.addEventListener('mouseover', over); document.addEventListener('mouseout', out);
    document.addEventListener('focusin', over); document.addEventListener('focusout', hide);
    document.addEventListener('mousedown', hide); window.addEventListener('scroll', hide, true);
    return () => {
      hide();
      document.removeEventListener('mouseover', over); document.removeEventListener('mouseout', out);
      document.removeEventListener('focusin', over); document.removeEventListener('focusout', hide);
      document.removeEventListener('mousedown', hide); window.removeEventListener('scroll', hide, true);
    };
  }, []);
  if (!tip) return null;
  return <div className={'tip-pop' + (tip.below ? ' below' : '')} role="tooltip" dir="auto" style={{ left: tip.x, top: tip.y }}>{tip.text}</div>;
}
