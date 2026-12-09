'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowUp, Sparkles, CodeXml, Megaphone, Gem, Building2, ArrowLeft, ArrowRight, Check, ExternalLink } from 'lucide-react';
import { Star } from '@/components/Logo';
import { VoiceButton } from '@/components/VoiceButton';
import { SiteHeader, SiteFooter } from '@/components/SiteChrome';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import { WORKS, WORK_URL } from '@/lib/showcase';
import { PERSONAS, KINDS, SURPRISE } from '@/lib/personas';

const ICONS = { dev: CodeXml, marketer: Megaphone, brand: Gem, business: Building2 } as const;

export default function Home() {
  const { t, lang } = useUI();
  const router = useRouter();
  const [prompt, setPrompt] = useState('');
  const [kind, setKind] = useState('website');
  const [persona, setPersona] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  const [ready, setReady] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const auto = useRef('');

  useEffect(() => {
    const qs = new URLSearchParams(location.search);
    const rf = qs.get('ref'); if (rf) localStorage.setItem('najm-ref', rf);
    const k = qs.get('kind'); if (k) setKind(k);
    const id = setTimeout(() => setReady(true), 60);
    return () => { clearTimeout(id); if (timer.current) clearInterval(timer.current); };
  }, []);

  // grow the composer with its text
  useEffect(() => { const el = box.current; if (!el) return; el.style.height = 'auto'; el.style.height = Math.min(220, el.scrollHeight) + 'px'; }, [prompt]);

  function typeIn(text: string) {
    if (timer.current) clearInterval(timer.current);
    auto.current = text; setTyping(true); setPrompt('');
    let i = 0;
    timer.current = setInterval(() => {
      i += 2; setPrompt(text.slice(0, i));
      if (i >= text.length) { clearInterval(timer.current!); timer.current = null; setTyping(false); if (!matchMedia('(pointer: coarse)').matches) box.current?.focus(); }
    }, 16);
  }

  // choosing a type replaces the text with an example of that type, unless the visitor wrote their own
  function pickKind(id: string, el?: HTMLElement) {
    setKind(id);
    el?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    const k = KINDS.find((x) => x.id === id);
    if (k && (!prompt.trim() || prompt === auto.current || timer.current)) typeIn(lang === 'ar' ? k.exAr : k.exEn);
  }

  function surprise() {
    const pool = SURPRISE.filter((s) => (lang === 'ar' ? s.ar : s.en) !== prompt);
    const pick = pool[Math.floor(Math.random() * pool.length)];
    setKind(pick.kind); typeIn(lang === 'ar' ? pick.ar : pick.en);
  }

  function applyExample(text: string, k: string) {
    setKind(k); window.scrollTo({ top: 0, behavior: 'smooth' });
    setTimeout(() => typeIn(text), 450);
  }

  async function go() {
    const p = prompt.trim();
    if (p.length < 8 || typing) return;
    localStorage.setItem('najm-pending', JSON.stringify({ prompt: p, kind }));
    const { data } = await sb().auth.getUser();
    router.push(data.user ? '/new' : '/signup?next=/new');
  }

  const per = PERSONAS.find((p) => p.id === persona);
  const ideas = (per ? per.ideas : PERSONAS.map((p) => p.ideas[0])).slice(0, 4);
  const Arrow = lang === 'ar' ? ArrowLeft : ArrowRight;

  return (
    <div className="site">
      <SiteHeader />

      <main>
        {/* CHAT STAGE */}
        <section className={'stage' + (ready ? ' go' : '')}>
          <div className="stage-sky" aria-hidden><i /><i /><i /></div>
          <div className="sx stage-in">
            <div className="orb" aria-hidden><span className="orb-ring" /><span className="orb-ring r2" /><span className="orb-core"><Star size={26} color="#FCBB00" /></span></div>
            <p className="hello a1">{t('أهلاً بك، أنا نجم.', 'Hi, I am Najm.')}</p>
            <h1 className="ask">{(lang === 'ar' ? ['ما', 'المشروع', 'الذي', 'تريد', 'بناءه؟'] : ['What', 'do', 'you', 'want', 'to', 'build?']).map((w, i) => <span key={i} style={{ animationDelay: 0.35 + i * 0.09 + 's' }}>{w}</span>)}</h1>
            <p className="ask-sub a2">{t('صِف مشروعك بجملة، وسأبني لك موقعاً أو متجراً أو تطبيقاً أو نظام إدارة جاهزاً للنشر.', 'Describe your project in a sentence and I will build a website, store, app or business system ready to publish.')}</p>

            <div className="composer a3">
              <textarea ref={box} dir="auto" rows={2} value={prompt} onChange={(e) => setPrompt(e.target.value)}
                placeholder={(() => { const k = KINDS.find((x) => x.id === kind) || KINDS[0]; return t('مثال: ' + k.exAr, 'e.g. ' + k.exEn); })()}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); go(); } }} aria-label={t('وصف المشروع', 'Project description')} />
              <div className="cp-foot">
                <div className="cp-kinds" role="radiogroup" aria-label={t('نوع المشروع', 'Project type')}>
                  {KINDS.map((k) => <button key={k.id} role="radio" aria-checked={kind === k.id} className={kind === k.id ? 'on' : ''} onClick={(e) => pickKind(k.id, e.currentTarget)}>{t(k.ar, k.en)}</button>)}
                </div>
                <div className="cp-act">
                  <VoiceButton className="cp-ic" onText={(v) => setPrompt((x) => (x ? x + ' ' : '') + v)} />
                  <button className="cp-send" onClick={go} disabled={prompt.trim().length < 8 || typing} aria-label={t('ابدأ البناء', 'Start building')}><ArrowUp size={20} strokeWidth={2.4} /></button>
                </div>
              </div>
            </div>

            <div className={'ideas a4' + (prompt && !typing ? ' hide' : '')}>
              <button className="idea surprise" onClick={surprise}><Sparkles size={15} />{t('فاجئني', 'Surprise me')}</button>
              {ideas.map((x) => <button key={x.ar} className="idea" onClick={() => { setKind(x.kind); typeIn(lang === 'ar' ? x.ar : x.en); }}>{t(x.short, x.shortEn)}</button>)}
            </div>
            <p className="stage-meta a4"><span><Check size={14} />{t('1,000 نجمة مجاناً عند التسجيل', '1,000 free stars on sign-up')}</span><span><Check size={14} />{t('بلا بطاقة دفع', 'No card required')}</span><span><Check size={14} />{t('العربية والإنجليزية', 'Arabic and English')}</span></p>
          </div>
        </section>

        {/* PERSONAS */}
        <section className="blk" id="who">
          <div className="sx">
            <div className="blk-head"><h2>{t('من أنت؟', 'Who are you?')}</h2><p>{t('اختر صفتك لنعرض لك ما يفيدك أنت تحديداً.', 'Pick one and we will show what matters to you.')}</p></div>
            <div className="who">
              {PERSONAS.map((p) => { const I = ICONS[p.id as keyof typeof ICONS]; return (
                <button key={p.id} className={'who-c' + (persona === p.id ? ' on' : '')} onClick={() => setPersona(persona === p.id ? null : p.id)} aria-expanded={persona === p.id}>
                  <span className="who-ic"><I size={22} strokeWidth={1.8} /></span>
                  <b>{t(p.ar, p.en)}</b>
                  <span>{t(p.needAr, p.needEn)}</span>
                </button>); })}
            </div>
            {per && (
              <div className="who-p" key={per.id}>
                <div className="who-pl">
                  <div className="who-prob"><small>{t('المشكلة', 'The problem')}</small><p>{t(per.problemAr, per.problemEn)}</p></div>
                  <div className="who-prob sol"><small>{t('الحل في نجم', 'How Najm solves it')}</small><p>{t(per.solveAr, per.solveEn)}</p></div>
                  <button className="sb sb-pri" onClick={() => applyExample(t(per.ideas[0].ar, per.ideas[0].en), per.ideas[0].kind)}>{t('جرّب مثالاً جاهزاً', 'Try a ready example')}<Arrow size={16} /></button>
                </div>
                <ul className="who-f">{per.features.map((f) => <li key={f.ar}><span className="fi"><Check size={15} strokeWidth={2.4} /></span><div><b>{t(f.ar, f.en)}</b><p>{t(f.dAr, f.dEn)}</p></div></li>)}</ul>
              </div>
            )}
          </div>
        </section>

        {/* REAL WORK */}
        <section className="blk work">
          <div className="sx blk-head row">
            <div><h2>{t('أعمال حقيقية', 'Real work')}</h2><p>{t(`${WORKS.length} موقعاً منشوراً سلّمها فريق بلانت كرييتيف ماركتينج، وهي الخبرة التي بُني عليها نجم.`, `${WORKS.length} live sites delivered by the Planet Creative Marketing team, the experience Najm is built on.`)}</p></div>
            <Link href="/about" className="sb sb-ghost">{t('عن نجم', 'About Najm')}<Arrow size={16} /></Link>
          </div>
          <div className="work-mq" dir="ltr">
            <div className="work-tr">{[0, 1].flatMap((r) => WORKS.map((w) => (
              <a key={r + w.slug} href={WORK_URL(w)} target="_blank" rel="noopener" className="work-c" tabIndex={r ? -1 : 0} aria-hidden={r ? true : undefined}>
                <img src={`/work/${w.slug}-s.webp`} alt={lang === 'ar' ? w.ar : w.en} loading="lazy" width={320} height={200} />
                <span>{lang === 'ar' ? w.ar : w.en}<ExternalLink size={13} /></span>
              </a>)))}</div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
