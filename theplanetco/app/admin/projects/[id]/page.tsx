import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { PageHeader, StatusBadge } from "@/components/admin/ui";
import { ProjectForm } from "../project-form";
import { PublishControls } from "./publish-controls";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const project = await db.project.findUnique({ where: { id }, select: { title: true } });
  return { title: project?.title ?? "Project" };
}

export default async function EditProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const project = await db.project.findUnique({
    where: { id },
    include: {
      results: { orderBy: { order: "asc" } },
      services: { select: { serviceId: true } },
    },
  });
  if (!project) notFound();

  const services = await db.service.findMany({
    where: { archivedAt: null },
    orderBy: { order: "asc" },
    select: { id: true, title: true },
  });

  return (
    <div>
      <PageHeader title={project.title} description={`/work/${project.slug}`}>
        <StatusBadge
          status={project.status as "DRAFT" | "PUBLISHED"}
          archived={project.archivedAt !== null}
        />
        <PublishControls
          id={project.id}
          slug={project.slug}
          status={project.status as "DRAFT" | "PUBLISHED"}
        />
      </PageHeader>

      <nav className="mb-4 text-sm">
        <Link href="/admin/projects" className="text-slate-500 hover:text-slate-900">
          ← All work
        </Link>
      </nav>

      <ProjectForm
        services={services}
        values={{
          id: project.id,
          slug: project.slug,
          title: project.title,
          clientName: project.clientName,
          industry: project.industry ?? "",
          year: project.year ?? "",
          summary: project.summary ?? "",
          challenge: project.challenge ?? "",
          approach: project.approach ?? "",
          concept: project.concept ?? "",
          execution: project.execution ?? "",
          externalUrl: project.externalUrl ?? "",
          featured: project.featured,
          accent: project.accent,
          serviceIds: project.services.map((s) => s.serviceId),
          results: project.results.map((result) => ({
            label: result.label,
            value: result.value,
            isPlaceholder: result.isPlaceholder,
          })),
        }}
      />
    </div>
  );
}
