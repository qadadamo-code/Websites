import { timingSafeEqual } from 'crypto';
import { later } from '@/lib/events';
import { UUID } from '@/lib/inbox';
import { channelSecret, handleInbound, inboxIn } from '@/lib/inboxServer';
import { tgMessage } from '@/lib/inboxChannels';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const same = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

/** Telegram calls this for every message sent to the owner's bot. The secret header is the one given to Telegram when
 * the bot was connected, so nobody else can post messages into a project's inbox. Telegram gets its 200 at once and
 * the answer is written afterwards, so a slow model never makes Telegram send the same message again. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const key = req.headers.get('x-telegram-bot-api-secret-token') || '';
  if (!UUID.test(id) || !key) return new Response('no', { status: 403 });
  const ch = await channelSecret(id);
  if (!ch || ch.kind !== 'telegram' || !ch.active || !same(key, ch.hook_key)) return new Response('no', { status: 403 });
  const m = tgMessage(await req.json().catch(() => null));
  if (!m) return Response.json({ ok: true });
  const r = await inboxIn(id, m.ext, m.name, m.body, m.extId);
  if (!r) return new Response('retry', { status: 503 });
  later(() => handleInbound(id, m.ext, m.name, m.body, m.extId, m.media, r));
  return Response.json({ ok: true });
}
