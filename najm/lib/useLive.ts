'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { sb } from '@/lib/supabase/client';

// Working on a project together, live: who else has the project open right now, who is changing it at this moment,
// and a signal when someone else's change lands so everyone's screen shows the new version. One private channel per
// project; only the owner and the project's members may join it (checked by the database, schema v48).

export type Peer = { key: string; uid: string; name: string; busy: boolean; where: string };
export type Change = { by: string; what: 'page' | 'file' | 'data'; path?: string; at: number };

const tab = typeof window !== 'undefined' ? Math.random().toString(36).slice(2, 10) : 'srv';

export function useLive(projectId: string | null | undefined, where: string, onChange?: (c: Change) => void) {
  const [peers, setPeers] = useState<Peer[]>([]);
  const [last, setLast] = useState<Change | null>(null);
  const ch = useRef<ReturnType<ReturnType<typeof sb>['channel']> | null>(null);
  const me = useRef<{ uid: string; name: string; busy: boolean }>({ uid: '', name: '', busy: false });
  const cb = useRef(onChange); cb.current = onChange;

  useEffect(() => {
    if (!projectId) return;
    let gone = false;
    (async () => {
      const s = sb();
      const { data: u } = await s.auth.getUser();
      if (!u.user || gone) return;
      const { data: prof } = await s.from('najm_profiles').select('full_name').eq('id', u.user.id).maybeSingle();
      me.current = { uid: u.user.id, name: (prof?.full_name || '').trim().slice(0, 40) || 'عضو', busy: false };
      try { await s.realtime.setAuth(); } catch { /* the client keeps its own token */ }
      if (gone) return;
      const c = s.channel('najm:project:' + projectId, { config: { private: true, presence: { key: u.user.id + ':' + tab }, broadcast: { self: false } } });
      ch.current = c;
      c.on('presence', { event: 'sync' }, () => {
        const st = c.presenceState() as Record<string, { uid: string; name: string; busy: boolean; where: string }[]>;
        setPeers(Object.entries(st).map(([key, v]) => ({ key, ...(v[v.length - 1] || { uid: '', name: '', busy: false, where: '' }) })).filter((p) => p.key !== u.user!.id + ':' + tab));
      }).on('broadcast', { event: 'changed' }, ({ payload }) => {
        const x = payload as Change;
        if (!x || typeof x.by !== 'string') return;
        const c2: Change = { by: String(x.by).slice(0, 40), what: x.what === 'file' || x.what === 'data' ? x.what : 'page', path: typeof x.path === 'string' ? x.path.slice(0, 200) : undefined, at: Date.now() };
        setLast(c2); cb.current?.(c2);
      }).subscribe((status: string) => { if (status === 'SUBSCRIBED') c.track({ uid: me.current.uid, name: me.current.name, busy: false, where }); });
    })();
    return () => { gone = true; if (ch.current) { sb().removeChannel(ch.current); ch.current = null; } setPeers([]); };
  }, [projectId, where]);

  const setBusy = useCallback((busy: boolean) => {
    if (me.current.busy === busy) return;
    me.current.busy = busy;
    ch.current?.track({ uid: me.current.uid, name: me.current.name, busy, where });
  }, [where]);
  const changed = useCallback((what: Change['what'], path?: string) => {
    ch.current?.send({ type: 'broadcast', event: 'changed', payload: { by: me.current.name, what, path } });
  }, []);

  // the same person in two tabs is shown once
  const others = Array.from(new Map(peers.filter((p) => p.uid !== me.current.uid).map((p) => [p.uid, p])).values());
  return { others, busyOther: others.find((p) => p.busy) || null, last, setBusy, changed };
}
