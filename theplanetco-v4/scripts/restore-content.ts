/**
 * Loads a content export into the database.
 *
 *   npm run content:restore
 *
 * Rows are written in dependency order and skipped when a row with the same id
 * already exists, so running it twice is safe and it will not overwrite edits
 * made since the export. Use it once, on a freshly migrated database.
 *
 * The alternative, `npm run content:import`, rebuilds the same content from the
 * files in /content — use that if there is no export to hand.
 */
import "./env";
import { readFileSync } from "node:fs";
import path from "node:path";
import { db } from "../lib/db";
import { CONTENT_TABLES, type ContentTable } from "./content-tables";

const FILE = process.env.CONTENT_FILE
  ? path.resolve(process.env.CONTENT_FILE)
  : path.join(process.cwd(), "database", "content-export.json");

type Delegate = {
  findUnique(args: unknown): Promise<unknown | null>;
  create(args: unknown): Promise<unknown>;
};

/** Dates arrive as ISO strings; Prisma wants Date objects back. */
function reviveDates(row: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    out[key] =
      typeof value === "string" && /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(value)
        ? new Date(value)
        : value;
  }
  return out;
}

/** These have no `id`; their identity is the pair of foreign keys. */
const COMPOSITE_KEYS: Partial<Record<ContentTable, (row: Record<string, unknown>) => unknown>> = {
  projectService: (row) => ({
    projectId_serviceId: { projectId: row.projectId, serviceId: row.serviceId },
  }),
};

async function main() {
  let file;
  try {
    file = JSON.parse(readFileSync(FILE, "utf8"));
  } catch {
    throw new Error(
      `No export found at ${path.relative(process.cwd(), FILE)}. ` +
        "Run `npm run content:import` instead to build the content from /content.",
    );
  }

  const client = db as unknown as Record<string, Delegate>;
  const byTable = new Map<string, Record<string, unknown>[]>(
    (file.tables ?? []).map((entry: { table: string; rows: Record<string, unknown>[] }) => [
      entry.table,
      entry.rows,
    ]),
  );

  let written = 0;
  let skipped = 0;

  for (const table of CONTENT_TABLES) {
    const rows = byTable.get(table) ?? [];
    for (const raw of rows) {
      const row = reviveDates(raw);
      const where = COMPOSITE_KEYS[table]?.(row) ?? { id: row.id };
      if (await client[table].findUnique({ where })) {
        skipped++;
        continue;
      }
      await client[table].create({ data: row });
      written++;
    }
    if (rows.length > 0) console.log(`  ${String(rows.length).padStart(4)}  ${table}`);
  }

  console.log(`\n✔ ${written} rows written, ${skipped} already present.`);
  console.log("  Create the owner account next:  npm run create-owner");
  process.exit(0);
}

main().catch((error) => {
  console.error(`\n✖ ${error instanceof Error ? error.message : error}`);
  process.exit(1);
});
