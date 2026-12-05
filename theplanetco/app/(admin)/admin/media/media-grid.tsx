"use client";

import Image from "next/image";
import { useState, useTransition } from "react";
import { Button, Card, EmptyState, Input } from "@/components/admin/ui";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { UploadButton } from "@/components/admin/upload-button";
import { fileSize, isVideo, type AssetSummary } from "@/components/admin/media-types";
import { archiveAsset, deleteAsset, restoreAsset, updateAsset } from "./actions";

/**
 * The media library.
 *
 * Everything uploaded anywhere in the admin lands here, so a picture used on
 * the home page can be found, renamed or replaced without hunting for the page
 * that happens to show it.
 */
export function MediaGrid({
  assets,
  showingArchived,
}: {
  assets: AssetSummary[];
  showingArchived: boolean;
}) {
  const [items, setItems] = useState(assets);

  const [seen, setSeen] = useState(assets);
  if (assets !== seen) {
    setSeen(assets);
    setItems(assets);
  }

  if (items.length === 0) {
    return (
      <EmptyState
        title={showingArchived ? "Nothing archived" : "No files yet"}
        description={
          showingArchived
            ? "Files you archive are kept here until you delete them."
            : "Upload photos and videos here, then use them on any page, project or profile."
        }
      >
        {showingArchived ? null : (
          <UploadButton onUploaded={(asset) => setItems((current) => [asset, ...current])} />
        )}
      </EmptyState>
    );
  }

  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {items.map((asset) => (
        <li key={asset.id}>
          <AssetCard asset={asset} />
        </li>
      ))}
    </ul>
  );
}

function AssetCard({ asset }: { asset: AssetSummary }) {
  const [alt, setAlt] = useState(asset.alt);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <Card className="flex h-full flex-col overflow-hidden">
      <div className="relative aspect-[4/3] bg-slate-100">
        {isVideo(asset) ? (
          <video src={asset.url} controls preload="metadata" className="h-full w-full object-contain" />
        ) : (
          <Image
            src={asset.url}
            alt={asset.alt || asset.filename}
            fill
            sizes="(max-width: 640px) 100vw, 25vw"
            className="object-contain"
          />
        )}
      </div>

      <div className="flex flex-1 flex-col gap-2 p-3">
        <p className="truncate text-xs font-medium text-slate-900" title={asset.filename}>
          {asset.filename}
        </p>
        <p className="text-[0.6875rem] text-slate-500">
          {fileSize(asset.bytes)}
          {asset.width && asset.height ? ` · ${asset.width}×${asset.height}` : ""}
        </p>

        <label className="mt-1 flex flex-col gap-1 text-[0.6875rem] text-slate-600">
          Description for screen readers
          <Input
            value={alt}
            className="!py-1 !text-xs"
            placeholder="Leave empty if decorative"
            onChange={(event) => {
              setAlt(event.target.value);
              setSaved(false);
            }}
            onBlur={() => {
              if (alt === asset.alt) return;
              startTransition(async () => {
                const result = await updateAsset(asset.id, alt);
                setError(result?.error ?? null);
                setSaved(!result?.error);
              });
            }}
          />
        </label>

        <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-2">
          {asset.archived ? (
            <>
              <Button
                disabled={pending}
                onClick={() =>
                  startTransition(async () => setError((await restoreAsset(asset.id))?.error ?? null))
                }
              >
                Restore
              </Button>
              <ConfirmButton
                label="Delete"
                confirmLabel="Delete for good"
                question="Delete this file permanently?"
                onConfirm={() => deleteAsset(asset.id)}
              />
            </>
          ) : (
            <ConfirmButton
              label="Archive"
              confirmLabel="Archive it"
              question="Archive this file?"
              onConfirm={() => archiveAsset(asset.id)}
            />
          )}
          <span aria-live="polite" className="text-[0.6875rem] text-slate-400">
            {pending ? "Saving…" : saved ? "Saved" : ""}
          </span>
          {error ? (
            <span role="alert" className="text-[0.6875rem] font-medium text-red-700">
              {error}
            </span>
          ) : null}
        </div>
      </div>
    </Card>
  );
}
