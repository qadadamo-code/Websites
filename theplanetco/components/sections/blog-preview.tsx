import { articles } from "@/content/blog";
import { SectionHeading } from "@/components/ui/section-heading";
import { ArticleCard } from "@/components/ui/article-card";
import { Button } from "@/components/ui/button";
import { Reveal } from "@/components/animations/reveal";

export function BlogPreview() {
  const latest = articles.slice(0, 3);

  return (
    <section className="surface-light py-20 sm:py-28" aria-labelledby="insights-heading">
      <div className="mx-auto max-w-[var(--container-wide)] px-5 sm:px-8">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <SectionHeading
            eyebrow="05 — From the blog"
            title="Things we have learned."
            description="Working notes on strategy, craft and the region's marketing — written by the people doing the work."
            tone="light"
          />
          <Reveal delay={200}>
            <Button href="/blog" variant="outline-light" withArrow>
              All insights
            </Button>
          </Reveal>
        </div>

        <ul className="mt-14 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
          {latest.map((article, i) => (
            <li key={article.slug}>
              <Reveal delay={i * 70}>
                <ArticleCard article={article} tone="light" />
              </Reveal>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
