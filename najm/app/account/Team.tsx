'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import { ROLES } from '@/components/hub/MembersBox';

type Role = 'editor' | 'orders' | 'viewer';
type M = { email: string; role: Role; cap: number | null; joined: boolean; spent: number; created_at: string };

/** Account tab: one team for all the owner's projects. Members' work is charged to the owner's stars, with an optional monthly limit per member. */
export function Team() {
  const { t } = useUI();
  const [data, setData] = useState<{ members: M[]; owner_spent: number; projects: number } | null>(null);
  const [off, setOff] = useState(false);
  const [f, setF] = useState<{ email: string; role: Role; cap: string }>({ email: '', role: 'editor', cap: '' });
  const [edit, setEdit] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function load() {
    const { data: d, error } = await sb().rpc('najm_team_list');
    if (error) { setOff(true); return; }
    setData(d as { members: M[]; owner_spent: number; projects: number });
  }
  useEffect(() => { load(); }, []); // eslint-disable-line

  function err(m: string) {
    return m.includes('PLAN') ? t('الفريق متاح في الباقات المدفوعة.', 'Teams are available on paid plans.')
      : m.includes('LIMIT') ? t('يضم الفريق عشرة أشخاص كحد أقصى.', 'A team has at most ten people.')
      : m.includes('SELF') ? t('هذا بريدك أنت.', 'That is your own email.')
      : m.includes('EMAIL') ? t('اكتب بريداً صحيحاً.', 'Enter a valid email.')
      : m.includes('CAP') ? t('اكتب حداً شهرياً بين 0 ومليون نجمة.', 'Use a monthly limit between 0 and one million stars.')
      : t('تعذّر الحفظ الآن. حاول مرة أخرى.', 'Could not save right now. Try again.');
  }
  async function save() {
    const email = f.email.trim().toLowerCase(); if (!email || busy) return;
    const cap = f.cap.trim() === '' ? null : Math.round(Number(f.cap));
    if (cap !== null && !Number.isFinite(cap)) { setMsg({ ok: false, text: err('CAP') }); return; }
    setBusy(true); setMsg(null);
    const { data: r, error } = await sb().rpc('najm_team_save', { p_email: email, p_role: f.role, p_cap: cap });
    setBusy(false);
    if (error) { setMsg({ ok: false, text: err(error.message || '') }); return; }
    setMsg({ ok: true, text: r === 'pending' ? t('أُضيف. سيرى المشاريع حين ينشئ حساباً في نجم بهذا البريد.', 'Added. They will see the projects once they sign up to Najm with this email.') : t('أُضيف إلى الفريق ووصله إشعار.', 'Added to the team and notified.') });
    setF({ email: '', role: 'editor', cap: '' }); setEdit(null); load();
  }
  async function remove(m: M) {
    if (!window.confirm(t(`إزالة ${m.email} من الفريق؟ يفقد الوصول إلى مشاريع الفريق فوراً.`, `Remove ${m.email} from the team? They lose access to the team projects at once.`))) return;
    const { error } = await sb().rpc('najm_team_remove', { p_email: m.email });
    setMsg(error ? { ok: false, text: err(error.message || '') } : { ok: true, text: t('أُزيل من الفريق.', 'Removed from the team.') }); load();
  }
  const roleName = (r: Role) => { const x = ROLES.find((y) => y[0] === r); return x ? t(x[1], x[2]) : r; };
  const total = (data?.members || []).reduce((a, m) => a + m.spent, 0) + (data?.owner_spent || 0);

  return (
    <div className="card acc-card">
      <span className="eyebrow">{t('الفريق', 'Team')}</span>
      <h3 style={{ margin: '4px 0 6px' }}>{t('فريق واحد لكل مشاريعك', 'One team for all your projects')}</h3>
      <p className="muted">{t('أضف الشخص مرة واحدة فيحصل على الدور الذي تختاره في كل مشاريعك، ومنها المشاريع الجديدة. تُخصم نجوم عمله من رصيدك، ويمكنك أن تحدد له سقفاً شهرياً.', 'Add someone once and they get the role you choose on every project, new ones included. Their work uses your stars, and you can set a monthly limit for each person.')}</p>
      {off && <p className="muted" style={{ marginTop: 12 }}>{t('ميزة الفريق لم تُفعَّل بعد.', 'Teams are not switched on yet.')}</p>}
      {data && (<>
        <div className="tm-sum">
          <div><span className="muted">{t('استهلاك الفريق هذا الشهر', 'Team usage this month')}</span><b>{total.toLocaleString('en-US')}</b></div>
          <div><span className="muted">{t('أنت', 'You')}</span><b>{data.owner_spent.toLocaleString('en-US')}</b></div>
          <div><span className="muted">{t('المشاريع المشتركة', 'Shared projects')}</span><b>{data.projects}</b></div>
        </div>
        {data.members.length > 0 && <div className="tm-list">{data.members.map((m) => (
          <div key={m.email} className="tm-row">
            <div><b dir="ltr">{m.email}</b><small className="muted">{roleName(m.role)}{m.joined ? '' : ' · ' + t('لم ينشئ حساباً بعد', 'Not signed up yet')}</small></div>
            <div className="tm-use"><span>{m.spent.toLocaleString('en-US')}{m.cap != null ? ' / ' + m.cap.toLocaleString('en-US') : ''}</span><small className="muted">{m.cap != null ? t('نجمة من السقف الشهري', 'stars of the monthly limit') : t('نجمة هذا الشهر، بلا سقف', 'stars this month, no limit')}</small>
              {m.cap != null && m.cap > 0 && <i><em style={{ width: Math.min(100, (m.spent / m.cap) * 100) + '%' }} /></i>}</div>
            <div className="tm-act"><button type="button" className="btn btn-ghost sm" onClick={() => { setEdit(m.email); setF({ email: m.email, role: m.role, cap: m.cap == null ? '' : String(m.cap) }); }}>{t('تعديل', 'Edit')}</button><button type="button" className="btn btn-ghost sm" onClick={() => remove(m)}>{t('إزالة', 'Remove')}</button></div>
          </div>))}</div>}
        <form className="tm-form" onSubmit={(e) => { e.preventDefault(); save(); }}>
          <b>{edit ? t('تعديل العضو', 'Edit member') : t('إضافة عضو', 'Add a member')}</b>
          <input className="input" dir="ltr" type="email" placeholder="name@company.com" value={f.email} disabled={!!edit} onChange={(e) => setF({ ...f, email: e.target.value })} />
          <select className="input" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>{ROLES.map(([v, a, b]) => <option key={v} value={v}>{t(a, b)}</option>)}</select>
          <input className="input" inputMode="numeric" placeholder={t('سقف شهري بالنجوم (اختياري)', 'Monthly star limit (optional)')} value={f.cap} onChange={(e) => setF({ ...f, cap: e.target.value.replace(/[^0-9]/g, '') })} />
          <small className="muted">{ROLES.find((r) => r[0] === f.role)?.[3]}</small>
          <div style={{ display: 'flex', gap: 8 }}><button className="btn btn-mint" disabled={busy}>{busy ? <span className="spin" /> : edit ? t('حفظ', 'Save') : t('إضافة', 'Add')}</button>{edit && <button type="button" className="btn btn-ghost" onClick={() => { setEdit(null); setF({ email: '', role: 'editor', cap: '' }); }}>{t('إلغاء', 'Cancel')}</button>}</div>
        </form>
        <p className="muted" style={{ fontSize: 13 }}>{t('حين يصل العضو إلى سقفه يتوقف عن البناء والتعديل حتى بداية الشهر التالي أو حتى ترفع السقف. لدعوة شخص إلى مشروع واحد فقط استخدم «الأعضاء» داخل المشروع.', 'When a member reaches their limit, building and editing stop until next month or until you raise it. To invite someone to one project only, use Members inside that project.')} <Link href="/billing" className="ab-link">{t('الرصيد والباقة', 'Balance and plan')}</Link></p>
      </>)}
      {msg && <p className={msg.ok ? 'ab-msg' : 'err'} style={{ marginTop: 10 }}>{msg.text}</p>}
    </div>
  );
}
