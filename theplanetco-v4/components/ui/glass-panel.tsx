"use client";

import { useRef, type ElementType, type ReactNode } from "react";
import { cn } from "@/lib/utils";

interface GlassPanelProps {
  children: ReactNode;
  className?: string;
  /** Hover elevation. Only for panels that are themselves interactive. */
  interactive?: boolean;
  /** Entrance animation. Transform-only, so it never gates content. */
  animate?: boolean;
  /** Entrance delay in ms. */
  delay?: number;
  /** Travelling reflection. Off for small panels, where it reads as a glitch. */
  sweep?: boolean;
  /** Dark wash behind the text side. Disable for panels that hold no copy. */
  scrim?: boolean;
  as?: ElementType;
}

/**
 * Layered glass panel.
 *
 * Stack, bottom to top: backdrop-filter on the element itself, the gloss and
 * rim pseudo-elements, then the rendered sub-layers (scrim, sweep, noise,
 * cursor sheen), then content at z-index 2.
 *
 * Styling lives in globals.css rather than utility classes because the rim
 * needs a mask-composite border and the layers need to stack in a fixed order.
 *
 * Never nest one inside another — a second blur pass over already-frosted
 * pixels reads as mud. Put solid objects behind it instead.
 */
export function GlassPanel({
  children,
  className,
  interactive = false,
  animate = false,
  delay = 0,
  sweep = true,
  scrim = true,
  as: Tag = "div",
}: GlassPanelProps) {
  const ref = useRef<HTMLElement>(null);

  /**
   * Writes pointer position to CSS custom properties for the cursor sheen.
   * Kept off React state on purpose — this fires on every pointer move, and a
   * re-render per frame would cost far more than the effect is worth.
   */
  const onPointerMove = (event: React.PointerEvent<HTMLElement>) => {
    const el = ref.current;
    if (!el || event.pointerType !== "mouse") return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${((event.clientX - rect.left) / rect.width) * 100}%`);
    el.style.setProperty("--my", `${((event.clientY - rect.top) / rect.height) * 100}%`);
  };

  return (
    <Tag
      ref={ref}
      onPointerMove={onPointerMove}
      className={cn(
        "glass-panel",
        interactive && "glass-panel-interactive",
        animate && "anim-panel-in",
        className,
      )}
      style={animate ? { animationDelay: `${delay}ms` } : undefined}
    >
      {scrim && <span aria-hidden="true" className="glass-layer glass-scrim" />}
      {sweep && <span aria-hidden="true" className="glass-layer glass-sweep" />}
      <span aria-hidden="true" className="glass-layer glass-noise" />
      <span aria-hidden="true" className="glass-layer glass-cursor" />
      {children}
    </Tag>
  );
}
