'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Check, Minus, Star as StarIcon, Plus, ShieldCheck, RotateCcw, Repeat, BadgeCheck, MessageCircle, Hammer, Sparkles } from 'lucide-react';
import { SiteHeader, SiteFooter, PageHero, SecHead, CtaBand, useReveal } from '@/components/SiteChrome';
import { useUI } from '@/components/providers';
import { PLANS, DFY_PRICE, WA_ADDON } from '@/lib/plans';
import { MODELS, creditsFor } from '@/lib/models';
import { WHATSAPP } from '@/lib/env';
import { usdLabel } from '@/lib/paddle';

const FOR: Record<string, [string, string]> = {
  free: ['لترى الشكل العام لموقعك قبل أن تشترك.', 'See your site’s general look before you subscribe.'],
  start: ['لصاحب نشاط يحتاج موقعاً واحداً متكاملاً ينشره ويديره.', 'For a business that needs one complete site to publish and run.'],
  pro: ['لمن يدير عدة مشاريع أو يحتاج نظاماً بلوحة تحكم.', 'For several projects, or a system with a dashboard.'],
  business: ['للوكالات والشركات التي تبني لعملائها أو لفروعها.', 'For agencies and companies building for clients or branches.'],
};

type Cell = boolean | [string, string];
const ROWS: { g: [string, string]; rows: { l: [string, string]; v: [Cell, Cell, Cell, Cell] }[] }[] = [
  { g: ['البناء', 'Building'], rows: [
    { l: ['معاينة الشكل العام للموقع', 'Preview of the general look'], v: [true, true, true, true] },
    { l: ['موقع كامل بكل أقسامه ومزاياه', 'Full site with every section and feature'], v: [false, true, true, true] },
    { l: ['النماذج المتاحة', 'Available models'], v: [['الاقتصادية', 'Economical'], ['الكل', 'All'], ['الكل', 'All'], ['الكل', 'All']] },
    { l: ['صور مولّدة لكل عنصر', 'A generated photo per item'], v: [['حتى 2', 'Up to 2'], true, true, true] },
    { l: ['التعديل بالمحادثة والصوت', 'Edit by chat and voice'], v: [false, true, true, true] },
  ] },
  { g: ['النشر', 'Publishing'], rows: [
    { l: ['النشر على رابط مباشر', 'Publish to a live link'], v: [false, true, true, true] },
    { l: ['ربط نطاقك الخاص', 'Connect your own domain'], v: [false, true, true, true] },
    { l: ['بلا شارة نجم', 'No Najm badge'], v: [false, true, true, true] },
    { l: ['تنزيل الكود كاملاً', 'Full code download'], v: [false, false, true, true] },
  ] },
  { g: ['التشغيل بعد النشر', 'After launch'], rows: [
    { l: ['لوحة الطلبات والحجوزات', 'Orders and bookings panel'], v: [false, true, true, true] },
    { l: ['ذاكرة المشروع ومساعد الزوار', 'Project memory and visitor assistant'], v: [false, true, true, true] },
    { l: ['تقارير ومساعدون أذكياء لكل المشاريع', 'Reports and AI team for all projects'], v: [false, false, false, true] },
  ] },
  { g: ['الجودة والدعم', 'Quality and support'], rows: [
    { l: ['فحص جودة تلقائي لكل نسخة', 'Automatic quality check on every version'], v: [true, true, true, true] },
    { l: ['إصلاح مجاني أو استرداد النجوم عند الخطأ', 'Free fix or star refund on errors'], v: [false, true, true, true] },
    { l: ['الدعم الفني', 'Support'], v: [['البريد', 'Email'], ['واتساب', 'WhatsApp'], ['أولوية', 'Priority'], ['مدير حساب', 'Account manager']] },
  ] },
];

const CALC_MODELS = ['fast', 'gemini', 'claude', 'gpt'] as const;

