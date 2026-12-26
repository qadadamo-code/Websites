import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface ChipProps {
  children: ReactNode;
  tone?: "dark" | "light";
  /** Node dot on the left edge. */
  withDot?: boolean;
  className?: string;
}

/** Glass node-dot chip (guidelines 06/13). */
export function Chip({
  children,
  tone = "dark",
  withDot = true,
  className,
}: ChipProps) {
  return (
    <span className={cn("chip", tone === "light" && "chip-light", className)}>
      {withDot && <span className="dot !w-1.5 !h-1.5" aria-hidden="true" />}
      {children}
    </span>
  );
}

/**
 * Marks unverified content. Every statistic and testimonial on this site is
 * illustrative until a client signs it off — this makes that visible rather
 * than presenting invented numbers as fact.
 */
export function PlaceholderTag({
  label = "Placeholder",
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border border-dashed border-solar/60 bg-solar/10 px-2 py-0.5 font-mono text-[0.625rem] uppercase tracking-[0.14em] text-solar",
        className,
      )}
      title="Illustrative content — awaiting verified data"
    >
      {label}
    </span>
  );
}
