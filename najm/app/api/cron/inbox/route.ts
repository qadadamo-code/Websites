import { timingSafeEqual } from 'node:crypto';
import { sbAnon } from '@/lib/supabase/server';
import { mailReady, sendMail } from '@/lib/mail';
import { lateConvMail } from '@/lib/ownerMail';
import { pollChannels, runCampaigns } from '@/lib/inboxServer';

export const maxDuration = 300;

type Late = { conv: string; project: string; project_name: string; to: string | null; contact: string; mins: number; text: string };

// Called by the database scheduler (pg_cron, every 5 minutes, only when there is work): sends campaigns that are due, and
// mails the team member who holds a conversation that waited too long, or the owner when nobody does. Each wait is mailed once.
export async function POST(req: Request) {
  const secret = process.env.NAJM_CRON_SECRET || '';
  const got = req.headers.get('x-najm-secret') || '';
  const ok = secret.length >= 16 && got.length === secret.length && timingSafeEqual(Buffer.from(got), Buffer.from(secret));
  if (!ok) return new Response('unauthorized', { status: 401 });
  const job = ((await req.json().catch(() => ({}))) as { job?: string }).job;
  // channels that never call us (YouTube comments) are asked for news on their own schedule
  if (job === 'poll') return Response.json({ ok: true, poll: await pollChannels(240_000) });
  // campaigns that are due go out first; they do not depend on mail
  const camp = await runCampaigns(90_000);
  // without a mail server nothing is marked as alerted, so the alerts go out once mail works
  if (!mailReady()) { console.error('najm inbox late: mail is not configured'); return Response.json({ ok: true, campaigns: camp, alerts: 'MAIL_NOT_CONFIGURED' }); }
  const { data, error } = await sbAnon().rpc('najm_inbox_late', { p_secret: secret });
  if (error) return Response.json({ ok: false, campaigns: camp }, { status: 503 });
  let sent = 0;
  for (const l of ((data as Late[]) || [])) {
    if (!l.to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(l.to)) continue;
    const m = lateConvMail(l.project_name || '', l.project, l.contact, l.mins, l.text);
    try { await sendMail(l.to, m.subject, m.html, m.text); sent++; } catch (e) { console.error('najm inbox late mail failed', (e as Error).message); }
  }
  return Response.json({ ok: true, campaigns: camp, sent });
}
