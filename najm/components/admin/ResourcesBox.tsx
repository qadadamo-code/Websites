'use client';
import { useCallback, useEffect, useState } from 'react';
import { sb } from '@/lib/supabase/client';
import { useUI } from '@/components/providers';

type Alert = { id: number; key: string; level: 'warn' | 'crit'; title: string; detail: string | null; created_at: string; seen_at: string; resolved_at: string | null };
type Res = {
  db_bytes: number; storage_bytes: number; storage_files: number; conns: number; max_conns: number; cache_hit: number | null;
  tables: { name: string; bytes: number; rows: number }[];
  limits: { db_mb: number; storage_mb: number; build_min: number; conn_pct: number; last_run: string | null };
  alerts: Alert[];
};
const mb = (b: number) => (Number(b) / 1048576).toLocaleString('en-US', { maximumFractionDigits: 1 });

/** Database, file storage and connection use against the owner's limits, and the alerts raised when a limit is passed. */
export function ResourcesBox({ owner }: { owner: boolean }) {
  const { t } = useUI();
  const [r, setR] = useState<Res | null>(null);
  const [err, setErr] = useState(''); const [msg, setMsg] = useState('');
  const [lim, setLim] = useState({ db_mb: '', storage_mb: '', build_min: '', conn_pct: '' });
  const load = useCallback(async () => {
    const { data, error } = await sb().rpc('najm_admin_resources');
    if (error) { setErr(t('تعمل هذه الصفحة بعد تحديث قاعدة البيانات.', 'Needs the database update.')); return; }
    const x = data as Res; setR(x); setErr('');
    setLim({ db_mb: String(x.limits.db_mb), storage_mb: String(x.limits.storage_mb), build_min: String(x.limits.build_min), conn_pct: String(x.limits.conn_pct) });
  }, [t]);
  useEffect(() => { load(); }, [load]);

  async function save() {
    setMsg(''); setErr('');
    const v = { p_db_mb: Number(lim.db_mb), p_storage_mb: Number(lim.storage_mb), p_build_min: Number(lim.build_min), p_conn_pct: Number(lim.conn_pct) };
    if (Object.values(v).some((n) => !Number.isInteger(n) || n <= 0)) { setErr(t('اكتب أرقاماً صحيحة.', 'Enter whole numbers.')); return; }
    const { error } = await sb().rpc('najm_admin_set_alert_limits', v);
    if (error) { setErr(t('تعذّر الحفظ. تأكد أن القيم ضمن الحدود المعقولة.', 'Could not save. Check the values are in a sensible range.')); return; }
    setMsg(t('حُفظت الحدود، وتُطبَّق في الفحص القادم.', 'Limits saved; the next check uses them.')); load();
  }
  async function resolve(a: Alert) {
    const { error } = await sb().rpc('najm_admin_resolve_alert', { p_id: a.id });
    if (!error) load();
  }

  if (!r) return <div className="card"><b>{t('الموارد والتنبيهات', 'Resources and alerts')}</b>{err ? <div className="err">{err}</div> : <p className="muted">{t('جارٍ التحميل…', 'Loading…')}</p>}</div>;
  const meters: [string, number, number, string][] = [
    [t('قاعدة البيانات', 'Database'), r.db_bytes / 1048576, r.limits.db_mb, t(`${mb(r.db_bytes)} من ${r.limits.db_mb} ميغابايت`, `${mb(r.db_bytes)} of ${r.limits.db_mb} MB`)],
    [t('الملفات والصور', 'Files and images'), r.storage_bytes / 1048576, r.limits.storage_mb, t(`${mb(r.storage_bytes)} من ${r.limits.storage_mb} ميغابايت · ${r.storage_files} ملف`, `${mb(r.storage_bytes)} of ${r.limits.storage_mb} MB · ${r.storage_files} files`)],
    [t('اتصالات قاعدة البيانات', 'Database connections'), r.conns, r.max_conns, t(`${r.conns} من ${r.max_conns}`, `${r.conns} of ${r.max_conns}`)],
  ];
  const open = r.alerts.filter((a) => !a.resolved_at);
  return (
    <div className="card">
      <div className="ad-tools"><b>{t('الموارد والتنبيهات', 'Resources and alerts')}</b><button className="btn btn-ghost sm" onClick={load}>{t('حدّث', 'Refresh')}</button></div>
      <p className="muted">{open.length ? t(`${open.length} تنبيه مفتوح الآن.`, `${open.length} open alert(s).`) : t('لا تنبيهات مفتوحة. يفحص نجم هذه الموارد كل بضع دقائق، ويرسل لكل المسؤولين إشعاراً عند تجاوز 80% من أي حد، ويغلق التنبيه وحده عند عودة القيمة.', 'No open alerts. Najm checks these every few minutes, notifies every admin past 80% of a limit, and closes the alert by itself when the value is back.')}</p>
      {err && <div className="err">{err}</div>}
      {msg && <div className="ok">{msg}</div>}
      <div className="res-meters">{meters.map(([name, used, max, txt]) => { const p = Math.min(100, Math.round((100 * used) / Math.max(max, 1))); return (
        <div key={name}><div className="res-h"><b>{name}</b><span className="muted">{txt}</span></div>
          <div className="res-bar" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={p} aria-label={name}><i style={{ width: p + '%' }} className={p >= 95 ? 'crit' : p >= 80 ? 'warn' : ''} /></div></div>); })}</div>
      <p className="muted" style={{ marginTop: 8 }}>{r.cache_hit != null && t(`نسبة القراءة من الذاكرة المؤقتة: ${r.cache_hit}% (الأفضل فوق 99%).`, `Cache hit rate: ${r.cache_hit}% (best above 99%).`)} {r.limits.last_run && t(`آخر فحص: ${new Date(r.limits.last_run).toLocaleTimeString('en-GB')}.`, `Last check: ${new Date(r.limits.last_run).toLocaleTimeString('en-GB')}.`)}</p>
      {open.length > 0 && <ul className="res-alerts">{open.map((a) => (
        <li key={a.id} className={a.level}><div><b dir="auto">{a.title}</b><small className="muted" dir="auto">{a.detail}</small><small className="muted">{t('منذ', 'Since')} {new Date(a.created_at).toLocaleString('en-GB')}</small></div>
          <button className="btn btn-ghost sm" onClick={() => resolve(a)}>{t('أغلقه', 'Close')}</button></li>))}</ul>}
      <details style={{ marginTop: 10 }}><summary>{t('أكبر الجداول', 'Largest tables')}</summary>
        <table className="table"><thead><tr><th>{t('الجدول', 'Table')}</th><th>{t('الحجم (MB)', 'Size (MB)')}</th><th>{t('الصفوف تقريباً', 'Rows (approx.)')}</th></tr></thead>
          <tbody>{r.tables.map((x) => <tr key={x.name}><td dir="ltr">{x.name}</td><td>{mb(x.bytes)}</td><td>{Number(x.rows).toLocaleString('en-US')}</td></tr>)}</tbody></table>
      </details>
      {r.alerts.some((a) => a.resolved_at) && <details style={{ marginTop: 6 }}><summary>{t('تنبيهات سابقة', 'Earlier alerts')}</summary>
        <ul className="res-alerts">{r.alerts.filter((a) => a.resolved_at).map((a) => <li key={a.id}><div><b dir="auto">{a.title}</b><small className="muted">{new Date(a.created_at).toLocaleString('en-GB')} → {new Date(a.resolved_at!).toLocaleString('en-GB')}</small></div></li>)}</ul></details>}
      {owner && <details style={{ marginTop: 6 }}><summary>{t('حدود التنبيه', 'Alert limits')}</summary>
        <p className="muted">{t('اكتب حدود خطتك الحالية في Supabase. ينبّهك نجم عند 80% وعند 95%.', 'Enter your current Supabase plan limits. Najm alerts you at 80% and at 95%.')}</p>
        <div className="res-lim">
          <label>{t('قاعدة البيانات (MB)', 'Database (MB)')}<input className="input" inputMode="numeric" dir="ltr" value={lim.db_mb} onChange={(e) => setLim({ ...lim, db_mb: e.target.value })} /></label>
          <label>{t('الملفات (MB)', 'Files (MB)')}<input className="input" inputMode="numeric" dir="ltr" value={lim.storage_mb} onChange={(e) => setLim({ ...lim, storage_mb: e.target.value })} /></label>
          <label>{t('بناء عالق بعد (دقيقة)', 'Build stuck after (min)')}<input className="input" inputMode="numeric" dir="ltr" value={lim.build_min} onChange={(e) => setLim({ ...lim, build_min: e.target.value })} /></label>
          <label>{t('الاتصالات (% من الأقصى)', 'Connections (% of max)')}<input className="input" inputMode="numeric" dir="ltr" value={lim.conn_pct} onChange={(e) => setLim({ ...lim, conn_pct: e.target.value })} /></label>
        </div>
        <button className="btn btn-dark sm" style={{ marginTop: 8 }} onClick={save}>{t('احفظ الحدود', 'Save limits')}</button>
      </details>}
    </div>
  );
}
