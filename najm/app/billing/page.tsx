'use client';
import Link from 'next/link';
import { domainPrice, validDomain } from '@/lib/domains';
import type React from 'react';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Header } from '@/components/Header';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import { PLANS as BASE, WA_ADDON, ANNUAL_PAID_MONTHS, type Plan } from '@/lib/plans';
import { usePlans } from '@/components/usePlans';
// Prices come from usePlans(): lib/plans.ts defaults with the admin override applied (transfer prices and stars only).
const withWa = (base: Plan[], waPrice: number) => [...base, { id: WA_ADDON.id, ar: WA_ADDON.ar, en: WA_ADDON.en, price: waPrice, credits: 0,
  featuresAr: ['إضافة على أي باقة', `${WA_ADDON.msgs} رسالة شهرياً مع نجم عبر واتساب`, `${WA_ADDON.designs} تصميماً إعلانياً`, 'تنبيه فوري بكل طلب وحجز وتقييم', 'التقرير اليومي على واتساب', 'تعديل موقعك برسالة نصية أو صوتية'],
  featuresEn: ['Add-on to any plan', `${WA_ADDON.msgs} WhatsApp messages / month`, `${WA_ADDON.designs} ad designs`, 'Instant alerts for orders, bookings, reviews', 'Nightly report on WhatsApp', 'Edit your site by text or voice'] }];
const DEFAULT_ALL = withWa(BASE, WA_ADDON.price);
import { Star } from '@/components/Logo';
import DepotOrderButton from '@/components/ui/depot-order-button';
import { WaterCard, CARD_CSS } from '@/components/ui/liquid-glass-checkout';
import { PADDLE_ENV, PADDLE_TOKEN, PADDLE_PRICES, PADDLE_USD, paddleReady, payAmount } from '@/lib/paddle';
import { PAYMOB_BILLING_ON, subPlanFor, validItems } from '@/lib/paymobPlans';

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
  business: ['للشركات: نجم مساعداً وتقارير لكل مشاريعك', 'For companies: Najm and reports for all projects'],
};
const Check = () => <svg width="13" height="13" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 6.4 4.8 9 10 3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>;
const METHOD_ICON: Record<string, React.ReactNode> = {
  instapay: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M13 2L4 14h7l-1 8 9-12h-7z" /></svg>,
  vodafone: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="6" y="2" width="12" height="20" rx="3" /><path d="M11 18h2" /></svg>,
  paymob: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="2.5" y="5" width="19" height="14" rx="2.5" /><path d="M2.5 10h19M6 15h4M15 15h3" /></svg>,
  card: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="2.5" y="5" width="19" height="14" rx="2.5" /><path d="M2.5 10h19M6 15h4" /></svg>,
  bank: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 10l9-6 9 6M5 10v8M9 10v8M15 10v8M19 10v8M3 21h18" /></svg>,
};

