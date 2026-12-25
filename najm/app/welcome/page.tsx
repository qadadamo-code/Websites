'use client';
import { NajmChar } from '@/components/NajmChar';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Store, Gem, Megaphone, CodeXml, PenTool, User, Globe, ShoppingBag, Utensils, CalendarDays, LayoutDashboard, Sparkles, Coffee, Briefcase, HeartPulse, BookOpen, LayoutGrid, Share2, Users, Search, ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { Star } from '@/components/Logo';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import { OB_STEPS, obStarter } from '@/lib/onboarding';

const IC: Record<string, typeof Store> = { store: Store, gem: Gem, megaphone: Megaphone, code: CodeXml, pen: PenTool, user: User, globe: Globe, bag: ShoppingBag, utensils: Utensils, calendar: CalendarDays, layout: LayoutDashboard, sparkles: Sparkles, coffee: Coffee, briefcase: Briefcase, heart: HeartPulse, book: BookOpen, grid: LayoutGrid, share: Share2, users: Users, search: Search };
type Ans = { role: string | null; goal: string | null; field: string | null; source: string | null };

export default function Welcome() {
  const { t, lang } = useUI();
  const router = useRouter();
  const [uid, setUid] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [i, setI] = useState(0);
  const [ans, setAns] = useState<Ans>({ role: null, goal: null, field: null, source: null });
  const [busy, setBusy] = useState(false);
  const next = useRef('/');
  const lock = useRef(false);

  useEffect(() => {
    const n = new URLSearchParams(location.search).get('next') || '/';
    next.current = /^\/(?![\/\\])/.test(n) && !/[\x00-\x1f]/.test(n) && !n.startsWith('/welcome') ? n : '/';
    sb().auth.getUser().then(({ data }) => {
      if (!data.user) { router.replace('/login?next=/welcome'); return; }
      setUid(data.user.id);
      const full = String(data.user.user_metadata?.full_name || data.user.user_metadata?.name || '').trim();
      setName(full.split(/\s+/)[0] || '');
    });
  }, [router]);

  async function finish(a: Ans, skipped: boolean) {
    if (!uid || busy) return;
    setBusy(true);
    try { await sb().from('najm_onboarding').upsert({ user_id: uid, ...a, skipped }, { onConflict: 'user_id' }); } catch { /* answers are optional; never block the customer */ }
    try {
      localStorage.setItem('najm-ob-' + uid, '1');
      if (a.role) localStorage.setItem('najm-persona', a.role);
      // Prepare a first request only when the customer has not already written one.
      const st = obStarter(a.goal, a.field, lang);
      if (st && !localStorage.getItem('najm-pending') && next.current === '/') localStorage.setItem('najm-starter', JSON.stringify(st));
    } catch { /* private mode */ }
    router.replace(next.current);
  }

  function pick(id: string) {
    if (lock.current || busy) return;
    lock.current = true;
    const step = OB_STEPS[i];
    const a = { ...ans, [step.key]: id };
    setAns(a);
    setTimeout(() => { lock.current = false; if (i < OB_STEPS.length - 1) setI(i + 1); else finish(a, false); }, 260);
  }

  const step = OB_STEPS[i];
  const Back = lang === 'ar' ? ArrowRight : ArrowLeft;
  if (!uid) return <main className="ob" aria-busy="true" />;
  return (
    <main className="ob">
      <div className="ob-sky" aria-hidden><i /><i /></div>
      <header className="ob-top">
        <button className="ob-back" onClick={() => setI(Math.max(0, i - 1))} disabled={i === 0 || busy} aria-label={t('السابق', 'Back')}><Back size={18} /></button>
        <div className="ob-bar" role="progressbar" aria-valuemin={1} aria-valuemax={OB_STEPS.length} aria-valuenow={i + 1} aria-label={t('التقدم', 'Progress')}>{OB_STEPS.map((s, n) => <span key={s.key} className={n <= i ? 'on' : ''} />)}</div>
        <button className="ob-skip" onClick={() => finish(ans, true)} disabled={busy}>{t('تخطٍّ', 'Skip')}</button>
      </header>
      <section className="ob-in" key={step.key}>
        <div className="ob-orb" aria-hidden><span /><NajmChar size={40} greet /></div>
        {i === 0 && <p className="ob-hi">{name ? t(`أهلاً ${name}، أنا نجم.`, `Hi ${name}, I am Najm.`) : t('أهلاً بك، أنا نجم.', 'Hi, I am Najm.')} {t('أربعة أسئلة سريعة لأجهّز لك تجربتك.', 'Four quick questions to set things up for you.')}</p>}
        <h1>{t(step.ar, step.en)}</h1>
        <p className="ob-sub">{t(step.subAr, step.subEn)}</p>
        <div className="ob-grid" role="radiogroup" aria-label={t(step.ar, step.en)}>
          {step.opts.map((o, n) => { const I = IC[o.icon] || LayoutGrid; const on = ans[step.key] === o.id; return (
            <button key={o.id} role="radio" aria-checked={on} className={'ob-c' + (on ? ' on' : '')} style={{ animationDelay: 0.04 * n + 's' }} onClick={() => pick(o.id)} disabled={busy}>
              <span className="ob-ic"><I size={20} strokeWidth={1.8} /></span><b>{t(o.ar, o.en)}</b>{on && <Check className="ob-ok" size={16} strokeWidth={2.6} />}
            </button>); })}
        </div>
        <p className="ob-note">{t('إجاباتك تُستخدم لتحسين تجربتك فقط، ويمكنك تخطي أي سؤال.', 'Your answers are only used to improve your experience. You can skip any question.')}</p>
      </section>
    </main>
  );
}
