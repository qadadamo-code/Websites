import { sbAnon } from '@/lib/supabase/server';
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug.toLowerCase();
  const { data } = await sbAnon().rpc('najm_site_brain', { p_slug: slug });
  const b = Array.isArray(data) ? data[0] : data;
  const name = b?.name || 'najm';
  const color = (b?.memory?.brand_color as string) || '#1A0B3D';
  return Response.json({
    name, short_name: name.slice(0, 18), start_url: `/s/${slug}`, scope: `/s/${slug}`, display: 'standalone',
    background_color: color, theme_color: color, lang: 'ar', dir: 'auto',
    icons: [{ src: `/s/${slug}/icon`, sizes: '512x512', type: 'image/png', purpose: 'any maskable' }],
  }, { headers: { 'content-type': 'application/manifest+json', 'cache-control': 'public, max-age=300' } });
}
