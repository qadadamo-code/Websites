"use client";

import { useState, type FormEvent } from "react";
import { ArrowRight, Check, AlertCircle } from "lucide-react";

type Status = "idle" | "loading" | "success" | "error";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function NewsletterForm() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState("");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!emailPattern.test(email)) {
      setStatus("error");
      setMessage("Enter a valid email address.");
      return;
    }

    setStatus("loading");
    setMessage("");

    try {
      const response = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });

      if (!response.ok) throw new Error("Request failed");

      setStatus("success");
      setMessage("You're on the list. Check your inbox to confirm.");
      setEmail("");
    } catch {
      setStatus("error");
      setMessage("Something went wrong. Try again, or email us directly.");
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="w-full max-w-md">
      <div className="flex flex-col gap-2">
        <label htmlFor="newsletter-email" className="sr-only">
          Email address
        </label>
        <div className="flex gap-2">
          <input
            id="newsletter-email"
            type="email"
            name="email"
            autoComplete="email"
            placeholder="you@company.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (status !== "idle") setStatus("idle");
            }}
            aria-invalid={status === "error"}
            aria-describedby="newsletter-status"
            className="field-input flex-1"
            required
          />
          <button
            type="submit"
            disabled={status === "loading"}
            className="btn btn-primary shrink-0 !px-4 disabled:opacity-60"
            aria-label="Subscribe to Orbit Notes"
          >
            {status === "loading" ? (
              <span
                aria-hidden="true"
                className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white"
              />
            ) : status === "success" ? (
              <Check size={16} strokeWidth={2} aria-hidden="true" />
            ) : (
              <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />
            )}
          </button>
        </div>

        <p
          id="newsletter-status"
          role="status"
          aria-live="polite"
          className="min-h-[1.25rem] text-[0.8125rem]"
        >
          {status === "error" && (
            <span className="inline-flex items-center gap-1.5 text-[#f0879a]">
              <AlertCircle size={13} aria-hidden="true" />
              {message}
            </span>
          )}
          {status === "success" && (
            <span className="inline-flex items-center gap-1.5 text-ionosphere">
              <Check size={13} aria-hidden="true" />
              {message}
            </span>
          )}
        </p>
      </div>
    </form>
  );
}
