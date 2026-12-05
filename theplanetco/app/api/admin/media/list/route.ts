import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireOwnerRequest, AuthError } from "@/lib/auth";

/** The media library, for the picker. Owner-only, like everything under /api/admin. */
export async function GET(request: NextRequest) {
  try {
    await requireOwnerRequest();
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    throw error;
  }

  const kind = request.nextUrl.searchParams.get("kind");
  const mime =
    kind === "image"
      ? { startsWith: "image/" }
      : kind === "video"
        ? { startsWith: "video/" }
        : undefined;

  const assets = await db.mediaAsset.findMany({
    where: { archivedAt: null, ...(mime ? { mimeType: mime } : {}) },
    orderBy: { createdAt: "desc" },
    take: 300,
    select: {
      id: true, url: true, filename: true, mimeType: true,
      bytes: true, width: true, height: true, alt: true,
    },
  });

  return NextResponse.json({ assets });
}
