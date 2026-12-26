import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Reveal } from "@/components/animations/reveal";

interface SectionHeadingProps {
  /** Mono instrument eyebrow, e.g. "02 — SERVICES". */
  eyebrow?: string;
  title: ReactNode;
  /** Lowercase Atelier line beneath the Armstrong title. */
  personality?: string;
  description?: string;
  tone?: "dark" | "light";
  align?: "left" | "center";
  as?: "h1" | "h2";
  className?: string;
}

export function SectionHeading({
  eyebrow,
  title,
  personality,
  description,
  tone = "dark",
  align = "left",
  as: Tag = "h2",
  className,
}: SectionHeadingProps) {
  const isDark = tone === "dark";

  return (
    <div
      className={cn(
        "flex flex-col gap-4",
        align === "center" && "items-center text-center",
        className,
      )}
    >
      {eyebrow && (
        <Reveal>
          <p
            className={cn(
              "t-mono flex items-center gap-2.5",
              isDark ? "text-signal" : "text-nebula",
            )}
          >
            <span className="dot !w-1.5 !h-1.5" aria-hidden="true" />
            {eyebrow}
          </p>
        </Reveal>
      )}

      <Reveal delay={60}>
        <Tag
          className={cn(
            Tag === "h1" ? "t-hero" : "t-h2",
            isDark ? "text-white" : "text-ink",
          )}
        >
          {title}
        </Tag>
      </Reveal>

      {personality && (
        <Reveal delay={110}>
          <p
            className={cn(
              "t-personality text-[clamp(1.5rem,1rem+2vw,2.25rem)]",
              isDark ? "text-ionosphere" : "text-nebula",
            )}
          >
            {personality}
          </p>
        </Reveal>
      )}

      {description && (
        <Reveal delay={150}>
          <p
            className={cn(
              "t-prose text-body",
              align === "center" && "mx-auto",
              isDark ? "text-text-dim" : "text-ink/70",
            )}
          >
            {description}
          </p>
        </Reveal>
      )}
    </div>
  );
}
