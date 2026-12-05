import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/admin/ui";
import { availableFor, specFor } from "@/lib/content/section-registry";
import { SectionList, type SectionRow } from "./section-list";
import { AddSection } from "./add-section";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const page = await db.page.findUnique({ where: { slug }, select: { title: true } });
  return { title: page?.title ?? "Page" };
}

export default async function EditPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const page = await db.page.findUnique({
    where: { slug },
    include: { sections: { orderBy: { order: "asc" } } },
  });
  if (!page) notFound();

  const rows: SectionRow[] = page.sections.map((section) => {
    const spec = specFor(page.slug, section.key);
    return {
      id: section.id,
      key: section.key,
      label: spec?.label ?? section.label,
      description: spec?.description ?? "",
      managedElsewhere: spec?.managedElsewhere,
      fields: spec?.fields ?? [],
      data: (section.data ?? {}) as Record<string, unknown>,
      visible: section.visible,
    };
  });

  const addable = availableFor(
    page.slug,
    page.sections.map((section) => section.key),
  );
  const publicPath = page.slug === "home" ? "/" : `/${page.slug}`;

  return (
    <div className="pb-16">
      <PageHeader title={page.title} description={publicPath}>
        <Link
          href={publicPath}
          target="_blank"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:border-slate-400"
        >
          View page ↗
        </Link>
      </PageHeader>

      <nav className="mb-4 text-sm">
        <Link href="/admin/pages" className="text-slate-500 hover:text-slate-900">
          ← All pages
        </Link>
      </nav>

      <SectionList pageId={page.id} rows={rows} />

      <AddSection
        pageId={page.id}
        options={addable.map((spec) => ({
          key: spec.key,
          label: spec.label,
          description: spec.description,
        }))}
      />
    </div>
  );
}
