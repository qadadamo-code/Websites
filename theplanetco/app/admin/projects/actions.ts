"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireOwner, AuthError, type SessionPayload } from "@/lib/auth";
import { PROJECTS_TAG } from "@/lib/content/projects";

/**
 * Project mutations.
 *
 * Every one calls `requireOwner()` first. Middleware only guards page
 * navigation, and a server action can be invoked directly with a crafted
 * request — so hiding a button is never what protects the data.
 *
 * After a write the cached reader is expired by tag and the affected routes
 * are revalidated, so a publish appears on the public site on the next request
 * instead of at the next deploy. `updateTag` (rather than `revalidateTag`) is
 * the Server Action form in Next 16: it expires immediately, so the redirect
 * that follows a save already renders the new content.
 */

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const projectSchema = z.object({
  title: z.string().trim().min(1, "Give the project a title."),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "A web address is required.")
    .regex(slugPattern, "Use lowercase letters, numbers and hyphens only."),
  clientName: z.string().trim().min(1, "Name the client."),
  industry: z.string().trim(),
  year: z.string().trim(),
  summary: z.string().trim(),
  challenge: z.string().trim(),
  approach: z.string().trim(),
  concept: z.string().trim(),
  execution: z.string().trim(),
  externalUrl: z.union([
    z.string().trim().url("Enter a full address starting with https://"),
    z.literal(""),
  ]),
  featured: z.boolean(),
  accent: z.enum(["signal", "nebula", "ionosphere", "solar"]),
});

export interface ProjectFormState {
  error?: string;
  fieldErrors?: Record<string, string>;
  savedAt?: number;
}

function str(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function fieldErrorsFrom(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

/** Repeatable result rows arrive as results[0][label], results[0][value], … */
function readResults(formData: FormData) {
  const rows: { label: string; value: string; isPlaceholder: boolean; order: number }[] = [];
  for (let i = 0; ; i++) {
    if (!formData.has(`results[${i}][label]`)) break;
    const label = str(formData, `results[${i}][label]`).trim();
    const value = str(formData, `results[${i}][value]`).trim();
    // A row with only one half filled in is an abandoned row, not data.
    if (!label || !value) continue;
    rows.push({
      label,
      value,
      isPlaceholder: formData.get(`results[${i}][isPlaceholder]`) === "on",
      order: rows.length,
    });
  }
  return rows;
}

/** Refresh everywhere a project appears. */
function refreshPublicSite(slugs: (string | null | undefined)[] = []) {
  updateTag(PROJECTS_TAG);
  revalidatePath("/work");
  revalidatePath("/");
  for (const slug of slugs) {
    if (slug) revalidatePath(`/work/${slug}`);
  }
  revalidatePath("/admin/projects");
}

async function recordEdit(
  session: SessionPayload,
  action: string,
  entityId: string,
  entityTitle: string,
) {
  await db.auditEntry.create({
    data: { userId: session.userId, action, entityType: "Project", entityId, entityTitle },
  });
}

/**
 * Wraps a mutation so an expired session becomes a readable message instead of
 * an unhandled server error in the browser console.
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

async function nextOrder() {
  const last = await db.project.findFirst({ orderBy: { order: "desc" }, select: { order: true } });
  return (last?.order ?? -1) + 1;
}

export async function saveProject(
  id: string | null,
  _prev: ProjectFormState,
  formData: FormData,
): Promise<ProjectFormState> {
  let session: SessionPayload;
  try {
    session = await requireOwner();
  } catch (error) {
    return { error: error instanceof AuthError ? error.message : "Not allowed." };
  }

  const parsed = projectSchema.safeParse({
    title: str(formData, "title"),
    slug: str(formData, "slug"),
    clientName: str(formData, "clientName"),
    industry: str(formData, "industry"),
    year: str(formData, "year"),
    summary: str(formData, "summary"),
    challenge: str(formData, "challenge"),
    approach: str(formData, "approach"),
    concept: str(formData, "concept"),
    execution: str(formData, "execution"),
    externalUrl: str(formData, "externalUrl"),
    featured: formData.get("featured") === "on",
    accent: str(formData, "accent") || "signal",
  });

  if (!parsed.success) {
    return {
      error: "Some fields need attention.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }
  const data = parsed.data;

  // A duplicate slug would silently take over another project's web address.
  const clash = await db.project.findFirst({
    where: { slug: data.slug, ...(id ? { NOT: { id } } : {}) },
    select: { title: true },
  });
  if (clash) {
    return {
      error: `“${clash.title}” already uses the address /work/${data.slug}.`,
      fieldErrors: { slug: "Already in use." },
    };
  }

  const values = {
    title: data.title,
    slug: data.slug,
    clientName: data.clientName,
    industry: data.industry || null,
    year: data.year || null,
    summary: data.summary || null,
    challenge: data.challenge || null,
    approach: data.approach || null,
    concept: data.concept || null,
    execution: data.execution || null,
    externalUrl: data.externalUrl || null,
    featured: data.featured,
    accent: data.accent,
  };

  const serviceIds = formData.getAll("serviceIds").filter((v): v is string => typeof v === "string");
  const results = readResults(formData);

  if (!id) {
    const created = await db.project.create({
      data: {
        ...values,
        status: "DRAFT",
        order: await nextOrder(),
        services: { create: serviceIds.map((serviceId) => ({ serviceId })) },
        results: { create: results },
      },
    });
    await recordEdit(session, "created", created.id, created.title);
    refreshPublicSite([created.slug]);
    redirect(`/admin/projects/${created.id}?created=1`);
  }

  const previous = await db.project.findUnique({ where: { id }, select: { slug: true } });

  try {
    /* Child rows are replaced wholesale inside one transaction: the form posts
       the complete list every time, so a partial write would leave the project
       showing a mix of old and new figures. */
    await db.$transaction([
      db.project.update({ where: { id }, data: values }),
      db.projectService.deleteMany({ where: { projectId: id } }),
      db.projectService.createMany({
        data: serviceIds.map((serviceId) => ({ projectId: id, serviceId })),
      }),
      db.projectResult.deleteMany({ where: { projectId: id } }),
      db.projectResult.createMany({ data: results.map((r) => ({ ...r, projectId: id })) }),
    ]);
  } catch (error) {
    /* A failed write must come back as a message on the form. Letting it
       escape replaces the whole editor with a crash page, and the owner loses
       everything they had typed. */
    console.error("[admin] saving project failed:", error);
    return { error: "The change could not be saved. Nothing was altered — try again." };
  }

  await recordEdit(session, "updated", id, data.title);
  refreshPublicSite([data.slug, previous?.slug]);
  revalidatePath(`/admin/projects/${id}`);
  return { savedAt: Date.now() };
}

