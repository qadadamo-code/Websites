import { NextResponse } from 'next/server';
import { sbServer } from '@/lib/supabase/server';

// OAuth (Google) and email links land here: swap the code for a session, then continue.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get('code');
  const raw = url.searchParams.get('next') || '/dashboard';
  const next = raw.startsWith('/') && !raw.startsWith('//') ? raw : '/dashboard';
  if (code) {
    const s = await sbServer();
    const { error } = await s.auth.exchangeCodeForSession(code);
    if (!error) {
      await s.rpc('najm_ensure_profile', { p_name: null, p_phone: null });
      // Two-step verification: the authenticator code comes before the page the link was for.
      const { data: aal } = await s.auth.mfa.getAuthenticatorAssuranceLevel();
      if (aal && aal.nextLevel === 'aal2' && aal.currentLevel !== 'aal2') return NextResponse.redirect(new URL('/login?mfa=1&next=' + encodeURIComponent(next), url.origin));
      return NextResponse.redirect(new URL(next, url.origin));
    }
  }
  return NextResponse.redirect(new URL('/login?error=link', url.origin));
}
