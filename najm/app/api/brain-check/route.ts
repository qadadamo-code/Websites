import { understand, pickModel, ledgerBlock } from '@/lib/brain';

export const maxDuration = 30;
/** Health check for the understanding step: one fixed sample conversation, cached for a day (cannot be abused to spend money). */
export async function GET(req: Request) {
  // Each run is a paid model call, so only the scheduled check (Vercel cron secret) or the server secret may start it.
  const auth = req.headers.get('authorization') || '';
  const cron = process.env.CRON_SECRET || '', own = process.env.NAJM_CRON_SECRET || '';
  if (!((cron.length >= 16 && auth === `Bearer ${cron}`) || (own.length >= 16 && auth === `Bearer ${own}`))) return new Response('unauthorized', { status: 401 });
  const t = Date.now();
  const text = 'عايز باسورد لكل صفحة شريك، ومفيش معاملة شريك يدوي، واللوجو برضو غلط';
  const u = await understand({
    text, kind: 'system', isEdit: true, prev: [], lessons: [], banned: [], timeoutMs: 20_000,
    earlier: [
      'عايز سيستم لشركة تصميم، اللوجو والهوية موجودين في الرابط اللي بعته، والعملات دولار وريال سعودي، وكل شريك ليه مدخرات ومسحوبات',
      'عايز صفحة خاصة لكل شريك مايشوفهاش الشريك التاني، وتقسيم الأرباح تلقائي، واللوجو خطأ',
    ],
  });
  const model = pickModel({ kind: 'system', isEdit: true, paid: true, plan: 'pro', balance: 9000, u, hasFiles: false, text });
  return Response.json({ ok: u.ok, ms: Date.now() - t, model, understanding: u, brief: ledgerBlock(u, { links: [], logos: [] }) }, { status: u.ok ? 200 : 502, headers: { 'cache-control': 'no-store' } });
}
