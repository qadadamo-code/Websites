import Link from "next/link";
import { ArrowUpRight, Check } from "lucide-react";
import { allServices } from "@/content/services";
import { caseStudies } from "@/content/work";
import { ctas } from "@/content/site";
import { buildMetadata } from "@/lib/seo";
import { PageHero } from "@/components/sections/page-hero";
import { SectionDivider } from "@/components/ui/section-divider";
import { ServicesTrack } from "@/components/sections/services-track";
import { CtaSection } from "@/components/sections/cta-section";
import { ProcessSection } from "@/components/sections/process-section";
import { Reveal } from "@/components/animations/reveal";
import { BrandComposition } from "@/components/ui/brand-composition";
import { ServiceIcon } from "@/components/ui/service-icon";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";

export const metadata = buildMetadata({
  title: "Services",
  description:
    "Nine services in one studio: brand strategy, visual identity, content and social media, campaigns, video, websites, apps and software, paid advertising and marketing consulting.",
  path: "/services",
});

const accents = ["signal", "nebula", "ionosphere", "solar"] as const;

export default function ServicesPage() {
  return (
    <>
      <PageHero
        eyebrow="Services — 8 in total"
        title={
          <>
            Nine services.{" "}
            <span className="t-gradient-word">One pull.</span>
          </>
        }
        personality="one team, one plan"
        description="We do all of this ourselves, in one studio. That means one plan, one team, and nothing lost between the people who plan the work and the people who make it."
        crumbs={[
          { name: "Home", path: "/" },
          { name: "Services", path: "/services" },
        ]}
      >
        <div className="flex flex-wrap gap-2">
          {allServices.map((service) => (
            <Link key={service.slug} href={`#${service.slug}`}>
              <Chip className="transition-colors duration-200 hover:border-signal/50">
                {service.title}
              </Chip>
            </Link>
          ))}
        </div>
      </PageHero>

      {/* Each service is a full-width slide on a horizontal track, so all
          eleven are reached by scrolling sideways instead of down a very long
          page. Surfaces still alternate, which gives the swipe a rhythm. */}
      <ServicesTrack count={allServices.length}>
      {allServices.map((service, index) => {
        const isLight = index % 2 === 0;
        const related = service.relatedProject
          ? caseStudies.find((c) => c.slug === service.relatedProject)
          : undefined;
        const accent = accents[index % accents.length];

        return (
          <section
            key={service.slug}
            id={service.slug}
            className={
              isLight
                ? "surface-light scroll-mt-24 py-20 sm:py-24"
                : "surface-deep grain relative scroll-mt-24 overflow-hidden py-20 sm:py-24"
            }
            style={{ minWidth: "100%", scrollSnapAlign: "start" }}
            aria-labelledby={`${service.slug}-heading`}
          >
            <div className="relative z-10 mx-auto max-w-[var(--container-wide)] px-5 sm:px-8">
              <div
                className={`grid gap-12 lg:grid-cols-2 lg:gap-16 ${
                  index % 2 === 1 ? "lg:[&>*:first-child]:order-2" : ""
                }`}
              >
                {/* Copy */}
                <div className="flex flex-col gap-6">
                  <Reveal className="flex items-center gap-4">
                    <span
                      className={`grid h-12 w-12 place-items-center rounded-full border ${
                        isLight
                          ? "border-[var(--line-light)] text-signal"
                          : "border-[var(--line)] text-ionosphere"
                      }`}
                    >
                      <ServiceIcon name={service.icon} size={24} />
                    </span>
                    <span className={`t-mono ${isLight ? "text-nebula" : "text-signal"}`}>
                      {service.index} / {String(allServices.length).padStart(2, "0")}
                    </span>
                  </Reveal>

                  <Reveal delay={60}>
                    <h2
                      id={`${service.slug}-heading`}
                      className={`t-h2 ${isLight ? "text-ink" : "text-white"}`}
                    >
                      {service.title}
                    </h2>
                  </Reveal>

                  <Reveal delay={100}>
                    <p
                      className={`t-personality text-[clamp(1.25rem,1rem+1.2vw,1.75rem)] ${
                        isLight ? "text-nebula" : "text-ionosphere"
                      }`}
                    >
                      {service.tagline}
                    </p>
                  </Reveal>

                  <Reveal delay={140}>
                    <p
                      className={`t-prose text-body ${
                        isLight ? "text-ink/75" : "text-text-dim"
                      }`}
                    >
                      {service.description}
                    </p>
                  </Reveal>

                  <Reveal delay={180}>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {service.benefits.map((benefit) => (
                        <span
                          key={benefit}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[0.8125rem] ${
                            isLight
                              ? "border-[var(--line-light)] text-ink/75"
                              : "border-[var(--line)] text-text-dim"
                          }`}
                        >
                          <Check size={12} strokeWidth={2} className="text-signal" aria-hidden="true" />
                          {benefit}
                        </span>
                      ))}
                    </div>
                  </Reveal>

                  <Reveal delay={220}>
                    <div className="flex flex-wrap items-center gap-3 pt-2">
                      <Button
                        href={ctas.primary.href}
                        variant={isLight ? "ink" : "primary"}
                        withArrow
                      >
                        {ctas.primary.label}
                      </Button>
                      {related && (
                        <Link
                          href={`/work/${related.slug}`}
                          className={`group inline-flex items-center gap-1.5 text-body-sm font-medium transition-colors duration-200 ${
                            isLight ? "text-signal hover:text-ink" : "text-signal hover:text-white"
                          }`}
                        >
                          See {related.client}
                          <ArrowUpRight
                            size={14}
                            strokeWidth={2}
                            className="transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                          />
                        </Link>
                      )}
                    </div>
                  </Reveal>
                </div>

                {/* Deliverables + visual */}
                <div className="flex flex-col gap-6">
                  <Reveal delay={100}>
                    <BrandComposition
                      variant={index % 4 === 0 ? "orbit" : index % 4 === 1 ? "frame" : index % 4 === 2 ? "grid" : "plinth"}
                      accent={accent}
                      ratio="aspect-[16/10]"
                      label={`${service.index} — ${service.title.toUpperCase()}`}
                    />
                  </Reveal>

                  <Reveal delay={160}>
                    <div
                      className={`rounded-[var(--radius-card)] p-6 sm:p-7 ${
                        isLight
                          ? "glass-light glass-sheen"
                          : "instrument-card"
                      }`}
                    >
                      <h3 className={`t-mono mb-4 ${isLight ? "text-nebula" : "text-signal"}`}>
                        What you get
                      </h3>
                      <ul className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
                        {service.deliverables.map((deliverable) => (
                          <li
                            key={deliverable}
                            className={`flex items-start gap-2.5 text-body-sm ${
                              isLight ? "text-ink/75" : "text-text-dim"
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className="mt-2 h-1 w-1 shrink-0 rounded-full bg-signal"
                            />
                            {deliverable}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </Reveal>
                </div>
              </div>
            </div>
          </section>
        );
      })}
      </ServicesTrack>

      {/* The service blocks alternate light/deep by index, so the tone above
          this divider depends on how many there are. Hardcoding it meant the
          divider painted `deep` under a white section and left a hard line;
          deriving it keeps the seam closed if a service is ever added. */}
      <SectionDivider from={(allServices.length - 1) % 2 === 0 ? "light" : "deep"} to="light" />
      <ProcessSection />

      <CtaSection
        eyebrow="Not sure which you need"
        title="Tell us the problem. We'll suggest the service."
        personality="claim then prove"
        description="Most companies need two or three of these, not all nine. We will tell you which — including when the honest answer is fewer."
        primary={ctas.primary}
        secondary={ctas.contact}
      />
    </>
  );
}
