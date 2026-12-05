"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { Button, Field, FormSection, Input, Select, Textarea } from "@/components/admin/ui";
import { useUnsavedChanges } from "@/components/admin/use-unsaved-changes";
import { saveProject, type ProjectFormState } from "./actions";

export interface ProjectValues {
  id: string | null;
  slug: string;
  title: string;
  clientName: string;
  industry: string;
  year: string;
  summary: string;
  challenge: string;
  approach: string;
  concept: string;
  execution: string;
  externalUrl: string;
  featured: boolean;
  accent: string;
  serviceIds: string[];
  results: { label: string; value: string; isPlaceholder: boolean }[];
}

export interface ServiceOption {
  id: string;
  title: string;
}

const ACCENTS = [
  { value: "signal", label: "Blue" },
  { value: "nebula", label: "Purple" },
  { value: "ionosphere", label: "Light blue" },
  { value: "solar", label: "Orange" },
];

/** Turns a title into a web address, the same way the existing pages read. */
function slugify(input: string) {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function ProjectForm({
  values,
  services,
}: {
  values: ProjectValues;
  services: ServiceOption[];
}) {
  const [state, formAction] = useActionState<ProjectFormState, FormData>(
    saveProject.bind(null, values.id),
    {},
  );

  const [dirty, setDirty] = useState(false);
  const [title, setTitle] = useState(values.title);
  const [slug, setSlug] = useState(values.slug);
  // A published page's address is a live link; only new projects follow the
  // title automatically, so renaming a case study cannot silently break it.
  const [slugLocked] = useState(Boolean(values.id));
  /* Rows carry their own id. Keying by array index instead would leave the
     uncontrolled inputs holding the removed row's text, because React reuses
     the DOM node and `defaultValue` is only read once. */
  const [results, setResults] = useState(() =>
    (values.results.length > 0
      ? values.results
      : [{ label: "", value: "", isPlaceholder: true }]
    ).map((result, index) => ({ ...result, key: `r${index}` })),
  );
  const [nextKey, setNextKey] = useState(values.results.length + 1);

  /* A successful save clears the warning. Adjusting state during render is
     React's own pattern for reacting to a changed prop — an effect would run a
     second render pass after the browser had already painted "unsaved". */
  const [seenSave, setSeenSave] = useState(state.savedAt);
  if (state.savedAt !== seenSave) {
    setSeenSave(state.savedAt);
    setDirty(false);
  }

  useUnsavedChanges(dirty);

  const errors = state.fieldErrors ?? {};

  return (
    <form
      action={formAction}
      onChange={() => setDirty(true)}
      className="flex flex-col gap-4 pb-24"
    >
      {state.error ? (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
        >
          {state.error}
        </p>
      ) : null}

      <FormSection
        title="The basics"
        description="This is what appears on the Work page and at the top of the case study."
      >
        <Field label="Project title" htmlFor="title" required error={errors.title}>
          <Input
            id="title"
            name="title"
            value={title}
            required
            aria-invalid={Boolean(errors.title)}
            onChange={(event) => {
              setTitle(event.target.value);
              if (!slugLocked) setSlug(slugify(event.target.value));
            }}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Client name" htmlFor="clientName" required error={errors.clientName}>
            <Input
              id="clientName"
              name="clientName"
              defaultValue={values.clientName}
              required
              aria-invalid={Boolean(errors.clientName)}
            />
          </Field>

          <Field
            label="Web address"
            htmlFor="slug"
            hint={`The page will be at /work/${slug || "…"}`}
            error={errors.slug}
            required
          >
            <Input
              id="slug"
              name="slug"
              value={slug}
              required
              aria-invalid={Boolean(errors.slug)}
              onChange={(event) => setSlug(slugify(event.target.value))}
            />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field
            label="Industry"
            htmlFor="industry"
            hint="Used by the filter on the Work page."
          >
            <Input id="industry" name="industry" defaultValue={values.industry} />
          </Field>
          <Field label="Year" htmlFor="year">
            <Input id="year" name="year" defaultValue={values.year} inputMode="numeric" />
          </Field>
          <Field label="Card colour" htmlFor="accent">
            <Select id="accent" name="accent" defaultValue={values.accent}>
              {ACCENTS.map((accent) => (
                <option key={accent.value} value={accent.value}>
                  {accent.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <Field
          label="Short summary"
          htmlFor="summary"
          hint="One or two sentences. Shown on the project card and under the title."
        >
          <Textarea id="summary" name="summary" rows={3} defaultValue={values.summary} />
        </Field>

        <label className="flex items-center gap-2 text-sm text-slate-800">
          <input
            type="checkbox"
            name="featured"
            defaultChecked={values.featured}
            className="h-4 w-4 rounded border-slate-400"
          />
          Show this project on the home page
        </label>
      </FormSection>

      <FormSection
        title="The story"
        description="These four blocks are the numbered sections on the case study page. Leave any of them empty to hide it."
      >
        <Field label="The challenge" htmlFor="challenge">
          <Textarea id="challenge" name="challenge" rows={4} defaultValue={values.challenge} />
        </Field>
        <Field label="Our approach" htmlFor="approach">
          <Textarea id="approach" name="approach" rows={4} defaultValue={values.approach} />
        </Field>
        <Field label="The creative concept" htmlFor="concept">
          <Textarea id="concept" name="concept" rows={4} defaultValue={values.concept} />
        </Field>
        <Field label="Execution" htmlFor="execution">
          <Textarea id="execution" name="execution" rows={4} defaultValue={values.execution} />
        </Field>
      </FormSection>

      <FormSection
        title="Services delivered"
        description="Tick what Planet did on this project. Each one links to its service page."
      >
        {services.length === 0 ? (
          <p className="text-sm text-slate-500">
            No services exist yet. Add them under Services first.
          </p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {services.map((service) => (
              <li key={service.id}>
                <label className="flex items-center gap-2 text-sm text-slate-800">
                  <input
                    type="checkbox"
                    name="serviceIds"
                    value={service.id}
                    defaultChecked={values.serviceIds.includes(service.id)}
                    className="h-4 w-4 rounded border-slate-400"
                  />
                  {service.title}
                </label>
              </li>
            ))}
          </ul>
        )}
      </FormSection>

      <FormSection
        title="Results"
        description="The figures shown under “What moved”. Leave a row marked as an example until the client confirms the real number."
      >
        <ul className="flex flex-col gap-3">
          {results.map((result, index) => (
            <li key={result.key} className="grid gap-2 sm:grid-cols-[1fr_10rem_auto] sm:items-end">
              <Field label={`Result ${index + 1}`} htmlFor={`result-label-${index}`}>
                <Input
                  id={`result-label-${index}`}
                  name={`results[${index}][label]`}
                  placeholder="What it measures"
                  defaultValue={result.label}
                />
              </Field>
              <Field label="Figure" htmlFor={`result-value-${index}`}>
                <Input
                  id={`result-value-${index}`}
                  name={`results[${index}][value]`}
                  placeholder="e.g. 3x"
                  defaultValue={result.value}
                />
              </Field>
              <div className="flex items-center gap-3 pb-2">
                <label className="flex items-center gap-1.5 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    name={`results[${index}][isPlaceholder]`}
                    defaultChecked={result.isPlaceholder}
                    className="h-4 w-4 rounded border-slate-400"
                  />
                  Example
                </label>
                <Button
                  type="button"
                  variant="ghost"
                  aria-label={`Remove result ${index + 1}`}
                  onClick={() => {
                    setResults(results.filter((_, i) => i !== index));
                    setDirty(true);
                  }}
                >
                  Remove
                </Button>
              </div>
            </li>
          ))}
        </ul>
        <div>
          <Button
            type="button"
            onClick={() => {
              setResults([
                ...results,
                { label: "", value: "", isPlaceholder: true, key: `r${nextKey}` },
              ]);
              setNextKey(nextKey + 1);
            }}
          >
            Add a result
          </Button>
        </div>
      </FormSection>

      <FormSection title="Link" description="Optional. A live campaign or the client's own site.">
        <Field label="Web address" htmlFor="externalUrl" error={errors.externalUrl}>
          <Input
            id="externalUrl"
            name="externalUrl"
            type="url"
            placeholder="https://"
            defaultValue={values.externalUrl}
            aria-invalid={Boolean(errors.externalUrl)}
          />
        </Field>
      </FormSection>

      <SaveBar dirty={dirty} savedAt={state.savedAt} isNew={!values.id} />
    </form>
  );
}

/** Sticks to the bottom so Save is reachable from anywhere in a long form. */
function SaveBar({
  dirty,
  savedAt,
  isNew,
}: {
  dirty: boolean;
  savedAt?: number;
  isNew: boolean;
}) {
  const { pending } = useFormStatus();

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
        <Link
          href="/admin/projects"
          className="text-sm font-medium text-slate-500 hover:text-slate-900"
        >
          Back to list
        </Link>
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? "Saving…" : isNew ? "Create project" : "Save changes"}
        </Button>
      </div>
    </div>
  );
}
