"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import {
  RATE_LIMIT_MESSAGE,
  clearAttempts,
  endSession,
  isRateLimited,
  recordFailure,
  startSession,
  verifyPassword,
} from "@/lib/auth";

const credentials = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
  /* `FormData.get` returns null for an absent field, and `.optional()` only
     accepts undefined — so without `nullish` every sign-in that had no `next`
     param failed validation before it reached the password check. */
  next: z.string().nullish(),
});

export interface LoginState {
  error?: string;
}

export async function signIn(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = credentials.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    next: formData.get("next"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  }
  const { email, password, next } = parsed.data;

  const ip =
    (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const keys = [`email:${email}`, `ip:${ip}`];

  /* Everything below needs the database. Without a readable message here the
     first thing an admin ever sees is a raw stack trace — a missing
     DATABASE_URL is by far the most likely reason sign-in fails on a fresh
     install. */
  let user;
  try {
    if (await isRateLimited(keys)) return { error: RATE_LIMIT_MESSAGE };
    user = await db.user.findUnique({ where: { email } });
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    if (detail.includes("DATABASE_URL")) {
      return {
        error:
          "The site is not connected to a database yet. Set DATABASE_URL in .env.local, then run: npm run db:deploy",
      };
    }
    console.error("[admin] sign-in database error:", detail);
    return { error: "Could not reach the database. Check DATABASE_URL and that the server is running." };
  }

  /* Verify against a dummy hash when the user does not exist, so a missing
     account takes the same time as a wrong password and cannot be detected by
     timing. The message is identical for both, for the same reason. */
  const hash = user?.passwordHash ?? "scrypt$00$00";
  const ok = await verifyPassword(password, hash);

  if (!user || !ok) {
    await recordFailure(keys);
    return { error: "Email or password is incorrect." };
  }

  /* Owner only. A non-owner account cannot be created today, so this can only
     ever fire on a database someone edited by hand — which is exactly when it
     should. Counted as a failure so it cannot be used to enumerate accounts. */
  if (user.role !== "OWNER") {
    await recordFailure(keys);
    return { error: "Email or password is incorrect." };
  }

  await clearAttempts(keys);
  // Best-effort: a failed timestamp write must not block a valid sign-in.
  await db.user
    .update({ where: { id: user.id }, data: { lastLoginAt: new Date() } })
    .catch(() => {});
  await startSession({
    userId: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  });

  // Only ever redirect within the admin area — `next` comes from the URL.
  const target = next && next.startsWith("/admin") ? next : "/admin";
  redirect(target);
}

/**
 * Signs out and returns somewhere sensible.
 *
 * The admin sidebar posts no target and lands back on the login screen; the
 * public navbar posts the page the owner was reading, so logging out there
 * leaves them on the site rather than staring at a login form. The target is
 * only ever a path on this site.
 */
export async function signOut(formData?: FormData) {
  await endSession();

  const requested = formData?.get("redirectTo");
  const target =
    typeof requested === "string" && requested.startsWith("/") && !requested.startsWith("//")
      ? requested
      : "/admin/login";

  redirect(target);
}
