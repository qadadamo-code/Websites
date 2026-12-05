export const dynamic = 'force-dynamic';

import { notFound } from "next/navigation";
import Link from "next/link";
import { Check } from "lucide-react";
import { allServices, getService } from "@/content/services";
import { courses, platformPlans } from "@/content/courses";
import { crm, crmGroups, crmOutcomes } from "@/content/crm";
import { ctas } from "@/content/site";
import { buildMetadata } from "@/lib/seo";
import { breadcrumbSchema } from "@/lib/schema";
import { JsonLd } from "@/components/ui/json-ld";
import { PageHero } from "@/components/sections/page-hero";
import { SectionDivider } from "@/components/ui/section-divider";
import { Showreel } from "@/components/sections/showreel";
import { motionClips, videoClips } from "@/content/showreel";
import { SectionHeading } from "@/components/ui/section-heading";
import { CtaSection } from "@/components/sections/cta-section";
import { CourseCard } from "@/components/ui/course-card";
import { CourseInterestForm } from "@/components/sections/course-interest-form";
import { CrmDemoForm } from "@/components/sections/crm-demo-form";
import { ServiceIcon } from "@/components/ui/service-icon";
import { Chip } from "@/components/ui/chip";
import { Reveal } from "@/components/animations/reveal";

/**
 * Service detail page.
 *
 * Covers every service, so the eight disciplines and the three products share
 * one route and one layout. `/services#slug` anchors still work — the overview
 * page is unchanged; this adds depth rather than replacing it.
 *
 * The three product services append their own section below the shared body:
 * a course preview, the CRM capability matrix, or the chatbot explainer.
 */
