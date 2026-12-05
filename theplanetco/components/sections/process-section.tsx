import { processSteps } from "@/content/about";
import { SectionHeading } from "@/components/ui/section-heading";
import { Reveal } from "@/components/animations/reveal";

export function ProcessSection() {
  return (
    <section className="surface-light py-20 sm:py-28" aria-labelledby="process-heading">
      <div className="mx-auto max-w-[var(--container-wide)] px-5 sm:px-8">
        <SectionHeading
          eyebrow="03 — How we work"
          title={
            <>
              A process you can{" "}
              <span className="t-gradient-word">follow.</span>
            </>
          }
          description="Six steps, with agreed points along the way where you see progress. You will always know what stage the work is at and what happens next."
          tone="light"
        />

        <ol className="mt-14 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {processSteps.map((step, i) => (
            <li key={step.index}>
              <Reveal delay={i * 60} className="flex flex-col gap-3">
                {/* Dot-on-arc marker */}
                <div className="flex items-center gap-3">
                  <span className="t-mono text-nebula">{step.index}</span>
                  <span aria-hidden="true" className="h-px flex-1 bg-[var(--line-light)]" />
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full bg-signal"
                  />
                </div>
                <h3 className="t-h3 text-[1.0625rem] text-ink">{step.title}</h3>
                <p className="text-body-sm leading-relaxed text-ink/70">
                  {step.description}
                </p>
              </Reveal>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
