'use client';
import type React from 'react';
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
import { Star } from '@/components/Logo';

const DESC: Record<string, [string, string]> = {
  start: ['لأول موقع لمشروعك، بدومينك الخاص', 'Your first site, on your own domain'],
  pro: ['لأكتر من مشروع، مع تنزيل الكود', 'Several projects, full code download'],
  business: ['للشركات: فريق ذكي وتقارير ومدير حساب', 'For companies: AI team, reports, account manager'],
};
const Check = () => <svg width="13" height="13" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 6.4 4.8 9 10 3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>;
const METHOD_ICON: Record<string, React.ReactNode> = {
  instapay: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M13 2L4 14h7l-1 8 9-12h-7z" /></svg>,
  vodafone: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="6" y="2" width="12" height="20" rx="3" /><path d="M11 18h2" /></svg>,
  bank: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 10l9-6 9 6M5 10v8M9 10v8M15 10v8M19 10v8M3 21h18" /></svg>,
};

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
          <h1>{t('ابنِ أكتر، ', 'Build more, ')}<span>{t('وادفع بالجنيه', 'pay in EGP')}</span></h1>
          <p className="muted">{t('اختار الباقة اللي بتناسبك، حوّل بانستاباي أو فودافون كاش أو بنكي، وارفع الإيصال. بنفعّلك خلال وقت قصير.', 'Pick a plan, pay by InstaPay, Vodafone Cash or bank, upload the receipt. We activate you shortly.')}</p>
          <div className="pay-trust">
            <span><Check /> {t('بدون فيزا', 'No card needed')}</span>
            <span><Check /> {t('تفعيل خلال ساعة بأوقات العمل', 'Activated within an hour')}</span>
            <span><Check /> {t('بتلغي وقت ما بدك', 'Cancel anytime')}</span>
            <span><Check /> {t('دعم بشري على الواتساب', 'Human support on WhatsApp')}</span>
          </div>
        </section>

        <section className="wrap pay-plans">
          {PLANS.filter((x) => x.price > 0 && x.id !== 'wa').map((x) => {
            const hot = 'highlight' in x && x.highlight; const on = plan === x.id;
            return (
              <div key={x.id} className={'pay-frame' + (on ? ' on' : '')}>
                {on && <><i className="c tl" /><i className="c tr" /><i className="c bl" /><i className="c br" /></>}
                <article className={'pay-plan' + (hot ? ' hot' : '')} onClick={() => setPlan(x.id)}>
                  <div className="pp-name">{t(x.ar, x.en)}{hot && <span className="pp-badge">{t('الأكثر طلباً', 'Most popular')}</span>}</div>
                  <p className="pp-desc">{t(DESC[x.id]?.[0] || '', DESC[x.id]?.[1] || '')}</p>
                  <div className="pp-price">{x.price.toLocaleString('en-US')}<small>{t('جنيه / شهر', 'EGP / mo')}</small></div>
                  <div className="pp-credits"><Star size={12} color="currentColor" /> {x.credits.toLocaleString('en-US')} {t('كريدت كل شهر', 'credits every month')}</div>
                  <ul className="pp-feats">{(lang === 'ar' ? x.featuresAr : x.featuresEn).slice(1).map((f) => <li key={f}><Check />{f}</li>)}</ul>
                  <button type="button" className="pp-btn" onClick={(e) => { e.stopPropagation(); setPlan(x.id); document.getElementById('checkout')?.scrollIntoView({ behavior: 'smooth' }); }}>
                    {on ? <><Check /> {t('مختارة، كمّل للدفع', 'Selected, continue')}</> : t('اختار ' + x.ar, 'Choose ' + x.en)}
                  </button>
                </article>
              </div>
            );
          })}
        </section>

        {PLANS.filter((x) => x.id === 'wa').map((x) => (
          <section key={x.id} className="wrap">
            <article className={'pay-wa' + (plan === 'wa' ? ' on' : '')} onClick={() => setPlan('wa')}>
              <div className="pw-copy">
                <span className="pp-badge">{t('إضافة على أي باقة', 'Add-on for any plan')}</span>
                <h2>{t(x.ar, x.en)}</h2>
                <p className="muted">{t('فريقك الذكي ساكن بواتسابك: بيبلغك بكل طلب، بيعدّل موقعك برسالة أو فويس، وبيصمملك إعلانات.', 'Your AI team lives in WhatsApp: alerts for every order, site edits by text or voice, ad designs.')}</p>
                <ul className="pp-feats two">{(lang === 'ar' ? x.featuresAr : x.featuresEn).slice(1).map((f) => <li key={f}><Check />{f}</li>)}</ul>
              </div>
              <div className="pw-side">
                <div className="pp-price">{x.price.toLocaleString('en-US')}<small>{t('جنيه / شهر', 'EGP / mo')}</small></div>
                <button type="button" className="pp-btn" onClick={(e) => { e.stopPropagation(); setPlan('wa'); document.getElementById('checkout')?.scrollIntoView({ behavior: 'smooth' }); }}>{plan === 'wa' ? t('مختارة، كمّل للدفع', 'Selected, continue') : t('أضف الفريق', 'Add the team')}</button>
                <div className="pw-chat">
                  <div className="b in"><b>{t('ثريا', 'Thuraya')}:</b> {t('طلب جديد 3 وجبات، 640 جنيه', 'New order, 3 meals, 640 EGP')}</div>
                  <div className="b out">{t('غيّر صورة الهيرو لصورة المشاوي', 'Change the hero photo to the grill')}</div>
                  <div className="b in"><b>{t('نجم', 'Najm')}:</b> {t('تم، الموقع اتحدّث', 'Done, site updated')}</div>
                </div>
              </div>
            </article>
          </section>
        ))}

        <section id="checkout" className="wrap pay-checkout">
          <div className="pc-main">
            <div className="card pc-step">
              <div className="pc-num">1</div>
              <div className="pc-body">
                <h3>{t('اختار طريقة الدفع وحوّل', 'Choose a method and pay')}</h3>
                <div className="pc-methods">{METHODS.map((x) => (
                  <button key={x.id} className={'pc-method' + (method === x.id ? ' on' : '')} onClick={() => setMethod(x.id)}>
                    {METHOD_ICON[x.id]}<span>{t(x.ar, x.en)}</span>
                  </button>))}
                </div>
                <div className="pc-detail">
                  {m.id === 'instapay' && m.hint ? (
                    <div className="pc-insta">
                      <img src="/pay/instapay-qr.jpg" alt="InstaPay QR" />
                      <div>
                        <span className="muted">{t('حوّل على', 'Send to')}</span>
                        <p dir="ltr" className="pc-big">{m.hint}</p>
                        {process.env.NEXT_PUBLIC_PAY_INSTAPAY_LINK && <a className="btn btn-mint sm" href={process.env.NEXT_PUBLIC_PAY_INSTAPAY_LINK} target="_blank">{t('افتح انستاباي', 'Open InstaPay')}</a>}
                        <span className="muted" style={{ fontSize: 13 }}>{t('امسح الكود من تطبيق انستاباي أو افتح الرابط من موبايلك.', 'Scan in the InstaPay app or open the link on your phone.')}</span>
                      </div>
                    </div>
                  ) : m.hint ? <p dir="auto" className="pc-big" style={{ whiteSpace: 'pre-line' }}>{m.hint}</p>
                    : <p className="muted">{t('لتفاصيل التحويل كلّمنا على الواتساب وبنبعتلك الرقم فوراً.', 'Message us on WhatsApp for transfer details.')} <a style={{ color: 'var(--mint)' }} target="_blank" href={`https://wa.me/${WHATSAPP}?text=${encodeURIComponent('مرحبا، بدي أشترك بباقة ' + p.ar + ' في نجم عن طريق ' + m.ar)}`}>WhatsApp</a></p>}
                </div>
              </div>
            </div>
            <div className="card pc-step">
              <div className="pc-num">2</div>
              <div className="pc-body">
                <h3>{t('ارفع الإيصال', 'Upload the receipt')}</h3>
                <label className={'pc-drop' + (file ? ' has' : '')}>
                  <input type="file" accept="image/*,application/pdf,.heic" hidden onChange={(e) => setFile(e.target.files?.[0] || null)} />
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 16V4M7 9l5-5 5 5M4 20h16" /></svg>
                  <b>{file ? file.name : t('اضغط لاختيار صورة الإيصال', 'Click to choose the receipt')}</b>
                  <span className="muted">{file ? t('اضغط للتغيير', 'Click to change') : t('صورة أو PDF أو سكرين شوت', 'Image, PDF or screenshot')}</span>
                </label>
                <label className="field">{t('رقم العملية أو الرقم اللي حوّلت منه (اختياري)', 'Transaction ID or sender number (optional)')}<input className="input" dir="ltr" value={ref} onChange={(e) => setRef(e.target.value)} /></label>
              </div>
            </div>
          </div>
          <aside className="pc-summary card">
            <span className="eyebrow">{t('ملخص الطلب', 'Order summary')}</span>
            <h3>{t(p.ar, p.en)}</h3>
            <div className="ps-row"><span className="muted">{isWa ? t('رسائل شهرياً', 'Messages / month') : t('الكريدت شهرياً', 'Credits / month')}</span><b>{isWa ? WA_ADDON.msgs : credits.toLocaleString('en-US')}</b></div>
            <div className="ps-row"><span className="muted">{t('المدة', 'Period')}</span><b>{t('30 يوم', '30 days')}</b></div>
            <div className="ps-row"><span className="muted">{t('طريقة الدفع', 'Method')}</span><b>{t(m.ar, m.en)}</b></div>
            <div className="ps-total"><span>{t('الإجمالي', 'Total')}</span><b>{p.price.toLocaleString('en-US')} <small>{t('جنيه', 'EGP')}</small></b></div>
            {err && <div className="err">{err}</div>}{msg && <div className="ok">{msg}</div>}
            <button className="btn btn-mint" style={{ width: '100%' }} onClick={submit} disabled={busy}>{busy ? t('عم يرفع…', 'Uploading…') : t('ابعت الإيصال', 'Submit receipt')}</button>
            <p className="muted" style={{ fontSize: 12.5 }}>{t('بنراجع التحويل ونفعّل باقتك، وبيوصلك تأكيد على الواتساب.', 'We verify and activate, confirmation on WhatsApp.')}</p>
          </aside>
        </section>

        <section className="wrap pay-faq">
          {[[t('شو هو الكريدت؟', 'What is a credit?'), t('كل بناء أو تعديل بيصرف كريدت حسب الموديل: السريع 350، Gemini وClaude 1,300، ChatGPT 3,000.', 'Each build or edit uses credits by model: Fast 350, Gemini/Claude 1,300, ChatGPT 3,000.')],
            [t('شو بيصير إذا وقفت الاشتراك؟', 'What if I stop?'), t('موقعك وداتاك بيضلوا محفوظين. بترجع للمجاني، وبعد 90 يوم بنأرشف المشاريع وبترجع فوراً لما تجدد.', 'Your site and data stay safe. You drop to free; after 90 days projects are archived and come back when you renew.')],
            [t('بقدر أغيّر الباقة؟', 'Can I switch plans?'), t('أكيد، بأي وقت. حوّل فرق الباقة الجديدة وارفع الإيصال.', 'Anytime. Pay for the new plan and upload the receipt.')]].map(([q, a]) => (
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
