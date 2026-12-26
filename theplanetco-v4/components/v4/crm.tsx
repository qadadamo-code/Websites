"use client";

/* Live Planet CRM sections. They render the build-time snapshot first, then refresh from the
   public feed in the browser, so staff, clients, studio work and updates follow the CRM. */

import { useEffect, useState } from "react";
import type { Lang, TeamMember } from "@/content/v2/types";
import { TeamCard } from "../v2/blocks";
import { cleanFeed, FEED_URL, isLead, type CrmClient, type CrmMember, type CrmUpdate, type CrmWork, type Feed } from "@/lib/crm";

let live: Promise<Feed | null> | null = null;
function useFeed(initial: Feed): Feed {
  const [f, setF] = useState(initial);
  useEffect(() => {
    if (!live) live = fetch(FEED_URL, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((j) => (j ? cleanFeed(j) : null)).catch(() => null);
    let on = true;
    live.then((x) => on && x && x.team.length && setF(x));
    return () => {
      on = false;
    };
  }, []);
  return f;
}

const toMember = (m: CrmMember): TeamMember => ({
  slug: m.id,
  name: { ar: m.name || m.nameEn, en: m.nameEn || m.name },
  role: { ar: m.title, en: m.title },
  group: "creative",
  photo: m.photo && m.photoUrl ? m.photoUrl : "",
  lead: isLead(m),
});

export function CrmTeam({ initial, lang, all = false }: { initial: Feed; lang: Lang; all?: boolean }) {
  const f = useFeed(initial);
  const team = f.team.map(toMember);
  const leaders = team.filter((m) => m.lead);
  const rest = team.filter((m) => !m.lead);
  if (!team.length) return null;
  return (
    <>
      <div className="mt-16 grid grid-cols-2 gap-5 lg:grid-cols-3">
        {leaders.map((m) => (
          <TeamCard key={m.slug} m={m} lang={lang} big />
        ))}
      </div>
      <div className={`mt-10 grid grid-cols-2 gap-4 sm:grid-cols-4 ${all ? "lg:grid-cols-5" : "lg:grid-cols-7"}`}>
        {(all ? rest : rest.slice(0, 14)).map((m) => (
          <TeamCard key={m.slug} m={m} lang={lang} />
        ))}
      </div>
      <p className="mono mt-8 text-[var(--muted)]">
        {lang === "ar" ? `${team.length} شخص في الفريق الآن — من نظام Planet CRM مباشرة` : `${team.length} people on the team right now — straight from Planet CRM`}
      </p>
    </>
  );
}

function Logo({ c }: { c: CrmClient }) {
  return (
    <div className="group flex aspect-[4/3] flex-col items-center justify-center gap-3 p-5" title={c.name}>
      <div className="grid h-16 w-full place-items-center rounded-2xl bg-white px-4 py-2 shadow-sm transition-transform duration-700 group-hover:-translate-y-1">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={c.logoUrl} alt={c.name} loading="lazy" className="max-h-12 max-w-full object-contain" />
      </div>
      <span className="text-center text-xs text-[var(--muted)]">{c.name}</span>
    </div>
  );
}

export function CrmClients({ initial }: { initial: Feed }) {
  const f = useFeed(initial);
  const list = [...f.clients].sort((a, b) => Number(!!b.current) - Number(!!a.current));
  if (!list.length) return null;
  return (
    <div className="mt-16 grid grid-cols-2 border-s border-t border-[var(--line)] sm:grid-cols-4 lg:grid-cols-6 [&>*]:border-b [&>*]:border-e">
      {list.map((c) => (
        <Logo key={c.id} c={c} />
      ))}
    </div>
  );
}

function WorkTile({ w }: { w: CrmWork }) {
  return (
    <figure className="relative w-[min(62vw,250px)] shrink-0 overflow-hidden rounded-[22px] border border-[var(--line)] bg-[var(--bg-2)]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={w.cover} alt={w.client} loading="lazy" className="aspect-[4/5] w-full object-cover" />
      {w.kind === "video" && (
        <span className="absolute end-3 top-3 grid h-8 w-8 place-items-center rounded-full bg-black/55 text-white backdrop-blur" aria-hidden>
          ▶
        </span>
      )}
      <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-4 pb-3 pt-10 text-sm font-medium text-white">{w.client}</figcaption>
    </figure>
  );
}

export function CrmWorks({ initial }: { initial: Feed }) {
  const f = useFeed(initial);
  const w = f.works.slice(0, 40);
  if (w.length < 4) return null;
  const a = w.filter((_, i) => i % 2 === 0);
  const b = w.filter((_, i) => i % 2 === 1);
  return (
    <div className="mt-14 space-y-4 overflow-hidden" dir="ltr">
      {[a, b].map((row, r) => (
        <div key={r} className={`hx-row flex w-max gap-4 ${r ? "hx-row-rev" : ""}`} style={{ animationDuration: `${row.length * 5}s` }}>
          {[...row, ...row].map((x, i) => (
            <WorkTile key={`${x.id}-${i}`} w={x} />
          ))}
        </div>
      ))}
    </div>
  );
}

const fmt = (d: string, lang: Lang) => {
  try {
    return new Date(d + "T12:00:00").toLocaleDateString(lang === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { day: "numeric", month: "short" });
  } catch {
    return d;
  }
};

export function CrmUpdates({ initial, lang }: { initial: Feed; lang: Lang }) {
  const f = useFeed(initial);
  const u: CrmUpdate[] = f.updates.slice(0, 6);
  if (!u.length) return null;
  return (
    <div className="mt-14 grid gap-px overflow-hidden rounded-[26px] border border-[var(--line)] bg-[var(--line)] md:grid-cols-2 lg:grid-cols-3">
      {u.map((x) => (
        <article key={x.id} className="flex flex-col gap-3 bg-[var(--bg)] p-7">
          <span className="mono text-[var(--muted)]">{fmt(x.at, lang)}</span>
          <h3 className="text-lg font-semibold leading-snug">{lang === "en" && x.titleEn ? x.titleEn : x.title}</h3>
          <p className="text-sm leading-relaxed text-[var(--fg-2)]">{lang === "en" && x.lineEn ? x.lineEn : x.line}</p>
        </article>
      ))}
    </div>
  );
}
