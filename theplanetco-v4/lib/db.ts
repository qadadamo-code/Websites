import { PrismaClient } from "@/lib/generated/prisma";
import { PrismaPg } from "@prisma/adapter-pg";

/**
 * Prisma client.
 *
 * Prisma 7 takes the connection through a driver adapter rather than reading
 * `url` from the schema, so the provider lives entirely in `DATABASE_URL`.
 *
 * Two things this file has to get right:
 *
 *  · **Lazy.** The client is built on first use, not at import. Next collects
 *    page data at build time by importing modules, so constructing eagerly made
 *    `next build` fail on any machine without a live database — including CI
 *    and the Docker image build. Importing this module now costs nothing.
 *
 *  · **Cached on `globalThis`.** The dev server re-evaluates modules on every
 *    edit; without the cache each hot reload opens another pool until Postgres
 *    refuses connections.
 */

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not set. Copy .env.example to .env.local and point it at a Postgres database.",
    );
  }
  /* PGlite is a single-threaded WebAssembly build, so a large pool buys
     nothing and starves the command-line scripts that need to connect at the
     same time. A small pool keeps the dashboard's parallel counts working
     while leaving room for `create-owner` and migrations to get in. Hosted
     Postgres keeps the driver's default pool. */
  const local = process.env.LOCAL_DB === "1";

  const client = new PrismaClient({
    adapter: new PrismaPg({
      connectionString,
      ...(local ? { max: 3 } : {}),
    }),
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });
  if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = client;
  return client;
}

/**
 * Proxy so `db.project.findMany()` builds the client on first property access.
 * Callers see a normal PrismaClient.
 */
export const db: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, property, receiver) {
    const client = globalForPrisma.prisma ?? createClient();
    const value = Reflect.get(client, property, receiver);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
