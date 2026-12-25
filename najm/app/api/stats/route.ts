import { sbAnon } from '@/lib/supabase/server';

export const revalidate = 60;
/** Public platform counters (real numbers, cached for a minute). */
export async function GET() {
  const { data } = await sbAnon().rpc('najm_public_stats');
  return Response.json(data || { users: 0, projects: 0, published: 0, events: 0 }, { headers: { 'cache-control': 'public, s-maxage=60, stale-while-revalidate=300' } });
}
