"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { Button } from "./ui";
import { UploadButton } from "./upload-button";
import { fileSize, isVideo, type AssetSummary } from "./media-types";

/**
 * Choose a picture or video for a field.
 *
 * The chosen file's id is written into a hidden input, so this drops into any
 * ordinary form and posts with it — no separate save step, and no bespoke
 * plumbing in each editor that needs an image.
 *
 * The library is fetched when the panel opens rather than with the page: most
 * of the time the field is left alone, and loading every asset on every editor
 * would make each one slower for nothing.
 */
export function MediaPicker({
  name,
  label,
  initial,
  accept = "image",
  onChange,
}: {
  name: string;
  label: string;
  initial?: AssetSummary | null;
  accept?: "image" | "video" | "both";
  onChange?: (asset: AssetSummary | null) => void;
}) {
  const [selected, setSelected] = useState<AssetSummary | null>(initial ?? null);
  const [open, setOpen] = useState(false);

  function choose(asset: AssetSummary | null) {
    setSelected(asset);
    onChange?.(asset);
    setOpen(false);
  }

  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium text-slate-800">{label}</span>
      <input type="hidden" name={name} value={selected?.id ?? ""} />

      <div className="flex items-start gap-3">
        <div className="relative h-24 w-32 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
          {selected ? (
            isVideo(selected) ? (
              <video src={selected.url} className="h-full w-full object-contain" muted />
            ) : (
              <Image
                src={selected.url}
                alt={selected.alt || selected.filename}
                fill
                sizes="128px"
                className="object-contain"
              />
            )
          ) : (
            <span className="grid h-full place-items-center text-xs text-slate-400">Nothing yet</span>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-1.5">
            <Button type="button" onClick={() => setOpen((v) => !v)}>
              {selected ? "Replace" : "Choose"}
            </Button>
            {selected ? (
              <Button type="button" variant="ghost" onClick={() => choose(null)}>
                Remove
              </Button>
            ) : null}
          </div>
          {selected ? (
            <p className="text-xs text-slate-500">
              {selected.filename} · {fileSize(selected.bytes)}
              {selected.width && selected.height ? ` · ${selected.width}×${selected.height}` : ""}
            </p>
          ) : null}
        </div>
      </div>

      {open ? <Library accept={accept} onPick={choose} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}

function Library({
  accept,
  onPick,
  onClose,
}: {
  accept: "image" | "video" | "both";
  onPick: (asset: AssetSummary) => void;
  onClose: () => void;
}) {
  const [assets, setAssets] = useState<AssetSummary[] | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/admin/media/list?kind=${accept}`)
      .then((response) => response.json())
      .then((result) => {
        if (!cancelled) setAssets(result.assets ?? []);
      })
      .catch(() => {
        if (!cancelled) setAssets([]);
      });
    return () => {
      cancelled = true;
    };
  }, [accept]);

  const visible = (assets ?? []).filter((asset) =>
    query ? asset.filename.toLowerCase().includes(query.toLowerCase()) : true,
  );

  return (
    <div className="rounded-lg border border-slate-300 bg-slate-50 p-3">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={query}
          placeholder="Search by file name"
          onChange={(event) => setQuery(event.target.value)}
          className="w-48 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
        />
        <UploadButton
          label="Upload new"
          accept={accept === "video" ? "video/*" : accept === "image" ? "image/*" : "image/*,video/*"}
          onUploaded={(asset) => onPick(asset)}
        />
        <Button type="button" variant="ghost" className="ml-auto" onClick={onClose}>
          Close
        </Button>
      </div>

      {assets === null ? (
        <p className="py-6 text-center text-sm text-slate-500">Loading the library…</p>
      ) : visible.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-500">
          Nothing here yet — upload a file above.
        </p>
      ) : (
        <ul className="grid max-h-72 grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-5">
          {visible.map((asset) => (
            <li key={asset.id}>
              <button
                type="button"
                onClick={() => onPick(asset)}
                title={asset.filename}
                className="relative block aspect-square w-full overflow-hidden rounded-md border border-slate-200 bg-white transition-colors hover:border-slate-900"
              >
                {isVideo(asset) ? (
                  <video src={asset.url} className="h-full w-full object-cover" muted />
                ) : (
                  <Image
                    src={asset.url}
                    alt={asset.alt || asset.filename}
                    fill
                    sizes="120px"
                    className="object-cover"
                  />
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
