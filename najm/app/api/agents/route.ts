import { sbServer } from '@/lib/supabase/server';
import { cleanAgentInput, packRole, unpackRole, needsExtra, latestReports, type AgentRole } from '@/lib/agentsCore';
import { AGENT_COST, executeTask, runAgent, holdMeeting } from '@/lib/agents';
import { ACTION_CREDITS } from '@/lib/models';
import { creditGuard } from '@/lib/credits';
import { charge, chargeKey, refund } from '@/lib/charge';
import { allowStrict } from '@/lib/rateLimit';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

type Ctx = { s: Awaited<ReturnType<typeof sbServer>>; uid: string; p: { id: string; owner: string; name: string } };

async function access(projectId: unknown): Promise<Ctx | Response> {
  if (typeof projectId !== 'string' || !/^[0-9a-f-]{36}$/i.test(projectId)) return Response.json({ error: 'BAD_INPUT' }, { status: 400 });
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  const { data: p } = await s.from('najm_projects').select('id,owner,name').eq('id', projectId).maybeSingle();
  if (!p) return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
  if (p.owner !== auth.user.id && (await s.rpc('najm_member_edits', { p_project: p.id })).data !== true) return Response.json({ error: 'EDITORS_ONLY' }, { status: 403 });
  return { s, uid: auth.user.id, p };
}

const ERR = (m: string) => (/PLAN_REQUIRED|LIMIT|NAME|FORBIDDEN|NOT_FOUND|DECIDED/.exec(m)?.[0] || 'FAILED');

/** GET ?project=: the project's agents with this month's spend, recent runs, tasks and data tables. */
export async function GET(req: Request) {
  const c = await access(new URL(req.url).searchParams.get('project'));
  if (c instanceof Response) return c;
  const [{ data: agents, error }, { data: runs }, { data: tasks }, { data: colls }] = await Promise.all([
    c.s.from('najm_agents').select('id,name,role,instructions,cadence,weekday,budget_month,enabled,last_run_at').eq('project_id', c.p.id).order('id'),
    c.s.from('najm_agent_runs').select('id,agent_id,at,trigger,status,stars,summary').eq('project_id', c.p.id).order('id', { ascending: false }).limit(40),
    c.s.from('najm_agent_tasks').select('id,agent_id,kind,title,payload,status,result,created_at').eq('project_id', c.p.id).order('id', { ascending: false }).limit(60),
    c.s.from('najm_collections').select('name,label').eq('project_id', c.p.id),
  ]);
  if (error) return Response.json({ error: 'NOT_READY' }, { status: 503 }); // before schema v40
  const spent = await Promise.all((agents || []).map((a) => c.s.rpc('najm_agent_spent', { p_agent: a.id }).then((r) => Number(r.data) || 0)));
  return Response.json({ agents: (agents || []).map((a, i) => ({ ...a, ...unpackRole(a.role, a.instructions), spent: spent[i] })), meetCost: ACTION_CREDITS.ask, runs: runs || [], tasks: tasks || [], tables: (colls || []).filter((x) => !x.name.startsWith('my_')), cost: AGENT_COST });
}

