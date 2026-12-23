// Branching a chat: a new chat that starts with a copy of everything said before one earlier message, so the
// owner can take that request in another direction while the first conversation stays as it was.
// Only the conversation branches. The site itself is one page; its versions live in the archive.

export type BranchMsg = { id?: number; role: string; content: string };
export const MAX_CHATS = 12;
const MAX_COPY = 200;

/** The messages to copy: those before the chosen one, oldest first, at most the last 200. Empty when it cannot branch. */
export function branchRows(msgs: BranchMsg[], fromId: number): { role: 'user' | 'assistant'; content: string }[] {
  const at = msgs.findIndex((m) => m.id === fromId);
  if (at < 0 || msgs[at].role !== 'user') return [];
  return msgs.slice(0, at)
    .filter((m): m is BranchMsg & { role: 'user' | 'assistant' } => typeof m.id === 'number' && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.length > 0)
    .slice(-MAX_COPY).map((m) => ({ role: m.role, content: m.content }));
}

/** A short title from the request the branch starts at. */
export function branchTitle(text: string, ar: boolean): string {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  const head = (ar ? 'فرع: ' : 'Branch: ');
  return (head + (t.length > 40 ? t.slice(0, 40).trimEnd() + '…' : t || (ar ? 'محادثة' : 'chat'))).slice(0, 80);
}

/** The search text as a safe `ilike` pattern (%, _ and \ are taken literally), or '' when it is too short to search. */
export function likePattern(q: string): string {
  const s = String(q || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  return s.length < 2 ? '' : '%' + s.replace(/[\\%_]/g, (c) => '\\' + c) + '%';
}

/** Where else the search matched: the project's other chats with their number of matching messages, most first.
 *  `current` is the open chat ('' = the main chat, whose messages have no chat id). */
export function otherChatHits(rows: { chat_id: string | null }[], current: string, chats: { id: string; title: string }[]): { id: string; title: string; n: number }[] {
  const n = new Map<string, number>();
  for (const r of rows) { const k = r.chat_id || ''; if (k !== current) n.set(k, (n.get(k) || 0) + 1); }
  const out: { id: string; title: string; n: number }[] = [];
  for (const [id, c] of n) { const title = id ? chats.find((x) => x.id === id)?.title : ''; if (title !== undefined) out.push({ id, title, n: c }); }
  return out.sort((a, b) => b.n - a.n);
}
