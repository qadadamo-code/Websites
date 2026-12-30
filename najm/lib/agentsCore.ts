// Pure helpers for project AI agents (no server imports, so they can be tested alone).

export const AGENT_ROLES = ['insights', 'finance', 'people', 'reviews', 'orders', 'content', 'custom'] as const;
export type AgentRole = (typeof AGENT_ROLES)[number];
export const CADENCES = ['daily', 'weekly', 'manual'] as const;
export type Cadence = (typeof CADENCES)[number];

export const ROLE_INFO: Record<AgentRole, { ar: string; en: string; dar: string; den: string; job: string }> = {
  insights: { ar: 'محلل الأداء', en: 'Performance analyst', dar: 'يلخّص الطلبات والحجوزات والرسائل في الفترة ويقترح خطوات لزيادة المبيعات.', den: 'Summarizes orders, bookings and messages and suggests steps to grow sales.',
    job: 'Summarize what happened on the site in the period (orders, bookings, payments, messages, reviews) with numbers, compare to what is normal for a small business, and suggest up to 3 concrete next steps as note tasks.' },
  reviews: { ar: 'مسؤول التقييمات', en: 'Reviews manager', dar: 'يقرأ التقييمات الجديدة، يلخّص الآراء، ويجهّز ردوداً بانتظار موافقتك.', den: 'Reads new reviews, summarizes them and drafts replies for your approval.',
    job: 'Read the new reviews. Summarize the overall feeling and repeated complaints or praise. For a review that left an email and deserves a personal answer (especially a low rating), draft an email task thanking or apologizing politely, promising nothing the owner did not state.' },
  orders: { ar: 'متابع الطلبات', en: 'Orders follow-up', dar: 'يتابع الطلبات والحجوزات المعلّقة ويجهّز رسائل متابعة للعملاء بانتظار موافقتك.', den: 'Follows up pending orders and bookings and drafts customer messages for your approval.',
    job: 'Look at orders and bookings. Point out ones that look pending, unpaid or unusual. Where a customer left an email and a short follow-up would help (confirming, asking a missing detail), draft an email task. Never invent prices, dates or delivery promises.' },
  content: { ar: 'كاتب المحتوى', en: 'Content writer', dar: 'يقترح منشورات وأفكار محتوى مبنية على ما يحدث في موقعك.', den: 'Suggests posts and content ideas based on what happens on your site.',
    job: 'Suggest up to 3 short social posts or content ideas based on what customers order, ask and say in the period. Each idea is a note task with the ready text in the owner\'s language.' },
  finance: { ar: 'المالية', en: 'Finance', dar: 'يحسب الإيراد من الطلبات والمدفوعات، يقارنه بالمصروفات والمرتجعات، وينبّهك لما يحتاج قراراً.', den: 'Adds up revenue from orders and payments, compares it with expenses and returns, and flags what needs a decision.',
    job: 'Act as the finance role. From the orders and payments in the data, report revenue for the period with numbers. If "Extra data" lists expenses or returns, report them by category and the difference between revenue and expenses; if it does not, say that expenses are not recorded yet instead of guessing. Point out unpaid or unusual orders. Suggest up to 3 note tasks. Never invent or estimate an amount that is not in the data, and give no tax or legal advice.' },
  people: { ar: 'شؤون الفريق', en: 'Team affairs', dar: 'يراجع من يعمل معك على المشروع وصلاحياته ونشاطه، ويقترح ما يُراجَع.', den: 'Reviews who works with you on the project, their permissions and activity, and suggests what to review.',
    job: 'Act as the team affairs role. From "Extra data" (the team members of this project with their roles, permissions and join dates, and recent activity if listed), summarize who is on the team and what each one can reach, point out permissions that look wider than the role needs, members with no recent activity, and work that has no one assigned. If there are no team members, say so plainly. Suggest up to 3 note tasks. You have no payroll, attendance or contract data: never mention salaries, leave or performance scores.' },
  custom: { ar: 'وكيل مخصص', en: 'Custom agent', dar: 'يعمل وفق التعليمات التي تكتبها أنت.', den: 'Works from the instructions you write.',
    job: 'Follow the owner\'s instructions below, using only the data provided.' },
};

