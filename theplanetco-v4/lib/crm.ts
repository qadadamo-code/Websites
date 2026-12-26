/* Planet CRM public feed (team, clients, latest studio work, public updates).
   Read at build time for the first paint; components/v4/crm.tsx refreshes it live in the browser. */

export const FEED_URL = "https://crm.theplanetco.com/api/public/site-feed";

export type CrmMember = { id: string; name: string; nameEn: string; title: string; department?: string; photo?: boolean; photoUrl?: string };
export type CrmClient = { id: string; name: string; brand?: string; industry?: string; current?: boolean; logo?: boolean; logoUrl?: string };
export type CrmWork = { id: string; client: string; kind: "image" | "video"; cover: string; video?: string; date: string; award?: string };
export type CrmUpdate = { id: string; title: string; titleEn?: string; line: string; lineEn?: string; at: string; area?: string };
export type Feed = { team: CrmMember[]; clients: CrmClient[]; works: CrmWork[]; updates: CrmUpdate[]; generatedAt?: string };

const EMPTY: Feed = { team: [], clients: [], works: [], updates: [] };

/** Keeps only what belongs on a public page. */
export function cleanFeed(raw: Partial<Feed> | null | undefined): Feed {
  if (!raw) return EMPTY;
  const team = (raw.team ?? []).filter((m) => m && m.name);
  const people = new Set(team.map((m) => (m.nameEn || "").toLowerCase()));
  const clients = (raw.clients ?? []).filter((c) => c && c.name && c.logoUrl && c.name.toLowerCase() !== "planet" && !people.has(c.name.toLowerCase()));
  const seen = new Set<string>();
  const works = (raw.works ?? []).filter((w) => {
    if (!w || !w.cover || !w.client || w.client.toLowerCase() === "planet") return false;
    const k = w.cover.replace(/_thumb|\.mp4\.jpg$/g, "");
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const updates = (raw.updates ?? []).filter((u) => u && u.title && u.area !== "culture" && u.area !== "hr");
  return { team, clients, works, updates, generatedAt: raw.generatedAt };
}

let memo: Promise<Feed> | null = null;
export function getFeed(): Promise<Feed> {
  if (!memo)
    memo = fetch(FEED_URL, { signal: AbortSignal.timeout(15000) })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => cleanFeed(j))
      .catch(() => EMPTY);
  return memo;
}

const LEADS = /ceo|founder|coo|chief|head of/i;
export const isLead = (m: CrmMember) => LEADS.test(m.title || "");
