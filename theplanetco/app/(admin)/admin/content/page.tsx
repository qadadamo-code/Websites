import Link from "next/link";
import { db } from "@/lib/db";
import { COLLECTIONS } from "@/lib/cms/schema";
import { DEFAULTS } from "@/lib/cms/defaults";

export const metadata = { title: "Website content" };
export const dynamic = "force-dynamic";

export default async function ContentHome() {
  const counts = await db.cmsEntry.groupBy({ by: ["collection"], _count: true }).catch(() => [] as { collection: string; _count: number }[]);
  const map = new Map(counts.map((c) => [c.collection, c._count]));
  const newLeads = await db.lead.count({ where: { status: "NEW" } }).catch(() => 0);
  return (
    <div className="pb-16">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold text-slate-900">Website content</h1>
        <p className="mt-1 text-sm text-slate-500">Everything on theplanetco.com — in English and Arabic — is edited here. Changes go live within a minute.</p>
      </header>
      <div className="mb-6 grid gap-3 sm:grid-cols-2">
        <Link href="/admin/site" className="rounded-2xl border border-teal-200 bg-gradient-to-br from-teal-50 to-white p-5 shadow-sm hover:border-teal-400">
          <p className="text-sm font-semibold text-teal-800">Site settings</p>
          <p className="mt-1 text-sm text-slate-600">Hero text, numbers, manifesto, contact details, socials, showreel, SEO.</p>
        </Link>
        <Link href="/admin/leads" className="rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 to-white p-5 shadow-sm hover:border-amber-400">
          <p className="text-sm font-semibold text-amber-800">Leads inbox {newLeads > 0 && <span className="ms-2 rounded-full bg-amber-500 px-2 py-0.5 text-xs text-white">{newLeads} new</span>}</p>
          <p className="mt-1 text-sm text-slate-600">Quote requests, briefs and contact messages from the website.</p>
        </Link>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {COLLECTIONS.map((c) => {
          const n = map.get(c.name) ?? 0;
          return (
            <li key={c.name}>
              <Link href={`/admin/content/${c.name}`} className="block rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-slate-400">
                <div className="flex items-baseline justify-between">
                  <p className="font-semibold text-slate-900">{c.label}</p>
                  <p className="text-sm text-slate-400" dir="rtl">{c.labelAr}</p>
                </div>
                <p className="mt-1 text-sm text-slate-500">{c.description}</p>
                <p className="mt-3 text-xs font-medium text-slate-400">{n > 0 ? `${n} items in database` : `${DEFAULTS[c.name]?.length ?? 0} built-in items (not imported yet)`}</p>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
