'use client';
import type React from 'react';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Header } from '@/components/Header';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import { PLANS as BASE, WA_ADDON } from '@/lib/plans';
const PLANS = [...BASE, { id: WA_ADDON.id, ar: WA_ADDON.ar, en: WA_ADDON.en, price: WA_ADDON.price, credits: 0,
  featuresAr: ['إضافة على أي باقة', `${WA_ADDON.msgs} رسالة شهرياً مع فريقك عبر واتساب`, `${WA_ADDON.designs} تصميماً إعلانياً`, 'تنبيه فوري بكل طلب وحجز وتقييم', 'التقرير اليومي على واتساب', 'تعديل موقعك برسالة نصية أو صوتية'],
  featuresEn: ['Add-on to any plan', `${WA_ADDON.msgs} WhatsApp messages / month`, `${WA_ADDON.designs} ad designs`, 'Instant alerts for orders, bookings, reviews', 'Nightly report on WhatsApp', 'Edit your site by text or voice'] }];
import { WHATSAPP } from '@/lib/env';
import { Star } from '@/components/Logo';
import { PADDLE_ENV, PADDLE_TOKEN, PADDLE_PRICES, paddleReady, usdLabel } from '@/lib/paddle';

declare global { interface Window { Paddle?: any } }
let paddleLoad: Promise<any> | null = null;
function loadPaddle(onEvent: (e: any) => void): Promise<any> {
  if (paddleLoad) return paddleLoad;
  paddleLoad = new Promise((res, rej) => {
    const sc = document.createElement('script'); sc.src = 'https://cdn.paddle.com/paddle/v2/paddle.js'; sc.async = true;
    sc.onload = () => { const P = window.Paddle; if (!P) return rej(new Error('paddle')); if (PADDLE_ENV === 'sandbox') P.Environment.set('sandbox'); P.Initialize({ token: PADDLE_TOKEN, eventCallback: onEvent }); res(P); };
    sc.onerror = () => { paddleLoad = null; rej(new Error('paddle')); };
    document.head.appendChild(sc);
  });
  return paddleLoad;
}

const DESC: Record<string, [string, string]> = {
  start: ['لمشروعك الأول، بنطاقك الخاص', 'Your first site, on your own domain'],
  pro: ['لأكثر من مشروع، مع تنزيل الكود', 'Several projects, full code download'],
  business: ['للشركات: مساعدون أذكياء وتقارير ومدير حساب', 'For companies: AI team, reports, account manager'],
};
const Check = () => <svg width="13" height="13" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 6.4 4.8 9 10 3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>;
const METHOD_ICON: Record<string, React.ReactNode> = {
  instapay: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M13 2L4 14h7l-1 8 9-12h-7z" /></svg>,
  vodafone: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="6" y="2" width="12" height="20" rx="3" /><path d="M11 18h2" /></svg>,
  card: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="2.5" y="5" width="19" height="14" rx="2.5" /><path d="M2.5 10h19M6 15h4" /></svg>,
  bank: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 10l9-6 9 6M5 10v8M9 10v8M15 10v8M19 10v8M3 21h18" /></svg>,
};

const METHODS = [
  { id: 'card', ar: 'بطاقة أو PayPal', en: 'Card or PayPal', hint: '' },
  { id: 'instapay', ar: 'إنستاباي', en: 'InstaPay', hint: process.env.NEXT_PUBLIC_PAY_INSTAPAY || '' },
  { id: 'vodafone', ar: 'فودافون كاش', en: 'Vodafone Cash', hint: process.env.NEXT_PUBLIC_PAY_VODAFONE || '' },
  { id: 'bank', ar: 'تحويل بنكي', en: 'Bank transfer', hint: process.env.NEXT_PUBLIC_PAY_BANK || '' },
];

