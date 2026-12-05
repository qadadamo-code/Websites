/**
 * Creates or updates the site owner.
 *
 *   npm run create-owner
 *   npm run create-owner -- you@example.com "Your Name"
 *
 * The password is read from stdin rather than argv, so it never lands in shell
 * history or the process list. Re-running for an existing email resets that
 * user's password, which doubles as the account-recovery path.
 */
// Must come first: sets DATABASE_URL before `lib/db` reads it.
import "./env";
import { createInterface, type Interface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { db } from "../lib/db";
import { hashPassword } from "../lib/auth/password";

/** Readline echoes input by default; muting it hides the password as it is typed. */
function muted(rl: Interface, on: boolean) {
  const target = rl as unknown as { _writeToOutput?: (s: string) => void };
  if (on) target._writeToOutput = () => {};
  else delete target._writeToOutput;
}

async function ask(question: string, secret = false): Promise<string> {
  const rl = createInterface({ input: stdin, output: stdout, terminal: true });
  if (secret) {
    stdout.write(question);
    muted(rl, true);
  }
  const answer = await rl.question(secret ? "" : question);
  if (secret) {
    muted(rl, false);
    stdout.write("\n");
  }
  rl.close();
  return answer.trim();
}

async function main() {
  const [emailArg, nameArg] = process.argv.slice(2);

  const email = (emailArg ?? (await ask("Email: "))).toLowerCase();
  const name = nameArg ?? (await ask("Name: "));
  const password = await ask("Password: ", true);

  if (!email.includes("@")) throw new Error("That does not look like an email address.");
  if (password.length < 12) {
    throw new Error("Use at least 12 characters — this account can edit the whole site.");
  }

  const passwordHash = await hashPassword(password);
  const user = await db.user.upsert({
    where: { email },
    update: { passwordHash, name },
    create: { email, name, passwordHash, role: "OWNER" },
  });

  console.log(`\n✔ Owner account ready: ${user.email}`);
  console.log("  Sign in at /admin/login");
}

main()
  .catch((error) => {
    console.error(`\n✖ ${error instanceof Error ? error.message : error}`);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
