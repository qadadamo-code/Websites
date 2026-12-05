import { db } from "@/lib/db";
import { PageHeader } from "@/components/admin/ui";
import { ProjectForm } from "../project-form";

export const metadata = { title: "New project" };
export const dynamic = "force-dynamic";

export default async function NewProjectPage() {
  const services = await db.service.findMany({
    where: { archivedAt: null },
    orderBy: { order: "asc" },
    select: { id: true, title: true },
  });

  return (
    <div>
      <PageHeader
        title="Add project"
        description="It is saved as a draft. Nothing appears on the site until you publish it."
      />
      <ProjectForm
        services={services}
        values={{
          id: null,
          slug: "",
          title: "",
          clientName: "",
          industry: "",
          year: String(new Date().getFullYear()),
          summary: "",
          challenge: "",
          approach: "",
          concept: "",
          execution: "",
          externalUrl: "",
          featured: false,
          accent: "signal",
          serviceIds: [],
          results: [],
        }}
      />
    </div>
  );
}
