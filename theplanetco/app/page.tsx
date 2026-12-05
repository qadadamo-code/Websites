export const dynamic = 'force-dynamic';
import { featuredCaseStudies } from "@/content/work";
import { Hero } from "@/components/sections/hero";
import { SectionDivider } from "@/components/ui/section-divider";
import { LogoWall } from "@/components/sections/logo-wall";
import { AboutSplit } from "@/components/sections/about-split";
import { ServicesOverview } from "@/components/sections/services-overview";
import { Solutions } from "@/components/sections/solutions";
import { FeaturedWork } from "@/components/sections/featured-work";
import { EnterpriseSection } from "@/components/sections/enterprise-section";
import { CtaBand } from "@/components/sections/cta-band";

/**
 * Home.
 *
 * Deliberately short: hero, proof, about, services, one featured project,
 * testimonials, closing band. The stats, process, why-us and insights blocks
 * that used to sit here were cut — they made the page ten sections long and
 * each already has a home of its own on /about, /services and /blog.
 */
export default function HomePage() {
  return (
    <>
      <Hero />
      <LogoWall tone="light" title="Brands we work with" />
      <SectionDivider from="stratus" to="void" />
      <AboutSplit />
      <SectionDivider from="void" to="light" />
      <ServicesOverview />
      <SectionDivider from="light" to="void" />
      <FeaturedWork studies={featuredCaseStudies} />
      <EnterpriseSection />
      <SectionDivider from="void" to="deep" />
      <Solutions />
      <CtaBand />
    </>
  );
}
