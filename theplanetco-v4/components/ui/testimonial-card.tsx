import type { Testimonial } from "@/types";
import { cn } from "@/lib/utils";
import { PlaceholderTag } from "./chip";

export function TestimonialCard({
  testimonial,
  tone = "dark",
  className,
}: {
  testimonial: Testimonial;
  tone?: "dark" | "light";
  className?: string;
}) {
  const isDark = tone === "dark";

  return (
    <figure
      className={cn(
        "flex h-full flex-col gap-6 p-7 sm:p-8",
        isDark
          ? "instrument-card"
          : "glass-light glass-sheen rounded-[var(--radius-card)]",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "t-display text-[2.5rem] leading-none",
          isDark ? "text-signal/40" : "text-nebula/30",
        )}
      >
        &ldquo;
      </span>

      <blockquote
        className={cn(
          "flex-1 text-[1.0625rem] leading-relaxed",
          isDark ? "text-text-on-dark" : "text-ink/85",
        )}
      >
        {testimonial.quote}
      </blockquote>

      <figcaption className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-[var(--line-soft)] pt-5">
        <span className="flex flex-col">
          <span
            className={cn(
              "text-body-sm font-semibold",
              isDark ? "text-white" : "text-ink",
            )}
          >
            {testimonial.role}
          </span>
          <span className={cn("t-mono mt-1", isDark ? "text-signal" : "text-nebula")}>
            {testimonial.company}
          </span>
        </span>
        {testimonial.isPlaceholder && (
          <PlaceholderTag label="Unsigned" className="ml-auto" />
        )}
      </figcaption>
    </figure>
  );
}
