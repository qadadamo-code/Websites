"use client";

import { useRef, useState } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, ArrowRight, Check, Paperclip, X } from "lucide-react";
import { projectEnquirySchema, type ProjectEnquiry } from "@/lib/validation";
import {
  budgetRanges,
  referralSources,
  serviceOptions,
  timelines,
} from "@/data/form-options";
import { site } from "@/content/site";
import { cn } from "@/lib/utils";
import { Field, describedBy, CheckboxGroup } from "@/components/ui/form-field";

type FieldName = keyof ProjectEnquiry;

const steps: { title: string; caption: string; fields: FieldName[] }[] = [
  {
    title: "Who you are",
    caption: "So we know who we're talking to.",
    fields: ["name", "company", "email", "phone", "location"],
  },
  {
    title: "What you need",
    caption: "The problem, in your words.",
    fields: ["services", "description", "goals"],
  },
  {
    title: "Shape of the work",
    caption: "Budget and timing, so we can be realistic with you.",
    fields: ["budget", "timeline", "referral", "consent"],
  },
];

const MAX_FILE_MB = 10;

export function ProjectForm() {
  const [step, setStep] = useState(0);
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string>("");
  const headingRef = useRef<HTMLHeadingElement>(null);

  const {
    register,
    handleSubmit,
    trigger,
    control,
    formState: { errors },
  } = useForm<ProjectEnquiry>({
    resolver: zodResolver(projectEnquirySchema),
    mode: "onBlur",
    defaultValues: {
      name: "",
      company: "",
      email: "",
      phone: "",
      location: "",
      services: [],
      description: "",
      goals: "",
      budget: "",
      timeline: "",
      referral: "",
      consent: false,
      website: "",
    },
  });

  const goNext = async () => {
    const valid = await trigger(steps[step].fields, { shouldFocus: true });
    if (!valid) return;
    setStep((s) => Math.min(s + 1, steps.length - 1));
    headingRef.current?.focus();
  };

  const goBack = () => {
    setStep((s) => Math.max(s - 1, 0));
    headingRef.current?.focus();
  };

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

  /**
   * Steps 1 and 2 unmount once the user reaches step 3, so an error on an
   * earlier field would otherwise block submission with nothing on screen to
   * explain why. Jump back to the first step that has a problem.
   */
  const onInvalid = (formErrors: Record<string, unknown>) => {
    const firstBadStep = steps.findIndex((s) =>
      s.fields.some((field) => field in formErrors),
    );
    if (firstBadStep >= 0 && firstBadStep !== step) {
      setStep(firstBadStep);
      headingRef.current?.focus();
    }
  };

  const onSubmit = async (values: ProjectEnquiry) => {
    setStatus("loading");
    try {
      const body = new FormData();
      Object.entries(values).forEach(([key, value]) => {
        body.append(key, Array.isArray(value) ? value.join(",") : String(value));
      });
      if (file) body.append("brief", file);

      const response = await fetch("/api/project", { method: "POST", body });
      if (!response.ok) throw new Error("Request failed");

      setStatus("success");
      headingRef.current?.focus();
    } catch {
      setStatus("error");
    }
  };

  /* ---------------------------------------------------------------- success */
  if (status === "success") {
    return (
      <div className="instrument-card flex flex-col items-start gap-5 p-8 sm:p-10">
        <span className="grid h-14 w-14 place-items-center rounded-full border border-signal/40 bg-signal/10 text-signal">
          <Check size={24} strokeWidth={1.5} aria-hidden="true" />
        </span>
        <h2 ref={headingRef} tabIndex={-1} className="t-h2 text-white">
          Brief received.
        </h2>
        <p className="t-prose text-body text-text-dim">
          Thank you — it landed. We read every enquiry ourselves and reply within two
          working days with a point of view, not a template. If it&rsquo;s urgent, email{" "}
          <a
            href={`mailto:${site.contact.email}`}
            className="text-signal underline underline-offset-4"
          >
            {site.contact.email}
          </a>
          .
        </p>
        <p className="t-mono text-text-dim">
          Prepared in {site.base.city} · {site.base.coordinates}
        </p>
      </div>
    );
  }

  const current = steps[step];

  /* ------------------------------------------------------------------ form */
  return (
    <form
      onSubmit={(event) => void handleSubmit(onSubmit, onInvalid)(event)}
      noValidate
      className="instrument-card flex flex-col gap-8 p-6 sm:p-9"
    >
      {/* Progress */}
      <div className="flex flex-col gap-4">
        <ol className="flex items-center gap-2" aria-label="Form progress">
          {steps.map((item, i) => (
            <li key={item.title} className="flex flex-1 items-center gap-2">
              <span
                className={cn(
                  "t-mono grid h-7 w-7 shrink-0 place-items-center rounded-full border transition-colors duration-200",
                  i < step && "border-signal bg-signal text-white",
                  i === step && "border-signal text-signal",
                  i > step && "border-[var(--line)] text-text-dim",
                )}
                aria-current={i === step ? "step" : undefined}
              >
                {i < step ? <Check size={12} strokeWidth={3} aria-hidden="true" /> : i + 1}
              </span>
              {i < steps.length - 1 && (
                <span
                  aria-hidden="true"
                  className={cn(
                    "h-px flex-1 transition-colors duration-300",
                    i < step ? "bg-signal" : "bg-[var(--line)]",
                  )}
                />
              )}
            </li>
          ))}
        </ol>

        <div className="flex flex-col gap-1">
          <p className="t-mono text-signal">
            Step {step + 1} of {steps.length}
          </p>
          <h2 ref={headingRef} tabIndex={-1} className="t-h3 text-white outline-none">
            {current.title}
          </h2>
          <p className="text-body-sm text-text-dim">{current.caption}</p>
        </div>
      </div>

      {/* Honeypot — visually and programmatically hidden from people */}
      <div aria-hidden="true" className="absolute left-[-9999px] h-0 w-0 overflow-hidden">
        <label htmlFor="website">Leave this field empty</label>
        <input id="website" type="text" tabIndex={-1} autoComplete="off" {...register("website")} />
      </div>

      {/* ---------------------------------------------------------- step 1 */}
      {step === 0 && (
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="name" label="Your name" required error={errors.name?.message}>
            <input
              id="name"
              autoComplete="name"
              className="field-input"
              aria-invalid={!!errors.name}
              aria-describedby={describedBy("name", errors.name?.message)}
              {...register("name")}
            />
          </Field>

          <Field id="company" label="Company" required error={errors.company?.message}>
            <input
              id="company"
              autoComplete="organization"
              className="field-input"
              aria-invalid={!!errors.company}
              aria-describedby={describedBy("company", errors.company?.message)}
              {...register("company")}
            />
          </Field>

          <Field id="email" label="Email" required error={errors.email?.message}>
            <input
              id="email"
              type="email"
              autoComplete="email"
              className="field-input"
              aria-invalid={!!errors.email}
              aria-describedby={describedBy("email", errors.email?.message)}
              {...register("email")}
            />
          </Field>

          <Field id="phone" label="Phone" required error={errors.phone?.message}>
            <input
              id="phone"
              type="tel"
              autoComplete="tel"
              className="field-input"
              aria-invalid={!!errors.phone}
              aria-describedby={describedBy("phone", errors.phone?.message)}
              {...register("phone")}
            />
          </Field>

          <Field
            id="location"
            label="Location"
            required
            hint="City and country is plenty."
            error={errors.location?.message}
            className="sm:col-span-2"
          >
            <input
              id="location"
              autoComplete="address-level2"
              className="field-input"
              aria-invalid={!!errors.location}
              aria-describedby={describedBy("location", errors.location?.message, "City and country is plenty.")}
              {...register("location")}
            />
          </Field>
        </div>
      )}

      {/* ---------------------------------------------------------- step 2 */}
      {step === 1 && (
        <div className="flex flex-col gap-6">
          <Controller
            control={control}
            name="services"
            render={({ field }) => (
              <CheckboxGroup
                legend="What do you need? *"
                options={serviceOptions}
                selected={field.value ?? []}
                onToggle={(value) => {
                  const next = field.value ?? [];
                  field.onChange(
                    next.includes(value)
                      ? next.filter((v) => v !== value)
                      : [...next, value],
                  );
                }}
                hint="Pick as many as apply. We will tell you if fewer would do."
                error={errors.services?.message}
              />
            )}
          />

          <Field
            id="description"
            label="Describe the project"
            required
            error={errors.description?.message}
          >
            <textarea
              id="description"
              rows={5}
              className="field-input resize-y"
              placeholder="What are you building, launching or fixing?"
              aria-invalid={!!errors.description}
              aria-describedby={describedBy("description", errors.description?.message)}
              {...register("description")}
            />
          </Field>

          <Field
            id="goals"
            label="What would success look like?"
            required
            hint="A number and a date if you have them."
            error={errors.goals?.message}
          >
            <textarea
              id="goals"
              rows={3}
              className="field-input resize-y"
              aria-invalid={!!errors.goals}
              aria-describedby={describedBy("goals", errors.goals?.message, "A number and a date if you have them.")}
              {...register("goals")}
            />
          </Field>
        </div>
      )}

      {/* ---------------------------------------------------------- step 3 */}
      {step === 2 && (
        <div className="flex flex-col gap-6">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field id="budget" label="Budget range" required error={errors.budget?.message}>
              <select
                id="budget"
                className="field-input"
                aria-invalid={!!errors.budget}
                aria-describedby={describedBy("budget", errors.budget?.message)}
                {...register("budget")}
              >
                <option value="">Select a range</option>
                {budgetRanges.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </Field>

            <Field id="timeline" label="Timeline" required error={errors.timeline?.message}>
              <select
                id="timeline"
                className="field-input"
                aria-invalid={!!errors.timeline}
                aria-describedby={describedBy("timeline", errors.timeline?.message)}
                {...register("timeline")}
              >
                <option value="">Select a timeline</option>
                {timelines.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </Field>

            <Field
              id="referral"
              label="How did you hear about Planet?"
              className="sm:col-span-2"
            >
              <select id="referral" className="field-input" {...register("referral")}>
                <option value="">Prefer not to say</option>
                {referralSources.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          {/* File upload */}
          <div className="flex flex-col">
            <span className="field-label">Attach a brief (optional)</span>
            <label
              htmlFor="brief"
              className="flex cursor-pointer items-center gap-3 rounded-[10px] border border-dashed border-[var(--line)] px-4 py-4 transition-colors duration-200 hover:border-signal/50"
            >
              <Paperclip size={16} strokeWidth={1.5} className="text-signal" aria-hidden="true" />
              <span className="flex-1 text-body-sm text-text-dim">
                {file ? file.name : `PDF, DOC or DECK — up to ${MAX_FILE_MB}MB`}
              </span>
              <input
                id="brief"
                type="file"
                accept=".pdf,.doc,.docx,.ppt,.pptx,.key,.zip"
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

          {/* Consent */}
          <div className="flex flex-col">
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                className="mt-1 h-4 w-4 shrink-0 accent-[#3986D3]"
                aria-invalid={!!errors.consent}
                aria-describedby={describedBy("consent", errors.consent?.message)}
                {...register("consent")}
              />
              <span className="text-body-sm text-text-dim">
                I agree that Planet may store and use these details to respond to my
                enquiry, as described in the{" "}
                <a href="/privacy-policy" className="text-signal underline underline-offset-4">
                  Privacy Policy
                </a>
                .
              </span>
            </label>
            {errors.consent && (
              <p id="consent-error" className="field-error" role="alert">
                {errors.consent.message}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Error banner */}
      {status === "error" && (
        <p
          role="alert"
          className="rounded-[10px] border border-[#e2657a]/40 bg-[#e2657a]/10 px-4 py-3 text-body-sm text-[#f0879a]"
        >
          Something went wrong sending your brief. Try again, or email{" "}
          <a href={`mailto:${site.contact.email}`} className="underline underline-offset-4">
            {site.contact.email}
          </a>
          .
        </p>
      )}

      {/* Navigation */}
      <div className="flex items-center justify-between gap-4 border-t border-[var(--line-soft)] pt-6">
        <button
          type="button"
          onClick={goBack}
          disabled={step === 0}
          className="btn btn-glass disabled:pointer-events-none disabled:opacity-40"
        >
          <ArrowLeft size={15} strokeWidth={2} aria-hidden="true" />
          Back
        </button>

        {step < steps.length - 1 ? (
          <button type="button" onClick={goNext} className="btn btn-primary">
            Continue
            <ArrowRight size={15} strokeWidth={2} aria-hidden="true" />
          </button>
        ) : (
          <button
            type="submit"
            disabled={status === "loading"}
            className="btn btn-primary disabled:opacity-70"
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
                Send the brief
                <ArrowRight size={15} strokeWidth={2} aria-hidden="true" />
              </>
            )}
          </button>
        )}
      </div>
    </form>
  );
}
