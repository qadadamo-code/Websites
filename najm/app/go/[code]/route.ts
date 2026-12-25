import { NextResponse } from 'next/server';
import { sbServer } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
/** Tracked link behind a QR code: counts the scan, remembers the source for 30 days, then opens the target page. */
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const clean = (code || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40);
  let target = '/';
  try {
    const s = await sbServer();
    const { data } = await s.rpc('najm_link_hit', { p_code: clean });
    if (typeof data === 'string' && data.startsWith('/') && !data.startsWith('//')) target = data;
  } catch { /* fall back to home */ }
  const res = NextResponse.redirect(new URL(target, req.url), 302);
  if (clean) res.cookies.set('najm-src', clean, { maxAge: 30 * 86400, path: '/', sameSite: 'lax' });
  return res;
}