export async function setProjectStatus(id: string, status: "DRAFT" | "PUBLISHED") {
  return withOwner(async (session) => {
    const project = await db.project.update({
      where: { id },
      data: {
        status,
        // Keep the first publication date; clear it when taken offline.
        publishedAt: status === "PUBLISHED" ? new Date() : null,
      },
    });
    await recordEdit(
      session,
      status === "PUBLISHED" ? "published" : "unpublished",
      project.id,
      project.title,
    );
    refreshPublicSite([project.slug]);
    revalidatePath(`/admin/projects/${id}`);
  });
}

export async function duplicateProject(id: string) {
  return withOwner(async (session) => {
    const source = await db.project.findUniqueOrThrow({
      where: { id },
      include: { results: true, services: true, images: true },
    });

    // Suffix until the address is free, so duplicating twice cannot collide.
    let slug = `${source.slug}-copy`;
    for (let n = 2; await db.project.findUnique({ where: { slug }, select: { id: true } }); n++) {
      slug = `${source.slug}-copy-${n}`;
    }

    const copy = await db.project.create({
      data: {
        slug,
        title: `${source.title} (copy)`,
        clientName: source.clientName,
        clientId: source.clientId,
        category: source.category,
        industry: source.industry,
        year: source.year,
        summary: source.summary,
        challenge: source.challenge,
        approach: source.approach,
        concept: source.concept,
        execution: source.execution,
        externalUrl: source.externalUrl,
        accent: source.accent,
        // A copy is never featured and never live until you say so.
        featured: false,
        status: "DRAFT",
        order: await nextOrder(),
        results: {
          create: source.results.map((r) => ({
            label: r.label,
            value: r.value,
            isPlaceholder: r.isPlaceholder,
            order: r.order,
          })),
        },
        images: {
          create: source.images.map((i) => ({
            assetId: i.assetId,
            caption: i.caption,
            order: i.order,
          })),
        },
        services: { create: source.services.map((s) => ({ serviceId: s.serviceId })) },
      },
    });
    await recordEdit(session, "duplicated", copy.id, copy.title);
    revalidatePath("/admin/projects");
  });
}

/** Archive rather than delete: a mis-click has to be recoverable. */
export async function archiveProject(id: string) {
  return withOwner(async (session) => {
    const project = await db.project.update({
      where: { id },
      data: { archivedAt: new Date(), status: "DRAFT", publishedAt: null },
    });
    await recordEdit(session, "archived", project.id, project.title);
    refreshPublicSite([project.slug]);
  });
}

export async function restoreProject(id: string) {
  return withOwner(async (session) => {
    const project = await db.project.update({ where: { id }, data: { archivedAt: null } });
    await recordEdit(session, "restored", project.id, project.title);
    revalidatePath("/admin/projects");
  });
}

/**
 * Permanent delete, for archived rows only.
 *
 * Requiring the archive step first means no single click can destroy a live
 * case study.
 */
export async function deleteProject(id: string) {
  return withOwner(async (session) => {
    const project = await db.project.findUniqueOrThrow({
      where: { id },
      select: { title: true, archivedAt: true, slug: true },
    });
    if (!project.archivedAt) {
      throw new AuthError("Archive this project before deleting it.");
    }
    await db.project.delete({ where: { id } });
    await recordEdit(session, "deleted", id, project.title);
    refreshPublicSite([project.slug]);
  });
}

/** Persist a new order. The whole list is sent, so positions stay contiguous. */
export async function reorderProjects(ids: string[]) {
  return withOwner(async () => {
    await db.$transaction(
      ids.map((id, order) => db.project.update({ where: { id }, data: { order } })),
    );
    refreshPublicSite();
  });
}
