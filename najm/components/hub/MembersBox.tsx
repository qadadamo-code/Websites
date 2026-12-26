'use client';
import { useCallback, useEffect, useState } from 'react';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import './hub.css';

type Role = 'editor' | 'orders' | 'viewer' | 'data' | 'analyst' | 'store' | 'accountant' | 'custom';
type M = { id: number; email: string; role: Role; perms: string[] | null; created_at: string; via_agency?: boolean };
const PERM_LABELS: [string, string, string][] = [['edit', 'تعديل الموقع', 'Edit the site'], ['orders', 'الطلبات والحجوزات', 'Orders and bookings'], ['data', 'جداول البيانات', 'Data tables'], ['analytics', 'التحليلات', 'Analytics'], ['store', 'المنتجات والمخزون', 'Products and stock'], ['finance', 'المبيعات والمصروفات', 'Sales and expenses']];
export const ROLES: [Role, string, string, string, string][] = [
  ['editor', 'محرّر', 'Editor', 'يعدّل الموقع في المنشئ بالمحادثة أو مباشرة، وتُخصم النجوم من رصيدك.', 'Edits the site in the builder; stars come from your balance.'],
  ['orders', 'الطلبات', 'Orders', 'يرى الطلبات والحجوزات والرسائل فقط، ويعلّمها كمكتملة. لا يعدّل الموقع.', 'Sees orders, bookings and messages only, and marks them done. Cannot edit the site.'],
  ['data', 'البيانات', 'Data', 'يدير جداول البيانات: يضيف ويعدّل ويستورد ويصدّر السجلات والحقول. لا يعدّل الموقع ولا يرى النسخ الاحتياطية.', 'Manages the data tables: adds, edits, imports and exports rows and fields. Cannot edit the site or see backups.'],
  ['analyst', 'التحليلات', 'Analytics', 'يطّلع على التحليلات ومقارنة الفترات ويصدّرها إلى Excel، دون أي تعديل.', 'Sees the analytics and period comparisons and exports them to Excel, with no changes.'],
  ['store', 'المنتجات والمخزون', 'Products and stock', 'يدير المنتجات وأسعارها وصورها، والمخزون والكوبونات. لا يرى الطلبات ولا المبالغ ولا يعدّل الموقع.', 'Manages products, prices, photos, stock and coupons. Does not see orders or money figures, and cannot edit the site.'],
  ['accountant', 'المحاسب', 'Accountant', 'يطّلع على المبيعات والأرباح ويسجّل مصروفات المتجر. لا يعدّل المنتجات ولا الموقع.', 'Sees sales and profit and records the store\'s expenses. Cannot change products or the site.'],
  ['viewer', 'مشاهد', 'Viewer', 'يطّلع على الموقع فقط دون أي تعديل.', 'Can only look at the site, no changes.'],
  ['custom', 'مخصص', 'Custom', 'تختار له بنفسك أي مزيج من الصلاحيات: تعديل الموقع، الطلبات، البيانات، التحليلات، المنتجات والمخزون، المبيعات والمصروفات. يرى الموقع دائماً.', 'You pick any mix of permissions: editing the site, orders, data, analytics, products and stock, sales and expenses. They can always view the site.'],
];

/** Tick boxes for a custom role's permissions. */
function PermPick({ value, onChange, disabled }: { value: string[]; onChange: (v: string[]) => void; disabled?: boolean }) {
  const { t } = useUI();
  return (
    <div className="mb-perms" role="group" aria-label={t('الصلاحيات', 'Permissions')}>
      {PERM_LABELS.map(([k, ar, en]) => (
        <label key={k}><input type="checkbox" disabled={disabled} checked={value.includes(k)} onChange={(e) => onChange(e.target.checked ? [...value, k] : value.filter((x) => x !== k))} /> {t(ar, en)}</label>
      ))}
    </div>
  );
}

