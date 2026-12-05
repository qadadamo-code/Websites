import { featuredCaseStudies } from "@/content/work";
import { ctas } from "@/content/site";
import { SectionHeading } from "@/components/ui/section-heading";
import { ProjectCard } from "@/components/ui/project-card";
import { Button } from "@/components/ui/button";
import { Reveal } from "@/components/animations/reveal";

export function WorkPreview() {
  return (
    <section
      className="surface-void grain starfield relative overflow-hidden py-20 sm:py-28"
      aria-labelledby="work-heading"
    >
      <div className="relative z-10 mx-auto max-w-[var(--container-wide)] px-5 sm:px-8">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <SectionHeading
            eyebrow="02 — Selected work"
            title="Work that speaks."
            personality="results that stick"
            description="A few of the projects we can talk about. Each one started with a business problem, not a design brief."
          />
          <Reveal delay={200}>
            <Button href={ctas.work.href} variant="glass" withArrow>
              {ctas.work.label}
            </Button>
          </Reveal>
        </div>

        <ul className="mt-14 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
          {featuredCaseStudies.map((study, i) => (
            <li key={study.slug} className="flex">
              <Reveal delay={i * 60} className="flex w-full">
                <ProjectCard
                  study={study}
                  tone="dark"
                  priority={i === 0}
                  className="w-full"
                />
              </Reveal>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
