'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Header } from '@/components/Header';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';

type Req = { id: number; user_id: string; name: string | null; email: string | null; phone: string | null; amount: number; details: string; status: string; reference: string | null; note: string | null; created_at: string; decided_at: string | null; earned: number; referred: number };
type Com = { id: number; referrer_email: string | null; referred_email: string | null; plan: string | null; method: string | null; base: number; rate: number; amount: number; status: string; note: string | null; created_at: string };

const egp = (n: number) => Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });

/** Admin only: partner payout requests. Najm never pays by itself; the admin transfers by hand and records the reference here. */
export default function AdminPayouts() {
  const { t } = useUI(); const router = useRouter();
  const [ok, setOk] = useState<boolean | null>(null);
  const [reqs, setReqs] = useState<Req[]>([]); const [coms, setComs] = useState<Com[]>([]);
  const [view, setView] = useState<'requests' | 'commissions'>('requests');
  const [form, setForm] = useState<Record<number, { ref: string; note: string }>>({});
  const [busy, setBusy] = useState<number | null>(null); const [toast, setToast] = useState('');

  async function load() {
    const s = sb();
    const { data: u } = await s.auth.getUser();
    if (!u.user) { router.replace('/login?next=/admin/payouts'); return; }
    const { data: prof } = await s.from('najm_profiles').select('is_admin').eq('id', u.user.id).single();
    if (!prof?.is_admin) { setOk(false); return; }
    setOk(true);
    const [a, b] = await Promise.all([s.rpc('najm_admin_payouts'), s.rpc('najm_admin_commissions')]);
    if (a.error) setToast(t('تعذّر تحميل الطلبات. هل طُبّق ملف قاعدة البيانات v27؟', 'Could not load requests. Was the v27 SQL applied?'));
    setReqs((a.data as Req[]) || []); setComs((b.data as Com[]) || []);
  }
  useEffect(() => { load(); }, []); // eslint-disable-line

  const f = (id: number) => form[id] || { ref: '', note: '' };
  async function decide(r: Req, status: 'paid' | 'rejected') {
    const v = f(r.id);
    if (status === 'paid' && v.ref.trim().length < 3) { setToast(t('اكتب رقم مرجع التحويل أولاً.', 'Enter the transfer reference first.')); return; }
    if (status === 'paid' && !window.confirm(t(`تأكيد أنك حوّلت ${egp(r.amount)} جنيه يدوياً إلى ${r.name || r.email}؟`, `Confirm you transferred ${egp(r.amount)} EGP by hand to ${r.name || r.email}?`))) return;
    if (status === 'rejected' && !window.confirm(t('رفض الطلب وإعادة المبلغ إلى رصيد الشريك؟', 'Reject the request and return the amount to the partner balance?'))) return;
    setBusy(r.id); setToast('');
    const { error } = await sb().rpc('najm_admin_payout_set', { p_id: r.id, p_status: status, p_reference: v.ref.trim() || null, p_note: v.note.trim() || null });
    setBusy(null);
    if (error) { setToast(error.message.includes('ALREADY') ? t('عولج هذا الطلب من قبل.', 'This request was already handled.') : t('تعذّر الحفظ.', 'Could not save.')); }
    else setToast(status === 'paid' ? t('سُجّل الصرف وأُبلغ الشريك.', 'Marked paid and the partner was notified.') : t('رُفض الطلب.', 'Request rejected.'));
    load();
  }
  async function voidCom(c: Com) {
    const note = window.prompt(t('سبب إلغاء العمولة، مثل استرداد الدفعة:', 'Reason for voiding, e.g. the payment was refunded:'));
    if (note === null) return;
    const { error } = await sb().rpc('najm_admin_commission_void', { p_id: c.id, p_note: note });
    setToast(error ? t('تعذّر الإلغاء.', 'Could not void.') : t('أُلغيت العمولة.', 'Commission voided.'));
    load();
  }

  if (ok === null) return <><Header minimal /><main className="wrap"><div className="acc-skel" /></main></>;
  if (!ok) return <><Header minimal /><main className="wrap" style={{ padding: '60px 0' }}><div className="card"><h2>{t('هذه الصفحة للإدارة فقط', 'Admins only')}</h2><p className="muted">{t('لا تملك صلاحية الوصول.', 'You do not have access.')}</p></div></main></>;

  const open = reqs.filter((r) => r.status === 'requested');
  return (
    <>
      <Header minimal />
      <main className="wrap" style={{ padding: '28px 0 60px', display: 'grid', gap: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div><span className="eyebrow">{t('برنامج الشركاء', 'Partner program')}</span><h1 style={{ fontSize: 28 }}>{t('طلبات صرف العمولات', 'Commission payouts')}</h1></div>
          <Link href="/admin" className="btn btn-ghost sm">{t('لوحة الإدارة', 'Admin panel')}</Link>
        </div>
        <p className="muted">{t('نجم لا يرسل أموالاً تلقائياً. حوّل المبلغ يدوياً إلى وسيلة الصرف المكتوبة، ثم سجّل رقم المرجع هنا ليصل الشريك إشعار.', 'Najm never sends money automatically. Transfer by hand to the details given, then record the reference here so the partner is notified.')}</p>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className={'btn sm ' + (view === 'requests' ? 'btn-mint' : 'btn-ghost')} onClick={() => setView('requests')}>{t('الطلبات', 'Requests')} ({open.length})</button>
          <button className={'btn sm ' + (view === 'commissions' ? 'btn-mint' : 'btn-ghost')} onClick={() => setView('commissions')}>{t('العمولات', 'Commissions')} ({coms.length})</button>
        </div>
        {toast && <p className="ab-msg">{toast}</p>}

        {view === 'requests' && (reqs.length === 0 ? <div className="card"><p className="muted">{t('لا طلبات صرف بعد.', 'No payout requests yet.')}</p></div> : reqs.map((r) => (
          <div key={r.id} className="card" style={{ display: 'grid', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <div><b>{r.name || (r.email || '').split('@')[0]}</b> <span className="muted" dir="ltr">{r.email}</span>{r.phone && <> · <span dir="ltr" className="muted">{r.phone}</span></>}<br />
                <small className="muted">{new Date(r.created_at).toLocaleString('en-GB')} · {t('دعا', 'Referred')} {r.referred} · {t('إجمالي المكتسب', 'Total earned')} <span dir="ltr">{egp(r.earned)} EGP</span></small></div>
              <div style={{ textAlign: 'end' }}><b dir="ltr" style={{ fontSize: 22 }}>{egp(r.amount)} EGP</b><br /><span className={'pill ' + (r.status === 'paid' ? 'approved' : r.status === 'requested' ? 'pending' : 'rejected')}>{r.status === 'paid' ? t('صُرف', 'Paid') : r.status === 'requested' ? t('بانتظار التحويل', 'Awaiting transfer') : t('مرفوض', 'Rejected')}</span></div>
            </div>
            <div><small className="muted">{t('وسيلة الصرف', 'Payout details')}</small><div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{r.details}</div></div>
            {r.status === 'requested' ? (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <input className="input" style={{ maxWidth: 240 }} dir="ltr" maxLength={120} placeholder={t('رقم مرجع التحويل', 'Transfer reference')} value={f(r.id).ref} onChange={(e) => setForm({ ...form, [r.id]: { ...f(r.id), ref: e.target.value } })} />
                <input className="input" style={{ maxWidth: 280 }} maxLength={500} placeholder={t('ملاحظة (اختيارية)', 'Note (optional)')} value={f(r.id).note} onChange={(e) => setForm({ ...form, [r.id]: { ...f(r.id), note: e.target.value } })} />
                <button className="btn btn-mint" disabled={busy === r.id} onClick={() => decide(r, 'paid')}>{busy === r.id ? <span className="spin" /> : t('تم التحويل', 'Mark paid')}</button>
                <button className="btn btn-ghost" disabled={busy === r.id} onClick={() => decide(r, 'rejected')}>{t('رفض', 'Reject')}</button>
              </div>
            ) : (
              <small className="muted">{r.decided_at && new Date(r.decided_at).toLocaleString('en-GB')}{r.reference && <> · {t('المرجع', 'Reference')} <span dir="ltr">{r.reference}</span></>}{r.note && <> · {r.note}</>}</small>
            )}
          </div>
        )))}

        {view === 'commissions' && (
          <div className="card" style={{ overflowX: 'auto' }}>
            {coms.length === 0 ? <p className="muted">{t('لا عمولات بعد.', 'No commissions yet.')}</p> : (
              <table className="table"><thead><tr><th>{t('التاريخ', 'Date')}</th><th>{t('الشريك', 'Partner')}</th><th>{t('المشترك', 'Customer')}</th><th>{t('الباقة', 'Plan')}</th><th>{t('الدفعة', 'Payment')}</th><th>{t('العمولة', 'Commission')}</th><th /></tr></thead>
                <tbody>{coms.map((c) => <tr key={c.id} style={c.status === 'void' ? { opacity: 0.55 } : undefined}>
                  <td>{new Date(c.created_at).toLocaleDateString('en-GB')}</td><td dir="ltr">{c.referrer_email}</td><td dir="ltr">{c.referred_email}</td>
                  <td>{c.plan} <small className="muted">{c.method}</small></td><td dir="ltr">{egp(c.base)} EGP</td><td dir="ltr">{egp(c.amount)} EGP <small className="muted">{Math.round(c.rate * 100)}%</small></td>
                  <td style={{ textAlign: 'end' }}>{c.status === 'void' ? <span className="pill rejected" title={c.note || ''}>{t('ملغاة', 'Void')}</span> : <button className="btn btn-ghost sm" onClick={() => voidCom(c)}>{t('إلغاء', 'Void')}</button>}</td>
                </tr>)}</tbody></table>
            )}
          </div>
        )}
      </main>
    </>
  );
}
