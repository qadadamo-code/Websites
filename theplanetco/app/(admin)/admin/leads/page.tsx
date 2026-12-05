import Link from "next/link";
import { db } from "@/lib/db";

export const metadata = { title: "Leads" };
export const dynamic = "force-dynamic";

const STATUS: Record<string, string> = { NEW: "bg-amber-100 text-amber-800", CONTACTED: "bg-sky-100 text-sky-800", WON: "bg-teal-100 text-teal-800", LOST: "bg-slate-100 text-slate-500" };

export default async function Leads({ searchParams }: { searchParams: Promise<{ k?: string; s?: string }> }) {
  const { k, s } = await searchParams;
  const where = { ...(k ? { kind: k } : {}), ...(s ? { status: s } : {}) };
  const [leads, total, byKind] = await Promise.all([
    db.lead.findMany({ where, orderBy: { createdAt: "desc" }, take: 200 }),
    db.lead.count(),
    db.lead.groupBy({ by: ["status"], _count: true }),
  ]);
  const counts = Object.fromEntries(byKind.map((b) => [b.status, b._count]));
  const chip = (label: string, q: string, active: boolean) => (
    <Link href={`/admin/leads${q}`} className={`rounded-full border px-3 py-1 text-xs font-medium ${active ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 text-slate-600 hover:border-slate-500"}`}>{label}</Link>
  );
  return (
    <div className="pb-16">
      <h1 className="text-2xl font-semibold text-slate-900">Leads inbox</h1>
      <p className="mt-1 text-sm text-slate-500">{total} total · {counts.NEW ?? 0} new · {counts.WON ?? 0} won</p>
      <div className="mt-5 flex flex-wrap gap-2">
        {chip("All", "", !k && !s)}
        {chip("Quotes", "?k=quote", k === "quote")}
        {chip("Briefs", "?k=brief", k === "brief")}
        {chip("Contact", "?k=contact", k === "contact")}
        <span className="mx-2 w-px bg-slate-200" />
        {["NEW", "CONTACTED", "WON", "LOST"].map((x) => chip(x.toLowerCase(), `?s=${x}`, s === x))}
      </div>
      {leads.length === 0 ? (
        <p className="mt-10 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">No leads yet. Quote requests, briefs and messages from the website land here.</p>
      ) : (
        <ul className="mt-6 divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {leads.map((l) => (
            <li key={l.id}>
              <Link href={`/admin/leads/${l.id}`} className="flex items-center gap-4 px-4 py-3 hover:bg-slate-50">
                <span className="w-16 rounded-md bg-slate-100 px-2 py-1 text-center text-[11px] font-semibold uppercase text-slate-500">{l.kind}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-slate-900">{l.name} {l.company && <span className="font-normal text-slate-500">· {l.company}</span>}</p>
                  <p className="truncate text-xs text-slate-400">{l.email} {l.phone && `· ${l.phone}`}</p>
                </div>
                <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${STATUS[l.status] ?? ""}`}>{l.status.toLowerCase()}</span>
                <span className="w-32 text-end text-xs text-slate-400">{l.createdAt.toLocaleString("en-GB", { timeZone: "Africa/Cairo", dateStyle: "medium", timeStyle: "short" })}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
