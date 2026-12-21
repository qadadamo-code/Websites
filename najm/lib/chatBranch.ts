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
