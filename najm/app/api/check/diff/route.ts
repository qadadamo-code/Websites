import { sbServer } from '@/lib/supabase/server';
import { pageFacts, visitorProblems } from '@/lib/sitecheck';

export const dynamic = 'force-dynamic';

/**
 * GET ?project=<id>: what the waiting draft changes compared with the current site, in plain facts found from the code:
 * the problems of the current site, which of them the draft solves, which remain, any new one, and what was added or removed.
 * Free, and it makes no AI call.
 */
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get('project') || '';
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: 'BAD_INPUT' }, { status: 400 });
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  const [{ data: p }, { data: d }] = await Promise.all([
    s.from('najm_projects').select('id,html').eq('id', id).single(),
    s.from('najm_drafts').select('html').eq('project_id', id).maybeSingle(),
  ]);
  if (!p?.html || !d?.html) return Response.json({ error: 'NO_DRAFT' }, { status: 404 });
  const before = visitorProblems(p.html), after = visitorProblems(d.html);
  const has = (list: typeof before, x: string) => list.some((y) => y.id === x);
  const a = pageFacts(p.html), b = pageFacts(d.html);
  const delta = (k: keyof typeof a) => b[k] - a[k];
  return Response.json({
    before,
    fixed: before.filter((x) => !has(after, x.id)),
    remaining: after.filter((x) => has(before, x.id)),
    added: after.filter((x) => !has(before, x.id)),
    changes: { sections: delta('sections'), images: delta('images'), buttons: delta('buttons'), forms: delta('forms'), words: delta('words'), wordsBefore: a.words },
    same: p.html === d.html,
  });
}
