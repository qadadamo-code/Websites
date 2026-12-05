"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Button } from "@/components/admin/ui";
import { setProjectStatus } from "../actions";

/**
 * Publish / unpublish, plus a preview link.
 *
 * Preview points at the live page while published, and at the signed-in-only
 * preview route otherwise, so unfinished work can be checked without putting
 * it in front of visitors.
 */
export function PublishControls({
  id,
  slug,
  status,
}: {
  id: string;
  slug: string;
  status: "DRAFT" | "PUBLISHED";
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const live = status === "PUBLISHED";

  return (
    <div className="flex items-center gap-2">
      {error ? (
        <span role="alert" className="text-xs font-medium text-red-700">
          {error}
        </span>
      ) : null}

      <Link
        href={live ? `/work/${slug}` : `/admin/preview?path=/work/${slug}`}
        target="_blank"
        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:border-slate-400"
      >
        Preview ↗
      </Link>

      <Button
        variant={live ? "secondary" : "publish"}
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await setProjectStatus(id, live ? "DRAFT" : "PUBLISHED");
            setError(result?.error ?? null);
          })
        }
      >
        {pending ? "…" : live ? "Unpublish" : "Publish"}
      </Button>
    </div>
  );
}
