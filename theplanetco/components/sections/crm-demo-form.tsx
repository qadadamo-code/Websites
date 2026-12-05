"use client";

import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Check } from "lucide-react";
import { crmDemoSchema, type CrmDemo } from "@/lib/validation";
import { site } from "@/content/site";
import { Field, describedBy } from "@/components/ui/form-field";

/** Indicative bands only — nothing here implies a price tier. */
const teamSizes = [
  { value: "1-3", label: "1–3 people" },
  { value: "4-10", label: "4–10 people" },
  { value: "11-25", label: "11–25 people" },
  { value: "26-plus", label: "26+ people" },
];

/**
 * CRM demo request.
 *
 * No pricing is shown or collected: commercial terms are quoted per team, so
 * the form gathers only what is needed to have that conversation.
 */
export function CrmDemoForm() {
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const headingRef = useRef<HTMLHeadingElement>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CrmDemo>({
    resolver: zodResolver(crmDemoSchema),
    mode: "onBlur",
    defaultValues: {
      name: "",
      company: "",
      email: "",
      phone: "",
      teamSize: "",
      message: "",
      consent: false,
      website: "",
    },
  });

  const onSubmit = async (values: CrmDemo) => {
    setStatus("loading");
    try {
      const response = await fetch("/api/crm-demo", {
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
          Demo requested.
        </h3>
        <p className="t-prose text-body text-text-dim">
          We&rsquo;ll be in touch within two working days to arrange a walkthrough
          and talk through what a licence would look like for your team.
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
        <p className="t-mono text-signal">Sales CRM</p>
        <h3 ref={headingRef} tabIndex={-1} className="t-h3 text-white outline-none">
          Request a demo
        </h3>
        <p className="text-body-sm text-text-dim">
          A walkthrough using your own sales, not a generic demo.
        </p>
      </div>

      {/* Honeypot */}
      <div aria-hidden="true" className="absolute left-[-9999px] h-0 w-0 overflow-hidden">
        <label htmlFor="crm-website">Leave this field empty</label>
        <input id="crm-website" type="text" tabIndex={-1} autoComplete="off" {...register("website")} />
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="crm-name" label="Your name" required error={errors.name?.message}>
          <input
            id="crm-name"
            autoComplete="name"
            className="field-input"
            aria-invalid={!!errors.name}
            aria-describedby={describedBy("crm-name", errors.name?.message)}
            {...register("name")}
          />
        </Field>

        <Field id="crm-company" label="Company" required error={errors.company?.message}>
          <input
            id="crm-company"
            autoComplete="organization"
            className="field-input"
            aria-invalid={!!errors.company}
            aria-describedby={describedBy("crm-company", errors.company?.message)}
            {...register("company")}
          />
        </Field>

        <Field id="crm-email" label="Work email" required error={errors.email?.message}>
          <input
            id="crm-email"
            type="email"
            autoComplete="email"
            className="field-input"
            aria-invalid={!!errors.email}
            aria-describedby={describedBy("crm-email", errors.email?.message)}
            {...register("email")}
          />
        </Field>

        <Field id="crm-phone" label="Phone" required error={errors.phone?.message}>
          <input
            id="crm-phone"
            type="tel"
            autoComplete="tel"
            className="field-input"
            aria-invalid={!!errors.phone}
            aria-describedby={describedBy("crm-phone", errors.phone?.message)}
            {...register("phone")}
          />
        </Field>

        <Field
          id="crm-team"
          label="How many people sell?"
          required
          error={errors.teamSize?.message}
        >
          <select
            id="crm-team"
            className="field-input"
            aria-invalid={!!errors.teamSize}
            aria-describedby={describedBy("crm-team", errors.teamSize?.message)}
            {...register("teamSize")}
          >
            <option value="">Select a range</option>
            {teamSizes.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </Field>

        <Field
          id="crm-message"
          label="What are you using today?"
          hint="Spreadsheets, another CRM, nothing yet — all useful to know."
          className="sm:col-span-2"
        >
          <textarea
            id="crm-message"
            rows={3}
            className="field-input resize-y"
            aria-describedby={describedBy(
              "crm-message",
              undefined,
              "Spreadsheets, another CRM, nothing yet — all useful to know.",
            )}
            {...register("message")}
          />
        </Field>
      </div>

      <div className="flex flex-col">
        <label className="flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            className="mt-1 h-4 w-4 shrink-0 accent-[#3986D3]"
            aria-invalid={!!errors.consent}
            aria-describedby={describedBy("crm-consent", errors.consent?.message)}
            {...register("consent")}
          />
          <span className="text-body-sm text-text-dim">
            I agree that Planet may store and use these details to respond, as
            described in the{" "}
            <a href="/privacy-policy" className="text-signal underline underline-offset-4">
              Privacy Policy
            </a>
            .
          </span>
        </label>
        {errors.consent && (
          <p id="crm-consent-error" className="field-error" role="alert">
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
            Request a demo
            <ArrowRight size={15} strokeWidth={2} aria-hidden="true" />
          </>
        )}
      </button>
    </form>
  );
}
