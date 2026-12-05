"use client";

import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Check, Paperclip, X } from "lucide-react";
import { applicationSchema, type Application } from "@/lib/validation";
import { vacancies } from "@/content/careers";
import { site } from "@/content/site";
import { Field, describedBy } from "@/components/ui/form-field";

const MAX_FILE_MB = 10;

export function ApplicationForm({ defaultRole = "" }: { defaultRole?: string }) {
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState("");
  const headingRef = useRef<HTMLHeadingElement>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<Application>({
    resolver: zodResolver(applicationSchema),
    mode: "onBlur",
    defaultValues: {
      name: "",
      email: "",
      phone: "",
      role: defaultRole,
      portfolio: "",
      message: "",
      consent: false,
      website: "",
    },
  });

  const onFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const picked = event.target.files?.[0] ?? null;
    setFileError("");
    if (picked && picked.size > MAX_FILE_MB * 1024 * 1024) {
      setFileError(`Keep it under ${MAX_FILE_MB}MB, or send a link instead.`);
      event.target.value = "";
      return;
    }
    setFile(picked);
  };

  const onSubmit = async (values: Application) => {
    setStatus("loading");
    try {
      const body = new FormData();
      Object.entries(values).forEach(([key, value]) => body.append(key, String(value)));
      if (file) body.append("cv", file);

      const response = await fetch("/api/careers", { method: "POST", body });
      if (!response.ok) throw new Error("Request failed");

      setStatus("success");
      reset();
      setFile(null);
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
          Transmission received.
        </h2>
        <p className="t-prose text-body text-text-dim">
          Thank you for applying. We review every application ourselves and reply either way —
          usually within a week.
        </p>
        <button type="button" onClick={() => setStatus("idle")} className="btn btn-glass">
          Apply for another role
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
        <p className="t-mono text-signal">Application form</p>
        <h2 ref={headingRef} tabIndex={-1} className="t-h3 text-white outline-none">
          Apply to join
        </h2>
      </div>

      {/* Honeypot */}
      <div aria-hidden="true" className="absolute left-[-9999px] h-0 w-0 overflow-hidden">
        <label htmlFor="a-website">Leave this field empty</label>
        <input id="a-website" type="text" tabIndex={-1} autoComplete="off" {...register("website")} />
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="a-name" label="Your name" required error={errors.name?.message}>
          <input
            id="a-name"
            autoComplete="name"
            className="field-input"
            aria-invalid={!!errors.name}
            aria-describedby={describedBy("a-name", errors.name?.message)}
            {...register("name")}
          />
        </Field>

        <Field id="a-email" label="Email" required error={errors.email?.message}>
          <input
            id="a-email"
            type="email"
            autoComplete="email"
            className="field-input"
            aria-invalid={!!errors.email}
            aria-describedby={describedBy("a-email", errors.email?.message)}
            {...register("email")}
          />
        </Field>

        <Field id="a-phone" label="Phone" required error={errors.phone?.message}>
          <input
            id="a-phone"
            type="tel"
            autoComplete="tel"
            className="field-input"
            aria-invalid={!!errors.phone}
            aria-describedby={describedBy("a-phone", errors.phone?.message)}
            {...register("phone")}
          />
        </Field>

        <Field id="a-role" label="Role" required error={errors.role?.message}>
          <select
            id="a-role"
            className="field-input"
            aria-invalid={!!errors.role}
            aria-describedby={describedBy("a-role", errors.role?.message)}
            {...register("role")}
          >
            <option value="">Choose a role</option>
            {vacancies.map((vacancy) => (
              <option key={vacancy.slug} value={vacancy.title}>
                {vacancy.title}
              </option>
            ))}
          </select>
        </Field>

        <Field
          id="a-portfolio"
          label="Portfolio or LinkedIn"
          hint="A link tells us more than a CV."
          error={errors.portfolio?.message}
          className="sm:col-span-2"
        >
          <input
            id="a-portfolio"
            type="url"
            inputMode="url"
            placeholder="https://"
            className="field-input"
            aria-invalid={!!errors.portfolio}
            aria-describedby={describedBy(
              "a-portfolio",
              errors.portfolio?.message,
              "A link tells us more than a CV.",
            )}
            {...register("portfolio")}
          />
        </Field>

        <Field
          id="a-message"
          label="Why Planet?"
          required
          error={errors.message?.message}
          className="sm:col-span-2"
        >
          <textarea
            id="a-message"
            rows={5}
            className="field-input resize-y"
            placeholder="What you'd bring, and what you want to get better at."
            aria-invalid={!!errors.message}
            aria-describedby={describedBy("a-message", errors.message?.message)}
            {...register("message")}
          />
        </Field>
      </div>

      {/* CV upload */}
      <div className="flex flex-col">
        <span className="field-label">Attach a CV (optional)</span>
        <label
          htmlFor="cv"
          className="flex cursor-pointer items-center gap-3 rounded-[10px] border border-dashed border-[var(--line)] px-4 py-4 transition-colors duration-200 hover:border-signal/50"
        >
          <Paperclip size={16} strokeWidth={1.5} className="text-signal" aria-hidden="true" />
          <span className="flex-1 text-body-sm text-text-dim">
            {file ? file.name : `PDF or DOC — up to ${MAX_FILE_MB}MB`}
          </span>
          <input
            id="cv"
            type="file"
            accept=".pdf,.doc,.docx"
            onChange={onFileChange}
            className="sr-only"
          />
          {file && (
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                setFile(null);
              }}
              aria-label="Remove attached file"
              className="text-text-dim transition-colors duration-200 hover:text-white"
            >
              <X size={15} strokeWidth={2} />
            </button>
          )}
        </label>
        {fileError && (
          <p className="field-error" role="alert">
            {fileError}
          </p>
        )}
      </div>

      <div className="flex flex-col">
        <label className="flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            className="mt-1 h-4 w-4 shrink-0 accent-[#3986D3]"
            aria-invalid={!!errors.consent}
            aria-describedby={describedBy("a-consent", errors.consent?.message)}
            {...register("consent")}
          />
          <span className="text-body-sm text-text-dim">
            I agree that Planet may store these details to process my application, as
            described in the{" "}
            <a href="/privacy-policy" className="text-signal underline underline-offset-4">
              Privacy Policy
            </a>
            .
          </span>
        </label>
        {errors.consent && (
          <p id="a-consent-error" className="field-error" role="alert">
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
            Send application
            <ArrowRight size={15} strokeWidth={2} aria-hidden="true" />
          </>
        )}
      </button>
    </form>
  );
}
