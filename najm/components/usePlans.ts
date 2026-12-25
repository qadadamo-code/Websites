'use client';
import { useEffect, useMemo, useState } from 'react';
import { sb } from '@/lib/supabase/client';
import { effectivePlans, type EffectivePlans, type PlansDoc } from '@/lib/planOverride';

// One read of the price override per page load, shared by every component that shows a price.
let cache: PlansDoc | null | undefined;
let inflight: Promise<PlansDoc | null> | null = null;
const subs = new Set<(d: PlansDoc | null) => void>();

function load(): Promise<PlansDoc | null> {
  if (cache !== undefined) return Promise.resolve(cache);
  if (!inflight) {
    inflight = Promise.resolve(sb().rpc('najm_plans_public'))
      .then(({ data, error }) => (error ? null : (data as PlansDoc | null) || null))
      .catch(() => null)
      .then((d) => { cache = d; inflight = null; return d; });
  }
  return inflight;
}

/** Re-reads the override (after the admin saves it) and updates every mounted consumer. */
export async function refreshPlans() {
  cache = undefined;
  const d = await load();
  subs.forEach((f) => f(d));
  return d;
}

/** Effective plans, packs and add-on prices. `ready` turns true once the override has been read. */
export function usePlans(): EffectivePlans & { ready: boolean } {
  const [doc, setDoc] = useState<PlansDoc | null | undefined>(cache);
  useEffect(() => {
    subs.add(setDoc);
    if (cache === undefined) load().then(setDoc);
    return () => { subs.delete(setDoc); };
  }, []);
  return useMemo(() => ({ ...effectivePlans(doc ?? null), ready: doc !== undefined }), [doc]);
}
