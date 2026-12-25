import { sbServer } from '@/lib/supabase/server';
import { cleanAgentInput } from '@/lib/agentsCore';
import { AGENT_COST, executeTask, runAgent } from '@/lib/agents';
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
  return Response.json({ agents: (agents || []).map((a, i) => ({ ...a, spent: spent[i] })), runs: runs || [], tasks: tasks || [], tables: (colls || []).filter((x) => !x.name.startsWith('my_')), cost: AGENT_COST });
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
    const a = cleanAgentInput(b);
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
    const r = await runAgent(a.id, 'manual', uid);
    return Response.json(r, { status: r.status === 'error' ? 502 : 200 });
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
