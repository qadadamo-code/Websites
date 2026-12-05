import "server-only";
import { unstable_cache } from "next/cache";
import { draftMode } from "next/headers";
import { db } from "@/lib/db";

/**
 * Page section content, read from the database.
 *
 * Public components ask for one section by key and get its stored `data`, or
 * undefined when the section has been hidden or removed. Callers pass their
 * existing hardcoded content as the fallback, so a page keeps working exactly
 * as it did until someone edits it — and a section that has never been touched
 * costs nothing.
 */

export const PAGES_TAG = "pages";

type SectionMap = Record<string, Record<string, unknown>>;

async function load(includeHidden: boolean): Promise<Record<string, SectionMap>> {
  const pages = await db.page.findMany({
    include: {
      sections: {
        where: includeHidden ? {} : { visible: true },
        orderBy: { order: "asc" },
      },
    },
  });

  const out: Record<string, SectionMap> = {};
  for (const page of pages) {
    const sections: SectionMap = {};
    for (const section of page.sections) {
      sections[section.key] = (section.data ?? {}) as Record<string, unknown>;
    }
    out[page.slug] = sections;
  }
  return out;
}

const cached = unstable_cache(async () => load(false), ["pages:all"], { tags: [PAGES_TAG] });

async function all(): Promise<Record<string, SectionMap>> {
  // In preview the owner sees hidden sections too, so a draft can be checked.
  const { isEnabled } = await draftMode();
  return isEnabled ? load(true) : cached();
}

/**
 * One section's fields, merged over the defaults the page already ships with.
 *
 * Merging rather than replacing means a field the owner has never filled in
 * falls back to the original copy instead of rendering blank.
 */
export async function getSection<T extends Record<string, unknown>>(
  pageSlug: string,
  key: string,
  fallback: T,
): Promise<T> {
  const stored = (await all())[pageSlug]?.[key];
  if (!stored) return fallback;

  const merged = { ...fallback };
  for (const [field, value] of Object.entries(stored)) {
    // An empty string is a cleared field, not an instruction to use the default.
    if (value !== null && value !== undefined && !(Array.isArray(value) && value.length === 0)) {
      (merged as Record<string, unknown>)[field] = value;
    }
  }
  return merged;
}

/**
 * The stored size of an uploaded image, by its address.
 *
 * `<Image>` needs real dimensions to reserve the right space. A picture chosen
 * in the admin can be any shape, so the numbers come from the upload record
 * rather than being hardcoded next to the component.
 */
export const getAssetSize = unstable_cache(
  async (url: string): Promise<{ width: number; height: number } | null> => {
    const asset = await db.mediaAsset.findFirst({
      where: { url },
      select: { width: true, height: true },
    });
    return asset?.width && asset.height ? { width: asset.width, height: asset.height } : null;
  },
  ["media:size"],
  { tags: [PAGES_TAG] },
);

/** Whether a section should render at all. Hidden or removed sections do not. */
export async function isSectionVisible(pageSlug: string, key: string): Promise<boolean> {
  const page = (await all())[pageSlug];
  // A page with no record at all keeps its original layout.
  if (!page) return true;
  return key in page;
}
