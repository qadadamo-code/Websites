import { later } from '@/lib/events';
import { UUID } from '@/lib/inbox';
import { META_KINDS, metaComments, metaMessages, type MetaKind } from '@/lib/inboxChannels';
import { channelSecret, handleInbound } from '@/lib/inboxServer';
import { metaSigOk, sameKey } from '@/lib/metaSig';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

async function channel(id: string) {
  if (!UUID.test(id)) return null;
  const ch = await channelSecret(id);
  return ch && ch.active && (META_KINDS as readonly string[]).includes(ch.kind) ? ch : null;
}

/** Meta checks the address once when the owner saves it in their app: it sends the verify token we showed them. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const q = new URL(req.url).searchParams, ch = await channel((await params).id);
  const token = q.get('hub.verify_token') || '', challenge = q.get('hub.challenge') || '';
  if (!ch || q.get('hub.mode') !== 'subscribe' || !sameKey(token, ch.hook_key) || !/^[\w.-]{1,200}$/.test(challenge)) return new Response('no', { status: 403 });
  return new Response(challenge, { headers: { 'content-type': 'text/plain' } });
}

/** A notification from the owner's Meta app. It counts only when it is signed with their app secret and names the
 * account they connected. Meta gets its 200 at once; answers are written afterwards. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id, raw = await req.text();
  if (raw.length > 400_000) return new Response('no', { status: 413 });
  const ch = await channel(id);
  if (!ch || !metaSigOk(raw, req.headers.get('x-hub-signature-256'), ch.secret?.app_secret || '')) return new Response('no', { status: 403 });
  let payload: unknown = null; try { payload = JSON.parse(raw); } catch { /* ignored below */ }
  const msgs = [...metaMessages(ch.kind as MetaKind, ch.external_id, payload), ...metaComments(ch.kind as MetaKind, ch.external_id, payload)].slice(0, 20);
  if (msgs.length) later(async () => { for (const m of msgs) await handleInbound(id, m.ext, m.name, m.body, m.extId, m.media); });
  return Response.json({ ok: true });
}
