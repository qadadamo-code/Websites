'use client';
import { useEffect, useState } from 'react';
import { useUI } from './providers';
import { useLive, type Change } from '@/lib/useLive';

/** Faces of the other people who have this project open, who is changing it now, and the refresh when their change
 *  lands. Used on the builder: while you work it tells the others, and their finished change reloads your view. */
export function LiveTogether({ projectId, busy, onChanged }: { projectId: string; busy: boolean; onChanged: (c: Change) => void }) {
  const { t } = useUI();
  const [flash, setFlash] = useState('');
  const live = useLive(projectId, 'builder', (c) => {
    if (c.what !== 'page') return;
    onChanged(c);
    setFlash(t(`${c.by} حدّث الصفحة`, `${c.by} updated the page`));
  });
  const { setBusy, changed } = live;
  const [was, setWas] = useState(false);
  useEffect(() => {
    setBusy(busy);
    if (was && !busy) changed('page'); // my change just landed: the others reload
    setWas(busy);
  }, [busy]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!flash) return; const x = setTimeout(() => setFlash(''), 6000); return () => clearTimeout(x); }, [flash]);

  if (!live.others.length && !flash) return null;
  return (
    <div className="lt" aria-live="polite">
      {live.others.slice(0, 4).map((p) => (
        <span key={p.uid} className={'lt-f' + (p.busy ? ' busy' : '')} title={p.busy ? t(`${p.name} يغيّر الصفحة الآن`, `${p.name} is changing the page now`) : t(`${p.name} يعمل على المشروع الآن`, `${p.name} is working on the project now`)}>{p.name.trim().charAt(0) || '؟'}</span>
      ))}
      {live.others.length > 4 && <span className="lt-f more">+{live.others.length - 4}</span>}
      {live.busyOther ? <small className="lt-t">{t(`${live.busyOther.name} يغيّر الصفحة الآن`, `${live.busyOther.name} is changing the page`)}</small> : flash ? <small className="lt-t ok">{flash}</small> : null}
    </div>
  );
}

