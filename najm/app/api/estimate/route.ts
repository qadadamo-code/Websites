import { sbServer } from '@/lib/supabase/server';
import { pickModel, type Understanding } from '@/lib/brain';
import { MODELS, usageCost } from '@/lib/models';
import { IMG_CREDITS } from '@/lib/genimg';
import { SYSTEM, playbookFor } from '@/lib/prompt';

export const dynamic = 'force-dynamic';

const LOGIC = /حساب|خصم|صلاحي|دخول|كلمة سر|باسورد|شريك|موظف|مخزون|فاتور|تقرير|رصيد|ضريب|login|password|permission|role|calculat|invoice|stock|report|balance|database/i;
const CONTENT = /نص|كلام|عنوان|وصف|اكتب|صياغ|إملاء|املاء|ترجم|text|copy|wording|title|translate|spelling/i;
const REBUILD = /من جديد|من الصفر|أعد بناء|اعد بناء|غيّر التصميم كله|غير التصميم كله|rebuild|from scratch|redesign everything/i;
const IMGS = /صور|صورة|image|photo/i;

/**
 * POST {projectId, message, files}: a rough star range for a request before it is sent. It uses the same model choice
 * as the builder (without the AI understanding step) and the usual size of that kind of answer. The real charge is
 * what the model actually reads and writes, shown live while it works.
 */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { projectId?: string; message?: string; files?: number };
  if (!b.projectId || !/^[0-9a-f-]{36}$/i.test(b.projectId)) return Response.json({ error: 'BAD_INPUT' }, { status: 400 });
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  const [{ data: p }, { data: prof }] = await Promise.all([
    s.from('najm_projects').select('id,kind,html').eq('id', b.projectId).single(),
    s.from('najm_profiles').select('credits,plan,plan_expires_at,is_admin').eq('id', auth.user.id).single(),
  ]);
  if (!p || !prof) return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
  const text = String(b.message || '').slice(0, 4000);
  const isEdit = !!p.html;
  const paid = prof.is_admin || (!!prof.plan && prof.plan !== 'free' && (!prof.plan_expires_at || new Date(prof.plan_expires_at) > new Date()));
  const scope: Understanding['scope'] = !isEdit || REBUILD.test(text) ? 'rebuild' : text.length < 90 ? 'small' : 'medium';
  const area: Understanding['area'] = p.kind === 'system' || LOGIC.test(text) ? 'logic' : CONTENT.test(text) ? 'content' : 'design';
  const u: Understanding = { ok: true, restated: '', reqs: [], lessons: [], say: '', steps: [], name: '', trade: '', asks: [], area, scope, repeat: false, logo: false };
  const key = pickModel({ kind: p.kind, isEdit, paid, plan: prof.plan, isAdmin: prof.is_admin, balance: prof.credits ?? 0, u, hasFiles: (b.files || 0) > 0, text });
  const inChars = SYSTEM.length + playbookFor(p.kind).length + (p.html || '').length + text.length + 6000;
  // output tokens: a whole page for a build, a patch for an edit
  const out = scope === 'rebuild' ? [14000, 30000] : scope === 'small' ? [800, 4000] : [2500, 12000];
  const imgs = !isEdit ? [4, 14] : IMGS.test(text) ? [1, 4] : [0, 0];
  const low = usageCost(key, inChars / 3.6, out[0]) + imgs[0] * IMG_CREDITS;
  const high = usageCost(key, inChars / 3.6, out[1]) + imgs[1] * IMG_CREDITS;
  const r10 = (n: number) => Math.max(10, Math.round(n / 10) * 10);
  return Response.json({ model: key, modelName: MODELS[key].ar, modelNameEn: MODELS[key].en, low: r10(low), high: r10(Math.max(high, low)), balance: prof.credits ?? 0 });
}
