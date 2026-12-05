"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { Button, StatusBadge } from "@/components/admin/ui";
import {
  archiveProject,
  duplicateProject,
  reorderProjects,
  restoreProject,
  setProjectStatus,
  deleteProject,
} from "./actions";

export interface ProjectRow {
  id: string;
  slug: string;
  title: string;
  clientName: string;
  industry: string | null;
  year: string | null;
  status: "DRAFT" | "PUBLISHED";
  featured: boolean;
  archived: boolean;
  updatedAt: string;
}

/**
 * The Work list.
 *
 * Order here is the order on the public /work page, so it is set by dragging a
 * row. Dragging is not reachable from a keyboard or a touch screen, so every
 * row also carries Move up / Move down buttons that do exactly the same thing —
 * the drag is the shortcut, not the only route.
 */
export function ProjectList({ rows }: { rows: ProjectRow[] }) {
  const [items, setItems] = useState(rows);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();

  /* A duplicate, archive or publish re-renders the server component with a new
     array; adopt it rather than showing a stale local copy. Done during render,
     so the list never paints the old rows first. */
  const [seenRows, setSeenRows] = useState(rows);
  if (rows !== seenRows) {
    setSeenRows(rows);
    setItems(rows);
  }

  function commit(next: ProjectRow[]) {
    setItems(next);
    startSaving(async () => {
      await reorderProjects(next.map((item) => item.id));
    });
  }

  function move(id: string, delta: number) {
    const from = items.findIndex((item) => item.id === id);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= items.length) return;
    const next = [...items];
    const [row] = next.splice(from, 1);
    next.splice(to, 0, row);
    commit(next);
  }

  function drop(targetId: string) {
    if (!dragId || dragId === targetId) return;
    const from = items.findIndex((item) => item.id === dragId);
    const to = items.findIndex((item) => item.id === targetId);
    if (from < 0 || to < 0) return;
    const next = [...items];
    const [row] = next.splice(from, 1);
    next.splice(to, 0, row);
    commit(next);
  }

  return (
    <>
      <p aria-live="polite" className="sr-only">
        {saving ? "Saving new order" : ""}
      </p>

      <ul className="flex flex-col gap-2">
        {items.map((row, index) => (
          <li
            key={row.id}
            draggable={!row.archived}
            onDragStart={() => setDragId(row.id)}
            onDragEnd={() => {
              setDragId(null);
              setOverId(null);
            }}
            onDragOver={(event) => {
              event.preventDefault();
              setOverId(row.id);
            }}
            onDrop={(event) => {
              event.preventDefault();
              drop(row.id);
              setDragId(null);
              setOverId(null);
            }}
            className={`rounded-xl border bg-white transition-colors ${
              overId === row.id && dragId !== row.id
                ? "border-slate-900"
                : "border-slate-200"
            } ${dragId === row.id ? "opacity-50" : ""} ${row.archived ? "bg-slate-50" : ""}`}
          >
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3 p-3 sm:flex-nowrap">
              <span
                aria-hidden="true"
                title="Drag to reorder"
                className="hidden cursor-grab select-none px-1 text-slate-400 sm:block"
              >
                ⠿
              </span>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/admin/projects/${row.id}`}
                    className="truncate text-sm font-semibold text-slate-900 hover:underline"
                  >
                    {row.title}
                  </Link>
                  <StatusBadge status={row.status} archived={row.archived} />
                  {row.featured ? (
                    <span className="rounded-full bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-700">
                      Featured
                    </span>
                  ) : null}
                </div>
                <p className="mt-0.5 truncate text-xs text-slate-500">
                  {row.clientName}
                  {row.industry ? ` · ${row.industry}` : ""}
                  {row.year ? ` · ${row.year}` : ""} · /work/{row.slug}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {row.archived ? (
                  <>
                    <RowAction label="Restore" run={() => restoreProject(row.id)} />
                    <ConfirmButton
                      label="Delete"
                      confirmLabel="Delete for good"
                      question={`Permanently delete “${row.title}”?`}
                      onConfirm={() => deleteProject(row.id)}
                    />
                  </>
                ) : (
                  <>
                    <div className="hidden items-center gap-0.5 sm:flex">
                      <Button
                        variant="ghost"
                        className="!px-2"
                        aria-label={`Move ${row.title} up`}
                        disabled={index === 0}
                        onClick={() => move(row.id, -1)}
                      >
                        ↑
                      </Button>
                      <Button
                        variant="ghost"
                        className="!px-2"
                        aria-label={`Move ${row.title} down`}
                        disabled={index === items.length - 1}
                        onClick={() => move(row.id, 1)}
                      >
                        ↓
                      </Button>
                    </div>

                    {row.status === "PUBLISHED" ? (
                      <Link
                        href={`/work/${row.slug}`}
                        target="_blank"
                        className="rounded-lg px-2 py-2 text-sm font-medium text-sky-700 hover:underline"
                      >
                        View ↗
                      </Link>
                    ) : null}

                    <RowAction
                      label={row.status === "PUBLISHED" ? "Unpublish" : "Publish"}
                      variant={row.status === "PUBLISHED" ? "secondary" : "publish"}
                      run={() =>
                        setProjectStatus(row.id, row.status === "PUBLISHED" ? "DRAFT" : "PUBLISHED")
                      }
                    />
                    <RowAction label="Duplicate" run={() => duplicateProject(row.id)} />
                    <ConfirmButton
                      label="Archive"
                      confirmLabel="Archive it"
                      question={`Take “${row.title}” off the site?`}
                      onConfirm={() => archiveProject(row.id)}
                    />
                  </>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

function RowAction({
  label,
  run,
  variant = "secondary",
}: {
  label: string;
  run: () => Promise<{ error?: string } | void>;
  variant?: "secondary" | "publish";
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <>
      <Button
        variant={variant}
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await run();
            setError(result && "error" in result ? (result.error ?? null) : null);
          })
        }
      >
        {pending ? "…" : label}
      </Button>
      {error ? (
        <span role="alert" className="text-xs font-medium text-red-700">
          {error}
        </span>
      ) : null}
    </>
  );
}
