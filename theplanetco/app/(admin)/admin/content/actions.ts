"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireOwner } from "@/lib/auth";
import { DEFAULTS } from "@/lib/cms/defaults";
import { getCollectionDef } from "@/lib/cms/schema";
import { defaultSettings } from "@/content/v2/settings";

function refreshSite() {
  revalidatePath("/", "layout");
}

async function audit(userId: string, action: string, type: string, id: string, title: string) {
  try {
    await db.auditEntry.create({ data: { userId, action, entityType: type, entityId: id, entityTitle: title.slice(0, 180) } });
  } catch {}
}

const cleanSlug = (s: string) =>
  s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

/** Copy the shipped defaults of a collection into the database so they can be edited. */
export async function importDefaults(collection: string) {
  const s = await requireOwner();
  const def = getCollectionDef(collection);
  if (!def) throw new Error("Unknown collection");
  const items = DEFAULTS[collection] ?? [];
  for (const [i, item] of items.entries()) {
    const { slug, ...data } = item as { slug: string } & Record<string, unknown>;
    await db.cmsEntry.upsert({
      where: { collection_slug: { collection, slug } },
      create: { collection, slug, order: i * 10, data: data as object },
      update: {},
    });
  }
  await audit(s.userId, "import", def.label, collection, `${items.length} items`);
  refreshSite();
  revalidatePath(`/admin/content/${collection}`);
}

export async function saveEntry(collection: string, id: string, payload: string): Promise<{ error?: string; id?: string }> {
  const s = await requireOwner();
  const def = getCollectionDef(collection);
  if (!def) return { error: "Unknown collection" };
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(payload);
  } catch {
    return { error: "Invalid data" };
  }
  const slug = cleanSlug(String(parsed.slug ?? ""));
  if (!slug) return { error: "Slug is required (lowercase letters, numbers and dashes)." };
  const status = parsed.__status === "DRAFT" ? "DRAFT" : "PUBLISHED";
  const allowed = new Set(def.fields.map((f) => f.key));
  const data: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(parsed)) if (allowed.has(k) && k !== "slug") data[k] = v;

  try {
    if (id === "new") {
      const last = await db.cmsEntry.findFirst({ where: { collection }, orderBy: { order: "desc" } });
      const row = await db.cmsEntry.create({ data: { collection, slug, status, order: (last?.order ?? 0) + 10, data: data as object } });
      await audit(s.userId, "create", def.label, row.id, slug);
      refreshSite();
      return { id: row.id };
    }
    await db.cmsEntry.update({ where: { id }, data: { slug, status, data: data as object } });
    await audit(s.userId, "update", def.label, id, slug);
    refreshSite();
    return { id };
  } catch (e) {
    const msg = String((e as Error).message || "");
    if (msg.includes("Unique")) return { error: "Another item already uses this slug." };
    return { error: "Could not save." };
  }
}

export async function deleteEntry(collection: string, id: string) {
  const s = await requireOwner();
  const row = await db.cmsEntry.delete({ where: { id } });
  await audit(s.userId, "delete", collection, id, row.slug);
  refreshSite();
  revalidatePath(`/admin/content/${collection}`);
  redirect(`/admin/content/${collection}`);
}

export async function moveEntry(collection: string, id: string, dir: -1 | 1) {
  await requireOwner();
  const rows = await db.cmsEntry.findMany({ where: { collection }, orderBy: [{ order: "asc" }, { createdAt: "asc" }] });
  const i = rows.findIndex((r) => r.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= rows.length) return;
  [rows[i], rows[j]] = [rows[j], rows[i]];
  await db.$transaction(rows.map((r, k) => db.cmsEntry.update({ where: { id: r.id }, data: { order: k * 10 } })));
  refreshSite();
  revalidatePath(`/admin/content/${collection}`);
}

export async function toggleStatus(collection: string, id: string) {
  await requireOwner();
  const row = await db.cmsEntry.findUnique({ where: { id } });
  if (!row) return;
  await db.cmsEntry.update({ where: { id }, data: { status: row.status === "PUBLISHED" ? "DRAFT" : "PUBLISHED" } });
  refreshSite();
  revalidatePath(`/admin/content/${collection}`);
}

export async function saveSettings(payload: string): Promise<{ error?: string }> {
  const s = await requireOwner();
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(payload);
  } catch {
    return { error: "Invalid data" };
  }
  const data: Record<string, unknown> = {};
  for (const k of Object.keys(defaultSettings)) if (k in parsed) data[k] = parsed[k];
  await db.cmsBlock.upsert({ where: { key: "settings" }, create: { key: "settings", data: data as object }, update: { data: data as object } });
  await audit(s.userId, "update", "Site settings", "settings", "settings");
  refreshSite();
  return {};
}

export async function updateLead(id: string, status: string, note: string) {
  await requireOwner();
  await db.lead.update({ where: { id }, data: { status, note: note.slice(0, 4000) } });
  revalidatePath("/admin/leads");
  revalidatePath(`/admin/leads/${id}`);
}

export async function deleteLead(id: string) {
  await requireOwner();
  await db.lead.delete({ where: { id } });
  revalidatePath("/admin/leads");
  redirect("/admin/leads");
}
