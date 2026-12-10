import { sbServer } from '@/lib/supabase/server';
import { sendHooks } from '@/lib/hooks';

export const dynamic = 'force-dynamic';

/** Owner: send a test event to one webhook (or all) and return each delivery's status. */
export async function POST(req: Request) {
  const { projectId, hookId } = (await req.json().catch(() => ({}))) as { projectId?: string; hookId?: number };
  if (typeof projectId !== 'string') return Response.json({ error: 'BAD' }, { status: 400 });
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  const { data: p } = await s.from('najm_projects').select('id').eq('id', projectId).eq('owner', auth.user.id).maybeSingle();
  if (!p) return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
  if (!process.env.NAJM_CRON_SECRET) return Response.json({ error: 'OFF' }, { status: 503 });
  const results = await sendHooks({ projectId }, 'test', {
    message: 'Test event from Najm. Real events look the same, with type order, booking, review or contact.',
    name: 'Test customer', phone: '01000000000', items: [{ name: 'Sample item', qty: 1, price: 100 }],
  }, 100, typeof hookId === 'number' ? hookId : undefined);
  return Response.json({ results }, { headers: { 'cache-control': 'no-store' } });
}
