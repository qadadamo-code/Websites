"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireOwner, AuthError } from "@/lib/auth";
import { deleteObject } from "@/lib/media/storage";

/** Media mutations. Every one is owner-only, checked server-side. */

async function withOwner(run: () => Promise<void>): Promise<{ error?: string }> {
  try {
    await requireOwner();
    await run();
    return {};
  } catch (error) {
    if (error instanceof AuthError) return { error: error.message };
    throw error;
  }
}

/** Alt text is what a screen reader says. Empty is valid for decoration. */
export async function updateAsset(id: string, alt: string) {
  return withOwner(async () => {
    await db.mediaAsset.update({ where: { id }, data: { alt: alt.trim() } });
    revalidatePath("/admin/media");
  });
}

export async function archiveAsset(id: string) {
  return withOwner(async () => {
    await db.mediaAsset.update({ where: { id }, data: { archivedAt: new Date() } });
    revalidatePath("/admin/media");
  });
}

export async function restoreAsset(id: string) {
  return withOwner(async () => {
    await db.mediaAsset.update({ where: { id }, data: { archivedAt: null } });
    revalidatePath("/admin/media");
  });
}

/**
 * Permanent delete.
 *
 * Refused while anything still points at the file, because the alternative is
 * a page that silently loses its picture. The count tells you where to look.
 */
export async function deleteAsset(id: string) {
  return withOwner(async () => {
    const asset = await db.mediaAsset.findUniqueOrThrow({
      where: { id },
      include: {
        _count: {
          select: {
            projectCovers: true,
            projectHeroes: true,
            projectImages: true,
            postCovers: true,
            serviceImages: true,
            clientLogos: true,
            clientCovers: true,
            teamPhotos: true,
            showreelPosters: true,
            showreelVideos: true,
          },
        },
      },
    });

    const uses = Object.values(asset._count).reduce((total, n) => total + n, 0);
    if (uses > 0) {
      throw new AuthError(
        `This file is used in ${uses} place${uses === 1 ? "" : "s"}. Replace it there first.`,
      );
    }
    if (!asset.archivedAt) {
      throw new AuthError("Archive this file before deleting it.");
    }

    await db.mediaAsset.delete({ where: { id } });
    // The record is gone either way; a stubborn file is the lesser problem.
    await deleteObject(asset.key).catch(() => {});
    revalidatePath("/admin/media");
  });
}
