'use client';
import { useEffect, useMemo, useState } from 'react';
import { sb } from '@/lib/supabase/client';
import { useUI } from '@/components/providers';
import { STARS_PER_USD, EGP_PER_USD } from '@/lib/aiCost';

type Row = { user_id: string; email: string | null; full_name: string | null; plan: string | null; stars_spent: number; cost_usd: number; cost_egp: number; revenue_egp: number; revenue_usd: number; revenue_total_egp: number; margin_pct: number | null };
type Key = 'name' | 'stars_spent' | 'cost_egp' | 'revenue_total_egp' | 'margin_pct';
const n0 = (v: number) => Math.round(Number(v) || 0).toLocaleString('en-US');
const n2 = (v: number) => (Number(v) || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });

/** Estimated AI cost against revenue, per subscriber, for a recent window. One admin RPC does the sums. */
export function AiCosts({ onPick }: { onPick?: (id: string) => void }) {
  const { t } = useUI();
  const [days, setDays] = useState(30);
  const [spu, setSpu] = useState(String(STARS_PER_USD));
  const [rate, setRate] = useState(String(EGP_PER_USD));
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState('');
  const [sort, setSort] = useState<{ k: Key; dir: 1 | -1 }>({ k: 'cost_egp', dir: -1 });

  async function load() {
    setErr('');
    const { data, error } = await sb().rpc('najm_admin_ai_costs', { p_days: days, p_stars_per_usd: Number(spu) || STARS_PER_USD, p_egp_per_usd: Number(rate) || EGP_PER_USD });
    if (error) { setErr(/forbidden/.test(error.message) ? t('صلاحيتك لا تسمح بعرض هذه البيانات.', 'Your role cannot see this data.') : t('تعمل هذه الميزة بعد تحديث قاعدة البيانات.', 'Needs the database update.')); setRows([]); return; }
    setRows((data as Row[]) || []);
  }
  useEffect(() => { load(); }, [days]); // eslint-disable-line

  const tot = useMemo(() => {
    const r = rows || [];
    const stars = r.reduce((a, x) => a + Number(x.stars_spent), 0);
    const costUsd = r.reduce((a, x) => a + Number(x.cost_usd), 0);
    const costEgp = r.reduce((a, x) => a + Number(x.cost_egp), 0);
    const rev = r.reduce((a, x) => a + Number(x.revenue_total_egp), 0);
    return { stars, costUsd, costEgp, rev, margin: rev > 0 ? Math.round(((rev - costEgp) / rev) * 1000) / 10 : null, users: r.length };
  }, [rows]);

  const sorted = useMemo(() => {
    const val = (x: Row) => (sort.k === 'name' ? (x.full_name || x.email || '').toLowerCase() : sort.k === 'margin_pct' ? (x.margin_pct ?? -Infinity) : Number(x[sort.k]));
    return [...(rows || [])].sort((a, b) => { const A = val(a), B = val(b); return (A < B ? -1 : A > B ? 1 : 0) * sort.dir; });
  }, [rows, sort]);
  const th = (k: Key, label: string) => (
    <th><button type="button" className="ab-link" onClick={() => setSort((s) => ({ k, dir: s.k === k ? (s.dir === 1 ? -1 : 1) : -1 }))}>{label}{sort.k === k ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}</button></th>
  );

  return (
    <>
      <div className="card">
        <div className="ad-tools" style={{ flexWrap: 'wrap', gap: 10 }}>
          <b>{t('كلفة الذكاء الاصطناعي والهامش لكل مشترك', 'AI cost and margin per subscriber')}</b>
          <div className="ad-filt">{[7, 30, 90].map((d) => <button key={d} className={days === d ? 'on' : ''} onClick={() => setDays(d)}>{t(`${d} يوماً`, `${d} days`)}</button>)}</div>
          <label className="muted" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>{t('نجمة لكل دولار كلفة', 'Stars per USD of cost')}<input className="input" dir="ltr" inputMode="numeric" style={{ width: 90 }} value={spu} onChange={(e) => setSpu(e.target.value)} /></label>
          <label className="muted" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>{t('سعر الدولار بالجنيه', 'EGP per USD')}<input className="input" dir="ltr" inputMode="decimal" style={{ width: 80 }} value={rate} onChange={(e) => setRate(e.target.value)} /></label>
          <button className="btn btn-ghost sm" onClick={load}>{t('إعادة الحساب', 'Recalculate')}</button>
        </div>
        <p className="muted" style={{ fontSize: 13, margin: '4px 0 0' }}>{t('أرقام تقديرية: الكلفة محسوبة من النجوم المستهلكة على أساس أن كل 4,250 نجمة تقابل دولاراً واحداً من كلفة البوابة تقريباً، وفق طريقة تسعير الموديلات. الإيراد من الدفعات المعتمدة خلال المدة نفسها، دون النطاقات، ودفعات البطاقة بالدولار محوّلة بالسعر أعلاه. النجوم المستردّة محسوبة ضمن الكلفة لأن طلبها نُفّذ.', 'Estimates: cost is derived from stars spent, at about 4,250 stars per USD of gateway cost, as models are priced. Revenue is approved payments in the same window, domains excluded; card payments in USD are converted at the rate above. Refunded stars still count as cost because the run happened.')}</p>
      </div>
      {err && <div className="card"><p className="muted">{err}</p></div>}
      <div className="ad-kpis">
        <div className="card ad-kpi"><span className="muted">{t('النجوم المستهلكة', 'Stars spent')}</span><b>{n0(tot.stars)}</b><small>{t(`${tot.users} مشتركاً`, `${tot.users} subscribers`)}</small></div>
        <div className="card ad-kpi"><span className="muted">{t('الكلفة التقديرية', 'Estimated cost')}</span><b>${n2(tot.costUsd)}</b><small>{n0(tot.costEgp)} EGP</small></div>
        <div className="card ad-kpi"><span className="muted">{t('الإيراد', 'Revenue')}</span><b>{n0(tot.rev)} EGP</b><small>{t('بعد تحويل دفعات البطاقة', 'card payments converted')}</small></div>
        <div className="card ad-kpi"><span className="muted">{t('الهامش التقديري', 'Estimated margin')}</span><b>{tot.margin === null ? '—' : tot.margin + '%'}</b><small>{t('الإيراد ناقص كلفة الذكاء الاصطناعي فقط', 'revenue minus AI cost only')}</small></div>
      </div>
      <div className="card" style={{ overflowX: 'auto' }}>
        {rows === null ? <p className="muted">{t('جارٍ التحميل…', 'Loading…')}</p> : !rows.length ? <p className="muted">{t('لا توجد بيانات في هذه المدة.', 'No data in this window.')}</p> : (
          <table className="table">
            <thead><tr>{th('name', t('المشترك', 'Subscriber'))}<th>{t('الباقة', 'Plan')}</th>{th('stars_spent', t('النجوم', 'Stars'))}{th('cost_egp', t('الكلفة التقديرية', 'Est. cost'))}{th('revenue_total_egp', t('الإيراد', 'Revenue'))}{th('margin_pct', t('الهامش', 'Margin'))}</tr></thead>
            <tbody>{sorted.map((r) => (
              <tr key={r.user_id}>
                <td>{onPick ? <button type="button" className="ab-link" onClick={() => onPick(r.user_id)}>{r.full_name || r.email || r.user_id.slice(0, 8)}</button> : <b>{r.full_name || r.email || r.user_id.slice(0, 8)}</b>}<br /><span className="muted" dir="ltr">{r.email}</span></td>
                <td><span className={'pill ' + (r.plan || 'free')}>{r.plan || 'free'}</span></td>
                <td>{n0(r.stars_spent)}</td>
                <td dir="ltr">${n2(r.cost_usd)}<br /><span className="muted">{n0(r.cost_egp)} EGP</span></td>
                <td dir="ltr">{n0(r.revenue_total_egp)} EGP{Number(r.revenue_usd) > 0 && <><br /><span className="muted">{t('منها بطاقة', 'card')} ${n2(r.revenue_usd)}</span></>}</td>
                <td><span className={'pill ' + (r.margin_pct === null ? 'pending' : r.margin_pct < 0 ? 'rejected' : 'approved')}>{r.margin_pct === null ? t('بلا إيراد', 'No revenue') : r.margin_pct + '%'}</span></td>
              </tr>))}</tbody>
          </table>)}
      </div>
    </>
  );
}
