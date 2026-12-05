"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Button, buttonClass, type ButtonVariant } from "./ui";

/**
 * A destructive action that asks first.
 *
 * The confirmation is inline rather than `window.confirm`, so it can name the
 * exact item and say what will happen — "Archive Fly 29?" rather than a browser
 * dialog with no context. Escape cancels, and focus moves to the confirm button
 * so it is reachable from the keyboard.
 */
export function ConfirmButton({
  label,
  confirmLabel = "Yes, continue",
  question,
  onConfirm,
  variant = "danger",
  className = "",
}: {
  label: string;
  confirmLabel?: string;
  question: string;
  onConfirm: () => Promise<{ error?: string } | void>;
  variant?: ButtonVariant;
  className?: string;
}) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const confirmRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (asking) confirmRef.current?.focus();
  }, [asking]);

  if (!asking) {
    return (
      <>
        <button
          type="button"
          onClick={() => {
            setError(null);
            setAsking(true);
          }}
          className={buttonClass(variant, className)}
        >
          {label}
        </button>
        {error ? (
          <span role="alert" className="text-xs font-medium text-red-700">
            {error}
          </span>
        ) : null}
      </>
    );
  }

  return (
    <span
      className="inline-flex items-center gap-2 rounded-lg bg-red-50 px-2 py-1"
      onKeyDown={(event) => {
        if (event.key === "Escape") setAsking(false);
      }}
    >
      <span className="text-xs font-medium text-red-900">{question}</span>
      <Button
        ref={confirmRef}
        type="button"
        variant="danger"
        disabled={pending}
        className="!py-1"
        onClick={() =>
          startTransition(async () => {
            const result = await onConfirm();
            if (result && "error" in result && result.error) {
              setError(result.error);
              setAsking(false);
              return;
            }
            setAsking(false);
          })
        }
      >
        {pending ? "Working…" : confirmLabel}
      </Button>
      <Button type="button" variant="ghost" className="!py-1" onClick={() => setAsking(false)}>
        Cancel
      </Button>
    </span>
  );
}
