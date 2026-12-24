import { allow, allowStrict, visitorKey } from '@/lib/rateLimit';
import { UUID, VISITOR_ID, cleanText } from '@/lib/inbox';
import { channelSecret, handleInbound, inboxBrain, visitorFeed } from '@/lib/inboxServer';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// The chat window an owner puts on any website of theirs with one line of code. It is called from other origins, with
// no session: the visitor's own random key is the only thing that opens their conversation.
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400', 'cache-control': 'no-store' };
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: CORS });

async function widget(id: string) {
  if (!UUID.test(id)) return null;
  const ch = await channelSecret(id);
  return ch && ch.kind === 'widget' && ch.active ? ch : null;
}

export function OPTIONS() { return new Response(null, { status: 204, headers: CORS }); }

/** GET ?config=1: the business name for the window's header. GET ?vid=&after=: the visitor's own conversation. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id, u = new URL(req.url);
  if (!(await allow('widgetget:' + id + ':' + visitorKey(req), 3600, 1500))) return json({ error: 'RATE' }, 429);
  const ch = await widget(id);
  if (!ch) return json({ error: 'NOT_FOUND' }, 404);
  if (u.searchParams.get('config') === '1') { const b = await inboxBrain(ch.project); return json({ name: b?.name || '' }); }
  const vid = u.searchParams.get('vid') || '', after = Number(u.searchParams.get('after'));
  if (!VISITOR_ID.test(vid) || !Number.isFinite(after)) return json({ mode: 'ai', msgs: [] });
  return json((await visitorFeed(id, vid, Math.trunc(after))) || { mode: 'ai', msgs: [] });
}

/** POST {vid, text}: the visitor's message. Answers {mode: 'ai', reply} or {mode: 'human'} when the team answers. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const b = (await req.json().catch(() => ({}))) as { vid?: unknown; text?: unknown; name?: unknown };
  const vid = typeof b.vid === 'string' && VISITOR_ID.test(b.vid) ? b.vid : '', text = cleanText(b.text, 1200);
  if (!vid || !text) return json({ error: 'BAD_INPUT' }, 400);
  if (!(await allowStrict('widget:' + id + ':' + visitorKey(req), 3600, 40))) return json({ error: 'RATE' }, 429);
  if (!(await widget(id))) return json({ error: 'NOT_FOUND' }, 404);
  const r = await handleInbound(id, vid, cleanText(b.name, 80), text, null);
  if (r.limited) return json({ error: 'RATE' }, 429);
  if (!r.ok) return json({ error: 'NOT_READY' }, 503);
  return json(r.reply && r.mode === 'ai' ? { mode: 'ai', reply: r.reply } : { mode: 'human', reply: r.reply || '' });
}
