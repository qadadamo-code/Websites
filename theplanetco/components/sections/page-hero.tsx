import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Reveal } from "@/components/animations/reveal";
import { Breadcrumbs, type Crumb } from "@/components/ui/breadcrumbs";
import { GlassPanel } from "@/components/ui/glass-panel";
import { AmbientField, AmbientOrbs } from "@/components/ui/ambient-field";

interface PageHeroProps {
  eyebrow: string;
  title: ReactNode;
  /** Lowercase Atelier line. */
  personality?: string;
  description?: string;
  crumbs?: Crumb[];
  children?: ReactNode;
  /** Extra furniture rendered to the right on wide screens. */
  aside?: ReactNode;
  /** Centred editorial variant — eyebrow as a badge above a centred headline. */
  centered?: boolean;
}

/**
 * Shared header for every interior page.
 *
 * The panel is intentionally narrower than the container on wide screens, so
 * the moving field stays visible around it rather than being covered by one
 * large opaque block.
 */
export function PageHero({
  eyebrow,
  title,
  personality,
  description,
  crumbs,
  children,
  aside,
  centered = false,
}: PageHeroProps) {
  return (
    <section className="surface-void grain relative overflow-hidden pt-[calc(var(--nav-h)+2.5rem)] pb-20 sm:pb-28">
      <AmbientField />

      <div className="relative z-10 mx-auto max-w-[var(--container-wide)] px-5 sm:px-8">
        {crumbs && (
          <div className="mb-6">
            <Breadcrumbs items={crumbs} />
          </div>
        )}

        {/* Positioned wrapper: orbs at z-0 straddling the panel, panel at z-10.
            The centred variant also centres the panel itself — otherwise the
            copy is centred inside a panel that still sits flush left. */}
        <div
          className={cn(
            "relative",
            !aside && "lg:w-[86%] xl:w-[78%]",
            centered && "lg:mx-auto",
          )}
        >
          <AmbientOrbs />

          <GlassPanel
            animate
            className={cn(
              "relative z-10 p-7 [--panel-radius:var(--radius-glass-sm)] sm:p-11 sm:[--panel-radius:var(--radius-glass)] lg:p-14",
              aside && "lg:grid lg:grid-cols-[1.15fr_0.85fr] lg:items-start lg:gap-14",
            )}
          >
          <div
            className={cn(
              "flex flex-col gap-6",
              centered && "items-center text-center",
            )}
          >
            <Reveal trigger="load">
              {centered ? (
                /* Badge form — the eyebrow becomes a pill above the headline */
                <span className="chip !border-white/16 !bg-white/8">
                  <span className="dot !h-1.5 !w-1.5" aria-hidden="true" />
                  {eyebrow}
                </span>
              ) : (
                <p className="t-mono flex items-center gap-2.5 text-ionosphere/85">
                  <span className="dot !h-1.5 !w-1.5" aria-hidden="true" />
                  {eyebrow}
                </p>
              )}
            </Reveal>

            <Reveal trigger="load" delay={70}>
              <h1
                className={cn(
                  "t-hero text-white",
                  centered ? "max-w-[16ch]" : "max-w-[20ch]",
                )}
              >
                {title}
              </h1>
            </Reveal>

            {personality && (
              <Reveal trigger="load" delay={120}>
                <p className="t-hero-personality text-ionosphere">{personality}</p>
              </Reveal>
            )}

            {description && (
              <Reveal trigger="load" delay={170}>
                <p
                  className={cn(
                    "text-body leading-relaxed text-text-on-dark/80",
                    centered ? "max-w-[46ch]" : "max-w-[58ch]",
                  )}
                >
                  {description}
                </p>
              </Reveal>
            )}

            {children && (
              <Reveal trigger="load" delay={220} className="mt-1 block">
                {children}
              </Reveal>
            )}
          </div>

            {aside && (
              <Reveal trigger="load" delay={260} className="mt-10 block lg:mt-0">
                {aside}
              </Reveal>
            )}
          </GlassPanel>
        </div>
      </div>
    </section>
  );
}