export type AgentTask =
  | { kind: 'note'; title: string; payload: { body: string } }
  | { kind: 'email'; title: string; payload: { to: string; subject: string; body: string } }
  | { kind: 'record'; title: string; payload: { collection: string; data: Record<string, string> } };

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Keeps only well-formed tasks: at most 5, emails to a valid address, records in a known non-private table. */
export function cleanTasks(raw: unknown, tables: string[]): AgentTask[] {
  if (!Array.isArray(raw)) return [];
  const out: AgentTask[] = [];
  for (const t of raw) {
    if (out.length >= 5 || !t || typeof t !== 'object') break;
    const o = t as Record<string, unknown>;
    const title = str(o.title, 160);
    if (title.length < 2) continue;
    if (o.kind === 'note') {
      const body = str(o.body, 2000); if (body.length < 2) continue;
      out.push({ kind: 'note', title, payload: { body } });
    } else if (o.kind === 'email') {
      const to = str(o.to, 200).toLowerCase(), subject = str(o.subject, 150), body = str(o.body, 2000);
      if (!EMAIL.test(to) || subject.length < 2 || body.length < 2) continue;
      out.push({ kind: 'email', title, payload: { to, subject, body } });
    } else if (o.kind === 'record') {
      const collection = str(o.collection, 60);
      if (!tables.includes(collection) || collection.startsWith('my_') || !o.data || typeof o.data !== 'object' || Array.isArray(o.data)) continue;
      const data: Record<string, string> = {};
      for (const [k, v] of Object.entries(o.data as Record<string, unknown>).slice(0, 20)) if (/^[\w؀-ۿ ]{1,40}$/.test(k) && (typeof v === 'string' || typeof v === 'number')) data[k] = String(v).slice(0, 500);
      if (!Object.keys(data).length) continue;
      out.push({ kind: 'record', title, payload: { collection, data } });
    }
  }
  return out;
}

/** Reads the model's answer: one JSON object with a summary and tasks. */
export function parseAgentOutput(text: string, tables: string[]): { summary: string; tasks: AgentTask[] } | null {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]) as { summary?: unknown; tasks?: unknown };
    const summary = str(j.summary, 3000);
    if (summary.length < 2) return null;
    return { summary, tasks: cleanTasks(j.tasks, tables) };
  } catch { return null; }
}

export function cleanAgentInput(b: Record<string, unknown>) {
  const role = (AGENT_ROLES as readonly string[]).includes(String(b.role)) ? (b.role as AgentRole) : 'custom';
  const cadence = (CADENCES as readonly string[]).includes(String(b.cadence)) ? (b.cadence as Cadence) : 'weekly';
  const weekday = Math.min(6, Math.max(0, Math.round(Number(b.weekday) || 0)));
  const budget = Math.min(20000, Math.max(0, Math.round(Number(b.budget) || 0)));
  return { name: str(b.name, 60), role, instructions: str(b.instructions, 2000), cadence, weekday, budget, enabled: b.enabled !== false };
}

// The database accepts only the first five roles. A newer role is stored as 'custom' with a marker on the first line of
// the instructions; the marker never reaches the owner's screen or the model.
const DB_ROLES = ['insights', 'reviews', 'orders', 'content', 'custom'];
const MARK = /^#role:([a-z]+)\n?/;
export function packRole(role: AgentRole, instructions: string): { role: AgentRole; instructions: string } {
  const clean = instructions.replace(MARK, '');
  if (DB_ROLES.includes(role)) return { role, instructions: clean };
  const mark = `#role:${role}\n`;
  return { role: 'custom', instructions: mark + clean.slice(0, 2000 - mark.length) };
}
export function unpackRole(role: string, instructions: string): { role: AgentRole; instructions: string } {
  const m = MARK.exec(instructions || '');
  const r = m && role === 'custom' && (AGENT_ROLES as readonly string[]).includes(m[1]) ? (m[1] as AgentRole) : ((AGENT_ROLES as readonly string[]).includes(role) ? (role as AgentRole) : 'custom');
  return { role: r, instructions: (instructions || '').replace(MARK, '') };
}
/** Roles that read more than site events (expenses, returns, team members). */
export const needsExtra = (role: AgentRole) => role === 'finance' || role === 'people';

export type MeetingReport = { name: string; role: AgentRole; at: string; summary: string };
/** The latest finished report of each agent, newest agents' reports first, for the meeting. */
export function latestReports(agents: { id: number; name: string; role: AgentRole }[], runs: { agent_id: number; at: string; status: string; summary: string }[]): MeetingReport[] {
  const out: MeetingReport[] = [];
  for (const a of agents) {
    const r = runs.filter((x) => x.agent_id === a.id && x.status === 'ok' && (x.summary || '').trim().length > 1).sort((x, y) => (x.at < y.at ? 1 : -1))[0];
    if (r) out.push({ name: a.name, role: a.role, at: r.at, summary: r.summary.slice(0, 3000) });
  }
  return out;
}
