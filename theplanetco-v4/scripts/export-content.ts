/**
 * Exports the website's CMS content to a single JSON file.
 *
 *   npm run content:export
 *
 * Everything the site displays, and nothing that identifies or authenticates
 * anyone — see `content-tables.ts` for what is left out and why. The result is
 * safe to commit and safe to send to another developer.
 *
 * Restore it into an empty database with `npm run content:restore`.
 */
import "./env";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { db } from "../lib/db";
import { CONTENT_TABLES } from "./content-tables";

const OUT = path.join(process.cwd(), "database", "content-export.json");

type Delegate = { findMany(args?: unknown): Promise<unknown[]> };

async function main() {
  const client = db as unknown as Record<string, Delegate>;
  const tables: { table: string; rows: unknown[] }[] = [];

  for (const table of CONTENT_TABLES) {
    const rows = await client[table].findMany();
    tables.push({ table, rows });
    console.log(`  ${String(rows.length).padStart(4)}  ${table}`);
  }

  mkdirSync(path.dirname(OUT), { recursive: true });
  writeFileSync(
    OUT,
    JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        note: "Website content only. No users, sessions, login attempts or audit history.",
        tables,
      },
      null,
      2,
    ),
  );

  const total = tables.reduce((sum, entry) => sum + entry.rows.length, 0);
  console.log(`\n✔ ${total} rows written to ${path.relative(process.cwd(), OUT)}`);
  process.exit(0);
}

main().catch((error) => {
  console.error(`\n✖ ${error instanceof Error ? error.message : error}`);
  process.exit(1);
});
