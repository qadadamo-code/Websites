import { sbServer } from '@/lib/supabase/server';
import { allowStrict } from '@/lib/rateLimit';
import { UUID, cleanText } from '@/lib/inbox';
import { channelSecret, deliver, inboxMark, inboxReady } from '@/lib/inboxServer';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

/** POST {conv, body, note?}: a team member answers a customer (or leaves an internal note). The database checks that
 * the member belongs to the project; the answer is then sent on the conversation's channel with the stored credentials. */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { conv?: unknown; body?: unknown; note?: unknown };
  const conv = typeof b.conv === 'string' && UUID.test(b.conv) ? b.conv : '';
  const body = cleanText(b.body);
  if (!conv || !body) return Response.json({ error: 'BAD_INPUT' }, { status: 400 });
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  if (!inboxReady()) return Response.json({ error: 'NOT_CONFIGURED' }, { status: 503 });
  if (!(await allowStrict('inbox:' + auth.user.id, 60, 40))) return Response.json({ error: 'RATE' }, { status: 429 });
  const { data, error } = await s.rpc('najm_inbox_reply', { p_conv: conv, p_body: body, p_note: b.note === true });
  if (error) return Response.json({ error: /FORBIDDEN/.test(error.message) ? 'FORBIDDEN' : 'NOT_READY' }, { status: /FORBIDDEN/.test(error.message) ? 403 : 503 });
  const r = data as { msg: number; note: boolean; channel?: string; ext?: string };
  if (r.note || !r.channel || !r.ext) return Response.json({ ok: true, msg: r.msg });
  const ch = await channelSecret(r.channel);
  const d = ch ? await deliver(ch, r.ext, body) : { ok: false, error: 'CHANNEL_OFF' as string, extId: undefined };
  if (!d.ok) { await inboxMark(r.msg, 'failed'); return Response.json({ ok: false, msg: r.msg, error: d.error || 'SEND_FAILED' }); }
  if (d.extId) await inboxMark(r.msg, 'sent', d.extId);
  return Response.json({ ok: true, msg: r.msg });
}