/** POST {project, action}: save, remove, toggle, run (now, by hand) or decide (approve / reject a task). */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const c = await access(b.project);
  if (c instanceof Response) return c;
  const { s, p, uid } = c;
  const agentOf = async (id: unknown) => {
    const n = Number(id);
    if (!Number.isInteger(n)) return null;
    const { data } = await s.from('najm_agents').select('id,name,role,instructions,cadence,weekday,budget_month,enabled').eq('id', n).eq('project_id', p.id).maybeSingle();
    return data;
  };

  if (b.action === 'save') {
    const a0 = cleanAgentInput(b);
    const a = { ...a0, ...packRole(a0.role, a0.instructions) };
    const { data, error } = await s.rpc('najm_agent_save', { p_project: p.id, p_id: b.id == null ? null : Number(b.id), p_name: a.name, p_role: a.role, p_instructions: a.instructions, p_cadence: a.cadence, p_weekday: a.weekday, p_budget: a.budget, p_enabled: a.enabled });
    return error ? Response.json({ error: ERR(error.message) }, { status: 400 }) : Response.json({ id: data });
  }
  if (b.action === 'remove') {
    const { data } = await s.rpc('najm_agent_remove', { p_id: Number(b.id) });
    return Response.json({ ok: data === true });
  }
  if (b.action === 'toggle') {
    const a = await agentOf(b.id);
    if (!a) return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
    const { error } = await s.rpc('najm_agent_save', { p_project: p.id, p_id: a.id, p_name: a.name, p_role: a.role, p_instructions: a.instructions, p_cadence: a.cadence, p_weekday: a.weekday, p_budget: a.budget_month, p_enabled: b.enabled === true });
    return error ? Response.json({ error: ERR(error.message) }, { status: 400 }) : Response.json({ ok: true });
  }
  if (b.action === 'run') {
    const a = await agentOf(b.id);
    if (!a) return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
    const { data: payer } = await s.rpc('najm_payer', { p_project: p.id });
    if (((payer as { credits?: number } | null)?.credits ?? 0) < AGENT_COST) return Response.json({ error: 'NO_CREDITS' }, { status: 402 });
    if (!(await allowStrict('agentrun:' + a.id, 3600, 6))) return Response.json({ error: 'RATE' }, { status: 429 });
    const role = unpackRole(a.role, a.instructions).role;
    const r = await runAgent(a.id, 'manual', uid, needsExtra(role) ? await ownExtra(s, p.id, a.cadence === 'daily' ? 1 : 7) : undefined);
    return Response.json(r, { status: r.status === 'error' ? 502 : 200 });
  }
  if (b.action === 'meet') {
    const agenda = typeof b.agenda === 'string' ? b.agenda.trim().slice(0, 1000) : '';
    const [{ data: agents }, { data: runs }, { count }] = await Promise.all([
      s.from('najm_agents').select('id,name,role,instructions').eq('project_id', p.id).order('id'),
      s.from('najm_agent_runs').select('agent_id,at,status,summary').eq('project_id', p.id).eq('status', 'ok').order('id', { ascending: false }).limit(60),
      s.from('najm_agent_tasks').select('id', { count: 'exact', head: true }).eq('project_id', p.id).eq('status', 'pending'),
    ]);
    const reports = latestReports((agents || []).map((x) => ({ id: x.id, name: x.name, role: unpackRole(x.role, x.instructions).role as AgentRole })), runs || []);
    if (!reports.length) return Response.json({ error: 'NO_REPORTS' }, { status: 409 });
    if (!(await allowStrict('agentmeet:' + p.id, 3600, 12))) return Response.json({ error: 'RATE' }, { status: 429 });
    const blocked = await creditGuard(s, uid, ACTION_CREDITS.ask);
    if (blocked) return blocked;
    const key = chargeKey('meet');
    await charge(s, p.id, ACTION_CREDITS.ask, 'meeting ' + p.id, key);
    const m = await holdMeeting(p.name, reports, agenda, count || 0);
    if (!m || !m.whole) { await refund(uid, key, 'meeting failed'); return Response.json({ error: 'AI_FAILED' }, { status: 502 }); }
    return Response.json({ text: m.text, roles: reports.map((r) => ({ name: r.name, role: r.role, at: r.at })), stars: ACTION_CREDITS.ask });
  }
  if (b.action === 'decide') {
    const { data, error } = await s.rpc('najm_agent_decide', { p_task: Number(b.task), p_approve: b.approve === true });
    if (error) return Response.json({ error: ERR(error.message) }, { status: 400 });
    if (b.approve !== true) return Response.json({ ok: true, status: 'rejected' });
    const t = data as { id: number; kind: string; project_id: string; payload: Record<string, unknown> };
    const r = await executeTask(t, p.name);
    return Response.json({ ok: r.ok, status: r.ok ? 'done' : 'failed', result: r.result });
  }
  return Response.json({ error: 'BAD_INPUT' }, { status: 400 });
}

/** What the finance and team roles read beyond site events, through the signed-in person's own access. */
async function ownExtra(s: Ctx['s'], projectId: string, days: number) {
  const since = new Date(Date.now() - days * 864e5).toISOString();
  const [ex, rt, mb] = await Promise.all([
    s.from('najm_store_expenses').select('spent_on,category,amount').eq('project_id', projectId).gte('spent_on', since.slice(0, 10)).limit(500),
    s.from('najm_returns').select('status,amount,created_at').eq('project_id', projectId).gte('created_at', since).limit(200),
    s.from('najm_members').select('email,role,perms,created_at').eq('project_id', projectId).order('id').limit(50),
  ]);
  const byCat: Record<string, { total: number; n: number }> = {};
  for (const e of ex.data || []) { const c = byCat[e.category] || (byCat[e.category] = { total: 0, n: 0 }); c.total = Math.round((c.total + Number(e.amount)) * 100) / 100; c.n++; }
  return {
    days,
    expenses: ex.error ? 'not available' : Object.entries(byCat).map(([category, v]) => ({ category, ...v })),
    returns: rt.error ? 'not available' : (rt.data || []).map((r) => ({ status: r.status, amount: r.amount, at: String(r.created_at).slice(0, 10) })),
    members: mb.error ? 'not available' : (mb.data || []).map((m) => ({ email: m.email, role: m.role, perms: m.perms, since: String(m.created_at).slice(0, 10) })),
  };
}
