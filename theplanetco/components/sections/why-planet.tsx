import { whyPlanet } from "@/content/about";
import { SectionHeading } from "@/components/ui/section-heading";
import { Reveal } from "@/components/animations/reveal";

export function WhyPlanet() {
  return (
    <section
      className="surface-deep grain relative overflow-hidden py-20 sm:py-28"
      aria-labelledby="why-heading"
    >
      <div className="relative z-10 mx-auto grid max-w-[var(--container-wide)] gap-12 px-5 sm:px-8 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
        <SectionHeading
          eyebrow="06 — Why Planet"
          title="Careful, but not dull."
          personality="how we are different"
          description="Some agencies are loud but careless. Others are careful but forgettable. We aim to be neither."
        />

        <ul className="grid gap-x-6 gap-y-8 sm:grid-cols-2">
          {whyPlanet.map((item, i) => (
            <li key={item.title}>
              <Reveal delay={i * 70} className="flex flex-col gap-3">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full bg-signal shadow-[0_0_12px_rgba(57,134,211,.9)]"
                />
                <h3 className="t-h3 text-[1.0625rem] text-white">{item.title}</h3>
                <p className="text-body-sm leading-relaxed text-text-dim">
                  {item.description}
                </p>
              </Reveal>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
