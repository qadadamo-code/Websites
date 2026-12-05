import path from "node:path";
import { config as loadEnv } from "dotenv";
import { defineConfig } from "prisma/config";

/* Next reads `.env.local`; dotenv defaults to `.env`. Load both, local first,
   so the CLI and the running app always agree on which database they mean. */
loadEnv({ path: ".env.local" });
loadEnv({ path: ".env" });

/**
 * Prisma 7 moved the connection URL out of `schema.prisma`. Migrations read it
 * from here; the runtime client gets it through the pg adapter in `lib/db.ts`.
 *
 * `DATABASE_URL` is the only provider coupling — Neon, Supabase, Vercel
 * Postgres, Railway or a local server all work unchanged.
 */
export default defineConfig({
  schema: path.join("prisma", "schema.prisma"),
  migrations: {
    path: path.join("prisma", "migrations"),
  },
  datasource: {
    url: process.env.DATABASE_URL ?? "",
  },
});
