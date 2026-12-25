import { sbAnon } from '@/lib/supabase/server';
import { visitorKey, allowStrict } from '@/lib/rateLimit';

export const dynamic = 'force-dynamic';

/** Incoming webhook for one workflow: POST JSON to /api/flows/hook/<token>. The flow's actions get the JSON fields.
 *  Optional header Idempotency-Key makes a repeated call run the flow only once. */
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const token = (await params).token;
  const secret = process.env.NAJM_CRON_SECRET;
  if (!secret || !/^[0-9a-f]{20,64}$/.test(token)) return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
  if (!(await allowStrict('flowhook:' + visitorKey(req), 3600, 120)) || !(await allowStrict('flowhook:t:' + token, 3600, 300))) return Response.json({ error: 'RATE' }, { status: 429 });
  const raw = await req.text();
  if (raw.length > 20000) return Response.json({ error: 'TOO_LARGE' }, { status: 413 });
  let body: unknown = {};
  try { body = raw ? JSON.parse(raw) : {}; } catch { return Response.json({ error: 'BAD_JSON' }, { status: 400 }); }
  const data = body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : { value: body };
  const { data: f } = await sbAnon().rpc('najm_flow_by_token', { p_secret: secret, p_token: token });
  const flow = f as { id: number; project_id: string } | null;
  if (!flow) return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
  const idem = (req.headers.get('idempotency-key') || '').slice(0, 80);
  const { fireFlows } = await import('@/lib/flows');
  const [run] = await fireFlows({ projectId: flow.project_id }, 'webhook', data, { onlyId: flow.id, key: idem ? 'hook:' + idem : null });
  return Response.json({ ok: true, status: run?.status || 'skipped' });
}
