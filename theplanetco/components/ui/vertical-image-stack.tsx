"use client";

import { useCallback, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { motion, useReducedMotion, type PanInfo } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import type { CaseStudy } from "@/types";
import { ProjectVisual } from "@/components/ui/project-visual";

/**
 * Vertical card stack — drag or use the rail to move through featured work.
 *
 * Adapted from the supplied component. Four changes were required to make it
 * work in this project:
 *
 *  1. The original styled itself with shadcn tokens (bg-background, bg-card,
 *     text-foreground, ring-border, text-muted-foreground). This project has no
 *     shadcn theme layer, so those resolve to nothing and the cards render
 *     black on black. They are mapped to Planet's tokens instead.
 *  2. It attached a `wheel` listener to `window`, so any scroll anywhere on the
 *     page advanced the stack. On a long page that makes normal scrolling
 *     impossible. Wheel navigation is removed; drag, the rail and keyboard all
 *     remain, so nothing is lost but the hijack.
 *  3. `h-screen` became a bounded section height — this sits inside a page.
 *  4. The hardcoded stock photography is replaced by the real case-study
 *     compositions and client logos. Planet has no shot library and the brand
 *     guidelines rule out stock.
 */
export function VerticalImageStack({ studies }: { studies: CaseStudy[] }) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const lastNavigationTime = useRef(0);
  const reduceMotion = useReducedMotion();
  const navigationCooldown = 400;

  const navigate = useCallback(
    (direction: number) => {
      const now = Date.now();
      if (now - lastNavigationTime.current < navigationCooldown) return;
      lastNavigationTime.current = now;

      setCurrentIndex((prev) => {
        if (direction > 0) return prev === studies.length - 1 ? 0 : prev + 1;
        return prev === 0 ? studies.length - 1 : prev - 1;
      });
    },
    [studies.length],
  );

  const handleDragEnd = (
    _: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo,
  ) => {
    const threshold = 50;
    if (info.offset.y < -threshold) navigate(1);
    else if (info.offset.y > threshold) navigate(-1);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "ArrowDown" || event.key === "ArrowRight") {
      event.preventDefault();
      navigate(1);
    } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
      event.preventDefault();
      navigate(-1);
    }
  };

  /** Offset of `index` from the active card, wrapped to the shortest path. */
  const offsetOf = (index: number) => {
    const total = studies.length;
    let diff = index - currentIndex;
    if (diff > total / 2) diff -= total;
    if (diff < -total / 2) diff += total;
    return diff;
  };

  const getCardStyle = (index: number) => {
    const diff = offsetOf(index);
    if (diff === 0) return { y: 0, scale: 1, opacity: 1, zIndex: 5, rotateX: 0 };
    if (diff === -1) return { y: -150, scale: 0.84, opacity: 0.5, zIndex: 4, rotateX: 8 };
    if (diff === -2) return { y: -262, scale: 0.72, opacity: 0.22, zIndex: 3, rotateX: 15 };
    if (diff === 1) return { y: 150, scale: 0.84, opacity: 0.5, zIndex: 4, rotateX: -8 };
    if (diff === 2) return { y: 262, scale: 0.72, opacity: 0.22, zIndex: 3, rotateX: -15 };
    return {
      y: diff > 0 ? 380 : -380,
      scale: 0.6,
      opacity: 0,
      zIndex: 0,
      rotateX: diff > 0 ? -20 : 20,
    };
  };

  const active = studies[currentIndex];

  return (
    <div className="relative flex flex-col items-center gap-8 lg:flex-row lg:items-center lg:justify-center lg:gap-16">
      {/* Counter */}
      <div className="order-2 flex items-center gap-3 lg:order-1 lg:flex-col lg:gap-2">
        <span className="t-display text-[1.75rem] leading-none text-white tabular-nums">
          {String(currentIndex + 1).padStart(2, "0")}
        </span>
        <span aria-hidden="true" className="h-px w-8 bg-white/20 lg:my-1" />
        <span className="t-mono text-text-dim tabular-nums">
          {String(studies.length).padStart(2, "0")}
        </span>
      </div>

      {/* Stack */}
      <div
        role="group"
        aria-roledescription="carousel"
        aria-label="Featured work"
        tabIndex={0}
        onKeyDown={onKeyDown}
        /* Clipped and edge-faded. The offset neighbours extend well past the
           active card, and without this they collide with the heading above
           and the counter/rail below on narrow screens. */
        className="order-1 relative flex h-[28rem] w-full max-w-[17.5rem] items-center justify-center overflow-hidden rounded-[var(--radius-glass)] outline-none focus-visible:ring-2 focus-visible:ring-signal sm:h-[32rem] lg:order-2"
        style={{
          perspective: "1200px",
          maskImage:
            "linear-gradient(180deg, transparent 0%, #000 14%, #000 86%, transparent 100%)",
          WebkitMaskImage:
            "linear-gradient(180deg, transparent 0%, #000 14%, #000 86%, transparent 100%)",
        }}
      >
        {studies.map((study, index) => {
          if (Math.abs(offsetOf(index)) > 2) return null;
          const style = getCardStyle(index);
          const isCurrent = index === currentIndex;

          return (
            <motion.div
              key={study.slug}
              className="absolute cursor-grab active:cursor-grabbing"
              animate={{
                y: style.y,
                scale: style.scale,
                opacity: style.opacity,
                rotateX: style.rotateX,
                zIndex: style.zIndex,
              }}
              transition={
                reduceMotion
                  ? { duration: 0 }
                  : { type: "spring", stiffness: 300, damping: 30, mass: 1 }
              }
              drag={isCurrent ? "y" : false}
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={0.2}
              onDragEnd={handleDragEnd}
              style={{ transformStyle: "preserve-3d", zIndex: style.zIndex }}
              aria-hidden={!isCurrent}
            >
              <article className="relative h-[22rem] w-[16rem] overflow-hidden rounded-[var(--radius-glass)] border border-white/12 bg-space-2 shadow-[0_30px_70px_-25px_rgba(0,0,0,.85)] sm:h-[25rem] sm:w-[17.5rem]">
                <ProjectVisual
                  logo={study.logo}
                  client={study.client}
                  accent={study.accent}
                  ratio="h-full w-full"
                  withLogo={false}
                  sizes="280px"
                  className="!rounded-none !border-0"
                />

                {/* Top sheen */}
                <div
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-white/10 to-transparent"
                />

                {/* Client logo chip */}
                <span className="absolute left-4 top-4 inline-flex items-center rounded-lg bg-white/90 px-2.5 py-1.5">
                  <Image
                    src={study.logo}
                    alt={`${study.client} logo`}
                    width={72}
                    height={24}
                    draggable={false}
                    style={{ width: "auto", height: "auto" }}
                    className="max-h-4 max-w-[4rem] object-contain"
                  />
                </span>

                {/* Caption */}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-void via-void/85 to-transparent p-5 pt-14">
                  <p className="t-mono text-ionosphere/85">{study.industry}</p>
                  <h3 className="mt-1.5 text-[1rem] font-semibold leading-snug text-white">
                    {study.title}
                  </h3>
                  {isCurrent && (
                    <Link
                      href={`/work/${study.slug}`}
                      className="t-mono mt-3 inline-flex items-center gap-1.5 text-signal transition-colors duration-200 hover:text-ionosphere"
                      draggable={false}
                    >
                      View case study
                      <ArrowUpRight size={12} strokeWidth={2} aria-hidden="true" />
                    </Link>
                  )}
                </div>
              </article>
            </motion.div>
          );
        })}
      </div>

      {/* Rail */}
      <div className="order-3 flex items-center gap-2 lg:flex-col">
        {studies.map((study, index) => (
          <button
            key={study.slug}
            type="button"
            onClick={() => setCurrentIndex(index)}
            aria-label={`Show ${study.client}`}
            aria-current={index === currentIndex ? "true" : undefined}
            className={
              index === currentIndex
                ? "h-2 w-6 rounded-full bg-signal shadow-[0_0_10px_rgba(57,134,211,.9)] transition-all duration-300 lg:h-6 lg:w-2"
                : "h-2 w-2 rounded-full bg-white/25 transition-all duration-300 hover:bg-white/50"
            }
          />
        ))}
      </div>

      {/* Live region — announces the active card for assistive tech */}
      <p className="sr-only" role="status" aria-live="polite">
        {active.client} — {active.title}. Card {currentIndex + 1} of {studies.length}.
      </p>
    </div>
  );
}
