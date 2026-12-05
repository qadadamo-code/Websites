import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { Service } from "@/types";
import { cn } from "@/lib/utils";
import { ServiceIcon } from "./service-icon";

export function ServiceCard({
  service,
  tone = "dark",
  className,
}: {
  service: Service;
  tone?: "dark" | "light";
  className?: string;
}) {
  const isDark = tone === "dark";

  return (
    <Link
      href={`/services/${service.slug}`}
      className={cn(
        "group relative flex flex-col gap-4 p-6 sm:p-7",
        isDark
          ? "instrument-card"
          : "glass-light glass-sheen rounded-[var(--radius-card)] transition-all duration-200 hover:-translate-y-1 hover:border-signal/40 hover:shadow-[var(--shadow-lift)]",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-4">
        <span
          className={cn(
            "grid h-11 w-11 place-items-center rounded-full border transition-colors duration-200",
            isDark
              ? "border-[var(--line)] text-ionosphere group-hover:border-signal/60 group-hover:text-signal"
              : "border-[var(--line-light)] text-signal",
          )}
        >
          <ServiceIcon name={service.icon} />
        </span>
        <span className={cn("t-mono", isDark ? "text-text-dim" : "text-nebula")}>
          {service.index}
        </span>
      </div>

      <h3 className={cn("t-h3 text-[1.0625rem]", isDark ? "text-white" : "text-ink")}>
        {service.title}
      </h3>

      <p
        className={cn(
          "text-body-sm leading-relaxed",
          isDark ? "text-text-dim" : "text-ink/70",
        )}
      >
        {service.tagline}
      </p>

      <span
        className={cn(
          "t-mono mt-auto inline-flex items-center gap-1.5 pt-2 transition-colors duration-200",
          isDark
            ? "text-signal group-hover:text-ionosphere"
            : "text-signal group-hover:text-ink",
        )}
      >
        Explore
        <ArrowUpRight
          size={12}
          strokeWidth={2}
          className="transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
        />
      </span>
    </Link>
  );
}
