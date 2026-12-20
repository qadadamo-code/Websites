import type { EngineId } from './contracts';

// What each engine can really do today. The level is a statement about the code, not about a plan:
//   enforced = server code decides it, whatever the model writes
//   available = server code exists and works when used, but no rule forces it on every build
//   prompt   = the model is told to do it; nothing checks the result
//   missing  = not built
// The router and the owner-facing text read this table, so a product is never promised a capability that is not there.

export type CapLevel = 'enforced' | 'available' | 'prompt' | 'missing';
export type Capability = { id: string; en: string; level: Record<EngineId, CapLevel> };
export type EngineInfo = {
  id: EngineId;
  version: string;
  /** live = serves real projects; partial = shared server services exist, no separate build path; planned = design only. */
  state: 'live' | 'partial' | 'planned';
  artifact: string;
  en: string;
};

export const ENGINES: Record<EngineId, EngineInfo> = {
  FAST: { id: 'FAST', version: '1.0', state: 'live', artifact: 'one HTML page with shared runtime services', en: 'Fast site engine: the builder every project runs on today.' },
  COMMERCE: { id: 'COMMERCE', version: '0.1', state: 'partial', artifact: 'storefront page over server-side store services', en: 'Commerce engine: server-side pricing, orders, stock and coupons exist; catalogue still lives in the page.' },
  FULL_STACK: { id: 'FULL_STACK', version: '0.0', state: 'planned', artifact: 'multi-file app with its own schema and server code', en: 'Full-stack engine: not built. Systems run on the fast engine with the shared record store.' },
};

const cap = (id: string, en: string, FAST: CapLevel, COMMERCE: CapLevel, FULL_STACK: CapLevel): Capability => ({ id, en, level: { FAST, COMMERCE, FULL_STACK } });

export const CAPABILITIES: Capability[] = [
  cap('pages.single', 'One page with sections', 'enforced', 'enforced', 'missing'),
  cap('pages.multi', 'Several real routes', 'prompt', 'prompt', 'missing'),
  cap('i18n.rtl_ltr', 'Arabic and English with direction', 'prompt', 'prompt', 'missing'),
  cap('quality.gate', 'Page checks before save and publish', 'enforced', 'enforced', 'missing'),
  cap('quality.browser_probe', 'Buttons, forms and widths checked in the owner\'s browser', 'available', 'available', 'missing'),
  cap('versions.restore', 'Version archive and restore', 'enforced', 'enforced', 'missing'),
  cap('forms.whatsapp', 'Contact and booking forms sent to the owner on WhatsApp', 'prompt', 'prompt', 'missing'),
  cap('forms.capture', 'Form submissions saved on the server', 'enforced', 'enforced', 'missing'),
  cap('visitors.accounts', 'Visitor accounts on a published site', 'enforced', 'enforced', 'missing'),
  cap('records.store', 'Shared record store with per-collection rules', 'enforced', 'enforced', 'missing'),
  cap('records.members', 'Staff sign-in with roles for a system', 'enforced', 'enforced', 'missing'),
  cap('records.own_schema', 'Own SQL schema and migrations per project', 'missing', 'missing', 'missing'),
  cap('server.custom_logic', 'Custom server code per project', 'missing', 'missing', 'missing'),
  cap('commerce.catalog_db', 'Product catalogue kept in the database', 'available', 'available', 'missing'),
  cap('commerce.price_server', 'Order amounts computed on the server', 'missing', 'enforced', 'missing'),
  cap('commerce.coupons', 'Coupons checked on the server', 'missing', 'enforced', 'missing'),
  cap('commerce.stock', 'Stock taken on paid or cash orders', 'missing', 'enforced', 'missing'),
  cap('commerce.cod', 'Cash on delivery orders', 'missing', 'enforced', 'missing'),
  cap('commerce.pay_online', 'Online payment through the owner\'s provider account', 'missing', 'enforced', 'missing'),
  cap('commerce.shipping_carrier', 'Carrier booking and tracking', 'missing', 'missing', 'missing'),
  cap('commerce.refunds', 'Refunds and partial returns', 'missing', 'missing', 'missing'),
  cap('export.source', 'Export that runs outside Najm', 'missing', 'missing', 'missing'),
];

const BY_ID = new Map(CAPABILITIES.map((c) => [c.id, c]));

export function capLevel(engine: EngineId, capId: string): CapLevel {
  return BY_ID.get(capId)?.level[engine] ?? 'missing';
}

/** Capabilities from the list that the engine has no server code for. Unknown ids count as unsupported. */
export function unsupported(engine: EngineId, capIds: string[]): string[] {
  return capIds.filter((id) => { const l = capLevel(engine, id); return l !== 'enforced' && l !== 'available'; });
}
