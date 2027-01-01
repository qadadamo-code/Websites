'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { tr, errText, type Lang } from './i18n';
import { rpc, getToken, setToken, ApiError } from './api';

export type Trade = { id: string; ar: string; en: string; icon: string; grp: string; min_price: number; warranty_days: number };
export type Me = { id: string; name: string; phone: string; role: 'customer' | 'pro' | 'admin'; rating: number | null; pro?: any } | null;

type Ctx = {
  lang: Lang; setLang: (l: Lang) => void; t: (k: string) => string; L: (ar: string, en: string) => string; dark: boolean; setDark: (d: boolean) => void;
  me: Me; meReady: boolean; reloadMe: () => Promise<void>; logout: () => void;
  trades: Trade[]; tradeName: (id?: string) => string; pub: any;
  toast: (m: string) => void; fail: (e: unknown) => void;
};
const C = createContext<Ctx>(null as any);
export const useApp = () => useContext(C);

export function Providers({ children }: { children: React.ReactNode }) {
  const [lang, setLangS] = useState<Lang>('ar');
  const [dark, setDarkS] = useState(false);
  const [me, setMe] = useState<Me>(null);
  const [meReady, setReady] = useState(false);
  const [pub, setPub] = useState<any>(null);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    const l = (localStorage.getItem('tam_lang') as Lang) || 'ar';
    const d = localStorage.getItem('tam_dark');
    setLangS(l);
    setDarkS(d ? d === '1' : window.matchMedia('(prefers-color-scheme: dark)').matches);
    rpc('tam_public', {}, false).then(setPub).catch(() => setPub({ trades: [] }));
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  }, [lang, dark]);

  const reloadMe = useCallback(async () => {
    if (!getToken()) { setMe(null); setReady(true); return; }
    try { setMe(await rpc('tam_me')); } catch { setMe(null); } finally { setReady(true); }
  }, []);
  useEffect(() => { reloadMe(); }, [reloadMe]);

  const toast = useCallback((m: string) => { setMsg(m); setTimeout(() => setMsg((x) => (x === m ? null : x)), 2800); }, []);
  const value = useMemo<Ctx>(() => ({
    lang, dark, me, meReady, pub, reloadMe, toast,
    setLang: (l) => { setLangS(l); localStorage.setItem('tam_lang', l); },
    setDark: (d) => { setDarkS(d); localStorage.setItem('tam_dark', d ? '1' : '0'); },
    t: (k) => tr(lang, k), L: (a, e) => (lang === 'ar' ? a : e),
    logout: () => { const t = getToken(); if (t) rpc('tam_logout').catch(() => {}); setToken(null); setMe(null); location.href = '/'; },
    trades: pub?.trades || [],
    tradeName: (id) => { const x = (pub?.trades || []).find((q: Trade) => q.id === id); return x ? (lang === 'ar' ? x.ar : x.en) : id || ''; },
    fail: (e) => toast(errText(lang, e instanceof ApiError ? e.code : 'NETWORK') + (e instanceof ApiError && e.extra ? ` (${e.extra})` : '')),
  }), [lang, dark, me, meReady, pub, reloadMe, toast]);

  return <C.Provider value={value}>{children}{msg && <div className="toast" role="status">{msg}</div>}</C.Provider>;
}

/** Poll a loader every `ms` while the tab is visible. */
export function usePoll<T>(load: () => Promise<T>, ms: number, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [err, setErr] = useState<unknown>(null);
  const run = useCallback(async () => { try { setData(await load()); setErr(null); } catch (e) { setErr(e); } }, deps); // eslint-disable-line
  useEffect(() => {
    run(); const h = setInterval(() => { if (document.visibilityState === 'visible') run(); }, ms);
    return () => clearInterval(h);
  }, [run, ms]);
  return { data, err, reload: run, setData };
}

export const fmt = (n: number | string | null | undefined) => n == null ? '—' : Number(n).toLocaleString('en-US', { maximumFractionDigits: 0 });
export function ago(iso: string, lang: Lang) {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  const rtf = new Intl.RelativeTimeFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en', { numeric: 'auto' });
  if (s < 60) return rtf.format(-s, 'second'); if (s < 3600) return rtf.format(-Math.round(s / 60), 'minute');
  if (s < 86400) return rtf.format(-Math.round(s / 3600), 'hour'); return rtf.format(-Math.round(s / 86400), 'day');
}
