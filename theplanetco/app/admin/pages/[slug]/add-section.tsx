"use client";

import { useState, useTransition } from "react";
import { Button, Card, Select } from "@/components/admin/ui";
import { addSection } from "../actions";

/**
 * Puts a section back on a page.
 *
 * The list is the sections this page's design supports and does not already
 * have — not a free-form block builder. Every option maps to a component that
 * already exists, which is what keeps the site from drifting into a page of
 * pasted markup.
 */
export function AddSection({
  pageId,
  options,
}: {
  pageId: string;
  options: { key: string; label: string; description: string }[];
}) {
  const [key, setKey] = useState(options[0]?.key ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (options.length === 0) {
    return (
      <p className="mt-4 text-xs text-slate-500">
        This page already has every section its design supports.
      </p>
    );
  }

  const chosen = options.find((option) => option.key === key);

  return (
    <Card className="mt-4 p-4">
      <h2 className="text-sm font-semibold text-slate-900">Add a section</h2>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-xs text-slate-600">
          Section
          <Select
            value={key}
            onChange={(event) => setKey(event.target.value)}
            className="w-64"
          >
            {options.map((option) => (
              <option key={option.key} value={option.key}>
                {option.label}
              </option>
            ))}
          </Select>
        </label>
        <Button
          type="button"
          variant="primary"
          disabled={pending || !key}
          onClick={() =>
            startTransition(async () => {
              setError((await addSection(pageId, key))?.error ?? null);
            })
          }
        >
          {pending ? "Adding…" : "Add to page"}
        </Button>
        {error ? (
          <span role="alert" className="text-xs font-medium text-red-700">
            {error}
          </span>
        ) : null}
      </div>
      {chosen ? <p className="mt-2 text-xs text-slate-500">{chosen.description}</p> : null}
    </Card>
  );
}
