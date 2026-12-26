"use client";

import { useEffect, useRef, useState } from "react";

interface CounterProps {
  /** Full display value, e.g. "+214%", "1.2M", "40+". */
  value: string;
  className?: string;
}

/**
 * Instrument counter — counts up once over 600ms in tabular figures.
 * Any non-numeric prefix or suffix is preserved.
 *
 * Renders the final value immediately when JavaScript, IntersectionObserver
 * or motion is unavailable, so the number is never hidden from the reader.
 */
export function Counter({ value, className }: CounterProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (
      typeof IntersectionObserver === "undefined" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    // Parsed inside the effect — a value computed during render would be a new
    // object each pass and would retrigger this effect indefinitely.
    const match = value.match(/^(\D*)([\d.,]+)(.*)$/);
    if (!match) return;

    const [, prefix, numberPart, suffix] = match;
    const target = parseFloat(numberPart.replace(/,/g, ""));
    if (!Number.isFinite(target)) return;

    const decimals = numberPart.includes(".") ? numberPart.split(".")[1].length : 0;

    let frame = 0;

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();

        const duration = 600;
        const start = performance.now();

        const tick = (now: number) => {
          const progress = Math.min((now - start) / duration, 1);
          // Gravity easing — decelerate into place.
          const eased = 1 - Math.pow(1 - progress, 3);
          if (progress < 1) {
            setDisplay(`${prefix}${(target * eased).toFixed(decimals)}${suffix}`);
            frame = requestAnimationFrame(tick);
          } else {
            setDisplay(value);
          }
        };

        frame = requestAnimationFrame(tick);
      },
      { threshold: 0.5 },
    );

    observer.observe(el);

    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [value]);

  return (
    <span ref={ref} className={className}>
      {display}
    </span>
  );
}
