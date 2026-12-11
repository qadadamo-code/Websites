// Pure helpers for project AI agents (no server imports, so they can be tested alone).

export const AGENT_ROLES = ['insights', 'reviews', 'orders', 'content', 'custom'] as const;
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
