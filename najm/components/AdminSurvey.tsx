'use client';
import { useEffect, useState } from 'react';
import { sb } from '@/lib/supabase/client';
import { useUI } from './providers';
import { OB_STEPS } from '@/lib/onboarding';

type Totals = { total?: number; skipped?: number } & Partial<Record<'role' | 'goal' | 'field' | 'source', Record<string, number>>>;

/** Answers to the welcome questions, as counts only. No names and no single account are shown. */
export function AdminSurvey() {
  const { t } = useUI();
  const [d, setD] = useState<Totals | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => { sb().rpc('najm_admin_onboarding').then(({ data, error }) => { if (error) setErr(true); setD((data as Totals) || {}); }); }, []);
  if (!d) return <div className="card"><p className="muted">{t('جارٍ التحميل…', 'Loading…')}</p></div>;
  const total = d.total || 0; const skipped = d.skipped || 0; const answered = total - skipped;
  return (
    <>
      <div className="ad-kpis">
        <div className="card ad-kpi"><small>{t('شاهدوا الأسئلة', 'Saw the questions')}</small><b>{total.toLocaleString('en-US')}</b></div>
        <div className="card ad-kpi"><small>{t('أجابوا', 'Answered')}</small><b>{answered.toLocaleString('en-US')}</b></div>
        <div className="card ad-kpi"><small>{t('تخطّوا', 'Skipped')}</small><b>{skipped.toLocaleString('en-US')}</b></div>
      </div>
      {err && <div className="card"><p className="muted">{t('تعذّر تحميل النتائج الآن.', 'Could not load the results now.')}</p></div>}
      {!err && total === 0 && <div className="card"><p className="muted">{t('لا توجد إجابات بعد. تظهر النتائج هنا بعد أول تسجيل جديد.', 'No answers yet. Results appear here after the first new sign-up.')}</p></div>}
      {total > 0 && (
        <div className="ad-kpis" style={{ marginTop: 12 }}>
          {OB_STEPS.map((s) => {
            const m = d[s.key] || {}; const sum = Object.values(m).reduce((a, b) => a + b, 0);
            const rows = s.opts.map((o) => ({ o, n: m[o.id] || 0 })).sort((a, b) => b.n - a.n);
            return (
              <div key={s.key} className="card">
                <div className="ad-ch-h"><b>{t(s.ar, s.en)}</b><span className="muted">{sum.toLocaleString('en-US')}</span></div>
                <div className="ad-bars">{rows.map(({ o, n }) => (
                  <div key={o.id}><span>{t(o.ar, o.en)}</span><i style={{ width: (sum ? Math.round((n / sum) * 100) : 0) + '%', background: '#B794FF' }} /><b>{n.toLocaleString('en-US')}</b></div>))}
                </div>
              </div>);
          })}
        </div>)}
    </>
  );
}
