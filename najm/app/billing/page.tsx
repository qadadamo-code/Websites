'use client';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Header } from '@/components/Header';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import { PLANS as BASE, WA_ADDON } from '@/lib/plans';
const PLANS = [...BASE, { id: WA_ADDON.id, ar: WA_ADDON.ar, en: WA_ADDON.en, price: WA_ADDON.price, credits: 0,
  featuresAr: ['إضافة على أي باقة', `${WA_ADDON.msgs} رسالة شهرياً مع فريقك على الواتساب`, `${WA_ADDON.designs} تصميم إعلان`, 'تنبيه فوري بكل طلب وحجز وتقييم', 'التقرير الليلي على واتسابك', 'تعديل موقعك برسالة أو فويس'],
  featuresEn: ['Add-on to any plan', `${WA_ADDON.msgs} WhatsApp messages / month`, `${WA_ADDON.designs} ad designs`, 'Instant alerts for orders, bookings, reviews', 'Nightly report on WhatsApp', 'Edit your site by text or voice'] }];
import { WHATSAPP } from '@/lib/env';

const METHODS = [
  { id: 'instapay', ar: 'انستاباي', en: 'InstaPay', hint: process.env.NEXT_PUBLIC_PAY_INSTAPAY || '' },
  { id: 'vodafone', ar: 'فودافون كاش', en: 'Vodafone Cash', hint: process.env.NEXT_PUBLIC_PAY_VODAFONE || '' },
  { id: 'bank', ar: 'تحويل بنكي', en: 'Bank transfer', hint: process.env.NEXT_PUBLIC_PAY_BANK || '' },
];