export function generateStaticParams() {
  return allServices.map((service) => ({ slug: service.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const service = getService(slug);
  if (!service) return {};

  return buildMetadata({
    title: service.title,
    description: service.description,
    path: `/services/${service.slug}`,
  });
}

export default async function ServiceDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const service = getService(slug);
  if (!service) notFound();

  /**
   * Tone of the last section on the page, which the closing band matches.
   *
   * The three product pages append their own blocks after the shared
   * "What you get" section, so what sits above that divider differs per
   * service. This was hardcoded to `deep`, which is right for the two product
   * pages but wrong for all eight disciplines — they end on `surface-light`,
   * so the divider painted a dark band straight onto white and left a hard
   * line across the page.
   */
  const closingSurface =
    service.slug === "online-courses" || service.slug === "sales-crm"
      ? "deep"
      : service.slug === "ai-chatbot" || service.slug === "motion-video"
        ? "void"
        : "light";

  const crumbs = [
    { name: "Home", path: "/" },
    { name: "Services", path: "/services" },
    { name: service.title, path: `/services/${service.slug}` },
  ];

  return (
    <>
      <JsonLd data={breadcrumbSchema(crumbs)} />

      <PageHero
        eyebrow={`${service.index} — Service`}
        title={service.title}
        personality={service.tagline}
        description={service.description}
        crumbs={crumbs}
        aside={
          <div className="instrument-card flex flex-col gap-5 p-6">
            <span className="grid h-12 w-12 place-items-center rounded-full border border-[var(--line)] text-ionosphere">
              <ServiceIcon name={service.icon} size={24} />
            </span>
            <div className="flex flex-col gap-2 border-t border-[var(--line-soft)] pt-4">
              <span className="t-mono text-text-dim">What you get</span>
              <ul className="flex flex-wrap gap-2">
                {service.benefits.map((benefit) => (
                  <li key={benefit}>
                    <Chip>{benefit}</Chip>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        }
      />

      <SectionDivider from="void" to="light" />

      {/* Deliverables — shared by every service */}
      <section className="surface-light py-20 sm:py-24" aria-labelledby="deliverables-heading">
        <div className="mx-auto grid max-w-[var(--container-wide)] gap-12 px-5 sm:px-8 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
          <SectionHeading
            eyebrow="Scope"
            title="What you get."
            tone="light"
          />

          <ul className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
            {service.deliverables.map((deliverable, i) => (
              <li key={deliverable}>
                <Reveal delay={i * 50} className="flex items-start gap-3">
                  <Check
                    size={15}
                    strokeWidth={2}
                    aria-hidden="true"
                    className="mt-1 shrink-0 text-signal"
                  />
                  <span className="text-body-sm leading-relaxed text-ink/75">
                    {deliverable}
                  </span>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ---------------------------------------------------------------- */}
      {/* Online Courses                                                    */}
      {/* ---------------------------------------------------------------- */}
      {service.slug === "online-courses" && (
        <>
          <SectionDivider from="light" to="void" />

          <section
            className="surface-void grain py-20 sm:py-28"
            aria-labelledby="course-preview-heading"
          >
            <div className="mx-auto max-w-[var(--container-wide)] px-5 sm:px-8">
              <SectionHeading
                eyebrow="Creative and marketing courses"
                title="Courses coming soon."
                description="The platform and the course list are still being built. The courses below show the sort of thing we plan to cover. Nothing is confirmed yet — no dates, no prices and no sign-up."
              />

              <ul className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {courses.map((course, i) => (
                  <li key={course.slug} className="flex">
                    <Reveal delay={i * 50} className="flex w-full">
                      <CourseCard course={course} />
                    </Reveal>
                  </li>
                ))}
              </ul>

              {/* Planned platform capabilities, stated as intent */}
              <div className="mt-16">
                <p className="t-mono mb-6 flex items-center gap-2.5 text-text-dim">
                  <span className="dot !h-1.5 !w-1.5" aria-hidden="true" />
                  Planned for the platform
                </p>
                <ul className="grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
                  {platformPlans.map((plan, i) => (
                    <li key={plan.title}>
                      <Reveal delay={i * 50} className="flex flex-col gap-2">
                        <h3 className="t-h3 text-[0.9375rem] text-white">{plan.title}</h3>
                        <p className="text-body-sm leading-relaxed text-text-dim">
                          {plan.description}
                        </p>
                      </Reveal>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          <SectionDivider from="void" to="deep" />

          <section className="surface-deep grain py-20 sm:py-24">
            <div className="mx-auto grid max-w-[var(--container-wide)] gap-12 px-5 sm:px-8 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
              <SectionHeading
                eyebrow="Explore upcoming courses"
                title="Be first to know."
                description="Tell us which subjects you want and we will build those first. We will email you once when it opens, and not otherwise."
              />
              <CourseInterestForm />
            </div>
          </section>
        </>
      )}

      {/* ---------------------------------------------------------------- */}
      {/* Sales CRM                                                         */}
      {/* ---------------------------------------------------------------- */}
      {service.slug === "sales-crm" && (
        <>
          <SectionDivider from="light" to="void" />

          <section
            className="surface-void grain py-20 sm:py-28"
            aria-labelledby="crm-capabilities-heading"
          >
            <div className="mx-auto max-w-[var(--container-wide)] px-5 sm:px-8">
              <SectionHeading
                eyebrow="Capabilities"
                title="What the software does."
                description={crm.availability}
              />

              <div className="mt-14 flex flex-col gap-14">
                {crmGroups.map((group) => (
                  <div key={group.title}>
                    <h3 className="t-h3 mb-6 text-[1.0625rem] text-white">
                      {group.title}
                    </h3>
                    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                      {group.capabilities.map((capability, i) => (
                        <li key={capability.index} className="flex">
                          <Reveal delay={i * 50} className="flex w-full">
                            <div className="instrument-card flex w-full flex-col gap-2.5 p-6">
                              <span className="t-mono text-signal">
                                {capability.index}
                              </span>
                              <h4 className="text-body-sm font-semibold text-white">
                                {capability.title}
                              </h4>
                              <p className="text-body-sm leading-relaxed text-text-dim">
                                {capability.description}
                              </p>
                            </div>
                          </Reveal>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>

              <ul className="mt-16 grid gap-x-8 gap-y-6 sm:grid-cols-3">
                {crmOutcomes.map((outcome, i) => (
                  <li key={outcome.title}>
                    <Reveal delay={i * 60} className="flex flex-col gap-2">
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 rounded-full bg-signal shadow-[0_0_12px_rgba(57,134,211,.9)]"
                      />
                      <h3 className="t-h3 text-[0.9375rem] text-white">{outcome.title}</h3>
                      <p className="text-body-sm leading-relaxed text-text-dim">
                        {outcome.description}
                      </p>
                    </Reveal>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          <SectionDivider from="void" to="deep" />

          <section className="surface-deep grain py-20 sm:py-24">
            <div className="mx-auto grid max-w-[var(--container-wide)] gap-12 px-5 sm:px-8 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
              <SectionHeading
                eyebrow="Get your Sales CRM"
                title="See it working with your own sales."
                description="The price depends on how many people will use it, and how much we change to suit your team. So we quote for each company rather than publishing a price list."
              />
              <CrmDemoForm />
            </div>
          </section>
        </>
      )}

      {/* ---------------------------------------------------------------- */}
      {/* Motion & Video — the reels themselves                             */}
      {/* ---------------------------------------------------------------- */}
      {service.slug === "motion-video" && (
        <>
          <SectionDivider from="light" to="void" />

          <section className="surface-void grain py-20 sm:py-28" aria-labelledby="showreel-heading">
            <div className="mx-auto flex max-w-[var(--container-wide)] flex-col gap-14 px-5 sm:px-8">
              <SectionHeading
                eyebrow="Showreel"
                title="Recent work."
                description="Reels cut for social, in the format they run in. Press one to play — nothing loads until you do."
              />

              <div className="flex flex-col gap-5">
                <h3 id="showreel-heading" className="t-mono text-signal">
                  Motion graphics
                </h3>
                <Showreel clips={motionClips} label="Motion graphics" />
              </div>

              <div className="flex flex-col gap-5">
                <h3 className="t-mono text-signal">Video editing</h3>
                <Showreel clips={videoClips} label="Video editing" />
              </div>
            </div>
          </section>
        </>
      )}

      {/* ---------------------------------------------------------------- */}
      {/* AI Chatbot                                                        */}
      {/* ---------------------------------------------------------------- */}
      {service.slug === "ai-chatbot" && (
        <>
          <SectionDivider from="light" to="void" />

          <section className="surface-void grain py-20 sm:py-28">
            <div className="mx-auto max-w-[var(--container-wide)] px-5 sm:px-8">
              <SectionHeading
                eyebrow="Try it"
                title="It's already running on this site."
                description="The assistant in the corner of this page is the same product. Ask it about our services, the courses or the sales software — then imagine it answering questions about your own business."
              />

              <ul className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  {
                    title: "Answers, not deflection",
                    body: "It learns your services, prices and policies, so it answers with your facts instead of guessing.",
                  },
                  {
                    title: "Points people to the right service",
                    body: "Asks what the visitor is trying to do, then suggests the service that fits.",
                  },
                  {
                    title: "Collects enquiry details",
                    body: "Takes the name, email, phone, company and what they need, with the full conversation attached.",
                  },
                  {
                    title: "Passes you to a person",
                    body: "Hands the conversation to a real person whenever it is asked to, or when it is unsure.",
                  },
                  {
                    title: "Arabic and English",
                    body: "Replies in Arabic or English, matching whichever the visitor starts in.",
                  },
                  {
                    title: "Connects to your stack",
                    body: "Leads can be pushed to your CRM, inbox or webhook rather than sitting in a dashboard.",
                  },
                ].map((item, i) => (
                  <li key={item.title} className="flex">
                    <Reveal delay={i * 50} className="flex w-full">
                      <div className="instrument-card flex w-full flex-col gap-2.5 p-6">
                        <h3 className="t-h3 text-[0.9375rem] text-white">{item.title}</h3>
                        <p className="text-body-sm leading-relaxed text-text-dim">
                          {item.body}
                        </p>
                      </div>
                    </Reveal>
                  </li>
                ))}
              </ul>

              <p className="t-mono mt-10 text-text-dim">
                The assistant on this site runs on a scripted demo brain — a live
                model is connected per deployment.
              </p>
            </div>
          </section>
        </>
      )}

      <CtaSection
        eyebrow="Next step"
        title={`Talk to us about ${service.title.toLowerCase()}.`}
        description="Tell us the problem and your budget or deadline. We reply within two working days."
        primary={ctas.primary}
        secondary={{ label: "All services", href: "/services" }}
        tone={closingSurface === "light" ? "light" : "void"}
      />

      <p className="sr-only">
        <Link href="/services">Back to all services</Link>
      </p>
    </>
  );
}
