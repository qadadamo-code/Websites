"use client";

import { useEffect, useState } from "react";
import type { Lang } from "@/content/v2/types";

type Info = { id: string; ar: string; en: string; n: number; total: number; all: { id: string; ar: string; en: string; hero: string }[] };

/** Brand mark used by the loader: the P stroke and its dot. */
export function SkinLoader() {
  return (
    <div className="skin-loader" aria-hidden>
      <svg className="sl-mark" viewBox="0 0 80 80" fill="none">
        <path d="M18 70V12h24c12 0 21 8.5 21 20s-9 20-21 20H30" stroke="currentColor" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="62" cy="66" r="6.5" fill="var(--color-mint)" />
      </svg>
      <span className="sl-count" />
      <span className="sl-name">Planet Creative Marketing</span>
    </div>
  );
}

/** Small chip that names this visit's theme, with "next theme" and the full list. */
export function SkinChip({ lang }: { lang: Lang }) {
  const [s, setS] = useState<Info | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    setS(((window as unknown as { __skin?: Info }).__skin) ?? null);
  }, []);
  if (!s) return null;
  const go = (id: string) => {
    const u = new URL(location.href);
    u.searchParams.set("skin", id);
    location.href = u.toString();
  };
  const next = s.all[s.n % s.total];
  const ar = lang === "ar";
  return (
    <>
      <div className="skin-chip" dir={ar ? "rtl" : "ltr"}>
        <span className="mono text-[11px] text-[var(--muted)]" dir="ltr">
          {String(s.n).padStart(2, "0")}/{s.total}
        </span>
        <span className="sc-name font-medium">{ar ? s.ar : s.en}</span>
        <button type="button" className="sc-all" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          {ar ? "كل الثيمات" : "All themes"}
        </button>
        <button type="button" onClick={() => go(next.id)}>
          {ar ? "التالي" : "Next"} <span aria-hidden>{ar ? "←" : "→"}</span>
        </button>
      </div>
      {open && (
        <div className="skin-sheet" dir={ar ? "rtl" : "ltr"} role="dialog" aria-label={ar ? "الثيمات" : "Themes"}>
          <p className="mb-3 px-2 text-sm text-[var(--muted)]">{ar ? "كل زيارة بثيم مختلف. اختر واحد تشوفه الآن:" : "Every visit gets a different theme. Pick one to see now:"}</p>
          <div className="grid grid-cols-2 gap-1 sm:grid-cols-3">
            {s.all.map((x, i) => (
              <a key={x.id} href={`?skin=${x.id}`} aria-current={x.id === s.id ? "true" : undefined} onClick={(e) => { e.preventDefault(); go(x.id); }}>
                <span>{ar ? x.ar : x.en}</span>
                <span className="mono text-[10px] text-[var(--muted)]" dir="ltr">{String(i + 1).padStart(2, "0")}</span>
              </a>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
