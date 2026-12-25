'use client';
import { useEffect, useState } from 'react';
import { sb } from '@/lib/supabase/client';
import { useUI } from '@/components/providers';

type Row = { query: string; calls: number; mean_ms: number; max_ms: number; total_ms: number; rows_per_call: number };
const n = (v: number) => (Number(v) || 0).toLocaleString('en-US', { maximumFractionDigits: 1 });

/** The slowest database statements of the platform (average time per call), for the platform owner only. */
export function SlowQueries() {
  const { t } = useUI();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState('');
  const [open, setOpen] = useState(-1);

  async function load() {
    setErr(''); setRows(null);
    const { data, error } = await sb().rpc('najm_admin_slow_queries', { p_limit: 25 });
    if (error) { setErr(/FORBIDDEN/.test(error.message) ? t('هذه الصفحة لمالك المنصة فقط.', 'This page is for the platform owner only.') : t('تعمل هذه الصفحة بعد تحديث قاعدة البيانات.', 'Needs the database update.')); setRows([]); return; }
    setRows((data as Row[]) || []);
  }
  useEffect(() => { load(); }, []); // eslint-disable-line

  const slow = (rows || []).filter((r) => Number(r.mean_ms) >= 200).length;
  return (
    <div className="card">
      <div className="ad-tools"><b>{t('الاستعلامات البطيئة', 'Slow queries')}</b><button className="btn btn-ghost sm" onClick={load}>{t('حدّث', 'Refresh')}</button></div>
      <p className="muted">{t('أبطأ أوامر قاعدة البيانات في نجم حسب متوسط زمن التنفيذ منذ آخر تصفير للإحصاءات. ما يزيد متوسطه عن 200 جزء من الثانية يحتاج غالباً فهرساً أو تقليل البيانات المقروءة. القيم بلا بيانات العملاء.', 'Najm’s slowest database statements by average time since stats were last reset. Anything averaging over 200 ms usually needs an index or less data read. Values carry no customer data.')}</p>
      {err && <div className="err">{err}</div>}
      {rows === null ? <p className="muted">{t('جارٍ التحميل…', 'Loading…')}</p> : rows.length > 0 && (
        <>
          <p className="muted">{slow ? t(`${slow} من الأوامر متوسطها فوق 200 جزء من الثانية.`, `${slow} statements average over 200 ms.`) : t('لا يوجد أمر متوسطه فوق 200 جزء من الثانية.', 'No statement averages over 200 ms.')}</p>
          <div style={{ overflowX: 'auto' }}>
            <table className="table">
              <thead><tr><th>{t('الأمر', 'Statement')}</th><th>{t('المتوسط (ms)', 'Mean (ms)')}</th><th>{t('الأقصى', 'Max')}</th><th>{t('المرات', 'Calls')}</th><th>{t('صفوف/مرة', 'Rows/call')}</th></tr></thead>
              <tbody>{rows.map((r, i) => (
                <tr key={i} onClick={() => setOpen(open === i ? -1 : i)} style={{ cursor: 'pointer' }}>
                  <td dir="ltr" style={{ fontFamily: 'ui-monospace,monospace', fontSize: 12, maxWidth: 520, whiteSpace: open === i ? 'pre-wrap' : 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.query}</td>
                  <td style={{ color: Number(r.mean_ms) >= 200 ? 'var(--danger, #d33)' : undefined, fontWeight: 600 }}>{n(r.mean_ms)}</td>
                  <td>{n(r.max_ms)}</td><td>{n(r.calls)}</td><td>{n(r.rows_per_call)}</td>
                </tr>))}</tbody>
            </table>
          </div>
        </>)}
    </div>
  );
}
