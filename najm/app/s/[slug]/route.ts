import { renderSite } from '@/lib/siteRender';
export const revalidate = 30;

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  return renderSite(req, (await params).slug.toLowerCase());
}
