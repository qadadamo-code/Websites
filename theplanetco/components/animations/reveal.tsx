"use client";

import { useEffect, useRef, type ElementType, type ReactNode } from "react";
import { cn } from "@/lib/utils";

interface RevealProps {
  children: ReactNode;
  className?: string;
  /** Stagger in ms. */
  delay?: number;
  /** `fade` slides up; `mask` wipes in from the bottom edge. */
  variant?: "fade" | "mask";
  /**
   * `scroll` waits for the viewport (default).
   * `load` plays immediately in pure CSS — use for above-the-fold content so
   * it never depends on hydration or an observer.
   */
  trigger?: "scroll" | "load";
  as?: ElementType;
}

/**
 * Reveal.
 *
 * Content is present in the server HTML either way. Scroll reveals only apply
 * their hidden state when the `js` class is on <html>, so the page stays fully
 * readable without JavaScript (guidelines 09/13 — "content visible without
 * JavaScript", "motion that delays content" is forbidden).
 */
export function Reveal({
  children,
  className,
  delay = 0,
  variant = "fade",
  trigger = "scroll",
  as: Tag = "div",
}: RevealProps) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    if (trigger === "load") return;

    const el = ref.current;
    if (!el) return;

    // If the observer is unavailable, show content immediately.
    if (typeof IntersectionObserver === "undefined") {
      el.classList.add("is-in");
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-in");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -8% 0px" },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [trigger]);

  return (
    <Tag
      ref={ref}
      className={cn(
        trigger === "load"
          ? "reveal-load"
          : variant === "mask"
            ? "reveal-mask"
            : "reveal",
        className,
      )}
      style={{ "--reveal-delay": `${delay}ms` } as React.CSSProperties}
    >
      {children}
    </Tag>
  );
}
