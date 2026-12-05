"use client";

import * as React from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

/**
 * Fanned card stack.
 *
 * Cards arc away from the active one in 3D; the active card can be dragged or
 * swiped, the rest are clickable. Adapted from the supplied component:
 *
 *  · Uses this project's `cn` from `@/lib/utils` rather than redefining it.
 *  · Drops the shadcn colour tokens (`bg-foreground`, `text-muted-foreground`,
 *    `bg-secondary`), none of which exist in this palette — the dots now use
 *    Signal and the surrounding chrome uses the brand's own tokens.
 *  · Drops the built-in link affordance and default image card. Consumers pass
 *    `renderCard`, so the card can use `next/image` and real markup instead of
 *    a bare `<img>` — this stack carries 24 portraits.
 *  · Only `maxVisible` cards mount at a time, so a long list costs the same as
 *    a short one.
 */

export type CardStackItem = {
  id: string | number;
  title: string;
  description?: string;
  imageSrc?: string;
  tag?: string;
};

export type CardStackProps<T extends CardStackItem> = {
  items: T[];
  initialIndex?: number;
  /** How many cards are visible around the active one (odd reads best). */
  maxVisible?: number;
  cardWidth?: number;
  cardHeight?: number;
  /** How much neighbours overlap, 0..0.8. Higher overlaps more. */
  overlap?: number;
  /** Total fan angle in degrees. */
  spreadDeg?: number;
  perspectivePx?: number;
  depthPx?: number;
  tiltXDeg?: number;
  activeLiftPx?: number;
  activeScale?: number;
  inactiveScale?: number;
  springStiffness?: number;
  springDamping?: number;
  loop?: boolean;
  autoAdvance?: boolean;
  intervalMs?: number;
  pauseOnHover?: boolean;
  showDots?: boolean;
  className?: string;
  /** Names the control group for assistive tech. */
  label?: string;
  onChangeIndex?: (index: number, item: T) => void;
  renderCard: (item: T, state: { active: boolean }) => React.ReactNode;
};

function wrapIndex(n: number, len: number) {
  if (len <= 0) return 0;
  return ((n % len) + len) % len;
}

/** Smallest signed distance from `active` to `i`, wrapping when looping. */
function signedOffset(i: number, active: number, len: number, loop: boolean) {
  const raw = i - active;
  if (!loop || len <= 1) return raw;
  const alt = raw > 0 ? raw - len : raw + len;
  return Math.abs(alt) < Math.abs(raw) ? alt : raw;
}

