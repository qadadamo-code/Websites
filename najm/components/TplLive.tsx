'use client';
import { useEffect, useRef, useState } from 'react';
import { SITES_ORIGIN } from '@/lib/env';
import { tplSlug } from '@/lib/tplBuilt';

/** The real built template, shown small on its card. It loads only when the card comes into view. */
export function TplLive({ id, label }: { id: string; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(false);
  const [scale, setScale] = useState(0.25);
  useEffect(() => {
    const el = box.current; if (!el) return;
    const fit = () => setScale(el.clientWidth / 1280);
    fit();
    const ro = new ResizeObserver(fit); ro.observe(el);
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { setOn(true); io.disconnect(); } }, { rootMargin: '200px' });
    io.observe(el);
    return () => { ro.disconnect(); io.disconnect(); };
  }, []);
  return (
    <div className="tpl-live" ref={box} aria-hidden="true">
      {on && <iframe src={`${SITES_ORIGIN}/s/${tplSlug(id)}`} title={label} loading="lazy" tabIndex={-1} sandbox="allow-scripts allow-same-origin" style={{ transform: `scale(${scale})` }} />}
    </div>
  );
}
