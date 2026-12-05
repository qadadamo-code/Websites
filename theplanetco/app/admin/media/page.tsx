import { db } from "@/lib/db";
import { ButtonLink, PageHeader } from "@/components/admin/ui";
import { activeDriver } from "@/lib/media/storage";
import type { AssetSummary } from "@/components/admin/media-types";
import { MediaGrid } from "./media-grid";
import { MediaUploadBar } from "./upload-bar";

export const metadata = { title: "Media" };
export const dynamic = "force-dynamic";

export default async function MediaPage({
  searchParams,
}: {
  searchParams: Promise<{ show?: string }>;
}) {
  const { show } = await searchParams;
  const showingArchived = show === "archived";

  const [rows, archivedCount] = await Promise.all([
    db.mediaAsset.findMany({
      where: showingArchived ? { archivedAt: { not: null } } : { archivedAt: null },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    db.mediaAsset.count({ where: { archivedAt: { not: null } } }),
  ]);

  const assets: AssetSummary[] = rows.map((row) => ({
    id: row.id,
    url: row.url,
    filename: row.filename,
    mimeType: row.mimeType,
    bytes: row.bytes,
    width: row.width,
    height: row.height,
    alt: row.alt,
    archived: row.archivedAt !== null,
    createdAt: row.createdAt.toISOString(),
  }));

  const driver = activeDriver();

  return (
    <div className="pb-16">
      <PageHeader
        title="Media"
        description="Every photo and video on the site. Upload here, then use them anywhere."
      >
        {showingArchived ? null : <MediaUploadBar />}
      </PageHeader>

      <div className="mb-4 flex flex-wrap items-center gap-1 text-sm">
        <ButtonLink href="/admin/media" variant={showingArchived ? "ghost" : "secondary"}>
          Library
        </ButtonLink>
        <ButtonLink
          href="/admin/media?show=archived"
          variant={showingArchived ? "secondary" : "ghost"}
        >
          Archived ({archivedCount})
        </ButtonLink>

        <span className="ml-auto text-xs text-slate-500">
          {driver === "s3"
            ? "Files are stored in your media bucket."
            : "Files are stored in this project's public/uploads folder — set the S3_* variables before going live."}
        </span>
      </div>

      <MediaGrid assets={assets} showingArchived={showingArchived} />
    </div>
  );
}
