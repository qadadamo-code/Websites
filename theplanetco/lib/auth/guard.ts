import { headers } from "next/headers";
import { getSession, type SessionPayload } from "./session";

/**
 * Server-side authorisation for every admin mutation.
 *
 * Middleware redirects signed-out visitors away from admin *pages*, but that is
 * a routing concern, not a security boundary: a server action or route handler
 * can be invoked directly with a crafted request. Every mutation calls
 * `requireOwner()` first, so hiding a button is never what protects the data.
 */

export class AuthError extends Error {
  constructor(message = "You need to sign in again.") {
    super(message);
    this.name = "AuthError";
  }
}

/** The signed-in owner, or throws. */
export async function requireOwner(): Promise<SessionPayload> {
  const session = await getSession();
  if (!session) throw new AuthError();
  if (session.role !== "OWNER") {
    throw new AuthError("Your account cannot make this change.");
  }
  return session;
}

/**
 * Rejects cross-site form posts.
 *
 * Next verifies Origin against Host for Server Actions already; this covers
 * route handlers, which get no such check, and documents the intent in one
 * place. A same-origin request either omits Origin (same-document navigation)
 * or sends one matching Host.
 */
export async function assertSameOrigin(): Promise<void> {
  const h = await headers();
  const origin = h.get("origin");
  if (!origin) return;

  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host) throw new AuthError("Could not verify where this request came from.");

  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new AuthError("Could not verify where this request came from.");
  }
  if (originHost !== host) {
    throw new AuthError("This request came from another site and was blocked.");
  }
}

/** Guard for API route handlers: auth + origin in one call. */
export async function requireOwnerRequest(): Promise<SessionPayload> {
  await assertSameOrigin();
  return requireOwner();
}
