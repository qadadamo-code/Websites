"use client";

import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import type { Article, ArticleCategory } from "@/types";
import { cn } from "@/lib/utils";
import { ArticleCard } from "@/components/ui/article-card";

/**
 * Blog feed.
 *
 * Laid out like a social timeline rather than a magazine index: sticky
 * category tabs that behave like app tabs, then a stream of post cards. The
 * lead post runs full width like a pinned item; the rest fall into a
 * two-column feed.
 */
export function BlogGrid({
  articles,
  categories,
}: {
  articles: Article[];
  categories: ArticleCategory[];
}) {
  const [category, setCategory] = useState<string>("all");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return articles.filter((article) => {
      const matchesCategory = category === "all" || article.category === category;
      const matchesQuery =
        q === "" ||
        article.title.toLowerCase().includes(q) ||
        article.excerpt.toLowerCase().includes(q) ||
        article.category.toLowerCase().includes(q);
      return matchesCategory && matchesQuery;
    });
  }, [articles, category, query]);

  const [lead, ...rest] = filtered;

  return (
    <section className="surface-stratus py-12 sm:py-16">
      <div className="mx-auto max-w-[var(--container-content)] px-5 sm:px-8">
        {/* Sticky tab bar, docked under the floating nav */}
        <div className="sticky top-[calc(var(--nav-h)+0.5rem)] z-20 -mx-5 mb-10 bg-stratus/90 px-5 py-3 backdrop-blur-xl sm:-mx-8 sm:px-8">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <ul
              className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 lg:overflow-visible lg:pb-0"
              aria-label="Filter posts by category"
            >
              <li className="shrink-0">
                <button
                  type="button"
                  aria-pressed={category === "all"}
                  onClick={() => setCategory("all")}
                  className={cn(
                    "rounded-full px-4 py-2 text-[0.8125rem] font-medium transition-all duration-200",
                    category === "all"
                      ? "bg-ink text-white"
                      : "bg-white text-ink/65 hover:text-ink",
                  )}
                >
                  All
                </button>
              </li>
              {categories.map((option) => {
                const count = articles.filter((a) => a.category === option).length;
                if (count === 0) return null;
                return (
                  <li key={option} className="shrink-0">
                    <button
                      type="button"
                      aria-pressed={category === option}
                      onClick={() => setCategory(option)}
                      className={cn(
                        "rounded-full px-4 py-2 text-[0.8125rem] font-medium transition-all duration-200",
                        category === option
                          ? "bg-ink text-white"
                          : "bg-white text-ink/65 hover:text-ink",
                      )}
                    >
                      {option}
                    </button>
                  </li>
                );
              })}
            </ul>

            <div className="relative w-full lg:w-64">
              <label htmlFor="blog-search" className="sr-only">
                Search posts
              </label>
              <Search
                size={15}
                strokeWidth={1.75}
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink/60"
              />
              <input
                id="blog-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search"
                className="w-full rounded-full border border-ink/10 bg-white py-2.5 pl-10 pr-9 text-body-sm text-ink transition-colors duration-200 placeholder:text-ink/50 focus:border-signal focus:outline-none focus:ring-3 focus:ring-signal/15"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-ink/60 transition-colors duration-200 hover:text-ink"
                >
                  <X size={14} strokeWidth={2} />
                </button>
              )}
            </div>
          </div>
        </div>

        <p className="sr-only" role="status" aria-live="polite">
          {filtered.length} {filtered.length === 1 ? "post" : "posts"}
        </p>

        {filtered.length > 0 ? (
          <div className="flex flex-col gap-6">
            <ArticleCard article={lead} featured tone="light" />

            {rest.length > 0 && (
              <ul className="grid gap-6 sm:grid-cols-2">
                {rest.map((article) => (
                  <li key={article.slug} className="flex">
                    <ArticleCard article={article} tone="light" className="w-full" />
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <div className="rounded-[1.5rem] border border-dashed border-ink/15 bg-white p-12 text-center">
            <p className="text-body text-ink/70">
              Nothing matches {query ? `"${query}"` : "this filter"} yet.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setCategory("all");
              }}
              className="mt-3 text-body-sm font-medium text-signal underline underline-offset-4"
            >
              Clear filters
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
