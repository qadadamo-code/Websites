'use client';
import { useCallback, useEffect, useState } from 'react';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import './hub.css';

type Role = 'editor' | 'orders' | 'viewer' | 'data' | 'analyst';
type M = { id: number; email: string; role: Role; created_at: string };
export const ROLES: [Role, string, string, string, string][] = [
  ['editor', 'محرّر', 'Editor', 'يعدّل الموقع في المنشئ بالمحادثة أو مباشرة، وتُخصم النجوم من رصيدك.', 'Edits the site in the builder; stars come from your balance.'],
  ['orders', 'الطلبات', 'Orders', 'يرى الطلبات والحجوزات والرسائل فقط، ويعلّمها كمكتملة. لا يعدّل الموقع.', 'Sees orders, bookings and messages only, and marks them done. Cannot edit the site.'],
  ['data', 'البيانات', 'Data', 'يدير جداول البيانات: يضيف ويعدّل ويستورد ويصدّر السجلات والحقول. لا يعدّل الموقع ولا يرى النسخ الاحتياطية.', 'Manages the data tables: adds, edits, imports and exports rows and fields. Cannot edit the site or see backups.'],
  ['analyst', 'التحليلات', 'Analytics', 'يطّلع على التحليلات ومقارنة الفترات ويصدّرها إلى Excel، دون أي تعديل.', 'Sees the analytics and period comparisons and exports them to Excel, with no changes.'],
  ['viewer', 'مشاهد', 'Viewer', 'يطّلع على الموقع فقط دون أي تعديل.', 'Can only look at the site, no changes.'],
];

/** Project members with a role each: chosen when inviting and changeable by the owner. */
export function MembersBox({ projectId }: { projectId: string }) {
  const { t } = useUI();
  const [list, setList] = useState<M[]>([]);
  const [inv, setInv] = useState(''); const [role, setRole] = useState<Role>('editor');
  const [msg, setMsg] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const { data, error } = await sb().from('najm_members').select('id,email,role,created_at').eq('project_id', projectId).order('id');
    if (error) { const { data: d2 } = await sb().from('najm_members').select('id,email,created_at').eq('project_id', projectId).order('id'); setList(((d2 || []) as M[]).map((m) => ({ ...m, role: 'editor' }))); return; }
    setList((data as M[]) || []);
  }, [projectId]);
  useEffect(() => { load(); }, [load]);

  async function invite() {
    const e = inv.trim().toLowerCase(); if (!e || busy) return;
    setBusy(true); setMsg(''); setErr('');
    const { data, error } = await sb().rpc('najm_invite_member', { p_project: projectId, p_email: e, p_role: role });
    setBusy(false);
    if (error) { const m = error.message; setErr(m.includes('BAD_EMAIL') ? t('اكتب بريداً إلكترونياً صحيحاً.', 'Enter a valid email.') : m.includes('SELF') ? t('هذا بريدك أنت.', 'That is your own email.') : m.includes('PLAN_REQUIRED') ? t('دعوة الأعضاء متاحة في الباقات المدفوعة.', 'Inviting members needs a paid plan.') : m.includes('LIMIT') ? t('الحد الأقصى خمسة أعضاء لكل مشروع.', 'Up to five members per project.') : t('تعذّرت الدعوة. حاول مرة أخرى.', 'Could not invite. Try again.')); return; }
    setInv(''); setMsg(data === 'notified' ? t('أُضيف العضو ووصله إشعار داخل نجم.', 'Member added and notified inside Najm.') : t('أُضيف البريد. يظهر له المشروع عند تسجيله في نجم بهذا البريد.', 'Email added. The project appears once they sign up with this email.'));
    load();
  }
  async function change(m: M, r: Role) {
    setErr(''); setMsg('');
    const { error } = await sb().rpc('najm_set_member_role', { p_member: m.id, p_role: r });
    if (error) { setErr(t('تعذّر تغيير الدور.', 'Could not change the role.')); return; }
    setMsg(t('تغيّر الدور، ويُطبَّق فوراً.', 'Role changed. It applies right away.')); load();
  }
  async function remove(id: number) { await sb().from('najm_members').delete().eq('id', id); load(); }

  return (
    <div className="card dm">
      <h3 style={{ margin: 0 }}>{t('أعضاء المشروع', 'Project members')}</h3>
      <p className="muted">{t('أضف بريد من تريد أن يعمل معك في هذا المشروع، واختر دوره. النشر والنطاق والإعدادات تبقى لك وحدك.', 'Add the email of anyone who should work on this project with you, and pick their role. Publishing, domain and settings stay yours.')}</p>
      <div className="mb-roles">{ROLES.map(([k, ar, en, dAr, dEn]) => <div key={k}><b>{t(ar, en)}</b><span className="muted">{t(dAr, dEn)}</span></div>)}</div>
      <form className="dm-find" onSubmit={(e) => { e.preventDefault(); invite(); }}>
        <input className="input" dir="ltr" type="email" value={inv} onChange={(e) => setInv(e.target.value)} placeholder="name@example.com" />
        <select className="mb-role" value={role} onChange={(e) => setRole(e.target.value as Role)} aria-label={t('الدور', 'Role')}>{ROLES.map(([k, ar, en]) => <option key={k} value={k}>{t(ar, en)}</option>)}</select>
        <button className="btn btn-dark" disabled={busy || !inv.trim()}>{busy ? t('جارٍ الإضافة…', 'Adding…') : t('أضف عضواً', 'Add member')}</button>
      </form>
      {msg && <div className="ok">{msg}</div>}
      {err && <div className="err">{err}</div>}
      {list.length > 0 ? (
        <ul className="dm-list">{list.map((m) => <li key={m.id}><b dir="ltr">{m.email}</b>
          <select className="mb-role" value={m.role} onChange={(e) => change(m, e.target.value as Role)} aria-label={t('الدور', 'Role')}>{ROLES.map(([k, ar, en]) => <option key={k} value={k}>{t(ar, en)}</option>)}</select>
          <span className="dm-st">{t('أُضيف في', 'Added')} {new Date(m.created_at).toLocaleDateString('en-GB')}</span>
          <button className="btn btn-ghost sm" onClick={() => remove(m.id)}>{t('إزالة', 'Remove')}</button></li>)}</ul>
      ) : <p className="muted">{t('لا يوجد أعضاء بعد.', 'No members yet.')}</p>}
      <small className="muted">{t('حتى خمسة أعضاء لكل مشروع. تستطيع إزالة أي عضو في أي وقت.', 'Up to five members per project. Remove any member anytime.')}</small>
    </div>
  );
}
