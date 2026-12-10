'use client';
import { useEffect, useState } from 'react';
import { sb } from '@/lib/supabase/client';
type A = { id: number; title: string; body: string | null; link: string | null; cta: string | null; plan: string | null };
/** Admin-managed bar at the top of the site (offers, new features). Dismissed per announcement. */
export function Announce() {
  const [a, setA] = useState<A | null>(null);
  useEffect(() => {
    let off = false;
    (async () => {
      try {
        const s = sb();
        const { data } = await s.from('najm_announcements').select('id,title,body,link,cta,plan').order('id', { ascending: false }).limit(5);
        if (!data?.length) return;
        let plan = 'free';
        if (data.some((x) => x.plan)) {
          const { data: u } = await s.auth.getUser();
          if (u.user) { const { data: p } = await s.from('najm_profiles').select('plan,plan_expires_at').eq('id', u.user.id).maybeSingle(); if (p && p.plan !== 'free' && p.plan_expires_at && new Date(p.plan_expires_at) > new Date()) plan = p.plan; }
        }
        let seen: string[] = []; try { seen = JSON.parse(localStorage.getItem('najm-ann') || '[]'); } catch { /* storage blocked */ }
        const pick = (data as A[]).find((x) => (!x.plan || x.plan === plan) && !seen.includes(String(x.id)));
        if (pick && !off) setA(pick);
      } catch { /* table not ready */ }
    })();
    return () => { off = true; };
  }, []);
  if (!a) return null;
  const close = () => { try { const seen = JSON.parse(localStorage.getItem('najm-ann') || '[]'); localStorage.setItem('najm-ann', JSON.stringify([...seen, String(a.id)].slice(-30))); } catch { /* storage blocked */ } setA(null); };
  const safe = a.link && (a.link.startsWith('/') || a.link.startsWith('https://')) ? a.link : null;
  return (
    <div className="ann" role="status">
      <b dir="auto">{a.title}</b>{a.body && <span dir="auto">{a.body}</span>}
      {safe && <a href={safe}>{a.cta || '←'}</a>}
      <button onClick={close} aria-label="close">✕</button>
    </div>
  );
}
