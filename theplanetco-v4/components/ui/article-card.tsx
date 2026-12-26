import Link from "next/link";
import Image from "next/image";
import { Clock } from "lucide-react";
import type { Article } from "@/types";
import { cn, formatDate } from "@/lib/utils";
import { Wordmark } from "@/components/ui/wordmark";
import { site } from "@/content/site";
import { workImages } from "@/content/work-images";
import { BrandComposition } from "@/components/ui/brand-composition";

/**
 * Blog post card — feed style.
 *
 * Reads like a social post rather than a magazine index: cover, category pill,
 * headline, excerpt, then a byline row with avatar, handle, date and reading
 * time.
 *
 * No like, view or comment counts anywhere. There is no analytics source for
 * them, and inventing engagement numbers would be fabricating social proof.
 */

const accentForCategory: Record<string, "signal" | "nebula" | "ionosphere" | "solar"> = {
  Branding: "nebula",
  Marketing: "signal",
  "Social Media": "ionosphere",
  Strategy: "signal",
  "Creative Trends": "solar",
  "Agency News": "nebula",
};

/** Rotates Planet's own campaign art so every post gets a distinct cover. */
function coverFor(slug: string): string | undefined {
  const pool = workImages.planet ?? [];
  if (pool.length === 0) return undefined;
  const hash = [...slug].reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return pool[hash % pool.length];
}

export function ArticleCard({
  article,
  tone = "light",
  featured = false,
  className,
}: {
  article: Article;
  tone?: "dark" | "light";
  /** Wider cover and larger headline, for the lead post in a feed. */
  featured?: boolean;
  className?: string;
}) {
  const isDark = tone === "dark";
  const cover = coverFor(article.slug);

  return (
    <article
      className={cn(
        "group h-full overflow-hidden rounded-[1.5rem] border transition-all duration-300 ease-[var(--ease-gravity)] hover:-translate-y-1",
        isDark
          ? "border-white/10 bg-white/[0.04] backdrop-blur-xl hover:border-signal/40 hover:bg-white/[0.07]"
          : "border-ink/8 bg-white hover:border-signal/30 hover:shadow-[0_28px_60px_-30px_rgba(18,21,58,.3)]",
        className,
      )}
    >
      <Link href={`/blog/${article.slug}`} className="flex h-full flex-col">
        <div
          className={cn(
            "relative overflow-hidden",
            featured ? "aspect-[16/9]" : "aspect-[16/10]",
          )}
        >
          {cover ? (
            <Image
              src={cover}
              alt=""
              fill
              sizes={
                featured
                  ? "(max-width: 1024px) 100vw, 60vw"
                  : "(max-width: 640px) 100vw, 33vw"
              }
              className="object-cover transition-transform duration-500 ease-[var(--ease-gravity)] group-hover:scale-[1.04]"
            />
          ) : (
            <BrandComposition
              variant="grid"
              accent={accentForCategory[article.category] ?? "signal"}
              ratio="h-full w-full"
              className="!rounded-none"
            />
          )}

          <span className="absolute left-4 top-4 rounded-full bg-white/92 px-3 py-1.5 text-[0.6875rem] font-semibold text-ink shadow-[0_4px_14px_-6px_rgba(18,21,58,.4)]">
            {article.category}
          </span>
        </div>

        <div className={cn("flex flex-1 flex-col gap-3", featured ? "p-7 sm:p-8" : "p-6")}>
          <h3
            className={cn(
              "font-semibold leading-snug transition-colors duration-200",
              featured ? "text-[1.375rem] sm:text-[1.625rem]" : "text-[1.0625rem]",
              isDark
                ? "text-white group-hover:text-ionosphere"
                : "text-ink group-hover:text-signal",
            )}
          >
            {article.title}
          </h3>

          <p
            className={cn(
              "flex-1 leading-relaxed",
              featured ? "text-body" : "text-body-sm",
              isDark ? "text-text-dim" : "text-ink/65",
            )}
          >
            {article.excerpt}
          </p>

          {/* Byline */}
          <div
            className={cn(
              "mt-2 flex flex-wrap items-center gap-3 border-t pt-4",
              isDark ? "border-white/8" : "border-ink/8",
            )}
          >
            {/* Author avatar — the real mark, not the letter set in type. */}
            <span
              aria-hidden="true"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-void"
            >
              <Wordmark variant="monogram" tone="light" className="h-2.5" />
            </span>

            <span className="flex flex-col leading-tight">
              <span
                className={cn(
                  "text-[0.8125rem] font-semibold",
                  isDark ? "text-white" : "text-ink",
                )}
              >
                {article.author}
              </span>
              <span className={cn("text-[0.6875rem]", isDark ? "text-text-dim" : "text-ink/55")}>
                {site.social[0].handle}
              </span>
            </span>

            <span
              className={cn(
                "ml-auto flex items-center gap-3 text-[0.6875rem]",
                isDark ? "text-text-dim" : "text-ink/60",
              )}
            >
              <time dateTime={article.date}>{formatDate(article.date)}</time>
              <span className="flex items-center gap-1">
                <Clock size={11} strokeWidth={1.75} aria-hidden="true" />
                {article.readingTime}
              </span>
            </span>
          </div>
        </div>
      </Link>
    </article>
  );
}
