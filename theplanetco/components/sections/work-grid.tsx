"use client";

import { useMemo, useState } from "react";
import type { CaseStudy, Service } from "@/types";
import { cn } from "@/lib/utils";
import { ProjectCard } from "@/components/ui/project-card";

type FilterMode = "service" | "industry";

interface WorkGridProps {
  studies: CaseStudy[];
  services: Service[];
  industries: string[];
}

/** Portfolio grid with service/industry filtering. */
export function WorkGrid({ studies, services, industries }: WorkGridProps) {
  const [mode, setMode] = useState<FilterMode>("service");
  const [active, setActive] = useState<string>("all");

  const filtered = useMemo(() => {
    if (active === "all") return studies;
    return mode === "service"
      ? studies.filter((s) => s.services.includes(active as Service["slug"]))
      : studies.filter((s) => s.industry === active);
  }, [studies, mode, active]);

  const options =
    mode === "service"
      ? services.map((s) => ({ value: s.slug as string, label: s.title }))
      : industries.map((i) => ({ value: i, label: i }));

  const switchMode = (next: FilterMode) => {
    setMode(next);
    setActive("all");
  };

  return (
    <section className="surface-light py-16 sm:py-20" aria-labelledby="work-grid-heading">
      <div className="mx-auto max-w-[var(--container-wide)] px-5 sm:px-8">
        <h2 id="work-grid-heading" className="sr-only">
          All projects
        </h2>

        {/* Filter mode */}
        <div className="flex flex-col gap-5 border-b border-[var(--line-light)] pb-6">
          <div
            className="flex items-center gap-1 self-start rounded-full border border-[var(--line-light)] p-1"
            role="group"
            aria-label="Filter projects by"
          >
            {(["service", "industry"] as FilterMode[]).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => switchMode(option)}
                aria-pressed={mode === option}
                className={cn(
                  "t-mono rounded-full px-4 py-2 transition-colors duration-200",
                  mode === option
                    ? "bg-ink text-white"
                    : "text-ink/65 hover:text-ink",
                )}
              >
                By {option}
              </button>
            ))}
          </div>

          {/* Filter values */}
          <ul className="flex flex-wrap gap-2">
            <li>
              <button
                type="button"
                onClick={() => setActive("all")}
                aria-pressed={active === "all"}
                className={cn(
                  "rounded-full border px-4 py-2 text-[0.8125rem] transition-all duration-200",
                  active === "all"
                    ? "border-signal bg-signal/10 text-signal"
                    : "border-[var(--line-light)] text-ink/65 hover:border-signal/40 hover:text-ink",
                )}
              >
                All ({studies.length})
              </button>
            </li>
            {options.map((option) => {
              const count =
                mode === "service"
                  ? studies.filter((s) => s.services.includes(option.value as Service["slug"])).length
                  : studies.filter((s) => s.industry === option.value).length;
              if (count === 0) return null;

              return (
                <li key={option.value}>
                  <button
                    type="button"
                    onClick={() => setActive(option.value)}
                    aria-pressed={active === option.value}
                    className={cn(
                      "rounded-full border px-4 py-2 text-[0.8125rem] transition-all duration-200",
                      active === option.value
                        ? "border-signal bg-signal/10 text-signal"
                        : "border-[var(--line-light)] text-ink/65 hover:border-signal/40 hover:text-ink",
                    )}
                  >
                    {option.label} ({count})
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Results */}
        <p className="t-mono mt-6 text-ink/65" role="status" aria-live="polite">
          {filtered.length} {filtered.length === 1 ? "project" : "projects"}
        </p>

        {filtered.length > 0 ? (
          <ul className="mt-8 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((study, i) => (
              <li key={study.slug}>
                <ProjectCard study={study} tone="light" priority={i < 3} />
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-12 rounded-[var(--radius-card)] border border-dashed border-[var(--line-light)] p-12 text-center">
            <p className="text-body text-ink/70">
              No projects in this filter yet.
            </p>
            <button
              type="button"
              onClick={() => setActive("all")}
              className="mt-3 text-body-sm font-medium text-signal underline underline-offset-4"
            >
              Show all projects
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
