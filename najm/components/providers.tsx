'use client';
import { createContext, useContext, useEffect, useState } from 'react';
type Lang = 'ar' | 'en'; type Theme = 'night' | 'day';
type Ctx = { lang: Lang; theme: Theme; setLang: (l: Lang) => void; setTheme: (t: Theme) => void; t: (ar: string, en: string) => string };
const C = createContext<Ctx>({ lang: 'ar', theme: 'night', setLang: () => {}, setTheme: () => {}, t: (a) => a });
export function Providers({ children }: { children: React.ReactNode }) {
  const [lang, setL] = useState<Lang>('ar');
  const [theme, setT] = useState<Theme>('night');
  useEffect(() => {
    const l = (localStorage.getItem('najm-lang') as Lang) || 'ar';
    const th = (localStorage.getItem('najm-theme') as Theme) || 'night';
    setL(l); setT(th);
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.dataset.theme = theme;
  }, [lang, theme]);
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
  const t = (ar: string, en: string) => (lang === 'ar' ? ar : en);
  return <C.Provider value={{ lang, theme, setLang, setTheme, t }}>{children}</C.Provider>;
}
export const useUI = () => useContext(C);
