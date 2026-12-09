import { genImage, IMG_MODEL } from '@/lib/genimg';

export const maxDuration = 60;
/** Health check for AI images: one fixed photo, cached for a day (cannot be abused to spend money). */
export async function GET() {
  const t = Date.now();
  try {
    const img = await genImage('Egyptian koshary in a deep clay bowl, lentils, rice, pasta, chickpeas, crispy fried onions and tomato sauce on top, 45-degree angle, warm light', 1024, 768, 7, 50_000);
    return new Response(Buffer.from(img.bytes), { headers: { 'content-type': img.type, 'x-najm-model': IMG_MODEL, 'x-najm-ms': String(Date.now() - t), 'cache-control': 'public, s-maxage=86400' } });
  } catch (e) {
    return Response.json({ ok: false, model: IMG_MODEL, error: String((e as Error)?.message || e).slice(0, 500) }, { status: 502, headers: { 'cache-control': 'no-store' } });
  }
}
