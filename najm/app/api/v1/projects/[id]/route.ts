import { apiCall, apiError, apiJson, liveUrl, UUID } from '@/lib/apiV1';

export const dynamic = 'force-dynamic';

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return apiError(404, 'not_found', 'Not found.');
  const r = await apiCall(req, 'project', { project: id });
  if (!r.ok) return r.res;
  const p = (r.data || {}) as { slug?: string | null; domain?: string | null; published?: boolean | null };
  return apiJson({ data: { ...p, live_url: liveUrl(p) } }, r.headers);
}
