import { apiCall, apiJson } from '@/lib/apiV1';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const r = await apiCall(req, 'me');
  if (!r.ok) return r.res;
  return apiJson({ data: r.data }, r.headers);
}
