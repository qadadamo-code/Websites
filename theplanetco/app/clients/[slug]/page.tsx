import { notFound } from "next/navigation";
import Image from "next/image";
import { ctas } from "@/content/site";
import { imagesForLogo } from "@/content/work-images";
import { buildMetadata } from "@/lib/seo";
import { breadcrumbSchema } from "@/lib/schema";
import {
  clientBySlug,
  clientSlug,
  profileOnlyClients,
} from "@/lib/client-links";
import { JsonLd } from "@/components/ui/json-ld";
import { PageHero } from "@/components/sections/page-hero";
import { SectionDivider } from "@/components/ui/section-divider";
import { CtaSection } from "@/components/sections/cta-section";
import { ClientsSection } from "@/components/sections/clients-section";
import { ProjectVisual } from "@/components/ui/project-visual";
import { Reveal } from "@/components/animations/reveal";

/**
 * Client profile.
 *
 * Covers the clients Planet works with that have no published case study, so
 * every client box on the site has somewhere to lead. The page is built only
 * from supplied assets — the client's name, their logo and the creatives
 * delivered for them. No narrative, results or testimonials are invented to
 * fill it out; where there is no imagery the page says so plainly.
 */
export function generateStaticParams() {
  return profileOnlyClients.map((client) => ({
    slug: clientSlug(client.logo),
  }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const client = clientBySlug(slug);
  if (!client) return {};

  return buildMetadata({
    title: `${client.name} — Client`,
    description: `Creative work delivered by Planet for ${client.name}.`,
    path: `/clients/${slug}`,
  });
}

export default async function ClientProfilePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const client = clientBySlug(slug);
  if (!client) notFound();

  const images = imagesForLogo(client.logo, 12);

  const crumbs = [
    { name: "Home", path: "/" },
    { name: "Work", path: "/work" },
    { name: client.name, path: `/clients/${slug}` },
  ];

  return (
    <>
      <JsonLd data={breadcrumbSchema(crumbs)} />

      <PageHero
        eyebrow="Client"
        title={client.name}
        description={
          images.length > 0
            ? `Selected creatives delivered for ${client.name}.`
            : `${client.name} is a Planet client. Work for this account has not been published yet.`
        }
        crumbs={crumbs}
        aside={
          /* The supplied cover leads where there is one: it is the client's own
             branded artwork and already carries their logo, so the small logo
             chip beside it would only repeat itself. Clients whose cover has
             not arrived yet keep the chip rather than an empty frame. */
          client.cover ? (
            <div className="overflow-hidden rounded-[var(--radius-glass-sm)] border border-white/12 sm:rounded-[var(--radius-glass)]">
              <Image
                src={client.cover}
                alt={`${client.name} brand cover`}
                width={830}
                height={620}
                priority
                sizes="(max-width: 1024px) 100vw, 40vw"
                className="h-auto w-full object-cover"
              />
            </div>
          ) : (
            <div className="instrument-card flex items-center gap-4 p-6">
              <span className="inline-flex items-center rounded-lg bg-white px-4 py-3">
                <Image
                  src={client.logo}
                  alt={`${client.name} logo`}
                  width={128}
                  height={48}
                  priority
                  style={{ width: "auto", height: "auto" }}
                  className="max-h-9 max-w-[8rem] object-contain"
                />
              </span>
              <span className="flex flex-col">
                <span className="t-mono text-text-dim">Client</span>
                <span className="text-body font-semibold text-white">
                  {client.name}
                </span>
              </span>
            </div>
          )
        }
      />

      <SectionDivider from="void" to="deep" />

      <section className="surface-deep grain py-16 sm:py-20">
        <div className="mx-auto max-w-[var(--container-wide)] px-5 sm:px-8">
          {images.length > 0 ? (
            <ul className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {images.map((_, i) => (
                <li key={i}>
                  <Reveal delay={i * 50}>
                    <ProjectVisual
                      logo={client.logo}
                      client={client.name}
                      ratio="aspect-[4/5]"
                      index={i}
                      withLogo={false}
                      sizes="(max-width: 640px) 50vw, 25vw"
                      priority={i < 2}
                    />
                  </Reveal>
                </li>
              ))}
            </ul>
          ) : (
            <Reveal>
              <div className="mx-auto max-w-xl rounded-[var(--radius-glass-sm)] border border-dashed border-[var(--line)] p-10 text-center">
                <p className="t-mono mb-3 text-signal">No published work yet</p>
                <p className="text-body-sm leading-relaxed text-text-dim">
                  Planet works with {client.name}, but no creatives for this
                  account have been supplied for the site. They will appear here
                  once they are.
                </p>
              </div>
            </Reveal>
          )}
        </div>
      </section>

      <SectionDivider from="deep" />

      <ClientsSection />

      <CtaSection
        eyebrow="Your project"
        title="Tell us about your project."
        personality="we pull them"
        description="Tell us what you're working on. We reply within two working days with a point of view."
        primary={ctas.primary}
        secondary={ctas.work}
      />
    </>
  );
}
