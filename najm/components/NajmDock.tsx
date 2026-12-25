'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { House, LayoutGrid, LifeBuoy, Mic, MessageCircle, Plus, X } from 'lucide-react';
import { NajmChar } from '@/components/NajmChar';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';

// One Najm for every screen: a single button that opens voice, support and a new project.
// On a phone a signed-in account gets a three-item dock: home, Najm, projects.
const HIDE = /^\/(build|s|p|go|admin|auth|welcome|login|signup|billing)(\/|$)/;
export function NajmDock() {
  const { t } = useUI(); const path = usePathname() || '/'; const router = useRouter();
  const [uid, setUid] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [sup, setSup] = useState(false); const [call, setCall] = useState(false); const busy = sup || call; // support panel or a call is open
  const sheet = useRef<HTMLDivElement>(null);
  const voice = !!process.env.NEXT_PUBLIC_NAJM_VOICE_AGENT;

  useEffect(() => { sb().auth.getSession().then(({ data }) => setUid(data.session?.user?.id || null)).catch(() => {}); setOpen(false); }, [path]);
  useEffect(() => {
    const u = (e: Event) => setUnread(Number((e as CustomEvent).detail) || 0);
    const b = (e: Event) => setSup(!!(e as CustomEvent).detail); const c = (e: Event) => setCall(!!(e as CustomEvent).detail);
    window.addEventListener('najm-unread', u); window.addEventListener('najm-busy', b); window.addEventListener('najm-call', c);
    return () => { window.removeEventListener('najm-unread', u); window.removeEventListener('najm-busy', b); window.removeEventListener('najm-call', c); };
  }, []);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    const c = (e: MouseEvent) => { if (sheet.current && !sheet.current.contains(e.target as Node) && !(e.target as HTMLElement).closest('.nd-star')) setOpen(false); };
    window.addEventListener('keydown', k); window.addEventListener('mousedown', c);
    return () => { window.removeEventListener('keydown', k); window.removeEventListener('mousedown', c); };
  }, [open]);

  // On the phone home page the floating button must not sit on the request box: it waits until the box is out of view.
  const [near, setNear] = useState(false);
  useEffect(() => {
    setNear(false);
    if (path !== '/' || !('IntersectionObserver' in window)) return;
    const el = document.querySelector('.stage .composer'); if (!el) return;
    const io = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { threshold: 0.15 });
    io.observe(el); return () => io.disconnect();
  }, [path]);
  if (HIDE.test(path)) return null;
  const fire = (name: string) => { setOpen(false); window.dispatchEvent(new Event(name)); };
  const fresh = () => { setOpen(false); if (path === '/') { window.scrollTo({ top: 0, behavior: 'smooth' }); (document.querySelector('.composer textarea') as HTMLTextAreaElement | null)?.focus(); } else router.push('/'); };
  const star = (
    <button className={'nd-star' + (open ? ' on' : '')} onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="menu" aria-label={t('نجم: كيف أساعدك؟', 'Najm: how can I help?')}>
      <span className="nd-orb" aria-hidden><i /><i />{open ? <X size={20} color="#fff" /> : <NajmChar size={36} mood={unread > 0 ? 'happy' : 'idle'} />}</span>
      {unread > 0 && !open && <b>{unread}</b>}
    </button>);
  return (
    <div className={'nd' + (uid ? ' in' : '') + (busy ? ' busy' : '') + (near && !open ? ' near' : '')}>
      {open && (
        <div className="nd-sheet" ref={sheet} role="menu" aria-label={t('نجم', 'Najm')}>
          <p className="nd-hi">{t('أنا نجم. كيف أساعدك؟', 'I am Najm. How can I help?')}</p>
          {voice && <button role="menuitem" onClick={() => fire('najm-voice')}><span><Mic size={18} /></span><div><b>{t('تحدّث معي', 'Talk to me')}</b><small>{t('أشرح لك وأنفّذ معك على الشاشة', 'I explain and do it with you on screen')}</small></div></button>}
          <button role="menuitem" onClick={fresh}><span><Plus size={18} /></span><div><b>{t('مشروع جديد', 'New project')}</b><small>{t('صِف ما تريد وسأبنيه', 'Describe it and I will build it')}</small></div></button>
          <Link role="menuitem" href="/help" onClick={() => setOpen(false)}><span><LifeBuoy size={18} /></span><div><b>{t('مركز المساعدة', 'Help centre')}</b><small>{t('إجابات سريعة عن النجوم والنشر والمزيد', 'Quick answers on stars, publishing and more')}</small></div></Link>
          {uid && <button role="menuitem" onClick={() => fire('najm-support')}><span><MessageCircle size={18} /></span><div><b>{t('اسأل نجم أو الدعم', 'Ask Najm or support')}</b><small>{unread > 0 ? t(`${unread} رسالة جديدة`, `${unread} new`) : t('سؤال أو مشكلة في حسابك', 'A question or a problem')}</small></div></button>}
        </div>)}
      {uid ? (
        <nav className="nd-dock" aria-label={t('التنقل', 'Navigation')}>
          <Link href="/" className={path === '/' ? 'on' : ''} aria-current={path === '/' ? 'page' : undefined}><House size={21} /><small>{t('الرئيسية', 'Home')}</small></Link>
          {star}
          <Link href="/dashboard" className={path.startsWith('/dashboard') ? 'on' : ''} aria-current={path.startsWith('/dashboard') ? 'page' : undefined}><LayoutGrid size={21} /><small>{t('مشاريعي', 'Projects')}</small></Link>
        </nav>) : star}
    </div>
  );
}
