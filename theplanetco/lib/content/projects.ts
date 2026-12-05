import "server-only";
import { unstable_cache } from "next/cache";
import { draftMode } from "next/headers";
import { db } from "@/lib/db";
import type { CaseStudy, ServiceSlug } from "@/types";

/**
 * Projects, read from the database in the shape the site already renders.
 *
 * The public components are not touched: they keep taking `CaseStudy`, so the
 * only thing that changed is where the data comes from. That is what keeps the
 * frontend byte-identical while the admin gains control of it.
 *
 * Reads are wrapped in `unstable_cache` and tagged, so a published edit calls
 * `revalidateTag(PROJECTS_TAG)` and the next request rebuilds — no per-request
 * database round trip on a page most visitors only read.
 *
 * Drafts and archived rows never leave this module.
 */

export const PROJECTS_TAG = "projects";

/** Only PUBLISHED, never archived — the public site must not leak drafts. */
const publicWhere = { status: "PUBLISHED", archivedAt: null } as const;

const include = {
  client: { select: { logo: { select: { url: true } } } },
  cover: { select: { url: true } },
  results: { orderBy: { order: "asc" } },
  services: { select: { service: { select: { slug: true } } } },
  testimonial: true,
  images: {
    orderBy: { order: "asc" },
    select: { caption: true, asset: { select: { url: true } } },
  },
} as const;

type Row = Awaited<ReturnType<typeof loadRows>>[number];

async function loadRows(includeDrafts = false) {
  return db.project.findMany({
    where: includeDrafts ? { archivedAt: null } : publicWhere,
    orderBy: [{ order: "asc" }, { createdAt: "desc" }],
    include,
  });
}

function toCaseStudy(row: Row): CaseStudy {
  return {
    slug: row.slug,
    client: row.clientName,
    title: row.title,
    industry: row.industry ?? "",
    year: row.year ?? "",
    services: row.services.map((s) => s.service.slug as ServiceSlug),
    // The site keys images and links off the logo path, so it must survive.
    logo: row.client?.logo?.url ?? row.cover?.url ?? "",
    summary: row.summary ?? "",
    challenge: row.challenge ?? "",
    approach: row.approach ?? "",
    concept: row.concept ?? "",
    execution: row.execution ?? "",
    results: row.results.map((r) => ({
      label: r.label,
      value: r.value,
      isPlaceholder: r.isPlaceholder,
    })),
    testimonial: row.testimonial
      ? {
          quote: row.testimonial.quote,
          author: row.testimonial.author,
          role: row.testimonial.role ?? "",
          company: row.testimonial.company ?? "",
          isPlaceholder: row.testimonial.isPlaceholder,
        }
      : undefined,
    /* `gallery` is a `composition` union today and the case-study page only
       reads its *length*, as a fallback count when a client has no supplied
       imagery. Mapping one entry per stored image keeps that behaviour and the
       type exactly as they are; the real pictures still render through
       `imagesForLogo`. */
    gallery: row.images.map((image, i) => ({
      kind: "composition" as const,
      caption: image.caption ?? "",
      variant: (["plinth", "frame", "grid", "orbit"] as const)[i % 4],
    })),
    featured: row.featured,
    accent: (row.accent as CaseStudy["accent"]) ?? "signal",
  };
}

/**
 * Published projects, cached until an edit expires the tag.
 *
 * Exported separately because `generateStaticParams` runs at build time with no
 * request, and reading draft mode there throws.
 */
export const getPublishedProjects = unstable_cache(
  async (): Promise<CaseStudy[]> => (await loadRows()).map(toCaseStudy),
  ["projects:all"],
  { tags: [PROJECTS_TAG] },
);

/**
 * What the current visitor should see.
 *
 * In preview (Next draft mode, which only the signed-in owner can turn on) the
 * cache is bypassed and drafts are included, so an unpublished case study can
 * be checked on the real page before it goes live. Reading `isEnabled` does not
 * make the route dynamic, so ordinary visitors still get the static page.
 */
export async function getProjects(): Promise<CaseStudy[]> {
  const { isEnabled } = await draftMode();
  if (!isEnabled) return getPublishedProjects();
  return (await loadRows(true)).map(toCaseStudy);
}

export async function getFeaturedProjects(): Promise<CaseStudy[]> {
  return (await getProjects()).filter((project) => project.featured);
}

export async function getProject(slug: string): Promise<CaseStudy | undefined> {
  return (await getProjects()).find((project) => project.slug === slug);
}

/** Distinct industries, for the /work filter. */
export async function getIndustries(): Promise<string[]> {
  const seen = new Set(
    (await getProjects()).map((project) => project.industry).filter(Boolean),
  );
  return [...seen].sort();
}
