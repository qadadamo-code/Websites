"use client";

import { useRef, useState } from "react";
import { Button } from "./ui";
import type { AssetSummary } from "./media-types";

/**
 * Uploads one or more files and reports each finished asset.
 *
 * Files go straight to `/api/admin/media` rather than through a server action,
 * because an action would have to buffer the whole video in memory before it
 * could start writing it anywhere.
 */
export function UploadButton({
  onUploaded,
  label = "Upload",
  accept = "image/*,video/*",
  className = "",
}: {
  onUploaded: (asset: AssetSummary) => void;
  label?: string;
  accept?: string;
  className?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function send(files: FileList) {
    setError(null);
    for (const [index, file] of Array.from(files).entries()) {
      setBusy(files.length > 1 ? `${index + 1} of ${files.length}…` : file.name);
      const body = new FormData();
      body.append("file", file);
      try {
        const response = await fetch("/api/admin/media", { method: "POST", body });
        const result = await response.json();
        if (!response.ok) {
          setError(result.error ?? "The upload failed.");
          break;
        }
        onUploaded(result.asset as AssetSummary);
      } catch {
        setError("The upload could not reach the server.");
        break;
      }
    }
    setBusy(null);
    if (input.current) input.current.value = "";
  }

  return (
    <span className={`inline-flex items-center gap-2 ${className}`.trim()}>
      <input
        ref={input}
        type="file"
        accept={accept}
        multiple
        className="sr-only"
        onChange={(event) => {
          if (event.target.files?.length) void send(event.target.files);
        }}
      />
      <Button
        type="button"
        variant="primary"
        disabled={busy !== null}
        onClick={() => input.current?.click()}
      >
        {busy ? `Uploading ${busy}` : label}
      </Button>
      {error ? (
        <span role="alert" className="text-xs font-medium text-red-700">
          {error}
        </span>
      ) : null}
    </span>
  );
}
