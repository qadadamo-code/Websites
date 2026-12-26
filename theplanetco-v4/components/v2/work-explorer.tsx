"use client";

import { useEffect, useState } from "react";
import gsap from "gsap";
import type { Clip, Discipline, Lang, Project, WebsiteShot } from "@/content/v2/types";
import { t } from "@/content/v2/types";
import { dict } from "@/content/v2/dict";
import { WebCard, WorkCard } from "./blocks";
import { InViewVideo } from "./bits";

const FILTERS: (Discipline | "all")[] = ["all", "social", "web", "systems", "film", "brand"];

export function WorkExplorer({ lang, projects, websites, clips }: { lang: Lang; projects: Project[]; websites: WebsiteShot[]; clips: Clip[] }) {
  const d = dict(lang);
  const [f, setF] = useState<Discipline | "all">("all");

  useEffect(() => {
    const q = new URLSearchParams(location.search).get("d") as Discipline | null;
    if (q && FILTERS.includes(q)) setF(q);
  }, []);

  useEffect(() => {
    const url = new URL(location.href);
    if (f === "all") url.searchParams.delete("d");
    else url.searchParams.set("d", f);
    history.replaceState(null, "", url);
    gsap.fromTo("[data-wi]", { y: 40, opacity: 0 }, { y: 0, opacity: 1, duration: 0.9, ease: "expo.out", stagger: 0.04 });
  }, [f]);

  const list = f === "all" || f === "web" || f === "film" ? projects : projects.filter((p) => p.disciplines.includes(f));
  const showProjects = f !== "web" && f !== "film";
  const showWeb = f === "all" || f === "web";
  const showFilm = f === "all" || f === "film";

  const label = (x: Discipline | "all") => (x === "all" ? d.all : d.disciplineNames[x]);
  const count = (x: Discipline | "all") => (x === "all" ? projects.length + websites.length : x === "web" ? websites.length : x === "film" ? clips.length : projects.filter((p) => p.disciplines.includes(x)).length);

  return (
    <div>
      <div className="no-scrollbar sticky top-[76px] z-30 -mx-[clamp(1.25rem,4vw,3.5rem)] flex gap-2 overflow-x-auto px-[clamp(1.25rem,4vw,3.5rem)] py-4 glass">
        {FILTERS.map((x) => (
          <button key={x} onClick={() => setF(x)} className={`chip h-10 px-4 text-sm transition-colors ${f === x ? "!border-transparent bg-[var(--color-mint)] !text-black" : "hover:border-[var(--fg)]"}`}>
            {label(x)} <span className="num opacity-60">{count(x)}</span>
          </button>
        ))}
      </div>

      {showProjects && (
        <div className="mt-12 grid gap-x-6 gap-y-14 md:grid-cols-2 xl:grid-cols-3">
          {list.map((p) => (
            <div key={p.slug} data-wi>
              <WorkCard p={p} lang={lang} />
            </div>
          ))}
        </div>
      )}

      {showWeb && (
        <div className="mt-24">
          <h2 className="display d-md">{d.sections.web}</h2>
          <div className="mt-10 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {websites.map((w) => (
              <div key={w.slug} data-wi>
                <WebCard w={w} lang={lang} />
              </div>
            ))}
          </div>
        </div>
      )}

      {showFilm && (
        <div className="mt-24">
          <h2 className="display d-md">{d.sections.film}</h2>
          <div className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {clips.map((c) => (
              <figure key={c.slug} data-wi className="relative aspect-[9/16] overflow-hidden rounded-[18px] border border-[var(--line)] bg-[var(--bg-2)]">
                <InViewVideo src={c.video} poster={c.poster} className="h-full w-full object-cover" />
                <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-3 text-white">
                  <p className="text-xs font-semibold">{t(c.title, lang)}</p>
                  <p className="text-[11px] text-white/70">{c.client}</p>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
