import { generateText } from 'ai';
import { sbServer } from '@/lib/supabase/server';
import { cleanFlow, runFlow, type Flow } from '@/lib/flows';
import { FAST_MODEL, ACTION_CREDITS } from '@/lib/models';
import { charge, chargeKey } from '@/lib/charge';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

type Ctx = { s: Awaited<ReturnType<typeof sbServer>>; uid: string; p: { id: string; owner: string; name: string; slug: string | null } };

async function access(projectId: unknown): Promise<Ctx | Response> {
  if (typeof projectId !== 'string' || !/^[0-9a-f-]{36}$/i.test(projectId)) return Response.json({ error: 'BAD_INPUT' }, { status: 400 });
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  const { data: p } = await s.from('najm_projects').select('id,owner,name,slug').eq('id', projectId).maybeSingle();
  if (!p) return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
  if (p.owner !== auth.user.id && (await s.rpc('najm_member_edits', { p_project: p.id })).data !== true) return Response.json({ error: 'EDITORS_ONLY' }, { status: 403 });
  return { s, uid: auth.user.id, p };
}

const SAMPLE: Record<string, Record<string, unknown>> = {
  order: { name: 'عميل تجريبي', phone: '01000000000', email: 'test@example.com', items: [{ name: 'منتج', qty: 2, price: 150 }], total: 300 },
  booking: { name: 'عميل تجريبي', phone: '01000000000', email: 'test@example.com', service: 'جلسة', date: '2026-12-20', time: '18:00' },
  review: { name: 'عميل تجريبي', rating: 5, message: 'خدمة ممتازة' },
  contact: { name: 'عميل تجريبي', phone: '01000000000', email: 'test@example.com', message: 'أريد الاستفسار عن الأسعار' },
  payment: { name: 'عميل تجريبي', paid: true, total: 300, method: 'card', items: [{ name: 'منتج', qty: 2 }] },
  schedule: { weekday: new Date().getDay() },
  webhook: { name: 'تجربة', value: 'مثال' },
  signup: { name: 'عميل تجريبي', phone: '01000000000', email: 'test@example.com', via: 'code' },
};

/** GET ?project=: the project's workflows, their last runs and the base address for incoming webhooks. */
export async function GET(req: Request) {
  const c = await access(new URL(req.url).searchParams.get('project'));
  if (c instanceof Response) return c;
  const [{ data: flows, error }, { data: runs }, { data: colls }] = await Promise.all([
    c.s.from('najm_flows').select('id,name,enabled,trigger,conditions,actions,hook_token,version,updated_at').eq('project_id', c.p.id).order('id'),
    c.s.from('najm_flow_runs').select('id,flow_id,status,test,steps,ms,at').eq('project_id', c.p.id).order('id', { ascending: false }).limit(60),
    c.s.from('najm_collections').select('name,label').eq('project_id', c.p.id),
  ]);
  if (error) return Response.json({ error: 'NOT_READY' }, { status: 503 }); // before schema v34
  return Response.json({ flows: flows || [], runs: runs || [], collections: colls || [], hookBase: new URL('/api/flows/hook/', req.url).toString() }, { headers: { 'cache-control': 'no-store' } });
}

