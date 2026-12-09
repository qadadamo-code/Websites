'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Logo } from './Logo';
import { useUI } from './providers';
import { sb } from '@/lib/supabase/client';
export function Toggles() {
  const { lang, setLang, theme, setTheme } = useUI();
  return (
    <div className="toggles">
      <button className="chip" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')} aria-label="language">{lang === 'ar' ? 'EN' : 'ع'}</button>
      <button className="chip" onClick={() => setTheme(theme === 'night' ? 'day' : 'night')} aria-label="theme">
        {theme === 'night' ? (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>
        ) : (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>
        )}
      </button>
    </div>
  );
}
export function Header({ minimal = false }: { minimal?: boolean }) {
  const { t } = useUI();
  const [authed, setAuthed] = useState<boolean | null>(null);
  useEffect(() => { sb().auth.getUser().then(({ data }) => setAuthed(!!data.user)); }, []);
  return (
    <header className="header">
      <div className="wrap header-in">
        <Link href="/" className="brand"><Logo size={30} /></Link>
        {!minimal && (
          <nav className="nav">
            <a href="/#how">{t('كيف يشتغل', 'How it works')}</a>
            <a href="/#build">{t('شو بتبني', 'What you build')}</a>
            <a href="/#pricing">{t('الأسعار', 'Pricing')}</a>
            <a href="/#faq">{t('أسئلة', 'FAQ')}</a>
          </nav>
        )}
        <div className="header-end">
          <Toggles />
          {authed ? (
            <Link href="/dashboard" className="btn btn-mint sm">{t('مشاريعي', 'My projects')}</Link>
          ) : authed === false ? (
            <>
              <Link href="/login" className="btn btn-ghost sm hide-sm">{t('دخول', 'Log in')}</Link>
              <Link href="/signup" className="btn btn-mint sm">{t('ابدأ ببلاش', 'Start free')}</Link>
            </>
          ) : null}
        </div>
      </div>
    </header>
  );
}
