"use client";

import { useState, useTransition } from "react";
import { Button, Card } from "@/components/admin/ui";
import { ConfirmButton } from "@/components/admin/confirm-button";
import type { FieldSpec } from "@/lib/content/section-registry";
import { removeSection, reorderSections, saveSection, setSectionVisible } from "../actions";
import { SectionFields } from "./section-fields";

export interface SectionRow {
  id: string;
  key: string;
  label: string;
  description: string;
  managedElsewhere?: string;
  fields: FieldSpec[];
  data: Record<string, unknown>;
  visible: boolean;
}

/**
 * The sections of one page, in the order they appear on it.
 *
 * Reordering here reorders the real page. Hiding a section leaves it in place
 * with its content intact, which is the difference between "not now" and
 * "gone" — removing it is the second, and is confirmed.
 */
export function SectionList({ pageId, rows }: { pageId: string; rows: SectionRow[] }) {
  const [items, setItems] = useState(rows);
  const [openId, setOpenId] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();

  const [seen, setSeen] = useState(rows);
  if (rows !== seen) {
    setSeen(rows);
    setItems(rows);
  }

  function commit(next: SectionRow[]) {
    setItems(next);
    startSaving(async () => {
      await reorderSections(pageId, next.map((item) => item.id));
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

  return (
    <>
      <p aria-live="polite" className="sr-only">
        {saving ? "Saving the new order" : ""}
      </p>

      <ul className="flex flex-col gap-2">
        {items.map((row, index) => (
          <li
            key={row.id}
            draggable
            onDragStart={() => setDragId(row.id)}
            onDragEnd={() => setDragId(null)}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              if (!dragId || dragId === row.id) return;
              const from = items.findIndex((item) => item.id === dragId);
              const next = [...items];
              const [moved] = next.splice(from, 1);
              next.splice(index, 0, moved);
              commit(next);
              setDragId(null);
            }}
          >
            <Card className={dragId === row.id ? "opacity-50" : undefined}>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 p-3">
                <span aria-hidden="true" className="hidden cursor-grab px-1 text-slate-400 sm:block">
                  ⠿
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">{row.label}</span>
                    {row.visible ? null : (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500">
                        Hidden
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {row.description}
                    {row.managedElsewhere ? ` ${row.managedElsewhere}` : ""}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="hidden items-center gap-0.5 sm:flex">
                    <Button
                      variant="ghost"
                      className="!px-2"
                      aria-label={`Move ${row.label} up`}
                      disabled={index === 0}
                      onClick={() => move(index, -1)}
                    >
                      ↑
                    </Button>
                    <Button
                      variant="ghost"
                      className="!px-2"
                      aria-label={`Move ${row.label} down`}
                      disabled={index === items.length - 1}
                      onClick={() => move(index, 1)}
                    >
                      ↓
                    </Button>
                  </div>

                  <VisibilityToggle id={row.id} visible={row.visible} label={row.label} />

                  {row.fields.length > 0 ? (
                    <Button onClick={() => setOpenId(openId === row.id ? null : row.id)}>
                      {openId === row.id ? "Close" : "Edit content"}
                    </Button>
                  ) : null}

                  <ConfirmButton
                    label="Remove"
                    confirmLabel="Remove it"
                    question={`Remove “${row.label}” from this page?`}
                    onConfirm={() => removeSection(row.id)}
                  />
                </div>
              </div>

              {openId === row.id ? (
                <SectionEditor row={row} onSaved={() => setOpenId(null)} />
              ) : null}
            </Card>
          </li>
        ))}
      </ul>
    </>
  );
}

function VisibilityToggle({
  id,
  visible,
  label,
}: {
  id: string;
  visible: boolean;
  label: string;
}) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      disabled={pending}
      aria-label={visible ? `Hide ${label}` : `Show ${label}`}
      onClick={() => startTransition(async () => void (await setSectionVisible(id, !visible)))}
    >
      {pending ? "…" : visible ? "Hide" : "Show"}
    </Button>
  );
}

function SectionEditor({ row, onSaved }: { row: SectionRow; onSaved: () => void }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  return (
    <form
      className="border-t border-slate-200 p-4"
      action={(formData) =>
        startTransition(async () => {
          const result = await saveSection(row.id, formData);
          if (result?.error) {
            setError(result.error);
            return;
          }
          setError(null);
          setSaved(true);
          onSaved();
        })
      }
    >
      <SectionFields fields={row.fields} data={row.data} />

      <div className="mt-4 flex items-center gap-3">
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? "Saving…" : "Save section"}
        </Button>
        <span aria-live="polite" className="text-xs text-slate-500">
          {saved ? "Saved — the page is updated." : ""}
        </span>
        {error ? (
          <span role="alert" className="text-xs font-medium text-red-700">
            {error}
          </span>
        ) : null}
      </div>
    </form>
  );
}
