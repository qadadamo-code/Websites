import "server-only";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireOwner, AuthError, type SessionPayload } from "@/lib/auth";

/**
 * The parts every editor repeats.
 *
 * Seven content types share one shape — owner check, validate, write, note it
 * in the audit trail, refresh the public page. Keeping that here means each
 * module is only the fields that make it different, and a fix to the shared
 * behaviour lands everywhere at once.
 */

export interface FormState {
  error?: string;
  fieldErrors?: Record<string, string>;
  savedAt?: number;
}

export const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const slugField = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "A web address is required.")
  .regex(slugPattern, "Use lowercase letters, numbers and hyphens only.");

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function fieldErrorsFrom(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

/** FormData values are `File | string | null`; everything here wants a string. */
export function str(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

export function bool(formData: FormData, name: string): boolean {
  return formData.get(name) === "on";
}

/** Repeatable single-value rows, posted as `name[0]`, `name[1]`, … */
export function list(formData: FormData, name: string): string[] {
  const items: string[] = [];
  for (let i = 0; formData.has(`${name}[${i}]`); i++) {
    const value = str(formData, `${name}[${i}]`);
    if (value) items.push(value);
  }
  return items;
}

/** Repeatable groups, posted as `name[0][field]`. Blank rows are dropped. */
export function groups(formData: FormData, name: string, fields: string[]) {
  const rows: Record<string, string>[] = [];
  for (let i = 0; formData.has(`${name}[${i}][${fields[0]}]`); i++) {
    const row: Record<string, string> = {};
    let filled = false;
    for (const field of fields) {
      row[field] = str(formData, `${name}[${i}][${field}]`);
      if (row[field]) filled = true;
    }
    if (filled) rows.push(row);
  }
  return rows;
}

/** Wraps a mutation so an expired session reads as a message, not a crash. */
export async function withOwner(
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

export async function recordEdit(
  session: SessionPayload,
  action: string,
  entityType: string,
  entityId: string,
  entityTitle: string,
) {
  await db.auditEntry.create({
    data: { userId: session.userId, action, entityType, entityId, entityTitle },
  });
}

/** Refreshes the cached readers and the pages that show this content. */
export function refresh(tag: string, paths: string[] = []) {
  updateTag(tag);
  for (const path of paths) revalidatePath(path);
}

/** The next position at the end of an ordered list. */
export async function nextOrder(
  model: { findFirst(args: unknown): Promise<{ order: number } | null> },
): Promise<number> {
  const last = await model.findFirst({
    orderBy: { order: "desc" },
    select: { order: true },
  });
  return (last?.order ?? -1) + 1;
}

/** An id posted by the media picker, or null when the field was cleared. */
export function assetId(formData: FormData, name: string): string | null {
  const value = str(formData, name);
  return value || null;
}
