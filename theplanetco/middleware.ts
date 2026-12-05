import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, SESSION_HINT_COOKIE } from "@/lib/auth/cookies";
import { readSessionToken } from "@/lib/auth/session";

/**
 * Gate for the admin area.
 *
 * Runs before any admin page renders, so a signed-out visitor never reaches
 * one. The token is only *verified* here — no database call — because
 * middleware runs on the edge runtime where Prisma cannot. Anything needing the
 * user record re-reads the session inside the route itself.
 *
 * `/admin/login` is excluded, otherwise signing in would redirect to itself.
 */
const REDIRECTS: Record<string, string> = {
  "/start-a-project": "/brief",
  "/blog": "/",
  "/careers": "/contact",
  "/clients": "/work",
};

/**
 * Public site: English at the root, Arabic under /ar. Both are served by
 * app/(site)/[lang]; English paths are rewritten internally to /en/....
 */
function localize(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (pathname === "/en" || pathname.startsWith("/en/")) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.slice(3) || "/";
    return NextResponse.redirect(url, 308);
  }
  const isAr = pathname === "/ar" || pathname.startsWith("/ar/");
  const bare = isAr ? pathname.slice(3) || "/" : pathname;
  const legacy = Object.keys(REDIRECTS).find((k) => bare === k || bare.startsWith(k + "/"));
  if (legacy) {
    const url = request.nextUrl.clone();
    const target = REDIRECTS[legacy];
    url.pathname = isAr ? (target === "/" ? "/ar" : `/ar${target}`) : target;
    return NextResponse.redirect(url, 308);
  }
  if (isAr) return NextResponse.next();
  const url = request.nextUrl.clone();
  url.pathname = `/en${pathname === "/" ? "" : pathname}`;
  url.search = search;
  return NextResponse.rewrite(url);
}

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (!pathname.startsWith("/admin")) return localize(request);

  if (pathname === "/admin/login") {
    // Already signed in? Skip the form.
    const token = request.cookies.get(SESSION_COOKIE)?.value;
    const existing = token ? await readSessionToken(token) : null;
    if (existing?.role === "OWNER") {
      return NextResponse.redirect(new URL("/admin", request.url));
    }
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const session = token ? await readSessionToken(token) : null;

  /* Owner only. There is one account and nothing can create another role, but
     the check is written where the gate is rather than assumed from the way
     accounts happen to be made today. */
  if (!session || session.role !== "OWNER") {
    const login = new URL("/admin/login", request.url);
    // Come back to the page they asked for once signed in.
    if (pathname !== "/admin") login.searchParams.set("next", pathname + search);
    const response = NextResponse.redirect(login);
    // No session, so the navbar must not offer "Admin dashboard".
    response.cookies.delete(SESSION_HINT_COOKIE);
    return response;
  }

  const response = NextResponse.next();

  /* Keep the navbar's hint in step with the real session. It matters for a
     session that predates the hint, or a browser that dropped it: without this
     the menu would keep saying "Owner login" to someone already signed in. */
  if (request.cookies.get(SESSION_HINT_COOKIE)?.value !== "1") {
    response.cookies.set(SESSION_HINT_COOKIE, "1", {
      httpOnly: false,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
    });
  }

  return response;
}

export const config = {
  matcher: ["/((?!api|_next|.*\\..*).*)"],
};
