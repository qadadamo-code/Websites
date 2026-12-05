export const dynamic = 'force-dynamic';
import { notFound } from "next/navigation";
import Link from "next/link";
import { articles, getArticle } from "@/content/blog";
import { ctas } from "@/content/site";
import { buildMetadata } from "@/lib/seo";
import { formatDate } from "@/lib/utils";
import { articleSchema, breadcrumbSchema } from "@/lib/schema";
import { JsonLd } from "@/components/ui/json-ld";
import { PageHero } from "@/components/sections/page-hero";
import { SectionDivider } from "@/components/ui/section-divider";
import { CtaSection } from "@/components/sections/cta-section";
import { ArticleCard } from "@/components/ui/article-card";
import { Reveal } from "@/components/animations/reveal";
import { BrandComposition } from "@/components/ui/brand-composition";

export function generateStaticParams() {
  return articles.map((article) => ({ slug: article.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const article = getArticle(slug);
  if (!article) return {};

  return buildMetadata({
    title: article.title,
    description: article.excerpt,
    path: `/blog/${article.slug}`,
    type: "article",
    publishedTime: article.date,
  });
}

export default async function ArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const article = getArticle(slug);
  if (!article) notFound();

  const related = articles
    .filter((a) => a.slug !== article.slug && a.category === article.category)
    .concat(articles.filter((a) => a.slug !== article.slug))
    .filter((a, i, arr) => arr.findIndex((x) => x.slug === a.slug) === i)
    .slice(0, 3);

  const crumbs = [
    { name: "Home", path: "/" },
    { name: "Insights", path: "/blog" },
    { name: article.title, path: `/blog/${article.slug}` },
  ];

  return (
    <>
      <JsonLd data={articleSchema(article)} />
      <JsonLd data={breadcrumbSchema(crumbs)} />

      <PageHero
        eyebrow={article.category}
        title={article.title}
        description={article.excerpt}
        crumbs={crumbs}
      >
        <div className="flex flex-wrap items-center gap-4">
          <time dateTime={article.date} className="t-mono text-text-dim">
            {formatDate(article.date)}
          </time>
          <span aria-hidden="true" className="h-1 w-1 rounded-full bg-nebula" />
          <span className="t-mono text-text-dim">{article.readingTime} read</span>
          <span aria-hidden="true" className="h-1 w-1 rounded-full bg-nebula" />
          <span className="t-mono text-text-dim">By {article.author}</span>
        </div>
      </PageHero>

      <section className="surface-deep grain py-12">
        <div className="mx-auto max-w-[var(--container-content)] px-5 sm:px-8">
          <Reveal variant="mask">
            <BrandComposition
              variant="frame"
              accent="signal"
              ratio="aspect-[21/9]"
              label={article.category.toUpperCase()}
            />
          </Reveal>
        </div>
      </section>

      <SectionDivider from="deep" to="light" />

      {/* Body */}
      <article className="surface-light py-16 sm:py-24">
        <div className="mx-auto max-w-[var(--container-content)] px-5 sm:px-8">
          <div className="prose-planet mx-auto text-ink/80">
            {article.body.map((block, i) => {
              switch (block.type) {
                case "heading":
                  return <h2 key={i}>{block.text}</h2>;
                case "list":
                  return (
                    <ul key={i}>
                      {block.items.map((item, j) => (
                        <li key={j}>{item}</li>
                      ))}
                    </ul>
                  );
                case "quote":
                  return (
                    <blockquote
                      key={i}
                      className="my-8 border-l-2 border-signal py-1 pl-6"
                    >
                      <p className="t-personality text-[clamp(1.25rem,1rem+1.2vw,1.75rem)] text-nebula">
                        {block.text}
                      </p>
                    </blockquote>
                  );
                default:
                  return <p key={i}>{block.text}</p>;
              }
            })}
          </div>

          <div className="mx-auto mt-12 flex max-w-[var(--container-prose)] flex-wrap items-center justify-between gap-4 border-t border-[var(--line-light)] pt-8">
            <span className="t-mono text-ink/65">
              Filed under {article.category}
            </span>
            <Link href="/blog" className="link-underline text-body-sm font-medium text-signal">
              All insights
            </Link>
          </div>
        </div>
      </article>

      {/* Related */}
      {related.length > 0 && (
        <section className="surface-stratus py-20 sm:py-24">
          <div className="mx-auto max-w-[var(--container-wide)] px-5 sm:px-8">
            <p className="t-mono text-nebula">Keep reading</p>
            <h2 className="t-h2 mt-3 text-ink">Related notes.</h2>

            <ul className="mt-12 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
              {related.map((item, i) => (
                <li key={item.slug}>
                  <Reveal delay={i * 60}>
                    <ArticleCard article={item} tone="light" />
                  </Reveal>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <CtaSection
        eyebrow="Put it to work"
        title="Reading is cheaper than rework."
        personality="attraction is a science"
        description="If any of this maps onto a problem you have, tell us about it."
        primary={ctas.primary}
        secondary={ctas.contact}
      />
    </>
  );
}
