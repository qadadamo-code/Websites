'use client';
import { InstallApp } from './InstallApp';
import '@/app/site.css';
import '@/app/inner.css';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { Logo } from './Logo';
import { Toggles } from './Header';
import { useUI } from './providers';
import { sb } from '@/lib/supabase/client';

/** One shared presence channel per tab, so "browsing now" on the About page is a real live number. */
let presenceCh: ReturnType<ReturnType<typeof sb>['channel']> | null = null;
let presenceCount = 0;
const presenceSubs = new Set<(n: number) => void>();
function joinPresence() {
  if (presenceCh) return;
  const key = Math.random().toString(36).slice(2);
  const ch = sb().channel('najm-presence', { config: { presence: { key } } });
  presenceCh = ch;
  ch.on('presence', { event: 'sync' }, () => { presenceCount = Object.keys(ch.presenceState()).length; presenceSubs.forEach((f) => f(presenceCount)); })
    .subscribe((st: string) => { if (st === 'SUBSCRIBED') ch.track({ at: Date.now() }); });
}
export function usePresence() {
  const [online, setOnline] = useState(presenceCount);
  useEffect(() => { joinPresence(); presenceSubs.add(setOnline); setOnline(presenceCount); return () => { presenceSubs.delete(setOnline); }; }, []);
  return online;
}

export function SiteHeader() {
  const { t } = useUI();
  const path = usePathname();
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [open, setOpen] = useState(false);
  usePresence();
  useEffect(() => { sb().auth.getUser().then(({ data }) => setAuthed(!!data.user)); }, []);
  useEffect(() => { setOpen(false); }, [path]);
  const links = [
    { href: '/features', label: t('المزايا', 'Features') },
    { href: '/pricing', label: t('الأسعار', 'Pricing') },
    { href: '/about', label: t('عن نجم', 'About') },
  ];
  return (
    <header className="sh">
      <div className="sx sh-in">
        <Link href="/" className="sh-logo" aria-label="Najm"><Logo size={24} /></Link>
        <nav className="sh-nav">{links.map((l) => <Link key={l.href} href={l.href} className={path === l.href ? 'on' : ''}>{l.label}</Link>)}</nav>
        <div className="sh-end">
          <Toggles />
          {authed ? <Link href="/dashboard" className="sb sb-pri">{t('مشاريعي', 'My projects')}</Link>
            : authed === false ? <><Link href="/login" className="sb sb-ghost sh-hide">{t('تسجيل الدخول', 'Log in')}</Link><Link href="/signup" className="sb sb-pri">{t('ابدأ مجاناً', 'Start free')}</Link></> : <span className="sb-ph" />}
          <button className="sh-burger" onClick={() => setOpen((o) => !o)} aria-label={t('القائمة', 'Menu')} aria-expanded={open}>{open ? <X size={20} /> : <Menu size={20} />}</button>
        </div>
      </div>
      {open && <div className="sh-drawer">{links.map((l) => <Link key={l.href} href={l.href}>{l.label}</Link>)}{authed === false && <Link href="/login">{t('تسجيل الدخول', 'Log in')}</Link>}</div>}
    </header>
  );
}

export function SiteFooter() {
  const { t } = useUI();
  return (
    <footer className="sf">
      <div className="sx">
        <div className="sf-cols">
          <div className="sf-brand"><Logo size={22} /><p>{t('منصة لبناء المواقع والمتاجر والتطبيقات وأنظمة الإدارة بالذكاء الاصطناعي، من بلانت كرييتيف ماركتينج.', 'An AI platform for building websites, stores, apps and business systems, by Planet Creative Marketing.')}</p></div>
          <div><h5>{t('المنصة', 'Product')}</h5><Link href="/features">{t('المزايا', 'Features')}</Link><Link href="/pricing">{t('الأسعار', 'Pricing')}</Link><Link href="/about">{t('عن نجم', 'About')}</Link><Link href="/tools">{t('أدوات مجانية', 'Free tools')}</Link></div>
          <div><h5>{t('الحساب', 'Account')}</h5><Link href="/signup">{t('إنشاء حساب', 'Sign up')}</Link><Link href="/login">{t('تسجيل الدخول', 'Log in')}</Link><Link href="/dashboard">{t('مشاريعي', 'My projects')}</Link><InstallApp /></div>
          <div><h5>{t('قانوني', 'Legal')}</h5><Link href="/privacy">{t('سياسة الخصوصية', 'Privacy policy')}</Link><Link href="/terms">{t('شروط الاستخدام', 'Terms of use')}</Link><Link href="/refund">{t('سياسة الاسترداد', 'Refund policy')}</Link><Link href="/changelog">{t('التحديثات', 'Updates')}</Link><Link href="/status">{t('حالة الخدمة', 'Service status')}</Link><Link href="/report">{t('الإبلاغ عن موقع', 'Report a site')}</Link></div>
          <div><h5>{t('التواصل', 'Contact')}</h5><a href="mailto:info@theplanetco.com">info@theplanetco.com</a><a href="https://theplanetco.com" target="_blank" rel="noopener">theplanetco.com</a></div>
        </div>
        <div className="sf-base"><span>© 2026 Planet Creative Marketing</span><span>{t('القاهرة، مصر', 'Cairo, Egypt')}</span></div>
      </div>
    </footer>
  );
}

export function PageHead({ eyebrow, title, sub }: { eyebrow?: string; title: string; sub?: string }) {
  return (
    <div className="ph">
      {eyebrow && <div className="ph-eb">{eyebrow}</div>}
      <h1>{title}</h1>
      {sub && <p>{sub}</p>}
    </div>
  );
}

/** Centered page hero used by the inner pages. */
export function PageHero({ pill, title, sub, children }: { pill?: string; title: React.ReactNode; sub?: string; children?: React.ReactNode }) {
  return (
    <section className="pg-hero">
      <div className="sx">
        {pill && <span className="pg-pill"><i />{pill}</span>}
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
        {children && <div className="pg-cta">{children}</div>}
      </div>
    </section>
  );
}

/** Section heading: kicker, title, subtitle. */
export function SecHead({ k, title, sub, start }: { k?: string; title: string; sub?: string; start?: boolean }) {
  return (
    <div className={'pg-h rv' + (start ? ' start' : '')}>
      {k && <span className="pg-k">{k}</span>}
      <h2>{title}</h2>
      {sub && <p>{sub}</p>}
    </div>
  );
}

/** Fades .rv elements in as they enter the viewport (with a failsafe so nothing stays hidden). */
export function useReveal(dep?: unknown) {
  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>('.rv:not(.in)'));
    if (!('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('in')); return; }
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
    els.forEach((e) => io.observe(e));
    const fs = setTimeout(() => els.forEach((e) => e.classList.add('in')), 4000);
    return () => { io.disconnect(); clearTimeout(fs); };
  }, [dep]);
}

/** Closing call-to-action band. */
export function CtaBand({ title, sub }: { title: string; sub?: string }) {
  const { t } = useUI();
  return (
    <section className="pg-sec"><div className="sx"><div className="band rv">
      <h2>{title}</h2>{sub && <p>{sub}</p>}
      <div className="pg-cta"><Link href="/" className="sb sb-gold sb-lg">{t('ابدأ مشروعك الآن', 'Start your project')}</Link><Link href="/pricing" className="sb sb-ghost sb-lg">{t('اطّلع على الأسعار', 'See pricing')}</Link></div>
    </div></div></section>
  );
}
