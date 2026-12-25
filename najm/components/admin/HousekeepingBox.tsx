'use client';
import { useCallback, useEffect, useState } from 'react';
import { sb } from '@/lib/supabase/client';
import { useUI } from '@/components/providers';

type Rule = { key: string; label: string; days: number; min_days: number; enabled: boolean; last_deleted: number; last_run: string | null };

/** Housekeeping rules: which short-lived records are deleted each night and after how many days. The owner edits them. */
export function HousekeepingBox({ owner }: { owner: boolean }) {
  const { t, day } = useUI();
  const [rules, setRules] = useState<Rule[] | null>(null);
  const [edit, setEdit] = useState<Record<string, number>>({});
  const [err, setErr] = useState(''); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState('');
  const load = useCallback(async () => {
    const { data, error } = await sb().rpc('najm_admin_housekeeping');
    if (error) { setErr(t('يعمل هذا القسم بعد تحديث قاعدة البيانات.', 'Needs the database update.')); setRules([]); return; }
    setRules((data as Rule[]) || []);
  }, [t]);
  useEffect(() => { load(); }, [load]);
  async function save(r: Rule, enabled = r.enabled) {
    const days = edit[r.key] ?? r.days;
    if (days < r.min_days) { setErr(t(`أقل مدة لهذا البند ${r.min_days} يوماً.`, `The shortest period for this rule is ${r.min_days} days.`)); return; }
    setBusy(r.key); setErr(''); setMsg('');
    const { error } = await sb().rpc('najm_admin_set_housekeeping', { p_key: r.key, p_days: days, p_enabled: enabled });
    setBusy('');
    if (error) { setErr(t('تعذّر الحفظ.', 'Could not save.')); return; }
    setMsg(t('حُفظ، ويُطبَّق في التنظيف القادم.', 'Saved; it applies at the next clean-up.')); load();
  }
  async function runNow() {
    if (!confirm(t('سيُحذف الآن كل ما تجاوز مدته في البنود المفعّلة. لا يمكن التراجع عن الحذف. متابعة؟', 'Everything past its period in the enabled rules is deleted now. Deleting cannot be undone. Continue?'))) return;
    setBusy('run'); setErr(''); setMsg('');
    const { data, error } = await sb().rpc('najm_admin_housekeeping_now');
    setBusy('');
    if (error) { setErr(t('تعذّر التشغيل.', 'Could not run it.')); return; }
    const total = Object.values((data || {}) as Record<string, number>).reduce((a, n) => a + Math.max(n, 0), 0);
    setMsg(t(`انتهى التنظيف: حُذف ${total} سجلاً.`, `Clean-up done: ${total} records deleted.`)); load();
  }
  if (rules === null) return null;
  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div><h3 style={{ margin: 0 }}>{t('التنظيف وسياسة الاحتفاظ', 'Clean-up and retention')}</h3>
        <p className="muted" style={{ margin: '4px 0 0' }}>{t('كل ليلة تُحذف السجلات المؤقتة التي تجاوزت مدتها، على دفعات صغيرة. الطلبات والمدفوعات وسجل النجوم وسجل الإدارة لا تُحذف أبداً، وبيانات المواقع تتبع مدة الاحتفاظ التي يختارها أصحابها.', 'Each night, temporary records past their period are deleted in small batches. Orders, payments, star history and the admin log are never deleted, and site data follows the retention each owner chose.')}</p></div>
      {err && <div className="err">{err}</div>}{msg && <div className="ok">{msg}</div>}
      {rules.map((r) => (
        <div key={r.key} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', borderBottom: '1px solid var(--line)', paddingBottom: 8 }}>
          <b style={{ flex: '1 1 200px' }}>{r.label}</b>
          <label className="muted sm" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>{t('بعد', 'After')}
            <input className="input" type="number" min={r.min_days} max={3650} style={{ width: 80 }} disabled={!owner} value={edit[r.key] ?? r.days} onChange={(e) => setEdit({ ...edit, [r.key]: Math.round(Number(e.target.value) || 0) })} />{t('يوماً', 'days')}</label>
          <small className="muted">{r.last_run ? t(`آخر تشغيل ${day(r.last_run, true)}: ${r.last_deleted} سجلاً`, `Last run ${day(r.last_run, true)}: ${r.last_deleted} records`) : t('لم يعمل بعد', 'Not run yet')}</small>
          {owner && <>
            {(edit[r.key] ?? r.days) !== r.days && <button className="btn btn-dark sm" disabled={!!busy} onClick={() => save(r)}>{t('احفظ', 'Save')}</button>}
            <button className="btn btn-ghost sm" disabled={!!busy} onClick={() => save(r, !r.enabled)}>{r.enabled ? t('أوقف هذا البند', 'Turn off') : t('شغّل هذا البند', 'Turn on')}</button>
          </>}
          {!r.enabled && <span className="err" style={{ padding: '2px 8px' }}>{t('متوقف', 'Off')}</span>}
        </div>))}
      {owner && <div><button className="btn btn-ghost sm" disabled={!!busy} onClick={runNow}>{busy === 'run' ? t('جارٍ التنظيف…', 'Cleaning…') : t('نظّف الآن', 'Clean up now')}</button></div>}
    </div>
  );
}
