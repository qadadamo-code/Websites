'use client';
import { useState } from 'react';
import { sb } from '@/lib/supabase/client';
import { useUI } from '@/components/providers';

export type AdminRole = 'owner' | 'support' | 'finance';
export const ROLE_LABEL: Record<AdminRole, [string, string]> = { owner: ['مالك', 'Owner'], support: ['دعم فني', 'Support'], finance: ['مالية', 'Finance'] };
const ROLE_NOTE: Record<AdminRole, [string, string]> = {
  owner: ['كل الأقسام وكل الإجراءات، ومنها الحذف النهائي وتعديل الأسعار وصلاحيات المسؤولين.', 'Every section and action, including permanent deletion, prices and admin roles.'],
  support: ['المشتركون والدعم والمشاريع. يستطيع إضافة حتى 5,000 نجمة في المرة، ولا يغيّر الباقات ولا الرصيد مباشرة.', 'Subscribers, support and projects. Can add up to 5,000 stars at a time; cannot change plans or set balances.'],
  finance: ['المدفوعات والإيرادات وكلفة الذكاء الاصطناعي. يراجع الدفعات ويفعّلها.', 'Payments, revenue and AI cost. Reviews and approves payments.'],
};

type A = { id: string; name: string; email: string; role: AdminRole };

/** Owner assigns roles to the other admins. The server refuses any change by a non-owner, and an owner cannot change their own role. */
export function AdminRoles({ admins, me, onChanged }: { admins: A[]; me: string | null; onChanged: (msg: string) => void }) {
  const { t } = useUI();
  const [busy, setBusy] = useState<string | null>(null);
  async function setRole(a: A, role: AdminRole) {
    if (role === a.role) return;
    setBusy(a.id);
    const { error } = await sb().rpc('najm_admin_set_role', { p_user: a.id, p_role: role });
    setBusy(null);
    onChanged(error ? (/forbidden/.test(error.message) ? t('تغيير الصلاحيات للمالك فقط.', 'Only an owner can change roles.') : /SELF/.test(error.message) ? t('لا يمكنك تغيير صلاحيتك بنفسك.', 'You cannot change your own role.') : t('تعمل هذه الميزة بعد تحديث قاعدة البيانات.', 'Needs the database update.')) : t('حُدّثت الصلاحية', 'Role updated'));
  }
  return (
    <>
      <div className="card acc-card">
        <h2>{t('صلاحيات المسؤولين', 'Admin roles')}</h2>
        <div className="acc-grid">{(Object.keys(ROLE_LABEL) as AdminRole[]).map((r) => <div key={r}><b>{t(...ROLE_LABEL[r])}</b><p className="muted" style={{ fontSize: 13, margin: '4px 0 0' }}>{t(...ROLE_NOTE[r])}</p></div>)}</div>
        <p className="muted" style={{ fontSize: 13 }}>{t('تُفرض الصلاحيات في قاعدة البيانات أيضاً، لا في الواجهة فقط. لإضافة مسؤول جديد فعّل حسابه كمسؤول من قاعدة البيانات أولاً، ثم اختر صلاحيته هنا.', 'Roles are enforced in the database too, not only in this screen. To add an admin, mark the account as admin in the database first, then pick a role here.')}</p>
      </div>
      <div className="card" style={{ overflowX: 'auto' }}>
        <table className="table">
          <thead><tr><th>{t('المسؤول', 'Admin')}</th><th>{t('الصلاحية', 'Role')}</th></tr></thead>
          <tbody>{admins.map((a) => (
            <tr key={a.id}>
              <td><b>{a.name}</b>{a.id === me && <em className="pill approved" style={{ marginInlineStart: 6 }}>{t('أنت', 'you')}</em>}<br /><span className="muted" dir="ltr">{a.email}</span></td>
              <td>{a.id === me ? <span className={'pill ' + (a.role === 'owner' ? 'approved' : 'pending')}>{t(...ROLE_LABEL[a.role])}</span> : (
                <select className="input" style={{ width: 160 }} disabled={busy === a.id} value={a.role} onChange={(e) => setRole(a, e.target.value as AdminRole)}>
                  {(Object.keys(ROLE_LABEL) as AdminRole[]).map((r) => <option key={r} value={r}>{t(...ROLE_LABEL[r])}</option>)}
                </select>)}</td>
            </tr>))}</tbody>
        </table>
      </div>
    </>
  );
}
