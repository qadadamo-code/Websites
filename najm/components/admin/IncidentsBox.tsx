'use client';
import { useEffect, useState } from 'react';
import { sb } from '@/lib/supabase/client';
import { useUI } from '@/components/providers';

type Inc = { id: number; title: string; component: string | null; impact: 'minor' | 'major'; status: string; auto: boolean; started_at: string; updates: { at: string; status: string; note: string }[] };
const STATUS: [string, string, string][] = [['investigating', 'نتحقق', 'Investigating'], ['identified', 'عرفنا السبب', 'Identified'], ['monitoring', 'نراقب بعد الإصلاح', 'Monitoring'], ['resolved', 'انتهت', 'Resolved']];
const COMP: [string, string, string][] = [['', 'عام', 'General'], ['site', 'الموقع والمنشئ', 'Site and builder'], ['db', 'قاعدة البيانات', 'Database'], ['auth', 'تسجيل الدخول', 'Sign-in'], ['storage', 'الملفات والصور', 'Files and images'], ['ai', 'نماذج الذكاء الاصطناعي', 'AI models']];

/** Incidents on the public status page: open, update and close them. Every update shows on /status. */
export function IncidentsBox() {
  const { t } = useUI();
  const [open, setOpen] = useState<Inc[]>([]);
  const [f, setF] = useState({ title: '', component: '', impact: 'minor', note: '' });
  const [up, setUp] = useState<Record<number, { status: string; note: string }>>({});
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  async function load() {
    const { data } = await sb().rpc('najm_status_public');
    setOpen(((data as { open?: Inc[] } | null)?.open) || []);
  }
  useEffect(() => { load(); }, []);
  async function save(id: number | null, title: string, component: string | null, impact: string | null, status: string, note: string) {
    if (!note.trim() || (!id && !title.trim())) { setMsg(t('اكتب العنوان والتحديث', 'Write the title and the update')); return; }
    setBusy(true);
    const { error } = await sb().rpc('najm_admin_incident', { p_id: id, p_title: title, p_component: component, p_impact: impact, p_status: status, p_note: note.trim() });
    setBusy(false);
    setMsg(error ? (error.message === 'forbidden' ? t('ليست لديك صلاحية', 'You do not have access') : error.message) : t('ظهر على صفحة الحالة', 'Now shown on the status page'));
    if (!error) { setF({ title: '', component: '', impact: 'minor', note: '' }); setUp({}); load(); }
  }
  return (
    <div className="card" style={{ padding: 18, marginBottom: 16 }}>
      <h3 style={{ margin: '0 0 4px' }}>{t('حوادث صفحة الحالة', 'Status page incidents')}</h3>
      <p className="muted" style={{ margin: '0 0 12px', fontSize: 13 }}>{t('ما تكتبه هنا يظهر للجميع على صفحة الحالة. الأعطال التي يكتشفها الفحص تُفتح وتُغلق تلقائياً.', 'What you write here shows publicly on the status page. Outages the checks find open and close by themselves.')}</p>
      {open.length === 0 && <p className="muted" style={{ fontSize: 13.5 }}>{t('لا توجد حادثة مفتوحة.', 'No open incident.')}</p>}
      {open.map((i) => {
        const u = up[i.id] || { status: i.status, note: '' };
        return (
          <div key={i.id} style={{ borderTop: '1px solid var(--line)', padding: '10px 0', display: 'grid', gap: 6 }}>
            <b>{i.title}{i.auto ? ' · ' + t('تلقائية', 'automatic') : ''}</b>
            <small className="muted">{i.updates[i.updates.length - 1]?.note}</small>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <select value={u.status} onChange={(e) => setUp({ ...up, [i.id]: { ...u, status: e.target.value } })}>{STATUS.map(([v, a, b]) => <option key={v} value={v}>{t(a, b)}</option>)}</select>
              <input style={{ flex: 1, minWidth: 180 }} placeholder={t('تحديث للعملاء', 'Update for customers')} value={u.note} onChange={(e) => setUp({ ...up, [i.id]: { ...u, note: e.target.value } })} />
              <button className="btn sm" disabled={busy} onClick={() => save(i.id, '', null, null, u.status, u.note)}>{t('نشر التحديث', 'Post update')}</button>
            </div>
          </div>
        );
      })}
      <div style={{ borderTop: '1px solid var(--line)', paddingTop: 12, marginTop: 6, display: 'grid', gap: 8 }}>
        <b style={{ fontSize: 14 }}>{t('فتح حادثة جديدة', 'Open a new incident')}</b>
        <input placeholder={t('العنوان، مثل: بطء في البناء', 'Title, e.g. Slow builds')} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <select value={f.component} onChange={(e) => setF({ ...f, component: e.target.value })}>{COMP.map(([v, a, b]) => <option key={v} value={v}>{t(a, b)}</option>)}</select>
          <select value={f.impact} onChange={(e) => setF({ ...f, impact: e.target.value })}><option value="minor">{t('تأثير محدود', 'Minor')}</option><option value="major">{t('تأثير كبير', 'Major')}</option></select>
        </div>
        <input placeholder={t('أول تحديث للعملاء', 'First update for customers')} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
        <div><button className="btn sm" disabled={busy} onClick={() => save(null, f.title, f.component || null, f.impact, 'investigating', f.note)}>{t('فتح الحادثة', 'Open incident')}</button> {msg && <span className="muted" style={{ fontSize: 13 }}>{msg}</span>}</div>
      </div>
    </div>
  );
}
