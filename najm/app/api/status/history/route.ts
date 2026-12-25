import { sbAnon } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

/** Public status history: daily availability for 30 days per service, open incidents and recent closed ones. */
export async function GET() {
  const { data, error } = await sbAnon().rpc('najm_status_public');
  if (error) return Response.json({ days: [], open: [], past: [], since: null }, { headers: { 'cache-control': 'public, s-maxage=60' } });
  return Response.json(data, { headers: { 'cache-control': 'public, s-maxage=60, stale-while-revalidate=60' } });
}
