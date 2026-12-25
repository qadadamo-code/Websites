// Contracts shared by every build path of Najm (web chat, WhatsApp, MCP). They describe a request, the product
// being built and the result in plain data, so an engine can be chosen and checked by code instead of by prompt
// wording. Nothing here calls a model or the database.

/** The three execution engines. Names are internal: owners never pick one. */
export type EngineId = 'FAST' | 'COMMERCE' | 'FULL_STACK';
export const ENGINE_IDS: EngineId[] = ['FAST', 'COMMERCE', 'FULL_STACK'];

export type BuildChannel = 'web' | 'wa' | 'mcp' | 'voice';
export type BuildIntent = 'create' | 'edit' | 'rebuild' | 'review';

/** Version of the ProjectSpec shape below. Raise it on any breaking change and keep a reader for the old one. */
export const SPEC_VERSION = 1;

export type SpecRole = { id: string; name: string; can: string[] };
export type SpecField = { name: string; type: 'text' | 'number' | 'date' | 'bool' | 'choice' | 'link' | 'money' | 'file'; required?: boolean; link?: string };
export type SpecCollection = { name: string; fields: SpecField[]; states?: string[] };
export type SpecPage = { id: string; path: string; title: string; sections: string[] };
export type SpecRequirement = { id: string; text: string; status: 'open' | 'done' | 'partial' | 'blocked'; evidence?: string };

/** What the product is, independent of how it is built. */
export type ProjectSpec = {
  specVersion: number;
  projectId: string;
  /** The stored project kind (website, landing, menu, booking, store, system, app). */
  kind: string;
  name: string;
  languages: string[];
  pages: SpecPage[];
  collections: SpecCollection[];
  roles: SpecRole[];
  /** Capability ids from the engine registry that this product uses or asks for. */
  capabilities: string[];
  integrations: string[];
  requirements: SpecRequirement[];
  /** Where the spec came from: read from a built page, or written by the planner. */
  source: 'legacy-html' | 'planner';
};

/**
 * One request, normalised. Identity and permissions are always taken from the server session by the caller;
 * nothing in this object may be copied from model output or from the browser without that check.
 */
export type BuildRequest = {
  requestId: string;
  channel: BuildChannel;
  projectId: string;
  /** The project owner (tenant). */
  tenantId: string;
  /** Who is asking: the owner or a member with edit rights. */
  actorId: string;
  intent: BuildIntent;
  text: string;
  /** Hash of the page the request was written against; a save is refused when the stored page has moved on. */
  baseVersion: string | null;
  /** Upper bound in stars the request may spend; null = the plan's normal rule. */
  budgetStars: number | null;
};

export type JobStatus = 'queued' | 'running' | 'blocked' | 'failed' | 'cancelled' | 'verified' | 'ready_to_publish' | 'published';

export type CheckEvidence = { id: string; result: 'pass' | 'fail' | 'na' | 'untested'; detail?: string };

export type BuildResult = {
  requestId: string;
  engine: EngineId;
  engineVersion: string;
  specVersion: number;
  status: JobStatus;
  /** Hash of the saved artefact (the page for the fast engine). */
  artifactHash: string | null;
  checks: CheckEvidence[];
  /** Requested capabilities the engine could not deliver; never empty silently. */
  unsupported: string[];
  stars: number;
  ms: number;
};

export type SpecProblem = { path: string; problem: string };

const KINDS = ['website', 'landing', 'menu', 'booking', 'store', 'system', 'app'];
const NAME_RE = /^[a-z][a-z0-9_]{0,39}$/;

/** Structural check of a spec. An empty list means it can be handed to an engine. */
export function validateSpec(s: ProjectSpec): SpecProblem[] {
  const out: SpecProblem[] = [];
  const bad = (path: string, problem: string) => out.push({ path, problem });
  if (s.specVersion !== SPEC_VERSION) bad('specVersion', `expected ${SPEC_VERSION}`);
  if (!s.projectId) bad('projectId', 'missing');
  if (!KINDS.includes(s.kind)) bad('kind', 'unknown kind');
  if (!s.languages.length) bad('languages', 'at least one language');
  const pageIds = new Set<string>();
  const paths = new Set<string>();
  s.pages.forEach((p, i) => {
    if (!p.id || pageIds.has(p.id)) bad(`pages[${i}].id`, 'missing or repeated');
    if (!p.path.startsWith('/') && !p.path.startsWith('#')) bad(`pages[${i}].path`, 'must start with / or #');
    if (paths.has(p.path)) bad(`pages[${i}].path`, 'repeated');
    pageIds.add(p.id); paths.add(p.path);
  });
  const cols = new Set<string>();
  s.collections.forEach((c, i) => {
    if (!NAME_RE.test(c.name)) bad(`collections[${i}].name`, 'lowercase English name');
    if (cols.has(c.name)) bad(`collections[${i}].name`, 'repeated');
    cols.add(c.name);
  });
  s.collections.forEach((c, i) => {
    const seen = new Set<string>();
    c.fields.forEach((f, j) => {
      if (!NAME_RE.test(f.name) || seen.has(f.name)) bad(`collections[${i}].fields[${j}].name`, 'invalid or repeated');
      seen.add(f.name);
      if (f.type === 'link' && (!f.link || !cols.has(f.link))) bad(`collections[${i}].fields[${j}].link`, 'links to an unknown collection');
    });
  });
  const roleIds = new Set<string>();
  s.roles.forEach((r, i) => {
    if (!r.id || roleIds.has(r.id)) bad(`roles[${i}].id`, 'missing or repeated');
    roleIds.add(r.id);
  });
  const reqIds = new Set<string>();
  s.requirements.forEach((r, i) => {
    if (!r.id || reqIds.has(r.id)) bad(`requirements[${i}].id`, 'missing or repeated');
    if (r.status === 'done' && !r.evidence) bad(`requirements[${i}].evidence`, 'a done requirement needs evidence');
    reqIds.add(r.id);
  });
  return out;
}
