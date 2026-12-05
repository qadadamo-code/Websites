import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { deleteLead, updateLead } from "../../content/actions";

export const dynamic = "force-dynamic";

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const l = await db.lead.findUnique({ where: { id } });
  if (!l) notFound();
  const data = l.data as Record<string, unknown>;
  const update = async (fd: FormData) => {
    "use server";
    await updateLead(id, String(fd.get("status") || "NEW"), String(fd.get("note") || ""));
  };
  const wa = l.phone.replace(/[^\d]/g, "");
  return (
    <div className="max-w-4xl pb-16">
      <Link href="/admin/leads" className="text-sm text-slate-500 hover:text-slate-900">← Leads</Link>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{l.kind} · {l.createdAt.toLocaleString("en-GB", { timeZone: "Africa/Cairo" })}</p>
          <h1 className="mt-1 text-2xl font-semibold text-slate-900">{l.name}</h1>
          <p className="text-slate-500">{l.company}</p>
        </div>
        <div className="flex gap-2">
          <a href={`mailto:${l.email}`} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Email</a>
          {wa && <a href={`https://wa.me/${wa}`} target="_blank" className="rounded-lg bg-teal-700 px-3 py-2 text-sm font-semibold text-white hover:bg-teal-800">WhatsApp</a>}
        </div>
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <dl className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white shadow-sm lg:col-span-2">
          {[["Email", l.email], ["Phone", l.phone], ...Object.entries(data).map(([k, v]) => [k, Array.isArray(v) ? v.join(", ") : String(v ?? "")])].map(([k, v]) => (
            <div key={k} className="grid grid-cols-3 gap-3 px-4 py-3 text-sm">
              <dt className="font-medium capitalize text-slate-500">{k.replace(/([A-Z])/g, " $1")}</dt>
              <dd className="col-span-2 whitespace-pre-wrap text-slate-900">{v || "—"}</dd>
            </div>
          ))}
        </dl>
        <div className="space-y-4">
          <form action={update} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <label className="block text-sm font-medium text-slate-700">Status
              <select name="status" defaultValue={l.status} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 text-sm">
                <option value="NEW">New</option><option value="CONTACTED">Contacted</option><option value="WON">Won</option><option value="LOST">Lost</option>
              </select>
            </label>
            <label className="block text-sm font-medium text-slate-700">Internal note
              <textarea name="note" defaultValue={l.note} rows={5} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 text-sm" />
            </label>
            <button className="w-full rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white">Save</button>
          </form>
          <form action={deleteLead.bind(null, l.id)}>
            <button className="w-full rounded-lg border border-red-200 px-3 py-2 text-sm text-red-600 hover:bg-red-50">Delete lead</button>
          </form>
        </div>
      </div>
    </div>
  );
}
