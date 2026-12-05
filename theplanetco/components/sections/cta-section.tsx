import { ctas } from "@/content/site";
import { Button } from "@/components/ui/button";
import { Reveal } from "@/components/animations/reveal";
import { cn } from "@/lib/utils";

interface CtaSectionProps {
  eyebrow?: string;
  title: string;
  personality?: string;
  description?: string;
  primary?: { label: string; href: string };
  secondary?: { label: string; href: string };
  tone?: "void" | "light";
}

export function CtaSection({
  eyebrow = "Next step",
  title,
  personality,
  description,
  primary = ctas.primary,
  secondary,
  tone = "void",
}: CtaSectionProps) {
  const isDark = tone === "void";

  return (
    <section
      className={cn(
        "relative overflow-hidden py-20 sm:py-28",
        isDark ? "surface-void grain starfield" : "surface-stratus",
      )}
    >
      {isDark && (
        <div
          aria-hidden="true"
          className="glow-source anim-glow"
          style={{ width: "60%", height: "70%", left: "50%", top: "50%", transform: "translate(-50%,-50%)" }}
        />
      )}

      <div className="relative z-10 mx-auto flex max-w-3xl flex-col items-center gap-6 px-5 text-center sm:px-8">
        <Reveal>
          <p className={cn("t-mono flex items-center gap-2.5", isDark ? "text-signal" : "text-nebula")}>
            <span className="dot !h-1.5 !w-1.5" aria-hidden="true" />
            {eyebrow}
          </p>
        </Reveal>

        <Reveal delay={70}>
          <h2
            className={cn(
              "t-display text-[clamp(1.875rem,1.2rem+3.2vw,3.5rem)]",
              isDark ? "text-white" : "text-ink",
            )}
          >
            {title}
          </h2>
        </Reveal>

        {personality && (
          <Reveal delay={120}>
            <p
              className={cn(
                "t-personality text-[clamp(1.375rem,1rem+1.8vw,2.25rem)]",
                isDark ? "text-ionosphere" : "text-nebula",
              )}
            >
              {personality}
            </p>
          </Reveal>
        )}

        {description && (
          <Reveal delay={170}>
            <p className={cn("t-prose text-body", isDark ? "text-text-dim" : "text-ink/70")}>
              {description}
            </p>
          </Reveal>
        )}

        <Reveal delay={220}>
          <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
            <Button href={primary.href} size="lg" withArrow>
              {primary.label}
            </Button>
            {secondary && (
              <Button
                href={secondary.href}
                variant={isDark ? "glass" : "outline-light"}
                size="lg"
              >
                {secondary.label}
              </Button>
            )}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