function Billing() {
  const { t, lang } = useUI(); const router = useRouter(); const sp = useSearchParams();
  const [plan, setPlan] = useState(sp.get('plan') || 'start');
  const [method, setMethod] = useState('instapay');
  const [ref, setRef] = useState(''); const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState(''); const [err, setErr] = useState('');
  const [history, setHistory] = useState<{ id: string; plan: string; amount_egp: number; status: string; created_at: string }[]>([]);
  async function loadHistory() {
    const { data: u } = await sb().auth.getUser();
    if (!u.user) { router.replace('/login?next=' + encodeURIComponent('/billing' + window.location.search)); return; }
    const { data } = await sb().from('najm_payments').select('id,plan,amount_egp,status,created_at').eq('user_id', u.user.id).order('created_at', { ascending: false });
    setHistory(data || []);
  }
  useEffect(() => { loadHistory(); }, []); // eslint-disable-line
  const p = PLANS.find((x) => x.id === plan) || PLANS[1];
  const m = METHODS.find((x) => x.id === method)!;
  async function submit() {
    setErr(''); setMsg(''); if (!file) { setErr(t('ارفع صورة الإيصال', 'Upload the receipt')); return; }
    setBusy(true);
    const s = sb(); const { data: u } = await s.auth.getUser(); if (!u.user) return;
    const path = `${u.user.id}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.]/g, '_')}`;
    const up = await s.storage.from('najm-receipts').upload(path, file);
    if (up.error) { setErr(up.error.message); setBusy(false); return; }
    const { error } = await s.from('najm_payments').insert({ user_id: u.user.id, plan: p.id, amount_egp: p.price, method, reference: ref, receipt_path: path });
    setBusy(false);
    if (error) { setErr(error.message); return; }
    setMsg(t('وصلنا الإيصال. بنراجعه ونفعّل باقتك خلال ساعات العمل، وبيوصلك تأكيد على الواتساب.', 'Receipt received. We will activate your plan during working hours and confirm on WhatsApp.'));
    setFile(null); setRef(''); loadHistory();
  }
  const statusLabel = (s: string) => ({ pending: t('قيد المراجعة', 'Pending'), approved: t('مفعّل', 'Approved'), rejected: t('مرفوض', 'Rejected') } as Record<string, string>)[s] || s;
  return (
    <>
      <Header minimal />
      <main className="wrap" style={{ maxWidth: 980, paddingBottom: 60 }}>
        <div className="dash-head"><div><span className="eyebrow">{t('الباقات والدفع', 'Plans & payment')}</span><h1>{t('اشحن حسابك', 'Top up your account')}</h1></div></div>
        <div className="bill-plans">
          {PLANS.filter((x) => x.price > 0 && x.id !== 'wa').map((x) => (
            <button key={x.id} className={'card price-card bill-card' + (plan === x.id ? ' hl' : '')} onClick={() => setPlan(x.id)}>
              <div className="bill-top"><h3>{t(x.ar, x.en)}</h3>{'highlight' in x && x.highlight && <span className="bill-tag">{t('الأكثر طلباً', 'Popular')}</span>}</div>
              <div className="price">{x.price.toLocaleString('en-US')} <small>{t('جنيه / شهر', 'EGP / mo')}</small></div>
              <ul className="feat">{(lang === 'ar' ? x.featuresAr : x.featuresEn).map((f) => <li key={f}>{f}</li>)}</ul>
              <span className={'btn sm ' + (plan === x.id ? 'btn-mint' : 'btn-ghost')}>{plan === x.id ? t('مختارة', 'Selected') : t('اختار الباقة', 'Choose')}</span>
            </button>
          ))}
        </div>
        {PLANS.filter((x) => x.id === 'wa').map((x) => (
          <button key={x.id} className={'card bill-addon' + (plan === x.id ? ' hl' : '')} onClick={() => setPlan(x.id)}>
            <div className="bill-addon-head">
              <span className="bill-tag">{t('إضافة', 'Add-on')}</span>
              <h3>{t(x.ar, x.en)}</h3>
              <div className="price">{x.price.toLocaleString('en-US')} <small>{t('جنيه / شهر', 'EGP / mo')}</small></div>
            </div>
            <ul className="feat bill-addon-feat">{(lang === 'ar' ? x.featuresAr : x.featuresEn).map((f) => <li key={f}>{f}</li>)}</ul>
          </button>
        ))}
        <div className="card" style={{ marginTop: 18, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <h3>{t('1. حوّل المبلغ', '1. Send the payment')}: {p.price.toLocaleString('en-US')} {t('جنيه', 'EGP')}</h3>
          <div className="kinds">{METHODS.map((x) => <button key={x.id} className={'kind' + (method === x.id ? ' on' : '')} onClick={() => setMethod(x.id)}>{t(x.ar, x.en)}</button>)}</div>
          <div className="card" style={{ background: 'var(--card-2)', padding: 18 }}>
            {m.id === 'instapay' && m.hint ? (
              <div style={{ display: 'flex', gap: 18, alignItems: 'center', flexWrap: 'wrap' }}>
                <img src="/pay/instapay-qr.jpg" alt="InstaPay QR" style={{ width: 150, borderRadius: 12, background: '#fff' }} />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <p dir="ltr" style={{ fontSize: 17, fontWeight: 700 }}>{m.hint}</p>
                  {process.env.NEXT_PUBLIC_PAY_INSTAPAY_LINK && <a className="btn btn-mint sm" href={process.env.NEXT_PUBLIC_PAY_INSTAPAY_LINK} target="_blank">{t('ادفع بانستاباي مباشرة', 'Pay with InstaPay')}</a>}
                  <span className="muted" style={{ fontSize: 13 }}>{t('امسح الكود من تطبيق انستاباي أو افتح الرابط من موبايلك.', 'Scan the code in the InstaPay app or open the link on your phone.')}</span>
                </div>
              </div>
            ) : m.hint ? <p dir="auto" style={{ fontSize: 17, fontWeight: 600, whiteSpace: 'pre-line' }}>{m.hint}</p>
              : <p className="muted">{t('لتفاصيل التحويل كلّمنا على الواتساب وبنبعتلك الرقم فوراً.', 'Message us on WhatsApp for transfer details.')} <a style={{ color: 'var(--mint)' }} target="_blank" href={`https://wa.me/${WHATSAPP}?text=${encodeURIComponent('مرحبا، بدي أشترك بباقة ' + p.ar + ' في نجم عن طريق ' + m.ar)}`}>WhatsApp</a></p>}
          </div>
          <h3>{t('2. ارفع الإيصال', '2. Upload the receipt')}</h3>
          <label className="field">{t('رقم العملية أو الرقم اللي حوّلت منه', 'Transaction ID or sender number')}<input className="input" dir="ltr" value={ref} onChange={(e) => setRef(e.target.value)} /></label>
          <label className="field">{t('صورة الإيصال', 'Receipt image')}<input className="input" style={{ paddingTop: 12 }} type="file" accept="image/*,application/pdf" onChange={(e) => setFile(e.target.files?.[0] || null)} /></label>
          {err && <div className="err">{err}</div>}{msg && <div className="ok">{msg}</div>}
          <button className="btn btn-mint" onClick={submit} disabled={busy}>{busy ? '…' : t('ابعت الإيصال', 'Submit receipt')}</button>
          <p className="muted" style={{ fontSize: 13 }}>{t('بنراجع الإيصال ونفعّل باقتك خلال وقت قصير.', 'We review the receipt and activate your plan shortly.')}</p>
        </div>
        {history.length > 0 && (
          <div className="card" style={{ marginTop: 18 }}>
            <h3>{t('دفعاتك', 'Your payments')}</h3>
            <table className="table"><tbody>{history.map((h) => <tr key={h.id}><td>{h.plan}</td><td>{h.amount_egp.toLocaleString('en-US')} EGP</td><td>{statusLabel(h.status)}</td><td className="muted">{new Date(h.created_at).toLocaleDateString('en-GB')}</td></tr>)}</tbody></table>
          </div>
        )}
      </main>
    </>
  );
}
export default function P() { return <Suspense><Billing /></Suspense>; }
