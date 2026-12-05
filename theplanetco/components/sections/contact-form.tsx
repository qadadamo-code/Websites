"use client";

import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Check } from "lucide-react";
import { contactSchema, type ContactEnquiry } from "@/lib/validation";
import { contactSubjects } from "@/data/form-options";
import { site } from "@/content/site";
import { Field, describedBy } from "@/components/ui/form-field";

export function ContactForm() {
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const headingRef = useRef<HTMLHeadingElement>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ContactEnquiry>({
    resolver: zodResolver(contactSchema),
    mode: "onBlur",
    defaultValues: {
      name: "",
      email: "",
      company: "",
      subject: "",
      message: "",
      consent: false,
      website: "",
    },
  });

  const onSubmit = async (values: ContactEnquiry) => {
    setStatus("loading");
    try {
      const response = await fetch("/api/contact", {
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
        <h2 ref={headingRef} tabIndex={-1} className="t-h2 text-white outline-none">
          Message sent.
        </h2>
        <p className="t-prose text-body text-text-dim">
          Thank you. We read everything ourselves and usually reply within two working days.
        </p>
        <button
          type="button"
          onClick={() => setStatus("idle")}
          className="btn btn-glass"
        >
          Send another
        </button>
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
        <h2 ref={headingRef} tabIndex={-1} className="t-h3 text-white outline-none">
          Send us a message
        </h2>
        <p className="text-body-sm text-text-dim">
          For project briefs, the{" "}
          <a href="/start-a-project" className="text-signal underline underline-offset-4">
            project form
          </a>{" "}
          gets you a faster, better answer.
        </p>
      </div>

      {/* Honeypot */}
      <div aria-hidden="true" className="absolute left-[-9999px] h-0 w-0 overflow-hidden">
        <label htmlFor="contact-website">Leave this field empty</label>
        <input id="contact-website" type="text" tabIndex={-1} autoComplete="off" {...register("website")} />
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="c-name" label="Your name" required error={errors.name?.message}>
          <input
            id="c-name"
            autoComplete="name"
            className="field-input"
            aria-invalid={!!errors.name}
            aria-describedby={describedBy("c-name", errors.name?.message)}
            {...register("name")}
          />
        </Field>

        <Field id="c-email" label="Email" required error={errors.email?.message}>
          <input
            id="c-email"
            type="email"
            autoComplete="email"
            className="field-input"
            aria-invalid={!!errors.email}
            aria-describedby={describedBy("c-email", errors.email?.message)}
            {...register("email")}
          />
        </Field>

        <Field id="c-company" label="Company" error={errors.company?.message}>
          <input
            id="c-company"
            autoComplete="organization"
            className="field-input"
            {...register("company")}
          />
        </Field>

        <Field id="c-subject" label="Subject" required error={errors.subject?.message}>
          <select
            id="c-subject"
            className="field-input"
            aria-invalid={!!errors.subject}
            aria-describedby={describedBy("c-subject", errors.subject?.message)}
            {...register("subject")}
          >
            <option value="">Choose a subject</option>
            {contactSubjects.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </Field>

        <Field
          id="c-message"
          label="Message"
          required
          error={errors.message?.message}
          className="sm:col-span-2"
        >
          <textarea
            id="c-message"
            rows={5}
            className="field-input resize-y"
            aria-invalid={!!errors.message}
            aria-describedby={describedBy("c-message", errors.message?.message)}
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
            aria-describedby={describedBy("c-consent", errors.consent?.message)}
            {...register("consent")}
          />
          <span className="text-body-sm text-text-dim">
            I agree that Planet may store and use these details to respond, as described in
            the{" "}
            <a href="/privacy-policy" className="text-signal underline underline-offset-4">
              Privacy Policy
            </a>
            .
          </span>
        </label>
        {errors.consent && (
          <p id="c-consent-error" className="field-error" role="alert">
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
            Send message
            <ArrowRight size={15} strokeWidth={2} aria-hidden="true" />
          </>
        )}
      </button>
    </form>
  );
}
