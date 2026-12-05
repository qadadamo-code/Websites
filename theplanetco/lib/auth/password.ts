import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCb) as (
  password: string,
  salt: Buffer,
  keylen: number,
) => Promise<Buffer>;

/**
 * Password hashing on Node's built-in scrypt.
 *
 * scrypt is memory-hard and ships with Node, so there is no native dependency
 * to rebuild per platform — which matters because this has to run on whatever
 * host the site lands on. Format is `scrypt$<saltHex>$<keyHex>`, self-describing
 * so a future algorithm change can be detected and rehashed on next login.
 */

const KEYLEN = 64;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, KEYLEN);
  return `scrypt$${salt.toString("hex")}$${key.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, saltHex, keyHex] = stored.split("$");
  if (scheme !== "scrypt" || !saltHex || !keyHex) return false;

  const key = await scrypt(password, Buffer.from(saltHex, "hex"), KEYLEN);
  const expected = Buffer.from(keyHex, "hex");
  // Length check first: timingSafeEqual throws on a mismatch rather than
  // returning false.
  if (key.length !== expected.length) return false;
  return timingSafeEqual(key, expected);
}
