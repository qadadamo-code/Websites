import { createClient } from '@supabase/supabase-js';
import { sbServer } from '@/lib/supabase/server';
import { SUPABASE_URL } from '@/lib/env';
import { allowStrict } from '@/lib/rateLimit';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// The owner's own data: a full copy to download (profile, projects with their pages and files, data rows, chats,
// star history), and closing the account for good. Closing is refused while a paid plan is running, so nobody keeps
// paying for an account that no longer exists.

async function me() {
  const s = await sbServer();
  const { data } = await s.auth.getUser();
  return { s, u: data.user };
}

/** GET: everything that belongs to the signed-in account, as one JSON file. */
export async function GET() {
  const { s, u } = await me();
  if (!u) return Response.json({ error: 'AUTH' }, { status: 401 });
  if (!(await allowStrict('acct-export:' + u.id, 3600, 5))) return Response.json({ error: 'RATE' }, { status: 429 });
  const { data: projects } = await s.from('najm_projects').select('id,name,kind,slug,published,html,prompt,memory,created_at,updated_at').eq('owner', u.id).order('created_at');
  const ids = (projects || []).map((p) => p.id);
  const [prof, records, files, messages, colls, credits, orders] = await Promise.all([
    s.from('najm_profiles').select('full_name,phone,plan,plan_expires_at,credits,created_at').eq('id', u.id).maybeSingle(),
    ids.length ? s.from('najm_records').select('project_id,collection,data,created_at').in('project_id', ids).order('id').limit(20000) : Promise.resolve({ data: [] }),
    ids.length ? s.from('najm_files').select('project_id,path,content,updated_at').in('project_id', ids).limit(3000) : Promise.resolve({ data: [] }),
    ids.length ? s.from('najm_messages').select('project_id,role,content,created_at').in('project_id', ids).order('id').limit(5000) : Promise.resolve({ data: [] }),
    ids.length ? s.from('najm_collections').select('project_id,name,label,fields').in('project_id', ids) : Promise.resolve({ data: [] }),
    s.from('najm_credit_log').select('delta,reason,created_at').eq('user_id', u.id).order('id', { ascending: false }).limit(3000),
    ids.length ? s.from('najm_pay_orders').select('project_id,ref,total,status,created_at').in('project_id', ids).order('id', { ascending: false }).limit(5000) : Promise.resolve({ data: [] }),
  ]);
  const out = {
    exported_at: new Date().toISOString(),
    account: { email: u.email, ...(prof.data || {}) },
    projects: projects || [], tables: colls.data || [], rows: records.data || [], files: files.data || [],
    chats: messages.data || [], orders: orders.data || [], stars: credits.data || [],
    note: 'Najm export. Rows, chats and orders are capped (20,000 / 5,000 / 5,000); export a project’s data from its Data tab for more.',
  };
  return new Response(JSON.stringify(out, null, 2), { headers: { 'content-type': 'application/json; charset=utf-8', 'content-disposition': `attachment; filename="najm-account-${new Date().toISOString().slice(0, 10)}.json"`, 'cache-control': 'no-store' } });
}

/** POST {action: 'delete', email}: closes the account for good after the owner types their own email address. */
export async function POST(req: Request) {
  const { s, u } = await me();
  if (!u) return Response.json({ error: 'AUTH' }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { action?: string; email?: string };
  if (b.action !== 'delete') return Response.json({ error: 'BAD_INPUT' }, { status: 400 });
  if (!u.email || String(b.email || '').trim().toLowerCase() !== u.email.toLowerCase()) return Response.json({ error: 'CONFIRM' }, { status: 400 });
  const { data: prof } = await s.from('najm_profiles').select('plan,plan_expires_at,is_admin').eq('id', u.id).maybeSingle();
  if (prof?.is_admin) return Response.json({ error: 'ADMIN' }, { status: 403 });
  if (prof && prof.plan && prof.plan !== 'free' && prof.plan_expires_at && new Date(prof.plan_expires_at) > new Date()) return Response.json({ error: 'PLAN_ACTIVE' }, { status: 409 });
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return Response.json({ error: 'NOT_READY' }, { status: 503 });
  const admin = createClient(SUPABASE_URL, key, { auth: { persistSession: false } });
  // Everything that belongs to the account (projects, sites, data, files, chats) is removed with it by the database.
  const { error } = await admin.auth.admin.deleteUser(u.id);
  if (error) { console.error('najm account delete', error.message.slice(0, 200)); return Response.json({ error: 'FAILED' }, { status: 500 }); }
  await s.auth.signOut().catch(() => {});
  return Response.json({ ok: true });
}
