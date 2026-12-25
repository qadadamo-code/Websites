'use client';
import { createContext, useContext, useEffect, useState } from 'react';
import { AUTODIR_JS } from '@/lib/autodir';
type Lang = 'ar' | 'en'; type Theme = 'night' | 'day';
type DateIn = string | number | Date;
type Ctx = { lang: Lang; theme: Theme; setLang: (l: Lang) => void; setTheme: (t: Theme) => void; t: (ar: string, en: string) => string;
  /** Show the Hijri date beside the Gregorian one (a personal choice, kept on this device). */
  hijri: boolean; setHijri: (on: boolean) => void;
  /** A day for people to read, with its Hijri date when that is switched on. */
  day: (d: DateIn, withTime?: boolean) => string };
export function fmtDay(d: DateIn, lang: Lang, hijri: boolean, withTime = false): string {
  const x = new Date(d); if (isNaN(x.getTime())) return '';
  const loc = lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB';
  const g = x.toLocaleDateString(loc, { day: 'numeric', month: 'short', year: 'numeric' }) + (withTime ? ' ' + x.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' }) : '');
  if (!hijri) return g;
  try { return g + ' · ' + x.toLocaleDateString((lang === 'ar' ? 'ar-SA' : 'en-US') + '-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }); } catch { return g; }
}
const C = createContext<Ctx>({ lang: 'ar', theme: 'day', setLang: () => {}, setTheme: () => {}, t: (a) => a, hijri: false, setHijri: () => {}, day: (d) => fmtDay(d, 'ar', false) });
export function Providers({ children }: { children: React.ReactNode }) {
  const [lang, setL] = useState<Lang>('ar');
  const [theme, setT] = useState<Theme>('day');
  const [hijri, setH] = useState(false);
  useEffect(() => {
    const l = (localStorage.getItem('najm-lang') as Lang) || 'ar';
    const th = (localStorage.getItem('najm-theme') as Theme) || 'day';
    setL(l); setT(th); setH(localStorage.getItem('najm-hijri') === '1');
    // "Remember me" was unchecked: end the session once the browser was closed (new tab session).
    if (localStorage.getItem('najm-forget') === '1' && !/(^|; )najm-alive=1/.test(document.cookie)) {
      localStorage.removeItem('najm-forget');
      import('@/lib/supabase/client').then(({ sb }) => sb().auth.signOut()).then(() => { if (/^\/(dashboard|build|account|admin|billing)/.test(location.pathname)) location.href = '/login'; }).catch(() => {});
    }
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.dataset.theme = theme;
  }, [lang, theme]);
  useEffect(() => { try { new Function(AUTODIR_JS)(); } catch {} }, []); // typed text decides the field direction
  // When a new version is deployed, reload stale tabs (only when the page is idle).
  useEffect(() => {
    const mine = process.env.NEXT_PUBLIC_BUILD;
    if (!mine || mine === 'dev') return;
    const check = async () => {
      try {
        const r = await fetch('/api/version', { cache: 'no-store' }); const { build } = await r.json();
        if (build && build !== mine && !document.body.dataset.busy) window.location.reload();
      } catch { /* offline */ }
    };
    const onVis = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', onVis);
    const iv = setInterval(check, 180000); check();
    return () => { document.removeEventListener('visibilitychange', onVis); clearInterval(iv); };
  }, []);
  const setLang = (l: Lang) => { setL(l); localStorage.setItem('najm-lang', l); };
  const setTheme = (t: Theme) => { setT(t); localStorage.setItem('najm-theme', t); };
  const setHijri = (on: boolean) => { setH(on); localStorage.setItem('najm-hijri', on ? '1' : '0'); };
  const t = (ar: string, en: string) => (lang === 'ar' ? ar : en);
  const day = (d: DateIn, withTime = false) => fmtDay(d, lang, hijri, withTime);
  return <C.Provider value={{ lang, theme, setLang, setTheme, t, hijri, setHijri, day }}>{children}</C.Provider>;
}
export const useUI = () => useContext(C);
