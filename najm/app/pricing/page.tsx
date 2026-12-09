'use client';
import Link from 'next/link';
import { Check, Star as StarIcon } from 'lucide-react';
import { SiteHeader, SiteFooter, PageHead } from '@/components/SiteChrome';
import { useUI } from '@/components/providers';
import { PLANS, DFY_PRICE, WA_ADDON } from '@/lib/plans';
import { MODELS, creditsFor } from '@/lib/models';
import { WHATSAPP } from '@/lib/env';

export default function Pricing() {
  const { t, lang } = useUI();
  const fast = creditsFor('fast');
  const sample = (['haiku', 'fast', 'gemini', 'claude', 'opus', 'gpt'] as const);
  return (
    <div className="site">
      <SiteHeader />
      <main className="sx">
        <PageHead eyebrow={t('الأسعار', 'Pricing')} title={t('اشتراك شهري برصيد من النجوم.', 'A monthly plan with a balance of stars.')}
          sub={t('النجوم هي رصيدك في نجم. كل طلب بناء أو تعديل يُخصم حسب حجمه الفعلي والنموذج المستخدم، وتظهر الكلفة أثناء العمل. الطلب الذي لا يكتمل لا يُخصم.', 'Stars are your Najm balance. Every build or edit is charged by its actual size and the model used, and you see the cost while it runs. Requests that fail cost nothing.')} />

        <div className="plans">{PLANS.map((p) => (
          <div key={p.id} className={'plan' + (p.highlight ? ' hl' : '')}>
            {p.highlight && <span className="tag">{t('الأكثر اختياراً', 'Most chosen')}</span>}
            <h3>{t(p.ar, p.en)}</h3>
            <div className="plan-pr"><b>{p.price ? p.price.toLocaleString('en-US') : '0'}</b><small>{p.price ? t('جنيه شهرياً', 'EGP / month') : t('مجاناً', 'free')}</small></div>
            <div className="plan-st"><StarIcon size={16} fill="currentColor" />{p.id === 'free' ? t('معاينة مجانية', 'Free preview') : <>{p.credits.toLocaleString('en-US')} {t('نجمة', 'stars')}</>}</div>
            <ul>{(lang === 'ar' ? p.featuresAr : p.featuresEn).slice(1).map((f) => <li key={f}><Check size={16} strokeWidth={2.4} />{f}</li>)}</ul>
            <Link href={p.id === 'free' ? '/signup' : '/billing?plan=' + p.id} className={'sb sb-lg ' + (p.highlight ? 'sb-pri' : 'sb-ghost')}>{p.id === 'free' ? t('أنشئ حساباً', 'Create account') : t('اشترك', 'Subscribe')}</Link>
          </div>))}</div>

        <section className="blk">
          <div className="blk-head"><h2>{t('كم تكلّف النجوم؟', 'How much do stars cost?')}</h2><p>{t('الأرقام التالية تقريبية لبناء موقع كامل متوسط الحجم. التعديلات الصغيرة تكلّف جزءاً صغيراً منها.', 'These are approximate figures for building a full, mid-sized site. Small edits cost a fraction.')}</p></div>
          <div className="box" style={{ padding: 0, overflow: 'auto' }}>
            <table className="cost-t"><thead><tr><th>{t('النموذج', 'Model')}</th><th>{t('بناء موقع كامل', 'Full site build')}</th><th>{t('مقارنة بالسريع', 'vs. fast')}</th></tr></thead>
              <tbody>{sample.map((k) => <tr key={k}><td>{t(MODELS[k].ar, MODELS[k].en)}</td><td><b>≈ {creditsFor(k).toLocaleString('en-US')}</b> {t('نجمة', 'stars')}</td><td>×{+(creditsFor(k) / fast).toFixed(1)}</td></tr>)}
                <tr><td>{t('صورة مولّدة', 'Generated photo')}</td><td><b>25</b> {t('نجمة للصورة', 'stars each')}</td><td>—</td></tr></tbody></table>
          </div>
        </section>

        <section className="grid2" style={{ marginBottom: 24 }}>
          <div className="box"><h3>{t(WA_ADDON.ar, WA_ADDON.en)}</h3><p>{t(`إضافة شهرية بسعر ${WA_ADDON.price.toLocaleString('en-US')} جنيه: تنبيه بكل طلب وحجز على واتساب، تقرير كل ليلة، ${WA_ADDON.designs} تصميماً إعلانياً، و${WA_ADDON.msgs} رسالة لتعديل موقعك وسؤال بياناتك.`, `A monthly add-on at ${WA_ADDON.price.toLocaleString('en-US')} EGP: WhatsApp alerts for every order and booking, a nightly report, ${WA_ADDON.designs} ad designs and ${WA_ADDON.msgs} messages to edit your site and query your data.`)}</p><Link href="/billing?plan=wa" className="sb sb-ghost" style={{ marginTop: 18 }}>{t('تفعيل الإضافة', 'Activate add-on')}</Link></div>
          <div className="box"><h3>{t('تنفيذ كامل من فريق بلانت', 'Done for you by Planet')}</h3><p>{t(`يبني فريق بلانت موقعك من البداية إلى النشر، بدءاً من ${DFY_PRICE.toLocaleString('en-US')} جنيه دفعة واحدة.`, `Planet’s team builds your site end to end, from ${DFY_PRICE.toLocaleString('en-US')} EGP one-time.`)}</p><a className="sb sb-ghost" style={{ marginTop: 18 }} href={`https://wa.me/${WHATSAPP}?text=${encodeURIComponent('مرحباً، أريد أن ينفّذ فريق بلانت موقعي بالكامل.')}`} target="_blank" rel="noopener">{t('تواصل عبر واتساب', 'Contact on WhatsApp')}</a></div>
        </section>

        <section className="blk">
          <div className="blk-head"><h2>{t('أسئلة عن الدفع', 'Payment questions')}</h2></div>
          <div className="faq">{[
            [t('كيف أدفع؟', 'How do I pay?'), t('عبر إنستاباي أو فودافون كاش أو تحويل بنكي. ترفع صورة الإيصال من صفحة الفوترة، وتُفعَّل باقتك بعد المراجعة.', 'Via InstaPay, Vodafone Cash or bank transfer. Upload the receipt on the billing page and your plan is activated after review.')],
            [t('ماذا يحدث عند انتهاء الباقة؟', 'What happens when a plan ends?'), t('تبقى مشاريعك محفوظة ويتوقف التعديل والنشر حتى التجديد. بعد 90 يوماً دون تجديد تُؤرشف المشاريع، وتعود عند التجديد.', 'You return to the free plan and your projects stay saved. After 90 days without renewal projects are archived, and restored on renewal.')],
            [t('هل تنتقل النجوم المتبقية إلى الشهر التالي؟', 'Do unused stars roll over?'), t('نعم، يبقى رصيدك كما هو وتُضاف إليه نجوم الباقة عند التجديد.', 'Yes, your balance stays and the plan’s stars are added on renewal.')],
            [t('هل يُخصم شيء إذا فشل الطلب؟', 'Am I charged if a request fails?'), t('لا. يُخصم الطلب فقط عند اكتماله وحفظه.', 'No. A request is charged only when it completes and is saved.')],
            [t('هل يمكنني الحصول على نجوم إضافية مجاناً؟', 'Can I earn free stars?'), t('نعم، عبر إكمال ملفك الشخصي، ونشر أول موقع، ودعوة أصدقائك. تجد المكافآت في صفحة حسابك.', 'Yes: complete your profile, publish your first site and invite friends. Rewards are on your account page.')],
          ].map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
