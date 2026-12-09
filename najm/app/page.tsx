'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Header } from '@/components/Header';
import { Logo, Star } from '@/components/Logo';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import { PLANS, DFY_PRICE } from '@/lib/plans';
import { WHATSAPP } from '@/lib/env';

const KINDS = [
  { id: 'website', ar: 'موقع شركة', en: 'Business site' },
  { id: 'store', ar: 'متجر', en: 'Store' },
  { id: 'menu', ar: 'منيو مطعم', en: 'Restaurant menu' },
  { id: 'booking', ar: 'حجوزات', en: 'Bookings' },
  { id: 'landing', ar: 'صفحة إعلان', en: 'Landing page' },
];
const IDEAS = [
  { ar: 'مطعم مشويات في المعادي، منيو وطلب على الواتساب', en: 'Grill restaurant in Maadi with a menu and WhatsApp orders' },
  { ar: 'عيادة أسنان في مدينة نصر مع حجز مواعيد', en: 'Dental clinic in Nasr City with appointment booking' },
  { ar: 'متجر ملابس أطفال مع سلة وطلب', en: 'Kids clothing store with cart and checkout' },
  { ar: 'مكتب محاماة في الإسكندرية', en: 'Law firm in Alexandria' },
  { ar: 'جيم ونادي رياضي مع اشتراكات', en: 'Gym with membership plans' },
];

