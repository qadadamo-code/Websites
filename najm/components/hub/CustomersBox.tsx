'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { UserPlus, Ban, RotateCcw, Search, History, LogOut } from 'lucide-react';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import { normPhone } from '@/lib/phone';
import './hub.css';

type Cu = { id: number; name: string | null; phone: string | null; email: string | null; created_at: string; last_seen_at: string | null; suspended: boolean; invited: boolean };
type Admin = { enabled: boolean; invite_only: boolean; customers: Cu[] };

/** The site's customer accounts for the owner: who signed up, invite people ahead, switch to invite-only, suspend. */
export function CustomersBox({ projectId }: { projectId: string }) {
  const { t, day } = useUI();
  const [a, setA] = useState<Admin | null>(null);
  const [off, setOff] = useState(false);
  const [q, setQ] = useState('');
  const [inv, setInv] = useState({ name: '', contact: '' });
  const [msg, setMsg] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<number | null>(null);
  const [act, setAct] = useState<{ id: number; list: { kind: string; device: string; at: string }[] | null } | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await sb().rpc('najm_site_customers_admin', { p_project: projectId });
    if (error) { setOff(true); return; } // before schema v53, or not the owner
    setA(data as Admin);
  }, [projectId]);
  useEffect(() => { load(); }, [load]);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    const l = a?.customers || [];
    return s ? l.filter((c) => [c.name, c.phone, c.email].some((v) => (v || '').toLowerCase().includes(s))) : l;
  }, [a, q]);

  async function invite() {
    const v = inv.contact.trim(); if (!v || busy) return;
    const isMail = v.includes('@');
    const phone = isMail ? null : normPhone(v);
    if (!isMail && !phone) { setErr(t('اكتب رقم هاتف صحيحاً، مثل 01012345678، أو بريداً إلكترونياً.', 'Enter a valid phone number, like 01012345678, or an email.')); return; }
    setBusy(true); setErr(''); setMsg('');
    const { data, error } = await sb().rpc('najm_site_customer_invite', { p_project: projectId, p_name: inv.name, p_phone: phone, p_email: isMail ? v.toLowerCase() : null });
    setBusy(false);
    const r = data as { ok?: boolean; error?: string; existing?: boolean } | null;
    if (error || !r?.ok) { setErr(r?.error === 'email' ? t('اكتب بريداً إلكترونياً صحيحاً.', 'Enter a valid email.') : r?.error === 'limit' ? t('وصلت إلى الحد الأقصى للعملاء.', 'You reached the customer limit.') : t('تعذّرت الإضافة.', 'Could not add.')); return; }
    setInv({ name: '', contact: '' });
    setMsg(r.existing ? t('هذا العميل مسجّل من قبل، وأصبح مدعواً.', 'This customer already had an account and is now invited.') : t('أُضيف العميل. يدخل بهذا الرقم أو البريد برمز يصله عند تسجيل الدخول.', 'Added. They sign in with this number or email using a code sent at sign-in.'));
    load();
  }
  async function suspend(c: Cu) {
    if (!c.suspended && ask !== c.id) { setAsk(c.id); return; }
    setAsk(null); setErr(''); setMsg('');
    const { error } = await sb().rpc('najm_site_customer_suspend', { p_project: projectId, p_id: c.id, p_on: !c.suspended });
    if (error) { setErr(t('تعذّر التغيير.', 'Could not change it.')); return; }
    setMsg(c.suspended ? t('أُعيد تفعيل الحساب.', 'The account is active again.') : t('أُوقف الحساب، ولا يستطيع صاحبه الدخول حتى تعيد تفعيله.', 'The account is suspended; its owner cannot sign in until you reactivate it.'));
    load();
  }
  async function activity(c: Cu) {
    if (act?.id === c.id) { setAct(null); return; }
    setAct({ id: c.id, list: null });
    const { data, error } = await sb().rpc('najm_site_customer_events', { p_project: projectId, p_id: c.id });
    setAct({ id: c.id, list: error ? [] : ((data || []) as { kind: string; device: string; at: string }[]) });
  }
  async function signOutAll(c: Cu) {
    if (!window.confirm(t('سيُسجَّل خروج هذا العميل من كل أجهزته، ويحتاج إلى الدخول من جديد. هل تتابع؟', 'This customer will be signed out on every device and will need to sign in again. Continue?'))) return;
    setErr(''); setMsg('');
    const { error } = await sb().rpc('najm_site_customer_signout_all', { p_project: projectId, p_id: c.id });
    if (error) { setErr(t('تعذّر التنفيذ.', 'Could not do it.')); return; }
    setMsg(t('سُجّل خروج العميل من كل أجهزته.', 'The customer is signed out on every device.'));
    if (act?.id === c.id) { setAct(null); activity(c); }
  }
  const EV: Record<string, [string, string]> = { signin_code: ['دخول برمز', 'Signed in with a code'], signin_password: ['دخول بكلمة المرور', 'Signed in with password'], signin_google: ['دخول بحساب Google', 'Signed in with Google'], signout: ['تسجيل خروج', 'Signed out'], signout_all: ['خروج من كل الأجهزة', 'Signed out everywhere'], password_set: ['تغيير كلمة المرور', 'Password changed'], two_step_on: ['تفعيل التحقق بخطوتين', 'Two-step on'], two_step_off: ['إيقاف التحقق بخطوتين', 'Two-step off'], owner_signout_all: ['خروج من كل الأجهزة بطلبك', 'Signed out everywhere by you'], suspended: ['إيقاف الحساب', 'Suspended'], unsuspended: ['إعادة التفعيل', 'Reactivated'] };
  async function inviteOnly(on: boolean) {
    setErr(''); setMsg('');
    const { error } = await sb().rpc('najm_site_set_invite_only', { p_project: projectId, p_on: on });
    if (error) { setErr(t('تعذّر الحفظ.', 'Could not save.')); return; }
    load();
  }

  if (off) return null;
  if (!a) return <div className="card"><p className="muted">…</p></div>;
  return (
    <div className="card dm">
      <h3 style={{ margin: 0 }}>{t('عملاء موقعك', 'Your site\'s customers')}</h3>
      <p className="muted">{t('من سجّل الدخول في موقعك المنشور لمتابعة طلباته وحجوزاته. تستطيع دعوة عملاء مسبقاً، أو قصر الدخول على من تدعوه، أو إيقاف أي حساب.', 'People who signed in on your published site to follow their orders and bookings. Invite customers ahead, limit sign-in to invited people, or suspend any account.')}</p>
      {!a.enabled && <div className="cu-note">{t('حسابات العملاء متوقفة في موقعك الآن. فعّلها من شاشة البناء ليظهر زر «حسابي».', 'Customer accounts are off on your site. Turn them on from the build screen to show the My account button.')}</div>}
      <label style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
        <input type="checkbox" checked={a.invite_only} onChange={(e) => inviteOnly(e.target.checked)} />
        <span><b>{t('الدخول بدعوة فقط', 'Invitation only')}</b> <small className="muted">{t('لا يستطيع أحد إنشاء حساب جديد إلا من أضفته هنا.', 'Nobody can create a new account except the people you add here.')}</small></span>
      </label>
      <form className="dm-find" onSubmit={(e) => { e.preventDefault(); invite(); }}>
        <input className="input" dir="auto" value={inv.name} onChange={(e) => setInv({ ...inv, name: e.target.value })} placeholder={t('الاسم (اختياري)', 'Name (optional)')} maxLength={80} />
        <input className="input" dir="ltr" value={inv.contact} onChange={(e) => setInv({ ...inv, contact: e.target.value })} placeholder={t('رقم الهاتف أو البريد', 'Phone or email')} />
        <button className="btn btn-dark" disabled={busy || !inv.contact.trim()}><UserPlus size={15} />{busy ? t('جارٍ الإضافة…', 'Adding…') : t('ادعُ عميلاً', 'Invite')}</button>
      </form>
      {msg && <div className="ok">{msg}</div>}
      {err && <div className="err">{err}</div>}
      {a.customers.length > 8 && <label className="cu-search"><Search size={14} /><input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('ابحث بالاسم أو الرقم أو البريد', 'Search by name, phone or email')} /></label>}
      {shown.length > 0 ? (
        <ul className="dm-list">{shown.slice(0, 200).map((c) => (
          <li key={c.id}>
            <b dir="auto">{c.name || c.email || c.phone}</b>
            <span className="dm-st" dir="ltr">{[c.phone ? '+' + c.phone : '', c.email || ''].filter(Boolean).join(' · ')}</span>
            <span className="dm-st">{c.suspended ? t('موقوف', 'Suspended') : c.last_seen_at ? t('آخر دخول ', 'Last seen ') + day(c.last_seen_at) : c.invited ? t('مدعو، لم يدخل بعد', 'Invited, not signed in yet') : t('انضم ', 'Joined ') + day(c.created_at)}</span>
            <button className={'btn btn-ghost sm' + (!c.suspended && ask === c.id ? ' db-del' : '')} onClick={() => suspend(c)}>
              {c.suspended ? <><RotateCcw size={13} />{t('أعد التفعيل', 'Reactivate')}</> : ask === c.id ? <><Ban size={13} />{t('تأكيد الإيقاف', 'Confirm suspend')}</> : <><Ban size={13} />{t('إيقاف', 'Suspend')}</>}
            </button>
            <button className="btn btn-ghost sm" onClick={() => activity(c)}><History size={13} />{t('النشاط', 'Activity')}</button>
            {!c.suspended && <button className="btn btn-ghost sm" onClick={() => signOutAll(c)}><LogOut size={13} />{t('أخرجه من كل الأجهزة', 'Sign out everywhere')}</button>}
            {act?.id === c.id && (
              <div className="cu-act" style={{ flexBasis: '100%' }}>{act.list === null ? <small className="muted">…</small> : act.list.length === 0 ? <small className="muted">{t('لا يوجد نشاط مسجّل بعد.', 'No activity recorded yet.')}</small>
                : act.list.slice(0, 20).map((e, k) => <div key={k} className="cu-ev"><span>{EV[e.kind] ? t(EV[e.kind][0], EV[e.kind][1]) : e.kind}</span><small className="muted" dir="auto">{e.device}</small><small className="muted">{day(e.at, true)}</small></div>)}</div>)}
          </li>))}</ul>
      ) : <p className="muted">{q ? t('لا نتائج.', 'No results.') : t('لا يوجد عملاء بعد.', 'No customers yet.')}</p>}
      <small className="muted">{t(`${a.customers.length} حساباً. الإيقاف يُخرج العميل فوراً ولا يحذف طلباته.`, `${a.customers.length} accounts. Suspending signs the customer out at once and keeps their orders.`)}</small>
    </div>
  );
}
