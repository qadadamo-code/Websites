import type { EngineId } from './contracts';
import { ENGINES } from './registry';

// Which engine a project belongs to. The answer depends only on the stored project, never on the wording of one
// message, so an edit can never move a project to another engine.

export type Route = {
  /** The engine that fits the product. */
  target: EngineId;
  /** The engine that will really run the request today. */
  serving: EngineId;
  /** True when the fitting engine is not built yet and the fast engine carries the project. Always reported. */
  degraded: boolean;
  reason: string;
};

const SYSTEM_KINDS = new Set(['system', 'app']);
const SELLING_KINDS = new Set(['store']);

export type RouteInput = {
  kind: string;
  /** The engine already recorded for this project, if any. It wins over everything else. */
  recorded?: EngineId | null;
  /** The built page uses the server store services (checkout, orders). */
  sells?: boolean;
};

export function routeEngine(p: RouteInput): Route {
  let target: EngineId;
  let reason: string;
  if (p.recorded) { target = p.recorded; reason = 'recorded on the project'; }
  else if (SYSTEM_KINDS.has(p.kind)) { target = 'FULL_STACK'; reason = `kind ${p.kind} is a working system`; }
  else if (SELLING_KINDS.has(p.kind) || p.sells) { target = 'COMMERCE'; reason = p.sells ? 'the page takes orders through the store services' : `kind ${p.kind} sells products`; }
  else { target = 'FAST'; reason = `kind ${p.kind || 'website'} is a content site`; }
  // A planned engine has no build path. The fast engine carries the project and the gap is stated, not hidden.
  // The commerce engine is the fast build path plus the store services, so it serves itself.
  const serving: EngineId = ENGINES[target].state === 'planned' ? 'FAST' : target;
  return { target, serving, degraded: serving !== target, reason };
}
