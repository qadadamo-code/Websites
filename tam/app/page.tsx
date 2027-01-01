'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Camera, BadgeCheck, MessagesSquare, MapPinned, KeyRound, ShieldCheck, Star, HandCoins, Timer, Wallet, TrendingUp, ChevronDown, Lock, BadgePercent } from 'lucide-react';
import { useApp, fmt } from '@/lib/ctx';
import { Logo, Prefs, TradeIcon } from '@/components/ui';

function Phone() {
  const { L } = useApp();
  const offers = [
    { n: L('محمود س.', 'Mahmoud S.'), r: 4.9, j: 212, p: 280, e: 18, lv: 'gold' },
    { n: L('كريم ع.', 'Karim A.'), r: 4.7, j: 64, p: 300, e: 25, lv: 'silver' },
    { n: L('أحمد ف.', 'Ahmed F.'), r: 4.8, j: 31, p: 350, e: 12, lv: '' },
  ];
  const [k, setK] = useState(0);
  useEffect(() => { const t = setInterval(() => setK((x) => (x + 1) % 5), 1700); return () => clearInterval(t); }, []);
  return (
    <div className="lp-phone" aria-hidden>
      <div className="lp-notch" />
      <div className="lp-photo">
        <div className="lp-drip" /><span className="pill dark" style={{ position: 'absolute', top: 12, insetInlineStart: 12 }}><TradeIcon name="droplet" size={14} />{L('سباك', 'Plumber')}</span>
        <span className="pill" style={{ position: 'absolute', bottom: 12, insetInlineStart: 12, background: '#fffd' }}>{L('تسريب تحت الحوض', 'Leak under the sink')}</span>
      </div>
      <div className="row between" style={{ padding: '10px 4px 6px' }}>
        <b className="small">{L('عروض وصلت', 'Offers in')}</b><span className="pill brand num">{Math.min(k, 3)} / 3</span>
      </div>
      <div className="col gap6">
        {offers.map((o, i) => (
          <div key={i} className="lp-offer" style={{ opacity: k > i ? 1 : 0, transform: k > i ? 'none' : 'translateY(10px)' }}>
            <span className="avatar" style={{ width: 34, height: 34, borderRadius: 11, fontSize: 14 }}>{o.n.charAt(0)}</span>
            <div className="grow"><div className="row gap4 small bold">{o.n}{o.lv && <span className={`badge-lv lv-${o.lv}`}>{o.lv === 'gold' ? L('ذهبي', 'Gold') : L('فضي', 'Silver')}</span>}</div>
              <div className="tiny muted num row gap4"><Star size={11} fill="#F5A524" stroke="#F5A524" />{o.r} · {o.j} {L('شغلانة', 'jobs')} · {o.e} {L('د', 'min')}</div></div>
            <b className="num" style={{ fontSize: 17 }}>{o.p}<small className="muted tiny"> {L('ج', 'EGP')}</small></b>
          </div>
        ))}
      </div>
      <div className="lp-haggle" style={{ opacity: k >= 4 ? 1 : 0 }}>{L('عرضك 250 ج', 'Your counter 250 EGP')}</div>
    </div>
  );
}

