'use client';
import { Check, Sparkles } from 'lucide-react';
import type { Direction } from '@/lib/directions';

/** Three (or more) design directions as small visual cards, plus "let Najm choose". Used before the first build and on the requirements page. */
export function DirectionCards({ list, value, onPick, t, compact }: {
  list: Direction[]; value: string | null; onPick: (id: string | null) => void; t: (a: string, b: string) => string; compact?: boolean;
}) {
  return (
    <div className={'dirs' + (compact ? ' sm' : '')} role="radiogroup" aria-label={t('اتجاه التصميم', 'Design direction')}>
      {list.map((d) => {
        const [bg, surface, primary, accent, text] = d.colors;
        const on = value === d.id;
        return (
          <button key={d.id} type="button" role="radio" aria-checked={on} className={'dir' + (on ? ' on' : '')} onClick={() => onPick(on ? null : d.id)}>
            <span className="dir-mock" style={{ background: bg, color: text }} aria-hidden>
              <i className="dir-bar" style={{ background: surface }}><i style={{ background: primary }} /></i>
              <i className="dir-hero"><i style={{ background: text, opacity: 0.85 }} /><i style={{ background: text, opacity: 0.35 }} /><i className="dir-btn" style={{ background: primary }} /><i className="dir-btn" style={{ background: accent }} /></i>
              <i className="dir-cards"><i style={{ background: surface }} /><i style={{ background: surface }} /><i style={{ background: surface }} /></i>
            </span>
            <span className="dir-txt">
              <b>{t(d.ar, d.en)}{on && <Check size={14} />}</b>
              {!compact && <small>{t(d.moodAr, d.moodEn)}</small>}
              <span className="dir-sw">{d.colors.slice(2, 4).concat(d.colors[0]).map((c) => <i key={c} style={{ background: c }} />)}</span>
            </span>
          </button>
        );
      })}
      <button type="button" role="radio" aria-checked={value === null} className={'dir dir-auto' + (value === null ? ' on' : '')} onClick={() => onPick(null)}>
        <Sparkles size={18} /><span className="dir-txt"><b>{t('نجم يختار', 'Najm chooses')}{value === null && <Check size={14} />}</b>{!compact && <small>{t('يختار الشكل الأنسب لنشاطك', 'Picks the look that suits your business')}</small>}</span>
      </button>
    </div>
  );
}
