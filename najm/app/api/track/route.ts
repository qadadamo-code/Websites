import { sbAnon } from '@/lib/supabase/server';
import { afterEvent } from '@/lib/events';

export async function POST(req: Request) {
  try {
    const { slug, type, data, total } = await req.json();
    if (typeof slug !== 'string' || typeof type !== 'string') return Response.json({ ok: false }, { status: 400 });
    const num = typeof total === 'number' && isFinite(total) ? total : null;
    const d = data && typeof data === 'object' ? data : { value: String(data ?? '') };
    const { error } = await sbAnon().rpc('najm_track', { p_slug: slug, p_type: type, p_data: d, p_total: num });
    if (!error) afterEvent(slug, type, d, num); // the owner's WhatsApp alert and the webhooks, after the response
    return Response.json({ ok: true });
  } catch { return Response.json({ ok: false }, { status: 400 }); }
}
