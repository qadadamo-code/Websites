import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getCollectionDef } from "@/lib/cms/schema";
import { CmsForm } from "@/components/admin/cms-form";
import { deleteEntry, saveEntry } from "../../actions";

export const dynamic = "force-dynamic";

const PREVIEW: Record<string, (slug: string) => string> = {
  projects: (s) => `/work/${s}`,
  capabilities: (s) => `/services/${s}`,
  systems: () => "/systems",
  team: () => "/team",
  websites: () => "/work?d=web",
  clients: () => "/about",
  clips: () => "/work?d=film",
};

export default async function EditEntry({ params }: { params: Promise<{ collection: string; id: string }> }) {
  const { collection, id } = await params;
  const def = getCollectionDef(collection);
  if (!def) notFound();
  const row = id === "new" ? null : await db.cmsEntry.findUnique({ where: { id } });
  if (id !== "new" && !row) notFound();
  const initial = row ? { ...(row.data as object), slug: row.slug } : {};
  const save = saveEntry.bind(null, collection, id);
  return (
    <div className="pb-16">
      <h1 className="mb-2 text-2xl font-semibold text-slate-900">{row ? `Edit — ${row.slug}` : `New — ${def.label}`}</h1>
      <CmsForm
        fields={def.fields}
        initial={initial}
        save={save}
        status={(row?.status as "PUBLISHED" | "DRAFT") ?? "PUBLISHED"}
        backHref={`/admin/content/${collection}`}
        previewHref={row && PREVIEW[collection] ? PREVIEW[collection](row.slug) : undefined}
        onDelete={
          row ? (
            <form action={deleteEntry.bind(null, collection, row.id)}>
              <button className="rounded-lg border border-red-200 px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-50">Delete this item</button>
            </form>
          ) : null
        }
      />
    </div>
  );
}
