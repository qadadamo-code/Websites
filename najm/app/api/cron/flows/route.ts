import { timingSafeEqual } from 'node:crypto';
import { resumeWaits } from '@/lib/flows';

export const maxDuration = 300;

// Called by the database scheduler (pg_cron, every 5 minutes, only when a wait is due) to carry on waiting automations.
export async function POST(req: Request) {
  const secret = process.env.NAJM_CRON_SECRET || '';
  const got = req.headers.get('x-najm-secret') || '';
  const ok = secret.length >= 16 && got.length === secret.length && timingSafeEqual(Buffer.from(got), Buffer.from(secret));
  if (!ok) return new Response('unauthorized', { status: 401 });
  const resumed = await resumeWaits();
  return Response.json({ ok: true, resumed });
}
