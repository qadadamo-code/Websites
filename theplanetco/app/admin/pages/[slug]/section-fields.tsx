"use client";

import { useState } from "react";
import { Button, Field, Input, Textarea } from "@/components/admin/ui";
import { MediaPicker } from "@/components/admin/media-picker";
import type { FieldSpec } from "@/lib/content/section-registry";

/**
 * Draws the controls for one section, from the field list in the registry.
 *
 * Every value is a string, a list of strings, or a list of small objects of
 * strings — so what comes back is content, never markup. There is deliberately
 * no rich-text or HTML box here.
 */
export function SectionFields({
  fields,
  data,
}: {
  fields: FieldSpec[];
  data: Record<string, unknown>;
}) {
  return (
    <div className="flex flex-col gap-4">
      {fields.map((field) => (
        <SectionField key={field.key} field={field} value={data[field.key]} />
      ))}
    </div>
  );
}

function SectionField({ field, value }: { field: FieldSpec; value: unknown }) {
  const id = `field-${field.key}`;

  if (field.kind === "image") {
    return (
      <ImageField
        name={field.key}
        label={field.label}
        hint={field.hint}
        value={typeof value === "string" ? value : ""}
      />
    );
  }

  if (field.kind === "list") {
    return <ListField field={field} value={Array.isArray(value) ? (value as string[]) : []} />;
  }

  if (field.kind === "group") {
    return (
      <GroupField
        field={field}
        value={Array.isArray(value) ? (value as Record<string, string>[]) : []}
      />
    );
  }

  const text = typeof value === "string" ? value : "";

  return (
    <Field label={field.label} htmlFor={id} hint={field.hint}>
      {field.kind === "long" ? (
        <Textarea id={id} name={field.key} rows={4} defaultValue={text} />
      ) : (
        <Input
          id={id}
          name={field.key}
          defaultValue={text}
          placeholder={field.kind === "url" ? "/work" : undefined}
        />
      )}
    </Field>
  );
}

/**
 * A picture field.
 *
 * The section stores the image's address rather than a database id, which is
 * what the public components already read — so choosing a new picture here
 * changes the page without touching the component.
 */
function ImageField({
  name,
  label,
  hint,
  value,
}: {
  name: string;
  label: string;
  hint?: string;
  value: string;
}) {
  const [url, setUrl] = useState(value);

  return (
    <div className="flex flex-col gap-2">
      <input type="hidden" name={name} value={url} />
      <MediaPicker
        name={`${name}__asset`}
        label={label}
        accept="image"
        initial={
          url
            ? {
                id: "",
                url,
                filename: url.split("/").pop() ?? url,
                mimeType: "image/*",
                bytes: 0,
                width: null,
                height: null,
                alt: "",
              }
            : null
        }
        onChange={(asset) => setUrl(asset?.url ?? "")}
      />
      {hint ? <p className="text-xs text-slate-500">{hint}</p> : null}
      {url ? <p className="truncate text-xs text-slate-400">{url}</p> : null}
    </div>
  );
}

function ListField({ field, value }: { field: FieldSpec; value: string[] }) {
  const [rows, setRows] = useState(
    (value.length > 0 ? value : [""]).map((text, i) => ({ key: `l${i}`, text })),
  );
  const [next, setNext] = useState(value.length + 1);

  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium text-slate-800">{field.label}</span>
      {rows.map((row, index) => (
        <div key={row.key} className="flex items-start gap-2">
          <Textarea
            name={`${field.key}[${index}]`}
            rows={2}
            defaultValue={row.text}
            aria-label={`${field.label} ${index + 1}`}
          />
          <Button
            type="button"
            variant="ghost"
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
            setRows([...rows, { key: `l${next}`, text: "" }]);
            setNext(next + 1);
          }}
        >
          Add another
        </Button>
      </div>
    </div>
  );
}

function GroupField({ field, value }: { field: FieldSpec; value: Record<string, string>[] }) {
  const [rows, setRows] = useState(
    (value.length > 0 ? value : [{}]).map((item, i) => ({ key: `g${i}`, item })),
  );
  const [next, setNext] = useState(value.length + 1);

  return (
    <div className="flex flex-col gap-3">
      <span className="text-sm font-medium text-slate-800">{field.label}</span>
      <ul className="flex flex-col gap-3">
        {rows.map((row, index) => (
          <li key={row.key} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="flex flex-col gap-3">
              {(field.of ?? []).map((sub) => {
                const id = `${field.key}-${index}-${sub.key}`;
                const text = typeof row.item[sub.key] === "string" ? row.item[sub.key] : "";
                return (
                  <Field key={sub.key} label={sub.label} htmlFor={id}>
                    {sub.kind === "long" ? (
                      <Textarea
                        id={id}
                        name={`${field.key}[${index}][${sub.key}]`}
                        rows={3}
                        defaultValue={text}
                      />
                    ) : (
                      <Input
                        id={id}
                        name={`${field.key}[${index}][${sub.key}]`}
                        defaultValue={text}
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
          Add another
        </Button>
      </div>
    </div>
  );
}