type Field = { label: string; value: string; mono?: boolean; group?: boolean };
/** Turns a payment string like "Bank - Name - Account: 123 - IBAN: EG.." into labelled rows. */
function parseFields(raw: string, kind: string, t: (a: string, b: string) => string): Field[] {
  const parts = raw.split(/\s+[-–·|]\s+|\n/).map((x) => x.trim()).filter(Boolean);
  const plain: string[] = []; const out: Field[] = [];
  for (const part of parts) {
    const i = part.indexOf(':');
    if (i > 0) { const label = part.slice(0, i).trim(); const value = part.slice(i + 1).trim(); out.push({ label, value, mono: true, group: /iban/i.test(label) || /^[A-Z]{2}\d{10,}/.test(value) }); }
    else if (/@/.test(part)) out.push({ label: t('عنوان إنستاباي', 'InstaPay address'), value: part, mono: true });
    else if (/^[+\d\s]{8,}$/.test(part)) out.push({ label: kind === 'vodafone' ? t('رقم فودافون كاش', 'Vodafone Cash number') : t('رقم الهاتف', 'Phone number'), value: part.replace(/\s/g, ''), mono: true });
    else plain.push(part);
  }
  const head: Field[] = [];
  if (plain[0]) head.push({ label: kind === 'bank' ? t('البنك', 'Bank') : t('الاسم', 'Name'), value: plain[0] });
  if (plain[1]) head.push({ label: t('اسم صاحب الحساب', 'Account holder'), value: plain[1] });
  plain.slice(2).forEach((v) => head.push({ label: t('ملاحظة', 'Note'), value: v }));
  return [...head, ...out];
}
const groupIban = (v: string) => v.replace(/\s/g, '').replace(/(.{4})(?=.)/g, '$1 ');

function CopyRow({ f, t }: { f: Field; t: (a: string, b: string) => string }) {
  const [ok, setOk] = useState(false);
  const raw = f.value.replace(/\s/g, f.mono ? '' : ' ');
  return (
    <div className="pf-row">
      <div className="pf-txt"><small>{f.label}</small><b dir={f.mono ? 'ltr' : 'auto'} className={(f.mono ? 'mono' : '') + (f.group ? ' grp' : '')}>{f.group ? groupIban(f.value) : f.value}</b></div>
      <button type="button" className={'pf-copy' + (ok ? ' ok' : '')} onClick={() => { navigator.clipboard?.writeText(f.mono ? raw : f.value).then(() => { setOk(true); setTimeout(() => setOk(false), 1600); }); }} aria-label={t('نسخ', 'Copy')}>
        {ok ? <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg> : <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="9" y="9" width="11" height="11" rx="2.5" /><path d="M5 15V6a2 2 0 0 1 2-2h9" /></svg>}
        <span>{ok ? t('نُسخ', 'Copied') : t('نسخ', 'Copy')}</span>
      </button>
    </div>
  );
}

