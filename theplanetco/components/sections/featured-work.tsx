"use client";

import { useState } from "react";
import Link from "next/link";
import type { CaseStudy } from "@/types";
import { cn } from "@/lib/utils";
import { ProjectVisual } from "@/components/ui/project-visual";
import { Reveal } from "@/components/animations/reveal";

/**
 * Featured work — label rail, image, copy.
 *
 * Follows the reference's three-column feature band: a slim list of switchable
 * labels on the left, one image in the centre, and the write-up plus meta on
 * the right. Only one project is on screen at a time, which keeps the section
 * to a single visual rather than a grid.
 */
export function FeaturedWork({ studies }: { studies: CaseStudy[] }) {
  const [active, setActive] = useState(0);
  const study = studies[active];

  return (
    <section className="surface-void grain py-20 sm:py-28" aria-labelledby="featured-work-heading">
      <div className="mx-auto max-w-[var(--container-wide)] px-5 sm:px-8">
        <Reveal>
          <h2 id="featured-work-heading" className="t-hero max-w-[18ch] text-white">
            Work that earns its place.
          </h2>
        </Reveal>

        <div className="mt-14 grid gap-10 lg:grid-cols-[0.16fr_0.46fr_0.38fr] lg:items-center lg:gap-12">
          {/* Label rail */}
          <ul
            className="flex gap-5 overflow-x-auto pb-1 lg:flex-col lg:gap-4 lg:overflow-visible lg:pb-0"
            role="tablist"
            aria-label="Featured projects"
          >
            {studies.map((item, i) => (
              <li key={item.slug} className="shrink-0">
                <button
                  type="button"
                  role="tab"
                  aria-selected={i === active}
                  onClick={() => setActive(i)}
                  className={cn(
                    "whitespace-nowrap text-body-sm transition-colors duration-200",
                    i === active
                      ? "font-semibold text-white"
                      : "text-text-dim hover:text-white",
                  )}
                >
                  {item.client}
                </button>
              </li>
            ))}
          </ul>

          {/* Visual */}
          <div key={study.slug} className="anim-panel-in">
            <ProjectVisual
              logo={study.logo}
              client={study.client}
              accent={study.accent}
              ratio="aspect-[4/3]"
              withLogo={false}
              sizes="(max-width: 1024px) 100vw, 46vw"
            />
          </div>

          {/* Copy */}
          <div className="flex flex-col gap-4">
            <h3 className="t-h2 max-w-[18ch] text-white">{study.title}</h3>

            <p className="max-w-[44ch] text-body-sm leading-relaxed text-text-dim">
              {study.summary}
            </p>

            <Link
              href={`/work/${study.slug}`}
              className="link-underline t-mono w-fit text-signal transition-colors duration-200 hover:text-ionosphere"
            >
              Learn more
            </Link>

            <div className="mt-4 flex items-center justify-between border-t border-[var(--line-soft)] pt-4">
              <span className="t-mono text-text-dim">{study.year}</span>
              <span className="t-mono text-text-dim">{study.industry}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
