'use client';
import { useEffect, useState } from 'react';
import { sb } from '@/lib/supabase/client';
import { useUI } from '@/components/providers';

type Agg = { runs: number; ok: number; failed: number; stopped?: number; p50: number; p90?: number; stars?: number };
type Stats = { days: number; total: Agg; by_kind: (Agg & { kind: string })[]; by_model: (Agg & { model: string })[]; by_outcome: { outcome: string; n: number }[]; by_day: { day: string; runs: number; ok: number; failed: number }[] };

const sec = (ms: number) => (ms ? (ms / 1000).toFixed(ms < 10000 ? 1 : 0) + 's' : '—');
const pct = (a: Agg) => { const done = a.ok + a.failed; return done ? Math.round((a.ok / done) * 100) + '%' : '—'; };
const OUT: Record<string, [string, string]> = { ok: ['نجح', 'Succeeded'], stopped: ['أوقفه صاحبه', 'Stopped by owner'], SAVE: ['تعذّر الحفظ', 'Could not save'], MOVED: ['الصفحة تغيّرت أثناء العمل', 'Page changed meanwhile'], TIMEOUT: ['انتهى الوقت', 'Timed out'], error: ['خطأ', 'Error'] };
const KIND: Record<string, [string, string]> = { build: ['بناء جديد', 'New build'], edit: ['تعديل', 'Edit'], fix: ['إصلاح بلاغ', 'Reported fix'] };

/** Build success rate and build time: one row per finished build or edit, written by the build route. */
export function BuildStats() {
  const { t } = useUI();
  const [days, setDays] = useState(7);
  const [d, setD] = useState<Stats | null>(null); const [err, setErr] = useState('');
  useEffect(() => {
    setD(null); setErr('');
    sb().rpc('najm_admin_build_stats', { p_days: days }).then(({ data, error }) => {
      if (error) setErr(/forbidden/.test(error.message) ? t('صلاحيتك لا تسمح بعرض هذه البيانات.', 'Your role cannot see this data.') : t('تعمل هذه الميزة بعد تحديث قاعدة البيانات.', 'This works after the database update.'));
      else setD(data as Stats);
    });
  }, [days]); // eslint-disable-line
  const max = d ? Math.max(1, ...d.by_day.map((x) => x.runs)) : 1;
  return (
    <div className="card" style={{ padding: 18, marginBottom: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <h3 style={{ margin: 0 }}>{t('نجاح البناء ومدته', 'Build success and time')}</h3>
        <select className="input" style={{ width: 'auto' }} value={days} onChange={(e) => setDays(Number(e.target.value))}>{[1, 7, 30, 90].map((n) => <option key={n} value={n}>{t(n === 1 ? 'آخر يوم' : `آخر ${n} يوماً`, n === 1 ? 'Last day' : `Last ${n} days`)}</option>)}</select>
      </div>
      <p className="muted" style={{ fontSize: 13, margin: '6px 0 12px' }}>{t('نسبة النجاح من الطلبات التي انتهت، دون ما أوقفه صاحبه. المدة من بدء الطلب حتى حفظ النتيجة، للناجحة فقط.', 'Success rate of requests that finished, not counting those the owner stopped. Time runs from the request to the saved result, successful ones only.')}</p>
      {err && <div className="err">{err}</div>}
      {d && (d.total.runs === 0 ? <p className="muted">{t('لا طلبات بناء مسجلة في هذه المدة بعد.', 'No build requests recorded in this period yet.')}</p> : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(130px,1fr))', gap: 10 }}>
            {[[t('الطلبات', 'Requests'), d.total.runs.toLocaleString('en-US')], [t('نسبة النجاح', 'Success rate'), pct(d.total)], [t('فشلت', 'Failed'), d.total.failed.toLocaleString('en-US')], [t('أوقفها أصحابها', 'Stopped'), (d.total.stopped || 0).toLocaleString('en-US')], [t('المدة الوسطى', 'Median time'), sec(d.total.p50)], [t('أبطأ 10%', 'Slowest 10%'), sec(d.total.p90 || 0)]].map(([a, b]) => (
              <div key={a} style={{ border: '1px solid var(--line)', borderRadius: 12, padding: '10px 12px' }}><small className="muted">{a}</small><div style={{ fontSize: 20, fontWeight: 700 }} dir="ltr">{b}</div></div>
            ))}
          </div>
          {d.by_day.length > 1 && <div style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height: 70, margin: '14px 0 4px' }} aria-label={t('الطلبات يومياً', 'Requests per day')}>
            {d.by_day.map((x) => <div key={x.day} title={`${x.day}: ${x.runs} · ${t('فشل', 'failed')} ${x.failed}`} style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', height: '100%' }}>
              <div style={{ height: `${(x.failed / max) * 100}%`, background: '#e5484d' }} /><div style={{ height: `${((x.runs - x.failed) / max) * 100}%`, background: 'var(--mint, #12b886)' }} /></div>)}
          </div>}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))', gap: 14, marginTop: 12 }}>
            <table className="tbl" style={{ width: '100%', fontSize: 13 }}><thead><tr><th>{t('النوع', 'Kind')}</th><th>{t('الطلبات', 'Requests')}</th><th>{t('النجاح', 'Success')}</th><th>{t('الوسطى', 'Median')}</th></tr></thead>
              <tbody>{d.by_kind.map((k) => <tr key={k.kind}><td>{t(...(KIND[k.kind] || [k.kind, k.kind]))}</td><td dir="ltr">{k.runs}</td><td dir="ltr">{pct(k)}</td><td dir="ltr">{sec(k.p50)}</td></tr>)}</tbody></table>
            <table className="tbl" style={{ width: '100%', fontSize: 13 }}><thead><tr><th>{t('النموذج', 'Model')}</th><th>{t('الطلبات', 'Requests')}</th><th>{t('النجاح', 'Success')}</th><th>{t('الوسطى / الأبطأ', 'Median / p90')}</th></tr></thead>
              <tbody>{d.by_model.map((k) => <tr key={k.model}><td dir="ltr">{k.model || '—'}</td><td dir="ltr">{k.runs}</td><td dir="ltr">{pct(k)}</td><td dir="ltr">{sec(k.p50)} / {sec(k.p90 || 0)}</td></tr>)}</tbody></table>
            <table className="tbl" style={{ width: '100%', fontSize: 13 }}><thead><tr><th>{t('النتيجة', 'Outcome')}</th><th>{t('العدد', 'Count')}</th></tr></thead>
              <tbody>{d.by_outcome.map((o) => <tr key={o.outcome}><td>{OUT[o.outcome] ? t(...OUT[o.outcome]) : <span dir="ltr">{o.outcome}</span>}</td><td dir="ltr">{o.n}</td></tr>)}</tbody></table>
          </div>
        </>
      ))}
    </div>
  );
}
