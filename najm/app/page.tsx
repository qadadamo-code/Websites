'use client';
import './landing.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Logo, Star } from '@/components/Logo';
import { VoiceButton } from '@/components/VoiceButton';
import { Toggles } from '@/components/Header';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import { PLANS, DFY_PRICE, WA_ADDON } from '@/lib/plans';
import WorkShowcase from '@/components/WorkShowcase';
import { WHATSAPP } from '@/lib/env';

const Check = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;
const Arrow = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M5 12h14M13 6l6 6-6 6" /></svg>;

const KINDS = [
  { id: 'website', ar: 'موقع شركة', en: 'Business site' },
  { id: 'store', ar: 'متجر', en: 'Store' },
  { id: 'menu', ar: 'منيو مطعم', en: 'Menu' },
  { id: 'booking', ar: 'حجوزات', en: 'Bookings' },
  { id: 'landing', ar: 'صفحة إعلان', en: 'Landing page' },
  { id: 'app', ar: 'تطبيق موبايل', en: 'Mobile app' },
  { id: 'system', ar: 'سستم إدارة', en: 'Management system' },
];

const BIZ = [
  { id: 'clinic', ar: 'عيادة', en: 'Clinic', q: ['عيادة أسنان في مدينة نصر، بدي الناس تحجز مواعيد أونلاين', 'A dental clinic in Nasr City where patients book online'],
    built: [['صفحة حجز مواعيد', 'Booking page'], ['تقويم الأطباء', 'Doctors calendar'], ['ملفات المرضى', 'Patient records'], ['لوحة للمالك', 'Owner dashboard']] },
  { id: 'rest', ar: 'مطعم', en: 'Restaurant', q: ['مطعم مشويات في المعادي، منيو بالأسعار وطلب على الواتساب', 'A grill in Maadi with a priced menu and WhatsApp orders'],
    built: [['منيو بالصور والأسعار', 'Photo menu with prices'], ['سلة وطلب واتساب', 'Cart + WhatsApp orders'], ['QR للطاولات', 'Table QR codes'], ['تقرير المبيعات', 'Sales report']] },
  { id: 'shop', ar: 'متجر', en: 'Shop', q: ['محل ملابس أطفال، بدي متجر فيه مقاسات وتوصيل', 'A kids clothing shop with sizes and delivery'],
    built: [['كتالوج المنتجات', 'Product catalog'], ['سلة ودفع', 'Cart & checkout'], ['متابعة الطلبات', 'Order tracking'], ['المخزون', 'Inventory']] },
  { id: 'salon', ar: 'صالون', en: 'Salon', q: ['صالون تجميل في الشيخ زايد، حجز خدمات ومواعيد', 'A beauty salon in Sheikh Zayed with service booking'],
    built: [['قائمة الخدمات', 'Service list'], ['حجز بالموعد', 'Time-slot booking'], ['معرض الأعمال', 'Work gallery'], ['تذكير الزباين', 'Client reminders']] },
  { id: 'gym', ar: 'جيم', en: 'Gym', q: ['جيم في التجمع، اشتراكات شهرية وجدول حصص', 'A gym in New Cairo with memberships and a class schedule'],
    built: [['باقات الاشتراك', 'Membership plans'], ['جدول الحصص', 'Class schedule'], ['ملفات الأعضاء', 'Member profiles'], ['تجديد تلقائي', 'Renewal tracking']] },
  { id: 'law', ar: 'مكتب محاماة', en: 'Law office', q: ['مكتب محاماة في الإسكندرية، استشارات وحجز مقابلة', 'A law office in Alexandria with consultation booking'],
    built: [['صفحات الخدمات', 'Practice areas'], ['حجز استشارة', 'Consultation booking'], ['ملفات القضايا', 'Case files'], ['فريق المحامين', 'Team profiles']] },
];
const TEAM = [
  { n: ['ثريا', 'Thuraya'], r: ['للحجوزات والمواعيد', 'Bookings & appointments'], c: '#FCBB00' },
  { n: ['سهيل', 'Suhail'], r: ['بيرد على أسئلة الزباين', 'Answers customer questions'], c: '#b7c9ff' },
  { n: ['زهرة', 'Zahra'], r: ['بتتابع التقييمات', 'Follows up on reviews'], c: '#f2c98a' },
  { n: ['شهاب', 'Shehab'], r: ['التقرير الأسبوعي', 'Weekly report'], c: '#e9a8c4' },
];

function useReveal() {
  useEffect(() => {
    const els = document.querySelectorAll('.rv');
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.15 });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  });
}