export default function Home() {
  const { t, lang } = useUI();
  const router = useRouter();
  const [prompt, setPrompt] = useState('');
  const [kind, setKind] = useState('website');
  const stars = useMemo(() => Array.from({ length: 60 }, (_, i) => ({ l: (i * 37) % 100, tp: (i * 53) % 100, d: (i % 7) * 0.6 })), []);

  async function go() {
    if (prompt.trim().length < 8) return;
    localStorage.setItem('najm-pending', JSON.stringify({ prompt: prompt.trim(), kind }));
    const { data } = await sb().auth.getUser();
    router.push(data.user ? '/new' : '/signup?next=/new');
  }

  return (
    <>
      <Header />
      <main>
        <section className="hero">
          <div className="sky">{stars.map((s, i) => <i key={i} style={{ left: s.l + '%', top: s.tp + '%', animationDelay: s.d + 's' }} />)}</div>
          <div className="wrap hero-in">
            <span className="pill"><Star size={12} /> {t('من بلانت كرييتيف ماركتينج', 'by Planet Creative Marketing')}</span>
            <h1>{lang === 'ar' ? <>اكتب فكرتك بكلمة… <em>ونجم يبنيها</em></> : <>Describe it. <em>Najm builds it.</em></>}</h1>
            <p className="lead">{t('موقعك، متجرك، منيو مطعمك أو نظام الحجوزات تبعك، جاهز ومنشور خلال دقائق. بالعربي، وبتدفع بالجنيه، ومعك فريق حقيقي على الواتساب.', 'Your website, store, restaurant menu or booking system, live in minutes. Arabic-first, priced in EGP, with a real team on WhatsApp.')}</p>
            <div className="prompt-box">
              <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder={t('مثلاً: عندي محل حلويات في طنطا اسمه «سكر»، بدي موقع فيه المنيو والأسعار وطلب على الواتساب…', 'e.g. I run a bakery in Cairo called “Sukkar”. I want a site with the menu, prices and WhatsApp ordering…')}
                onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) go(); }} />
              <div className="prompt-foot">
                <div className="kinds">{KINDS.map((k) => <button key={k.id} className={'kind' + (kind === k.id ? ' on' : '')} onClick={() => setKind(k.id)}>{t(k.ar, k.en)}</button>)}</div>
                <button className="btn btn-mint" onClick={go} disabled={prompt.trim().length < 8}><Star size={14} color="#0B1B33" /> {t('ابنِ الآن', 'Build now')}</button>
              </div>
            </div>
            <div className="ideas">{IDEAS.map((i, n) => <button key={n} className="idea" onClick={() => setPrompt(t(i.ar, i.en))}>{t(i.ar, i.en)}</button>)}</div>
            <div className="trust">
              <span><Star size={11} /> {t('30 كريدت مجاناً بدون فيزا', '30 free credits, no card')}</span>
              <span><Star size={11} /> {t('انستاباي وفودافون كاش', 'InstaPay & Vodafone Cash')}</span>
              <span><Star size={11} /> {t('دعم حقيقي على الواتساب', 'Real WhatsApp support')}</span>
            </div>
          </div>
        </section>

        <section className="block" id="how">
          <div className="wrap">
            <div className="sec-head"><span className="eyebrow">{t('كيف يشتغل', 'How it works')}</span><h2>{t('ثلاث خطوات، وموقعك عالهوا', 'Three steps to a live site')}</h2></div>
            <div className="grid g3">
              <div className="card"><div className="step-visual"><div className="typing">{t('بدي موقع لـ', 'I need a site for ')}<b>{t('صالون تجميل', 'a beauty salon')}</b>…</div></div><span className="num">01</span><h3>{t('احكي عن شغلك', 'Describe your business')}</h3><p>{t('جملة وحدة بالعامية بتكفي. اسم المشروع، المدينة، وشو بدك يكون بالموقع.', 'One sentence is enough: name, city and what you need on the site.')}</p></div>
              <div className="card"><div className="step-visual"><div className="bars"><i /><i /><i /></div></div><span className="num">02</span><h3>{t('نجم بيبني وبتعدّل بالشات', 'Najm builds, you refine by chat')}</h3><p>{t('تصميم، نصوص، صور وأقسام. وبدك تغيّر لون أو تضيف قسم؟ اكتبها وبتتنفذ.', 'Design, copy, images and sections. Want another color or section? Just ask.')}</p></div>
              <div className="card"><div className="step-visual"><div className="live"><span className="dot" /> sukkar.najm.site</div></div><span className="num">03</span><h3>{t('انشر بضغطة', 'Publish in one click')}</h3><p>{t('رابط شغال فوراً، وبتقدر تربط دومينك الخاص من باقة «بداية».', 'A live link instantly, and your own domain from the Start plan.')}</p></div>
            </div>
          </div>
        </section>

        <section className="block" id="build">
          <div className="wrap">
            <div className="sec-head"><span className="eyebrow">{t('شو بتقدر تبني', 'What you can build')}</span><h2>{t('من صفحة وحدة لنظام كامل', 'From one page to a full system')}</h2><p>{t('بلّشنا بالمواقع والمتاجر والمنيوهات، وقريباً السستمات والتطبيقات.', 'Websites, stores and menus today. Systems and apps are next.')}</p></div>
            <div className="grid g4">
              {[
                { ar: 'مواقع الشركات', en: 'Business websites', dar: 'شركات، عيادات، مكاتب، مدارس.', den: 'Companies, clinics, offices, schools.', ic: 'M3 5h18v14H3zM3 9h18' },
                { ar: 'متاجر إلكترونية', en: 'Online stores', dar: 'منتجات، سلة، وطلب على الواتساب.', den: 'Products, cart and WhatsApp checkout.', ic: 'M5 7h14l-1 12H6zM9 7a3 3 0 0 1 6 0' },
                { ar: 'منيو مطاعم وكافيهات', en: 'Restaurant menus', dar: 'منيو بالأسعار و QR للطاولات.', den: 'Priced menus and table QR codes.', ic: 'M7 3v18M11 3v6a4 4 0 0 1-4 4M17 3c-2 2-2 6 0 8v10' },
                { ar: 'حجوزات ومواعيد', en: 'Bookings', dar: 'عيادات، صالونات، ملاعب.', den: 'Clinics, salons, courts.', ic: 'M4 6h16v14H4zM4 10h16M9 3v4M15 3v4' },
              ].map((c, i) => (
                <div key={i} className="card build-card"><span className="ic"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d={c.ic} /></svg></span><h3>{t(c.ar, c.en)}</h3><p>{t(c.dar, c.den)}</p></div>
              ))}
              {[
                { ar: 'سستم إدارة', en: 'Business systems', dar: 'طلبات، زباين، مخزون، موظفين.', den: 'Orders, customers, stock, staff.' },
                { ar: 'تطبيقات موبايل', en: 'Mobile apps', dar: 'أندرويد وآيفون من نفس الوصف.', den: 'Android and iOS from one prompt.' },
                { ar: 'تقارير على الواتساب', en: 'WhatsApp reports', dar: 'ملخص يومي لشغلك على تلفونك.', den: 'A daily summary on your phone.' },
                { ar: 'محتوى وإعلانات', en: 'Content & ads', dar: 'بوستات وإعلانات جاهزة من بلانت.', den: 'Posts and ads, powered by Planet.' },
              ].map((c, i) => (
                <div key={'s' + i} className="card build-card" style={{ opacity: .75 }}><span className="soon">{t('قريباً', 'Soon')}</span><h3>{t(c.ar, c.en)}</h3><p>{t(c.dar, c.den)}</p></div>
              ))}
            </div>
          </div>
        </section>

        <section className="block">
          <div className="wrap why">
            <div className="card why-big">
              <span className="eyebrow">{t('ليش نجم', 'Why Najm')}</span>
              <h2 style={{ fontSize: 'clamp(28px,3.4vw,42px)', margin: '14px 0' }}>{t('معمول لسوقنا، مش مترجم إله', 'Built for our market, not translated for it')}</h2>
              <p>{t('الدفع بالجنيه وبالطرق اللي بتستعملها كل يوم، والموقع بيطلع بالعربي صح من أول مرة، ولما تعلق بتلاقي ناس حقيقيين يردوا عليك.', 'Pay in EGP the way you already pay, get proper Arabic from the first draft, and talk to real people when you get stuck.')}</p>
              <div className="pay-row"><span className="pay">InstaPay</span><span className="pay">Vodafone Cash</span><span className="pay">Fawry</span><span className="pay">{t('تحويل بنكي', 'Bank transfer')}</span><span className="pay">Visa / Meeza</span></div>
            </div>
            <div className="card">
              <table className="compare">
                <thead><tr><th></th><th><Logo size={18} /></th><th>{t('منصات أجنبية', 'Global builders')}</th></tr></thead>
                <tbody>
                  {[
                    [t('الدفع بالجنيه وانستاباي', 'Pay in EGP / InstaPay'), true, false],
                    [t('عربي ولهجة مصرية', 'Arabic & Egyptian dialect'), true, false],
                    [t('دعم على الواتساب', 'WhatsApp support'), true, false],
                    [t('فريق يكمّل عنك', 'A team to finish it for you'), true, false],
                    [t('بيشتغل من الموبايل', 'Works from your phone'), true, false],
                  ].map((r, i) => <tr key={i}><td>{r[0] as string}</td><td className="yes">✓</td><td className="no">—</td></tr>)}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section className="block" id="pricing">
          <div className="wrap">
            <div className="sec-head"><span className="eyebrow">{t('الأسعار', 'Pricing')}</span><h2>{t('ابدأ ببلاش، وادفع لما تكبر', 'Start free, pay as you grow')}</h2><p>{t('بناء موقع جديد = 10 كريدت، وكل تعديل = 3 كريدت.', 'A new build costs 10 credits, each edit costs 3.')}</p></div>
            <div className="grid g3">
              {PLANS.map((p) => (
                <div key={p.id} className={'card price-card' + (p.highlight ? ' hl' : '')}>
                  <h3>{t(p.ar, p.en)}</h3>
                  <div className="price">{p.price.toLocaleString('en-US')} <small>{p.price ? t('جنيه / شهر', 'EGP / mo') : t('ببلاش', 'free')}</small></div>
                  <ul className="feat">{(lang === 'ar' ? p.featuresAr : p.featuresEn).map((f) => <li key={f}>{f}</li>)}</ul>
                  <Link href={p.id === 'free' ? '/signup' : '/billing?plan=' + p.id} className={'btn ' + (p.highlight ? 'btn-mint' : 'btn-ghost')}>{p.id === 'free' ? t('ابدأ ببلاش', 'Start free') : t('اشترك', 'Subscribe')}</Link>
                </div>
              ))}
            </div>
            <div className="card dfy">
              <div><h3>{t('مش فاضي تبني بنفسك؟', 'No time to build it yourself?')}</h3><p>{t(`فريق بلانت بيبنيلك الموقع كامل من الألف للياء، ابتداءً من ${DFY_PRICE.toLocaleString('en-US')} جنيه دفعة وحدة.`, `Planet’s team builds it end to end, from ${DFY_PRICE.toLocaleString('en-US')} EGP one-time.`)}</p></div>
              <a className="btn btn-dark" href={`https://wa.me/${WHATSAPP}?text=${encodeURIComponent('مرحبا، جاي من نجم وبدي فريق بلانت يبنيلي موقعي')}`} target="_blank">{t('كلّم فريق بلانت', 'Talk to Planet')}</a>
            </div>
          </div>
        </section>

        <section className="block faq" id="faq">
          <div className="wrap" style={{ maxWidth: 860 }}>
            <div className="sec-head"><span className="eyebrow">{t('أسئلة', 'FAQ')}</span><h2>{t('أسئلة بتتكرر', 'Common questions')}</h2></div>
            {[
              [t('لازم أعرف برمجة؟', 'Do I need to code?'), t('لا أبداً. بتكتب بالعربي أو الإنجليزي شو بدك، ونجم بيعمل الباقي.', 'Not at all. Describe what you want in Arabic or English and Najm does the rest.')],
              [t('كيف بدفع؟', 'How do I pay?'), t('بانستاباي أو فودافون كاش أو تحويل بنكي، وبترفع صورة الإيصال من حسابك وبنفعّل الباقة. والدفع الأوتوماتيك بالفيزا وفوري جاي قريباً.', 'InstaPay, Vodafone Cash or bank transfer: upload the receipt from your account and we activate your plan. Automatic card and Fawry payments are coming soon.')],
              [t('بقدر أربط دومين خاص فيني؟', 'Can I use my own domain?'), t('آه، من باقة «بداية» وطالع. والدومين والاستضافة بتدفعهم للمزود مباشرة.', 'Yes, from the Start plan. You pay the registrar directly for the domain.')],
              [t('شو بصير لو علقت؟', 'What if I get stuck?'), t('بتضغط «فريق بلانت يكمّلها» من داخل المحرر، وبنتواصل معك على الواتساب.', 'Tap “Let Planet finish it” in the editor and we will reach you on WhatsApp.')],
              [t('مين ورا نجم؟', 'Who is behind Najm?'), t('نجم منتج من بلانت كرييتيف ماركتينج، وكالة تسويق متكاملة: تسويق، إدارة صفحات، هوية، مواقع وتطبيقات.', 'Najm is a product of Planet Creative Marketing, a full-service agency: marketing, social, branding, websites and apps.')],
            ].map(([q, a], i) => <details key={i}><summary>{q}</summary><p>{a}</p></details>)}
          </div>
        </section>

        <section className="block"><div className="wrap"><div className="cta">
          <Logo size={44} />
          <h2 style={{ fontSize: 'clamp(28px,4vw,46px)' }}>{t('نجمك جاهز يطلع', 'Your star is ready to rise')}</h2>
          <p>{t('ابدأ هلأ ببلاش، وأول موقع بيكون جاهز قبل ما تخلص قهوتك.', 'Start free now. Your first site is ready before your coffee.')}</p>
          <Link href="/signup" className="btn btn-mint">{t('ابدأ ببلاش', 'Start free')}</Link>
        </div></div></section>
      </main>
      <footer className="footer"><div className="wrap footer-in"><Logo size={22} /><span>© 2026 {t('نجم من بلانت كرييتيف ماركتينج', 'Najm by Planet Creative Marketing')}</span>
        <div className="links"><a href={`https://wa.me/${WHATSAPP}`} target="_blank">WhatsApp</a><a href="mailto:info@theplanetco.com">info@theplanetco.com</a><a href="https://theplanetco.com" target="_blank">theplanetco.com</a></div></div></footer>
    </>
  );
}
