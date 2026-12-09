import { ImageResponse } from 'next/og';
import { sbAnon } from '@/lib/supabase/server';
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug.toLowerCase();
  const { data } = await sbAnon().rpc('najm_site_brain', { p_slug: slug });
  const b = Array.isArray(data) ? data[0] : data;
  const name: string = b?.name || slug;
  const letter = (/[a-z0-9]/i.test(slug[0]) ? slug[0] : name[0] || 'N').toUpperCase();
  return new ImageResponse(
    (<div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(140deg,#3A0F8C,#1A0B3D)', color: '#fff', fontSize: 300, fontWeight: 800 }}>
      {letter}<div style={{ position: 'absolute', top: 70, right: 90, width: 60, height: 60, borderRadius: 14, background: '#FCBB00', display: 'flex' }} />
    </div>),
    { width: 512, height: 512, headers: { 'cache-control': 'public, max-age=86400' } },
  );
}