/** POST {projectId, action: save | delete | toggle | test | ai, ...}. */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { projectId?: string; action?: string; id?: number; flow?: unknown; enabled?: boolean; description?: string; sample?: Record<string, unknown> };
  const c = await access(b.projectId);
  if (c instanceof Response) return c;
  const { s, p } = c;
  const id = Number.isInteger(b.id) ? (b.id as number) : null;

  if (b.action === 'save') {
    const f = cleanFlow(b.flow);
    if (!f) return Response.json({ error: 'INVALID_FLOW' }, { status: 422 });
    const row = { name: f.name, trigger: f.trigger, conditions: f.conditions, actions: f.actions };
    const q = id ? s.from('najm_flows').update(row).eq('id', id).eq('project_id', p.id) : s.from('najm_flows').insert({ ...row, project_id: p.id });
    const { data, error } = await q.select('id,name,enabled,trigger,conditions,actions,hook_token,version,updated_at').single();
    if (error) return Response.json({ error: /too_many_flows/.test(error.message) ? 'TOO_MANY' : 'FAILED' }, { status: 400 });
    return Response.json({ flow: data });
  }
  if (b.action === 'delete' && id) {
    const { error } = await s.from('najm_flows').delete().eq('id', id).eq('project_id', p.id);
    return Response.json({ ok: !error });
  }
  if (b.action === 'toggle' && id) {
    const { error } = await s.from('najm_flows').update({ enabled: b.enabled === true }).eq('id', id).eq('project_id', p.id);
    return Response.json({ ok: !error });
  }
  if (b.action === 'test' && id) {
    const { data: raw } = await s.from('najm_flows').select('id,name,trigger,conditions,actions,version').eq('id', id).eq('project_id', p.id).maybeSingle();
    const f = raw && cleanFlow(raw);
    if (!raw || !f) return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
    const sample = b.sample && typeof b.sample === 'object' ? b.sample : SAMPLE[f.trigger.type] || { id: 1, name: 'تجربة' };
    const flow: Flow = { ...f, id: raw.id, version: raw.version };
    // A test run is marked as a test and sends nothing outside Najm, so no owner contacts are needed here.
    const r = await runFlow(flow, { project: p, ownerEmail: 'owner@example.com', ownerPhone: '0', data: { event: f.trigger.type, ...(f.trigger.collection ? { collection: f.trigger.collection } : {}), ...sample }, key: null, test: true });
    return Response.json(r);
  }
  if (b.action === 'ai') {
    const description = String(b.description || '').trim().slice(0, 1500);
    if (!description) return Response.json({ error: 'BAD_INPUT' }, { status: 400 });
    const { data: payer } = await s.rpc('najm_payer', { p_project: p.id });
    const prof = payer as { credits: number } | null;
    const cost = ACTION_CREDITS.chat;
    if (!prof || (prof.credits ?? 0) < cost) return Response.json({ error: 'NO_CREDITS' }, { status: 402 });
    const { data: colls } = await s.from('najm_collections').select('name').eq('project_id', p.id);
    const { data: sec } = await s.rpc('najm_secrets_list', { p_project: p.id });
    const keys = ((sec || []) as { name: string; base_url: string; methods: string[] }[]).map((x) => `${x.name} (${x.base_url}, ${x.methods.join('/')})`).join('; ');
    try {
      const { text } = await generateText({
        model: FAST_MODEL,
        system: `You turn a site owner's description of an automation into ONE JSON object, nothing else (no markdown).
Shape: {"name": short name in the owner's language, "trigger": {...}, "conditions": [...], "actions": [...]}
trigger.type: "order" | "booking" | "review" | "contact" | "payment" | "record" | "schedule" | "webhook".
- record: also "collection" (one of the project's tables) and "ops": ["add"] or ["update"] or both.
- schedule: runs every night at 10 PM Cairo; "weekday": 0-6 (0 = Sunday) for once a week, or null for every night.
conditions: up to 6 of {"field": event field like "total" or "service", "op": "eq"|"neq"|"gt"|"lt"|"contains"|"exists"|"empty", "value": text}.
actions (1 to 8, in order; use a branch only when the owner asks for different steps in different cases):
- {"type":"notify","title":"...","body":"..."} a notification inside Najm for the owner
- {"type":"email","to":"owner"|"customer","subject":"...","body":"..."} customer = the email the customer typed on the form (not for schedule or webhook)
- {"type":"whatsapp","body":"..."} WhatsApp message to the owner only
- {"type":"telegram","body":"..."} or {"type":"slack","body":"..."} a message to the Telegram chat or Slack channel the owner connected
- {"type":"sms","to":"owner"|"customer","body":"..."} a text message through the owner's connected Twilio account (customer only for order, booking, contact, payment, review)
- {"type":"hubspot"} add or update the customer (name, email, phone) as a contact in the owner's connected HubSpot
- {"type":"odoo"} add the customer as a lead in the owner's connected Odoo CRM
- {"type":"webhook","url":"https://..."} only if the owner gave the address
- {"type":"record","collection":"table","fields":{"field":"{{name}}"}} add a row to a table
- {"type":"invoice","to":"customer"|"owner","body":"short intro"} email the printable invoice of the order (only for order and payment triggers; it is sent only once the order is paid or cash on delivery); later steps can use {{invoice_url}}
- {"type":"report","period":"day"|"week","via":"notify"|"email"} a summary of the site's last day or week (orders, revenue, bookings, visits, reviews) for the owner; later steps can use {{report}}. Use it with the schedule trigger for "send me a daily or weekly report".
- {"type":"wait","minutes":60} wait, then carry on with the next steps (top level only, at most 2, up to 10080 minutes = 7 days). Use it for follow-ups like "a day after the order, email the customer".
- {"type":"ai","prompt":"...","save":"ai"} ask AI to write a short text from the event (for example a thank-you or a reply to a review); later steps use it as {{ai}}. Costs the owner 20 stars per run. At most 2.
- {"type":"approve","title":"..."} stop until the owner approves inside Najm (top level only, at most 2). Use it when the owner wants to check before something is sent.
- {"type":"api","secret":"KEY_NAME","method":"GET"|"POST"|"PUT"|"PATCH"|"DELETE","path":"/relative/path/{{field}}","body":"JSON text with {{field}} placeholders, only for POST/PUT/PATCH","save":"api"} call an outside service with one of the owner's saved keys (listed below); later steps use the reply as {{api}} or {{api.field}}. Only with a key from the list, never invent one. At most 3.
- {"type":"repeat","field":"items","max":10,"step":{one of the steps above except invoice and report}} run one step for each item of a list in the event (such as the order items); inside that step {{item.name}}, {{item.qty}}, {{index}} and {{count}} are available. At most 20 items.
- {"type":"branch","conditions":[...same shape as above...],"then":[steps],"else":[steps]} a fork: "then" runs when the conditions hold, "else" otherwise. Its steps are any of the above except wait and another branch. At most 3 forks and 12 sending steps in all.
Text may use {{field}} placeholders from the event: name, phone, email, items, total, service, date, time, rating, message, site, and any table field.
Write texts in the owner's language. Never invent addresses, prices or promises. If the description cannot be done with these parts, return {"error":"one short sentence why, in the owner's language"}.`,
        prompt: `Project: ${p.name}\nTables: ${(colls || []).map((x) => x.name).join(', ') || '(none)'}\nSaved service keys: ${keys || '(none)'}\nOwner wants: """${description}"""`,
      });
      const m = text.match(/\{[\s\S]*\}/);
      const j = m ? JSON.parse(m[0]) : null;
      if (j?.error) return Response.json({ error: 'AI_CANNOT', reason: String(j.error).slice(0, 300) }, { status: 422 });
      const f = cleanFlow(j);
      if (!f) return Response.json({ error: 'AI_FAILED' }, { status: 502 });
      await charge(s, p.id, cost, 'flow ai ' + p.id + (p.owner === c.uid ? '' : ' member'), chargeKey('flowai'));
      return Response.json({ flow: f }); // a draft for the editor; it is saved only when the owner presses Save
    } catch (e) {
      console.error('flow ai', String((e as Error)?.message || e).slice(0, 200));
      return Response.json({ error: 'AI_FAILED' }, { status: 502 });
    }
  }
  return Response.json({ error: 'BAD_INPUT' }, { status: 400 });
}
