import { sbServer } from '@/lib/supabase/server';
import { adminMail, mailReady } from '@/lib/mail';

export const dynamic = 'force-dynamic';
/** Tells the owner mailbox that a new account was created. Only fires for accounts younger than 15 minutes. */
export async function POST() {
  const s = await sbServer();
  const { data: u } = await s.auth.getUser();
  if (!u.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  if (Date.now() - new Date(u.user.created_at).getTime() > 15 * 60_000) return Response.json({ ok: true, skipped: 'old' });
  if (!mailReady()) return Response.json({ ok: true, skipped: 'mail' });
  const { data: pr } = await s.from('najm_profiles').select('full_name,phone').eq('id', u.user.id).maybeSingle();
  const r = await adminMail('مستخدم جديد سجّل في نجم', [['الاسم', pr?.full_name || '-'], ['البريد', u.user.email || '-'], ['الهاتف', pr?.phone || '-'], ['طريقة الدخول', String(u.user.app_metadata?.provider || 'email')]]);
  return Response.json({ ok: r.ok });
}
