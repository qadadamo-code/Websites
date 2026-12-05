"use client";

import { useId, useState } from "react";
import { Plus } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface AccordionItemData {
  id: string;
  /** Mono index, e.g. "01". */
  index?: string;
  title: string;
  content: ReactNode;
}

interface AccordionProps {
  items: AccordionItemData[];
  tone?: "dark" | "light";
  /** id of the item open on first render. */
  defaultOpen?: string;
  className?: string;
}

/**
 * Accessible accordion — button headers with aria-expanded/aria-controls,
 * panels labelled by their trigger. Keyboard operable by default.
 */
export function Accordion({
  items,
  tone = "dark",
  defaultOpen,
  className,
}: AccordionProps) {
  const [open, setOpen] = useState<string | null>(defaultOpen ?? null);
  const baseId = useId();
  const isDark = tone === "dark";

  return (
    <div className={cn("flex flex-col", className)}>
      {items.map((item) => {
        const expanded = open === item.id;
        const triggerId = `${baseId}-${item.id}-trigger`;
        const panelId = `${baseId}-${item.id}-panel`;

        return (
          <div
            key={item.id}
            className={cn(
              "border-t last:border-b",
              isDark ? "border-[var(--line)]" : "border-[var(--line-light)]",
            )}
          >
            <h3>
              <button
                type="button"
                id={triggerId}
                aria-expanded={expanded}
                aria-controls={panelId}
                onClick={() => setOpen(expanded ? null : item.id)}
                className={cn(
                  "group flex w-full items-center gap-5 py-6 text-left transition-colors duration-200",
                  isDark ? "hover:text-white" : "hover:text-signal",
                )}
              >
                {item.index && (
                  <span
                    className={cn(
                      "t-mono shrink-0",
                      isDark ? "text-signal" : "text-nebula",
                    )}
                  >
                    {item.index}
                  </span>
                )}
                <span
                  className={cn(
                    "t-h3 flex-1 text-[1.125rem] sm:text-h3",
                    isDark ? "text-white" : "text-ink",
                  )}
                >
                  {item.title}
                </span>
                <span
                  aria-hidden="true"
                  className={cn(
                    "grid h-8 w-8 shrink-0 place-items-center rounded-full border transition-transform duration-200",
                    isDark
                      ? "border-[var(--line)] text-ionosphere"
                      : "border-[var(--line-light)] text-signal",
                    expanded && "rotate-45",
                  )}
                >
                  <Plus size={15} strokeWidth={1.5} />
                </span>
              </button>
            </h3>

            <div
              id={panelId}
              role="region"
              aria-labelledby={triggerId}
              hidden={!expanded}
              className="pb-7"
            >
              <div
                className={cn(
                  "t-prose text-body-sm",
                  isDark ? "text-text-dim" : "text-ink/70",
                )}
              >
                {item.content}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
