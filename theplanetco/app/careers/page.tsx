import { benefits, careers, vacancies } from "@/content/careers";
import { values } from "@/content/about";
import { site } from "@/content/site";
import { buildMetadata } from "@/lib/seo";
import { PageHero } from "@/components/sections/page-hero";
import { SectionDivider } from "@/components/ui/section-divider";
import { SectionHeading } from "@/components/ui/section-heading";
import { ApplicationForm } from "@/components/sections/application-form";
import { Accordion, type AccordionItemData } from "@/components/ui/accordion";
import { Reveal } from "@/components/animations/reveal";
import { Chip } from "@/components/ui/chip";
import { AlienMark } from "@/components/ui/alien-mark";

export const metadata = buildMetadata({
  title: "Careers",
  description:
    "Open roles, internships and freelance work at Planet — a creative marketing agency in New Cairo.",
  path: "/careers",
});

export default function CareersPage() {
  const openRoles = vacancies.filter((v) => v.type !== "Freelance");
  const freelance = vacancies.find((v) => v.type === "Freelance");

  const roleItems: AccordionItemData[] = openRoles.map((vacancy, i) => ({
    id: vacancy.slug,
    index: String(i + 1).padStart(2, "0"),
    title: vacancy.title,
    content: (
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap gap-2">
          <Chip>{vacancy.type}</Chip>
          <Chip>{vacancy.location}</Chip>
          <Chip>{vacancy.discipline}</Chip>
        </div>

        <p className="t-prose text-body text-text-on-dark">{vacancy.summary}</p>

        <div className="grid gap-6 sm:grid-cols-2">
          <div>
            <h4 className="t-mono mb-3 text-signal">What you&rsquo;ll do</h4>
            <ul className="flex flex-col gap-2">
              {vacancy.responsibilities.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-body-sm text-text-dim">
                  <span
                    aria-hidden="true"
                    className="mt-2 h-1 w-1 shrink-0 rounded-full bg-signal"
                  />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="t-mono mb-3 text-signal">What we&rsquo;re looking for</h4>
            <ul className="flex flex-col gap-2">
              {vacancy.requirements.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-body-sm text-text-dim">
                  <span
                    aria-hidden="true"
                    className="mt-2 h-1 w-1 shrink-0 rounded-full bg-nebula"
                  />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <a href="#apply" className="btn btn-glass self-start">
          Apply for this role
        </a>
      </div>
    ),
  }));

  return (
    <>
      <PageHero
        eyebrow={careers.eyebrow}
        title={
          <>
            Come and work{" "}
            <span className="t-gradient-word">with us.</span>
          </>
        }
        personality="come and work with us"
        description={careers.intro}
        crumbs={[
          { name: "Home", path: "/" },
          { name: "Careers", path: "/careers" },
        ]}
        aside={
          <div className="flex justify-center lg:justify-end">
            <AlienMark className="w-40 text-ionosphere anim-float sm:w-52" />
          </div>
        }
      />

      {/* Culture */}
      <section className="surface-light py-20 sm:py-28">
        <div className="mx-auto grid max-w-[var(--container-wide)] gap-12 px-5 sm:px-8 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
          <SectionHeading
            eyebrow="01 — How we work"
            title="How the studio actually runs."
            tone="light"
          />
          <div className="flex flex-col gap-5">
            {careers.culture.map((paragraph, i) => (
              <Reveal key={i} delay={i * 70}>
                <p className="t-prose text-body text-ink/75">{paragraph}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Values */}
      <section className="surface-stratus py-16 sm:py-20">
        <div className="mx-auto max-w-[var(--container-wide)] px-5 sm:px-8">
          <p className="t-mono text-nebula">02 — What we hold each other to</p>
          <ul className="mt-8 grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
            {values.map((value, i) => (
              <li key={value.title}>
                <Reveal delay={i * 50} className="flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-signal"
                  />
                  <span>
                    <span className="block text-body font-semibold text-ink">{value.title}</span>
                    <span className="mt-1 block text-body-sm text-ink/65">
                      {value.description}
                    </span>
                  </span>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <SectionDivider from="stratus" to="void" />

      {/* Benefits */}
      <section className="surface-void grain starfield relative overflow-hidden py-20 sm:py-28">
        <div className="relative z-10 mx-auto max-w-[var(--container-wide)] px-5 sm:px-8">
          <SectionHeading
            eyebrow="03 — Benefits"
            title="What you get, beyond the salary."
          />
          <ul className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {benefits.map((benefit, i) => (
              <li key={benefit.title} className="flex">
                <Reveal delay={i * 60} className="flex w-full">
                  <div className="instrument-card flex w-full flex-col gap-3 p-6">
                    <span className="t-mono text-signal">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <h3 className="t-h3 text-[1.0625rem] text-white">{benefit.title}</h3>
                    <p className="text-body-sm leading-relaxed text-text-dim">
                      {benefit.description}
                    </p>
                  </div>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Open positions */}
      <section className="surface-deep grain py-20 sm:py-28" aria-labelledby="roles-heading">
        <div className="mx-auto max-w-[var(--container-content)] px-5 sm:px-8">
          <SectionHeading
            eyebrow="04 — Open positions"
            title={`${openRoles.length} seats open.`}
            description="Every role is based at the New Cairo studio unless we say otherwise. If none of these fit but you think you belong here, apply anyway and tell us why."
          />
          <Accordion items={roleItems} className="mt-12" defaultOpen={openRoles[0]?.slug} />
        </div>
      </section>

      {/* Freelance network */}
      {freelance && (
        <section className="surface-light py-20 sm:py-24">
          <div className="mx-auto grid max-w-[var(--container-wide)] gap-10 px-5 sm:px-8 lg:grid-cols-2 lg:gap-16">
            <SectionHeading
              eyebrow="05 — Talent network"
              title={freelance.title}
              personality="we are hiring"
              description={freelance.summary}
              tone="light"
            />
            <Reveal delay={120}>
              <div className="glass-light glass-sheen flex flex-col gap-4 rounded-[var(--radius-card)] p-7">
                <h3 className="t-mono text-nebula">What we ask</h3>
                <ul className="flex flex-col gap-2.5">
                  {freelance.requirements.map((item) => (
                    <li key={item} className="flex items-start gap-2.5 text-body-sm text-ink/75">
                      <span
                        aria-hidden="true"
                        className="mt-2 h-1 w-1 shrink-0 rounded-full bg-signal"
                      />
                      {item}
                    </li>
                  ))}
                </ul>
                <a href="#apply" className="btn btn-ink mt-2 self-start">
                  Join the network
                </a>
              </div>
            </Reveal>
          </div>
        </section>
      )}

      {/* Application */}
      <section
        id="apply"
        className="surface-void grain starfield relative scroll-mt-24 overflow-hidden py-20 sm:py-28"
      >
        <div
          aria-hidden="true"
          className="glow-source anim-glow"
          style={{ width: "50%", height: "60%", left: "22%", top: "45%", transform: "translate(-50%,-50%)" }}
        />
        <div className="relative z-10 mx-auto grid max-w-[var(--container-wide)] gap-10 px-5 sm:px-8 lg:grid-cols-[0.8fr_1.2fr] lg:gap-14">
          <div className="flex flex-col gap-6">
            <SectionHeading
              eyebrow="06 — Apply"
              title="Send us your application."
              description="One form for every role, including the freelance list. Tell us which one, and why."
            />
            <AlienMark className="w-32 text-signal/60 anim-float" />
            <p className="t-mono text-text-dim">
              {site.base.city} · {site.base.coordinates}
            </p>
          </div>

          <ApplicationForm />
        </div>
      </section>
    </>
  );
}
