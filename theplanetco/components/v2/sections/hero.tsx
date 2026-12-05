"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import type { Lang } from "@/content/v2/types";
import { dict, href } from "@/content/v2/dict";
import { CountUp, Magnetic, Spotlight } from "../bits";

type Props = {
  lang: Lang;
  eyebrow: string;
  title: string;
  lead: string;
  words: string[];
  stats: [string, string][];
  cards: { src: string; label: string; kind: "social" | "web" | "system" }[];
};

export function Hero({ lang, eyebrow, title, lead, words, stats, cards }: Props) {
  const d = dict(lang);
  const root = useRef<HTMLElement>(null);
  const stack = useRef<HTMLDivElement>(null);
  const [wi, setWi] = useState(0);

  // Rotating word
  useEffect(() => {
    if (words.length < 2) return;
    const id = setInterval(() => setWi((i) => (i + 1) % words.length), 2200);
    return () => clearInterval(id);
  }, [words.length]);

  // Entrance
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ defaults: { ease: "expo.out" }, delay: 0.15 });
      tl.fromTo("[data-h='eyebrow']", { y: 20, opacity: 0 }, { y: 0, opacity: 1, duration: 1 })
        .fromTo(".hw > span", { yPercent: 120, rotate: 6 }, { yPercent: 0, rotate: 0, duration: 1.5, stagger: 0.06 }, "-=0.7")
        .fromTo("[data-h='fade']", { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: 1.2, stagger: 0.08 }, "-=1.1")
        .fromTo("[data-h='card']", { y: 120, opacity: 0, rotate: (i: number) => [-14, 8, -3][i] ?? 0 }, { y: 0, opacity: 1, rotate: (i: number) => [-8, 6, -2][i] ?? 0, duration: 1.8, stagger: 0.12 }, "-=1.4")
        .fromTo("[data-h='ring']", { scale: 0.6, opacity: 0 }, { scale: 1, opacity: 1, duration: 2.4 }, 0);

      // Scroll-away: headline drifts up and fades, card stack spreads
      gsap.to("[data-h='content']", { yPercent: -18, opacity: 0.2, ease: "none", scrollTrigger: { trigger: el, start: "top top", end: "bottom top", scrub: true } });
      gsap.to("[data-h='stack']", { yPercent: -30, ease: "none", scrollTrigger: { trigger: el, start: "top top", end: "bottom top", scrub: true } });
    }, el);
    return () => ctx.revert();
  }, []);

  // Card stack follows the cursor
  useEffect(() => {
    const el = stack.current;
    if (!el || window.matchMedia("(pointer: coarse)").matches) return;
    const cardsEls = el.querySelectorAll<HTMLElement>("[data-h='card']");
    const move = (e: PointerEvent) => {
      const x = e.clientX / window.innerWidth - 0.5;
      const y = e.clientY / window.innerHeight - 0.5;
      cardsEls.forEach((c, i) => {
        const depth = (i + 1) * 14;
        gsap.to(c, { x: x * depth, y: y * depth, rotateY: x * 10, rotateX: -y * 10, duration: 1.4, ease: "power3.out" });
      });
    };
    window.addEventListener("pointermove", move);
    return () => window.removeEventListener("pointermove", move);
  }, []);

  const titleWords = title.split(/\s+/).filter(Boolean);
  const lastWord = titleWords.length - 1;

  return (
    <section ref={root} className="relative flex min-h-[100svh] items-end overflow-hidden pb-10 pt-32 md:pb-36">
      {/* atmosphere */}
      <div className="grid-bg pointer-events-none absolute inset-0 opacity-60" aria-hidden />
      <div className="pointer-events-none absolute -left-40 top-10 h-[620px] w-[620px] rounded-full opacity-70 blur-[120px]" style={{ background: "var(--glow)" }} aria-hidden />
      <div className="pointer-events-none absolute -right-20 bottom-0 h-[520px] w-[520px] rounded-full opacity-80 blur-[120px]" style={{ background: "var(--navy-glow)" }} aria-hidden />
      <Spotlight />
      <svg data-h="ring" className="pointer-events-none absolute left-1/2 top-[46%] h-[150vmin] w-[150vmin] -translate-x-1/2 -translate-y-1/2 opacity-0" viewBox="0 0 1000 1000" aria-hidden>
        <g className="spin-slow" style={{ transformOrigin: "500px 500px" }}>
          <ellipse cx="500" cy="500" rx="480" ry="480" fill="none" stroke="var(--line)" />
          <circle cx="980" cy="500" r="6" fill="#92C5B4" />
        </g>
        <ellipse cx="500" cy="500" rx="360" ry="360" fill="none" stroke="var(--line)" strokeDasharray="2 10" />
      </svg>

      <div className="wrap relative z-10 grid w-full items-end gap-12 lg:grid-cols-12">
        <div data-h="content" className="lg:col-span-8">
          <div data-h="eyebrow" className="flex flex-wrap items-center gap-4 opacity-0">
            <span className="eyebrow">{eyebrow}</span>
            <span className="chip">
              <span className="dot-live" /> {d.available}
            </span>
          </div>

          <h1 className="display mt-8 text-[clamp(2.9rem,7vw,7.4rem)] rtl:text-[clamp(2.6rem,6.4vw,6.6rem)]">
            {titleWords.map((w, i) => (
              <span key={i} className="hw" style={{ display: "inline-block", overflow: "hidden", verticalAlign: "top", paddingBottom: "0.12em", marginBottom: "-0.12em" }}>
                <span style={{ display: "inline-block" }} className={i === lastWord ? "grad-text" : undefined}>
                  {w}
                </span>
                {i < lastWord ? " " : ""}
              </span>
            ))}
          </h1>

          <div data-h="fade" className="mt-8 flex items-center gap-4 opacity-0">
            <span className="mono text-[var(--muted)]">{lang === "ar" ? "بنبني" : "WE BUILD"}</span>
            <span className="relative inline-block h-[1.6em] min-w-[9ch] overflow-hidden align-bottom text-[clamp(1.2rem,2vw,1.6rem)] font-semibold">
              {words.map((w, i) => (
                <span
                  key={w}
                  className="absolute inset-0 transition-all duration-700"
                  style={{ transform: `translateY(${i === wi ? 0 : i === (wi - 1 + words.length) % words.length ? -110 : 110}%)`, opacity: i === wi ? 1 : 0, transitionTimingFunction: "cubic-bezier(.16,1,.3,1)" }}
                >
                  <span className="mint">{w}</span>
                </span>
              ))}
            </span>
            <span className="hidden h-px flex-1 bg-[var(--line-2)] sm:block" />
          </div>

          <p data-h="fade" className="lead mt-6 max-w-[38rem] opacity-0">
            {lead}
          </p>

          <div data-h="fade" className="mt-10 flex flex-wrap gap-3 opacity-0">
            <Magnetic>
              <Link href={href(lang, "/brief")} className="btn btn-primary">
                {d.brief} <span className="arrow">→</span>
              </Link>
            </Magnetic>
            <Link href={href(lang, "/work")} className="btn btn-ghost">
              {d.seeWork}
            </Link>
          </div>
        </div>

        <div ref={stack} data-h="stack" className="relative hidden h-[520px] lg:col-span-4 lg:block" style={{ perspective: 1200 }}>
          {cards.slice(0, 3).map((c, i) => (
            <div
              key={c.src}
              data-h="card"
              className="absolute overflow-hidden rounded-[18px] border border-[var(--line-2)] bg-[var(--bg-2)] opacity-0 shadow-[var(--shadow)]"
              style={{
                width: c.kind === "social" ? 230 : 340,
                aspectRatio: c.kind === "social" ? "4/5" : "16/10",
                top: [70, 0, 270][i],
                insetInlineEnd: [210, 0, 40][i],
                zIndex: [2, 3, 1][i],
                transformStyle: "preserve-3d",
              }}
            >
              {c.kind !== "social" && (
                <div className="browser-bar" style={{ height: 22 }}>
                  <i /> <i /> <i />
                </div>
              )}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={c.src} alt="" className="h-full w-full object-cover object-top" />
              <span className="glass absolute bottom-3 start-3 rounded-full px-3 py-1 text-[11px] font-medium">{c.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* stats rail */}
      <div className="absolute inset-x-0 bottom-0 z-10 hidden border-t border-[var(--line)] md:block">
        <div className="wrap grid grid-cols-4">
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
    </section>
  );
}
