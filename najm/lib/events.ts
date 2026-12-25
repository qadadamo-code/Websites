import { after } from 'next/server';
import { sbAnon } from '@/lib/supabase/server';
import { waNotify, waReady } from '@/lib/wa';
import { HOOK_EVENTS, sendHooks } from '@/lib/hooks';
import { createHash } from 'crypto';

// What happens after a site records an event: the owner's WhatsApp alert and the outgoing webhooks.
// Runs after the response (Next's after()), so the visitor never waits; failures are logged, never thrown.

const LABEL: Record<string, string> = { order: 'طلب جديد', booking: 'حجز جديد', review: 'تقييم جديد' };

function summary(data: Record<string, unknown>, total: number | null) {
  const pick = (k: string) => (data[k] != null && String(data[k]).trim() ? (typeof data[k] === 'object' ? JSON.stringify(data[k]) : String(data[k])).slice(0, 200) : '');
  const parts = [pick('name') && `الاسم: ${pick('name')}`, pick('phone') && `الرقم: ${pick('phone')}`, pick('service') && `الخدمة: ${pick('service')}`, pick('items') || pick('details') || pick('message') || pick('value'),
    pick('date') && `الموعد: ${pick('date')} ${pick('time')}`, pick('rating') && `التقييم: ${pick('rating')} من 5`, total ? `الإجمالي: ${total} جنيه` : ''].filter(Boolean);
  return parts.join('\n');
}

/** Run work after the response when inside a request, or right away (not awaited) otherwise. */
export function later(fn: () => Promise<unknown>) {
  const run = () => fn().catch((e) => console.error('after', String(e).slice(0, 300)));
  try { after(run); } catch { void run(); }
}

export function afterEvent(slug: string, type: string, data: Record<string, unknown>, total: number | null) {
  const secret = process.env.NAJM_CRON_SECRET;
  if (!secret) return;
  const bell = !!LABEL[type]; // the owner's bell inside Najm, whatever else is connected
  const alert = bell && waReady();
  const hooks = HOOK_EVENTS.has(type);
  // workflows (Automation tab); the run key stops the same submission from running a flow twice within the hour
  const flows = type === 'order' || type === 'booking' || type === 'review' || type === 'contact';
  if (!bell && !hooks && !flows) return;
  later(async () => {
    const { fireFlows } = await import('@/lib/flows');
    const key = createHash('sha256').update(`${slug}|${type}|${JSON.stringify(data)}|${total}|${new Date().toISOString().slice(0, 13)}`).digest('hex').slice(0, 40);
    await Promise.allSettled([
      bell ? (async () => {
        const { data: site } = await sbAnon().rpc('najm_site_brain', { p_slug: slug });
        const row = (Array.isArray(site) ? site[0] : site) as { project_id?: string } | null;
        if (row?.project_id) await sbAnon().rpc('najm_flow_notify', { p_secret: secret, p_project: row.project_id, p_title: LABEL[type], p_body: summary(data, total) });
      })() : null,
      flows ? fireFlows({ slug }, type as 'order', data, { key, total }) : null,
      alert ? (async () => {
        const { data: rows } = await sbAnon().rpc('najm_wa_owner_for_slug', { p_secret: secret, p_slug: slug });
        for (const r of (rows || []) as { phone: string; project_name: string }[]) await waNotify(r.phone, `*نجم:* ${LABEL[type]} على ${r.project_name}\n${summary(data, total)}`.trim());
      })() : null,
      hooks ? sendHooks({ slug }, type, data, total) : null,
    ]);
  });
}
