'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useUI } from './providers';
import { sb } from '@/lib/supabase/client';
import { PLANS } from '@/lib/plans';
import { REWARDS, rewardProgress, type RewardState } from '@/lib/rewards';

type Prof = { id: string; full_name: string | null; email?: string; phone: string | null; avatar_url?: string | null; credits: number; plan: string; plan_expires_at: string | null; is_admin: boolean; ref_code?: string | null };
type Notif = { id: number; kind: string; title: string; body: string | null; link: string | null; created_at: string; read_at: string | null };

const I = {
  bell: <path d="M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0" />,
  gift: <><rect x="3" y="8" width="18" height="4" rx="1" /><path d="M12 8v13M19 12v9H5v-9M7.5 8a2.5 2.5 0 010-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 010 5" /></>,
  folder: <path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z" />,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0116 0" /></>,
  gear: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z" /></>,
  help: <><circle cx="12" cy="12" r="9" /><path d="M9.1 9a3 3 0 015.8 1c0 2-3 3-3 3M12 17h.01" /></>,
  share: <><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" /></>,
  chat: <path d="M21 12a8 8 0 01-11.6 7.1L3 21l1.9-6.4A8 8 0 1121 12z" />,
  globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 010 18M12 3a14 14 0 000 18" /></>,
  moon: <path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z" />,
  out: <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9" />,
  bolt: <path d="M13 2L3 14h9l-1 8 10-12h-9z" />,
  plus: <path d="M12 5v14M5 12h14" />,
  shield: <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />,
  card: <><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20" /></>,
};
export const Ico = ({ d, s = 18 }: { d: keyof typeof I; s?: number }) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">{I[d]}</svg>;

function ago(iso: string, ar: boolean) {
  const m = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 60) return ar ? `منذ ${m} د` : `${m}m ago`;
  const h = Math.round(m / 60); if (h < 24) return ar ? `منذ ${h} س` : `${h}h ago`;
  const d = Math.round(h / 24); return ar ? `منذ ${d} يوم` : `${d}d ago`;
}

