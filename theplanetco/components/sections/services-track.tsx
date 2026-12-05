"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Horizontal track for the service blocks.
 *
 * Each block is a full-width slide and the row snaps, so the eleven services
 * are reached by scrolling sideways rather than through a very long page.
 *
 * Native scrolling does the work — the arrows and keys only call `scrollBy`.
 * That keeps trackpad swipe, touch drag, shift+wheel and the scrollbar all
 * working, and means a deep link like `/services#sales-crm` still lands,
 * because `scrollIntoView` moves a scroll container on the inline axis too.
 *
 * The container is focusable and labelled, so the slides are reachable by
 * keyboard: browsers only give a scroll region arrow-key control when it can
 * take focus.
 */
export function ServicesTrack({
  children,
  count,
}: {
  children: ReactNode;
  count: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);

  const go = useCallback((dir: -1 | 1) => {
    const el = ref.current;
    if (!el) return;
    el.scrollBy({ left: dir * el.clientWidth, behavior: "smooth" });
  }, []);

  /* Deep links have to be handled here. The browser will scroll a nested
     container for a fragment, but not reliably while the row is still
     laying out and snapping — `/services#sales-crm` landed six slides short.
     The nav dropdown links every service this way, so it is resolved
     explicitly on mount and on any later hash change. */
  useEffect(() => {
    const jump = (behavior: ScrollBehavior) => {
      const id = window.location.hash.slice(1);
      if (!id) return;
      const target = document.getElementById(id);
      if (!target || !ref.current?.contains(target)) return;
      target.scrollIntoView({ behavior, inline: "start", block: "nearest" });
    };
    // After first paint, so the slides have their width.
    const raf = requestAnimationFrame(() => jump("auto"));
    const onHash = () => jump("smooth");
    window.addEventListener("hashchange", onHash);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("hashchange", onHash);
    };
  }, []);

  /* Which slide is in view, read from scroll position rather than tracked, so
     dragging and deep links stay in sync with the readout. */
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onScroll = () => {
      const w = el.clientWidth || 1;
      setIndex(Math.round(el.scrollLeft / w));
    };
    onScroll();
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div className="relative">
      <div
        ref={ref}
        tabIndex={0}
        role="group"
        aria-label={`Services — ${count} in total, scroll sideways`}
        className={cn(
          "flex snap-x snap-mandatory overflow-x-auto overflow-y-hidden",
          // The bar is noise under a full-bleed editorial slide; the arrows,
          // the counter and the drag affordance carry the same information.
          "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        )}
      >
        {children}
      </div>

      {/* Controls */}
      <div className="pointer-events-none absolute inset-x-0 bottom-6 z-20 flex items-center justify-center gap-4 sm:bottom-8">
        <button
          type="button"
          onClick={() => go(-1)}
          disabled={index === 0}
          aria-label="Previous service"
          className="pointer-events-auto grid h-11 w-11 place-items-center rounded-full border border-ink/15 bg-white/90 text-ink shadow-[0_10px_30px_-12px_rgba(18,21,58,.5)] backdrop-blur transition-colors duration-200 hover:border-signal/50 disabled:opacity-35"
        >
          <ChevronLeft size={17} strokeWidth={1.75} />
        </button>

        <p className="t-mono pointer-events-auto rounded-full bg-white/85 px-3 py-1.5 text-ink/70 backdrop-blur" role="status" aria-live="polite">
          {index + 1} / {count}
        </p>

        <button
          type="button"
          onClick={() => go(1)}
          disabled={index >= count - 1}
          aria-label="Next service"
          className="pointer-events-auto grid h-11 w-11 place-items-center rounded-full border border-ink/15 bg-white/90 text-ink shadow-[0_10px_30px_-12px_rgba(18,21,58,.5)] backdrop-blur transition-colors duration-200 hover:border-signal/50 disabled:opacity-35"
        >
          <ChevronRight size={17} strokeWidth={1.75} />
        </button>
      </div>
    </div>
  );
}