/** Project members with a role each: chosen when inviting and changeable by the owner. */
export function MembersBox({ projectId }: { projectId: string }) {
  const { t } = useUI();
  const [list, setList] = useState<M[]>([]);
  const [inv, setInv] = useState(''); const [role, setRole] = useState<Role>('editor'); const [perms, setPerms] = useState<string[]>(['orders']);
  const [edit, setEdit] = useState<Record<number, string[]>>({});
  const [msg, setMsg] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const r0 = await sb().from('najm_members').select('id,email,role,perms,created_at,via_agency').eq('project_id', projectId).order('id');
    if (!r0.error) { setList((r0.data as unknown as M[]) || []); return; }
    const { data, error } = await sb().from('najm_members').select('id,email,role,perms,created_at').eq('project_id', projectId).order('id');
    if (error) { const { data: d2 } = await sb().from('najm_members').select('id,email,created_at').eq('project_id', projectId).order('id'); setList(((d2 || []) as M[]).map((m) => ({ ...m, role: 'editor', perms: null }))); return; }
    setList((data as M[]) || []);
  }, [projectId]);
  useEffect(() => { load(); }, [load]);

  async function invite() {
    const e = inv.trim().toLowerCase(); if (!e || busy) return;
    if (role === 'custom' && perms.length === 0) { setErr(t('اختر صلاحية واحدة على الأقل.', 'Pick at least one permission.')); return; }
    setBusy(true); setMsg(''); setErr('');
    const { data, error } = await sb().rpc('najm_invite_member', { p_project: projectId, p_email: e, p_role: role, p_perms: role === 'custom' ? perms : null });
    setBusy(false);
    if (error) { const m = error.message; setErr(m.includes('BAD_EMAIL') ? t('اكتب بريداً إلكترونياً صحيحاً.', 'Enter a valid email.') : m.includes('SELF') ? t('هذا بريدك أنت.', 'That is your own email.') : m.includes('PLAN_REQUIRED') ? t('دعوة الأعضاء متاحة في الباقات المدفوعة.', 'Inviting members needs a paid plan.') : m.includes('LIMIT') ? t('الحد الأقصى خمسة أعضاء لكل مشروع.', 'Up to five members per project.') : m.includes('NO_PERMS') ? t('اختر صلاحية واحدة على الأقل.', 'Pick at least one permission.') : t('تعذّرت الدعوة. حاول مرة أخرى.', 'Could not invite. Try again.')); return; }
    setInv(''); setMsg(data === 'notified' ? t('أُضيف العضو ووصله إشعار داخل نجم.', 'Member added and notified inside Najm.') : t('أُضيف البريد. يظهر له المشروع عند تسجيله في نجم بهذا البريد.', 'Email added. The project appears once they sign up with this email.'));
    load();
  }
  async function change(m: M, r: Role, ps?: string[]) {
    setErr(''); setMsg('');
    const list2 = r === 'custom' ? (ps ?? m.perms ?? ['orders']) : null;
    if (r === 'custom' && list2 && list2.length === 0) { setErr(t('اختر صلاحية واحدة على الأقل.', 'Pick at least one permission.')); return; }
    const { error } = await sb().rpc('najm_set_member_role', { p_member: m.id, p_role: r, p_perms: list2 });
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
        {role === 'custom' && <PermPick value={perms} onChange={setPerms} />}
        <button className="btn btn-dark" disabled={busy || !inv.trim()}>{busy ? t('جارٍ الإضافة…', 'Adding…') : t('أضف عضواً', 'Add member')}</button>
      </form>
      {msg && <div className="ok">{msg}</div>}
      {err && <div className="err">{err}</div>}
      {list.length > 0 ? (
        <ul className="dm-list">{list.map((m) => <li key={m.id}><b dir="ltr">{m.email}</b>{m.via_agency ? <span className="muted" style={{ fontSize: 12 }}> · {t('وكالتك', 'Your agency')}</span> : null}
          <select className="mb-role" value={m.role} onChange={(e) => change(m, e.target.value as Role)} aria-label={t('الدور', 'Role')}>{ROLES.map(([k, ar, en]) => <option key={k} value={k}>{t(ar, en)}</option>)}</select>
          {m.role === 'custom' && <PermPick value={edit[m.id] ?? m.perms ?? []} onChange={(v) => { setEdit((x) => ({ ...x, [m.id]: v })); change(m, 'custom', v); }} />}
          <span className="dm-st">{t('أُضيف في', 'Added')} {new Date(m.created_at).toLocaleDateString('en-GB')}</span>
          <button className="btn btn-ghost sm" onClick={() => remove(m.id)}>{t('إزالة', 'Remove')}</button></li>)}</ul>
      ) : <p className="muted">{t('لا يوجد أعضاء بعد.', 'No members yet.')}</p>}
      <small className="muted">{t('حتى خمسة أعضاء لكل مشروع. تستطيع إزالة أي عضو في أي وقت.', 'Up to five members per project. Remove any member anytime.')}</small>
    </div>
  );
}
