"use client";

import { useState } from "react";
import { Button, Field, Input, Textarea } from "./ui";

/**
 * Repeatable rows.
 *
 * Rows carry their own key rather than being keyed by array index: the inputs
 * are uncontrolled, so an index key would leave a removed row's text sitting in
 * the row that took its place.
 *
 * The posted names match what `lib/admin/crud.ts` reads back — `name[0]` for a
 * plain list, `name[0][field]` for a group.
 */

export function RepeatableList({
  name,
  label,
  hint,
  values,
  multiline = false,
  addLabel = "Add another",
}: {
  name: string;
  label: string;
  hint?: string;
  values: string[];
  multiline?: boolean;
  addLabel?: string;
}) {
  const [rows, setRows] = useState(
    (values.length > 0 ? values : [""]).map((text, i) => ({ key: `r${i}`, text })),
  );
  const [next, setNext] = useState(values.length + 1);

  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium text-slate-800">{label}</span>
      {hint ? <p className="text-xs text-slate-500">{hint}</p> : null}

      {rows.map((row, index) => (
        <div key={row.key} className="flex items-start gap-2">
          {multiline ? (
            <Textarea
              name={`${name}[${index}]`}
              rows={2}
              defaultValue={row.text}
              aria-label={`${label} ${index + 1}`}
            />
          ) : (
            <Input
              name={`${name}[${index}]`}
              defaultValue={row.text}
              aria-label={`${label} ${index + 1}`}
            />
          )}
          <Button
            type="button"
            variant="ghost"
            aria-label={`Remove ${label} ${index + 1}`}
            onClick={() => setRows(rows.filter((_, i) => i !== index))}
          >
            Remove
          </Button>
        </div>
      ))}

      <div>
        <Button
          type="button"
          onClick={() => {
            setRows([...rows, { key: `r${next}`, text: "" }]);
            setNext(next + 1);
          }}
        >
          {addLabel}
        </Button>
      </div>
    </div>
  );
}

export interface GroupFieldSpec {
  key: string;
  label: string;
  multiline?: boolean;
  placeholder?: string;
}

export function RepeatableGroup({
  name,
  label,
  hint,
  fields,
  values,
  addLabel = "Add another",
}: {
  name: string;
  label: string;
  hint?: string;
  fields: GroupFieldSpec[];
  values: Record<string, string>[];
  addLabel?: string;
}) {
  const [rows, setRows] = useState(
    (values.length > 0 ? values : [{}]).map((item, i) => ({ key: `g${i}`, item })),
  );
  const [next, setNext] = useState(values.length + 1);

  return (
    <div className="flex flex-col gap-3">
      <span className="text-sm font-medium text-slate-800">{label}</span>
      {hint ? <p className="text-xs text-slate-500">{hint}</p> : null}

      <ul className="flex flex-col gap-3">
        {rows.map((row, index) => (
          <li key={row.key} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="grid gap-3 sm:grid-cols-2">
              {fields.map((field) => {
                const id = `${name}-${index}-${field.key}`;
                const value = typeof row.item[field.key] === "string" ? row.item[field.key] : "";
                return (
                  <Field
                    key={field.key}
                    label={field.label}
                    htmlFor={id}
                    className={field.multiline ? "sm:col-span-2" : undefined}
                  >
                    {field.multiline ? (
                      <Textarea
                        id={id}
                        name={`${name}[${index}][${field.key}]`}
                        rows={3}
                        defaultValue={value}
                        placeholder={field.placeholder}
                      />
                    ) : (
                      <Input
                        id={id}
                        name={`${name}[${index}][${field.key}]`}
                        defaultValue={value}
                        placeholder={field.placeholder}
                      />
                    )}
                  </Field>
                );
              })}
            </div>
            <div className="mt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setRows(rows.filter((_, i) => i !== index))}
              >
                Remove this one
              </Button>
            </div>
          </li>
        ))}
      </ul>

      <div>
        <Button
          type="button"
          onClick={() => {
            setRows([...rows, { key: `g${next}`, item: {} }]);
            setNext(next + 1);
          }}
        >
          {addLabel}
        </Button>
      </div>
    </div>
  );
}

/** The sticky bar every editor form ends with. */
export function SaveBar({
  dirty,
  savedAt,
  pending,
  isNew,
  backHref,
  createLabel = "Create",
}: {
  dirty: boolean;
  savedAt?: number;
  pending: boolean;
  isNew: boolean;
  backHref: string;
  createLabel?: string;
}) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-10 border-t border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-[100rem] items-center justify-end gap-4 px-4 py-3 lg:px-6">
        <p aria-live="polite" className="mr-auto text-xs text-slate-500">
          {pending
            ? "Saving…"
            : dirty
              ? "You have unsaved changes."
              : savedAt
                ? "All changes saved."
                : ""}
        </p>
        <a href={backHref} className="text-sm font-medium text-slate-500 hover:text-slate-900">
          Back to list
        </a>
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? "Saving…" : isNew ? createLabel : "Save changes"}
        </Button>
      </div>
    </div>
  );
}
