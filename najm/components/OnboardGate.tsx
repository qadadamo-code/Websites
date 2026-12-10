'use client';
import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { sb } from '@/lib/supabase/client';

// Sends a signed-in account that has not seen the welcome questions to /welcome, once.
// Never interrupts building, paying, published sites or the admin console.
const SKIP = /^\/(welcome|build|s|p|go|admin|auth|login|signup|billing|tools|status|privacy|terms|refund)(\/|$)/;
export function OnboardGate() {
  const path = usePathname() || '/';
  const router = useRouter();
  useEffect(() => {
    if (SKIP.test(path)) return;
    let off = false;
    (async () => {
      try {
        const { data } = await sb().auth.getSession();
        const u = data.session?.user; if (!u || off) return;
        if (localStorage.getItem('najm-ob-' + u.id)) return;
        const { data: row, error } = await sb().from('najm_onboarding').select('user_id').eq('user_id', u.id).maybeSingle();
        if (off || error) return;
        if (row) { localStorage.setItem('najm-ob-' + u.id, '1'); return; }
        router.replace('/welcome?next=' + encodeURIComponent(path + location.search));
      } catch { /* offline or private mode: do not block */ }
    })();
    return () => { off = true; };
  }, [path, router]);
  return null;
}
