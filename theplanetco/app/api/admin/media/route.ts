import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireOwnerRequest, AuthError } from "@/lib/auth";
import { buildKey, putObject, deleteObject } from "@/lib/media/storage";
import { readDimensions } from "@/lib/media/dimensions";

/**
 * Uploads.
 *
 * Owner-only, and checked here rather than relying on the admin middleware:
 * a route handler is reachable by anyone who knows the path, so the guard has
 * to live in the handler itself.
 *
 * What is accepted is an allow-list, not a block-list. A block-list of
 * dangerous types is a losing game — anything not named below is refused.
 */

/* SVG is deliberately absent: it is a document that can carry script, served
   from this site's own origin. Nothing on the site needs uploaded SVG. */
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"];
const VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime"];
const ACCEPTED = [...IMAGE_TYPES, ...VIDEO_TYPES];

/** Generous for video, still small enough that a mistake cannot fill a disk. */
const MAX_BYTES = 200 * 1024 * 1024;

export async function POST(request: NextRequest) {
  try {
    await requireOwnerRequest();
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    throw error;
  }

  const form = await request.formData();
  const file = form.get("file");
  const alt = typeof form.get("alt") === "string" ? (form.get("alt") as string) : "";

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file was received." }, { status: 400 });
  }
  if (!ACCEPTED.includes(file.type)) {
    return NextResponse.json(
      { error: `${file.type || "That file type"} cannot be uploaded. Use an image or a video.` },
      { status: 415 },
    );
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: `That file is ${(file.size / 1024 / 1024).toFixed(0)}MB. The limit is 200MB.` },
      { status: 413 },
    );
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const key = buildKey(file.name);

  let stored;
  try {
    stored = await putObject(key, bytes, file.type);
  } catch (error) {
    console.error("[admin] upload failed:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "The file could not be stored." },
      { status: 502 },
    );
  }

  const size = readDimensions(bytes);

  try {
    const asset = await db.mediaAsset.create({
      data: {
        key: stored.key,
        url: stored.url,
        filename: file.name,
        mimeType: file.type,
        bytes: file.size,
        width: size?.width ?? null,
        height: size?.height ?? null,
        alt,
      },
    });
    return NextResponse.json({ asset });
  } catch (error) {
    /* The file is already stored; without this the bucket slowly fills with
       objects no record points at. */
    await deleteObject(stored.key);
    console.error("[admin] recording upload failed:", error);
    return NextResponse.json({ error: "The upload could not be saved." }, { status: 500 });
  }
}
