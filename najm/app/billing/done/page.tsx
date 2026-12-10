'use client';
import { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Header } from '@/components/Header';
import { useUI } from '@/components/providers';
import { Star } from '@/components/Logo';
import { PLANS, WA_ADDON } from '@/lib/plans';
import { WHATSAPP } from '@/lib/env';

function Done() {
  const { t } = useUI(); const sp = useSearchParams();
  const id = sp.get('plan') || 'start';
  const p = id === 'wa' ? { ar: WA_ADDON.ar, en: WA_ADDON.en, price: WA_ADDON.price } : PLANS.find((x) => x.id === id) || PLANS[1];
  const card = sp.get('paid') === 'card';
  const both = sp.get('wa') === '1' && id !== 'wa';
  const nameAr = p.ar + (both ? ' مع ' + WA_ADDON.ar : ''); const nameEn = p.en + (both ? ' + ' + WA_ADDON.en : ''); const sum = p.price + (both ? WA_ADDON.price : 0);
  const steps = card ? [
    { ar: 'نجح الدفع', en: 'Payment succeeded', done: true },
    { ar: 'تُضاف النجوم وتُفعَّل الباقة تلقائياً خلال ثوانٍ', en: 'Stars and plan activate automatically within seconds', done: true },
    { ar: 'يتجدد الاشتراك كل 30 يوماً، ويمكنك إلغاؤه من حسابك', en: 'Renews every 30 days; cancel from your account', done: false },
  ] : [
    { ar: 'استلمنا إيصالك', en: 'Receipt received', done: true },
    { ar: 'يراجع فريق بلانت التحويل', en: 'Planet team reviews the transfer', done: false },
    { ar: 'تُفعَّل باقتك ويصلك تأكيد عبر واتساب', en: 'Plan activated, confirmation on WhatsApp', done: false },
  ];
  return (
    <>
      <Header minimal />
      <main className="wrap done-page">
        <div className="card done-card">
          <div className="done-ico"><svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M20 6L9 17l-5-5" /></svg></div>
          <span className="eyebrow">{card ? t('تم الدفع', 'Paid') : t('تم الإرسال', 'Sent')}</span>
          <h1>{card ? t('شكراً لك، تم تفعيل اشتراكك', 'Thanks! Your subscription is active') : t('شكراً لك، استلمنا إيصالك', 'Thanks! We got your receipt')}</h1>
          {card ? <p className="muted">{t(`باقة ${nameAr}. إن لم يظهر رصيدك الجديد فوراً، حدّث الصفحة بعد دقيقة.`, `${nameEn} plan. If your new balance is not visible yet, refresh in a minute.`)}</p> : <p className="muted">{t(`باقة ${nameAr}، ${sum.toLocaleString('en-US')} جنيه. يتم التفعيل عادةً خلال ساعة في أوقات العمل.`, `${nameEn} plan, ${sum.toLocaleString('en-US')} EGP. Activation usually within an hour during working hours.`)}</p>}
          <ol className="done-steps">{steps.map((s, i) => <li key={i} className={s.done ? 'on' : ''}><span>{s.done ? <Star size={12} color="#1A0B3D" /> : i + 1}</span>{t(s.ar, s.en)}</li>)}</ol>
          <div className="done-actions">
            <Link href="/dashboard" className="btn btn-mint">{t('العودة إلى مشاريعي', 'Back to my projects')}</Link>
            <Link href="/billing" className="btn btn-ghost">{t('عرض حالة الدفعة', 'Payment status')}</Link>
            <a className="btn btn-ghost" target="_blank" href={`https://wa.me/${WHATSAPP}?text=${encodeURIComponent('مرحباً، أرسلت إيصال الاشتراك في باقة ' + nameAr + ' على نجم')}`}>{t('تواصل معنا عبر واتساب', 'Ping us on WhatsApp')}</a>
          </div>
        </div>
      </main>
    </>
  );
}
export default function P() { return <Suspense><Done /></Suspense>; }