export default function Pricing() {
  const { t, lang } = useUI();
  useReveal();
  const fast = creditsFor('fast');
  const paid = PLANS.filter((p) => p.id !== 'free');

  const [sites, setSites] = useState(2);
  const [edits, setEdits] = useState(30);
  const [imgs, setImgs] = useState(8);
  const [mk, setMk] = useState<(typeof CALC_MODELS)[number]>('fast');
  const calc = useMemo(() => {
    const build = creditsFor(mk);
    const need = Math.round(sites * (build + imgs * 25) + edits * build * 0.08);
    const plan = paid.find((p) => p.credits >= need) || paid[paid.length - 1];
    const over = need > plan.credits;
    return { need, plan, over, pct: Math.min(100, Math.round((need / plan.credits) * 100)) };
  }, [sites, edits, imgs, mk, paid]);

  const cell = (c: Cell) => c === true ? <Check size={18} strokeWidth={2.6} className="y" aria-label="yes" />
    : c === false ? <Minus size={18} className="n" aria-label="no" /> : <span>{t(c[0], c[1])}</span>;

  return (
    <div className="site pg">
      <SiteHeader />
      <main>
        <PageHero pill={t('الأسعار', 'Pricing')} title={<>{t('ادفع مقابل ما تبنيه ', 'Pay for what you build, ')}<em>{t('فقط', 'nothing else')}</em></>}
          sub={t('اشتراك شهري برصيد من النجوم. كل طلب يُخصم حسب استهلاكه الفعلي وترى كلفته أثناء العمل، والطلب الذي لا يكتمل لا يُخصم.', 'A monthly plan with a balance of stars. Each request is charged by its actual usage, shown live, and failed requests cost nothing.')} />

        <section className="sx">
          <div className="pr-grid">{PLANS.map((p) => {
            const n = Math.floor(p.credits / fast);
            return (
              <div key={p.id} className={'pg-card pr rv' + (p.highlight ? ' hl' : '')}>
                <div className="pr-top"><h3>{t(p.ar, p.en)}</h3>{p.highlight && <span className="pr-badge"><Sparkles size={13} />{t('الأكثر اختياراً', 'Most chosen')}</span>}</div>
                <p className="pr-for">{t(...FOR[p.id])}</p>
                <div className="pr-price"><b>{p.price.toLocaleString('en-US')}</b><small>{p.price ? t('جنيه / شهرياً', 'EGP / month') : t('جنيه', 'EGP')}</small></div>
                {p.price && usdLabel(p.id) ? <div className="pr-usd">{t(`أو ${usdLabel(p.id)} شهرياً بالبطاقة أو PayPal`, `or ${usdLabel(p.id)} / month by card or PayPal`)}</div> : null}
                <div className="pr-note">{p.price ? t('يتجدد كل 30 يوماً، ويمكنك الإيقاف متى شئت', 'Renews every 30 days, stop anytime') : t('بلا بطاقة دفع', 'No card needed')}</div>
                <Link href={p.id === 'free' ? '/signup' : '/billing?plan=' + p.id} className={'sb sb-lg ' + (p.highlight ? 'sb-gold' : p.id === 'free' ? 'sb-ghost' : 'sb-pri')}>{p.id === 'free' ? t('جرّب مجاناً', 'Try free') : t('اشترك في ', 'Get ') + t(p.ar, p.en)}</Link>
                <div className="pr-stars">
                  <b><StarIcon size={16} fill="currentColor" />{p.id === 'free' ? t('معاينة واحدة', 'One preview') : p.credits.toLocaleString('en-US') + ' ' + t('نجمة', 'stars')}</b>
                  {p.id !== 'free' && <span>{t(`≈ ${n} مواقع كاملة`, `≈ ${n} full sites`)}</span>}
                </div>
                <ul>{(lang === 'ar' ? p.featuresAr : p.featuresEn).slice(p.id === 'free' ? 0 : 1).map((f, i) => (
                  <li key={f} className={p.id === 'free' && i === 2 ? 'off' : ''}>{p.id === 'free' && i === 2 ? <Minus size={16} /> : <Check size={16} strokeWidth={2.6} />}{f}</li>))}</ul>
              </div>);
          })}</div>

          <div className="gu">{[
            [ShieldCheck, t('لا خصم عند الفشل', 'No charge on failure'), t('يُخصم الطلب فقط عند اكتماله وحفظه.', 'Charged only when a request completes and is saved.')],
            [RotateCcw, t('إصلاح أو استرداد', 'Fix or refund'), t('أبلغ عن أي خطأ: نصلحه مجاناً أو نعيد نجومك.', 'Report any error: we fix it free or refund your stars.')],
            [Repeat, t('النجوم لا تضيع', 'Stars roll over'), t('رصيدك المتبقي ينتقل مع التجديد.', 'Your remaining balance carries over on renewal.')],
            [BadgeCheck, t('دفع محلي', 'Local payment'), t('إنستاباي وفودافون كاش وتحويل بنكي.', 'InstaPay, Vodafone Cash and bank transfer.')],
          ].map(([I, h, p]) => { const Ic = I as typeof ShieldCheck; return <div key={h as string} className="pg-card rv"><span className="pg-ic"><Ic size={20} strokeWidth={1.8} /></span><div><b>{h as string}</b><p>{p as string}</p></div></div>; })}</div>
        </section>

        <section className="pg-sec sx">
          <SecHead k={t('حاسبة النجوم', 'Star calculator')} title={t('كم نجمة تحتاج شهرياً؟', 'How many stars do you need a month?')} sub={t('حدد ما تخطط لبنائه، ونقترح لك الباقة المناسبة. الأرقام تقديرية لمواقع متوسطة الحجم.', 'Set what you plan to build and we suggest a plan. Figures are estimates for mid-sized sites.')} />
          <div className="pg-card calc rv">
            <div className="calc-in">
              <div className="calc-row"><label>{t('مواقع جديدة شهرياً', 'New sites a month')}<output>{sites}</output></label><input type="range" min={0} max={20} value={sites} onChange={(e) => setSites(+e.target.value)} /></div>
              <div className="calc-row"><label>{t('تعديلات شهرياً', 'Edits a month')}<output>{edits}</output></label><small>{t('مثل «غيّر الألوان» أو «أضف قسماً للعروض»', 'Like “change the colours” or “add an offers section”')}</small><input type="range" min={0} max={200} step={5} value={edits} onChange={(e) => setEdits(+e.target.value)} /></div>
              <div className="calc-row"><label>{t('صور مولّدة لكل موقع', 'Generated photos per site')}<output>{imgs}</output></label><input type="range" min={0} max={30} value={imgs} onChange={(e) => setImgs(+e.target.value)} /></div>
              <div className="calc-row"><label>{t('النموذج', 'Model')}</label>
                <div className="seg">{CALC_MODELS.map((k) => <button key={k} className={mk === k ? 'on' : ''} onClick={() => setMk(k)}>{t(MODELS[k].ar, MODELS[k].en)}</button>)}</div></div>
            </div>
            <div className="calc-out">
              <div><small>{t('ما تحتاجه تقريباً', 'You need about')}</small><div className="calc-need">{calc.need.toLocaleString('en-US')}<span>{t('نجمة', 'stars')}</span></div></div>
              <div className="calc-plan">
                <small>{t('الباقة المقترحة', 'Suggested plan')}</small>
                <b>{t(calc.plan.ar, calc.plan.en)} · {calc.plan.price.toLocaleString('en-US')} {t('جنيه', 'EGP')}</b>
                <div className="calc-bar"><i style={{ width: calc.pct + '%' }} /></div>
                <p>{calc.over ? t('احتياجك أكبر من باقة «أعمال». تواصل معنا لباقة مخصصة.', 'You need more than Business. Contact us for a custom plan.')
                  : t(`تستخدم ${calc.pct}% من نجوم الباقة، والباقي ينتقل إلى الشهر التالي.`, `You use ${calc.pct}% of the plan’s stars; the rest rolls over.`)}</p>
              </div>
              {calc.over ? <a className="sb sb-gold sb-lg" href={`https://wa.me/${WHATSAPP}`} target="_blank" rel="noopener">{t('تواصل معنا', 'Contact us')}</a>
                : <Link href={'/billing?plan=' + calc.plan.id} className="sb sb-gold sb-lg">{t('اشترك في ', 'Get ') + t(calc.plan.ar, calc.plan.en)}</Link>}
            </div>
          </div>
        </section>

        <section className="pg-sec sx">
          <SecHead k={t('المقارنة', 'Compare')} title={t('ما الذي تحصل عليه في كل باقة', 'What you get in each plan')} />
          <div className="pg-card cmp rv">
            <table>
              <thead><tr><th>{t('الميزة', 'Feature')}</th>{PLANS.map((p) => <th key={p.id} className={p.highlight ? 'hl' : ''}>{t(p.ar, p.en)}<small>{p.price ? p.price.toLocaleString('en-US') + ' ' + t('جنيه', 'EGP') : t('مجاناً', 'Free')}</small></th>)}</tr></thead>
              <tbody>{ROWS.map((g) => [
                <tr key={g.g[0]} className="grp"><td colSpan={5}>{t(...g.g)}</td></tr>,
                ...g.rows.map((r) => <tr key={r.l[0]}><td>{t(...r.l)}</td>{r.v.map((c, i) => <td key={i} className={PLANS[i].highlight ? 'hl' : ''}>{cell(c)}</td>)}</tr>),
              ])}</tbody>
            </table>
          </div>
        </section>

        <section className="pg-sec sx">
          <SecHead k={t('إضافات', 'Add-ons')} title={t('حين تحتاج أكثر من البناء', 'When you need more than building')} />
          <div className="ad">
            <div className="pg-card ad-c rv">
              <span className="pg-ic"><MessageCircle size={22} strokeWidth={1.8} /></span>
              <h3>{t(WA_ADDON.ar, WA_ADDON.en)}</h3>
              <div className="ad-pr"><b>{WA_ADDON.price.toLocaleString('en-US')}</b><small>{t('جنيه / شهرياً', 'EGP / month')}</small></div>
              {usdLabel('wa') ? <div className="pr-usd">{t(`أو ${usdLabel('wa')} شهرياً بالبطاقة أو PayPal`, `or ${usdLabel('wa')} / month by card or PayPal`)}</div> : null}
              <ul>{[
                t('تنبيه بكل طلب وحجز', 'An alert for every order and booking'), t('تقرير كل ليلة الساعة 10', 'A report every night at 10'),
                t(`${WA_ADDON.designs} تصميماً إعلانياً`, `${WA_ADDON.designs} ad designs`), t(`${WA_ADDON.msgs} رسالة لتعديل موقعك`, `${WA_ADDON.msgs} messages to edit your site`),
              ].map((x) => <li key={x}><Check size={16} strokeWidth={2.6} />{x}</li>)}</ul>
              <Link href="/billing?plan=wa" className="sb sb-pri">{t('فعّل الإضافة', 'Activate add-on')}</Link>
            </div>
            <div className="pg-card ad-c rv">
              <span className="pg-ic"><Hammer size={22} strokeWidth={1.8} /></span>
              <h3>{t('تنفيذ كامل من فريق بلانت', 'Done for you by Planet')}</h3>
              <div className="ad-pr"><small>{t('يبدأ من', 'From')}</small><b>{DFY_PRICE.toLocaleString('en-US')}</b><small>{t('جنيه دفعة واحدة', 'EGP one-time')}</small></div>
              <ul>{[
                t('مصمم ومطور من فريقنا', 'A designer and developer from our team'), t('محتوى وصور خاصة بنشاطك', 'Copy and photos made for your business'),
                t('ربط النطاق والنشر', 'Domain connection and launch'), t('متابعة بعد التسليم', 'Follow-up after delivery'),
              ].map((x) => <li key={x}><Check size={16} strokeWidth={2.6} />{x}</li>)}</ul>
              <a className="sb sb-ghost" href={`https://wa.me/${WHATSAPP}?text=${encodeURIComponent('مرحباً، أريد أن ينفّذ فريق بلانت موقعي بالكامل.')}`} target="_blank" rel="noopener">{t('تواصل عبر واتساب', 'Contact on WhatsApp')}</a>
            </div>
          </div>
        </section>

        <section className="pg-sec sx">
          <SecHead k={t('أسئلة شائعة', 'FAQ')} title={t('أسئلة عن الدفع والنجوم', 'Questions about payment and stars')} />
          <div className="qa">{[
            [t('كيف أدفع؟', 'How do I pay?'), t('عبر إنستاباي أو فودافون كاش أو تحويل بنكي. ترفع صورة الإيصال من صفحة الفوترة، وتُفعَّل باقتك بعد المراجعة.', 'Via InstaPay, Vodafone Cash or bank transfer. Upload the receipt on the billing page and your plan is activated after review.')],
            [t('كيف تُحسب النجوم؟', 'How are stars counted?'), t('حسب حجم العمل الفعلي والنموذج المختار. التعديل الصغير يكلف جزءاً بسيطاً من البناء الكامل، والصورة المولّدة 25 نجمة.', 'By the actual work and the chosen model. A small edit costs a fraction of a full build; a generated photo is 25 stars.')],
            [t('ماذا يحدث عند انتهاء الباقة؟', 'What happens when a plan ends?'), t('تبقى مشاريعك محفوظة ويتوقف التعديل والنشر حتى التجديد. بعد 90 يوماً دون تجديد تُؤرشف المشاريع، وتعود عند التجديد.', 'Your projects stay saved; editing and publishing pause until renewal. After 90 days they are archived, and restored on renewal.')],
            [t('هل تنتقل النجوم المتبقية إلى الشهر التالي؟', 'Do unused stars roll over?'), t('نعم، يبقى رصيدك كما هو وتُضاف إليه نجوم الباقة عند التجديد.', 'Yes, your balance stays and the plan’s stars are added on renewal.')],
            [t('هل يُخصم شيء إذا فشل الطلب؟', 'Am I charged if a request fails?'), t('لا. يُخصم الطلب فقط عند اكتماله وحفظه. وإن ظهر خطأ في النتيجة، أبلغ عنه لنصلحه مجاناً أو نعيد نجومك.', 'No. You are charged only when it completes. If the result has an error, report it for a free fix or a refund.')],
            [t('هل يمكنني الحصول على نجوم إضافية مجاناً؟', 'Can I earn free stars?'), t('نعم، عبر إكمال ملفك الشخصي، ونشر أول موقع، ودعوة أصدقائك. تجد المكافآت في صفحة حسابك.', 'Yes: complete your profile, publish your first site and invite friends. Rewards are on your account page.')],
          ].map(([q, a]) => <details key={q} className="rv"><summary>{q}<Plus size={18} /></summary><p>{a}</p></details>)}</div>
        </section>

        <CtaBand title={t('جرّب نجم الآن، وشاهد شكل موقعك خلال دقيقة', 'Try Najm now and see your site in a minute')} sub={t('المعاينة الأولى مجانية ولا تحتاج بطاقة دفع.', 'The first preview is free and needs no card.')} />
      </main>
      <SiteFooter />
    </div>
  );
}