export function CardStack<T extends CardStackItem>({
  items,
  initialIndex = 0,
  maxVisible = 7,
  cardWidth = 300,
  cardHeight = 380,
  overlap = 0.48,
  spreadDeg = 38,
  perspectivePx = 1100,
  depthPx = 120,
  tiltXDeg = 10,
  activeLiftPx = 22,
  activeScale = 1.03,
  inactiveScale = 0.94,
  springStiffness = 280,
  springDamping = 28,
  loop = true,
  autoAdvance = false,
  intervalMs = 3200,
  pauseOnHover = true,
  showDots = true,
  className,
  label = "Cards",
  onChangeIndex,
  renderCard,
}: CardStackProps<T>) {
  const reduceMotion = useReducedMotion();
  const len = items.length;

  const [active, setActive] = React.useState(() => wrapIndex(initialIndex, len));
  const [hovering, setHovering] = React.useState(false);

  const onChangeRef = React.useRef(onChangeIndex);
  React.useEffect(() => {
    onChangeRef.current = onChangeIndex;
  });
  React.useEffect(() => {
    if (len) onChangeRef.current?.(active, items[active]!);
  }, [active, items, len]);

  const maxOffset = Math.max(0, Math.floor(maxVisible / 2));
  const cardSpacing = Math.max(10, Math.round(cardWidth * (1 - overlap)));
  const stepDeg = maxOffset > 0 ? spreadDeg / maxOffset : 0;

  const prev = React.useCallback(() => {
    if (len && (loop || active > 0)) setActive((a) => wrapIndex(a - 1, len));
  }, [len, loop, active]);

  const next = React.useCallback(() => {
    if (len && (loop || active < len - 1)) setActive((a) => wrapIndex(a + 1, len));
  }, [len, loop, active]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      prev();
    }
    if (e.key === "ArrowRight") {
      e.preventDefault();
      next();
    }
  };

  React.useEffect(() => {
    if (!autoAdvance || reduceMotion || !len) return;
    if (pauseOnHover && hovering) return;
    const id = window.setInterval(() => next(), Math.max(700, intervalMs));
    return () => window.clearInterval(id);
  }, [autoAdvance, intervalMs, hovering, pauseOnHover, reduceMotion, len, next]);

  if (!len) return null;

  return (
    <div
      className={cn("w-full", className)}
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
    >
      <div
        className="relative w-full"
        style={{ height: Math.max(380, cardHeight + 80) }}
        tabIndex={0}
        role="group"
        aria-label={`${label}. Use the left and right arrow keys to move between cards.`}
        onKeyDown={onKeyDown}
      >
        {/* Ground shadow, so the fan reads as sitting on a surface */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 mx-auto h-40 w-[76%] rounded-full bg-void/50 blur-3xl"
        />

        <div
          className="absolute inset-0 flex items-end justify-center"
          style={{ perspective: `${perspectivePx}px` }}
        >
          <AnimatePresence initial={false}>
            {items.map((item, i) => {
              const off = signedOffset(i, active, len, loop);
              const abs = Math.abs(off);
              if (abs > maxOffset) return null;

              const isActive = off === 0;
              const rotateZ = off * stepDeg;
              const x = off * cardSpacing;
              const y = abs * 10;
              const z = -abs * depthPx;
              const scale = isActive ? activeScale : inactiveScale;
              const lift = isActive ? -activeLiftPx : 0;
              const rotateX = isActive ? 0 : tiltXDeg;

              const dragProps = isActive
                ? {
                    drag: "x" as const,
                    dragConstraints: { left: 0, right: 0 },
                    dragElastic: 0.18,
                    onDragEnd: (
                      _e: unknown,
                      info: { offset: { x: number }; velocity: { x: number } },
                    ) => {
                      if (reduceMotion) return;
                      const threshold = Math.min(160, cardWidth * 0.22);
                      if (info.offset.x > threshold || info.velocity.x > 650) prev();
                      else if (info.offset.x < -threshold || info.velocity.x < -650) next();
                    },
                  }
                : {};

              return (
                <motion.div
                  key={item.id}
                  className={cn(
                    "absolute bottom-0 overflow-hidden rounded-[var(--radius-glass-sm)]",
                    "border border-white/12 shadow-[0_34px_90px_-32px_rgba(0,0,0,.9)]",
                    "select-none will-change-transform",
                    isActive ? "cursor-grab active:cursor-grabbing" : "cursor-pointer",
                  )}
                  style={{
                    width: cardWidth,
                    height: cardHeight,
                    zIndex: 100 - abs,
                    transformStyle: "preserve-3d",
                  }}
                  initial={reduceMotion ? false : { opacity: 0, y: y + 40, x, rotateZ, rotateX, scale }}
                  animate={{ opacity: 1, x, y: y + lift, rotateZ, rotateX, scale }}
                  transition={
                    reduceMotion
                      ? { duration: 0 }
                      : { type: "spring", stiffness: springStiffness, damping: springDamping }
                  }
                  onClick={() => setActive(i)}
                  {...dragProps}
                >
                  {/* translateZ lives on a child: framer animates the parent's
                      transform, and writing both would fight over it. */}
                  <div
                    className="h-full w-full"
                    style={{ transform: `translateZ(${z}px)`, transformStyle: "preserve-3d" }}
                  >
                    {renderCard(item, { active: isActive })}
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      </div>

      {showDots ? (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          {items.map((item, idx) => {
            const on = idx === active;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActive(idx)}
                aria-label={`Show ${item.title}`}
                aria-current={on ? "true" : undefined}
                className={cn(
                  "h-1.5 rounded-full transition-all duration-300 ease-[var(--ease-gravity)]",
                  on
                    ? "w-6 bg-signal shadow-[0_0_10px_rgba(57,134,211,.9)]"
                    : "w-1.5 bg-white/25 hover:bg-white/45",
                )}
              />
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
