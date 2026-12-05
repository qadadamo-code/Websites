export const dynamic = 'force-dynamic';
import { notFound } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { getProjects, getProject, getPublishedProjects } from "@/lib/content/projects";
import { getService } from "@/content/services";
import { ctas } from "@/content/site";
import { buildMetadata } from "@/lib/seo";
import { breadcrumbSchema, caseStudySchema } from "@/lib/schema";
import { coverForLogo } from "@/lib/client-links";
import { JsonLd } from "@/components/ui/json-ld";
import { PageHero } from "@/components/sections/page-hero";
import { SectionDivider } from "@/components/ui/section-divider";
import { CtaSection } from "@/components/sections/cta-section";
import { Reveal } from "@/components/animations/reveal";
import { Counter } from "@/components/animations/counter";
import { ProjectVisual } from "@/components/ui/project-visual";
import { imagesForLogo } from "@/content/work-images";
import { TestimonialCard } from "@/components/ui/testimonial-card";
import { ProjectCard } from "@/components/ui/project-card";
import { Chip } from "@/components/ui/chip";

export async function generateStaticParams() {
  // Draft mode cannot be read at build time, so this uses the published reader.
  return (await getPublishedProjects()).map((study) => ({ slug: study.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const study = await getProject(slug);
  if (!study) return {};

  return buildMetadata({
    title: `${study.client} — ${study.title}`,
    description: study.summary,
    path: `/work/${study.slug}`,
  });
}

const narrative = [
  { key: "challenge", label: "The challenge", index: "01" },
  { key: "approach", label: "Our approach", index: "02" },
  { key: "concept", label: "The creative concept", index: "03" },
  { key: "execution", label: "Execution", index: "04" },
] as const;

export default async function CaseStudyPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const study = await getProject(slug);
  if (!study) notFound();
  const verifiedResults = study.results.filter((result) => !result.isPlaceholder);
  const verifiedQuote =
    study.testimonial && !study.testimonial.isPlaceholder ? study.testimonial : undefined;

  const related = (await getProjects())
    .filter(
      (other) =>
        other.slug !== study.slug &&
        (other.industry === study.industry ||
          other.services.some((s) => study.services.includes(s))),
    )
    .slice(0, 3);

  // Cap the gallery so a client with 30 creatives doesn't flood the page.
  const galleryImages = imagesForLogo(study.logo, 11);
  const cover = coverForLogo(study.logo);

  const crumbs = [
    { name: "Home", path: "/" },
    { name: "Work", path: "/work" },
    { name: study.client, path: `/work/${study.slug}` },
  ];

  return (
    <>
      <JsonLd data={caseStudySchema(study)} />
      <JsonLd data={breadcrumbSchema(crumbs)} />

      <PageHero
        eyebrow={`${study.industry} · ${study.year}`}
        title={study.title}
        description={study.summary}
        crumbs={crumbs}
        aside={
          <div className="instrument-card flex flex-col gap-5 p-6">
            {/* Supplied cover, where one exists. It already carries the client's
                logo, so the chip below is dropped rather than repeating it —
                but the services list stays either way. */}
            {cover ? (
              <Image
                src={cover}
                alt={`${study.client} brand cover`}
                width={830}
                height={620}
                priority
                sizes="(max-width: 1024px) 100vw, 34vw"
                className="-mx-6 -mt-6 w-[calc(100%+3rem)] max-w-none rounded-t-[var(--radius-card)] object-cover"
              />
            ) : null}

            <div className="flex items-center gap-4">
              {cover ? null : (
                <span className="inline-flex items-center rounded-lg bg-white px-3 py-2">
                  <Image
                    src={study.logo}
                    alt={`${study.client} logo`}
                    width={96}
                    height={32}
                    priority
                    style={{ width: "auto", height: "auto" }}
                    className="max-h-7 max-w-[6rem] object-contain"
                  />
                </span>
              )}
              <div className="flex flex-col">
                <span className="t-mono text-text-dim">Client</span>
                <span className="text-body font-semibold text-white">{study.client}</span>
              </div>
            </div>

            <div className="flex flex-col gap-2 border-t border-[var(--line-soft)] pt-4">
              <span className="t-mono text-text-dim">Services delivered</span>
              <ul className="flex flex-wrap gap-2">
                {study.services.map((serviceSlug) => {
                  const service = getService(serviceSlug);
                  if (!service) return null;
                  return (
                    <li key={serviceSlug}>
                      <Link href={`/services#${serviceSlug}`}>
                        <Chip className="transition-colors duration-200 hover:border-signal/50">
                          {service.title}
                        </Chip>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        }
      />

      {/* Lead creatives, shown in their native 4:5. A single wide band cropped
          these portrait social assets so hard that the artwork was unreadable,
          and left a tall empty strip under the header when a client had no
          imagery at all. */}
      <section className="surface-deep grain py-10 sm:py-12">
        <div className="mx-auto max-w-[var(--container-wide)] px-5 sm:px-8">
          {galleryImages.length > 0 ? (
            <ul className="grid grid-cols-2 gap-4 lg:grid-cols-3">
              {galleryImages.slice(0, 3).map((_, i) => (
                <li
                  key={i}
                  className={i === 2 ? "hidden lg:block" : undefined}
                >
                  <Reveal variant="mask" delay={i * 70}>
                    <ProjectVisual
                      logo={study.logo}
                      client={study.client}
                      accent={study.accent}
                      ratio="aspect-[4/5]"
                      index={i}
                      withLogo={i === 0}
                      caption={i === 0 ? `${study.client.toUpperCase()} — ${study.year}` : undefined}
                      sizes="(max-width: 1024px) 50vw, 33vw"
                      priority={i === 0}
                    />
                  </Reveal>
                </li>
              ))}
            </ul>
          ) : (
            <Reveal variant="mask">
              <ProjectVisual
                logo={study.logo}
                client={study.client}
                caption={`${study.client.toUpperCase()} — ${study.year}`}
                accent={study.accent}
                ratio="aspect-[16/9] sm:aspect-[21/8]"
                sizes="100vw"
                priority
              />
            </Reveal>
          )}
        </div>
      </section>

      <SectionDivider from="deep" to="light" />

      {/* Narrative */}
      <section className="surface-light py-20 sm:py-28">
        <div className="mx-auto max-w-[var(--container-wide)] px-5 sm:px-8">
          <div className="grid gap-12 lg:grid-cols-[0.32fr_0.68fr] lg:gap-16">
            <div className="lg:sticky lg:top-28 lg:self-start">
              <p className="t-mono text-nebula">Case study</p>
              <h2 className="t-h2 mt-3 text-ink">{study.client}</h2>
              <dl className="mt-6 flex flex-col gap-4 border-t border-[var(--line-light)] pt-6">
                <div>
                  <dt className="t-mono text-ink/65">Industry</dt>
                  <dd className="mt-1 text-body-sm text-ink/80">{study.industry}</dd>
                </div>
                <div>
                  <dt className="t-mono text-ink/65">Year</dt>
                  <dd className="mt-1 text-body-sm text-ink/80">{study.year}</dd>
                </div>
              </dl>
            </div>

            <div className="flex flex-col gap-12">
              {narrative.map((block, i) => (
                <Reveal key={block.key} delay={i * 60}>
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center gap-3">
                      <span className="t-mono text-nebula">{block.index}</span>
                      <h3 className="t-h3 text-[1.0625rem] text-ink">{block.label}</h3>
                      <span aria-hidden="true" className="h-px flex-1 bg-[var(--line-light)]" />
                    </div>
                    <p className="t-prose text-body text-ink/75">{study[block.key]}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </div>
      </section>

      <SectionDivider from="light" to="void" />

      {/* Gallery */}
      <section className="surface-void grain starfield relative overflow-hidden py-20 sm:py-24">
        <div className="relative z-10 mx-auto max-w-[var(--container-wide)] px-5 sm:px-8">
          <p className="t-mono flex items-center gap-2.5 text-signal">
            <span className="dot !h-1.5 !w-1.5" aria-hidden="true" />
            05 — Selected frames
          </p>
          {/* Real client work, in its native 4:5 social ratio. Falls back to
              the gallery captions where a client has no supplied imagery. */}
          <ul className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
            {(galleryImages.length > 0
              ? galleryImages.map((_, i) => i).slice(3)
              : study.gallery.map((_, i) => i)
            ).map((i) => (
              <li key={i}>
                <Reveal delay={i * 50}>
                  <ProjectVisual
                    logo={study.logo}
                    client={study.client}
                    accent={study.accent}
                    ratio="aspect-[4/5]"
                    index={i}
                    withLogo={false}
                    sizes="(max-width: 640px) 50vw, 25vw"
                  />
                </Reveal>
              </li>
            ))}
          </ul>
          <p className="t-mono mt-6 text-text-dim">
            {galleryImages.length > 0
              ? `Selected creatives delivered for ${study.client}.`
              : "Imagery for this project is not yet supplied."}
          </p>
        </div>
      </section>

      {/* Results — only figures and quotes the client has confirmed. */}
      {(verifiedResults.length > 0 || verifiedQuote) && (
      <section className="surface-stratus py-20 sm:py-24">
        <div className="mx-auto max-w-[var(--container-wide)] px-5 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="t-mono text-nebula">06 — Results</p>
              <h2 className="t-h2 mt-3 text-ink">What moved.</h2>
            </div>
          </div>

          <ul className="mt-12 grid gap-x-6 gap-y-10 sm:grid-cols-3">
            {verifiedResults.map((result, i) => (
              <li key={result.label}>
                <Reveal delay={i * 70} className="flex flex-col gap-2">
                  <span className="flex items-start gap-2">
                    <Counter
                      value={result.value}
                      className="t-display text-[clamp(2.25rem,1.6rem+2.4vw,3.5rem)] leading-none text-ink"
                    />
                  </span>
                  <span className="t-mono text-nebula">{result.label}</span>
                </Reveal>
              </li>
            ))}
          </ul>

          {verifiedQuote && (
            <Reveal delay={120} className="mt-14 block">
              <div className="max-w-2xl">
                <TestimonialCard testimonial={verifiedQuote} tone="light" />
              </div>
            </Reveal>
          )}
        </div>
      </section>
      )}

      {/* Related */}
      {related.length > 0 && (
        <section className="surface-light py-20 sm:py-24">
          <div className="mx-auto max-w-[var(--container-wide)] px-5 sm:px-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="t-mono text-nebula">Related work</p>
                <h2 className="t-h2 mt-3 text-ink">More work like this.</h2>
              </div>
              <Link
                href="/work"
                className="link-underline text-body-sm font-medium text-signal"
              >
                All projects
              </Link>
            </div>

            <ul className="mt-12 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
              {related.map((item, i) => (
                <li key={item.slug}>
                  <Reveal delay={i * 60}>
                    <ProjectCard study={item} tone="light" />
                  </Reveal>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <CtaSection
        eyebrow="Project enquiry"
        title={`Want something like ${study.client}?`}
        personality="let's begin"
        description="Tell us the problem and your budget or deadline. We will tell you honestly whether we are the right studio for it."
        primary={ctas.primary}
        secondary={ctas.contact}
      />
    </>
  );
}
