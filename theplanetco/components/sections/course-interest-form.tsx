"use client";

import { useRef, useState } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Check } from "lucide-react";
import { courseInterestSchema, type CourseInterest } from "@/lib/validation";
import { courseCategories } from "@/content/courses";
import { site } from "@/content/site";
import { Field, describedBy, CheckboxGroup } from "@/components/ui/form-field";

/**
 * Course interest register.
 *
 * Deliberately not called a sign-up: nothing can be bought yet, so the form
 * only records who wants to hear when it opens and which subjects they care
 * about. Posts to /api/course-interest, which hands off through the same
 * delivery adapter as every other form.
 */
export function CourseInterestForm() {
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const headingRef = useRef<HTMLHeadingElement>(null);

  const {
    register,
    handleSubmit,
    control,
    reset,
    formState: { errors },
  } = useForm<CourseInterest>({
    resolver: zodResolver(courseInterestSchema),
    mode: "onBlur",
    defaultValues: { name: "", email: "", subjects: [], consent: false, website: "" },
  });

  const onSubmit = async (values: CourseInterest) => {
    setStatus("loading");
    try {
      const response = await fetch("/api/course-interest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      if (!response.ok) throw new Error("Request failed");
      setStatus("success");
      reset();
      headingRef.current?.focus();
    } catch {
      setStatus("error");
    }
  };

  if (status === "success") {
    return (
      <div className="instrument-card flex flex-col items-start gap-5 p-8 sm:p-10">
        <span className="grid h-14 w-14 place-items-center rounded-full border border-signal/40 bg-signal/10 text-signal">
          <Check size={24} strokeWidth={1.5} aria-hidden="true" />
        </span>
        <h3 ref={headingRef} tabIndex={-1} className="t-h2 text-white outline-none">
          You&rsquo;re on the list.
        </h3>
        <p className="t-prose text-body text-text-dim">
          We&rsquo;ll email you once the platform opens and the catalogue is
          confirmed. No newsletter, no sequence — just the launch.
        </p>
      </div>
    );
  }

  return (
    <form
      onSubmit={(event) => void handleSubmit(onSubmit)(event)}
      noValidate
      className="instrument-card flex flex-col gap-6 p-6 sm:p-9"
    >
      <div className="flex flex-col gap-1">
        <p className="t-mono text-signal">Register interest</p>
        <h3 ref={headingRef} tabIndex={-1} className="t-h3 text-white outline-none">
          Tell us what you want to learn
        </h3>
        <p className="text-body-sm text-text-dim">
          Nothing is on sale yet — this just tells us which subjects to build first.
        </p>
      </div>

      {/* Honeypot */}
      <div aria-hidden="true" className="absolute left-[-9999px] h-0 w-0 overflow-hidden">
        <label htmlFor="ci-website">Leave this field empty</label>
        <input id="ci-website" type="text" tabIndex={-1} autoComplete="off" {...register("website")} />
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="ci-name" label="Your name" required error={errors.name?.message}>
          <input
            id="ci-name"
            autoComplete="name"
            className="field-input"
            aria-invalid={!!errors.name}
            aria-describedby={describedBy("ci-name", errors.name?.message)}
            {...register("name")}
          />
        </Field>

        <Field id="ci-email" label="Email" required error={errors.email?.message}>
          <input
            id="ci-email"
            type="email"
            autoComplete="email"
            className="field-input"
            aria-invalid={!!errors.email}
            aria-describedby={describedBy("ci-email", errors.email?.message)}
            {...register("email")}
          />
        </Field>
      </div>

      <Controller
        control={control}
        name="subjects"
        render={({ field }) => (
          <CheckboxGroup
            legend="Subjects you're interested in *"
            options={courseCategories.map((c) => ({ value: c, label: c }))}
            selected={field.value ?? []}
            onToggle={(value) => {
              const next = field.value ?? [];
              field.onChange(
                next.includes(value)
                  ? next.filter((v) => v !== value)
                  : [...next, value],
              );
            }}
            error={errors.subjects?.message}
          />
        )}
      />

      <div className="flex flex-col">
        <label className="flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            className="mt-1 h-4 w-4 shrink-0 accent-[#3986D3]"
            aria-invalid={!!errors.consent}
            aria-describedby={describedBy("ci-consent", errors.consent?.message)}
            {...register("consent")}
          />
          <span className="text-body-sm text-text-dim">
            I agree that Planet may email me about the learning platform, as
            described in the{" "}
            <a href="/privacy-policy" className="text-signal underline underline-offset-4">
              Privacy Policy
            </a>
            .
          </span>
        </label>
        {errors.consent && (
          <p id="ci-consent-error" className="field-error" role="alert">
            {errors.consent.message}
          </p>
        )}
      </div>

      {status === "error" && (
        <p
          role="alert"
          className="rounded-[10px] border border-[#e2657a]/40 bg-[#e2657a]/10 px-4 py-3 text-body-sm text-[#f0879a]"
        >
          Couldn&rsquo;t send that. Try again, or email{" "}
          <a href={`mailto:${site.contact.email}`} className="underline underline-offset-4">
            {site.contact.email}
          </a>
          .
        </p>
      )}

      <button
        type="submit"
        disabled={status === "loading"}
        className="btn btn-primary self-start disabled:opacity-70"
      >
        {status === "loading" ? (
          <>
            <span
              aria-hidden="true"
              className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white"
            />
            Sending
          </>
        ) : (
          <>
            Notify me
            <ArrowRight size={15} strokeWidth={2} aria-hidden="true" />
          </>
        )}
      </button>
    </form>
  );
}
