import { db } from "@/lib/db";

/**
 * Brute-force protection for sign-in.
 *
 * Failed attempts are recorded per key (email and IP are both tracked) and the
 * account locks once too many land inside the window. Attempts live in Postgres
 * rather than memory because serverless instances do not share memory — an
 * in-process counter would reset on every cold start and protect nothing.
 */

const MAX_ATTEMPTS = 8;
const WINDOW_MINUTES = 15;

function windowStart() {
  return new Date(Date.now() - WINDOW_MINUTES * 60_000);
}

export async function isRateLimited(keys: string[]): Promise<boolean> {
  const count = await db.loginAttempt.count({
    where: { key: { in: keys }, createdAt: { gte: windowStart() } },
  });
  return count >= MAX_ATTEMPTS;
}

export async function recordFailure(keys: string[]) {
  await db.loginAttempt.createMany({
    data: keys.map((key) => ({ key })),
  });
}

/** Clears the counter after a correct password, and prunes expired rows. */
export async function clearAttempts(keys: string[]) {
  await db.loginAttempt.deleteMany({
    where: { OR: [{ key: { in: keys } }, { createdAt: { lt: windowStart() } }] },
  });
}

export const RATE_LIMIT_MESSAGE =
  `Too many sign-in attempts. Wait ${WINDOW_MINUTES} minutes and try again.`;
