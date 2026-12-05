"use client";

import { useEffect, useRef, type ReactNode } from "react";

interface MagneticProps {
  children: ReactNode;
  className?: string;
  /** Attraction radius in px (guidelines: ~130px). */
  radius?: number;
  /** How far the element travels, as a fraction of the cursor offset. */
  strength?: number;
}

/**
 * Magnetic hover — the element is attracted to the cursor within `radius`.
 * Gravity as a micro-interaction, subtle enough for government clients.
 *
 * Disabled entirely on touch/coarse pointers and under reduced motion, where
 * the child keeps its normal press states.
 */
export function Magnetic({
  children,
  className,
  radius = 130,
  strength = 0.28,
}: MagneticProps) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const fine = window.matchMedia("(pointer: fine)").matches;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!fine || reduced) return;

    let frame = 0;

    const onMove = (event: PointerEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const rect = el.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = event.clientX - cx;
        const dy = event.clientY - cy;
        const distance = Math.hypot(dx, dy);

        if (distance < radius) {
          const pull = 1 - distance / radius;
          el.style.transform = `translate(${dx * strength * pull}px, ${dy * strength * pull}px)`;
        } else {
          el.style.transform = "";
        }
      });
    };

    const onLeave = () => {
      cancelAnimationFrame(frame);
      el.style.transform = "";
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerleave", onLeave);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerleave", onLeave);
    };
  }, [radius, strength]);

  return (
    <span
      ref={ref}
      className={className}
      style={{
        display: "inline-flex",
        transition: "transform 400ms cubic-bezier(0.16, 1, 0.3, 1)",
      }}
    >
      {children}
    </span>
  );
}
