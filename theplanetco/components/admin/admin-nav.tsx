"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * Admin sidebar.
 *
 * Sections that are not built yet are shown but not linked. Listing them as
 * live links meant clicking "Pages" landed on the public site's 404 — no way
 * back, and no clue whether it was broken or unfinished.
 */
export interface NavItem {
  href: string;
  label: string;
  ready: boolean;
}

export function AdminNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();

  return (
    <nav className="mt-4 flex flex-col gap-0.5" aria-label="Admin sections">
      {items.map((item) => {
        if (!item.ready) {
          return (
            <span
              key={item.label}
              className="flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium text-slate-400"
            >
              {item.label}
              <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[0.625rem] font-semibold uppercase tracking-wide text-slate-500">
                soon
              </span>
            </span>
          );
        }

        const active =
          item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
              active
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:bg-white hover:text-slate-900"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
