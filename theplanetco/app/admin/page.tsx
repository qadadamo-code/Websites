import Link from "next/link";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";

export const metadata = { title: "Dashboard" };
// Counts must reflect the moment the page is opened.
export const dynamic = "force-dynamic";

/**
 * Dashboard home.
 *
 * Every tile is a real count straight from the database, so an empty section is
 * visible at a glance rather than discovered by clicking into it. Draft counts
 * sit beside published ones because unfinished work is the thing most likely to
 * be forgotten.
 */
export default async function AdminHome() {
  const session = await getSession();

  const [
    projects, projectDrafts,
    posts, postDrafts,
    services, serviceDrafts,
    jobs, jobDrafts,
    team, clients, media, pages,
    recent,
  ] = await Promise.all([
    db.project.count({ where: { status: "PUBLISHED", archivedAt: null } }),
    db.project.count({ where: { status: "DRAFT", archivedAt: null } }),
    db.post.count({ where: { status: "PUBLISHED", archivedAt: null } }),
    db.post.count({ where: { status: "DRAFT", archivedAt: null } }),
    db.service.count({ where: { status: "PUBLISHED", archivedAt: null } }),
    db.service.count({ where: { status: "DRAFT", archivedAt: null } }),
    db.job.count({ where: { status: "PUBLISHED", archivedAt: null } }),
    db.job.count({ where: { status: "DRAFT", archivedAt: null } }),
    db.teamMember.count({ where: { archivedAt: null } }),
    db.client.count({ where: { archivedAt: null } }),
    db.mediaAsset.count({ where: { archivedAt: null } }),
    db.page.count(),
    db.auditEntry.findMany({ orderBy: { createdAt: "desc" }, take: 8 }),
  ]);

  const tiles = [
    { href: "/admin/pages", label: "Pages", value: pages, drafts: 0, ready: true },
    { href: "/admin/projects", label: "Work", value: projects, drafts: projectDrafts, ready: true },
    { href: "/admin/media", label: "Media", value: media, drafts: 0, ready: true },
    { href: "/admin/services", label: "Services", value: services, drafts: serviceDrafts, ready: false },
    { href: "/admin/posts", label: "Blog posts", value: posts, drafts: postDrafts, ready: false },
    { href: "/admin/jobs", label: "Careers", value: jobs, drafts: jobDrafts, ready: false },
    { href: "/admin/team", label: "Team", value: team, drafts: 0, ready: false },
    { href: "/admin/clients", label: "Clients", value: clients, drafts: 0, ready: false },
  ];

  return (
    <div className="pb-16">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold text-slate-900">
          {session ? `Hello, ${session.name.split(" ")[0]}` : "Dashboard"}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Everything on the public site is edited from here.
        </p>
      </header>

      <section aria-labelledby="content-heading">
        <h2 id="content-heading" className="sr-only">
          Content
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {tiles.map((tile) => {
            const body = (
              <>
                <p className="text-sm font-medium text-slate-500">{tile.label}</p>
                <p className="mt-2 text-2xl font-semibold text-slate-900">{tile.value}</p>
                {!tile.ready ? (
                  <p className="mt-1 text-xs font-medium text-slate-400">editor not built yet</p>
                ) : tile.drafts > 0 ? (
                  <p className="mt-1 text-xs font-medium text-amber-700">
                    {tile.drafts} draft{tile.drafts === 1 ? "" : "s"}
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-slate-400">published</p>
                )}
              </>
            );

            return (
              <li key={tile.href}>
                {tile.ready ? (
                  <Link
                    href={tile.href}
                    className="block rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-slate-300"
                  >
                    {body}
                  </Link>
                ) : (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-white/60 p-4">
                    {body}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="mt-10" aria-labelledby="recent-heading">
        <h2 id="recent-heading" className="text-sm font-semibold text-slate-900">
          Recently edited
        </h2>
        {recent.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">
            Nothing edited yet. Changes you make will be listed here.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
            {recent.map((entry) => (
              <li key={entry.id} className="flex items-center justify-between gap-4 px-4 py-3">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-slate-900">
                    {entry.entityTitle}
                  </span>
                  <span className="text-xs text-slate-500">
                    {entry.entityType} · {entry.action}
                  </span>
                </span>
                <time
                  dateTime={entry.createdAt.toISOString()}
                  className="shrink-0 text-xs text-slate-400"
                >
                  {entry.createdAt.toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "short",
                  })}
                </time>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
