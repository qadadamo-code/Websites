import { about, values, team, whyPlanet } from "@/content/about";
import { ctas, site } from "@/content/site";
import { buildMetadata } from "@/lib/seo";
import { AboutParallaxHeader } from "@/components/sections/about-parallax-header";
import { SectionDivider } from "@/components/ui/section-divider";
import { ScrollWave } from "@/components/sections/scroll-wave";
import { SectionHeading } from "@/components/ui/section-heading";
import { StatsBand } from "@/components/sections/stats-band";
import { ProcessSection } from "@/components/sections/process-section";
import { LogoMosaic } from "@/components/sections/logo-mosaic";
import { TeamStack } from "@/components/sections/team-stack";
import { RotatingBadge } from "@/components/ui/rotating-badge";
import { Reveal } from "@/components/animations/reveal";
import { BrandComposition } from "@/components/ui/brand-composition";
import { Button } from "@/components/ui/button";
import { AmbientField } from "@/components/ui/ambient-field";

export const metadata = buildMetadata({
  title: "About",
  description:
    "Planet is a creative marketing partner in New Cairo — strategy, brand, content and campaigns under one roof. Our story, values and the team behind the work.",
  path: "/about",
});

export default function AboutPage() {
  return (
    <>
      <AboutParallaxHeader />

      {/* Story */}
      <section className="surface-void grain py-20 sm:py-28" aria-labelledby="story-heading">
        <div className="mx-auto grid max-w-[var(--container-wide)] gap-12 px-5 sm:px-8 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <SectionHeading
              eyebrow="01 — Our story"
              title="How Planet started."

            />
            <Reveal delay={200} className="mt-8 block">
              <BrandComposition variant="orbit" accent="nebula" ratio="aspect-[5/4]" label="EST. NEW CAIRO" />
            </Reveal>
          </div>

          <div className="flex flex-col gap-5">
            {about.story.map((paragraph, i) => (
              <Reveal key={i} delay={i * 70}>
                <p className="t-prose text-body text-text-on-dark/80">{paragraph}</p>
              </Reveal>
            ))}

            <Reveal delay={250} className="mt-6 block">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-2.5 rounded-[var(--radius-card)] bg-white p-6 shadow-[0_18px_50px_-24px_rgba(0,0,0,.7)]">
                  <p className="t-mono text-signal-ink">Mission</p>
                  <p className="text-body-sm leading-relaxed text-ink/80">{about.mission}</p>
                </div>
                <div className="flex flex-col gap-2.5 rounded-[var(--radius-card)] bg-white p-6 shadow-[0_18px_50px_-24px_rgba(0,0,0,.7)]">
                  <p className="t-mono text-signal-ink">Vision</p>
                  <p className="text-body-sm leading-relaxed text-ink/80">{about.vision}</p>
                </div>
              </div>
            </Reveal>

            <Reveal delay={300} className="mt-4 block">
              <div className="flex flex-col gap-4 border-l-2 border-signal/40 pl-6">
                {about.philosophy.map((paragraph, i) => (
                  <p key={i} className="t-prose text-body-sm italic text-text-dim">
                    {paragraph}
                  </p>
                ))}
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      <SectionDivider from="void" to="deep" />
      <StatsBand tone="dark" />

      {/* Values — the wave field responds to scroll through this section */}
      <section className="surface-void grain relative overflow-hidden py-24 sm:py-36">
        <ScrollWave />

        <div className="relative z-10 mx-auto max-w-[var(--container-wide)] px-5 sm:px-8">
          <SectionHeading
            eyebrow="02 — What we believe"
            title="Six things we hold ourselves to."
            description="These are not slogans on a wall. They decide which jobs we take on and how we do the work."
          />

          <ul className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {values.map((value, i) => (
              <li key={value.title} className="flex">
                <Reveal delay={i * 60} className="flex w-full">
                  <div className="instrument-card flex w-full flex-col gap-3 p-7">
                    <span className="t-mono text-signal">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <h3 className="t-h3 text-[1.0625rem] text-white">{value.title}</h3>
                    <p className="text-body-sm leading-relaxed text-text-dim">
                      {value.description}
                    </p>
                  </div>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <SectionDivider from="void" to="light" />
      <ProcessSection />

      {/* Team */}
      <section className="surface-deep grain relative overflow-hidden py-20 sm:py-28">
        <div className="relative z-10 mx-auto max-w-[var(--container-wide)] px-5 sm:px-8">
          <SectionHeading
            eyebrow="04 — The team"
            title="The people who do the work."
            personality="one team not a relay"
            description={`One team, in one room — ${team.length} people across leadership, account management, design, motion, video, photography, content, moderation, finance and administration.`}
          />

          <div className="mt-14">
            <TeamStack members={team} />
          </div>
        </div>
      </section>

      {/* Why Planet */}
      <section className="surface-light py-20 sm:py-28">
        <div className="mx-auto max-w-[var(--container-wide)] px-5 sm:px-8">
          <SectionHeading
            eyebrow="05 — Why clients choose Planet"
            title={
              <>
                Precise. <span className="t-gradient-word">Not cold.</span>
              </>
            }
            tone="light"
          />
          <ul className="mt-12 grid gap-x-8 gap-y-10 sm:grid-cols-2">
            {whyPlanet.map((item, i) => (
              <li key={item.title}>
                <Reveal delay={i * 70} className="flex flex-col gap-3">
                  <div className="flex items-center gap-3">
                    <span className="t-mono text-nebula">{String(i + 1).padStart(2, "0")}</span>
                    <span aria-hidden="true" className="h-px flex-1 bg-[var(--line-light)]" />
                  </div>
                  <h3 className="t-h3 text-[1.0625rem] text-ink">{item.title}</h3>
                  <p className="text-body-sm leading-relaxed text-ink/70">{item.description}</p>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <LogoMosaic />

      {/* Contact — seal left, right-aligned headline, per the reference */}
      <section className="surface-void grain relative overflow-hidden py-20 sm:py-28">
        <AmbientField />

        <div className="relative z-10 mx-auto max-w-[var(--container-wide)] px-5 sm:px-8">
          <div className="flex flex-col gap-14 lg:flex-row lg:items-center lg:justify-between lg:gap-20">
            <div className="flex flex-col gap-8">
              <p className="t-mono flex items-center gap-2.5 text-ionosphere/85">
                <span className="dot !h-1.5 !w-1.5" aria-hidden="true" />
                Work with us
              </p>
              <Reveal>
                <RotatingBadge />
              </Reveal>
            </div>

            <div className="flex flex-col gap-6 lg:items-end lg:text-right">
              <Reveal>
                <p className="t-hero-personality text-text-dim">let&rsquo;s start</p>
              </Reveal>

              <Reveal delay={80}>
                <h2 className="t-hero max-w-[16ch] text-white">
                  Come and argue with us about{" "}
                  <span className="t-personality text-ionosphere">your brief</span>
                </h2>
              </Reveal>

              <Reveal delay={140}>
                <p className="max-w-[46ch] text-body leading-relaxed text-text-on-dark/80">
                  The first conversation is free and usually useful, whether or not we
                  end up working together.
                </p>
              </Reveal>

              <Reveal delay={200}>
                <div className="flex flex-wrap items-center gap-3 lg:justify-end">
                  <Button href={ctas.primary.href} size="lg" withArrow>
                    {ctas.primary.label}
                  </Button>
                  <Button href={ctas.careers.href} variant="glass" size="lg">
                    {ctas.careers.label}
                  </Button>
                </div>
              </Reveal>
            </div>
          </div>

          {/* Corner labels — the reference's split micro-captions */}
          <div className="mt-16 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--line-soft)] pt-6">
            <span className="t-mono flex items-center gap-2 text-text-dim">
              <span className="dot !h-1 !w-1" aria-hidden="true" />
              Nine services
            </span>
            <span className="t-mono flex items-center gap-2 text-text-dim">
              <span className="dot !h-1 !w-1" aria-hidden="true" />
              {site.base.city} · {site.base.coordinates}
            </span>
          </div>
        </div>
      </section>
    </>
  );
}
