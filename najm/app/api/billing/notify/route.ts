import { sbServer } from '@/lib/supabase/server';
import { sendMail, mailReady, adminMail } from '@/lib/mail';
import { waNotify, waReady } from '@/lib/wa';
import { receivedMail, reviewedMail, type PayRow } from '@/lib/billingMail';

export const dynamic = 'force-dynamic';
const UUID = /^[0-9a-f-]{36}$/i;
const waPhone = (p?: string | null) => { const d = (p || '').replace(/\D/g, ''); if (d.length < 10) return ''; return d.startsWith('00') ? d.slice(2) : d.startsWith('0') ? '20' + d.slice(1) : d; };

/**
 * Sends the customer their payment emails and WhatsApp messages (the in-site notification is written by the database).
 *  - kind "received": called by the customer right after submitting a receipt. Only their own fresh pending payments.
 *  - kind "reviewed": called by an admin right after approving or rejecting. Sends to the payment's owner.
 */
export async function POST(req: Request) {
  const s = await sbServer();
  const { data: u } = await s.auth.getUser();
  if (!u.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  const body = await req.json().catch(() => null) as { kind?: string; ids?: string[] } | null;
  const ids = (body?.ids || []).filter((x) => typeof x === 'string' && UUID.test(x)).slice(0, 4);
  if (!ids.length || (body?.kind !== 'received' && body?.kind !== 'reviewed')) return Response.json({ error: 'BAD_REQUEST' }, { status: 400 });

  const { data: rows } = await s.from('najm_payments').select('id,user_id,plan,amount_egp,method,status,created_at,reviewed_at,reference').in('id', ids);
  const pays = (rows || []) as (PayRow & { user_id: string; reviewed_at: string | null })[];
  if (!pays.length) return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
  const owner = pays[0].user_id;
  if (pays.some((p) => p.user_id !== owner)) return Response.json({ error: 'BAD_REQUEST' }, { status: 400 });

  let email = ''; let name = ''; let phone = ''; let mail: ReturnType<typeof receivedMail>;
  if (body.kind === 'received') {
    // the customer themselves, and only for receipts sent in the last 15 minutes that are still waiting
    if (owner !== u.user.id) return Response.json({ error: 'FORBIDDEN' }, { status: 403 });
    const fresh = pays.filter((p) => p.status === 'pending' && Date.now() - new Date(p.created_at).getTime() < 15 * 60_000);
    if (!fresh.length) return Response.json({ ok: true, skipped: 'stale' });
    const { data: pr } = await s.from('najm_profiles').select('full_name,phone').eq('id', owner).maybeSingle();
    email = u.user.email || ''; name = pr?.full_name || ''; phone = pr?.phone || '';
    mail = receivedMail(name, fresh);
    if (mailReady()) await adminMail('إيصال دفع جديد بانتظار المراجعة', [['العميل', name || '-'], ['البريد', email || '-'], ['الباقة', fresh.map((p) => p.plan).join(' + ')], ['المبلغ', fresh.reduce((n, p) => n + p.amount_egp, 0).toLocaleString('en-US') + ' EGP'], ['الطريقة', fresh[0].method]]);
  } else {
    const { data: me } = await s.from('najm_profiles').select('is_admin').eq('id', u.user.id).maybeSingle();
    if (!me?.is_admin) return Response.json({ error: 'FORBIDDEN' }, { status: 403 });
    const done = pays.filter((p) => p.status !== 'pending' && p.method !== 'paddle' && p.reviewed_at && Date.now() - new Date(p.reviewed_at).getTime() < 15 * 60_000);
    if (!done.length) return Response.json({ ok: true, skipped: 'stale' });
    const { data: users } = await s.rpc('najm_admin_users_v5');
    const cu = ((users || []) as { id: string; email: string; full_name: string | null; phone: string | null }[]).find((x) => x.id === owner);
    email = cu?.email || ''; name = cu?.full_name || ''; phone = cu?.phone || '';
    mail = reviewedMail(name, done, done[0].status === 'approved');
  }

  const out = { email: 'skipped', whatsapp: 'skipped' };
  if (email && mailReady()) out.email = (await sendMail(email, mail.subject, mail.html, mail.text)).ok ? 'sent' : 'failed';
  const to = waPhone(phone);
  if (to && waReady()) out.whatsapp = (await waNotify(to, mail.wa)).ok ? 'sent' : 'failed';
  return Response.json({ ok: true, ...out });
}
