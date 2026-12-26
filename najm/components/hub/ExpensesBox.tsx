'use client';
import { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import { cleanExpense, EXPENSE_KINDS } from '@/lib/expenses';

// The store's running costs (schema v107): shipping bills, ads, packaging, rent... The sales report subtracts them
// from the profit on products, so the owner and the accountant see what the store really made.

type Row = { id: number; spent_on: string; category: string; amount: number; note: string | null };

export function ExpensesBox({ projectId, currency = 'EGP' }: { projectId: string; currency?: string }) {
  const { t, lang } = useUI();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [off, setOff] = useState(false);
  const [nw, setNw] = useState({ spent_on: new Date().toISOString().slice(0, 10), category: EXPENSE_KINDS[0][0], amount: '', note: '' });
  const [err, setErr] = useState(''); const [ok, setOk] = useState('');
  const [delAsk, setDelAsk] = useState<number | null>(null);
  const load = useCallback(async () => {
    const { data, error } = await sb().from('najm_store_expenses').select('id,spent_on,category,amount,note').eq('project_id', projectId).order('spent_on', { ascending: false }).order('id', { ascending: false }).limit(300);
    if (error) { setOff(true); setRows([]); return; }
    setRows((data as Row[]) || []);
  }, [projectId]);
  useEffect(() => { load(); }, [load]);
  async function add() {
    setErr(''); setOk('');
    const c = cleanExpense(nw);
    if (!c.ok) { setErr(c.error === 'AMOUNT' ? t('اكتب مبلغاً صحيحاً أكبر من صفر.', 'Enter a valid amount above zero.') : c.error === 'DATE' ? t('اختر تاريخاً صحيحاً.', 'Pick a valid date.') : t('اكتب نوع المصروف.', 'Enter the kind of expense.')); return; }
    const { error } = await sb().from('najm_store_expenses').insert({ ...c.row, project_id: projectId });
    if (error) { setErr(t('لم يُحفظ.', 'Not saved.')); return; }
    setNw({ ...nw, amount: '', note: '' }); setOk(t('سُجّل المصروف.', 'Expense recorded.')); load();
  }
  async function del(r: Row) {
    if (delAsk !== r.id) { setDelAsk(r.id); return; }
    setDelAsk(null);
    const { error } = await sb().from('najm_store_expenses').delete().eq('project_id', projectId).eq('id', r.id);
    if (error) setErr(t('لم يُحذف.', 'Not deleted.')); else load();
  }
  const fmt = (n: number) => Number(n).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-US', { maximumFractionDigits: 2 });
  const kind = (k: string) => { const hit = EXPENSE_KINDS.find((x) => x[0] === k); return hit ? t(hit[1], hit[2]) : k; };
  if (off) return <div className="db-main"><p className="muted db-empty">{t('المصروفات غير مفعّلة بعد على هذا الخادم.', 'Expenses are not switched on yet.')}</p></div>;
  const month = new Date().toISOString().slice(0, 7);
  const thisMonth = (rows || []).filter((r) => r.spent_on.startsWith(month)).reduce((a, r) => a + Number(r.amount), 0);
  return (
    <div className="db-main">
      <p className="muted sm">{t('سجّل ما يكلّفه تشغيل المتجر: فواتير الشحن والإعلانات والتغليف والإيجار والرواتب. يخصمها تقرير المبيعات من الربح ليظهر صافي ما ربحه المتجر.', 'Record what running the store costs: shipping bills, ads, packaging, rent and wages. The sales report subtracts them from profit to show what the store really made.')}</p>
      <div className="db-tools">
        <input className="input st-qty" type="date" value={nw.spent_on} onChange={(e) => setNw({ ...nw, spent_on: e.target.value })} aria-label={t('التاريخ', 'Date')} />
        <select value={nw.category} onChange={(e) => setNw({ ...nw, category: e.target.value })} aria-label={t('النوع', 'Kind')}>{EXPENSE_KINDS.map(([k, ar, en]) => <option key={k} value={k}>{t(ar, en)}</option>)}</select>
        <input className="input st-qty" type="number" min={0} step="0.01" placeholder={t('المبلغ', 'Amount')} value={nw.amount} onChange={(e) => setNw({ ...nw, amount: e.target.value })} />
        <input className="input st-in" dir="auto" placeholder={t('ملاحظة (اختياري)', 'Note (optional)')} value={nw.note} onChange={(e) => setNw({ ...nw, note: e.target.value })} />
        <button className="btn btn-ghost sm" onClick={add} aria-label={t('سجّل المصروف', 'Record the expense')} title={t('سجّل المصروف', 'Record the expense')}><Plus size={14} /></button>
      </div>
      {err && <div className="err">{err}</div>}{ok && <div className="ok">{ok}</div>}
      {rows && rows.length > 0 && <p className="sm"><b>{t('هذا الشهر:', 'This month:')}</b> <span dir="ltr">{fmt(thisMonth)} {currency}</span></p>}
      {rows === null ? null : rows.length === 0 ? <p className="muted db-empty">{t('لا مصروفات مسجّلة بعد.', 'No expenses recorded yet.')}</p> : (
        <div className="db-tb"><table><thead><tr><th>{t('التاريخ', 'Date')}</th><th>{t('النوع', 'Kind')}</th><th>{t('المبلغ', 'Amount')}</th><th>{t('ملاحظة', 'Note')}</th><th /></tr></thead><tbody>
          {rows.map((r) => (
            <tr key={r.id}><td dir="ltr">{r.spent_on}</td><td>{kind(r.category)}</td><td dir="ltr">{fmt(r.amount)}</td><td dir="auto">{r.note || ''}</td>
              <td><button className="btn btn-ghost sm db-del" onClick={() => del(r)} aria-label={t('حذف', 'Delete')}><Trash2 size={13} />{delAsk === r.id ? t('مجدداً', 'Again') : ''}</button></td></tr>
          ))}
        </tbody></table></div>
      )}
    </div>
  );
}
