'use client';
import { useEffect, useState } from 'react';
import { ScrollText } from 'lucide-react';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import './hub.css';

// The project's build log: every build and edit Najm ran on it, how it ended, how long it took and the stars it cost.
// Failures say why in plain words (and that nothing was charged where that is so). Model names are shown to admins only.

type Run = { at: string; kind: 'build' | 'edit' | 'fix'; outcome: string; ms: number; stars: number; model: string | null };
type Log = { runs: Run[]; days30: { total: number; ok: number; stars: number; avg_ms: number } };

export function BuildLogBox({ projectId }: { projectId: string }) {
  const { t } = useUI();
  const [log, setLog] = useState<Log | null>(null);
  const [err, setErr] = useState<'' | 'access' | 'load'>('');
  const [tick, setTick] = useState(0);
  const [all, setAll] = useState(false);
  useEffect(() => {
    let on = true;
    setErr(''); setLog(null);
    // a refusal (not this project's team) and a failed read are told apart, so the log never just disappears
    sb().rpc('najm_project_build_log', { p_project: projectId, p_limit: 50 }).then(
      ({ data, error }) => { if (!on) return; if (error || !data) setErr(error && /FORBIDDEN|forbidden|42501/.test(`${error.message} ${error.code}`) ? 'access' : 'load'); else setLog(data as Log); },
      () => { if (on) setErr('load'); });
    return () => { on = false; };
  }, [projectId, tick]);
  const kind = (k: Run['kind']) => (k === 'build' ? t('بناء', 'Build') : k === 'fix' ? t('إصلاح', 'Fix') : t('تعديل', 'Edit'));
  const result = (o: string): [string, 'good' | 'mid' | 'bad'] => {
    switch (o) {
      case 'ok': return [t('تم', 'Done'), 'good'];
      case 'stopped': return [t('أوقفته أنت', 'Stopped by you'), 'mid'];
      case 'NO_CHANGE': return [t('لم يتغيّر شيء، بلا خصم', 'Nothing changed, not charged'), 'mid'];
      case 'MOVED': return [t('الصفحة تغيّرت أثناء العمل، بلا خصم', 'Page changed meanwhile, not charged'), 'bad'];
      case 'SAVE': return [t('تعذّر الحفظ، بلا خصم', 'Could not save, not charged'), 'bad'];
      case 'BROKEN': return [t('النتيجة لا تعمل فلم تُحفظ', 'Result did not work, not saved'), 'bad'];
      case 'TIMEOUT': return [t('انتهى الوقت', 'Ran out of time'), 'bad'];
      case 'GATEWAY_CREDIT': return [t('خدمة الذكاء الاصطناعي غير متاحة مؤقتاً', 'AI service unavailable for now'), 'bad'];
      default: return [t('تعذّر الإكمال', 'Could not finish'), 'bad'];
    }
  };
  const dur = (ms: number) => { const s = Math.round(ms / 1000); return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`; };
  const runs = log ? (all ? log.runs : log.runs.slice(0, 10)) : [];
  return (
    <div className="card db">
      <div className="db-top"><h3><ScrollText size={18} /> {t('سجل البناء', 'Build log')}</h3>
        {log && log.days30.total > 0 && <span className="muted sm">{t(`آخر 30 يوماً: ${log.days30.ok} من ${log.days30.total} تمت · ${log.days30.stars.toLocaleString('en-US')} نجمة · متوسط ${dur(log.days30.avg_ms)}`, `Last 30 days: ${log.days30.ok} of ${log.days30.total} done · ${log.days30.stars.toLocaleString('en-US')} stars · average ${dur(log.days30.avg_ms)}`)}</span>}
      </div>
      {!log && !err && <p className="muted sm">…</p>}
      {err === 'access' && <p className="muted sm">{t('سجل البناء يظهر لمالك المشروع وفريقه فقط.', 'The build log is shown to the project owner and team only.')}</p>}
      {err === 'load' && <p className="muted sm" role="alert">{t('تعذّر تحميل سجل البناء الآن.', 'Could not load the build log right now.')} <button type="button" className="btn btn-ghost sm" onClick={() => setTick((n) => n + 1)}>{t('أعد المحاولة', 'Try again')}</button></p>}
      {log && log.runs.length === 0 && <p className="muted sm">{t('يظهر هنا كل بناء وتعديل يجريه نجم على هذا المشروع.', 'Every build and edit Najm runs on this project shows here.')}</p>}
      {log && log.runs.length > 0 && <div className="db-log"><table>
        <thead><tr><th>{t('الوقت', 'When')}</th><th>{t('النوع', 'Kind')}</th><th>{t('النتيجة', 'Result')}</th><th>{t('المدة', 'Time')}</th><th>{t('النجوم', 'Stars')}</th>{runs.some((r) => r.model) && <th>{t('النموذج', 'Model')}</th>}</tr></thead>
        <tbody>{runs.map((r, i) => { const [label, tone] = result(r.outcome); return (
          <tr key={i}><td>{new Date(r.at).toLocaleString()}</td><td>{kind(r.kind)}</td><td className={'bl-' + tone}>{label}</td><td dir="ltr">{dur(r.ms)}</td><td dir="ltr">{r.stars ? r.stars.toLocaleString('en-US') : '0'}</td>{runs.some((x) => x.model) && <td dir="ltr">{r.model || ''}</td>}</tr>
        ); })}</tbody>
      </table></div>}
      {log && log.runs.length > 10 && <button type="button" className="btn btn-ghost sm" onClick={() => setAll((v) => !v)}>{all ? t('عرض أقل', 'Show less') : t(`عرض الكل (${log.runs.length})`, `Show all (${log.runs.length})`)}</button>}
    </div>
  );
}
