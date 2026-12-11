'use client';
import { useEffect, useState } from 'react';
import { readBuild, buildStep } from './buildPhase';

type T = (ar: string, en: string) => string;

/** Two taps to stop: the second one states exactly what stopping costs. */
export function StopBtn({ onStop, stopping, t }: { onStop: () => void; stopping: boolean; t: T }) {
  const [ask, setAsk] = useState(false);
  useEffect(() => { if (!ask) return; const id = setTimeout(() => setAsk(false), 8000); return () => clearTimeout(id); }, [ask]);
  if (stopping) return <span className="bb-wait">{t('جارٍ الإيقاف…', 'Stopping…')}</span>;
  if (!ask) return <button type="button" className="chip bb-stop" onClick={() => setAsk(true)}><i />{t('إيقاف', 'Stop')}</button>;
  return (
    <span className="bb-ask">
      <small>{t('تُخصم كلفة ما أُنجز فقط، ولا يتغيّر موقعك.', 'Only the work done so far is charged. Your site stays as it is.')}</small>
      <button type="button" className="btn btn-dark sm" onClick={() => { setAsk(false); onStop(); }}>{t('تأكيد الإيقاف', 'Confirm stop')}</button>
      <button type="button" className="btn btn-ghost sm" onClick={() => setAsk(false)}>{t('متابعة', 'Keep going')}</button>
    </span>
  );
}

/** The strip above the composer while Najm works: current step, elapsed time and the stop button. */
export function BuildBar({ stream, since, server, stopping, onStop, t }: { stream: string; since: number; server: boolean; stopping: boolean; onStop: () => void; t: T }) {
  const [, tick] = useState(0);
  useEffect(() => { const iv = setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(iv); }, []);
  const sec = Math.max(0, Math.round((Date.now() - since) / 1000));
  const st = buildStep(readBuild(stream), t);
  return (
    <div className="bb" role="status">
      <span className="bb-spin" />
      <div className="bb-txt">
        <b>{server && !stream ? t('العمل مستمر على الخادم', 'Still working on the server') : st.label}</b>
        {(!server || !!stream) && <small>{t(`الخطوة ${st.n} من ${st.total}`, `Step ${st.n} of ${st.total}`)}</small>}
      </div>
      <small className="bb-time" dir="ltr">{Math.floor(sec / 60)}:{String(sec % 60).padStart(2, '0')}</small>
      <StopBtn onStop={onStop} stopping={stopping} t={t} />
    </div>
  );
}
