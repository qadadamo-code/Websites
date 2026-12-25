export const dynamic = 'force-dynamic';
export function GET() {
  return Response.json({ build: process.env.VERCEL_GIT_COMMIT_SHA || 'dev' }, { headers: { 'cache-control': 'no-store' } });
}
