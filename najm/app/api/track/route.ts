import { sbAnon } from '@/lib/supabase/server';
import { afterEvent } from '@/lib/events';
import { allow, visitorKey } from '@/lib/rateLimit';

export async function POST(req: Request) {
  try {
    const { slug, type, data, total } = await req.json();
    if (typeof slug !== 'string' || typeof type !== 'string') return Response.json({ ok: false }, { status: 400 });
    const num = typeof total === 'number' && isFinite(total) ? total : null;
    const d = data && typeof data === 'object' ? data : { value: String(data ?? '') };
    // Visits are cheap; orders, bookings and messages trigger the owner's alerts and webhooks, so each visitor gets a small budget.
    if (type !== 'visit' && !(await allow('track:' + visitorKey(req), 600, 15))) return Response.json({ ok: false, error: 'RATE' }, { status: 429 });
    const { data: saved, error } = await sbAnon().rpc('najm_track', { p_slug: slug, p_type: type, p_data: d, p_total: num });
    // Only an event the database actually recorded alerts the owner (it skips unpublished sites and floods).
    if (!error && saved !== false) afterEvent(slug, type, d, num); // the owner's WhatsApp alert and the webhooks, after the response
    return Response.json({ ok: true });
  } catch { return Response.json({ ok: false }, { status: 400 }); }
}
