import { sbAnon } from '@/lib/supabase/server';
export async function POST(req: Request) {
  try {
    const { slug, type, data, total } = await req.json();
    if (typeof slug !== 'string' || typeof type !== 'string') return Response.json({ ok: false }, { status: 400 });
    const num = typeof total === 'number' && isFinite(total) ? total : null;
    await sbAnon().rpc('najm_track', { p_slug: slug, p_type: type, p_data: data && typeof data === 'object' ? data : { value: String(data ?? '') }, p_total: num });
    return Response.json({ ok: true });
  } catch { return Response.json({ ok: false }, { status: 400 }); }
}
