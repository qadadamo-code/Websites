import { apiCall, apiJson, liveUrl } from '@/lib/apiV1';

export const dynamic = 'force-dynamic';

type P = { slug?: string | null; domain?: string | null; published?: boolean | null };

export async function GET(req: Request) {
  const r = await apiCall(req, 'projects');
  if (!r.ok) return r.res;
  const list = (Array.isArray(r.data) ? r.data : []) as P[];
  return apiJson({ data: list.map((p) => ({ ...p, live_url: liveUrl(p) })) }, r.headers);
}
