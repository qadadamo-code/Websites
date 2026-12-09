import { sbAnon } from '@/lib/supabase/server';
import { aiReport } from '@/lib/report';

export const maxDuration = 300;

export async function GET(req: Request) {
  const secret = process.env.NAJM_CRON_SECRET || '';
  if (!secret || req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) return new Response('unauthorized', { status: 401 });
  const weekly = new Date().getUTCDay() === 4; // Thursday night = weekly summary too (Egyptian weekend starts Friday)
  const sb = sbAnon();
  let done = 0;
  for (const period of weekly ? (['day', 'week'] as const) : (['day'] as const)) {
    const { data, error } = await sb.rpc('najm_cron_digest', { p_secret: secret, p_hours: period === 'week' ? 168 : 24 });
    if (error) return Response.json({ error: error.message }, { status: 500 });
    for (const row of data || []) {
      const r = await aiReport(row.name, row.memory, row.events || [], period);
      await sb.rpc('najm_cron_save', { p_secret: secret, p_project: row.project_id, p_body: r.body, p_stats: r.stats, p_period: period });
      done++;
    }
  }
  const { data: archived } = await sb.rpc('najm_cron_archive', { p_secret: secret });
  return Response.json({ ok: true, reports: done, archived });
}
