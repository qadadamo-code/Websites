import { cookies, draftMode } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse, type NextRequest } from "next/server";
import { requireOwnerRequest, AuthError } from "@/lib/auth";

/**
 * Turns on preview for the signed-in owner.
 *
 *   /admin/preview?path=/work/some-project
 *
 * Draft mode is a signed, http-only cookie set by Next, so it cannot be forged
 * from the browser, and this route sits behind both the admin middleware and an
 * explicit owner check — an unpublished case study is never one guessed URL
 * away from being public.
 */
export async function GET(request: NextRequest) {
  try {
    await requireOwnerRequest();
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    throw error;
  }

  const path = request.nextUrl.searchParams.get("path") ?? "/";
  /* Only same-site paths. `//evil.com` is a protocol-relative URL, so a leading
     slash alone would still let this route bounce a visitor off the site. */
  if (!path.startsWith("/") || path.startsWith("//")) {
    return NextResponse.json({ error: "Invalid preview path." }, { status: 400 });
  }

  (await draftMode()).enable();

  /* Read by the preview banner, which runs in the browser. Deliberately not
     http-only: it carries no authority, it only says a banner should show. */
  (await cookies()).set("planet_preview", "1", { path: "/", sameSite: "lax" });

  redirect(path);
}