export default function Home() {
  const { t, lang } = useUI();
  const router = useRouter();
  const [prompt, setPrompt] = useState('');
  const [kind, setKind] = useState('website');
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [biz, setBiz] = useState(0);
  const [typed, setTyped] = useState('');
  const [feat, setFeat] = useState(0);
  const shotRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef<HTMLDivElement>(null);
  const [lit, setLit] = useState(0);
  useReveal();

  useEffect(() => { sb().auth.getUser().then(({ data }) => setAuthed(!!data.user)); const qs = new URLSearchParams(location.search); const rf = qs.get('ref'); if (rf) localStorage.setItem('najm-ref', rf); const k = qs.get('kind'); if (k) { setKind(k); setTimeout(() => document.getElementById('build')?.scrollIntoView({ behavior: 'smooth' }), 300); } }, []);

  // typing demo
  useEffect(() => {
    const full = BIZ[biz].q[lang === 'ar' ? 0 : 1]; let i = 0; setTyped('');
    const id = setInterval(() => { i++; setTyped(full.slice(0, i)); if (i >= full.length) clearInterval(id); }, 28);
    return () => clearInterval(id);
  }, [biz, lang]);
  useEffect(() => { const id = setInterval(() => setBiz((b) => (b + 1) % BIZ.length), 7000); return () => clearInterval(id); }, []);

  // scroll effects: hero shot tilt + statement words
  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = shotRef.current;
        if (el) {
          const r = el.getBoundingClientRect(); const vh = window.innerHeight;
          const p = Math.min(1, Math.max(0, (vh - r.top) / (vh * 0.9)));
          el.style.transform = `rotateX(${(1 - p) * 22}deg) scale(${0.86 + p * 0.14})`;
        }
        const s = stateRef.current;
        if (s) {
          const r = s.getBoundingClientRect(); const vh = window.innerHeight;
          const p = Math.min(1, Math.max(0, (vh * 0.85 - r.top) / (r.height * 0.9)));
          setLit(p);
        }
      });
    };
    onScroll(); window.addEventListener('scroll', onScroll, { passive: true });
    return () => { window.removeEventListener('scroll', onScroll); cancelAnimationFrame(raf); };
  }, []);

  async function go() {
    if (prompt.trim().length < 8) return;
    localStorage.setItem('najm-pending', JSON.stringify({ prompt: prompt.trim(), kind }));
    const { data } = await sb().auth.getUser();
    router.push(data.user ? '/new' : '/signup?next=/new');
  }

  const statement = useMemo(() => (lang === 'ar'
    ? [['نجم'], ['بيبني'], ['موقعك،', 1], ['بيشغّله،', 1], ['بيكبّره،', 1], ['وبيبعتلك'], ['أخباره'], ['على'], ['الواتساب.', 1], ['وإنت'], ['بتركّز'], ['على'], ['شغلك.']]
    : [['Najm'], ['builds'], ['your', 0], ['site,', 1], ['runs', 1], ['it,'], ['grows', 1], ['it,'], ['and'], ['reports'], ['on'], ['WhatsApp.', 1], ['You'], ['focus'], ['on'], ['the'], ['business.']]) as [string, number?][], [lang]);

  const FEATS = [
    { h: t('مواقع ومتاجر', 'Websites & stores'), p: t('واجهة كاملة، كتالوج، سلة وطلب. بتطلع بالعربي صح، وبتشتغل على الموبايل من أول لحظة.', 'A full storefront, catalog, cart and checkout. Proper Arabic, mobile-first from day one.'),
      panel: <div className="pm-win"><div className="bar"><i /><i /><i /></div><div className="pm-in"><div className="pm-row"><div className="pm-b" style={{ height: 90, background: 'linear-gradient(135deg,#FCBB00,#3A0F8C)' }} /><div className="pm-b" style={{ height: 90, background: 'linear-gradient(135deg,#f2c98a,#7a2c12)' }} /><div className="pm-b" style={{ height: 90, background: 'linear-gradient(135deg,#b7c9ff,#2a3a7a)' }} /></div><div className="pm-line" style={{ width: '70%' }} /><div className="pm-line" style={{ width: '45%' }} /><div className="pm-row"><div className="pm-b">{t('السلة', 'Cart')}<strong>3</strong></div><div className="pm-b">{t('الإجمالي', 'Total')}<strong>1,240</strong></div></div></div></div> },
    { h: t('تطبيقات موبايل', 'Mobile apps'), p: t('نفس الوصف بيطلعلك تطبيق أندرويد وآيفون، بتجربه على تلفونك وإنت عم تبني.', 'The same description becomes Android and iOS apps you can try on your phone while building.'),
      panel: <div className="pm-phone"><div className="ms" style={{ padding: '40px 16px 16px' }}><b style={{ color: '#ffb067', fontSize: 20 }}>{t('سكّر', 'Sukkar')}</b><div style={{ fontSize: 26, fontWeight: 700, marginTop: 120, lineHeight: 1.3 }}>{t('حلويات طازة كل يوم', 'Fresh sweets daily')}</div><div className="ms-cta" style={{ marginTop: 14 }}><span>{t('اطلب', 'Order')}</span></div></div></div> },
    { h: t('سستم إدارة لشغلك', 'Business systems'), p: t('طلبات، زباين، مخزون، موظفين وفواتير. كل إشي بمكان واحد وبتسأله بالعربي.', 'Orders, customers, stock, staff and invoices, all in one place you can ask in Arabic.'),
      panel: <div className="pm-win"><div className="bar"><i /><i /><i /></div><div className="pm-in"><div className="pm-row"><div className="pm-b"><small>{t('طلبات اليوم', 'Orders today')}</small><strong>48</strong></div><div className="pm-b"><small>{t('زباين جدد', 'New clients')}</small><strong>12</strong></div><div className="pm-b"><small>{t('المخزون', 'Stock')}</small><strong>96%</strong></div></div><div className="pm-chart">{[40, 65, 50, 80, 72, 95, 60, 88].map((h, i) => <i key={i} style={{ height: h + '%' }} />)}</div></div></div> },
    { h: t('لوحات تحكم وأدوات داخلية', 'Dashboards & internal tools'), p: t('اطلب لوحة مبيعات أو تقرير شهري بجملة، ونجم بيضيفها لمشروعك.', 'Ask for a sales dashboard or monthly report in one sentence and Najm adds it.'),
      panel: <div className="pm-win"><div className="bar"><i /><i /><i /></div><div className="pm-in"><div className="pm-chart" style={{ height: 160 }}>{[30, 45, 38, 60, 55, 70, 66, 82, 78, 92].map((h, i) => <i key={i} style={{ height: h + '%' }} />)}</div><div className="pm-row"><div className="pm-b"><small>{t('مبيعات الشهر', 'Monthly sales')}</small><strong>184K</strong></div><div className="pm-b"><small>{t('النمو', 'Growth')}</small><strong>+23%</strong></div></div></div></div> },
    { h: t('عدّل على موقع شغّال', 'Change a live site'), p: t('«زيد قسم عروض» أو «غيّر اللون للأخضر». بتكتبها، وبتشوفها قدامك، وبتنشر.', '“Add an offers section” or “make it green”. Type it, see it, publish.'),
      panel: <div className="ask"><div className="q">{t('زيد قسم آراء الزباين وخلّي الزر أخضر', 'Add a reviews section and make the button green')}</div><div className="r"><Star size={12} /> {t('تمام! زدت قسم الآراء بثلاث تقييمات وغيرت لون الزر. شوف المعاينة.', 'Done. I added a reviews section with three testimonials and changed the button color.')}</div><div className="pm-win" style={{ marginTop: 10 }}><div className="pm-in"><div className="pm-line" style={{ width: '60%' }} /><div className="pm-row"><div className="pm-b" style={{ height: 60 }}>★★★★★</div><div className="pm-b" style={{ height: 60 }}>★★★★★</div><div className="pm-b" style={{ height: 60 }}>★★★★★</div></div><div style={{ width: 120, height: 34, borderRadius: 99, background: '#3ddc97' }} /></div></div></div> },
  ];

  return (
    <div className="L">
      <header className="anav"><div className="wrap in">
        <Link href="/"><Logo size={24} /></Link>
        <nav>
          <a href="#how">{t('كيف يشتغل', 'How it works')}</a>
          <a href="#features">{t('المزايا', 'Features')}</a>
          <a href="#run">{t('التشغيل', 'Operations')}</a>
          <a href="#pricing">{t('الأسعار', 'Pricing')}</a>
          <a href="#faq">{t('أسئلة', 'FAQ')}</a>
        </nav>
        <div className="end">
          <Toggles />
          {authed ? <Link href="/dashboard" className="pillbtn">{t('مشاريعي', 'My projects')}</Link>
            : authed === false ? <><Link href="/login" className="pillbtn ghost hide-sm">{t('دخول', 'Log in')}</Link><Link href="/signup" className="pillbtn">{t('ابدأ ببلاش', 'Start free')}</Link></> : null}
        </div>
      </div></header>

      {/* HERO */}
      <section className="ahero">
        <div className="aura" />
        <div className="wrap" style={{ position: 'relative' }}>
          <div className="kicker rv"><Star size={16} /> najm</div>
          <h1 className="rv d1">{lang === 'ar' ? <>اكتب جملة.<br /><span className="grad">استلم بزنس شغّال.</span></> : <>Write a sentence.<br /><span className="grad">Get a working business.</span></>}</h1>
          <p className="sub rv d2">{t('موقعك، متجرك، منيو مطعمك أو سستم شغلك. نجم بيبنيه، بينشره، وبيشغّله، وإنت بتدفع بالجنيه ومعك فريق حقيقي على الواتساب.', 'Your website, store, menu or business system. Najm builds it, launches it and runs it, priced in EGP with a real team on WhatsApp.')}</p>
          <div className="glow-wrap rv d3">
            <div className="gbar">
              <textarea dir="auto" value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={1}
                placeholder={t('احكيلنا عن شغلك بجملة… مثلاً: محل حلويات في طنطا اسمه «سكّر»', 'Describe your business… e.g. a bakery in Cairo called “Sukkar”')}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); go(); } }} />
              <VoiceButton className="go mic" onText={(v) => setPrompt((x) => (x ? x + ' ' : '') + v)} />
              <button className="go" onClick={go} disabled={prompt.trim().length < 8} aria-label={t('ابنِ', 'Build')}><Arrow /></button>
            </div>
          </div>
          <div className="gkinds rv d4">{KINDS.map((k) => <button key={k.id} className={'gk' + (kind === k.id ? ' on' : '')} onClick={() => setKind(k.id)}>{t(k.ar, k.en)}</button>)}</div>
          <div className="meta rv d4">
            <span><Check /> {t('1,000 كريدت مجاناً', '1,000 free credits')}</span>
            <span><Check /> {t('بدون فيزا', 'No card needed')}</span>
            <span><Check /> {t('انستاباي وفودافون كاش', 'InstaPay & Vodafone Cash')}</span>
          </div>
        </div>
        <div className="shot-stage">
          <div className="shot" ref={shotRef}>
            <WorkShowcase />
          </div>
        </div>
      </section>

      {/* STATEMENT */}
      <section className="state" ref={stateRef}><div className="wrap">
        <p>{statement.map(([w, hl], i) => <span key={i} className={'w' + (hl ? ' hl' : '') + (lit * statement.length > i ? ' on' : '')}>{w} </span>)}</p>
      </div></section>

      {/* BUSINESS DEMO */}
      <section className="asec" id="how" style={{ paddingTop: 40 }}><div className="wrap">
        <div className="ahead rv"><div className="eb">{t('معمول على مقاس شغلك', 'Built for your business')}</div><h2>{t('احكي عن شغلك بجملة وحدة.', 'Describe your business in one sentence.')}</h2><p>{t('نجم بيفهم نوع شغلك، وبيبني الصفحات والأدوات اللي بتلزمك بالزبط.', 'Najm understands your kind of business and builds exactly the pages and tools you need.')}</p></div>
        <div className="biz rv d1">
          <div className="biz-l">
            <div className="biz-tabs">{BIZ.map((b, i) => <button key={b.id} className={'gk' + (biz === i ? ' on' : '')} onClick={() => setBiz(i)}>{t(b.ar, b.en)}</button>)}</div>
            <div className="biz-q">«{typed}<span className="cur" />»</div>
            <p className="muted" style={{ marginTop: 18, fontSize: 15 }}>{t('هاد كل اللي بتكتبه. الباقي علينا.', 'That is all you write. The rest is on us.')}</p>
          </div>
          <div className="biz-r" key={biz}>
            <h4>{t('شو بيتبنى', 'What gets built')}</h4>
            <div className="built">{BIZ[biz].built.map((b, i) => <div key={i} style={{ animationDelay: i * 0.08 + 's' }}><Check />{t(b[0], b[1])}</div>)}</div>
            <h4>{t('فريقك الذكي', 'Your AI team')}</h4>
            <div className="team">{TEAM.map((m, i) => <div key={i} className="mate" style={{ animationDelay: 0.3 + i * 0.08 + 's' }}><span className="av" style={{ background: m.c }}>{t(m.n[0], m.n[1]).slice(0, 1)}</span><div><b>{t(m.n[0], m.n[1])}</b><span>{t(m.r[0], m.r[1])}</span></div></div>)}</div>
          </div>
        </div>
      </div></section>

      {/* BUILD LAUNCH HANDLED */}
      <section className="asec"><div className="wrap">
        <div className="ahead rv"><div className="eb">{t('ثلاث خطوات', 'Three steps')}</div><h2>{t('ابنِ. انشر. ارتاح.', 'Build. Launch. Relax.')}</h2></div>
        <div className="steps3">
          <div className="st rv"><div className="big grad">{t('ابنِ', 'Build')}</div><p>{t('موقع، متجر أو سستم شغّال، من غير ولا سطر كود.', 'A working site, store or system, with zero code.')}</p><div className="vis"><div className="v-build"><i /><i /><i /><i /></div></div></div>
          <div className="st rv d1"><div className="big grad">{t('انشر', 'Launch')}</div><p>{t('ضغطة وحدة وبيصير عالهوا على رابطك أو دومينك الخاص.', 'One click and it is live on your link or your own domain.')}</p><div className="vis"><div className="v-launch"><Star size={40} /></div></div></div>
          <div className="st rv d2"><div className="big grad">{t('ارتاح', 'Relax')}</div><p>{t('الطلبات بتوصلك، والتقارير بتجيك، وما بنسألك إلا لما يلزم.', 'Orders arrive, reports come in, and we only ask you when needed.')}</p><div className="vis"><div className="v-handled">
            <div className="note"><span className="d" />{t('طلب جديد: علبة رمضان × 2', 'New order: Ramadan box × 2')}</div>
            <div className="note"><span className="d" />{t('حجز بكرا الساعة 6:00', 'Booking tomorrow at 6:00')}</div>
            <div className="note"><span className="d" style={{ background: '#f2c98a' }} />{t('محتاج قرارك: خصم 10%؟', 'Needs you: approve 10% off?')}</div>
          </div></div></div>
        </div>
      </div></section>

      {/* FEATURES WITH PANEL */}
      <section className="asec" id="features"><div className="wrap">
        <div className="ahead rv"><div className="eb">{t('شو بتقدر تبني', 'What you can build')}</div><h2>{t('من صفحة وحدة لنظام كامل.', 'From one page to a full system.')}</h2></div>
        <div className="fwp rv d1">
          <ul>{FEATS.map((f, i) => <li key={i} className={feat === i ? 'on' : ''} onClick={() => setFeat(i)} onMouseEnter={() => setFeat(i)}>
            <div className="h"><span className="n">{i + 1}</span>{f.h}</div><p>{f.p}</p></li>)}</ul>
          <div className="panel"><div key={feat}>{FEATS[feat].panel}</div></div>
        </div>
      </div></section>

      {/* BENTO: RUN & RESULTS */}
      <section className="asec" id="run"><div className="wrap">
        <div className="ahead rv"><div className="eb">{t('بعد النشر', 'After launch')}</div><h2>{t('شغلك ماشي، حتى وإنت نايم.', 'Your business runs, even while you sleep.')}</h2><p>{t('نجم ما بيوقف عند بناء الموقع. بيتابع، بيلخّص، وبيساعدك تكبر.', 'Najm does not stop at the website. It follows up, summarizes and helps you grow.')}</p></div>
        <div className="bento">
          <div className="bx s4 rv"><h3>{t('تقرير كل ليلة.', 'A report every night.')}</h3><p>{t('شو انباع، مين حجز، وشو محتاج انتباهك. كله بتقرير واحد الساعة 10 بالليل، وبضغطة بتبعته لواتسابك.', 'What sold, who booked and what needs you, in one report at 10 PM, one tap to send it to your WhatsApp.')}</p>
            <div className="art"><div className="wa"><div className="hd"><i><Star size={14} color="#1A0B3D" /></i>najm</div><div className="m">{lang === 'ar' ? <>مسا الخير 👋 ملخص اليوم:<br />• <b>23</b> طلب جديد بقيمة <b>6,480</b> جنيه<br />• <b>4</b> حجوزات لبكرا<br />• تقييم جديد ⭐⭐⭐⭐⭐<br />محتاج قرارك: عرض نهاية الأسبوع؟</> : <>Good evening 👋 Today:<br />• <b>23</b> new orders worth <b>6,480</b> EGP<br />• <b>4</b> bookings tomorrow<br />• New 5-star review<br />Needs you: weekend offer?</>}</div></div></div></div>
          <div className="bx s2 rv d1"><h3>{t('اسأل بزنسك.', 'Ask your business.')}</h3><p>{t('أسئلة عادية، وأجوبة من بياناتك إنت.', 'Plain questions, answers from your own data.')}</p>
            <div className="art ask"><div className="q">{t('شو أكتر صنف انباع الشهر هاد؟', 'Best seller this month?')}</div><div className="r">{t('الكنافة النابلسية: 412 طلب، يعني 31% من المبيعات.', 'Kunafa: 412 orders, 31% of sales.')}</div></div></div>
          <div className="bx s2 rv"><h3>{t('ادفع زي ما بتدفع كل يوم.', 'Pay the way you already pay.')}</h3><p>{t('بالجنيه، وبدون فيزا دولار.', 'In EGP, no dollar card needed.')}</p><div className="art pays"><span>InstaPay</span><span>Vodafone Cash</span><span>Fawry</span><span>Meeza</span><span>{t('تحويل بنكي', 'Bank')}</span></div></div>
          <div className="bx s2 rv d1"><h3>{t('عربي، إنجليزي وفرانكو.', 'Arabic, English and Franco.')}</h3><p>{t('اكتبله أو احكيله بالعربي أو الإنجليزي أو الفرانكو، وبيفهمك وبيرد بنفس طريقتك.', 'Type or speak Arabic, English or Franco-Arabic: it understands and replies your way.')}</p><div className="art type-art"><div className="ta1">{t('أهلاً بيك', 'أهلاً بيك')}</div><div className="ta2">Hello · 3ayez mawke3</div></div></div>
          <div className="bx s2 rv d2"><h3>{t('محتوى بيكبّرك.', 'Content that grows you.')}</h3><p>{t('بوستات، مقالات وإعلانات جاهزة من خبرة بلانت بالتسويق.', 'Posts, articles and ads drafted with Planet’s marketing know-how.')}</p><div className="art posts"><div className="po p1"><i /><b>{t('بوست', 'Post')}</b></div><div className="po p2"><i /><b>{t('ستوري', 'Story')}</b></div><div className="po p3"><i /><b>{t('إعلان', 'Ad')}</b></div></div></div>
          <div className="bx s3 rv"><h3>{t('علّمه مرة، بيتذكر دايماً.', 'Teach it once, it remembers.')}</h3><p>{t('أسعارك، طريقة شغلك وأسلوبك بالرد. ذاكرة وحدة مشتركة بين كل أجزاء نجم.', 'Your prices, process and tone. One shared memory across all of Najm.')}</p><div className="art pays"><span>{t('الأسعار', 'Prices')}</span><span>{t('سياسة التوصيل', 'Delivery policy')}</span><span>{t('أسلوب الرد', 'Reply tone')}</span><span>{t('ساعات العمل', 'Hours')}</span></div></div>
          <div className="bx s3 rv d1"><h3>{t('موبايل أولاً، حتى المحرر.', 'Mobile first, even the editor.')}</h3><p>{t('ابني وعدّل وانشر من تلفونك. مش لازم كمبيوتر.', 'Build, edit and publish from your phone. No laptop needed.')}</p><div className="art"><div className="mphone"><div className="mp-scr"><div className="mp-bar" /><div className="mp-hero" /><div className="mp-l w1" /><div className="mp-l w2" /><div className="mp-in">{t('غيّر اللون للأخضر', 'Make it green')}<span><Star size={10} color="#1A0B3D" /></span></div></div></div></div></div>
        </div>
      </div></section>

      {/* INTEGRATIONS */}
      <section className="asec" style={{ paddingTop: 40 }}><div className="wrap">
        <div className="ahead rv"><div className="eb">{t('التكاملات', 'Integrations')}</div><h2>{t('بيتكلم مع أدواتك.', 'Talks to your tools.')}</h2><p>{t('دفع، توصيل، فواتير ورسائل. حساباتك إنت، ومفاتيحك عندك. (بعضها متاح وبعضها جاي قريباً)', 'Payments, delivery, invoicing and messaging. Your accounts, your keys. (Some live, some coming soon)')}</p></div>
      </div>
        <div className="mq rv"><div className="track">{[...Array(2)].flatMap((_, k) => ['WhatsApp', 'InstaPay', 'Vodafone Cash', 'Paymob', 'Fawry', 'valU', 'Meeza', 'Bosta', 'Aramex', 'Mylerz', 'Google Calendar', 'Google Maps'].map((x) => <span key={k + x}>{x}</span>))}</div></div>
        <div className="mq rev rv" style={{ marginTop: 6 }}><div className="track">{[...Array(2)].flatMap((_, k) => ['Meta Pixel', 'Instagram', 'Facebook', 'TikTok', 'Google Analytics', 'Gmail', 'Slack', 'Shopify', 'Stripe', 'PayPal', 'Notion', 'HubSpot'].map((x) => <span key={k + x}>{x}</span>))}</div></div>
      </section>

      {/* HUMAN TEAM */}
      <section className="asec"><div className="wrap">
        <div className="human rv">
          <div><div className="eb" style={{ color: '#FCBB00', fontWeight: 600, fontSize: 18 }}>{t('مش لحالك', 'You are not alone')}</div>
            <h2>{t('وراك فريق بلانت كامل.', 'A whole Planet team behind you.')}</h2>
            <p>{t('علقت؟ بدك تصميم أقوى أو هوية أو إعلانات؟ ضغطة وحدة من داخل المحرر، وفريق بلانت كرييتيف ماركتينج بيكمّل عنك.', 'Stuck? Want a stronger design, a brand or ads? One tap inside the editor and the Planet Creative Marketing team takes it from there.')}</p>
            <a className="btn btn-mint" style={{ marginTop: 26, borderRadius: 99 }} href={`https://wa.me/${WHATSAPP}?text=${encodeURIComponent('مرحبا، جاي من نجم وبدي أحكي مع فريق بلانت')}`} target="_blank">{t('كلّم الفريق على الواتساب', 'Chat with the team')}</a></div>
          <div className="chat2"><div>{t('بدي الموقع يكون أفخم شوي، وبدي لوجو جديد وإعلانات على انستغرام', 'I want a more premium look, a new logo and Instagram ads')}</div><div>{t('ولا يهمك! فريقنا بيتواصل معك خلال ساعة بعرض واضح ومواعيد تسليم.', 'No problem. Our team will reach you within the hour with a clear offer and timeline.')}</div></div>
        </div>
      </div></section>

      {/* PRICING */}
      <section className="asec" id="whatsapp"><div className="wrap">
        <div className="wa-sec rv">
          <div className="wa-copy">
            <div className="eb">{t('جديد: فريق نجم على واتساب', 'New: Najm team on WhatsApp')}</div>
            <h2>{t('بزنسك كله بجيبك، على واتساب.', 'Your whole business, on WhatsApp.')}</h2>
            <p>{t('فريق كامل بيشتغل معك من نفس الشات: بتسأل، بيردوا بأرقامك الحقيقية. بتطلب إعلان، بيوصلك مصمم. بتبعت فويس بأي لهجة، بيتعدّل موقعك.', 'A whole team in one chat: ask and get your real numbers, request an ad and get a design, send a voice note in any dialect and your site changes.')}</p>
            <ul className="wa-list">
              <li><b>{t('ثريا', 'Thuraya')}</b>{t('تنبيه فوري بكل طلب وحجز، مع اسم الزبون ورقمه', 'Instant alert for every order and booking')}</li>
              <li><b>{t('شهاب', 'Shehab')}</b>{t('تقرير كل ليلة الساعة 10 على واتسابك، والأسبوعي كل خميس', 'Nightly report at 10 PM, weekly on Thursdays')}</li>
              <li><b>{t('سُهى', 'Suha')}</b>{t('بتصمملك إعلانات وبوستات بالصورة والكلام، بالعربي أو الإنجليزي أو الفرانكو', 'Designs ads and posts in Arabic, English or Franco')}</li>
              <li><b>{t('زهرة', 'Zahra')}</b>{t('بتتابع التقييمات وبتكتبلك الرد المناسب', 'Follows reviews and drafts replies')}</li>
              <li><b>{t('نجم', 'Najm')}</b>{t('«غيّر سعر الكنافة لـ 130» وخلص، الموقع اتعدّل', '"Change the kunafa price to 130" and it is done')}</li>
            </ul>
            <div className="wa-price"><span>{WA_ADDON.price} <small>{t('جنيه / شهر', 'EGP / mo')}</small></span><em>{t(`إضافة على أي باقة: ${WA_ADDON.msgs} رسالة و${WA_ADDON.designs} تصميم`, `Add-on to any plan: ${WA_ADDON.msgs} messages, ${WA_ADDON.designs} designs`)}</em></div>
            <Link href="/billing?plan=wa" className="btn btn-mint">{t('فعّل فريقك على واتساب', 'Get your WhatsApp team')}</Link>
          </div>
          <div className="wa-phone" dir="rtl">
            <div className="wa-top"><span className="wa-av">N</span><div><b>{t('فريق نجم', 'Najm team')}</b><small>{t('ثريا، شهاب، سُهى، زهرة، نجم', 'Thuraya, Shehab, Suha, Zahra, Najm')}</small></div></div>
            <div className="wa-body">
              <div className="wm in"><b className="c1">{t('ثريا', 'Thuraya')}</b>{t('طلب جديد على سكّر: 2 كنافة نابلسية وعلبة رمضان، الإجمالي 590 جنيه. الزبون: أحمد، 0101xxxxxxx', 'New order: 2 kunafa + Ramadan box, total 590 EGP. Customer: Ahmed')}</div>
              <div className="wm out">{t('شو أكتر صنف انباع هالأسبوع؟', 'Best seller this week?')}</div>
              <div className="wm in"><b className="c2">{t('شهاب', 'Shehab')}</b>{t('الكنافة النابلسية: 46 طلب، يعني 38% من المبيعات. والجمعة أعلى يوم.', 'Nabulsi kunafa: 46 orders, 38% of sales. Friday is the peak.')}</div>
              <div className="wm out voice"><i /><span>0:07</span></div>
              <div className="wm in"><b className="c3">{t('سُهى', 'Suha')}</b>{t('جهّزتلك إعلان عرض الجمعة، شوفه:', 'Your Friday offer ad is ready:')}<div className="wa-ad" /></div>
              <div className="wm out">{t('حلو! وغيّر سعر الكنافة لـ 130', 'Nice! Change the kunafa price to 130')}</div>
              <div className="wm in"><b className="c4">{t('نجم', 'Najm')}</b>{t('تم، السعر الجديد صار على الموقع.', 'Done, the new price is live.')}</div>
            </div>
          </div>
        </div>
      </div></section>

      <section className="asec" id="pricing"><div className="wrap">
        <div className="ahead rv"><div className="eb">{t('الأسعار', 'Pricing')}</div><h2>{t('ابدأ ببلاش. ادفع لما تكبر.', 'Start free. Pay as you grow.')}</h2><p>{t('بتدفع حسب الاستهلاك الفعلي لكل طلب: التعديل الصغير بكريدتات قليلة، والبناء الكبير حسب حجمه والموديل اللي بتختاره. بتشوف الكلفة وانت شغال، ولو الطلب ما خلص ما بينخصم إشي.', 'You pay for the actual usage of each request: small edits cost a few credits, big builds depend on size and the model you pick. You see the cost live, and nothing is charged if a request fails.')}</p></div>
        <div className="aprice">{PLANS.map((p, i) => (
          <div key={p.id} className={'ap rv d' + i + (p.highlight ? ' hl' : '')}>
            {p.highlight && <span className="tag">{t('الأكثر اختياراً', 'Most popular')}</span>}
            <div className="nm">{t(p.ar, p.en)}<small>{p.price ? t('شهرياً', 'monthly') : t('للتجربة', 'to try')}</small></div>
            <div className="pr"><b>{p.price ? p.price.toLocaleString('en-US') : t('ببلاش', 'Free')}</b>{p.price ? <small>{t('جنيه / شهر', 'EGP / mo')}</small> : null}</div>
            <div className="cr"><span>{p.credits.toLocaleString('en-US')} {t('كريدت', 'credits')}</span><em>{t(`≈ ${Math.floor(p.credits / 350)} بناء سريع`, `≈ ${Math.floor(p.credits / 350)} fast builds`)}</em></div>
            <ul>{(lang === 'ar' ? p.featuresAr : p.featuresEn).slice(1).map((f) => <li key={f}><Check />{f}</li>)}</ul>
            <Link href={p.id === 'free' ? '/signup' : '/billing?plan=' + p.id} className={'btn ' + (p.highlight ? 'btn-mint' : 'btn-ghost')}>{p.id === 'free' ? t('ابدأ ببلاش', 'Start free') : t('اشترك الآن', 'Subscribe')}</Link>
          </div>))}</div>
        <div className="dfy2 rv"><div><h3>{t('بدك نعملها عنك؟', 'Want us to do it for you?')}</h3><p>{t(`فريق بلانت بيبني موقعك كامل، ابتداءً من ${DFY_PRICE.toLocaleString('en-US')} جنيه دفعة وحدة.`, `Planet’s team builds it end to end, from ${DFY_PRICE.toLocaleString('en-US')} EGP one-time.`)}</p></div>
          <a className="btn btn-dark" href={`https://wa.me/${WHATSAPP}?text=${encodeURIComponent('مرحبا، جاي من نجم وبدي فريق بلانت يبنيلي موقعي')}`} target="_blank">{t('اطلب من بلانت', 'Ask Planet')}</a></div>
      </div></section>

      {/* FAQ */}
      <section className="asec" id="faq"><div className="wrap">
        <div className="ahead rv"><h2>{t('أسئلة بتتكرر.', 'Questions.')}</h2></div>
        <div className="afaq rv">{[
          [t('لازم أعرف برمجة؟', 'Do I need to code?'), t('أبداً. بتكتب بالعربي أو الإنجليزي شو بدك، ونجم بيعمل الباقي.', 'Not at all. Describe what you want and Najm does the rest.')],
          [t('كيف بدفع؟', 'How do I pay?'), t('بانستاباي أو فودافون كاش أو تحويل بنكي، وبترفع صورة الإيصال من حسابك وبنفعّل باقتك. الدفع الأوتوماتيك بالفيزا وفوري جاي قريباً.', 'InstaPay, Vodafone Cash or bank transfer: upload the receipt and we activate your plan. Automatic card and Fawry payments are coming soon.')],
          [t('بقدر أربط دومين خاص فيني؟', 'Can I use my own domain?'), t('آه، من باقة «بداية» وطالع.', 'Yes, from the Start plan.')],
          [t('الموقع إلي؟', 'Do I own my site?'), t('أكيد. ومن باقة «برو» بتقدر تنزّل الكود كامل.', 'Yes. On Pro you can download the full code.')],
          [t('شو بصير لو علقت؟', 'What if I get stuck?'), t('بتضغط «فريق بلانت يكمّلها» من داخل المحرر، وبنتواصل معك على الواتساب.', 'Tap “Let Planet finish it” and we reach you on WhatsApp.')],
          [t('مين ورا نجم؟', 'Who is behind Najm?'), t('نجم منتج من بلانت كرييتيف ماركتينج، وكالة تسويق متكاملة: تسويق، إدارة صفحات، هوية، مواقع وتطبيقات.', 'Najm is made by Planet Creative Marketing, a full-service agency.')],
        ].map(([q, a], i) => <details key={i}><summary>{q}</summary><p>{a}</p></details>)}</div>
      </div></section>

      {/* FINAL */}
      <section className="final"><div className="wrap">
        <h2 className="rv">{lang === 'ar' ? <>نجمك <span className="grad">جاهز يطلع.</span></> : <>Your star is <span className="grad">ready to rise.</span></>}</h2>
        <p className="rv d1">{t('أول موقع بيكون جاهز قبل ما تخلص قهوتك.', 'Your first site is ready before your coffee.')}</p>
        <Link href="/signup" className="btn btn-mint rv d2">{t('ابدأ ببلاش', 'Start free')}</Link>
      </div></section>

      <footer className="afoot"><div className="wrap">
        <div className="cols">
          <div><Logo size={22} /><p style={{ marginTop: 12, maxWidth: 300, lineHeight: 1.7 }}>{t('نجم من بلانت كرييتيف ماركتينج. ابنِ موقعك ومشروعك بكلمة.', 'Najm by Planet Creative Marketing. Build your business with a sentence.')}</p></div>
          <div><h5>{t('المنتج', 'Product')}</h5><a href="#features">{t('المزايا', 'Features')}</a><a href="#run">{t('التشغيل', 'Operations')}</a><a href="#pricing">{t('الأسعار', 'Pricing')}</a></div>
          <div><h5>{t('الحساب', 'Account')}</h5><Link href="/signup">{t('افتح حساب', 'Sign up')}</Link><Link href="/login">{t('دخول', 'Log in')}</Link><Link href="/dashboard">{t('مشاريعي', 'My projects')}</Link></div>
          <div><h5>{t('تواصل', 'Contact')}</h5><a href={`https://wa.me/${WHATSAPP}`} target="_blank">WhatsApp</a><a href="mailto:info@theplanetco.com">info@theplanetco.com</a><a href="https://theplanetco.com" target="_blank">theplanetco.com</a></div>
        </div>
        <div className="base"><span>© 2026 Planet Creative Marketing</span><span>{t('صُنع في مصر', 'Made in Egypt')}</span></div>
      </div></footer>
    </div>
  );
}
