import { sbServer } from '@/lib/supabase/server';
import { allowStrict } from '@/lib/rateLimit';
import { channelSecret, fetchMedia } from '@/lib/inboxServer';
import type { Media } from '@/lib/inboxChannels';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

/** GET: the photo, voice note, video or file a customer sent in one message. Only the project's owner and the team
 * members who may read its conversations get it: the message is read as the signed-in person, so the database decides. */
export async function GET(_req: Request, { params }: { params: Promise<{ msg: string }> }) {
  const id = (await params).msg;
  if (!/^[0-9]{1,15}$/.test(id)) return new Response('no', { status: 400 });
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return new Response('no', { status: 401 });
  if (!(await allowStrict('inboxmedia:' + auth.user.id, 60, 60))) return new Response('no', { status: 429 });
  const { data } = await s.from('najm_inbox_msgs').select('media,conv:najm_inbox_convs(channel_id)').eq('id', Number(id)).eq('dir', 'in').maybeSingle();
  const row = data as { media: Media | null; conv: { channel_id: string } | { channel_id: string }[] | null } | null;
  const channelId = Array.isArray(row?.conv) ? row?.conv[0]?.channel_id : row?.conv?.channel_id;
  if (!row?.media || !channelId) return new Response('no', { status: 404 });
  const ch = await channelSecret(channelId);
  if (!ch || !ch.active) return new Response('no', { status: 410 });
  return (await fetchMedia(ch, row.media)) || new Response('no', { status: 502 });
}
