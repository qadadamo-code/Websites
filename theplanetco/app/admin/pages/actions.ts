"use server";

import { revalidatePath, updateTag } from "next/cache";
import { db } from "@/lib/db";
import type { Prisma } from "@/lib/generated/prisma";
import { requireOwner, AuthError, type SessionPayload } from "@/lib/auth";
import { PAGES_TAG } from "@/lib/content/pages";
import { specFor, type FieldSpec } from "@/lib/content/section-registry";

/**
 * Section mutations.
 *
 * What can be stored is decided by the registry, not by the request: fields the
 * registry does not name are dropped, and every value is stored as a string.
 * Nothing typed here is ever rendered as markup, so there is no route from the
 * admin to injected HTML.
 */

async function withOwner(
  run: (session: SessionPayload) => Promise<void>,
): Promise<{ error?: string }> {
  try {
    await run(await requireOwner());
    return {};
  } catch (error) {
    if (error instanceof AuthError) return { error: error.message };
    throw error;
  }
}

function refresh(pageSlug?: string) {
  updateTag(PAGES_TAG);
  revalidatePath("/", "layout");
  if (pageSlug) revalidatePath(`/admin/pages/${pageSlug}`);
}

async function record(session: SessionPayload, action: string, id: string, title: string) {
  await db.auditEntry.create({
    data: { userId: session.userId, action, entityType: "Section", entityId: id, entityTitle: title },
  });
}

const text = (formData: FormData, name: string): string => {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
};

/** Reads one field according to its declared kind. */
function readField(formData: FormData, field: FieldSpec): unknown {
  switch (field.kind) {
    case "list": {
      const items: string[] = [];
      for (let i = 0; formData.has(`${field.key}[${i}]`); i++) {
        const value = text(formData, `${field.key}[${i}]`);
        if (value) items.push(value);
      }
      return items;
    }
    case "group": {
      const items: Record<string, string>[] = [];
      for (let i = 0; ; i++) {
        const first = field.of?.[0];
        if (!first || !formData.has(`${field.key}[${i}][${first.key}]`)) break;
        const item: Record<string, string> = {};
        let filled = false;
        for (const sub of field.of ?? []) {
          const value = text(formData, `${field.key}[${i}][${sub.key}]`);
          item[sub.key] = value;
          if (value) filled = true;
        }
        // A row where everything was cleared is a deleted row.
        if (filled) items.push(item);
      }
      return items;
    }
    default:
      return text(formData, field.key);
  }
}

export async function saveSection(sectionId: string, formData: FormData) {
  return withOwner(async (session) => {
    const section = await db.pageSection.findUniqueOrThrow({
      where: { id: sectionId },
      include: { page: { select: { slug: true } } },
    });

    const spec = specFor(section.page.slug, section.key);
    if (!spec) throw new AuthError("This section is not one the editor knows how to save.");

    const data: Record<string, unknown> = {};
    for (const field of spec.fields) data[field.key] = readField(formData, field);

    await db.pageSection.update({
      where: { id: sectionId },
      // Prisma types Json columns narrowly; the value is a plain object of
      // strings and string arrays, which is exactly what it accepts at runtime.
      data: { data: data as Prisma.InputJsonObject },
    });
    await record(session, "updated", sectionId, `${section.page.slug} — ${section.label}`);
    refresh(section.page.slug);
  });
}

export async function setSectionVisible(sectionId: string, visible: boolean) {
  return withOwner(async (session) => {
    const section = await db.pageSection.update({
      where: { id: sectionId },
      data: { visible },
      include: { page: { select: { slug: true } } },
    });
    await record(
      session,
      visible ? "shown" : "hidden",
      sectionId,
      `${section.page.slug} — ${section.label}`,
    );
    refresh(section.page.slug);
  });
}

export async function reorderSections(pageId: string, ids: string[]) {
  return withOwner(async () => {
    await db.$transaction(
      ids.map((id, order) => db.pageSection.update({ where: { id }, data: { order } })),
    );
    const page = await db.page.findUnique({ where: { id: pageId }, select: { slug: true } });
    refresh(page?.slug);
  });
}

/** Removes the section from the page. Adding it back restores the defaults. */
export async function removeSection(sectionId: string) {
  return withOwner(async (session) => {
    const section = await db.pageSection.findUniqueOrThrow({
      where: { id: sectionId },
      include: { page: { select: { slug: true } } },
    });
    await db.pageSection.delete({ where: { id: sectionId } });
    await record(session, "removed", sectionId, `${section.page.slug} — ${section.label}`);
    refresh(section.page.slug);
  });
}

export async function addSection(pageId: string, key: string) {
  return withOwner(async (session) => {
    const page = await db.page.findUniqueOrThrow({
      where: { id: pageId },
      select: { slug: true, sections: { select: { order: true } } },
    });

    const spec = specFor(page.slug, key);
    if (!spec) throw new AuthError("That section cannot be added to this page.");

    const last = page.sections.reduce((max, s) => Math.max(max, s.order), -1);
    const section = await db.pageSection.create({
      data: {
        pageId,
        key: spec.key,
        label: spec.label,
        data: spec.defaults as Prisma.InputJsonObject,
        order: last + 1,
        visible: true,
      },
    });
    await record(session, "added", section.id, `${page.slug} — ${spec.label}`);
    refresh(page.slug);
  });
}
