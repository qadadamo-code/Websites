import { later } from '@/lib/events';
import { sbAnon } from '@/lib/supabase/server';
import { handleInbound } from '@/lib/inboxServer';
import { tiktokMessage, tiktokSigOk } from '@/lib/inboxTiktok';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** TikTok sends every connected business's messages here, signed with Najm's app secret. The notification names the
 * business; a message for an account nobody connected is acknowledged and dropped, so TikTok does not keep resending it. */
export async function POST(req: Request) {
  const raw = await req.text(), appSecret = process.env.TIKTOK_APP_SECRET || '', secret = process.env.NAJM_CRON_SECRET || '';
  if (!appSecret || !secret || raw.length > 200_000 || !tiktokSigOk(raw, req.headers.get('tiktok-signature'), appSecret)) return new Response('no', { status: 403 });
  let payload: unknown = null; try { payload = JSON.parse(raw); } catch { /* ignored below */ }
  const m = tiktokMessage(payload);
  if (m) later(async () => {
    const { data } = await sbAnon().rpc('najm_inbox_channel_find', { p_secret: secret, p_kind: 'tiktok', p_external: m.account });
    if (typeof data === 'string') await handleInbound(data, m.msg.ext, m.msg.name, m.msg.body, m.msg.extId);
  });
  return Response.json({ ok: true });
}
