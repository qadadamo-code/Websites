import { apiCall, apiError, apiJson, UUID } from '@/lib/apiV1';

export const dynamic = 'force-dynamic';

const TYPES = ['order', 'booking', 'review', 'contact', 'whatsapp', 'visit', 'all'];

// Orders and other events your published site received, newest first.
// ?since=ISO time (only newer), ?limit=1..200 (default 50), ?type=order (default) | booking | contact | review | whatsapp | visit | all
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return apiError(404, 'not_found', 'Not found.');
  const q = new URL(req.url).searchParams;
  const since = q.get('since');
  if (since && Number.isNaN(Date.parse(since))) return apiError(400, 'bad_request', 'since must be an ISO 8601 date or time.');
  const limRaw = q.get('limit');
  const limit = limRaw == null ? 50 : Number(limRaw);
  if (!Number.isInteger(limit) || limit < 1 || limit > 200) return apiError(400, 'bad_request', 'limit must be a whole number from 1 to 200.');
  const type = (q.get('type') || 'order').toLowerCase();
  if (!TYPES.includes(type)) return apiError(400, 'bad_request', 'type must be one of: ' + TYPES.join(', ') + '.');
  const r = await apiCall(req, 'orders', { project: id, since: since ? new Date(since).toISOString() : null, limit, type });
  if (!r.ok) return r.res;
  const list = Array.isArray(r.data) ? r.data : [];
  return apiJson({ data: list, count: list.length }, r.headers);
}
