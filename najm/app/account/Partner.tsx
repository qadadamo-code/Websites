'use client';
import { useEffect, useState } from 'react';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';

type Item = { id: number; amount: number; base: number; status: string; plan: string | null; created_at: string };
type Payout = { id: number; amount: number; status: string; reference: string | null; note: string | null; created_at: string; decided_at: string | null };
type Data = { earned: number; pending: number; paid: number; balance: number; min: number; rate: number; items: Item[]; payouts: Payout[] };

const egp = (n: number) => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
// No card numbers in payout details: any run of 13 or more digits is refused (the database checks the same).
const looksLikeCard = (s: string) => /[0-9]{13,}/.test(s.replace(/[\s.\-]/g, ''));

/** Referral tab: cash commission from referred friends' payments, and payout requests. */
export function Partner() {
  const { t } = useUI();
  const [d, setD] = useState<Data | null>(null); const [off, setOff] = useState(false);
  const [open, setOpen] = useState(false); const [details, setDetails] = useState(''); const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function load() {
    const { data, error } = await sb().rpc('najm_my_commissions');
    if (error) { setOff(true); return; }
    setD(data as Data);
  }
  useEffect(() => { load(); }, []);

  async function request() {
    const v = details.trim();
    if (v.length < 5) { setMsg({ ok: false, text: t('اكتب رقم المحفظة أو عنوان إنستاباي.', 'Enter the wallet number or InstaPay address.') }); return; }
    if (looksLikeCard(v)) { setMsg({ ok: false, text: t('لا نقبل أرقام البطاقات. اكتب رقم محفظة إلكترونية أو عنوان إنستاباي.', 'Card numbers are not accepted. Enter a mobile wallet number or an InstaPay address.') }); return; }
    setBusy(true); setMsg(null);
    const { error } = await sb().rpc('najm_request_payout', { p_details: v });
    setBusy(false);
    if (error) {
      const m = error.message || '';
      setMsg({ ok: false, text: m.includes('MIN') ? t(`الحد الأدنى للصرف ${egp(d?.min || 500)} جنيه.`, `The minimum payout is ${egp(d?.min || 500)} EGP.`) : m.includes('OPEN') ? t('لديك طلب صرف قيد المراجعة.', 'You already have a payout request in review.') : m.includes('CARD') ? t('لا نقبل أرقام البطاقات. اكتب رقم محفظة إلكترونية أو عنوان إنستاباي.', 'Card numbers are not accepted. Enter a mobile wallet number or an InstaPay address.') : m.includes('DETAILS') ? t('بيانات الصرف قصيرة جداً أو طويلة جداً.', 'Payout details are too short or too long.') : t('تعذّر إرسال الطلب الآن. حاول لاحقاً.', 'Could not send the request now. Try later.') });
      return;
    }
    setOpen(false); setDetails('');
    setMsg({ ok: true, text: t('أرسلنا طلب الصرف. يراجعه فريق نجم ويحوّل المبلغ يدوياً، وسيصلك إشعار برقم المرجع.', 'Payout request sent. The Najm team reviews it and transfers the amount by hand; you will get a notice with the reference.') });
    load();
  }

  if (off) return null;
  if (!d) return <div className="card acc-card"><div className="acc-skel" style={{ height: 120 }} /></div>;
  const pct = Math.round((d.rate || 0) * 100);
  const can = d.balance >= d.min && !d.payouts.some((p) => p.status === 'requested');
  const statusText = (s: string) => s === 'paid' ? t('صُرف', 'Paid') : s === 'requested' ? t('قيد المراجعة', 'In review') : s === 'rejected' ? t('مرفوض', 'Rejected') : s === 'void' ? t('ملغاة', 'Void') : t('مستحقة', 'Earned');
  const statusCls = (s: string) => s === 'paid' || s === 'earned' ? 'approved' : s === 'requested' ? 'pending' : 'rejected';

  return (
    <div className="card acc-card">
      <span className="eyebrow">{t('برنامج الشركاء', 'Partner program')}</span>
      <h2>{t(`عمولة نقدية ${pct}% من اشتراكات من دعوتهم`, `${pct}% cash commission on your referrals' payments`)}</h2>
      <p className="muted">{t(`عندما يدفع صديق سجّل عبر رابطك اشتراكاً أو باقة نجوم، تُضاف إليك ${pct}% من قيمة الدفعة بالجنيه المصري. عند وصول رصيدك إلى ${egp(d.min)} جنيه يمكنك طلب الصرف إلى محفظة إلكترونية أو إنستاباي، ويحوّله فريق نجم يدوياً.`, `When a friend who joined with your link pays for a plan or a star pack, you get ${pct}% of the payment in EGP. Once your balance reaches ${egp(d.min)} EGP you can ask for a payout to a mobile wallet or InstaPay, and the Najm team transfers it by hand.`)}</p>

      <div className="acc-kpis" style={{ marginTop: 18 }}>
        <div className="card"><span className="muted">{t('إجمالي المكتسب', 'Earned')}</span><b dir="ltr">{egp(d.earned)}</b><small className="muted">EGP</small></div>
        <div className="card"><span className="muted">{t('قيد الصرف', 'Pending')}</span><b dir="ltr">{egp(d.pending)}</b><small className="muted">EGP</small></div>
        <div className="card"><span className="muted">{t('صُرف لك', 'Paid')}</span><b dir="ltr">{egp(d.paid)}</b><small className="muted">EGP</small></div>
        <div className="card"><span className="muted">{t('الرصيد المتاح', 'Available')}</span><b dir="ltr">{egp(d.balance)}</b><small className="muted">EGP</small></div>
      </div>

      <div style={{ marginTop: 16 }}>
        {!open && <button className="btn btn-mint" disabled={!can} onClick={() => { setOpen(true); setMsg(null); }}>{t('طلب صرف', 'Request payout')}</button>}
        {!open && !can && <small className="muted" style={{ marginInlineStart: 10 }}>{d.payouts.some((p) => p.status === 'requested') ? t('لديك طلب صرف قيد المراجعة.', 'A payout request is in review.') : t(`يتاح الطلب عند وصول الرصيد إلى ${egp(d.min)} جنيه.`, `Available once your balance reaches ${egp(d.min)} EGP.`)}</small>}
        {open && (
          <form style={{ display: 'grid', gap: 10, maxWidth: 520 }} onSubmit={(e) => { e.preventDefault(); request(); }}>
            <label className="field">{t(`وسيلة الصرف للمبلغ ${egp(d.balance)} جنيه`, `Where to send ${egp(d.balance)} EGP`)}
              <textarea className="input" style={{ height: 90, paddingTop: 10 }} maxLength={300} value={details} onChange={(e) => setDetails(e.target.value)}
                placeholder={t('رقم المحفظة الإلكترونية ونوعها، أو عنوان إنستاباي، مع الاسم كما يظهر عند التحويل', 'Mobile wallet number and type, or InstaPay address, with the name shown on transfer')} />
            </label>
            <small className="muted">{t('لا تكتب رقم بطاقة بنكية. نجم لا يرسل أموالاً تلقائياً، بل يراجع الطلب ويحوّل يدوياً.', 'Do not enter a bank card number. Najm never sends money automatically: the team reviews and transfers by hand.')}</small>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-mint" disabled={busy}>{busy ? <span className="spin" /> : t('إرسال الطلب', 'Send request')}</button>
              <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>{t('إلغاء', 'Cancel')}</button>
            </div>
          </form>
        )}
        {msg && <p className={msg.ok ? 'ab-msg' : 'err'} style={{ marginTop: 10 }}>{msg.text}</p>}
      </div>

      {d.payouts.length > 0 && (<>
        <h3 style={{ marginTop: 24 }}>{t('طلبات الصرف', 'Payout requests')}</h3>
        <table className="table"><thead><tr><th>{t('التاريخ', 'Date')}</th><th>{t('المبلغ', 'Amount')}</th><th>{t('الحالة', 'Status')}</th><th>{t('المرجع', 'Reference')}</th></tr></thead>
          <tbody>{d.payouts.map((p) => <tr key={p.id}><td>{new Date(p.created_at).toLocaleDateString('en-GB')}</td><td dir="ltr">{egp(p.amount)} EGP</td><td><span className={'pill ' + statusCls(p.status)}>{statusText(p.status)}</span></td><td dir="ltr">{p.reference || (p.status === 'rejected' && p.note) || ''}</td></tr>)}</tbody></table>
      </>)}

      <h3 style={{ marginTop: 24 }}>{t('سجل العمولات', 'Commission history')}</h3>
      {d.items.length === 0 ? <p className="muted">{t('لا عمولات بعد. شارك رابطك لتبدأ.', 'No commission yet. Share your link to start.')}</p> : (
        <table className="table"><thead><tr><th>{t('التاريخ', 'Date')}</th><th>{t('الباقة', 'Plan')}</th><th>{t('قيمة الدفعة', 'Payment')}</th><th>{t('عمولتك', 'Your commission')}</th><th>{t('الحالة', 'Status')}</th></tr></thead>
          <tbody>{d.items.map((c) => <tr key={c.id}><td>{new Date(c.created_at).toLocaleDateString('en-GB')}</td><td>{c.plan || ''}</td><td dir="ltr">{egp(c.base)} EGP</td><td dir="ltr" className={c.status === 'void' ? '' : 'pos'}>{egp(c.amount)} EGP</td><td><span className={'pill ' + statusCls(c.status)}>{statusText(c.status)}</span></td></tr>)}</tbody></table>
      )}
    </div>
  );
}