const METHODS = [
  { id: 'paymob', ar: 'بطاقة أو محفظة بالجنيه', en: 'Card or wallet in EGP', hint: '' },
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

export default function P() { return <Suspense><Billing /></Suspense>; }

const MAIN0 = BASE.filter((x) => x.price > 0);
const METHOD_NOTE: Record<string, [string, string]> = {
  paymob: ['فيزا وماستركارد وميزة والمحافظ، تفعيل فوري', 'Visa, Mastercard, Meeza and wallets, instant activation'],
  card: ['تفعيل فوري، ويتجدد تلقائياً', 'Instant activation, renews automatically'],
  instapay: ['تحويل ثم رفع الإيصال', 'Transfer, then upload the receipt'],
  vodafone: ['تحويل ثم رفع الإيصال', 'Transfer, then upload the receipt'],
  bank: ['جنيه أو دولار، ثم رفع الإيصال', 'EGP or USD, then upload the receipt'],
};
const Radio = ({ on }: { on: boolean }) => <span className={'ck-radio' + (on ? ' on' : '')} aria-hidden="true" />;

function Billing() {
  const { t, lang } = useUI(); const router = useRouter(); const sp = useSearchParams();
  const eff = usePlans();
  const PLANS = useMemo(() => withWa(eff.PLANS, eff.WA_ADDON.price), [eff]);
  const MAIN = PLANS.filter((x) => x.price > 0 && x.id !== 'wa');
  const WA = PLANS.find((x) => x.id === 'wa')!;
  const PACKS = eff.PACKS;
  const q = sp.get('plan') || 'start';
  // plan: a main plan id, or 'none' when buying only the add-on. wa: add-on switch.
  const [plan, setPlan] = useState(MAIN0.some((x) => x.id === q) ? q : q === 'wa' ? 'none' : 'start');
  const [wa, setWa] = useState(q === 'wa' || sp.get('wa') === '1');
  const [method, setMethod] = useState(PAYMOB_BILLING_ON ? 'paymob' : paddleReady() && PADDLE_ENV !== 'sandbox' ? 'card' : 'instapay');
  // the method that takes a discount code or an annual plan instead of the USD card
  const egpMethod = PAYMOB_BILLING_ON ? 'paymob' : 'instapay';
  const [me, setMe] = useState<{ id: string; email?: string } | null>(null);
  const [admin, setAdmin] = useState(false); // sandbox checkout is visible to admins only, so real customers never hit test mode
  const [ref, setRef] = useState(''); const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const [sent, setSent] = useState(false); const nextUrl = useRef(''); const paddleEvt = useRef<(e: any) => void>(() => {});
  // the order card follows the width of its column
  const cardBox = useRef<HTMLDivElement>(null); const [cardW, setCardW] = useState(332);
  useEffect(() => { const el = cardBox.current; if (!el || typeof ResizeObserver === 'undefined') return; const ro = new ResizeObserver(([e]) => setCardW(Math.round(Math.min(360, Math.max(220, e.contentRect.width))))); ro.observe(el); return () => ro.disconnect(); }, []);
  const [mode, setMode] = useState<'plan' | 'pack'>(sp.get('mode') === 'pack' ? 'pack' : 'plan');
  const [year, setYear] = useState(sp.get('period') === 'year'); const [pack, setPack] = useState('p3');
  const [paid, setPaid] = useState<boolean | null>(null);
  const [code, setCode] = useState(''); const [disc, setDisc] = useState<{ code: string; percent: number } | null>(null); const [cmsg, setCmsg] = useState('');
  const [history, setHistory] = useState<{ id: string; plan: string; amount_egp: number; method: string; status: string; created_at: string }[]>([]);
  async function loadHistory() {
    const { data: u } = await sb().auth.getUser();
    if (!u.user) { router.replace('/login?next=' + encodeURIComponent('/billing' + window.location.search)); return; }
    setMe({ id: u.user.id, email: u.user.email || undefined });
    sb().from('najm_profiles').select('is_admin,plan,plan_expires_at').eq('id', u.user.id).maybeSingle().then(({ data }) => { setAdmin(!!data?.is_admin); setPaid(!!data && data.plan !== 'free' && !!data.plan_expires_at && new Date(data.plan_expires_at) > new Date()); });
    const { data } = await sb().from('najm_payments').select('id,plan,amount_egp,method,status,created_at').eq('user_id', u.user.id).order('created_at', { ascending: false });
    // a Paymob checkout that was never paid is not a payment
    setHistory((data || []).filter((r) => r.method !== 'paymob' || r.status === 'approved'));
  }
  useEffect(() => { loadHistory(); }, []); // eslint-disable-line

  // domain order: /billing?mode=domain&domain=name.com&project=ID (one item, transfer only)
  const dName = (sp.get('domain') || '').toLowerCase(); const dPrice = validDomain(dName) ? domainPrice(dName.split('.').pop()!) : null;
  const isDomain = sp.get('mode') === 'domain' && !!dPrice; const dProject = /^[0-9a-f-]{36}$/i.test(sp.get('project') || '') ? sp.get('project') : null;
  const isPack = mode === 'pack' && !isDomain;
  const pk = PACKS.find((x) => x.id === pack) || PACKS[1];
  const months = year && !isPack && !isDomain ? 12 : 1;
  const main0 = MAIN.find((x) => x.id === plan) || null;
  // annual: pay 10 months, get 12 (plan only; the add-on stays monthly)
  const main = isPack || isDomain ? null : main0 && year ? { ...main0, price: main0.price * ANNUAL_PAID_MONTHS, credits: main0.credits * 12 } : main0;
  const packItem = { id: 'pack', ar: `حزمة ${pk.stars.toLocaleString('en-US')} نجمة`, en: `${pk.stars.toLocaleString('en-US')} star pack`, price: pk.price, credits: pk.stars, featuresAr: [], featuresEn: [] };
  const domainItem = { id: 'domain', ar: dName, en: dName, price: dPrice || 0, credits: 0, featuresAr: [], featuresEn: [] };
  const items = (isDomain ? [domainItem] : isPack ? [packItem] : [main, wa ? WA : null].filter(Boolean)) as typeof DEFAULT_ALL;
  // card checkout (Paddle) covers monthly plans only; packs, annual and discount codes go through transfer
  const cardOk = !isDomain && !isPack && !year && !disc && items.length > 0 && items.every((x) => paddleReady(x.id)) && (PADDLE_ENV !== 'sandbox' || admin);
  // Paymob (EGP) takes a main plan, the add-on, both, or a star pack; a domain stays on transfer
  const pmItems = items.map((x) => (x.id === 'pack' ? { plan: 'pack', stars: pk.stars } : { plan: x.id, months: x.id === 'wa' ? 1 : months }));
  const paymobOk = PAYMOB_BILLING_ON && !isDomain && !!validItems(pmItems);
  const methods = METHODS.filter((x) => (x.id !== 'card' || cardOk) && (x.id !== 'paymob' || paymobOk));
  const m = methods.find((x) => x.id === method) || methods[0];
  const isCard = m.id === 'card';
  const isPaymob = m.id === 'paymob';
  const instant = isCard || isPaymob;
  const renews = isPaymob && subPlanFor(pmItems, disc?.code) !== null;
  const usd = isCard && items.every((x) => PADDLE_USD[x.id]);
  const off = (n: number) => (disc && !isCard && !isDomain ? Math.round(n * (1 - disc.percent / 100)) : n);
  const priceOf = (x: { id: string; price: number }) => (usd ? PADDLE_USD[x.id] : off(x.price));
  const fmt = (n: number) => (usd ? '$' + n.toFixed(2).replace(/\.00$/, '') : n.toLocaleString('en-US'));
  const unit = usd ? 'USD' : t('جنيه', 'EGP');
  const total = items.reduce((a, x) => a + priceOf(x), 0);
  const doneId = isDomain ? 'domain' : isPack ? 'pack' : main ? main.id : 'wa';
  const gross = items.reduce((a, x) => a + x.price, 0);
  async function applyCode() {
    setCmsg(''); const c = code.trim().toUpperCase(); if (!c) return;
    const { data, error } = await sb().rpc('najm_coupon_check', { p_code: c });
    if (error || !data) { setDisc(null); const m2 = error?.message || ''; setCmsg(m2.includes('EXPIRED') ? t('انتهت صلاحية هذا الكود.', 'This code has expired.') : m2.includes('USED_UP') ? t('استُنفدت استخدامات هذا الكود.', 'This code is used up.') : m2.includes('ALREADY') ? t('استخدمت هذا الكود من قبل.', 'You already used this code.') : t('الكود غير صحيح.', 'Invalid code.')); return; }
    setDisc({ code: c, percent: Number(data) }); if (method === 'card') setMethod(egpMethod);
  }
  const nameOf = (id: string) => { if (id === 'pack') return t('حزمة نجوم', 'Star pack'); if (id === 'domain') return t('نطاق خاص', 'Domain'); const x = PLANS.find((y) => y.id === id); return x ? t(x.ar, x.en) : id; };

  function pickPlan(id: string) { setErr(''); setPlan(id); }
  function toggleWa() { setErr(''); const next = !wa; setWa(next); if (!next && plan === 'none') setPlan('start'); }

  // Resolves true only when Paddle reports the payment as completed; closing the window resolves false.
  function payCard(): Promise<boolean> {
    setBusy(true);
    return new Promise<boolean>((done) => {
      paddleEvt.current = (e) => {
        if (e?.name === 'checkout.closed') { setBusy(false); done(false); }
        if (e?.name === 'checkout.completed') { setBusy(false); nextUrl.current = '/billing/done?plan=' + doneId + '&paid=card' + (main && wa ? '&wa=1' : ''); done(true); }
      };
      loadPaddle((e) => paddleEvt.current(e)).then((P) => {
        P.Checkout.open({ items: items.map((x) => ({ priceId: PADDLE_PRICES[x.id], quantity: 1 })), customer: me?.email ? { email: me.email } : undefined, customData: { uid: me!.id, plan: doneId },
          settings: { displayMode: 'overlay', theme: 'light', locale: lang === 'ar' ? 'ar' : 'en', allowLogout: false } });
      }).catch(() => { setBusy(false); setErr(t('تعذّر فتح صفحة الدفع. حاول مرة أخرى.', 'Could not open checkout. Try again.')); done(false); });
    });
  }
  // Paymob: the server prices the order and opens Paymob's hosted page; Najm is told the result by Paymob itself.
  async function payPaymob(): Promise<boolean> {
    setBusy(true);
    try {
      const r = await fetch('/api/billing/paymob', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ items: pmItems, coupon: disc?.code || null }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.url) {
        setErr(j.error === 'PRICE_CHANGED' ? t('تغيّر سعر هذا الطلب للتو. حدّث الصفحة لترى السعر الحالي.', 'The price just changed. Reload the page to see the current price.')
          : ['INVALID', 'EXPIRED', 'USED_UP', 'ALREADY'].includes(j.error) ? t('كود الخصم لم يعد صالحاً. أزله وحاول مرة أخرى.', 'The discount code is no longer valid. Remove it and try again.')
          : t('تعذّر فتح صفحة الدفع. حاول مرة أخرى بعد قليل.', 'Could not open checkout. Try again shortly.'));
        setBusy(false); return false;
      }
      nextUrl.current = j.url; setBusy(false); return true;
    } catch { setErr(t('تعذّر الاتصال. تحقق من الإنترنت وحاول مرة أخرى.', 'Connection failed. Check your internet and try again.')); setBusy(false); return false; }
  }
  // Resolves true only after the receipt is stored and the payment rows are saved.
  async function submit(file: File): Promise<boolean> {
    setBusy(true);
    const s = sb(); const { data: u } = await s.auth.getUser(); if (!u.user) { setBusy(false); return false; }
    const path = `${u.user.id}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.]/g, '_')}`;
    const up = await s.storage.from('najm-receipts').upload(path, file);
    if (up.error) { setErr(up.error.message); setBusy(false); return false; }
    // one payment row per item, so the plan and the add-on are each reviewed and activated on their own
    const { data: made, error } = await s.from('najm_payments').insert(items.map((x) => ({ user_id: u.user!.id, plan: x.id, amount_egp: off(x.price), method: m.id, reference: ref, receipt_path: path, months: x.id === 'pack' || x.id === 'wa' || x.id === 'domain' ? 1 : months, stars: x.id === 'pack' ? pk.stars : null, coupon: disc && !isDomain ? disc.code : null, ...(x.id === 'domain' ? { domain: dName, project_id: dProject } : {}) }))).select('id');
    setBusy(false);
    if (error) { setErr(/PRICE_CHANGED/.test(error.message) ? t('تغيّر سعر هذا الطلب للتو. حدّث الصفحة لترى السعر الحالي ثم أرسل الإيصال مرة أخرى.', 'The price of this order just changed. Reload the page to see the current price, then submit the receipt again.') : error.message); return false; }
    // invoice email + WhatsApp; the page does not wait for them
    if (made?.length) fetch('/api/billing/notify', { method: 'POST', headers: { 'content-type': 'application/json' }, keepalive: true, body: JSON.stringify({ kind: 'received', ids: made.map((r) => r.id) }) }).catch(() => {});
    nextUrl.current = '/billing/done?plan=' + doneId + (main && wa ? '&wa=1' : '') + (made?.length ? '&ids=' + made.map((r) => r.id).join(',') : '');
    return true;
  }
  // What the pay button runs. false = nothing was sent, so the button does not start.
  function pay(): false | Promise<boolean> {
    setErr(''); if (!me || !items.length || !eff.ready || sent) return false;
    if (isCard) return payCard();
    if (isPaymob) return payPaymob();
    if (!file) { setErr(t('ارفع صورة الإيصال أولاً.', 'Upload the receipt first.')); document.getElementById('ck-receipt')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return false; }
    return submit(file);
  }
  const statusLabel = (st: string) => ({ pending: t('قيد المراجعة', 'Pending'), approved: t('مفعّل', 'Approved'), rejected: t('مرفوض', 'Rejected') } as Record<string, string>)[st] || st;

  const payBtn = (
    <DepotOrderButton className="ck-pay-dp" mark="NAJM" stay disabled={!me || !items.length || !eff.ready}
      label={instant ? t('ادفع الآن', 'Pay now') : t('أرسل الإيصال', 'Submit receipt')}
      doneLabel={isPaymob ? t('صفحة الدفع جاهزة', 'Checkout ready') : isCard ? t('تم الدفع', 'Paid') : t('وصل الإيصال', 'Receipt sent')}
      runningLabel={instant ? t('جارٍ فتح صفحة الدفع', 'Opening checkout') : t('جارٍ إرسال الإيصال', 'Sending the receipt')}
      doneMessage={isPaymob ? t('ننقلك إلى صفحة الدفع الآمنة.', 'Taking you to the secure checkout.') : isCard ? t('تم الدفع. ننقلك إلى صفحة التأكيد.', 'Payment complete. Taking you to the confirmation.') : t('وصل الإيصال. ننقلك إلى صفحة التأكيد.', 'Receipt received. Taking you to the confirmation.')}
      onOrder={pay} onDone={() => { setSent(true); window.setTimeout(() => { const u = nextUrl.current; if (!u) return; if (/^https:\/\//.test(u)) window.location.assign(u); else router.push(u); }, 650); }} />
  );
  const periodTxt = isDomain ? t('سنة واحدة', 'One year') : isPack ? t('مرة واحدة', 'One-off') : year ? t('سنوي', 'Yearly') : t('شهري', 'Monthly');
  const orderCard = (
    <div className="ck-card" ref={cardBox} aria-hidden="true">
      <style dangerouslySetInnerHTML={{ __html: CARD_CSS }} />
      <WaterCard theme="najm" width={cardW} level={busy ? 0.9 : sent ? 0.62 : 0.42} bubbles={busy} success={sent}
        number={items.length ? fmt(total) + ' ' + unit : '—'}
        name={items.map((x) => (x.id === 'pack' ? x.credits.toLocaleString('en-US') + ' ' + t('نجمة', 'stars') : t(x.ar, x.en))).join(' + ') || '—'}
        expiry={periodTxt} cvc="" brand={t(m.ar, m.en)}
        logo={<><Star size={15} /><span>{t('نجم', 'Najm')}</span></>}
        labels={{ holder: t('الطلب', 'Order'), expires: t('المدة', 'Period') }} backNote="" />
    </div>
  );

  return (
    <>
      <Header minimal />
      <main className="ck">
        <div className="wrap">
          <header className="ck-top">
            <h1>{isDomain ? t('اطلب نطاقك الخاص', 'Order your domain') : isPack ? t('اشحن رصيدك من النجوم', 'Top up your stars') : t('اختر باقتك وأكمل الدفع', 'Choose your plan and pay')}</h1>
            <p className="muted">{isDomain ? t('ادفع بالتحويل وارفع الإيصال. بعد تأكيد الدفع نسجّل النطاق ونربطه بموقعك خلال 24 ساعة.', 'Pay by transfer and upload the receipt. After confirmation we register the domain and connect it within 24 hours.') : isPack ? t('حزمة تُضاف إلى رصيدك مرة واحدة، دون تغيير باقتك أو مدتها.', 'A one-off pack added to your balance, without changing your plan.') : t('اشتراك شهري أو سنوي تستطيع إيقافه متى شئت. مشاريعك تبقى محفوظة.', 'A monthly or yearly plan you can stop anytime. Your projects stay saved.')}</p>
            {!isDomain && <div className="ck-seg" role="tablist">
              <button type="button" role="tab" aria-selected={!isPack} className={!isPack ? 'on' : ''} onClick={() => { setErr(''); setMode('plan'); }}>{t('اشتراك', 'Subscription')}</button>
              <button type="button" role="tab" aria-selected={isPack} className={isPack ? 'on' : ''} onClick={() => { setErr(''); setMode('pack'); }}>{t('شحن نجوم', 'Star pack')}</button>
            </div>}
          </header>

          <div className="ck-grid">
            <div className="ck-main">
              {isPack && (
                <section className="ck-sec">
                  <div className="ck-h"><span className="ck-n">1</span><h2>{t('الحزمة', 'Pack')}</h2></div>
                  <div className="ck-list" role="radiogroup" aria-label={t('الحزمة', 'Pack')}>
                    {PACKS.map((x) => { const on = pack === x.id; return (
                      <div key={x.id} className={'ck-opt' + (on ? ' on' : '')}>
                        <button type="button" role="radio" aria-checked={on} className="ck-opt-head" onClick={() => { setErr(''); setPack(x.id); }}>
                          <Radio on={on} />
                          <span className="ck-opt-txt"><b><span dir="ltr">{x.stars.toLocaleString('en-US')}</span> {t('نجمة', 'stars')}</b><small>{t('تُضاف إلى رصيدك ولا تنتهي بانتهاء الشهر', 'Added to your balance; they do not expire monthly')}</small></span>
                          <span className="ck-opt-price"><b dir="ltr">{x.price.toLocaleString('en-US')}</b><small>{t('جنيه', 'EGP')}</small></span>
                        </button>
                      </div>); })}
                  </div>
                  {paid === false && <p className="ck-note">{t('شراء النجوم لا يغيّر باقتك. الباقة المجانية تبني تصميمك الأول وتنشره تجربةً لأيام محدودة، أما التعديل والنشر الدائم فيتطلبان باقة مدفوعة، فاختر اشتراكاً أولاً إن أردتهما.', 'Buying stars does not change your plan. The free plan builds your first design and publishes it as a trial for a limited number of days. Editing and permanent publishing need a paid plan, so pick a subscription first if you want them.')}</p>}
                </section>
              )}
              {isDomain && (
                <section className="ck-sec">
                  <div className="ck-h"><span className="ck-n">1</span><h2>{t('النطاق', 'Domain')}</h2></div>
                  <div className="ck-opt on"><div className="ck-opt-head" style={{ cursor: 'default' }}><span className="ck-opt-txt"><b dir="ltr">{dName}</b><small>{t('تسجيل لسنة كاملة مع ربطه بموقعك وشهادة الأمان. السعر نفسه عند التجديد.', 'One year registration, connected to your site with SSL. Same price on renewal.')}</small></span><span className="ck-amt" dir="ltr">{(dPrice || 0).toLocaleString('en-US')}</span></div></div>
                </section>
              )}
              {!isPack && !isDomain && (<>
              <section className="ck-sec">
                <div className="ck-h"><span className="ck-n">1</span><h2>{t('الباقة', 'Plan')}</h2>
                  <div className="ck-seg sm" role="tablist"><button type="button" className={!year ? 'on' : ''} onClick={() => setYear(false)}>{t('شهري', 'Monthly')}</button><button type="button" className={year ? 'on' : ''} onClick={() => { setYear(true); if (method === 'card') setMethod(egpMethod); }}>{t('سنوي', 'Yearly')} <em>{t('شهران مجاناً', '2 months free')}</em></button></div>
                </div>
                <div className="ck-list" role="radiogroup" aria-label={t('الباقة', 'Plan')}>
                  {MAIN.map((x) => {
                    const on = plan === x.id;
                    return (
                      <div key={x.id} className={'ck-opt' + (on ? ' on' : '')}>
                        <button type="button" role="radio" aria-checked={on} className="ck-opt-head" onClick={() => pickPlan(x.id)}>
                          <Radio on={on} />
                          <span className="ck-opt-txt">
                            <b>{t(x.ar, x.en)}{x.highlight && <em className="ck-tag">{t('الأكثر اختياراً', 'Most popular')}</em>}</b>
                            <small>{t(DESC[x.id]?.[0] || '', DESC[x.id]?.[1] || '')}</small>
                          </span>
                          <span className="ck-opt-price"><b dir="ltr">{(year ? x.price * ANNUAL_PAID_MONTHS : x.price).toLocaleString('en-US')}</b><small>{year ? t('جنيه سنوياً', 'EGP / yr') : t('جنيه شهرياً', 'EGP / mo')}</small></span>
                        </button>
                        {on && (
                          <ul className="ck-feats">
                            {(lang === 'ar' ? x.featuresAr : x.featuresEn).map((f) => <li key={f}><Check />{f}</li>)}
                          </ul>
                        )}
                      </div>
                    );
                  })}
                  {plan === 'none' && (
                    <div className="ck-opt on slim">
                      <button type="button" role="radio" aria-checked className="ck-opt-head" onClick={() => pickPlan('none')}>
                        <Radio on />
                        <span className="ck-opt-txt"><b>{t('الإضافة فقط', 'Add-on only')}</b><small>{t('دون تغيير باقتك الحالية', 'Keep your current plan as it is')}</small></span>
                      </button>
                    </div>
                  )}
                </div>
              </section>

              <section className="ck-sec">
                <div className="ck-h"><span className="ck-n">2</span><h2>{t('إضافة اختيارية', 'Optional add-on')}</h2></div>
                <div className={'ck-opt ck-addon' + (wa ? ' on' : '')}>
                  <button type="button" role="switch" aria-checked={wa} className="ck-opt-head" onClick={toggleWa}>
                    <span className={'ck-switch' + (wa ? ' on' : '')} aria-hidden="true"><i /></span>
                    <span className="ck-opt-txt">
                      <b>{t(WA.ar, WA.en)}</b>
                      <small>{t('تنبيه بكل طلب، وتعديل موقعك برسالة، وتصاميم إعلانية، كل ذلك من واتساب.', 'Order alerts, site edits by message and ad designs, all from WhatsApp.')}</small>
                    </span>
                    <span className="ck-opt-price"><b dir="ltr">+{WA.price.toLocaleString('en-US')}</b><small>{t('جنيه شهرياً', 'EGP / mo')}</small></span>
                  </button>
                  {wa && <ul className="ck-feats">{(lang === 'ar' ? WA.featuresAr : WA.featuresEn).slice(1).map((f) => <li key={f}><Check />{f}</li>)}</ul>}
                </div>
              </section>
              </>)}

              <section className="ck-sec">
                <div className="ck-h"><span className="ck-n">{isPack || isDomain ? 2 : 3}</span><h2>{t('طريقة الدفع', 'Payment method')}</h2></div>
                <div className="ck-methods" role="radiogroup" aria-label={t('طريقة الدفع', 'Payment method')}>
                  {methods.map((x) => (
                    <button key={x.id} type="button" role="radio" aria-checked={m.id === x.id} className={'ck-method' + (m.id === x.id ? ' on' : '')} onClick={() => { setErr(''); setMethod(x.id); }}>
                      <span className="ck-method-ico">{METHOD_ICON[x.id]}</span>
                      <span className="ck-opt-txt"><b>{t(x.ar, x.en)}</b><small>{t(METHOD_NOTE[x.id][0], METHOD_NOTE[x.id][1])}</small></span>
                      <Radio on={m.id === x.id} />
                    </button>
                  ))}
                </div>

                <div className="ck-detail">
                  {isPaymob ? (
                    <ul className="ck-notes">
                      <li><Check />{t('فيزا وماستركارد وميزة، والمحافظ الإلكترونية للدفع مرة واحدة', 'Visa, Mastercard, Meeza, and mobile wallets for one-off payments')}</li>
                      <li><Check />{t('تُفعَّل فور نجاح الدفع، دون رفع إيصال أو انتظار مراجعة', 'Activated the moment payment succeeds, no receipt or review')}</li>
                      <li><Check />{renews ? t('يتجدد كل 30 يوماً من بطاقتك، وتلغي التجديد من حسابك في أي وقت', 'Renews every 30 days from your card; stop it from your account anytime') : t('دفعة واحدة دون تجديد تلقائي', 'A one-off payment, no automatic renewal')}</li>
                      <li><Check />{t('الدفع بالجنيه عبر Paymob، ولا تمر بيانات بطاقتك على خوادم نجم', 'Paid in EGP through Paymob; your card never touches Najm servers')}</li>
                    </ul>
                  ) : isCard ? (
                    <ul className="ck-notes">
                      <li><Check />{t('فيزا وماستركارد وPayPal وApple Pay وGoogle Pay', 'Visa, Mastercard, PayPal, Apple Pay, Google Pay')}</li>
                      <li><Check />{t('تُفعَّل الباقة فور نجاح الدفع، دون انتظار مراجعة', 'Activated the moment payment succeeds, no review')}</li>
                      <li><Check />{t('يتجدد كل 30 يوماً، وتلغيه من حسابك في أي وقت', 'Renews every 30 days; cancel from your account anytime')}</li>
                      <li><Check />{t('الدفع عبر Paddle بالدولار، ولا تمر بيانات بطاقتك على خوادم نجم. قد تُضاف ضريبة حسب بلدك.', 'Paid in USD through Paddle; your card never touches Najm servers. Tax may apply by country.')}</li>
                    </ul>
                  ) : (<>
                    <p className="ck-step"><b>{t('أولاً:', 'First:')}</b> {t('حوّل', 'send')} <strong dir="ltr">{fmt(total)}</strong> {unit} {t('إلى البيانات التالية.', 'to the details below.')}</p>
                    {m.hint ? (
                      <div className={'pf' + (m.id === 'instapay' ? ' with-qr' : '')}>
                        {m.id === 'instapay' && <div className="pf-qr"><img src="/pay/instapay-qr.jpg" alt="InstaPay QR" /><small className="muted">{t('امسح الرمز من تطبيق إنستاباي', 'Scan in the InstaPay app')}</small></div>}
                        <div className="pf-rows">
                          {parseFields(m.hint, m.id, t).map((f) => <CopyRow key={f.label + f.value} f={f} t={t} />)}
                          {m.id === 'instapay' && <a className="ck-open" href="https://ipn.eg/S/jalal1032/instapay/3QQSSB" target="_blank" rel="noopener">{t('افتح تطبيق إنستاباي', 'Open the InstaPay app')}</a>}
                        </div>
                      </div>
                    ) : (
                      <p className="muted">{t('لتفاصيل التحويل، راسل الدعم وسنرسل لك البيانات.', 'Message support for transfer details.')} <button type="button" className="ck-link" style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', font: 'inherit' }} onClick={() => window.dispatchEvent(new Event('najm-support'))}>{t('محادثة الدعم', 'Support chat')}</button></p>
                    )}
                    <p className="ck-step" id="ck-receipt"><b>{t('ثانياً:', 'Then:')}</b> {t('ارفع صورة الإيصال. لقطة شاشة من التطبيق تكفي.', 'upload the receipt. A screenshot is enough.')}</p>
                    <label className={'ck-drop' + (file ? ' has' : '')}>
                      <input type="file" accept="image/*,application/pdf,.heic" hidden onChange={(e) => { setErr(''); setFile(e.target.files?.[0] || null); }} />
                      <span className="ck-drop-ico">{file ? <Check /> : <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 16V4M7 9l5-5 5 5M4 20h16" /></svg>}</span>
                      <span className="ck-opt-txt"><b>{file ? file.name : t('اختر صورة الإيصال', 'Choose the receipt')}</b><small>{file ? t('اضغط لتغيير الملف', 'Click to change') : t('صورة أو ملف PDF', 'Image or PDF')}</small></span>
                    </label>
                    <label className="field ck-ref">{t('رقم العملية أو الرقم الذي حوّلت منه (اختياري)', 'Transaction ID or sender number (optional)')}<input className="input" dir="ltr" value={ref} onChange={(e) => setRef(e.target.value)} /></label>
                  </>)}
                </div>
              </section>
            </div>

            <aside className="ck-sum">
              {orderCard}
              <h2>{t('ملخص الطلب', 'Order summary')}</h2>
              <ul className="ck-lines">
                {items.map((x) => (
                  <li key={x.id}>
                    <span><b dir="auto">{x.id === 'wa' || x.id === 'pack' || x.id === 'domain' ? t(x.ar, x.en) : t('باقة ' + x.ar, x.en + ' plan')}</b><small>{x.id === 'domain' ? t('نطاق خاص لسنة', 'Domain, one year') : x.id === 'wa' ? t(`${WA_ADDON.msgs} رسالة و${WA_ADDON.designs} تصميماً شهرياً`, `${WA_ADDON.msgs} messages, ${WA_ADDON.designs} designs / month`) : <><Star size={11} color="currentColor" /> {x.credits.toLocaleString('en-US')} {x.id === 'pack' ? t('نجمة تُضاف مرة واحدة', 'stars, added once') : year ? t('نجمة للسنة', 'stars for the year') : t('نجمة شهرياً', 'stars / month')}</>}</small></span>
                    <span className="ck-amt" dir="ltr">{usd ? fmt(priceOf(x)) : fmt(x.price)}</span>
                    {x.id === 'wa' && <button type="button" className="ck-x" onClick={toggleWa} aria-label={t('إزالة الإضافة', 'Remove add-on')}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg></button>}
                  </li>
                ))}
              </ul>
              {!isPack && <div className="ck-meta"><span>{t('المدة', 'Period')}</span><b>{isDomain ? t('سنة واحدة', 'One year') : year ? t('12 شهراً', '12 months') : t('30 يوماً', '30 days')}</b></div>}
              {!isCard && !isDomain && (disc ? (
                <div className="ck-meta ck-disc"><span>{t('خصم', 'Discount')} <span dir="ltr">{disc.code}</span> ({disc.percent}%)</span><b dir="ltr">-{fmt(gross - total)}</b><button type="button" className="ck-x" onClick={() => { setDisc(null); setCode(''); }} aria-label={t('إزالة الكود', 'Remove code')}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg></button></div>
              ) : (
                <form className="ck-code" onSubmit={(e) => { e.preventDefault(); applyCode(); }}><input className="input" dir="ltr" value={code} onChange={(e) => { setCode(e.target.value); setCmsg(''); }} placeholder={t('كود الخصم', 'Discount code')} /><button type="submit" disabled={!code.trim()}>{t('تطبيق', 'Apply')}</button></form>
              ))}
              {cmsg && <p className="ck-code-msg">{cmsg}</p>}
              <div className="ck-meta"><span>{t('طريقة الدفع', 'Method')}</span><b>{t(m.ar, m.en)}</b></div>
              <div className="ck-total"><span>{t('الإجمالي', 'Total')}</span><b><span dir="ltr">{fmt(total)}</span> <small>{unit}</small></b></div>
              {err && <div className="ck-err" role="alert">{err}</div>}
              {payBtn}
              <p className="ck-safe">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="4" y="10" width="16" height="11" rx="2.5" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></svg>
                {isPaymob ? t('دفع آمن عبر Paymob. يُفعَّل طلبك فور نجاح الدفع.', 'Secure payment by Paymob. Activated as soon as payment succeeds.') : isCard ? t('دفع آمن عبر Paddle. تُفعَّل الباقة فور نجاح الدفع.', 'Secure payment by Paddle. Activated as soon as payment succeeds.') : t('نراجع التحويل ونفعّل طلبك خلال ساعة في أوقات العمل، ويصلك إشعار في حسابك.', 'We verify the transfer and activate within an hour in working hours, with a notice in your account.')}
              </p>
              <p className="ck-legal">{t('بإتمام الدفع توافق على', 'By paying you agree to the')} <Link href="/terms">{t('شروط الاستخدام', 'Terms of use')}</Link> {t('و', 'and')} <Link href="/refund">{t('سياسة الاسترداد', 'Refund policy')}</Link>. {isDomain ? t('يُعاد المبلغ كاملاً إن تعذّر تسجيل النطاق. بعد تسجيله باسمك لا يُسترد ثمنه.', 'Refunded in full if the domain cannot be registered. Once registered in your name it is not refundable.') : t('يمكنك استرداد المبلغ خلال 14 يوماً.', 'Refunds are available within 14 days.')}</p>
            </aside>
          </div>

          <section className="ck-faq">
            <h2>{t('أسئلة شائعة', 'Common questions')}</h2>
            {[[t('ما هي النجوم؟', 'What is a star?'), t('النجوم رصيدك في نجم. يُخصم كل بناء أو تعديل حسب حجمه الفعلي والنموذج المستخدم، وتظهر الكلفة أثناء العمل.', 'Stars are your balance. Each build or edit is charged by its actual size and the model used, and you see the cost as you work.')],
              [t('ماذا يحدث إذا أوقفت الاشتراك؟', 'What if I stop?'), t('تبقى مشاريعك وبياناتك محفوظة وتعود إلى الباقة المجانية. بعد 90 يوماً تُؤرشف المشاريع، وتعود فور التجديد.', 'Your projects and data stay safe and you return to the free plan. After 90 days projects are archived and come back when you renew.')],
              [t('هل يمكنني تغيير الباقة؟', 'Can I switch plans?'), t('نعم، في أي وقت. اختر الباقة الجديدة من هذه الصفحة وأكمل الدفع.', 'Anytime. Pick the new plan on this page and pay.')]].map(([qq, a]) => (
              <details key={qq}><summary>{qq}</summary><p className="muted">{a}</p></details>
            ))}
          </section>

          {history.length > 0 && (
            <section className="ck-hist">
              <h2>{t('دفعاتك السابقة', 'Your payments')}</h2>
              <div className="ck-hist-box">
                {history.map((h) => (
                  <div key={h.id} className="ck-hist-row">
                    <b>{nameOf(h.plan)}</b>
                    <span dir="ltr">{payAmount(h)}</span>
                    <span className={'st st-' + h.status}>{statusLabel(h.status)}</span>
                    <span className="muted">{new Date(h.created_at).toLocaleDateString('en-GB')}</span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        <div className="ck-bar">
          <div><small>{t('الإجمالي', 'Total')}</small><b><span dir="ltr">{fmt(total)}</span> <small>{unit}</small></b></div>
          {payBtn}
        </div>
      </main>
    </>
  );
}
