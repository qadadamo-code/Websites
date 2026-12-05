"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Button, StatusBadge } from "./ui";
import { ConfirmButton } from "./confirm-button";

/**
 * The list screen every content type shares.
 *
 * Order here is the order on the public site, so rows are draggable — with
 * Move up / Move down beside them, because a drag is unreachable from a
 * keyboard and awkward on a touch screen.
 *
 * What each row can do is passed in: a type with no draft state simply does not
 * get a Publish button, rather than getting one that does nothing.
 */
export interface CollectionRow {
  id: string;
  title: string;
  subtitle?: string;
  status?: "DRAFT" | "PUBLISHED";
  archived?: boolean;
  imageUrl?: string | null;
  badge?: string;
  href?: string;
  publicHref?: string;
}

export interface CollectionActions {
  reorder?: (ids: string[]) => Promise<{ error?: string } | void>;
  setStatus?: (id: string, status: "DRAFT" | "PUBLISHED") => Promise<{ error?: string } | void>;
  duplicate?: (id: string) => Promise<{ error?: string } | void>;
  archive?: (id: string) => Promise<{ error?: string } | void>;
  restore?: (id: string) => Promise<{ error?: string } | void>;
  remove?: (id: string) => Promise<{ error?: string } | void>;
}

export function CollectionList({
  rows,
  actions,
  noun = "item",
}: {
  rows: CollectionRow[];
  actions: CollectionActions;
  noun?: string;
}) {
  const [items, setItems] = useState(rows);
  const [dragId, setDragId] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();

  const [seen, setSeen] = useState(rows);
  if (rows !== seen) {
    setSeen(rows);
    setItems(rows);
  }

  function commit(next: CollectionRow[]) {
    if (!actions.reorder) return;
    setItems(next);
    startSaving(async () => {
      await actions.reorder?.(next.map((item) => item.id));
    });
  }

  function move(index: number, delta: number) {
    const to = index + delta;
    if (to < 0 || to >= items.length) return;
    const next = [...items];
    const [row] = next.splice(index, 1);
    next.splice(to, 0, row);
    commit(next);
  }

  const draggable = Boolean(actions.reorder);

  return (
    <>
      <p aria-live="polite" className="sr-only">
        {saving ? "Saving the new order" : ""}
      </p>

      <ul className="flex flex-col gap-2">
        {items.map((row, index) => (
          <li
            key={row.id}
            draggable={draggable && !row.archived}
            onDragStart={() => setDragId(row.id)}
            onDragEnd={() => setDragId(null)}
            onDragOver={(event) => draggable && event.preventDefault()}
            onDrop={(event) => {
              if (!draggable || !dragId || dragId === row.id) return;
              event.preventDefault();
              const from = items.findIndex((item) => item.id === dragId);
              const next = [...items];
              const [moved] = next.splice(from, 1);
              next.splice(index, 0, moved);
              commit(next);
              setDragId(null);
            }}
            className={`rounded-xl border border-slate-200 bg-white ${
              dragId === row.id ? "opacity-50" : ""
            } ${row.archived ? "bg-slate-50" : ""}`}
          >
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3 p-3 sm:flex-nowrap">
              {draggable ? (
                <span
                  aria-hidden="true"
                  title="Drag to reorder"
                  className="hidden cursor-grab select-none px-1 text-slate-400 sm:block"
                >
                  ⠿
                </span>
              ) : null}

              {row.imageUrl ? (
                <span className="relative hidden h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 sm:block">
                  <Image
                    src={row.imageUrl}
                    alt=""
                    fill
                    sizes="44px"
                    className="object-cover"
                  />
                </span>
              ) : null}

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  {row.href ? (
                    <Link
                      href={row.href}
                      className="truncate text-sm font-semibold text-slate-900 hover:underline"
                    >
                      {row.title}
                    </Link>
                  ) : (
                    <span className="truncate text-sm font-semibold text-slate-900">
                      {row.title}
                    </span>
                  )}
                  {row.status ? <StatusBadge status={row.status} archived={row.archived} /> : null}
                  {row.badge ? (
                    <span className="rounded-full bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-700">
                      {row.badge}
                    </span>
                  ) : null}
                </div>
                {row.subtitle ? (
                  <p className="mt-0.5 truncate text-xs text-slate-500">{row.subtitle}</p>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {row.archived ? (
                  <>
                    {actions.restore ? (
                      <RowAction label="Restore" run={() => actions.restore!(row.id)} />
                    ) : null}
                    {actions.remove ? (
                      <ConfirmButton
                        label="Delete"
                        confirmLabel="Delete for good"
                        question={`Permanently delete “${row.title}”?`}
                        onConfirm={() => actions.remove!(row.id)}
                      />
                    ) : null}
                  </>
                ) : (
                  <>
                    {draggable ? (
                      <div className="hidden items-center gap-0.5 sm:flex">
                        <Button
                          variant="ghost"
                          className="!px-2"
                          aria-label={`Move ${row.title} up`}
                          disabled={index === 0}
                          onClick={() => move(index, -1)}
                        >
                          ↑
                        </Button>
                        <Button
                          variant="ghost"
                          className="!px-2"
                          aria-label={`Move ${row.title} down`}
                          disabled={index === items.length - 1}
                          onClick={() => move(index, 1)}
                        >
                          ↓
                        </Button>
                      </div>
                    ) : null}

                    {row.publicHref && row.status !== "DRAFT" ? (
                      <Link
                        href={row.publicHref}
                        target="_blank"
                        className="rounded-lg px-2 py-2 text-sm font-medium text-sky-700 hover:underline"
                      >
                        View ↗
                      </Link>
                    ) : null}

                    {actions.setStatus && row.status ? (
                      <RowAction
                        label={row.status === "PUBLISHED" ? "Unpublish" : "Publish"}
                        variant={row.status === "PUBLISHED" ? "secondary" : "publish"}
                        run={() =>
                          actions.setStatus!(
                            row.id,
                            row.status === "PUBLISHED" ? "DRAFT" : "PUBLISHED",
                          )
                        }
                      />
                    ) : null}

                    {actions.duplicate ? (
                      <RowAction label="Duplicate" run={() => actions.duplicate!(row.id)} />
                    ) : null}

                    {actions.archive ? (
                      <ConfirmButton
                        label="Archive"
                        confirmLabel="Archive it"
                        question={`Take “${row.title}” off the site?`}
                        onConfirm={() => actions.archive!(row.id)}
                      />
                    ) : actions.remove ? (
                      <ConfirmButton
                        label="Delete"
                        confirmLabel="Delete it"
                        question={`Delete this ${noun}?`}
                        onConfirm={() => actions.remove!(row.id)}
                      />
                    ) : null}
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
