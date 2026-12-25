'use client';
import { useState, type CSSProperties } from 'react';
import { RotateCcw, Check } from 'lucide-react';
import { useUI } from './providers';
import { MOTIONS, MOTION_BASE } from '@/lib/logoMotion';

const CSS = MOTION_BASE + MOTIONS.map((m) => m.css).join('');

/** Live previews of the ready logo animations on the client's own logo; the AI's suggestions come first. */
export function LogoMotionPicker({ src, alt, accent, value, onChange, suggested = [], why = '' }: { src: string; alt: string; accent: string; value: string; onChange: (id: string) => void; suggested?: string[]; why?: string }) {
  const { t } = useUI();
  const [run, setRun] = useState(0);
  const order = [...suggested.map((id) => MOTIONS.find((m) => m.id === id)!).filter(Boolean), ...MOTIONS.filter((m) => !suggested.includes(m.id))];
  const style = { '--nl-ac': /^#[0-9a-f]{6}$/i.test(accent) ? accent : '#5B2EFF', '--nl-size': '96px' } as CSSProperties;
  return (
    <div className="lm" style={style}>
      <style>{CSS}</style>
      <div className="lm-head">
        <b>{t('حركة الشعار', 'Logo animation')}</b>
        <button type="button" className="btn btn-ghost sm" onClick={() => setRun((x) => x + 1)}><RotateCcw size={14} />{t('أعد التشغيل', 'Replay')}</button>
      </div>
      {why && <p className="muted lm-why" dir="auto">{why}</p>}
      <div className="lm-grid" role="radiogroup" aria-label={t('حركة الشعار', 'Logo animation')}>
        <button type="button" role="radio" aria-checked={value === ''} className={'lm-opt' + (value === '' ? ' on' : '')} onClick={() => onChange('')}>
          <span className="lm-stage"><span className="nl-wrap"><img className="nl-logo" src={src} alt="" /></span></span>
          <b>{t('بدون حركة', 'No animation')}</b>
        </button>
        {order.map((m) => (
          <button type="button" key={m.id} role="radio" aria-checked={value === m.id} className={'lm-opt' + (value === m.id ? ' on' : '')} onClick={() => { onChange(m.id); setRun((x) => x + 1); }}>
            <span className="lm-stage" key={m.id + run}>
              <span className={'nl-wrap nl-' + m.id}>
                {m.extra === 'ring' && <svg className="nl-svg" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="48" /></svg>}
                {m.extra === 'orbit' && <span className="nl-o" aria-hidden="true"><i /></span>}
                <img className="nl-logo" src={src} alt={alt} />
              </span>
            </span>
            <b>{t(m.ar, m.en)}{value === m.id && <Check size={14} />}</b>
            <small>{t(m.dAr, m.dEn)}</small>
            {suggested.includes(m.id) && <em>{t('مقترح', 'Suggested')}</em>}
          </button>
        ))}
      </div>
    </div>
  );
}