export function AccountBar({ compact = false }: { compact?: boolean } = {}) {
  const { t, lang, setLang, theme, setTheme } = useUI(); const router = useRouter();
  const [p, setP] = useState<Prof | null>(null);
  const [open, setOpen] = useState<'' | 'menu' | 'notif' | 'offers'>('');
  const [notifs, setNotifs] = useState<Notif[] | null>(null);
  const [rw, setRw] = useState<RewardState | null>(null);
  const [msg, setMsg] = useState('');
  const [live, setLive] = useState(0);
  const box = useRef<HTMLDivElement>(null);

  async function load() {
    const s = sb();
    const { data: u } = await s.auth.getUser(); if (!u.user) return;
    const { data } = await s.from('najm_profiles').select('*').eq('id', u.user.id).single();
    if (data) setP({ ...(data as Prof), email: u.user.email });
    const n = await s.from('najm_notifications').select('*').order('id', { ascending: false }).limit(30);
    setNotifs(n.error ? [] : (n.data as Notif[]));
    s.rpc('najm_touch').then(() => {}, () => {});
  }
  useEffect(() => { load(); const iv = setInterval(load, 60000); return () => clearInterval(iv); }, []); // eslint-disable-line
  // live spend while a build runs, then a fresh balance once it is charged
  useEffect(() => {
    const onLive = (e: Event) => setLive(Number((e as CustomEvent).detail) || 0);
    const onDone = () => { setTimeout(load, 900); };
    window.addEventListener('najm-live', onLive); window.addEventListener('najm-credits', onDone);
    return () => { window.removeEventListener('najm-live', onLive); window.removeEventListener('najm-credits', onDone); };
  }, []); // eslint-disable-line
  useEffect(() => {
    const h = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(''); };
    document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h);
  }, []);
  useEffect(() => { if (open === 'offers' && p) rewardProgress(p.id).then(setRw); }, [open, p]);

  if (!p) return null;
  const credits = Math.max(0, p.credits - live);
  const planInfo = PLANS.find((x) => x.id === p.plan) || PLANS[0];
  const active = p.plan !== 'free' && p.plan_expires_at && new Date(p.plan_expires_at) > new Date();
  const total = Math.max(planInfo.credits, p.credits, 1);
  const dots = 20; const lit = Math.max(0, Math.min(dots, Math.round((credits / total) * dots)));
  const unread = (notifs || []).filter((n) => !n.read_at).length;
  const name = p.full_name || p.email?.split('@')[0] || 'Najm';
  const initials = name.trim().slice(0, 1).toUpperCase();

  async function markRead() {
    const ids = (notifs || []).filter((n) => !n.read_at).map((n) => n.id); if (!ids.length) return;
    await sb().from('najm_notifications').update({ read_at: new Date().toISOString() }).in('id', ids);
    setNotifs((x) => (x || []).map((n) => ({ ...n, read_at: n.read_at || new Date().toISOString() })));
  }
  async function claim(kind: string) {
    setMsg('');
    const { data, error } = await sb().rpc('najm_claim_reward', { p_kind: kind });
    if (error) {
      setMsg(/NOT_YET/.test(error.message) ? t('لم تكمل هذه الخطوة بعد', 'Not completed yet') : /ALREADY/.test(error.message) ? t('حصلت عليها سابقاً', 'Already claimed') : t('المكافآت متاحة قريباً', 'Rewards will be live shortly'));
      return;
    }
    setMsg(t(`أُضيفت ${data} نجمة إلى رصيدك`, `Added ${data} stars!`)); load(); if (p) rewardProgress(p.id).then(setRw);
  }
  async function logout() { await sb().auth.signOut(); router.replace('/'); }

  return (
    <div className="abar" ref={box}>
      {!active && !compact && <Link href="/billing" className="ab-up"><Ico d="bolt" s={15} /> <span>{t('ترقية الباقة', 'Upgrade')}</span><b>{t('من 499 جنيهاً', 'from 499')}</b></Link>}
      {!compact && <button className={'ab-ic' + (open === 'offers' ? ' on' : '')} onClick={() => setOpen(open === 'offers' ? '' : 'offers')} aria-label="offers" title={t('العروض', 'Offers')}><Ico d="gift" /><i className="ab-pulse" /></button>}
      <button className={'ab-ic' + (open === 'notif' ? ' on' : '')} onClick={() => { setOpen(open === 'notif' ? '' : 'notif'); }} aria-label="notifications" title={t('الإشعارات', 'Notifications')}><Ico d="bell" />{unread > 0 && <b className="ab-badge">{unread > 9 ? '9+' : unread}</b>}</button>
      {!compact && <Link href="/dashboard" className="ab-ic hide-sm" aria-label="projects" title={t('مشاريعي', 'My projects')}><Ico d="folder" /></Link>}
      <button className={'ab-av' + (open === 'menu' ? ' on' : '')} onClick={() => setOpen(open === 'menu' ? '' : 'menu')} aria-label="account">
        {p.avatar_url ? <img src={p.avatar_url} alt="" /> : <span>{initials}</span>}
      </button>

      {open === 'notif' && (
        <div className="ab-pop ab-notif">
          <div className="ab-pop-h"><b>{t('الإشعارات', 'Notifications')}</b>{unread > 0 && <button className="ab-link" onClick={markRead}>{t('تحديد الكل كمقروء', 'Mark all read')}</button>}</div>
          {notifs && notifs.length > 0 ? (
            <div className="ab-list">{notifs.map((n) => (
              <a key={n.id} href={n.link || '#'} className={'ab-n' + (n.read_at ? '' : ' new')} onClick={(e) => { if (n.link === '#support') { e.preventDefault(); window.dispatchEvent(new Event('najm-support')); setOpen(''); } }}>
                <span className={'ab-n-ic k-' + n.kind}><Ico d={n.kind === 'payment' ? 'card' : n.kind === 'support' ? 'chat' : n.kind === 'reward' ? 'gift' : 'bell'} s={16} /></span>
                <span><b>{n.title}</b>{n.body && <small>{n.body}</small>}<em>{ago(n.created_at, lang === 'ar')}</em></span>
              </a>))}</div>
          ) : (
            <div className="ab-empty"><div className="ab-empty-ic"><Ico d="bell" s={26} /></div><b>{t('لا توجد إشعارات', 'No notifications yet')}</b><p className="muted">{t('ستظهر هنا تحديثات مشاريعك ومدفوعاتك وردود الدعم الفني.', 'Updates on your builds, payments and support show up here. Start with:')}</p>
              <div className="ab-quick"><Link href="/?kind=website" className="ab-q"><Ico d="globe" s={16} /> {t('موقع جديد', 'New website')}</Link><Link href="/?kind=system" className="ab-q"><Ico d="gear" s={16} /> {t('نظام جديد', 'New system')}</Link></div>
            </div>
          )}
        </div>
      )}

      {open === 'offers' && (
        <div className="ab-pop ab-offers">
          <div className="ab-off-hero"><Ico d="gift" s={30} /><div><b>{t('اكسب نجوماً مجانية', 'Earn free stars')}</b><small>{t('أكمل الخطوات لتحصل على المكافأة فوراً', 'Complete steps and claim instantly')}</small></div></div>
          <ol className="ab-steps">
            {REWARDS.map((r) => {
              const st = rw?.[r.kind]; const done = st === 'claimed'; const ready = st === 'ready';
              return (
                <li key={r.kind} className={done ? 'done' : ready ? 'ready' : ''}>
                  <i>{done ? '✓' : ''}</i>
                  <div><b>{t(r.ar, r.en)}</b><small>{t(r.hintAr, r.hintEn)}</small></div>
                  {done ? <span className="ab-got">{t('تم', 'Done')}</span> : ready ? <button className="btn btn-mint sm" onClick={() => claim(r.kind)}>+{r.credits.toLocaleString('en-US')}</button> : <Link className="ab-get" href={r.href} onClick={() => setOpen('')}>+{r.credits.toLocaleString('en-US')}</Link>}
                </li>
              );
            })}
          </ol>
          {msg && <p className="ab-msg">{msg}</p>}
          <Link href="/account?tab=referral" className="ab-ref" onClick={() => setOpen('')}><Ico d="share" s={16} /> {t('ادعُ صديقاً واحصل على 1,000 نجمة عن كل دعوة', 'Invite a friend, earn 1,000 stars each')}</Link>
        </div>
      )}

      {open === 'menu' && (
        <div className="ab-pop ab-menu">
          <div className="ab-me">
            <span className="ab-av big">{p.avatar_url ? <img src={p.avatar_url} alt="" /> : <span>{initials}</span>}</span>
            <div><b>{name}</b><small>{t(planInfo.ar, planInfo.en)}{active ? '' : p.plan !== 'free' ? t(' (منتهية)', ' (expired)') : ''} · <span dir="ltr">{p.email}</span></small></div>
          </div>
          <Link href="/billing" className="ab-cr" onClick={() => setOpen('')}>
            <div className="ab-cr-top"><span><Ico d="bolt" s={15} /> {t('النجوم', 'Stars')}</span><b>{credits.toLocaleString('en-US')} <small>{live > 0 ? t(`(-${live.toLocaleString('en-US')} الآن)`, `(-${live.toLocaleString('en-US')} now)`) : t('المتبقي', 'left')}</small></b></div>
            <div className="ab-dots">{Array.from({ length: dots }).map((_, i) => <i key={i} className={i < lit ? 'on' : ''} />)}</div>
          </Link>
          <div className="ab-row2">
            <Link href="/billing#checkout" className="ab-tile" onClick={() => setOpen('')}><Ico d="plus" s={16} /><span>{t('شحن النجوم', 'Top up stars')}</span><em>{t('شحن', 'Get')}</em></Link>
            <Link href="/billing" className="ab-tile" onClick={() => setOpen('')}><Ico d="bolt" s={16} /><span>{t('جميع النماذج المتقدمة', 'Premium models')}</span><em>{active ? t('مفعّل', 'On') : t('ترقية', 'Get')}</em></Link>
          </div>
          <nav className="ab-items">
            <Link href="/account" onClick={() => setOpen('')}><Ico d="user" /> {t('الملف الشخصي', 'View profile')}</Link>
            <Link href="/account?tab=plan" onClick={() => setOpen('')}><Ico d="card" /> {t('الاشتراك والمدفوعات', 'Subscription & payments')}</Link>
            <Link href="/account?tab=usage" onClick={() => setOpen('')}><Ico d="bolt" /> {t('سجل الاستهلاك', 'Usage history')}</Link>
            <Link href="/account?tab=referral" onClick={() => setOpen('')}><Ico d="share" /> {t('الدعوات', 'Affiliate program')}</Link>
            <button onClick={() => { setOpen(''); window.dispatchEvent(new Event('najm-support')); }}><Ico d="chat" /> {t('الدعم الفني', 'Support chat')}</button>
            <Link href="/#faq" onClick={() => setOpen('')}><Ico d="help" /> {t('مركز المساعدة', 'Help center')}</Link>
            <a href="https://wa.me/201203101104" target="_blank" rel="noreferrer"><Ico d="globe" /> {t('مجتمع نجم', 'Join community')}</a>
            {p.is_admin && <Link href="/admin" onClick={() => setOpen('')}><Ico d="shield" /> {t('لوحة الإدارة', 'Admin console')}</Link>}
            <div className="ab-sep" />
            <button onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}><Ico d="globe" /> {t('اللغة', 'Language')}<em>{lang === 'ar' ? 'العربية' : 'English'}</em></button>
            <button onClick={() => setTheme(theme === 'night' ? 'day' : 'night')}><Ico d="moon" /> {t('المظهر', 'Theme')}<em>{theme === 'night' ? t('داكن', 'Night') : t('فاتح', 'Day')}</em></button>
            <button onClick={logout} className="danger"><Ico d="out" /> {t('تسجيل الخروج', 'Sign out')}</button>
          </nav>
        </div>
      )}
    </div>
  );
}
