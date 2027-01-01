'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import {
  Droplet, Zap, Hammer, Snowflake, WashingMachine, PaintRoller, Grid3x3, Gem, Layers, AppWindow, Anvil, Square, Car, BatteryCharging,
  CircleDot, Truck, SatelliteDish, KeyRound, Bug, Sparkles, Package, Cctv, Sofa, Waves, Wrench, Star, Moon, Sun, Languages, Home,
  ClipboardList, User, Wallet, Radar, ShieldCheck, ChevronLeft, ChevronRight, X, Loader2,
} from 'lucide-react';
import { useApp } from '@/lib/ctx';

const ICONS: Record<string, any> = {
  droplet: Droplet, zap: Zap, hammer: Hammer, snowflake: Snowflake, 'washing-machine': WashingMachine, 'paint-roller': PaintRoller,
  grid: Grid3x3, gem: Gem, layers: Layers, 'app-window': AppWindow, anvil: Anvil, square: Square, car: Car, 'battery-charging': BatteryCharging,
  'circle-dot': CircleDot, truck: Truck, 'satellite-dish': SatelliteDish, 'key-round': KeyRound, bug: Bug, sparkles: Sparkles, package: Package,
  cctv: Cctv, sofa: Sofa, waves: Waves, wrench: Wrench,
};
export function TradeIcon({ name, size = 22 }: { name?: string; size?: number }) {
  const I = ICONS[name || ''] || Wrench; return <I size={size} strokeWidth={1.8} />;
}

/** «تم» mark: a stamp whose check mark closes the job. */
export function Logo({ size = 34, word = true }: { size?: number; word?: boolean }) {
  const { lang } = useApp();
  return (
    <span className="row gap6" style={{ alignItems: 'center' }}>
      <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
        <rect x="2" y="2" width="44" height="44" rx="14" fill="var(--brand)" />
        <path d="M13.5 24.5l7 7 14-15" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {word && <b style={{ fontSize: size * 0.72, fontWeight: 800, letterSpacing: lang === 'en' ? '-.03em' : 0, fontFamily: lang === 'en' ? 'var(--en)' : 'var(--ar)' }}>{lang === 'ar' ? 'تم' : 'Tam'}</b>}
    </span>
  );
}

export function Prefs() {
  const { lang, setLang, dark, setDark, L } = useApp();
  return (
    <div className="row gap6">
      <button className="iconbtn" aria-label={L('تغيير اللغة', 'Change language')} onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>
        <span className="num bold small">{lang === 'ar' ? 'EN' : 'ع'}</span>
      </button>
      <button className="iconbtn" aria-label={L('الوضع الليلي', 'Dark mode')} onClick={() => setDark(!dark)}>{dark ? <Sun size={19} /> : <Moon size={19} />}</button>
    </div>
  );
}

export function Top({ title, back, right }: { title?: React.ReactNode; back?: string | (() => void); right?: React.ReactNode }) {
  const { lang } = useApp();
  const B = lang === 'ar' ? ChevronRight : ChevronLeft;
  return (
    <header className="top">
      {back ? (typeof back === 'string'
        ? <Link href={back} className="iconbtn" aria-label="back"><B size={22} /></Link>
        : <button className="iconbtn" aria-label="back" onClick={back}><B size={22} /></button>) : <Logo size={30} />}
      <h1>{title}</h1>
      {right ?? <Prefs />}
    </header>
  );
}

export function TabBar({ kind }: { kind: 'customer' | 'pro' }) {
  const path = usePathname(); const { L, me } = useApp();
  const tabs = kind === 'customer'
    ? [{ h: '/app', i: Home, t: L('الرئيسية', 'Home') }, { h: '/app/orders', i: ClipboardList, t: L('طلباتي', 'My jobs') }, { h: '/me', i: User, t: L('حسابي', 'Account') }]
    : [{ h: '/pro', i: Radar, t: L('الطلبات', 'Requests') }, { h: '/pro/jobs', i: ClipboardList, t: L('شغلي', 'My work') }, { h: '/pro/wallet', i: Wallet, t: L('المحفظة', 'Wallet') }, { h: '/me', i: User, t: L('حسابي', 'Account') }];
  if (me?.role === 'admin') tabs.splice(tabs.length - 1, 0, { h: '/admin', i: ShieldCheck, t: L('الإدارة', 'Admin') });
  return (
    <nav className="tabbar" aria-label="tabs">
      {tabs.map((x) => { const I = x.i; const on = path === x.h;
        return <Link key={x.h} href={x.h} aria-current={on ? 'page' : undefined}><I size={21} strokeWidth={on ? 2.3 : 1.8} />{x.t}</Link>; })}
    </nav>
  );
}

export function Sheet({ open, onClose, children, title }: { open: boolean; onClose: () => void; children: React.ReactNode; title?: React.ReactNode }) {
  useEffect(() => {
    if (!open) return; const f = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', f); document.body.style.overflow = 'hidden';
    return () => { removeEventListener('keydown', f); document.body.style.overflow = ''; };
  }, [open, onClose]);
  if (!open) return null;
  return (<>
    <div className="scrim" onClick={onClose} />
    <div className="sheet" role="dialog" aria-modal="true">
      <div className="grab" />
      {title && <div className="row between" style={{ marginBottom: 10 }}><h3 className="h3">{title}</h3><button className="iconbtn" onClick={onClose} aria-label="close"><X size={18} /></button></div>}
      {children}
    </div>
  </>);
}

export function Stars({ v, n }: { v?: number | null; n?: number }) {
  const { L } = useApp();
  if (v == null) return <span className="pill">{L('جديد', 'New')}</span>;
  return <span className="stars"><Star size={14} fill="#F5A524" stroke="#F5A524" /><span className="num">{v.toFixed(1)}</span>{n != null && <span className="muted small num">({n})</span>}</span>;
}

export function Level({ lv }: { lv?: string }) {
  const { L } = useApp();
  if (!lv || lv === 'bronze') return null;
  return <span className={`badge-lv lv-${lv}`}>{lv === 'gold' ? L('ذهبي', 'Gold') : L('فضي', 'Silver')}</span>;
}

export function Avatar({ src, name, size = 52 }: { src?: string | null; name?: string; size?: number }) {
  if (src) return <img className="avatar" src={src} alt="" style={{ width: size, height: size }} />;
  return <span className="avatar" style={{ width: size, height: size }}>{(name || '?').trim().charAt(0)}</span>;
}

export const Spin = ({ size = 18 }: { size?: number }) => <Loader2 size={size} className="spin" />;

export function Skel({ h = 80, n = 3 }: { h?: number; n?: number }) {
  return <div className="col">{Array.from({ length: n }).map((_, i) => <div key={i} className="skel" style={{ height: h }} />)}</div>;
}

export function Empty({ icon, title, sub, action }: { icon?: React.ReactNode; title: string; sub?: string; action?: React.ReactNode }) {
  return (
    <div className="card flat center col" style={{ alignItems: 'center', padding: '34px 18px', gap: 8 }}>
      {icon && <div className="iconbtn" style={{ width: 58, height: 58, borderRadius: 20 }}>{icon}</div>}
      <b>{title}</b>{sub && <span className="muted small">{sub}</span>}{action}
    </div>
  );
}
