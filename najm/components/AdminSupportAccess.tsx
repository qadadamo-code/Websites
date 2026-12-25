'use client';
import { useEffect, useState } from 'react';
import { sb } from '@/lib/supabase/client';
import { useUI } from './providers';

type G = { project_id: string; name: string; reason: string | null; expires_at: string; created_at: string };
type Open = { id: string; name: string; kind: string; html: string | null; prompt: string | null; reason: string | null; expires_at: string; slug: string | null; published: boolean };

/** Projects whose owners allowed support to look, for a limited time. Opening one is read-only and logged for the owner. */
export function AdminSupportAccess() {
  const { t } = useUI();
  const [list, setList] = useState<G[] | null>(null); const [off, setOff] = useState(false);
  const [open, setOpen] = useState<Open | null>(null); const [err, setErr] = useState('');
  useEffect(() => { sb().rpc('najm_support_list').then(({ data, error }) => { if (error) setOff(true); setList((data as G[]) || []); }); }, []);
  async function view(id: string) {
    setErr('');
    const { data, error } = await sb().rpc('najm_support_open', { p_project: id });
    if (error) return setErr(/NO_GRANT/.test(error.message) ? t('انتهت مدة السماح أو ألغاها صاحب المشروع.', 'The permission ended or the owner withdrew it.') : t('تعذّر الفتح.', 'Could not open it.'));
    setOpen(data as Open);
  }
  if (off) return null;
  return (
    <div className="card">
      <h3>{t('مشاريع سمح أصحابها للدعم بالاطلاع عليها', 'Projects open to support')}</h3>
      <p className="muted">{t('يفتح المشروع للقراءة فقط، ويُسجَّل كل اطلاع ويراه صاحب المشروع.', 'Read-only; every look is logged and shown to the owner.')}</p>
      {err && <div className="err">{err}</div>}
      {list === null ? <p className="muted">{t('جارٍ التحميل…', 'Loading…')}</p> : list.length === 0 ? <p className="muted">{t('لا توجد مشاريع مفتوحة للدعم الآن.', 'No projects are open to support now.')}</p> : (
        <ul className="dm-list">{list.map((g) => (
          <li key={g.project_id}><b dir="auto">{g.name}</b><span className="dm-st" dir="auto">{g.reason || '—'}</span>
            <span className="dm-st">{t('حتى', 'Until')} {new Date(g.expires_at).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })}</span>
            <button className="btn btn-ghost sm" onClick={() => view(g.project_id)}>{t('اطّلع', 'Look')}</button></li>))}</ul>)}
      {open && (
        <div style={{ marginTop: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}><b dir="auto">{open.name} · {open.kind}</b><button className="btn btn-ghost sm" onClick={() => setOpen(null)}>{t('إغلاق', 'Close')}</button></div>
          {open.prompt && <p className="muted" dir="auto" style={{ whiteSpace: 'pre-wrap' }}>{open.prompt.slice(0, 1500)}</p>}
          {open.html ? <iframe title="support preview" sandbox="" srcDoc={open.html} style={{ width: '100%', height: 520, border: '1px solid var(--line-2)', borderRadius: 12, background: '#fff' }} /> : <p className="muted">{t('لم يُبنَ المشروع بعد.', 'Not built yet.')}</p>}
        </div>)}
    </div>
  );
}
