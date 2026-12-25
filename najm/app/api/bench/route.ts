import { streamText } from 'ai';
import { sbServer } from '@/lib/supabase/server';
import { MODELS } from '@/lib/models';
import { SYSTEM } from '@/lib/prompt';
import { extract } from '@/lib/extract';
import { serverChecks } from '@/lib/sitecheck';
import { CRAFT_VERSION } from '@/lib/craft';
import { BENCH_BRIEFS, BENCH_BUDGET_USD, BENCH_MAX_OUT, BENCH_PRICE, benchAllowed, benchCost, benchMessage, signals, type BenchVariant } from '@/lib/bench';
import { allowStrict } from '@/lib/rateLimit';

export const maxDuration = 800;
export const dynamic = 'force-dynamic';

const BENCH_MODELS = ['claude', 'gemini38'] as const;
type BenchModel = (typeof BENCH_MODELS)[number];

async function admin() {
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return { s, uid: '', ok: false as const, status: 401 };
  const { data: pf } = await s.from('najm_profiles').select('is_admin').eq('id', auth.user.id).single();
  return { s, uid: auth.user.id, ok: !!pf?.is_admin, status: 403 };
}

/**
 * POST {batch, brief, variant, model}: Najm's admin builds one fixed benchmark brief with a real model, with or
 * without the studio craft guide. Nothing is saved to any project and no stars move; the AI cost is real.
 * The result (duration, tokens, gate problems, page signals and the page) is kept in najm_bench_runs.
 */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { batch?: string; brief?: string; variant?: string; model?: string };
  const a = await admin();
  if (!a.ok) return Response.json({ error: a.status === 401 ? 'AUTH' : 'ADMIN_ONLY' }, { status: a.status });
  const brief = BENCH_BRIEFS.find((x) => x.id === b.brief);
  const variant: BenchVariant | null = b.variant === 'craft' || b.variant === 'plain' ? b.variant : null;
  const key: BenchModel | null = BENCH_MODELS.includes(b.model as BenchModel) ? (b.model as BenchModel) : null;
  if (!brief || !variant || !key || !/^[A-Za-z0-9_-]{4,40}$/.test(b.batch || '')) return Response.json({ error: 'BAD_INPUT' }, { status: 400 });
  // A full benchmark is 16 runs; this stops a stuck page or a second tab from spending far more than that.
  if (!(await allowStrict('bench:' + a.uid, 3600, 40))) return Response.json({ error: 'RATE' }, { status: 429 });
  // The owner's spending limit for the whole benchmark, counted from every stored run.
  const { data: past, error: pastErr } = await a.s.from('najm_bench_runs').select('model,in_tok,out_tok,outcome');
  if (pastErr) return Response.json({ error: 'NOT_READY', message: pastErr.message.slice(0, 200) }, { status: 503 });
  const spent = (past || []).reduce((n, r) => n + benchCost(r), 0);
  if (!BENCH_PRICE[key] || !benchAllowed(spent, key)) return Response.json({ error: 'BUDGET', spent: Math.round(spent * 100) / 100, budget: BENCH_BUDGET_USD }, { status: 402 });
  const t0 = Date.now();
  let text = '', outcome = 'ok', inTok = 0, outTok = 0;
  try {
    const result = streamText({ model: MODELS[key].id, system: SYSTEM, messages: [{ role: 'user', content: benchMessage(brief, variant) }], maxOutputTokens: BENCH_MAX_OUT, abortSignal: AbortSignal.timeout((maxDuration - 60) * 1000) });
    for await (const part of result.fullStream) {
      if (part.type === 'text-delta') text += part.text;
      else if (part.type === 'error') { outcome = 'error'; console.error('najm bench model', String((part.error as Error)?.message || part.error).slice(0, 200)); break; }
      else if (part.type === 'abort') { outcome = 'timeout'; break; }
      else if (part.type === 'finish') { const u = (part as unknown as { totalUsage?: { inputTokens?: number; outputTokens?: number } }).totalUsage; inTok = u?.inputTokens || 0; outTok = u?.outputTokens || 0; }
    }
  } catch (e) { outcome = (e as Error)?.name === 'TimeoutError' ? 'timeout' : 'error'; console.error('najm bench', String((e as Error)?.message || e).slice(0, 200)); }
  const html = extract(text).html;
  if (outcome === 'ok' && !html) outcome = 'no_page';
  const sig = signals(html);
  const critical = html ? serverChecks(html).filter((i) => i.level === 'critical').map((i) => i.id) : [];
  const row = { batch: b.batch!, brief: brief.id, kind: brief.kind, variant, model: key, outcome, ms: Date.now() - t0, in_tok: inTok, out_tok: outTok,
    html: html || null, html_len: html.length, critical, needs: sig.needs, signals: sig, craft: CRAFT_VERSION, created_by: a.uid };
  const { data, error } = await a.s.from('najm_bench_runs').insert(row).select('id').maybeSingle();
  if (error) { console.error('najm bench save', error.message.slice(0, 200)); return Response.json({ error: 'SAVE', message: error.message.slice(0, 200) }, { status: 500 }); }
  return Response.json({ id: data?.id, outcome, ms: row.ms, in_tok: inTok, out_tok: outTok, html_len: row.html_len, critical, needs: sig.needs, signals: sig });
}

/** GET ?batch=: the rows of one run, or the latest 200, without pages. GET ?id=: one row with its page. Admins only. */
export async function GET(req: Request) {
  const a = await admin();
  if (!a.ok) return Response.json({ error: a.status === 401 ? 'AUTH' : 'ADMIN_ONLY' }, { status: a.status });
  const u = new URL(req.url);
  const id = Number(u.searchParams.get('id'));
  if (id) {
    const { data } = await a.s.from('najm_bench_runs').select('id,brief,variant,model,html').eq('id', id).maybeSingle();
    return data ? Response.json(data) : Response.json({ error: 'NOT_FOUND' }, { status: 404 });
  }
  const batch = u.searchParams.get('batch') || '';
  let q = a.s.from('najm_bench_runs').select('id,batch,brief,kind,variant,model,outcome,ms,in_tok,out_tok,html_len,critical,needs,signals,craft,created_at').order('id', { ascending: false }).limit(200);
  if (/^[A-Za-z0-9_-]{4,40}$/.test(batch)) q = q.eq('batch', batch);
  const { data, error } = await q;
  if (error) return Response.json({ error: 'NOT_READY', message: error.message.slice(0, 200) }, { status: 503 });
  const spent = (data || []).length ? ((await a.s.from('najm_bench_runs').select('model,in_tok,out_tok,outcome')).data || []).reduce((n, r) => n + benchCost(r), 0) : 0;
  return Response.json({ rows: data || [], spent: Math.round(spent * 100) / 100, budget: BENCH_BUDGET_USD, briefs: BENCH_BRIEFS.map((x) => ({ id: x.id, kind: x.kind, ar: x.ar })) });
}
