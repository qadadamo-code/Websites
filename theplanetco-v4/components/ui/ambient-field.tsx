import { cn } from "@/lib/utils";
import { ShaderBackground } from "@/components/ui/blue-light-swirl";

/**
 * The moving layer that sits behind the glass panels.
 *
 * A single WebGL field supplies the motion — slow warped bands running the
 * brand ramp. It replaced the earlier stack of CSS gradient blobs rather than
 * joining it: two independent background systems doubled the cost and read as
 * clutter through the glass.
 *
 * Render inside a positioned, overflow-clipped parent; the panel sits above at
 * a higher z-index so the movement is refracted by its backdrop-filter.
 */
export function AmbientField({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn("ambient-field", className)}>
      <ShaderBackground className="absolute inset-0 h-full w-full" />

      {/* Readability floor. The shader alone lifts the surface behind the
          panels far past what body copy can sit on, so it is damped before the
          glass ever sees it. Tuned against measured worst-case contrast. */}
      <div className="absolute inset-0 bg-void/55" />

      {/* Vignette — keeps the field from running hot at the edges and holds the
          composition toward the centre. */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(120% 90% at 50% 45%, transparent 30%, rgba(6,9,26,.55) 78%, rgba(6,9,26,.88) 100%)",
        }}
      />
    </div>
  );
}

/**
 * Solid orbs that straddle a panel's edges.
 *
 * Positioned against the panel rather than the section, so each one reliably
 * crosses a boundary: sharp where it overhangs, refracted where it passes
 * behind the glass. Render as a sibling of the panel inside a `relative`
 * wrapper — the panel clips its own overflow, so these cannot live inside it.
 */
export function AmbientOrbs({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("pointer-events-none absolute inset-0 z-0", className)}
    >
      {/* Crests the top edge, right of centre */}
      <span
        className="ambient-orb anim-orb hidden md:block"
        style={{
          left: "62%",
          top: "-3rem",
          width: "clamp(5.5rem, 11vw, 9.5rem)",
          aspectRatio: "1",
        }}
      />
      {/* Straddles the right edge, below the midline */}
      <span
        className="ambient-orb anim-orb hidden sm:block"
        style={{
          right: "-3rem",
          top: "46%",
          width: "clamp(6rem, 13vw, 11rem)",
          aspectRatio: "1",
          animationDelay: "-7s",
        }}
      />
      {/* Anchors the bottom-left corner */}
      <span
        className="ambient-orb anim-orb"
        style={{
          left: "-2.5rem",
          bottom: "-3.25rem",
          width: "clamp(6.5rem, 15vw, 12rem)",
          aspectRatio: "1",
          animationDelay: "-14s",
        }}
      />
    </div>
  );
}
