import { sbAnon } from '@/lib/supabase/server';
import { aiReport } from '@/lib/report';
import { waNotify, waReady } from '@/lib/wa';

export const maxDuration = 300;

export async function GET(req: Request) {
  const secret = process.env.NAJM_CRON_SECRET || '';
  const cron = process.env.CRON_SECRET || '';
  if (!secret || cron.length < 16 || req.headers.get('authorization') !== `Bearer ${cron}`) return new Response('unauthorized', { status: 401 });
  const weekly = new Date().getUTCDay() === 4; // Thursday night = weekly summary too (Egyptian weekend starts Friday)
  const sb = sbAnon();
  let done = 0;
  const { data: targets } = await sb.rpc('najm_wa_report_targets', { p_secret: secret });
  for (const period of weekly ? (['day', 'week'] as const) : (['day'] as const)) {
    const { data, error } = await sb.rpc('najm_cron_digest', { p_secret: secret, p_hours: period === 'week' ? 168 : 24 });
    if (error) return Response.json({ error: error.message }, { status: 500 });
    for (const row of data || []) {
      const r = await aiReport(row.name, row.memory, row.events || [], period);
      await sb.rpc('najm_cron_save', { p_secret: secret, p_project: row.project_id, p_body: r.body, p_stats: r.stats, p_period: period });
      if (waReady()) {
        const t = (targets || []).find((x: { project_id: string }) => x.project_id === row.project_id);
        if (t) await waNotify(t.phone, `*شهاب:* ${period === 'week' ? 'تقرير الأسبوع' : 'تقرير الليلة'} لـ ${row.name}\n\n${r.body}`);
      }
      done++;
    }
  }
  const { data: archived } = await sb.rpc('najm_cron_archive', { p_secret: secret });
  const { data: expiry } = await sb.rpc('najm_cron_expiry', { p_secret: secret }); // in-site reminder 3 days before a plan ends
  return Response.json({ ok: true, reports: done, archived, expiry });
}
