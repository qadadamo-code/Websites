'use client';
import { useEffect, useRef, useState } from 'react';

// Najm as a living character: the gold star with two eyes. It breathes, blinks, glances at the pointer,
// looks up and sparkles while thinking, and smiles when something is done. Pure SVG + CSS, no library.
export type NajmMood = 'idle' | 'think' | 'happy' | 'talk';
export function NajmChar({ size = 40, mood: wanted = 'idle', follow = true, greet = false }: { size?: number; mood?: NajmMood; follow?: boolean; greet?: boolean }) {
  const ref = useRef<SVGSVGElement>(null);
  // greet: a short smile when Najm first appears, then back to the asked mood
  const [hi, setHi] = useState(greet);
  useEffect(() => { if (!greet) return; const id = setTimeout(() => setHi(false), 1700); return () => clearTimeout(id); }, [greet]);
  const mood: NajmMood = hi ? 'happy' : wanted;
  useEffect(() => {
    if (!follow || mood !== 'idle') { ref.current?.style.removeProperty('--ex'); ref.current?.style.removeProperty('--ey'); return; }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !window.matchMedia('(pointer: fine)').matches) return;
    let raf = 0; let x = 0, y = 0;
    const move = (e: PointerEvent) => { x = e.clientX; y = e.clientY; if (!raf) raf = requestAnimationFrame(apply); };
    const apply = () => { raf = 0; const el = ref.current; if (!el) return; const r = el.getBoundingClientRect(); const dx = x - (r.left + r.width / 2), dy = y - (r.top + r.height / 2); const d = Math.hypot(dx, dy) || 1; const k = Math.min(1, d / 240);
      el.style.setProperty('--ex', ((dx / d) * 3.2 * k).toFixed(2) + 'px'); el.style.setProperty('--ey', ((dy / d) * 2.6 * k).toFixed(2) + 'px'); };
    window.addEventListener('pointermove', move, { passive: true });
    return () => { window.removeEventListener('pointermove', move); if (raf) cancelAnimationFrame(raf); };
  }, [follow, mood]);
  return (
    <svg ref={ref} className={'nc ' + mood} width={size} height={size} viewBox="-60 -60 120 120" aria-hidden>
      <g className="nc-sp"><path d="M38-44c1 6 3 8 9 9-6 1-8 3-9 9-1-6-3-8-9-9 6-1 8-3 9-9Z" /><path d="M-42 30c.8 4 2 5.2 6 6-4 .8-5.2 2-6 6-.8-4-2-5.2-6-6 4-.8 5.2-2 6-6Z" /></g>
      <g className="nc-body">
        <path className="nc-star" d="M0-50C4-18 18-4 50 0 18 4 4 18 0 50-4 18-18 4-50 0-18-4-4-18 0-50Z" />
        <g className="nc-face">
          <g className="nc-eyes"><ellipse cx="-8.5" cy="-1" rx="3.3" ry="4.6" /><ellipse cx="8.5" cy="-1" rx="3.3" ry="4.6" /></g>
          <g className="nc-smile"><path d="M-12.5 0q4-6 8 0" /><path d="M4.5 0q4-6 8 0" /></g>
          <ellipse className="nc-mouth" cx="0" cy="9" rx="3" ry="1.6" />
        </g>
      </g>
    </svg>
  );
}
