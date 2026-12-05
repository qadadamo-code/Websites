/**
 * Loads environment variables for standalone scripts.
 *
 * Next loads `.env.local` itself and the Prisma CLI is configured in
 * `prisma.config.ts`, but a script run through `tsx` gets neither — so
 * importing this first is what makes `DATABASE_URL` visible to them.
 *
 * Must be imported before anything that reads `process.env` at module scope.
 */
import { config } from "dotenv";

config({ path: ".env.local" });
config({ path: ".env" });
