import { sbAnon } from '@/lib/supabase/server';
import { allow, visitorKey } from '@/lib/rateLimit';

// A site visitor added or removed a product from their wishlist. Only the product name is counted, so the owner
// sees what people want most; nothing about the visitor is stored.
export async function POST(req: Request) {
  try {
    const { slug, item, on } = await req.json();
    if (typeof slug !== 'string' || typeof item !== 'string' || !item.trim() || item.length > 120) return Response.json({ ok: false }, { status: 400 });
    if (!(await allow('wish:' + visitorKey(req), 600, 40))) return Response.json({ ok: false, error: 'RATE' }, { status: 429 });
    await sbAnon().rpc('najm_wish_track', { p_slug: slug.slice(0, 80), p_item: item.trim(), p_on: on !== false });
    return Response.json({ ok: true });
  } catch { return Response.json({ ok: false }, { status: 400 }); }
}
