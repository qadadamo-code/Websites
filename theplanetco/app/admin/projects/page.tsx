import { db } from "@/lib/db";
import { ButtonLink, EmptyState, PageHeader } from "@/components/admin/ui";
import { ProjectList, type ProjectRow } from "./project-list";

export const metadata = { title: "Work" };
// The list has to show the result of the edit that just happened.
export const dynamic = "force-dynamic";

export default async function AdminProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ show?: string }>;
}) {
  const { show } = await searchParams;
  const showArchived = show === "archived";

  const projects = await db.project.findMany({
    where: showArchived ? { archivedAt: { not: null } } : { archivedAt: null },
    orderBy: showArchived ? { archivedAt: "desc" } : [{ order: "asc" }, { createdAt: "desc" }],
    select: {
      id: true,
      slug: true,
      title: true,
      clientName: true,
      industry: true,
      year: true,
      status: true,
      featured: true,
      archivedAt: true,
      updatedAt: true,
    },
  });

  const archivedCount = await db.project.count({ where: { archivedAt: { not: null } } });

  const rows: ProjectRow[] = projects.map((project) => ({
    id: project.id,
    slug: project.slug,
    title: project.title,
    clientName: project.clientName,
    industry: project.industry,
    year: project.year,
    status: project.status as "DRAFT" | "PUBLISHED",
    featured: project.featured,
    archived: project.archivedAt !== null,
    updatedAt: project.updatedAt.toISOString(),
  }));

  return (
    <div className="pb-16">
      <PageHeader
        title="Work"
        description="Every case study on the site. Drag a row to change the order visitors see."
      >
        <ButtonLink href="/admin/projects/new" variant="primary">
          Add project
        </ButtonLink>
      </PageHeader>

      <div className="mb-4 flex gap-1 text-sm">
        <ButtonLink href="/admin/projects" variant={showArchived ? "ghost" : "secondary"}>
          Active
        </ButtonLink>
        <ButtonLink
          href="/admin/projects?show=archived"
          variant={showArchived ? "secondary" : "ghost"}
        >
          Archived ({archivedCount})
        </ButtonLink>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title={showArchived ? "Nothing archived" : "No projects yet"}
          description={
            showArchived
              ? "Projects you take off the site are kept here, and can be restored at any time."
              : "Add your first case study. It stays a draft until you publish it."
          }
        >
          {showArchived ? null : (
            <ButtonLink href="/admin/projects/new" variant="primary">
              Add project
            </ButtonLink>
          )}
        </EmptyState>
      ) : (
        <ProjectList rows={rows} />
      )}
    </div>
  );
}
