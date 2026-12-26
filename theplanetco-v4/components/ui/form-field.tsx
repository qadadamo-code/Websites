"use client";

import { AlertCircle } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface FieldProps {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  required?: boolean;
  className?: string;
  children: ReactNode;
}

/**
 * Field wrapper — associates label, hint and error with the control via
 * `aria-describedby`, which the caller spreads onto the input.
 */
export function Field({
  id,
  label,
  error,
  hint,
  required,
  className,
  children,
}: FieldProps) {
  return (
    <div className={cn("flex flex-col", className)}>
      <label htmlFor={id} className="field-label">
        {label}
        {required && (
          <span className="ml-1 text-signal" aria-hidden="true">
            *
          </span>
        )}
      </label>

      {children}

      {hint && !error && (
        <p id={`${id}-hint`} className="mt-1.5 text-[0.8125rem] text-text-dim">
          {hint}
        </p>
      )}

      {error && (
        <p id={`${id}-error`} className="field-error" role="alert">
          <AlertCircle size={13} strokeWidth={2} aria-hidden="true" />
          {error}
        </p>
      )}
    </div>
  );
}

/** Builds the aria-describedby value for a field. */
export function describedBy(id: string, error?: string, hint?: string) {
  const ids = [error ? `${id}-error` : null, !error && hint ? `${id}-hint` : null].filter(
    Boolean,
  );
  return ids.length ? ids.join(" ") : undefined;
}

interface CheckboxGroupProps {
  legend: string;
  options: { value: string; label: string }[];
  selected: string[];
  onToggle: (value: string) => void;
  error?: string;
  hint?: string;
}

export function CheckboxGroup({
  legend,
  options,
  selected,
  onToggle,
  error,
  hint,
}: CheckboxGroupProps) {
  return (
    <fieldset>
      <legend className="field-label">{legend}</legend>

      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const checked = selected.includes(option.value);
          return (
            <label
              key={option.value}
              className={cn(
                "cursor-pointer rounded-full border px-4 py-2 text-[0.8125rem] transition-all duration-200",
                checked
                  ? "border-signal bg-signal/15 text-white"
                  : "border-[var(--line)] text-text-dim hover:border-signal/40 hover:text-white",
              )}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => onToggle(option.value)}
                className="sr-only"
              />
              {option.label}
            </label>
          );
        })}
      </div>

      {hint && !error && (
        <p className="mt-2 text-[0.8125rem] text-text-dim">{hint}</p>
      )}
      {error && (
        <p className="field-error" role="alert">
          <AlertCircle size={13} strokeWidth={2} aria-hidden="true" />
          {error}
        </p>
      )}
    </fieldset>
  );
}