function Billing() {
  const { t, lang } = useUI(); const router = useRouter(); const sp = useSearchParams();
  const [plan, setPlanRaw] = useState(sp.get('plan') || 'start');
  const [base, setBase] = useState(sp.get('plan') && sp.get('plan') !== 'wa' ? sp.get('plan')! : 'start'); // last chosen main plan, restored when the add-on is removed
  const setPlan = (id: string) => { if (id !== 'wa') setBase(id); setPlanRaw(id); };
  const toggleWa = () => setPlanRaw(plan === 'wa' ? base : 'wa');
  const [method, setMethod] = useState(paddleReady() && PADDLE_ENV !== 'sandbox' ? 'card' : 'instapay');
  const [me, setMe] = useState<{ id: string; email?: string } | null>(null);
  const [admin, setAdmin] = useState(false); // sandbox checkout is visible to admins only, so real customers never hit test mode
  const [ref, setRef] = useState(''); const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState(''); const [err, setErr] = useState('');
  const [history, setHistory] = useState<{ id: string; plan: string; amount_egp: number; status: string; created_at: string }[]>([]);
  async function loadHistory() {
    const { data: u } = await sb().auth.getUser();
    if (!u.user) { router.replace('/login?next=' + encodeURIComponent('/billing' + window.location.search)); return; }
    setMe({ id: u.user.id, email: u.user.email || undefined });
    sb().from('najm_profiles').select('is_admin').eq('id', u.user.id).maybeSingle().then(({ data }) => setAdmin(!!data?.is_admin));
    const { data } = await sb().from('najm_payments').select('id,plan,amount_egp,status,created_at').eq('user_id', u.user.id).order('created_at', { ascending: false });
    setHistory(data || []);
  }
  useEffect(() => { loadHistory(); }, []); // eslint-disable-line
  const p = PLANS.find((x) => x.id === plan) || PLANS[1];
  const methods = METHODS.filter((x) => x.id !== 'card' || (paddleReady(p.id) && (PADDLE_ENV !== 'sandbox' || admin)));
  const m = methods.find((x) => x.id === method) || methods[0];
  const isCard = m.id === 'card';
  async function payCard() {
    setErr(''); if (!me) return;
    setBusy(true);
    try {
      const P = await loadPaddle((e) => { if (e?.name === 'checkout.closed') setBusy(false); if (e?.name === 'checkout.completed') { setBusy(false); router.push('/billing/done?plan=' + p.id + '&paid=card'); } });
      P.Checkout.open({ items: [{ priceId: PADDLE_PRICES[p.id], quantity: 1 }], customer: me.email ? { email: me.email } : undefined, customData: { uid: me.id, plan: p.id },
        settings: { displayMode: 'overlay', theme: 'light', locale: lang === 'ar' ? 'ar' : 'en', allowLogout: false } });
    } catch { setBusy(false); setErr(t('تعذّر فتح صفحة الدفع. حاول مرة أخرى.', 'Could not open checkout. Try again.')); }
  }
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
    setMsg(t('استلمنا الإيصال. سنراجعه ونفعّل باقتك خلال ساعات العمل، وسيصلك تأكيد عبر واتساب.', 'Receipt received. We will activate your plan during working hours and confirm on WhatsApp.'));
    setFile(null); setRef(''); router.push('/billing/done?plan=' + p.id);
  }
  const statusLabel = (s: string) => ({ pending: t('قيد المراجعة', 'Pending'), approved: t('مفعّل', 'Approved'), rejected: t('مرفوض', 'Rejected') } as Record<string, string>)[s] || s;
  const isWa = p.id === 'wa';
  const credits = 'credits' in p ? p.credits : 0;
  return (
    <>
      <Header minimal />
      <main className="pay-page">
        <section className="pay-hero wrap">
          <span className="pay-tag"><Star size={12} /> {t('الباقات والدفع', 'Plans & payment')}</span>
          <h1>{t('الباقات ', 'Build more, ')}<span>{t('والدفع', 'pay in EGP')}</span></h1>
          <p className="muted">{t('اختر الباقة المناسبة، وحوّل المبلغ عبر إنستاباي أو فودافون كاش أو تحويل بنكي، ثم ارفع الإيصال لتُفعَّل الباقة.', 'Pick a plan, pay by InstaPay, Vodafone Cash or bank, upload the receipt. We activate you shortly.')}</p>
          <div className="pay-trust">
            <span><Check /> {t('بلا بطاقة دفع', 'No card needed')}</span>
            <span><Check /> {t('التفعيل خلال ساعة في أوقات العمل', 'Activated within an hour')}</span>
            <span><Check /> {t('إلغاء في أي وقت', 'Cancel anytime')}</span>
            <span><Check /> {t('دعم بشري عبر واتساب', 'Human support on WhatsApp')}</span>
          </div>
        </section>

        <section className="wrap pay-plans">
          {PLANS.filter((x) => x.price > 0 && x.id !== 'wa').map((x) => {
            const hot = 'highlight' in x && x.highlight; const on = plan === x.id;
            return (
              <div key={x.id} className={'pay-frame' + (on ? ' on' : '')}>
                {on && <><i className="c tl" /><i className="c tr" /><i className="c bl" /><i className="c br" /></>}
                <article className={'pay-plan' + (hot ? ' hot' : '')} onClick={() => setPlan(x.id)}>
                  <div className="pp-name">{t(x.ar, x.en)}{hot && <span className="pp-badge">{t('الأكثر اختياراً', 'Most popular')}</span>}</div>
                  <p className="pp-desc">{t(DESC[x.id]?.[0] || '', DESC[x.id]?.[1] || '')}</p>
                  <div className="pp-price">{x.price.toLocaleString('en-US')}<small>{t('جنيه / شهرياً', 'EGP / mo')}</small></div>
                  <div className="pp-credits"><Star size={12} color="currentColor" /> {x.credits.toLocaleString('en-US')} {t('نجمة شهرياً', 'stars every month')}</div>
                  <ul className="pp-feats">{(lang === 'ar' ? x.featuresAr : x.featuresEn).slice(1).map((f) => <li key={f}><Check />{f}</li>)}</ul>
                  <button type="button" className="pp-btn" onClick={(e) => { e.stopPropagation(); setPlan(x.id); document.getElementById('checkout')?.scrollIntoView({ behavior: 'smooth' }); }}>
                    {on ? <><Check /> {t('مختارة، تابع إلى الدفع', 'Selected, continue')}</> : t('اختر ' + x.ar, 'Choose ' + x.en)}
                  </button>
                </article>
              </div>
            );
          })}
        </section>

        {PLANS.filter((x) => x.id === 'wa').map((x) => (
          <section key={x.id} className="wrap">
            <article className={'pay-wa' + (plan === 'wa' ? ' on' : '')} onClick={toggleWa}>
              <div className="pw-copy">
                <span className="pp-badge">{t('إضافة على أي باقة', 'Add-on for any plan')}</span>
                <h2>{t(x.ar, x.en)}</h2>
                <p className="muted">{t('مساعدون أذكياء على واتساب: تنبيه بكل طلب، وتعديل موقعك برسالة نصية أو صوتية، وتصميم الإعلانات.', 'Your AI team lives in WhatsApp: alerts for every order, site edits by text or voice, ad designs.')}</p>
                <ul className="pp-feats two">{(lang === 'ar' ? x.featuresAr : x.featuresEn).slice(1).map((f) => <li key={f}><Check />{f}</li>)}</ul>
              </div>
              <div className="pw-side">
                <div className="pp-price">{x.price.toLocaleString('en-US')}<small>{t('جنيه / شهرياً', 'EGP / mo')}</small></div>
                <button type="button" className="pp-btn" onClick={(e) => { e.stopPropagation(); setPlanRaw('wa'); document.getElementById('checkout')?.scrollIntoView({ behavior: 'smooth' }); }}>{plan === 'wa' ? t('مختارة، تابع إلى الدفع', 'Selected, continue') : t('إضافة الخدمة', 'Add the team')}</button>
                {plan === 'wa' && <button type="button" className="pw-remove" onClick={(e) => { e.stopPropagation(); setPlanRaw(base); }}>{t('إزالة الإضافة', 'Remove add-on')}</button>}
                <div className="pw-chat">
                  <div className="b in"><b>{t('ثريا', 'Thuraya')}:</b> {t('طلب جديد: 3 وجبات، 640 جنيهاً', 'New order, 3 meals, 640 EGP')}</div>
                  <div className="b out">{t('غيّر صورة الواجهة إلى صورة المشويات', 'Change the hero photo to the grill')}</div>
                  <div className="b in"><b>{t('نجم', 'Najm')}:</b> {t('تم تحديث الموقع', 'Done, site updated')}</div>
                </div>
              </div>
            </article>
          </section>
        ))}

        <section id="checkout" className="wrap pay-checkout">
          <div className="pc-main">
            <div className="card pc-step">
              <div className="pc-head"><span className="pc-num">1</span><div><h3>{t('اختر طريقة الدفع', 'Choose how to pay')}</h3><p className="muted">{isCard ? t('ادفع ببطاقتك أو حساب PayPal، وتُفعَّل الباقة فوراً.', 'Pay by card or PayPal and your plan activates instantly.') : t('انسخ البيانات بضغطة، وحوّل المبلغ من تطبيقك.', 'Copy the details in one tap and pay from your app.')}</p></div></div>
              <div className="pc-methods" role="tablist">{methods.map((x) => (
                <button key={x.id} role="tab" aria-selected={method === x.id} className={'pc-method' + (method === x.id ? ' on' : '')} onClick={() => setMethod(x.id)}>
                  {METHOD_ICON[x.id]}<span>{t(x.ar, x.en)}</span>
                </button>))}
              </div>
              <div className="pc-detail">
                {isCard ? (
                  <div className="pf-card">
                    <div className="pf-amount"><span>{t('اشتراك شهري يتجدد تلقائياً', 'Monthly, renews automatically')}</span><b dir="ltr">{usdLabel(p.id) || <>{p.price.toLocaleString('en-US')} <small>EGP</small></>}{usdLabel(p.id) && <small> USD</small>}</b></div>
                    <ul className="pf-card-list">
                      <li>{t('فيزا وماستركارد وPayPal وApple Pay وGoogle Pay', 'Visa, Mastercard, PayPal, Apple Pay, Google Pay')}</li>
                      <li>{t('تُضاف النجوم إلى حسابك فور نجاح الدفع، دون انتظار مراجعة', 'Stars are added the moment payment succeeds, no review')}</li>
                      <li>{t('يتجدد كل 30 يوماً، ويمكنك إلغاؤه من حسابك في أي وقت', 'Renews every 30 days; cancel anytime from your account')}</li>
                      <li>{t('الدفع عبر Paddle، ولا تمر بيانات بطاقتك على خوادم نجم', 'Processed by Paddle; your card never touches Najm servers')}</li>
                    </ul>
                    <small className="muted">{t('الدفع بالبطاقة يُحتسب بالدولار، وقد تُضاف ضريبة حسب بلدك في صفحة الدفع.', 'Card payments are charged in USD; tax may be added at checkout depending on your country.')}</small>
                  </div>
                ) : <>
                <div className="pf-amount"><span>{t('المبلغ المطلوب', 'Amount to send')}</span><b dir="ltr">{p.price.toLocaleString('en-US')} <small>EGP</small></b></div>
                {m.hint ? (
                  <div className={'pf' + (m.id === 'instapay' ? ' with-qr' : '')}>
                    {m.id === 'instapay' && <div className="pf-qr"><img src="/pay/instapay-qr.jpg" alt="InstaPay QR" /><small className="muted">{t('امسح الرمز من تطبيق إنستاباي', 'Scan in the InstaPay app')}</small></div>}
                    <div className="pf-rows">
                      {parseFields(m.hint, m.id, t).map((f) => <CopyRow key={f.label + f.value} f={f} t={t} />)}
                      {m.id === 'instapay' && process.env.NEXT_PUBLIC_PAY_INSTAPAY_LINK && <a className="btn btn-mint pf-open" href={process.env.NEXT_PUBLIC_PAY_INSTAPAY_LINK} target="_blank" rel="noopener">{t('افتح إنستاباي وادفع', 'Open InstaPay and pay')}</a>}
                    </div>
                  </div>
                ) : <p className="muted">{t('لتفاصيل التحويل، تواصل معنا عبر واتساب وسنرسل لك البيانات فوراً.', 'Message us on WhatsApp for transfer details.')} <a style={{ color: 'var(--mint)' }} target="_blank" rel="noopener" href={`https://wa.me/${WHATSAPP}?text=${encodeURIComponent('مرحباً، أريد الاشتراك في باقة ' + p.ar + ' على نجم عبر ' + m.ar)}`}>WhatsApp</a></p>}
                </>}
              </div>
            </div>
            {!isCard && <div className="card pc-step">
              <div className="pc-head"><span className="pc-num">2</span><div><h3>{t('ارفع الإيصال', 'Upload the receipt')}</h3><p className="muted">{t('لقطة شاشة من التطبيق تكفي.', 'A screenshot from the app is enough.')}</p></div></div>
              <div className="pc-body">
                <label className={'pc-drop' + (file ? ' has' : '')}>
                  <input type="file" accept="image/*,application/pdf,.heic" hidden onChange={(e) => setFile(e.target.files?.[0] || null)} />
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 16V4M7 9l5-5 5 5M4 20h16" /></svg>
                  <b>{file ? file.name : t('اضغط لاختيار صورة الإيصال', 'Click to choose the receipt')}</b>
                  <span className="muted">{file ? t('اضغط للتغيير', 'Click to change') : t('صورة أو ملف PDF أو لقطة شاشة', 'Image, PDF or screenshot')}</span>
                </label>
                <label className="field">{t('رقم العملية أو الرقم الذي حوّلت منه (اختياري)', 'Transaction ID or sender number (optional)')}<input className="input" dir="ltr" value={ref} onChange={(e) => setRef(e.target.value)} /></label>
              </div>
            </div>}
          </div>
          <aside className="pc-summary card">
            <span className="eyebrow">{t('ملخص الطلب', 'Order summary')}</span>
            <h3>{t(p.ar, p.en)}</h3>
            <div className="ps-row"><span className="muted">{isWa ? t('رسائل شهرياً', 'Messages / month') : t('النجوم شهرياً', 'Stars / month')}</span><b>{isWa ? WA_ADDON.msgs : credits.toLocaleString('en-US')}</b></div>
            <div className="ps-row"><span className="muted">{t('المدة', 'Period')}</span><b>{t('30 يوماً', '30 days')}</b></div>
            <div className="ps-row"><span className="muted">{t('طريقة الدفع', 'Method')}</span><b>{t(m.ar, m.en)}</b></div>
            <div className="ps-total"><span>{t('الإجمالي', 'Total')}</span><b>{isCard && usdLabel(p.id) ? <span dir="ltr">{usdLabel(p.id)} <small>USD</small></span> : <>{p.price.toLocaleString('en-US')} <small>{t('جنيه', 'EGP')}</small></>}</b></div>
            {err && <div className="err">{err}</div>}{msg && <div className="ok">{msg}</div>}
            {isCard ? <>
              <button className="btn btn-mint" style={{ width: '100%' }} onClick={payCard} disabled={busy || !me}>{busy ? t('جارٍ فتح صفحة الدفع…', 'Opening checkout…') : t('ادفع الآن', 'Pay now')}</button>
              <p className="muted" style={{ fontSize: 12.5 }}>{t('تُفعَّل الباقة وتُضاف النجوم فور نجاح الدفع.', 'Plan and stars activate as soon as payment succeeds.')}</p>
            </> : <>
              <button className="btn btn-mint" style={{ width: '100%' }} onClick={submit} disabled={busy}>{busy ? t('جارٍ الرفع…', 'Uploading…') : t('أرسل الإيصال', 'Submit receipt')}</button>
              <p className="muted" style={{ fontSize: 12.5 }}>{t('نراجع التحويل ونفعّل باقتك، ويصلك تأكيد عبر واتساب.', 'We verify and activate, confirmation on WhatsApp.')}</p>
            </>}
          </aside>
        </section>

        <section className="wrap pay-faq">
          {[[t('ما هي النجوم؟', 'What is a star?'), t('النجوم رصيدك في نجم. يُخصم كل بناء أو تعديل حسب حجمه الفعلي والنموذج المستخدم، وتظهر الكلفة أثناء العمل.', 'Each build or edit uses stars by model: Fast 350, Gemini/Claude 1,300, ChatGPT 3,000.')],
            [t('ماذا يحدث إذا أوقفت الاشتراك؟', 'What if I stop?'), t('تبقى مشاريعك وبياناتك محفوظة وتعود إلى الباقة المجانية. بعد 90 يوماً تُؤرشف المشاريع، وتعود فور التجديد.', 'Your site and data stay safe. You drop to free; after 90 days projects are archived and come back when you renew.')],
            [t('هل يمكنني تغيير الباقة؟', 'Can I switch plans?'), t('نعم، في أي وقت. حوّل فرق السعر وارفع الإيصال.', 'Anytime. Pay for the new plan and upload the receipt.')]].map(([q, a]) => (
            <details key={q} className="card"><summary>{q}</summary><p className="muted">{a}</p></details>
          ))}
        </section>

        {history.length > 0 && (
          <section className="wrap" style={{ paddingBottom: 60 }}>
            <div className="card">
              <h3>{t('دفعاتك', 'Your payments')}</h3>
              <table className="table"><tbody>{history.map((h) => <tr key={h.id}><td>{h.plan}</td><td>{h.amount_egp.toLocaleString('en-US')} EGP</td><td><span className={'st st-' + h.status}>{statusLabel(h.status)}</span></td><td className="muted">{new Date(h.created_at).toLocaleDateString('en-GB')}</td></tr>)}</tbody></table>
            </div>
          </section>
        )}
      </main>
    </>
  );
}
export default function P() { return <Suspense><Billing /></Suspense>; }