export default function Landing() {
  const { L, trades, pub, me } = useApp();
  const go = me ? (me.role === 'pro' ? '/pro' : '/app') : '/login';
  const steps = [
    { i: Camera, t: L('صوّر المشكلة', 'Snap the problem'), d: L('صورة أو فيديو أو رسالة صوتية. المساعد الذكي يعرف الصنعة ويوصف العطل.', 'Photo, video or voice note. The assistant picks the trade and describes the fault.') },
    { i: HandCoins, t: L('حدد سعرك', 'Name your price'), d: L('إنت اللي بتبدأ بالسعر اللي شايفه مناسب، ونوريك متوسط الأسعار في منطقتك.', 'You start with the price you think is fair. We show you local averages.') },
    { i: MessagesSquare, t: L('استقبل العروض وفاصل', 'Get offers, haggle'), d: L('حرفيين موثّقين حواليك يبعتوا عروض بالسعر والمدة والضمان. قارن، فاصل، واختار.', 'Verified pros nearby send price, arrival time and warranty. Compare, counter, pick.') },
    { i: MapPinned, t: L('تابع لحد ما يخلص', 'Track to the finish'), d: L('تشوف الحرفي جاي على الخريطة، وتدفع كاش بعد ما تتأكد إن الشغل تمام.', 'Watch him on the map and pay cash once you are happy with the work.') },
  ];
  const safe = [
    { i: BadgeCheck, t: L('حرفيين موثّقين', 'Verified pros'), d: L('بطاقة رقم قومي وسيلفي ومراجعة يدوية قبل أول طلب.', 'National ID, selfie and a manual review before the first job.') },
    { i: KeyRound, t: L('كود بدء الشغل', 'Start code'), d: L('الحرفي مايبدأش إلا لما ياخد منك كود من 4 أرقام.', 'Work starts only with your 4-digit code.') },
    { i: Lock, t: L('رقمك محمي', 'Your number stays private'), d: L('الشات جوه التطبيق، والأرقام بتتخفى لحد ما تختار حرفي.', 'Chat in the app; numbers stay hidden until you book.') },
    { i: ShieldCheck, t: L('ضمان على الشغل', 'Work warranty'), d: L('كل عرض فيه مدة ضمان واضحة، ولو حصلت مشكلة تفتح شكوى من الطلب.', 'Every offer states its warranty. Open a report from the job if needed.') },
  ];
  const pros = [
    { i: BadgePercent, t: L('عمولة 10% بس', 'Only 10% commission'), d: L('وبتقل للحرفي الفضي والذهبي. مفيش اشتراك شهري.', 'Lower for Silver and Gold pros. No monthly fee.') },
    { i: Timer, t: L('إنت اللي بتختار', 'You choose'), d: L('شوف الطلبات اللي حواليك بالصور، وابعت سعرك ووقت وصولك.', 'See nearby jobs with photos; send your price and ETA.') },
    { i: Wallet, t: L('فلوسك في إيدك', 'Cash in hand'), d: L('الزبون بيدفعلك كاش، والعمولة بتتخصم من محفظتك.', 'Customers pay you cash; commission comes off your wallet.') },
    { i: TrendingUp, t: L('اطلع مستوى', 'Level up'), d: L('تقييم عالي وشغل كتير يوصلك للفضي والذهبي وأولوية في الظهور.', 'Great ratings and volume unlock Silver, Gold and priority.') },
  ];
  const faq = [
    [L('الدفع إزاي؟', 'How do I pay?'), L('كاش للحرفي بعد ما تأكد إن الشغل خلص. السعر المتفق عليه هو اللي بتدفعه، وأي زيادة لازم توافق عليها من التطبيق الأول.', 'Cash to the pro after you confirm the job. You pay the agreed price; any extra needs your approval in the app first.')],
    [L('لو الحرفي اتأخر أو ما جاش؟', 'What if the pro is late or a no-show?'), L('تقدر تلغي وترجع تختار عرض تاني من نفس الطلب. الإلغاءات المتكررة بتأثر على تقييم الحرفي.', 'Cancel and pick another offer from the same request. Repeated cancellations hurt the pro\'s standing.')],
    [L('فيه رسوم على الزبون؟', 'Any fee for customers?'), L('لا. الطلب مجاني. لو لغيت بعد ما الحرفي وصل، فيه رسوم زيارة بسيطة.', 'No. Requests are free. Cancelling after the pro arrives carries a small visit fee.')],
    [L('شغالين فين؟', 'Where do you operate?'), L('القاهرة والجيزة دلوقتي، وباقي المحافظات قريب.', 'Cairo and Giza now, more cities soon.')],
  ];
  return (
    <main className="lp">
      <header className="wide row between" style={{ paddingTop: 16, paddingBottom: 8 }}>
        <Logo size={36} />
        <div className="row gap6"><Prefs /><Link href={go} className="btn sm">{me ? L('افتح التطبيق', 'Open app') : L('دخول', 'Sign in')}</Link></div>
      </header>

      <section className="wide lp-hero">
        <div className="col gap16">
          <span className="pill brand" style={{ alignSelf: 'flex-start' }}><MapPinned size={14} />{L('القاهرة والجيزة', 'Cairo & Giza')}</span>
          <h1 className="lp-h1">{L('أي صنعة، أي مشكلة…', 'Any trade, any fix…')} <span className="lp-tam">{L('تم.', 'Tam.')}</span></h1>
          <p className="lp-sub">{L('صوّر المشكلة وحدد سعرك، وحرفيين موثّقين حواليك يبعتولك عروضهم في دقايق. قارن، فاصل، وتابع الشغل لحد ما يخلص.', 'Snap the problem and name your price. Verified craftsmen nearby send offers in minutes. Compare, haggle and track the job to the end.')}</p>
          <div className="row wrap gap6">
            <Link href={me ? '/app/new' : '/login?next=/app/new'} className="btn brand"><Camera size={19} />{L('صوّر مشكلتك', 'Snap your problem')}</Link>
            <Link href={me ? '/pro' : '/login?role=pro'} className="btn line">{L('إنت حرفي؟ اشتغل معانا', 'A craftsman? Join us')}</Link>
          </div>
          {pub?.stats && (pub.stats.pros > 0 || pub.stats.jobs > 0) && (
            <div className="row gap16 mt8 small muted">
              <span><b className="num" style={{ color: 'var(--fg)', fontSize: 20 }}>{fmt(pub.stats.pros)}</b> {L('حرفي موثّق', 'verified pros')}</span>
              <span><b className="num" style={{ color: 'var(--fg)', fontSize: 20 }}>{fmt(pub.stats.jobs)}</b> {L('شغلانة خلصت', 'jobs done')}</span>
            </div>
          )}
        </div>
        <Phone />
      </section>

      <section className="wide lp-sec">
        <h2 className="lp-h2">{L('إزاي بتشتغل', 'How it works')}</h2>
        <div className="lp-grid4">
          {steps.map((s, i) => { const I = s.i; return (
            <div key={i} className="card lp-step"><span className="lp-n num">0{i + 1}</span><I size={26} strokeWidth={1.7} /><b>{s.t}</b><p className="muted small">{s.d}</p></div>); })}
        </div>
      </section>

      <section className="wide lp-sec">
        <div className="row between wrap"><h2 className="lp-h2">{L('كل الصنايع', 'Every trade')}</h2><span className="muted small num">{trades.length} {L('صنعة', 'trades')}</span></div>
        <div className="lp-trades">
          {trades.map((t) => (
            <Link key={t.id} href={me ? `/app/new?trade=${t.id}` : `/login?next=/app/new?trade=${t.id}`} className="trade">
              <span className="ic"><TradeIcon name={t.icon} /></span>{L(t.ar, t.en)}
              <span className="tiny muted num">{L('من', 'from')} {t.min_price}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="wide lp-sec">
        <div className="lp-dark">
          <h2 className="lp-h2" style={{ color: '#fff' }}>{L('أمانك قبل أي حاجة', 'Safety first')}</h2>
          <div className="lp-grid4">{safe.map((s, i) => { const I = s.i; return (
            <div key={i} className="lp-safe"><I size={24} color="var(--brand2)" /><b>{s.t}</b><p className="small" style={{ opacity: .72 }}>{s.d}</p></div>); })}</div>
        </div>
      </section>

      <section className="wide lp-sec">
        <h2 className="lp-h2">{L('للحرفيين', 'For craftsmen')}</h2>
        <div className="lp-grid4">{pros.map((s, i) => { const I = s.i; return (
          <div key={i} className="card lp-step"><I size={24} strokeWidth={1.7} color="var(--brand)" /><b>{s.t}</b><p className="muted small">{s.d}</p></div>); })}</div>
        <Link href={me ? '/pro' : '/login?role=pro'} className="btn mt16">{L('سجّل كحرفي', 'Register as a pro')}</Link>
      </section>

      <section className="wide lp-sec" style={{ maxWidth: 760 }}>
        <h2 className="lp-h2">{L('أسئلة بتتكرر', 'FAQ')}</h2>
        <div className="col">{faq.map(([q, a], i) => (
          <details key={i} className="card flat lp-faq"><summary className="row between bold">{q}<ChevronDown size={18} /></summary><p className="muted">{a}</p></details>))}</div>
      </section>

      <footer className="wide row between wrap small muted" style={{ padding: '30px 20px 40px', borderTop: '1px solid var(--line)' }}>
        <Logo size={26} />
        <span>{L('تم من بلانيت كرييتيف ماركتينج', 'Tam by Planet Creative Marketing')} · <span className="num">2027</span></span>
        {pub?.support_wa && <a href={`https://wa.me/${pub.support_wa}`} target="_blank" rel="noreferrer">{L('الدعم على واتساب', 'WhatsApp support')}</a>}
      </footer>
    </main>
  );
}
