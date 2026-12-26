import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { CaseStudy } from "@/types";
import { cn } from "@/lib/utils";
import { ProjectVisual } from "@/components/ui/project-visual";

export function ProjectCard({
  study,
  tone = "light",
  priority = false,
  className,
}: {
  study: CaseStudy;
  tone?: "dark" | "light";
  /** Eager-load the logo for above-the-fold cards. */
  priority?: boolean;
  className?: string;
}) {
  const isDark = tone === "dark";

  return (
    <Link
      href={`/work/${study.slug}`}
      className={cn("group flex flex-col gap-5", className)}
    >
      <div className="relative overflow-hidden rounded-[var(--radius-card)]">
        <ProjectVisual
          logo={study.logo}
          client={study.client}
          accent={study.accent}
          ratio="aspect-[4/3]"
          priority={priority}
          className="transition-transform duration-500 ease-[var(--ease-gravity)] group-hover:scale-[1.03]"
        />

        {/* Hover affordance — also present on touch, just not animated */}
        <span className="absolute bottom-4 right-4 z-10 grid h-10 w-10 place-items-center rounded-full border border-white/20 bg-white/10 text-white opacity-0 backdrop-blur-md transition-all duration-300 ease-[var(--ease-gravity)] group-hover:opacity-100 group-focus-visible:opacity-100 max-md:opacity-100">
          <ArrowUpRight size={16} strokeWidth={1.5} />
        </span>
      </div>

      <div className="flex flex-col gap-2">
        <p className={cn("t-mono", isDark ? "text-text-dim" : "text-nebula")}>
          {study.client} · {study.industry}
        </p>
        <h3
          className={cn(
            "text-[1.25rem] font-semibold leading-snug transition-colors duration-200",
            isDark
              ? "text-white group-hover:text-ionosphere"
              : "text-ink group-hover:text-signal",
          )}
        >
          {study.title}
        </h3>
        <p
          className={cn(
            "text-body-sm leading-relaxed",
            isDark ? "text-text-dim" : "text-ink/65",
          )}
        >
          {study.summary}
        </p>
      </div>
    </Link>
  );
}
