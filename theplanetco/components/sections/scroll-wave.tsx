"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { WaveAnimation } from "@/components/ui/wave-animation-1";

/**
 * Scroll-driven particle wave, used as a section background.
 *
 * Progress runs 0→1 as the host section travels through the viewport and is
 * written to a ref, not React state: this updates every scroll frame, and a
 * re-render per frame would cost far more than the effect is worth. The wave
 * shader reads the ref directly inside its own render loop.
 *
 * Render inside a `relative` section; the content above it needs a higher
 * z-index.
 */
export function ScrollWave({ className }: { className?: string }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef(0);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let frame: number | null = null;

    const measure = () => {
      frame = null;
      const rect = host.getBoundingClientRect();
      // Full sweep: from the section's top edge entering the bottom of the
      // viewport, to its bottom edge leaving the top.
      const span = rect.height + window.innerHeight;
      const travelled = window.innerHeight - rect.top;
      progressRef.current = Math.min(1, Math.max(0, travelled / span));
    };

    const onScroll = () => {
      if (frame === null) frame = requestAnimationFrame(measure);
    };

    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });

    return () => {
      if (frame !== null) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className={cn("pointer-events-none absolute inset-0 z-0 overflow-hidden", className)}
    >
      <WaveAnimation
        className="h-full w-full"
        progressRef={progressRef}
        particleColor="#9ccaf9"
        pointSize={2.6}
        waveSpeed={0.8}
        waveIntensity={11}
        amplitude={4.5}
        gridDistance={5}
      />

      {/* Keep the field behind the copy: it fades toward the text column and
          at both edges so headings never sit on moving particles. */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, var(--color-void) 0%, transparent 14%, transparent 84%, var(--color-void) 100%)",
        }}
      />
    </div>
  );
}
