import { cookies, draftMode } from "next/headers";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";

/**
 * Leaves preview.
 *
 * Public on purpose: turning preview *off* affects nothing but the caller's own
 * browser, and someone who ends up stuck seeing drafts should always be able to
 * get out — including after their admin session has expired.
 */
export async function GET(request: NextRequest) {
  (await draftMode()).disable();
  (await cookies()).delete("planet_preview");

  const path = request.nextUrl.searchParams.get("path") ?? "/";
  redirect(path.startsWith("/") && !path.startsWith("//") ? path : "/");
}
