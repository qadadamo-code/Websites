import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { SESSION_COOKIE, SESSION_HINT_COOKIE } from "./cookies";

/**
 * Admin sessions.
 *
 * A signed JWT in an httpOnly cookie. No session table: with a single-digit
 * number of admins, a stateless token avoids a database round trip on every
 * request, and the seven-day expiry bounds the damage from a leaked cookie.
 *
 * The cookie is never readable from JavaScript, is `sameSite: lax` so it
 * survives a normal top-level navigation but not a cross-site POST, and is
 * `secure` outside development.
 */

export { SESSION_COOKIE, SESSION_HINT_COOKIE };

const MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

export interface SessionPayload {
  userId: string;
  email: string;
  name: string;
  role: string;
}

function secret(): Uint8Array {
  const value = process.env.AUTH_SECRET;
  if (!value || value.length < 32) {
    throw new Error(
      "AUTH_SECRET must be set to a random string of at least 32 characters. Generate one with: openssl rand -base64 32",
    );
  }
  return new TextEncoder().encode(value);
}

export async function createSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE_SECONDS}s`)
    .sign(secret());
}

export async function readSessionToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, secret());
    const { userId, email, name, role } = payload as unknown as SessionPayload;
    if (!userId || !email) return null;
    return { userId, email, name, role };
  } catch {
    // Expired, tampered with, or signed by an older AUTH_SECRET.
    return null;
  }
}

export async function startSession(payload: SessionPayload) {
  const token = await createSessionToken(payload);
  const jar = await cookies();

  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });

  // Readable by the navbar. Same lifetime, so it disappears with the session.
  jar.set(SESSION_HINT_COOKIE, "1", {
    httpOnly: false,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

export async function endSession() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  jar.delete(SESSION_HINT_COOKIE);
}

/** The signed-in admin, or null. Safe to call from any server component. */
export async function getSession(): Promise<SessionPayload | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? readSessionToken(token) : null;
}
