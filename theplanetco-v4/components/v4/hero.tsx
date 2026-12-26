"use client";
import { BP } from "@/lib/asset";

/* One hero per theme. Every layout is rendered; CSS shows only the one named by
   html[data-hero] (set before paint), so there is no flash and no layout jump.
   Only the visible layout is animated and only its video is loaded. */

import Link from "next/link";
import { Fragment, useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type { ClientLogo, Clip, Lang, SystemProduct, WebsiteShot } from "@/content/v2/types";
import { dict, href } from "@/content/v2/dict";
import { CountUp, Magnetic, Spotlight } from "../v2/bits";
import { SystemMock } from "../v2/sections/systems";

if (typeof window !== "undefined") gsap.registerPlugin(ScrollTrigger);

type Card = { src: string; label: string; kind: "social" | "web" | "system" };
export type HeroProps = {
  lang: Lang;
  eyebrow: string;
  title: string;
  lead: string;
  words: string[];
  stats: [string, string][];
  cards: Card[];
  posts: string[];
  webs: WebsiteShot[];
  clips: Clip[];
  logos: ClientLogo[];
  system?: SystemProduct;
  steps?: string[];
  services?: string[];
};

const pad = (n: number) => String(n).padStart(2, "0");
const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

type SkinRT = { id: string; hero: string; img?: number; vid?: number; motion?: string };
function skin(): SkinRT | null {
  if (typeof window === "undefined") return null;
  return (window as unknown as { __skin?: SkinRT }).__skin ?? null;
}

/* ----------------------------------------------------------------------------- copy */

function Title({ title, className = "" }: { title: string; className?: string }) {
  const w = title.split(/\s+/).filter(Boolean);
  const last = w.length - 1;
  return (
    <h1 className={`display hx-title ${className}`}>
      {w.map((x, i) => (
        <Fragment key={i}>
          <span className="hw" style={{ display: "inline-block", overflow: "hidden", verticalAlign: "top", paddingBottom: "0.12em", marginBottom: "-0.12em" }}>
            <span style={{ display: "inline-block" }} className={i === last ? "grad-text" : undefined}>
              {x}
            </span>
          </span>
          {i < last ? " " : null}
        </Fragment>
      ))}
    </h1>
  );
}

function Rotator({ words, lang }: { words: string[]; lang: Lang }) {
  const [wi, setWi] = useState(0);
  useEffect(() => {
    if (words.length < 2) return;
    const id = setInterval(() => setWi((i) => (i + 1) % words.length), 2200);
    return () => clearInterval(id);
  }, [words.length]);
  return (
    <div data-h="fade" className="hx-rot mt-7 flex items-center gap-4 opacity-0">
      <span className="mono text-[var(--muted)]">{lang === "ar" ? "بنبني" : "WE BUILD"}</span>
      <span className="relative inline-block h-[1.6em] min-w-[9ch] overflow-hidden align-bottom text-[clamp(1.15rem,1.9vw,1.55rem)] font-semibold">
        {words.map((w, i) => (
          <span
            key={w}
            className="absolute inset-0 whitespace-nowrap transition-all duration-700"
            style={{ transform: `translateY(${i === wi ? 0 : i === (wi - 1 + words.length) % words.length ? -110 : 110}%)`, opacity: i === wi ? 1 : 0, transitionTimingFunction: "cubic-bezier(.16,1,.3,1)" }}
          >
            <span className="mint">{w}</span>
          </span>
        ))}
      </span>
      <span className="hx-rule hidden h-px flex-1 bg-[var(--line-2)] sm:block" />
    </div>
  );
}

function Ctas({ lang, center = false }: { lang: Lang; center?: boolean }) {
  const d = dict(lang);
  return (
    <div data-h="fade" className={`mt-9 flex flex-wrap gap-3 opacity-0 ${center ? "justify-center" : ""}`}>
      <Magnetic>
        <Link href={href(lang, "/brief")} className="btn btn-primary">
          {d.brief} <span className="arrow">→</span>
        </Link>
      </Magnetic>
      <Link href={href(lang, "/work")} className="btn btn-ghost">
        {d.seeWork}
      </Link>
    </div>
  );
}

function Eyebrow({ lang, eyebrow, center = false }: { lang: Lang; eyebrow: string; center?: boolean }) {
  const d = dict(lang);
  return (
    <div data-h="eyebrow" className={`flex flex-wrap items-center gap-4 opacity-0 ${center ? "justify-center" : ""}`}>
      <span className="eyebrow">{eyebrow}</span>
      <span className="chip">
        <span className="dot-live" /> {d.available}
      </span>
    </div>
  );
}

function Copy({ p, center = false, rot = true, lead = true, className = "" }: { p: HeroProps; center?: boolean; rot?: boolean; lead?: boolean; className?: string }) {
  return (
    <div data-h="content" className={`relative z-10 ${center ? "text-center" : ""} ${className}`}>
      <Eyebrow lang={p.lang} eyebrow={p.eyebrow} center={center} />
      <Title title={p.title} className="mt-7" />
      {rot && <Rotator words={p.words} lang={p.lang} />}
      {lead && (
        <p data-h="fade" className={`lead mt-6 max-w-[38rem] opacity-0 ${center ? "mx-auto" : ""}`}>
          {p.lead}
        </p>
      )}
      <Ctas lang={p.lang} center={center} />
    </div>
  );
}

function Stats({ stats, floating = false }: { stats: [string, string][]; floating?: boolean }) {
  return (
    <div className={`hx-stats z-10 hidden border-t border-[var(--line)] md:block ${floating ? "relative mt-14" : "absolute inset-x-0 bottom-0"}`}>
      <div className={`${floating ? "" : "wrap"} grid grid-cols-4`}>
        {stats.map(([v, l], i) => (
          <div key={i} data-h="fade" className="flex items-baseline gap-3 border-[var(--line)] py-5 opacity-0 [&:not(:first-child)]:border-s [&:not(:first-child)]:ps-6">
            <span className="display text-[clamp(1.6rem,2.4vw,2.4rem)]">
              <CountUp value={v} />
            </span>
            <span className="text-sm text-[var(--muted)]">{l}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* Theme media: the active theme's Nano Banana 2 still is a CSS variable (no flash);
   its Muse 2 video is attached after hydration. */
function Media({ className = "", veil = true }: { className?: string; veil?: boolean }) {
  return (
    <div className={`hx-media ${className}`}>
      <div className="hx-img absolute inset-0" />
      <video data-skin-video muted loop playsInline preload="none" className="absolute inset-0 h-full w-full object-cover opacity-0 transition-opacity duration-1000" />
      {veil && <div className="hx-veil absolute inset-0" />}
    </div>
  );
}

/* ----------------------------------------------------------------------------- layouts */

function Stack({ p }: { p: HeroProps }) {
  return (
    <section className="hx hx-stack relative flex min-h-[100svh] items-end overflow-hidden pb-10 pt-32 md:pb-36" data-k="stack">
      <div className="grid-bg pointer-events-none absolute inset-0 opacity-60" aria-hidden />
      <div className="pointer-events-none absolute -left-40 top-10 h-[620px] w-[620px] rounded-full opacity-70 blur-[120px]" style={{ background: "var(--glow)" }} aria-hidden />
      <div className="pointer-events-none absolute -right-20 bottom-0 h-[520px] w-[520px] rounded-full opacity-80 blur-[120px]" style={{ background: "var(--navy-glow)" }} aria-hidden />
      <Spotlight />
      <svg data-h="ring" className="pointer-events-none absolute left-1/2 top-[46%] h-[150vmin] w-[150vmin] -translate-x-1/2 -translate-y-1/2 opacity-0" viewBox="0 0 1000 1000" aria-hidden>
        <g className="spin-slow" style={{ transformOrigin: "500px 500px" }}>
          <ellipse cx="500" cy="500" rx="480" ry="480" fill="none" stroke="var(--line)" />
          <circle cx="980" cy="500" r="6" fill="var(--color-mint)" />
        </g>
        <ellipse cx="500" cy="500" rx="360" ry="360" fill="none" stroke="var(--line)" strokeDasharray="2 10" />
      </svg>
      <div className="wrap relative z-10 grid w-full items-end gap-12 lg:grid-cols-12">
        <Copy p={p} className="lg:col-span-8" />
        <div data-h="stack" className="hx-cards relative hidden h-[520px] lg:col-span-4 lg:block" style={{ perspective: 1200 }}>
          {p.cards.slice(0, 3).map((c, i) => (
            <div
              key={c.src}
              data-h="card"
              className="absolute overflow-hidden rounded-[18px] border border-[var(--line-2)] bg-[var(--bg-2)] opacity-0 shadow-[var(--shadow)]"
              style={{ width: c.kind === "social" ? 230 : 340, aspectRatio: c.kind === "social" ? "4/5" : "16/10", top: [70, 0, 270][i], insetInlineEnd: [210, 0, 40][i], zIndex: [2, 3, 1][i], transformStyle: "preserve-3d" }}
            >
              {c.kind !== "social" && (
                <div className="browser-bar" style={{ height: 22 }}>
                  <i /> <i /> <i />
                </div>
              )}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={c.src} alt="" loading="lazy" className="h-full w-full object-cover object-top" />
              <span className="glass absolute bottom-3 start-3 rounded-full px-3 py-1 text-[11px] font-medium">{c.label}</span>
            </div>
          ))}
        </div>
      </div>
      <Stats stats={p.stats} />
    </section>
  );
}

function Film({ p }: { p: HeroProps }) {
  return (
    <section className="hx hx-film relative flex min-h-[100svh] overflow-hidden pt-28" data-k="film">
      <Media className="absolute inset-0" />
      <div className="hx-film-in wrap relative z-10 flex w-full flex-col pb-14 md:pb-32">
        <Copy p={p} className="hx-film-copy" />
      </div>
      <Stats stats={p.stats} />
    </section>
  );
}

function Mockup({ p }: { p: HeroProps }) {
  return (
    <section className="hx hx-mockup relative flex min-h-[100svh] items-center overflow-hidden pb-16 pt-32" data-k="mockup">
      <div className="pointer-events-none absolute -end-40 top-0 h-[700px] w-[700px] rounded-full opacity-60 blur-[140px]" style={{ background: "var(--glow)" }} aria-hidden />
      <div className="wrap relative z-10 grid w-full items-center gap-12 lg:grid-cols-12">
        <Copy p={p} className="lg:col-span-6" />
        <div className="relative lg:col-span-6">
          <div data-h="frame" className="hx-frame relative aspect-[16/11] overflow-hidden rounded-[28px] border border-[var(--line-2)] opacity-0 shadow-[var(--shadow)]">
            <Media className="absolute inset-0" veil={false} />
          </div>
          {p.clips[0] && (
            <div data-h="float" className="hx-phone absolute -bottom-10 -start-6 hidden w-[150px] overflow-hidden rounded-[22px] border-[5px] border-[var(--bg)] opacity-0 shadow-[var(--shadow)] md:block">
              <video src={p.clips[0].video} poster={p.clips[0].poster} muted loop playsInline preload="none" data-auto className="aspect-[9/16] w-full object-cover" />
            </div>
          )}
          <div data-h="float" className="glass absolute -top-5 end-6 hidden items-center gap-3 rounded-2xl px-4 py-3 opacity-0 md:flex">
            <span className="dot-live" />
            <span className="text-sm font-medium">{p.lang === "ar" ? "شغل حقيقي لعملائنا" : "Real client work"}</span>
          </div>
        </div>
      </div>
      <Stats stats={p.stats} />
    </section>
  );
}

function Wall({ p }: { p: HeroProps }) {
  const cols: string[][] = [[], [], [], [], [], []];
  p.posts.slice(0, 36).forEach((s, i) => cols[i % 6].push(s));
  return (
    <section className="hx hx-wall relative flex min-h-[100svh] items-center justify-center overflow-hidden py-32" data-k="wall">
      <div className="hx-wall-plane pointer-events-none absolute inset-[-20%] grid grid-cols-6 gap-4" aria-hidden dir="ltr">
        {cols.map((c, i) => (
          <div key={i} className={`hx-col flex flex-col gap-4 ${i % 2 ? "hx-col-down" : ""}`} style={{ animationDuration: `${38 + i * 5}s` }}>
            {[...c, ...c].map((s, j) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={j} src={s} alt="" loading="lazy" className="aspect-[4/5] w-full rounded-[18px] object-cover" />
            ))}
          </div>
        ))}
      </div>
      <div className="hx-wall-veil pointer-events-none absolute inset-0" />
      <div className="wrap relative z-10 max-w-5xl">
        <Copy p={p} center />
      </div>
    </section>
  );
}

function Browser({ p }: { p: HeroProps }) {
  const main = p.webs[0];
  const side = p.webs.slice(1, 5);
  return (
    <section className="hx hx-browser relative overflow-hidden pb-24 pt-36" data-k="browser">
      <div className="grid-bg pointer-events-none absolute inset-0 opacity-50" aria-hidden />
      <div className="wrap relative z-10">
        <Copy p={p} center className="mx-auto max-w-5xl" />
        <div data-h="frame" className="relative mx-auto mt-16 max-w-6xl opacity-0" style={{ perspective: 1600 }}>
          <div className="hx-tilt relative overflow-hidden rounded-[20px] border border-[var(--line-2)] bg-[var(--bg-2)] shadow-[var(--shadow)]">
            <div className="browser-bar" style={{ height: 34 }}>
              <i /> <i /> <i />
              <span className="mx-auto rounded-full bg-[var(--surface-2)] px-4 py-0.5 text-[11px] text-[var(--muted)]" dir="ltr">
                {main?.url?.replace(/^https?:\/\//, "")}
              </span>
            </div>
            <div className="relative aspect-[16/8.5] overflow-hidden">
              {main && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={main.long || main.shot} alt={main.name} loading="lazy" className="hx-scrollshot absolute inset-x-0 top-0 w-full" />
              )}
            </div>
          </div>
          {side.map((w, i) => (
            <div key={w.slug} data-h="float" className={`hx-side hx-side-${i} absolute hidden w-[24%] overflow-hidden rounded-[14px] border border-[var(--line-2)] bg-[var(--bg-2)] opacity-0 shadow-[var(--shadow)] lg:block`}>
              <div className="browser-bar" style={{ height: 18 }}>
                <i /> <i /> <i />
              </div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={w.shot} alt={w.name} loading="lazy" className="aspect-[16/10] w-full object-cover object-top" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function TypeHero({ p }: { p: HeroProps }) {
  return (
    <section className="hx hx-type relative flex min-h-[100svh] flex-col justify-end overflow-hidden pb-14 pt-28" data-k="type">
      <div className="hx-type-word relative mx-[clamp(1rem,3vw,3rem)] mb-10 flex-1 overflow-hidden rounded-[30px]" data-h="frame">
        <Media className="absolute inset-0" veil={false} />
        <div className="hx-knock absolute inset-0 grid place-items-center" dir="ltr">
          <span className="hx-knock-t">PLANET</span>
        </div>
      </div>
      <div className="wrap relative z-10 grid items-end gap-10 lg:grid-cols-12">
        <Copy p={p} rot={false} className="lg:col-span-7" />
        <div className="lg:col-span-5">
          <Rotator words={p.words} lang={p.lang} />
          <div className="mt-6 grid grid-cols-2 gap-6">
            {p.stats.slice(0, 4).map(([v, l], i) => (
              <div key={i} data-h="fade" className="opacity-0">
                <span className="display text-[clamp(1.5rem,2.4vw,2.2rem)]">
                  <CountUp value={v} />
                </span>
                <p className="text-sm text-[var(--muted)]">{l}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function Reel({ p }: { p: HeroProps }) {
  const c = p.clips.slice(0, 3);
  return (
    <section className="hx hx-reel relative flex min-h-[100svh] items-center overflow-hidden pb-16 pt-32" data-k="reel">
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-[80vmin] w-[80vmin] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-70 blur-[140px]" style={{ background: "var(--glow)" }} aria-hidden />
      <div className="wrap relative z-10 grid w-full items-center gap-14 lg:grid-cols-12">
        <Copy p={p} className="lg:col-span-6" />
        <div className="relative flex h-[560px] items-center justify-center lg:col-span-6" dir="ltr">
          {c.map((x, i) => (
            <div key={x.slug} data-h="card" className={`hx-ph hx-ph-${i} absolute w-[min(42vw,230px)] overflow-hidden rounded-[30px] border-[6px] border-[#0b0f17] bg-black opacity-0 shadow-[var(--shadow)]`}>
              <video src={x.video} poster={x.poster} muted loop playsInline preload="none" data-auto className="aspect-[9/16] w-full object-cover" />
              <span className="absolute bottom-3 start-3 rounded-full bg-black/50 px-3 py-1 text-[11px] text-white backdrop-blur">{x.client}</span>
            </div>
          ))}
        </div>
      </div>
      <Stats stats={p.stats} />
    </section>
  );
}

function Orbit({ p }: { p: HeroProps }) {
  const ring1 = p.logos.slice(0, 10);
  const ring2 = p.logos.slice(10, 24);
  return (
    <section className="hx hx-orbit relative flex min-h-[100svh] items-center overflow-hidden pb-16 pt-32" data-k="orbit">
      <div className="hx-orb absolute end-[-18vmin] top-1/2 hidden h-[118vmin] w-[118vmin] -translate-y-1/2 lg:block" data-h="ring" aria-hidden>
        <div className="hx-orb-core absolute left-1/2 top-1/2 h-[34%] w-[34%] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-full">
          <Media className="absolute inset-0" veil={false} />
        </div>
        {[ring1, ring2].map((ring, r) => (
          <div key={r} className={`hx-ring absolute rounded-full border border-[var(--line-2)] ${r ? "hx-ring-b" : "hx-ring-a"}`} style={{ inset: r ? "0%" : "16%" }}>
            {ring.map((c, i) => {
              const a = (i / ring.length) * Math.PI * 2;
              return (
                <span key={c.slug} className="hx-sat absolute grid h-14 w-14 place-items-center rounded-full border border-[var(--line-2)] bg-[var(--bg-2)] shadow-[var(--shadow)]" style={{ left: `${50 + 50 * Math.cos(a)}%`, top: `${50 + 50 * Math.sin(a)}%` }}>
                  <span className="logo-mask block h-7 w-9 text-[var(--fg)]" style={{ ["--src" as string]: `url(${c.logo})` }} />
                </span>
              );
            })}
          </div>
        ))}
      </div>
      <div className="wrap relative z-10 grid w-full lg:grid-cols-12">
        <Copy p={p} className="lg:col-span-7" />
      </div>
      <Stats stats={p.stats} />
    </section>
  );
}

function Bento({ p }: { p: HeroProps }) {
  const g = p.posts;
  return (
    <section className="hx hx-bento relative overflow-hidden pb-16 pt-28" data-k="bento">
      <div className="wrap relative z-10">
        <div className="hx-bento-grid grid gap-3 md:grid-cols-6 md:grid-rows-[repeat(4,minmax(120px,1fr))]">
          <div data-h="tile" className="hx-tile flex flex-col justify-end rounded-[26px] border border-[var(--line)] bg-[var(--bg-2)] p-7 opacity-0 md:col-span-4 md:row-span-3 md:p-10">
            <Copy p={p} rot={false} />
          </div>
          <div data-h="tile" className="hx-tile relative min-h-[220px] overflow-hidden rounded-[26px] opacity-0 md:col-span-2 md:row-span-2">
            <Media className="absolute inset-0" veil={false} />
          </div>
          {g.slice(0, 2).map((s) => (
            <div key={s} data-h="tile" className="hx-tile relative hidden overflow-hidden rounded-[26px] opacity-0 md:col-span-1 md:block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={s} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
            </div>
          ))}
          {p.stats.slice(0, 2).map(([v, l], i) => (
            <div key={i} data-h="tile" className={`hx-tile flex flex-col justify-between rounded-[26px] p-6 opacity-0 md:col-span-1 ${i ? "border border-[var(--line)] bg-[var(--bg-2)]" : "hx-tile-accent"}`}>
              <span className="mono opacity-70" dir="ltr">0{i + 1}</span>
              <div>
                <span className="display text-[clamp(1.8rem,3vw,2.8rem)]">
                  <CountUp value={v} />
                </span>
                <p className="text-sm opacity-75">{l}</p>
              </div>
            </div>
          ))}
          <div data-h="tile" className="hx-tile flex items-center overflow-hidden rounded-[26px] border border-[var(--line)] bg-[var(--bg-2)] opacity-0 md:col-span-2">
            <Rotator words={p.words} lang={p.lang} />
          </div>
          <div data-h="tile" className="hx-tile relative hidden overflow-hidden rounded-[26px] border border-[var(--line)] opacity-0 md:col-span-2 md:block">
            <div className="hx-logos-run flex h-full items-center gap-10 px-6" dir="ltr">
              {[...p.logos.slice(0, 12), ...p.logos.slice(0, 12)].map((c, i) => (
                <span key={i} className="logo-mask block h-8 w-20 shrink-0 text-[var(--fg)] opacity-70" style={{ ["--src" as string]: `url(${c.logo})` }} />
              ))}
            </div>
          </div>
          {g.slice(2, 4).map((s) => (
            <div key={s} data-h="tile" className="hx-tile relative hidden overflow-hidden rounded-[26px] opacity-0 md:col-span-1 md:block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={s} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Marquee({ p }: { p: HeroProps }) {
  const words = p.lang === "ar" ? ["سوشيال ميديا", "هوية بصرية", "مواقع", "تطبيقات", "أنظمة ERP", "فيديو", "تصوير", "إعلانات"] : ["Social media", "Branding", "Websites", "Apps", "ERP systems", "Film", "Photography", "Ads"];
  const imgs = p.posts.slice(0, 8);
  const row = (k: number) => (
    <div key={k} className={`hx-row flex w-max items-center gap-8 ${k % 2 ? "hx-row-rev" : ""}`} dir="ltr">
      {[0, 1].map((rep) => (
        <div key={rep} className="flex items-center gap-8">
          {words.map((w, i) => (
            <span key={i} className="flex items-center gap-8">
              <span className={`display hx-mword ${(i + k) % 3 === 1 ? "outline-text" : ""}`} dir="auto">
                {w}
              </span>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={imgs[(i + k * 3) % imgs.length]} alt="" loading="lazy" className="hx-pill h-[0.9em] w-[1.6em] rounded-full object-cover" />
            </span>
          ))}
        </div>
      ))}
    </div>
  );
  return (
    <section className="hx hx-marquee relative flex min-h-[100svh] flex-col justify-between overflow-hidden pb-14 pt-32" data-k="marquee">
      <div className="hx-rows flex flex-col gap-2" data-h="frame" aria-hidden>
        {[0, 1].map(row)}
      </div>
      <div className="wrap relative z-10 mt-8 grid items-end gap-10 lg:grid-cols-12">
        <Copy p={p} className="lg:col-span-8" />
        <div className="hidden lg:col-span-4 lg:block">
          <div className="grid grid-cols-2 gap-6">
            {p.stats.slice(0, 4).map(([v, l], i) => (
              <div key={i} data-h="fade" className="border-t border-[var(--line-2)] pt-4 opacity-0">
                <span className="display text-[clamp(1.5rem,2.4vw,2.2rem)]">
                  <CountUp value={v} />
                </span>
                <p className="text-sm text-[var(--muted)]">{l}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function Zoom({ p }: { p: HeroProps }) {
  return (
    <section className="hx hx-zoom relative" data-k="zoom">
      <div data-zoom-pin className="relative flex min-h-[100svh] items-center overflow-hidden pb-16 pt-28">
        <div data-zoom-frame className="hx-zoom-clip absolute inset-0 z-0">
          <Media className="absolute inset-0" veil={false} />
          <div className="hx-zoom-veil absolute inset-0" />
        </div>
        <div className="wrap relative z-10 grid w-full lg:grid-cols-12">
          <Copy p={p} className="hx-zoom-copy lg:col-span-6" />
        </div>
      </div>
    </section>
  );
}

function Systems({ p }: { p: HeroProps }) {
  return (
    <section className="hx hx-systems relative flex min-h-[100svh] items-center overflow-hidden pb-24 pt-32" data-k="systems">
      <div className="grid-bg pointer-events-none absolute inset-0 opacity-60" aria-hidden />
      <div className="pointer-events-none absolute end-0 top-1/4 h-[600px] w-[600px] rounded-full opacity-60 blur-[140px]" style={{ background: "var(--navy-glow)" }} aria-hidden />
      <div className="wrap relative z-10 grid w-full items-center gap-12 lg:grid-cols-12">
        <Copy p={p} className="lg:col-span-5" />
        <div className="relative lg:col-span-7" style={{ perspective: 1800 }}>
          <div data-h="frame" className="hx-sys opacity-0">{p.system && <SystemMock sys={p.system} lang={p.lang} />}</div>
        </div>
      </div>
      <Stats stats={p.stats} />
    </section>
  );
}

/* ----------------------------------------------------------------------------- root */


/* ----------------------------------------------------------------------------- motion-graphics heroes
   After the reference reels: glowing UI windows wired together, keyword chips in captions,
   numbered steps that tick, a 3D mascot with floating cards, and a game-style HUD. */

function Caption({ lang, words }: { lang: Lang; words: string[] }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setI((x) => (x + 1) % Math.max(1, words.length)), 2200);
    return () => clearInterval(id);
  }, [words.length]);
  return (
    <div data-h="fade" className="mg-caption opacity-0">
      <span>{lang === "ar" ? "بنبني" : "We build"}</span>
      <span key={i} className="kw-chip mg-pop">{words[i]}</span>
      <span>{lang === "ar" ? "بعقلية البزنس" : "with a business mind"}</span>
    </div>
  );
}

function Win({ title, tone = 1, className = "", children }: { title: string; tone?: number; className?: string; children: React.ReactNode }) {
  return (
    <div data-h="win" className={`mg-win opacity-0 ${className}`} style={{ ["--c" as string]: `var(--c${tone})` }}>
      <div className="mg-win-bar" dir="ltr">
        <i /> <i /> <i />
        <span>{title}</span>
      </div>
      {children}
    </div>
  );
}

function HeroUI({ p }: { p: HeroProps }) {
  const w = p.webs[0];
  const svc = (p.services ?? []).slice(0, 5);
  const ar = p.lang === "ar";
  return (
    <section className="hx hx-ui relative flex min-h-[100svh] items-center overflow-hidden pb-24 pt-32" data-k="ui">
      <div className="grid-bg pointer-events-none absolute inset-0 opacity-40" aria-hidden />
      <div className="pointer-events-none absolute -start-40 top-10 h-[640px] w-[640px] rounded-full opacity-50 blur-[140px]" style={{ background: "var(--glow)" }} aria-hidden />
      <div className="wrap relative z-10 grid w-full items-center gap-14 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <Copy p={p} rot={false} />
          <Caption lang={p.lang} words={p.words} />
        </div>
        <div className="mg-scene relative lg:col-span-7" dir="ltr">
          <svg className="mg-wires pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            <path d="M30 34 C 50 34, 50 70, 70 70" />
            <path d="M30 34 C 40 60, 30 80, 22 86" />
            <path d="M70 70 C 82 60, 88 40, 84 20" />
          </svg>
          <Win title={w?.url?.replace(/^https?:\/\//, "") ?? "theplanetco.com"} tone={1} className="mg-w-site">
            <div className="relative aspect-[16/10] overflow-hidden">
              {w && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={w.long || w.shot} alt={w.name} className="hx-scrollshot absolute inset-x-0 top-0 w-full" />
              )}
            </div>
            <span className="mg-badge" dir={ar ? "rtl" : "ltr"}>✓ {ar ? "أونلاين" : "Live"}</span>
          </Win>
          <Win title="planet.brief.ts" tone={2} className="mg-w-code">
            <pre className="mg-code">
              <b>const</b> brand = planet.<em>brief</em>({"{"}
              {"\n"}  goal: <s>&quot;growth&quot;</s>,
              {"\n"}  market: <s>&quot;EG · GCC · EU&quot;</s>,
              {"\n"}  team: <s>&quot;in-house&quot;</s>
              {"\n"}{"})"}
              <span className="mg-cursor" />
            </pre>
          </Win>
          <Win title={ar ? "الأداء" : "performance"} tone={3} className="mg-w-chart">
            <div className="mg-bars">
              {[34, 48, 41, 63, 58, 77, 92].map((h, i) => (
                <i key={i} style={{ ["--h" as string]: `${h}%`, ["--d" as string]: `${i * 0.08}s` }} />
              ))}
            </div>
          </Win>
          <div className="mg-chips">
            {svc.map((x, i) => (
              <span key={i} data-h="chip" className="mg-chip opacity-0" style={{ ["--c" as string]: `var(--c${(i % 4) + 1})` }} dir={ar ? "rtl" : "ltr"}>
                {x}
              </span>
            ))}
          </div>
        </div>
      </div>
      <Stats stats={p.stats} />
    </section>
  );
}

function HeroSteps({ p }: { p: HeroProps }) {
  const steps = (p.steps ?? []).slice(0, 5);
  const ar = p.lang === "ar";
  return (
    <section className="hx hx-steps relative flex min-h-[100svh] items-center overflow-hidden pb-24 pt-32" data-k="steps">
      <div className="mg-lilac pointer-events-none absolute inset-0" aria-hidden />
      <div className="wrap relative z-10 grid w-full items-center gap-14 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <Copy p={p} rot={false} />
          <Caption lang={p.lang} words={p.words} />
        </div>
        <div className="lg:col-span-6">
          <div data-h="win" className="mg-sheet opacity-0">
            <div className="mg-sheet-top">
              <span className="mg-tag">● {ar ? "خطة الشغل" : "The plan"}</span>
              <span className="mg-dots">{steps.map((_, i) => <i key={i} style={{ ["--i" as string]: i }} />)}</span>
            </div>
            <ol className="mg-steps">
              {steps.map((t, i) => (
                <li key={i} style={{ ["--i" as string]: i }}>
                  <span className="mg-num" dir="ltr">{pad(i + 1)}</span>
                  <span className="mg-step-t">{t}</span>
                  <span className="mg-tick">✓</span>
                </li>
              ))}
            </ol>
            <div className="mg-sheet-foot">
              <span className="kw-chip">{ar ? "خطة واحدة" : "One plan"}</span>
              <span>{ar ? "فريق واحد، ونتيجة تقدر تقيسها." : "one team, results you can measure."}</span>
            </div>
          </div>
        </div>
      </div>
      <Stats stats={p.stats} />
    </section>
  );
}

function HeroMascot({ p }: { p: HeroProps }) {
  const ar = p.lang === "ar";
  const posts = p.posts.slice(0, 2);
  return (
    <section className="hx hx-mascot relative flex min-h-[100svh] items-center overflow-hidden pb-24 pt-32" data-k="mascot">
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[60%] opacity-70 blur-[120px]" style={{ background: "radial-gradient(closest-side, var(--glow), transparent)" }} aria-hidden />
      <div className="wrap relative z-10 grid w-full items-center gap-10 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <Copy p={p} rot={false} />
          <Caption lang={p.lang} words={p.words} />
        </div>
        <div className="mg-stage relative lg:col-span-6" dir="ltr">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img data-h="ring" src={`${BP}/v4/mascot/m1.webp`} alt="" className="mg-bot opacity-0" />
          {p.webs[0] && (
            <div data-h="float" className="mg-float mg-f1 opacity-0" style={{ ["--c" as string]: "var(--c1)" }}>
              <div className="mg-win-bar"><i /> <i /> <i /></div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.webs[0].shot} alt={p.webs[0].name} className="aspect-[16/10] w-full object-cover object-top" />
            </div>
          )}
          {posts.map((src, i) => (
            <div key={i} data-h="float" className={`mg-float mg-f${i + 2} opacity-0`} style={{ ["--c" as string]: `var(--c${i + 2})` }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" className="aspect-square w-full object-cover" />
            </div>
          ))}
          <span data-h="chip" className="mg-chip mg-say opacity-0" dir={ar ? "rtl" : "ltr"} style={{ ["--c" as string]: "var(--c1)" }}>
            {ar ? "أهلاً، أنا بلانيتو" : "Hi, I am Planeto"}
          </span>
        </div>
      </div>
      <Stats stats={p.stats} />
    </section>
  );
}

function HeroHud({ p }: { p: HeroProps }) {
  const ar = p.lang === "ar";
  const svc = (p.services ?? []).slice(0, 6);
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!svc.length) return;
    const id = setInterval(() => setI((x) => (x + 1) % svc.length), 2600);
    return () => clearInterval(id);
  }, [svc.length]);
  return (
    <section className="hx hx-hud relative flex min-h-[100svh] overflow-hidden pt-28" data-k="hud">
      <Media className="absolute inset-0" />
      <div className="mg-hud-top wrap absolute inset-x-0 top-28 z-10" dir="ltr">
        <div data-h="win" className="mg-prompt opacity-0">
          <span className="mg-prompt-k">● {ar ? "خدمة" : "SERVICE"} {pad(i + 1)}/{pad(svc.length || 1)}</span>
          <span key={i} className="mg-prompt-t mg-type" dir={ar ? "rtl" : "ltr"}>{svc[i]}</span>
          <span className="mg-seg">{svc.map((_, k) => <i key={k} className={k <= i ? "on" : ""} />)}</span>
        </div>
      </div>
      <div className="wrap relative z-10 flex w-full flex-col justify-end pb-14 md:pb-32">
        <Copy p={p} />
      </div>
      <div data-h="win" className="mg-gauge opacity-0" dir="ltr" aria-hidden>
        <svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" /><circle cx="50" cy="50" r="42" className="on" /></svg>
        <b>{p.stats[0]?.[0]}</b>
        <span dir={ar ? "rtl" : "ltr"}>{p.stats[0]?.[1]}</span>
      </div>
      <Stats stats={p.stats} />
    </section>
  );
}

export function SkinHero(p: HeroProps) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = root.current;
    const sk = skin();
    if (!el || !sk) return;
    const sec = el.querySelector<HTMLElement>(`.hx[data-k="${sk.hero}"]`);
    if (!sec) return;

    // Theme video (Muse 2) for this layout only
    if (typeof sk.vid === "number") {
      sec.querySelectorAll<HTMLVideoElement>("video[data-skin-video]").forEach((v) => {
        v.src = `${BP}/v4/vid/v${pad(sk.vid!)}.mp4`;
        v.addEventListener("playing", () => v.classList.remove("opacity-0"), { once: true });
        v.play().catch(() => {});
      });
    }
    const autos = sec.querySelectorAll<HTMLVideoElement>("video[data-auto]");
    const io = new IntersectionObserver((es) => es.forEach((e) => ((e.target as HTMLVideoElement)[e.isIntersecting ? "play" : "pause"]() as unknown as Promise<void>)?.catch?.(() => {})), { threshold: 0.2 });
    autos.forEach((v) => io.observe(v));

    if (reduced()) {
      sec.querySelectorAll<HTMLElement>("[data-h]").forEach((n) => (n.style.opacity = "1"));
      return () => io.disconnect();
    }
    const ease = sk.motion === "snap" ? "power4.out" : sk.motion === "soft" ? "power2.out" : "expo.out";
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ defaults: { ease }, delay: 0.25 });
      tl.fromTo("[data-h='eyebrow']", { y: 20, opacity: 0 }, { y: 0, opacity: 1, duration: 1 })
        .fromTo(".hw > span", { yPercent: 120, rotate: sk.motion === "snap" ? 0 : 6 }, { yPercent: 0, rotate: 0, duration: sk.motion === "snap" ? 0.9 : 1.5, stagger: 0.06 }, "-=0.7")
        .fromTo("[data-h='fade']", { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: 1.2, stagger: 0.08 }, "-=1.1");
      if (sec.querySelector("[data-h='card']")) tl.fromTo("[data-h='card']", { y: 120, opacity: 0, rotate: (i: number) => [-14, 8, -3][i] ?? 0 }, { y: 0, opacity: 1, rotate: (i: number) => [-8, 6, -2][i] ?? 0, duration: 1.8, stagger: 0.12 }, "-=1.4");
      if (sec.querySelector("[data-h='frame']")) tl.fromTo("[data-h='frame']", { y: 80, opacity: 0, scale: 0.94 }, { y: 0, opacity: 1, scale: 1, duration: 1.6 }, "-=1.3");
      if (sec.querySelector("[data-h='float']")) tl.fromTo("[data-h='float']", { y: 40, opacity: 0 }, { y: 0, opacity: 1, duration: 1.2, stagger: 0.12 }, "-=1");
      if (sec.querySelector("[data-h='tile']")) tl.fromTo("[data-h='tile']", { y: 50, opacity: 0, scale: 0.96 }, { y: 0, opacity: 1, scale: 1, duration: 1.2, stagger: 0.06 }, 0.1);
      if (sec.querySelector("[data-h='win']")) tl.fromTo("[data-h='win']", { y: 50, opacity: 0, scale: 0.92 }, { y: 0, opacity: 1, scale: 1, duration: 1.1, stagger: 0.18 }, "-=1.2");
      if (sec.querySelector("[data-h='chip']")) tl.fromTo("[data-h='chip']", { y: 16, opacity: 0, scale: 0.8 }, { y: 0, opacity: 1, scale: 1, duration: 0.7, stagger: 0.08, ease: "back.out(2)" }, "-=0.6");
      if (sec.querySelector(".mg-wires path")) tl.fromTo(".mg-wires path", { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 1.4, stagger: 0.15 }, "-=1");
      if (sec.querySelector("[data-h='ring']")) tl.fromTo("[data-h='ring']", { scale: 0.7, opacity: 0 }, { scale: 1, opacity: 1, duration: 2.2 }, 0);

      const content = sec.querySelector("[data-h='content']");
      if (content && sk.hero !== "zoom") gsap.to(content, { yPercent: -16, opacity: 0.2, ease: "none", scrollTrigger: { trigger: sec, start: "top top", end: "bottom top", scrub: true } });
      if (sk.hero === "film" || sk.hero === "type") gsap.to(sec.querySelector(".hx-media"), { scale: 1.12, yPercent: 8, ease: "none", scrollTrigger: { trigger: sec, start: "top top", end: "bottom top", scrub: true } });
      if (sk.hero === "stack") gsap.to("[data-h='stack']", { yPercent: -30, ease: "none", scrollTrigger: { trigger: sec, start: "top top", end: "bottom top", scrub: true } });
      if (sk.hero === "browser") gsap.fromTo(".hx-tilt", { rotateX: 18 }, { rotateX: 0, ease: "none", scrollTrigger: { trigger: sec, start: "top top", end: "60% top", scrub: true } });
      if (sk.hero === "systems") gsap.fromTo(".hx-sys", { rotateY: -14, rotateX: 8 }, { rotateY: 0, rotateX: 0, ease: "none", scrollTrigger: { trigger: sec, start: "top top", end: "70% top", scrub: true } });
      if (sk.hero === "marquee") gsap.to(".hx-rows", { xPercent: -8, ease: "none", scrollTrigger: { trigger: sec, start: "top top", end: "bottom top", scrub: true } });
      if (sk.hero === "zoom") {
        const tl = gsap.timeline({ scrollTrigger: { trigger: sec, start: "top top", end: "+=110%", scrub: 0.6, pin: "[data-zoom-pin]" } });
        tl.to("[data-zoom-frame]", { clipPath: "inset(0% 0% 0% 0% round 0px)", ease: "power2.inOut" }, 0)
          .to(sec.querySelector("[data-h='content']"), { yPercent: -30, opacity: 0, ease: "power2.in" }, 0)
          .to(".hx-zoom-veil", { opacity: 1, ease: "none" }, 0.4);
      }
    }, sec);

    // Pointer depth on cards
    let move: ((e: PointerEvent) => void) | null = null;
    if (!window.matchMedia("(pointer: coarse)").matches) {
      const cards = sec.querySelectorAll<HTMLElement>("[data-h='card'], [data-h='float']");
      if (cards.length) {
        move = (e: PointerEvent) => {
          const x = e.clientX / window.innerWidth - 0.5;
          const y = e.clientY / window.innerHeight - 0.5;
          cards.forEach((c, i) => gsap.to(c, { x: x * (i + 1) * 14, y: y * (i + 1) * 14, rotateY: x * 8, rotateX: -y * 8, duration: 1.4, ease: "power3.out" }));
        };
        window.addEventListener("pointermove", move);
      }
    }
    return () => {
      ctx.revert();
      io.disconnect();
      if (move) window.removeEventListener("pointermove", move);
    };
  }, []);

  return (
    <div ref={root} className="hx-root">
      <Stack p={p} />
      <Film p={p} />
      <Mockup p={p} />
      <Wall p={p} />
      <Browser p={p} />
      <TypeHero p={p} />
      <Reel p={p} />
      <Orbit p={p} />
      <Bento p={p} />
      <Marquee p={p} />
      <Zoom p={p} />
      <Systems p={p} />
      <HeroUI p={p} />
      <HeroSteps p={p} />
      <HeroMascot p={p} />
      <HeroHud p={p} />
    </div>
  );
}
