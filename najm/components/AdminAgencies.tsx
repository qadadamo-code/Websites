'use client';
import { useEffect, useState } from 'react';
import { useUI } from './providers';
import { sb } from '@/lib/supabase/client';

type A = { user_id: string; name: string; logo: string | null; status: string; rate: number | null; note: string | null; created_at: string; clients: number };

/** Agency applications: approve or reject, set a rate for one agency, or the default rate for all. */
export function AdminAgencies() {
  const { t } = useUI();
  const [list, setList] = useState<A[] | null>(null); const [def, setDef] = useState(0.3); const [off, setOff] = useState(false);
  const [rates, setRates] = useState<Record<string, string>>({}); const [msg, setMsg] = useState('');
  async function load() {
    const { data, error } = await sb().rpc('najm_agency_list');
    if (error) { setOff(true); return; }
    const arr = (data || []) as (A & { default_rate?: number })[];
    const last = arr[arr.length - 1];
    if (last && last.default_rate != null) setDef(Number(last.default_rate));
    setList(arr.filter((x) => x.user_id) as A[]);
  }
  useEffect(() => { load(); }, []);
  if (off) return null;
  async function decide(a: A, status: 'approved' | 'rejected') {
    const raw = (rates[a.user_id] ?? '').trim();
    const rate = raw === '' ? null : Number(raw) / 100;
    if (rate !== null && (!Number.isFinite(rate) || rate < 0 || rate > 0.5)) return setMsg(t('النسبة بين 0 و50%.', 'The rate is between 0 and 50%.'));
    const note = status === 'rejected' ? window.prompt(t('سبب الرفض (يصل للوكالة، اختياري)', 'Reason (sent to the agency, optional)')) || null : null;
    const { error } = await sb().rpc('najm_agency_decide', { p_user: a.user_id, p_status: status, p_rate: rate, p_note: note });
    setMsg(error ? t('تعذّر الحفظ.', 'Could not save.') : t('حُفظ.', 'Saved.')); load();
  }
  async function saveDef() {
    const v = Number(window.prompt(t('النسبة الافتراضية للوكالات (٪)', 'Default agency rate (%)'), String(Math.round(def * 100))));
    if (!Number.isFinite(v) || v < 0 || v > 50) return;
    const { error } = await sb().rpc('najm_agency_default_rate', { p_rate: v / 100 });
    setMsg(error ? t('تعذّر الحفظ.', 'Could not save.') : t('حُفظت النسبة الافتراضية.', 'Default rate saved.')); load();
  }
  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <h3>{t('الوكالات', 'Agencies')}</h3>
        <button className="btn btn-ghost sm" onClick={saveDef}>{t(`النسبة الافتراضية: ${Math.round(def * 100)}%`, `Default rate: ${Math.round(def * 100)}%`)}</button>
      </div>
      <p className="muted">{t('الوكالة المعتمدة تأخذ نسبتها الخاصة إن وُجدت، وإلا النسبة الافتراضية، من مدفوعات العملاء الذين سجّلوا برابط دعوتها. اترك خانة النسبة فارغة لاستخدام الافتراضية.', 'An approved agency earns its own rate if set, otherwise the default, on payments of clients who signed up with its invite link. Leave the rate empty to use the default.')}</p>
      {msg && <div className="ok">{msg}</div>}
      {list === null ? <p className="muted">{t('جارٍ التحميل…', 'Loading…')}</p> : list.length === 0 ? <p className="muted">{t('لا طلبات وكالات بعد.', 'No agency applications yet.')}</p> : (
        <div style={{ overflowX: 'auto' }}><table className="table"><thead><tr><th>{t('الوكالة', 'Agency')}</th><th>{t('الحالة', 'Status')}</th><th>{t('العملاء', 'Clients')}</th><th>{t('النسبة ٪', 'Rate %')}</th><th /></tr></thead>
          <tbody>{list.map((a) => (
            <tr key={a.user_id}>
              <td dir="auto">{a.logo && /^https:\/\//.test(a.logo) ? <img src={a.logo} alt="" style={{ height: 20, verticalAlign: 'middle', marginInlineEnd: 6 }} /> : null}{a.name}</td>
              <td>{a.status === 'approved' ? t('معتمدة', 'Approved') : a.status === 'pending' ? t('بانتظار المراجعة', 'Pending') : t('مرفوضة', 'Rejected')}</td>
              <td>{a.clients}</td>
              <td><input className="input" style={{ width: 70 }} inputMode="decimal" placeholder={String(Math.round(def * 100))} value={rates[a.user_id] ?? (a.rate != null ? String(Math.round(a.rate * 100)) : '')} onChange={(e) => setRates({ ...rates, [a.user_id]: e.target.value })} /></td>
              <td style={{ whiteSpace: 'nowrap' }}><button className="btn btn-ghost sm" onClick={() => decide(a, 'approved')}>{a.status === 'approved' ? t('احفظ', 'Save') : t('اعتمد', 'Approve')}</button> {a.status !== 'rejected' && <button className="btn btn-ghost sm" onClick={() => decide(a, 'rejected')}>{t('ارفض', 'Reject')}</button>}</td>
            </tr>))}</tbody></table></div>)}
    </div>
  );
}
