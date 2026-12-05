import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getCollectionDef } from "@/lib/cms/schema";
import { DEFAULTS } from "@/lib/cms/defaults";
import { importDefaults, moveEntry, toggleStatus } from "../actions";

export const dynamic = "force-dynamic";

function titleOf(data: Record<string, unknown>, key: string) {
  const v = data[key];
  if (v && typeof v === "object") return `${(v as { en?: string }).en ?? ""}  ·  ${(v as { ar?: string }).ar ?? ""}`;
  return String(v ?? "");
}

export default async function CollectionPage({ params }: { params: Promise<{ collection: string }> }) {
  const { collection } = await params;
  const def = getCollectionDef(collection);
  if (!def) notFound();
  const rows = await db.cmsEntry.findMany({ where: { collection }, orderBy: [{ order: "asc" }, { createdAt: "asc" }] });
  const defaults = DEFAULTS[collection] ?? [];

  return (
    <div className="pb-16">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href="/admin/content" className="text-sm text-slate-500 hover:text-slate-900">← Website content</Link>
          <h1 className="mt-2 text-2xl font-semibold text-slate-900">{def.label} <span className="text-lg font-normal text-slate-400">{def.labelAr}</span></h1>
          <p className="mt-1 text-sm text-slate-500">{def.description}</p>
        </div>
        {rows.length > 0 && (
          <Link href={`/admin/content/${collection}/new`} className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white shadow hover:bg-teal-800">+ Add new</Link>
        )}
      </div>

      {rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <p className="font-medium text-slate-800">The site is showing {defaults.length} built-in items for this section.</p>
          <p className="mt-1 text-sm text-slate-500">Import them once to start editing, reordering, hiding or adding items.</p>
          <form action={importDefaults.bind(null, collection)} className="mt-5">
            <button className="rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white shadow hover:bg-teal-800">Import {defaults.length} items and edit</button>
          </form>
        </div>
      ) : (
        <ul className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {rows.map((r, i) => {
            const data = r.data as Record<string, unknown>;
            const img = def.imageField ? String(data[def.imageField] ?? "") : "";
            return (
              <li key={r.id} className="flex items-center gap-4 px-4 py-3">
                <span className="w-6 text-center text-xs text-slate-400">{i + 1}</span>
                {def.imageField && (
                  <div className={`h-12 w-16 shrink-0 overflow-hidden rounded-md border border-slate-200 ${collection === "clients" ? "bg-slate-800" : "bg-slate-100"}`}>
                    {img && (/\.mp4/i.test(img) ? null : <img src={img} alt="" className={`h-full w-full ${collection === "clients" ? "object-contain p-1" : "object-cover"}`} />)}
                  </div>
                )}
                <Link href={`/admin/content/${collection}/${r.id}`} className="min-w-0 flex-1">
                  <p className="truncate font-medium text-slate-900">{titleOf(data, def.titleField) || r.slug}</p>
                  <p className="truncate text-xs text-slate-400">{r.slug}</p>
                </Link>
                <form action={toggleStatus.bind(null, collection, r.id)}>
                  <button className={`rounded-full px-2.5 py-1 text-xs font-medium ${r.status === "PUBLISHED" ? "bg-teal-50 text-teal-700" : "bg-slate-100 text-slate-500"}`}>{r.status === "PUBLISHED" ? "Live" : "Hidden"}</button>
                </form>
                <div className="flex gap-1">
                  <form action={moveEntry.bind(null, collection, r.id, -1)}><button disabled={i === 0} className="rounded px-2 py-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30">↑</button></form>
                  <form action={moveEntry.bind(null, collection, r.id, 1)}><button disabled={i === rows.length - 1} className="rounded px-2 py-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30">↓</button></form>
                </div>
                <Link href={`/admin/content/${collection}/${r.id}`} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">Edit</Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
