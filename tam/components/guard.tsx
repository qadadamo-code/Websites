'use client';
import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useApp } from '@/lib/ctx';
import { Skel } from './ui';

/** Sends signed-out visitors to /login and back here afterwards. */
export function useNeedLogin() {
  const { me, meReady } = useApp(); const r = useRouter(); const path = usePathname();
  useEffect(() => { if (meReady && !me) r.replace(`/login?next=${encodeURIComponent(path)}`); }, [meReady, me, r, path]);
  return meReady && !!me;
}
export const Loading = () => <main className="shell"><div style={{ height: 70 }} /><Skel h={120} n={3} /></main>;
