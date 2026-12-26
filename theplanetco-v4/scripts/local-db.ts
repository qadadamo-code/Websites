/**
 * Local database, no install required.
 *
 *   npm run db:local
 *
 * Runs PGlite — real PostgreSQL compiled to WebAssembly — and exposes it on the
 * normal Postgres wire protocol, so Prisma, `psql` and anything else connect to
 * it exactly as they would to a server. Nothing to install, no Docker, no
 * account, and the data persists in `.pglite/` between runs.
 *
 * This is for local editing only. For anything public, point `DATABASE_URL` at
 * a hosted Postgres (Neon, Supabase, Railway…) — the schema and every query are
 * identical, so nothing else changes.
 */
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { mkdirSync } from "node:fs";
import path from "node:path";

const DATA_DIR = path.join(process.cwd(), ".pglite");
const PORT = Number(process.env.LOCAL_DB_PORT ?? 55432);

async function main() {
  mkdirSync(DATA_DIR, { recursive: true });

  const db = await PGlite.create({ dataDir: DATA_DIR });
  /* PGlite's socket server accepts a single connection by default, which means
     the dev server holds it and every command-line script — `create-owner`,
     migrations, the import — fails with "server has closed the connection".
     PGlite is single-threaded, so these queue rather than run in parallel; the
     point is only that a second client can connect at all. */
  const server = new PGLiteSocketServer({
    db,
    port: PORT,
    host: "127.0.0.1",
    maxConnections: 10,
  });
  await server.start();

  const url = `postgresql://postgres:postgres@127.0.0.1:${PORT}/postgres`;
  console.log("\nLocal Postgres is running.\n");
  console.log(`  DATABASE_URL="${url}"\n`);
  console.log(`  data:  ${DATA_DIR}`);
  console.log("  stop:  Ctrl-C   (data is kept)\n");
  console.log("Other commands can connect while the dev server is running.\n");
  console.log("Leave this running in its own terminal.\n");

  const shutdown = async () => {
    console.log("\nStopping…");
    await server.stop();
    await db.close();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((error) => {
  console.error(`\n✖ ${error instanceof Error ? error.message : error}`);
  process.exit(1);
});
