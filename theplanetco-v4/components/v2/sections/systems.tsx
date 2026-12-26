"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import type { Lang, SystemProduct } from "@/content/v2/types";
import { lines, t } from "@/content/v2/types";
import { dict } from "@/content/v2/dict";

/** A designed, data-free dashboard used until a real screenshot is uploaded in the admin. */
export function SystemMock({ sys, lang }: { sys: SystemProduct; lang: Lang }) {
  const mods = lines(sys.modules, lang).slice(0, 7);
  const facts = lines(sys.facts, lang).map((f) => f.split("|"));
  const a = sys.accent || "#92C5B4";
  const bars = [42, 66, 51, 78, 60, 88, 72, 95, 70, 84, 64, 90];
  return (
    <div className="grid h-full grid-cols-[150px_1fr] text-[10px] sm:grid-cols-[170px_1fr]" style={{ background: "var(--bg)" }}>
      <aside className="border-e border-[var(--line)] p-3">
        <div className="mb-4 flex items-center gap-2">
          <span className="grid h-6 w-6 place-items-center rounded-md text-[10px] font-bold text-black" style={{ background: a }}>
            {sys.name[0]}
          </span>
          <span className="truncate text-[11px] font-semibold">{sys.name}</span>
        </div>
        <ul className="space-y-1">
          {mods.map((m, i) => (
            <li key={m} className="flex items-center gap-2 truncate rounded-md px-2 py-1.5" style={{ background: i === 0 ? `${a}22` : "transparent", color: i === 0 ? "var(--fg)" : "var(--muted)" }}>
              <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: i === 0 ? a : "var(--line-2)" }} />
              <span className="truncate">{m}</span>
            </li>
          ))}
        </ul>
      </aside>
      <div className="flex flex-col gap-3 p-4">
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-semibold">{t(sys.tagline, lang)}</span>
          <span className="rounded-full px-2 py-0.5 text-[9px]" style={{ background: `${a}22`, color: a }}>
            ● Live
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          {(facts.length ? facts : [["—", ""]]).slice(0, 4).map(([v, l], i) => (
            <div key={i} className="rounded-lg border border-[var(--line)] p-2.5" style={{ background: "var(--surface)" }}>
              <div className="text-[15px] font-bold" dir="ltr">
                {v}
              </div>
              <div className="text-[var(--muted)]">{l}</div>
            </div>
          ))}
        </div>
        <div className="flex flex-1 items-end gap-1.5 rounded-lg border border-[var(--line)] p-3" style={{ background: "var(--surface)", minHeight: 90 }}>
          {bars.map((h, i) => (
            <span key={i} className="sys-bar flex-1 rounded-t-sm" style={{ height: `${h}%`, background: i % 3 === 2 ? a : `${a}55` }} />
          ))}
        </div>
        <div className="space-y-1.5">
          {[0, 1, 2].map((r) => (
            <div key={r} className="flex items-center gap-2 rounded-md border border-[var(--line)] px-2 py-1.5">
              <span className="h-4 w-4 rounded-full" style={{ background: `${a}44` }} />
              <span className="h-1.5 flex-1 rounded bg-[var(--line-2)]" style={{ maxWidth: `${70 - r * 15}%` }} />
              <span className="rounded px-1.5 py-0.5 text-[8px]" style={{ background: r === 0 ? `${a}33` : "var(--surface-2)" }}>
                {r === 0 ? "✓" : "…"}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function SystemsShowcase({ items, lang }: { items: SystemProduct[]; lang: Lang }) {
  const d = dict(lang);
  const [i, setI] = useState(0);
  const screen = useRef<HTMLDivElement>(null);
  const sys = items[i];

  useEffect(() => {
    const el = screen.current;
    if (!el) return;
    gsap.fromTo(el, { opacity: 0, y: 30, scale: 0.98 }, { opacity: 1, y: 0, scale: 1, duration: 0.9, ease: "expo.out" });
    gsap.fromTo(el.querySelectorAll(".sys-bar"), { scaleY: 0 }, { scaleY: 1, transformOrigin: "bottom", duration: 1.1, ease: "expo.out", stagger: 0.03, delay: 0.15 });
  }, [i]);

  if (!sys) return null;
  const facts = lines(sys.facts, lang).map((f) => f.split("|"));

  return (
    <div className="grid gap-10 lg:grid-cols-12 lg:gap-14">
      <div className="lg:col-span-5">
        <div role="tablist" className="flex flex-wrap gap-2">
          {items.map((s, k) => (
            <button
              key={s.slug}
              role="tab"
              aria-selected={k === i}
              onClick={() => setI(k)}
              className={`rounded-full border px-4 py-2 text-sm font-semibold transition-all ${k === i ? "border-transparent text-black" : "border-[var(--line-2)] text-[var(--fg-2)] hover:border-[var(--fg)]"}`}
              style={k === i ? { background: s.accent || "#92C5B4" } : undefined}
              dir="ltr"
            >
              {s.name}
            </button>
          ))}
        </div>
        <div key={sys.slug} className="mt-10">
          <p className="mono flex items-center gap-2 text-[var(--muted)]">
            <span className="dot-live" /> {d.liveSystem}
          </p>
          <h3 className="display d-md mt-4" dir="ltr" style={{ textAlign: lang === "ar" ? "right" : "left" }}>
            {sys.name}
          </h3>
          <p className="mt-2 text-lg font-medium" style={{ color: sys.accent }}>
            {t(sys.tagline, lang)}
          </p>
          <p className="lead mt-5">{t(sys.description, lang)}</p>
          {facts.length > 0 && (
            <div className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--line)] sm:grid-cols-4">
              {facts.map(([v, l], k) => (
                <div key={k} className="bg-[var(--bg)] p-4">
                  <div className="display text-2xl" dir="ltr">
                    {v}
                  </div>
                  <div className="mt-1 text-xs text-[var(--muted)]">{l}</div>
                </div>
              ))}
            </div>
          )}
          <div className="mt-8 flex flex-wrap gap-2">
            {lines(sys.modules, lang).map((m) => (
              <span key={m} className="chip">
                {m}
              </span>
            ))}
          </div>
          <a href={sys.url} target="_blank" rel="noopener" className="btn btn-ghost mt-10">
            {d.openSystem} <span dir="ltr">↗</span>
          </a>
        </div>
      </div>
      <div className="lg:col-span-7">
        <div className="relative lg:sticky lg:top-28">
          <div className="pointer-events-none absolute -inset-10 rounded-full opacity-60 blur-[80px]" style={{ background: `${sys.accent}33` }} />
          <div ref={screen} className="browser relative">
            <div className="browser-bar">
              <i /> <i /> <i />
              <span dir="ltr">{sys.url.replace(/^https?:\/\//, "")}</span>
            </div>
            <div className="relative aspect-[16/10] overflow-hidden" dir={lang === "ar" ? "rtl" : "ltr"}>
              {sys.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={sys.image} alt={sys.name} className="h-full w-full object-cover object-top" />
              ) : (
                <SystemMock sys={sys} lang={lang} />
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
