export const dynamic = 'force-dynamic';
import { getProjects, getFeaturedProjects, getIndustries } from "@/lib/content/projects";
import { services } from "@/content/services";
import { ctas } from "@/content/site";
import { buildMetadata } from "@/lib/seo";
import { PageHero } from "@/components/sections/page-hero";
import { SectionDivider } from "@/components/ui/section-divider";
import { WorkGrid } from "@/components/sections/work-grid";
import { ClientsSection } from "@/components/sections/clients-section";
import { CtaSection } from "@/components/sections/cta-section";
import { SectionHeading } from "@/components/ui/section-heading";
import { VerticalImageStack } from "@/components/ui/vertical-image-stack";

export const metadata = buildMetadata({
  title: "Work",
  description:
    "Selected case studies from Planet — brand, campaign, content and digital work for travel, healthcare, finance, hospitality and non-profit clients.",
  path: "/work",
});

export default async function WorkPage() {
  // Read once per render; all three share the same cached query.
  const [caseStudies, featuredCaseStudies, industries] = await Promise.all([
    getProjects(),
    getFeaturedProjects(),
    getIndustries(),
  ]);

  return (
    <>
      <PageHero
        eyebrow="Our work"
        title="Projects and what they changed."
        personality="results that last"
        description="Every project below started with a business problem, not a design request: what we were asked to solve, how we approached it, and the work we delivered."
        crumbs={[
          { name: "Home", path: "/" },
          { name: "Work", path: "/work" },
        ]}
      />

      {/* Featured stack — drag, rail or arrow keys */}
      <section className="surface-void grain relative overflow-hidden py-16 sm:py-24">
        <div className="relative z-10 mx-auto max-w-[var(--container-wide)] px-5 sm:px-8">
          <SectionHeading
            eyebrow="Featured"
            title="Four we are proudest of."
            description="Drag the stack, use the rail, or press the arrow keys."
          />

          <div className="mt-14">
            <VerticalImageStack studies={featuredCaseStudies} />
          </div>
        </div>
      </section>

      <SectionDivider from="void" to="light" />
      <WorkGrid studies={caseStudies} services={services} industries={industries} />

      <SectionDivider from="light" to="deep" />
      <ClientsSection />

      <CtaSection
        eyebrow="Your project"
        title="Tell us about your project."
        personality="let's talk"
        description="Tell us what you are working on. We reply within two working days with our honest view."
        primary={ctas.primary}
        secondary={ctas.contact}
      />
    </>
  );
}
