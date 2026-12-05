import { articleCategories, articles } from "@/content/blog";
import { ctas } from "@/content/site";
import { buildMetadata } from "@/lib/seo";
import { PageHero } from "@/components/sections/page-hero";
import { SectionDivider } from "@/components/ui/section-divider";
import { BlogGrid } from "@/components/sections/blog-grid";
import { CtaSection } from "@/components/sections/cta-section";

export const metadata = buildMetadata({
  title: "Blog",
  description:
    "Practical posts on branding, marketing, social media and design from the team at Planet in New Cairo.",
  path: "/blog",
});

/**
 * Blog.
 *
 * The feed does the work, so the header stays short and posts start near the
 * top the way a timeline does. Sorting is newest-first and the lead card is
 * simply the most recent post — the old page had a separate hand-picked
 * "featured" block above the grid, which duplicated whichever post was already
 * first in the list.
 */
export default function BlogPage() {
  const sorted = [...articles].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
  );

  return (
    <>
      <PageHero
        eyebrow="Blog"
        title="Things we have learned."
        personality="written between briefs"
        description="Short, practical posts about marketing, design and running a brand in this region — written by the people doing the work."
        crumbs={[
          { name: "Home", path: "/" },
          { name: "Blog", path: "/blog" },
        ]}
      />

      <SectionDivider from="void" to="stratus" />

      <BlogGrid articles={sorted} categories={articleCategories} />

      <SectionDivider from="stratus" to="void" />

      <CtaSection
        eyebrow="Our newsletter"
        title="One email a month. Nothing else."
        personality="claim then prove"
        description="Sign up in the footer, or get in touch about your own project."
        primary={ctas.primary}
        secondary={ctas.contact}
      />
    </>
  );
}
