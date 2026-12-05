import Link from "next/link";
import { db } from "@/lib/db";
import { Card, PageHeader } from "@/components/admin/ui";

export const metadata = { title: "Pages" };
export const dynamic = "force-dynamic";

/** The public pages, and what each is built from. */
export default async function PagesIndex() {
  const pages = await db.page.findMany({
    orderBy: { slug: "asc" },
    include: { sections: { orderBy: { order: "asc" }, select: { label: true, visible: true } } },
  });

  return (
    <div className="pb-16">
      <PageHeader
        title="Pages"
        description="Each page is built from sections. Open one to edit its wording and pictures, reorder it, or hide a section."
      />

      <ul className="grid gap-3 sm:grid-cols-2">
        {pages.map((page) => {
          const hidden = page.sections.filter((section) => !section.visible).length;
          return (
            <li key={page.id}>
              <Card className="h-full p-4 transition-colors hover:border-slate-300">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link
                      href={`/admin/pages/${page.slug}`}
                      className="text-sm font-semibold text-slate-900 hover:underline"
                    >
                      {page.title}
                    </Link>
                    <p className="mt-0.5 text-xs text-slate-500">
                      /{page.slug === "home" ? "" : page.slug}
                    </p>
                  </div>
                  <Link
                    href={page.slug === "home" ? "/" : `/${page.slug}`}
                    target="_blank"
                    className="shrink-0 text-xs font-medium text-sky-700 hover:underline"
                  >
                    View ↗
                  </Link>
                </div>

                <p className="mt-3 text-xs text-slate-500">
                  {page.sections.length} section{page.sections.length === 1 ? "" : "s"}
                  {hidden > 0 ? ` · ${hidden} hidden` : ""}
                </p>
                <p className="mt-1 truncate text-xs text-slate-400">
                  {page.sections.map((section) => section.label).join(" · ")}
                </p>
              </Card>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
