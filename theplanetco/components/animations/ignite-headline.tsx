"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

interface IgniteHeadlineProps {
  /**
   * Headline split into segments. `key: true` words ignite to white;
   * the rest stay in Haze (mixed emphasis, guidelines 05/13).
   */
  segments: { text: string; key?: boolean }[];
  className?: string;
  as?: "h1" | "h2" | "h3" | "p";
}

/**
 * Mixed-emphasis headline. Connective words sit in Haze, key words ignite to
 * white on reveal with a 200ms stagger. Renders fully coloured without JS.
 */
export function IgniteHeadline({
  segments,
  className,
  as: Tag = "h2",
}: IgniteHeadlineProps) {
  const ref = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const targets = Array.from(el.querySelectorAll<HTMLElement>(".ignite"));
    if (typeof IntersectionObserver === "undefined") {
      targets.forEach((t) => t.classList.add("is-in"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          targets.forEach((t) => t.classList.add("is-in"));
          observer.disconnect();
        });
      },
      { threshold: 0.35 },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Stagger only counts key words, so connective words don't consume a beat.
  const delays = segments.reduce<number[]>((acc, segment, i) => {
    const previous = i === 0 ? 0 : acc[i - 1];
    acc.push(segment.key ? previous + 90 : previous);
    return acc;
  }, []);

  return (
    <Tag ref={ref} className={className}>
      {segments.map((segment, i) => {
        if (!segment.key) {
          return (
            <span key={i} className="t-haze">
              {segment.text}
            </span>
          );
        }
        return (
          <span
            key={i}
            className={cn("ignite text-white")}
            style={{ "--reveal-delay": `${delays[i] - 90}ms` } as React.CSSProperties}
          >
            {segment.text}
          </span>
        );
      })}
    </Tag>
  );
}
