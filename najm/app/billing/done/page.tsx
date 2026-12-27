'use client';
import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Header } from '@/components/Header';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import { usePlans } from '@/components/usePlans';

type Row = { id: string; plan: string; amount_egp: number; method: string; status: string; created_at: string };
type State = 'pending' | 'approved' | 'rejected';
const UUID = /^[0-9a-f-]{36}$/i;
const Tick = () => <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg>;
const Cross = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>;

function Done() {
  const { t } = useUI(); const sp = useSearchParams();
  const { PLANS, WA_ADDON } = usePlans();
  const id = sp.get('plan') || 'start';
  const p = id === 'wa' ? { ar: WA_ADDON.ar, en: WA_ADDON.en, price: WA_ADDON.price } : id === 'pack' ? { ar: 'حزمة النجوم', en: 'Star pack', price: 0 } : id === 'domain' ? { ar: 'النطاق الخاص', en: 'Domain', price: 0 } : PLANS.find((x) => x.id === id) || PLANS[1];
  const paymob = sp.get('paid') === 'paymob';
  const card = sp.get('paid') === 'card' || paymob;
  // Paymob sends the customer back here with its own result; a declined card shows as such (the rows stay unpaid)
  const declined = paymob && sp.get('success') === 'false';
  const both = sp.get('wa') === '1' && id !== 'wa';
  const nameAr = (id === 'wa' || id === 'pack' || id === 'domain' ? '' : 'باقة ') + p.ar + (both ? ' مع ' + WA_ADDON.ar : ''); const nameEn = p.en + (both ? ' + ' + WA_ADDON.en : '');
  const ids = (sp.get('ids') || '').split(',').filter((x) => UUID.test(x)).slice(0, 4);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [at, setAt] = useState<Date | null>(null);
  const stop = useRef(false);

  // The page follows the real payment rows: it re-reads them every few seconds until the review is over.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      try {
        const s = sb(); const { data: u } = await s.auth.getUser();
        if (u.user) {
          let q = s.from('najm_payments').select('id,plan,amount_egp,method,status,created_at').eq('user_id', u.user.id);
          q = ids.length ? q.in('id', ids) : q.gte('created_at', new Date(Date.now() - 30 * 60_000).toISOString())[card ? 'eq' : 'neq']('method', 'paddle');
          const { data } = await q.order('created_at', { ascending: false }).limit(4);
          if (data) { setRows(data as Row[]); setAt(new Date()); if (data.length && data.every((r) => r.status !== 'pending')) stop.current = true; }
        }
      } catch { /* keep the last known state and try again */ }
      if (!stop.current && !declined) timer = setTimeout(load, 5000);
    };
    load();
    const onVis = () => { if (!document.hidden && !stop.current) { clearTimeout(timer); load(); } };
    document.addEventListener('visibilitychange', onVis);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', onVis); };
  }, []); // eslint-disable-line

  const found = !!rows?.length;
  const state: State = !found ? 'pending' : rows!.some((r) => r.status === 'rejected') ? 'rejected' : rows!.every((r) => r.status === 'approved') ? 'approved' : 'pending';
  const total = found ? rows!.reduce((a, r) => a + r.amount_egp, 0) : p.price + (both ? WA_ADDON.price : 0);
  // card: step 2 = "activation" (the row appears when Paddle confirms); manual: step 2 = review
  const cardActive = card && found && (!paymob || rows!.every((r) => r.status === 'approved'));

  type Step = { title: string; note: string; st: 'done' | 'now' | 'wait' | 'fail' };
  const steps: Step[] = card ? [
    { title: t('نجح الدفع', 'Payment succeeded'), note: paymob ? t('أكّد Paymob العملية.', 'Paymob confirmed the charge.') : t('أكّد Paddle العملية.', 'Paddle confirmed the charge.'), st: 'done' },
    { title: t('تفعيل الباقة وإضافة النجوم', 'Activating plan and stars'), note: cardActive ? t('فُعّلت الباقة وأُضيف رصيدك.', 'Plan active and balance added.') : t('جارٍ التفعيل الآن، يستغرق ثوانيَ.', 'Activating now, takes a few seconds.'), st: cardActive ? 'done' : 'now' },
    { title: t('التجديد التلقائي', 'Automatic renewal'), note: paymob ? t('الباقة الشهرية وحدها تتجدد كل 30 يوماً من بطاقتك، وتلغي التجديد من حسابك في أي وقت.', 'A monthly plan on its own renews every 30 days from your card; stop it from your account anytime.') : t('يتجدد كل 30 يوماً، وتلغيه من حسابك في أي وقت.', 'Renews every 30 days; cancel from your account anytime.'), st: cardActive ? 'done' : 'wait' },
  ] : [
    { title: t('استلمنا إيصالك', 'Receipt received'), note: t('وصلنا الإيصال وسُجّل طلبك.', 'We have your receipt and your order is logged.'), st: 'done' },
    { title: t('مراجعة التحويل', 'Transfer review'), note: state === 'approved' ? t('تأكدنا من وصول المبلغ.', 'We confirmed the amount arrived.') : state === 'rejected' ? t('لم نجد التحويل في حسابنا.', 'We could not find the transfer.') : t('يراجع فريق بلانت التحويل الآن. عادةً خلال ساعة في أوقات العمل.', 'The Planet team is reviewing it now, usually within an hour in working hours.'), st: state === 'approved' ? 'done' : state === 'rejected' ? 'fail' : 'now' },
    id === 'domain' ? { title: t('تسجيل النطاق وربطه', 'Domain registration'), note: state === 'approved' ? t('تأكد الدفع. يُسجَّل النطاق ويُربط بموقعك خلال 24 ساعة، ويصلك إشعار عند اكتماله.', 'Payment confirmed. The domain is registered and connected within 24 hours; you get a notice when done.') : t('يبدأ التسجيل فور انتهاء المراجعة.', 'Starts right after the review.'), st: state === 'approved' ? 'now' : 'wait' } :
    { title: t('تفعيل الباقة', 'Plan activation'), note: state === 'approved' ? t('فُعّلت باقتك وأُضيف رصيدك.', 'Your plan is active and your balance is added.') : t('تُفعَّل فور انتهاء المراجعة، ويصلك إشعار في حسابك وعلى بريدك.', 'Activated right after the review, with a notice in your account and by email.'), st: state === 'approved' ? 'done' : 'wait' },
  ];
  const ok = card ? cardActive : state === 'approved';
  const bad = declined || (!card && state === 'rejected');
  const title = declined ? t('لم يكتمل الدفع', 'The payment did not go through') : bad ? t('تعذّر تأكيد التحويل', 'We could not confirm the transfer') : ok && id === 'domain' ? t('تأكد دفع النطاق', 'Domain payment confirmed') : ok ? t('تم تفعيل اشتراكك', 'Your subscription is active') : card ? t('تم الدفع، جارٍ التفعيل', 'Paid, activating now') : t('استلمنا إيصالك', 'We got your receipt');
  const sub = declined ? t('لم يُخصم أي مبلغ. يمكنك المحاولة مرة أخرى ببطاقة أخرى أو بطريقة دفع مختلفة.', 'Nothing was charged. You can try again with another card or another method.') : bad ? t('لم يُفعَّل الاشتراك. أرسل إيصالاً أوضح أو رقم العملية، أو تواصل معنا.', 'The plan was not activated. Send a clearer receipt or the transaction number, or contact us.')
    : ok && id === 'domain' ? t('نسجّل نطاقك الآن ونربطه بموقعك. يصلك إشعار داخل المنصة عند اكتماله.', 'We are registering your domain and connecting it. You will get an in-app notice when done.')
    : ok ? t(`${nameAr} مفعّلة الآن، ورصيدك الجديد في حسابك.`, `${nameEn} is active and your new balance is in your account.`)
    : t(`${nameAr}، ${card ? '' : total.toLocaleString('en-US') + ' جنيه. '}هذه الصفحة تتحدّث تلقائياً، ولا حاجة لإعادة تحميلها.`, `${nameEn}${card ? '' : ', ' + total.toLocaleString('en-US') + ' EGP'}. This page updates on its own; no need to reload.`);

  return (
    <>
      <Header minimal />
      <main className="wrap dn">
        <div className="dn-card">
          <div className={'dn-ico' + (ok ? ' ok' : bad ? ' bad' : ' wait')}>{ok ? <Tick /> : bad ? <Cross /> : <i />}</div>
          <h1>{title}</h1>
          <p className="muted">{sub}</p>
          <ol className="dn-steps">
            {steps.map((s, i) => (
              <li key={i} className={s.st}>
                <span className="dn-dot">{s.st === 'done' ? <Tick /> : s.st === 'fail' ? <Cross /> : s.st === 'now' ? <i /> : i + 1}</span>
                <div><b>{s.title}</b><small>{s.note}</small></div>
              </li>
            ))}
          </ol>
          {!ok && !bad && at && <p className="dn-live"><i />{t('آخر تحديث للحالة', 'Status last checked')} <span dir="ltr">{at.toLocaleTimeString('en-GB')}</span></p>}
          <div className="dn-actions">
            {bad ? <Link href="/billing" className="dn-btn">{t('إعادة إرسال الإيصال', 'Send the receipt again')}</Link> : <Link href="/dashboard" className="dn-btn">{ok ? t('افتح مشاريعي', 'Open my projects') : t('العودة إلى مشاريعي', 'Back to my projects')}</Link>}
            <button type="button" className="dn-btn ghost" onClick={() => window.dispatchEvent(new Event('najm-support'))}>{t('تواصل مع الدعم', 'Contact support')}</button>
          </div>
        </div>
      </main>
    </>
  );
}
export default function P() { return <Suspense><Done /></Suspense>; }
