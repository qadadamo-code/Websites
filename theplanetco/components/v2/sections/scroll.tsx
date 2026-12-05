"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type { Lang } from "@/content/v2/types";

if (typeof window !== "undefined") gsap.registerPlugin(ScrollTrigger);
const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------------------------------------------------------------------------
   Showreel: a small card that grows to fill the screen as you scroll,
   while the headline parts to either side.
   ------------------------------------------------------------------------- */
export function ShowreelExpand({ src, poster, left, right, label }: { src: string; poster: string; left: string; right: string; label: string }) {
  const root = useRef<HTMLElement>(null);
  const vid = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const v = vid.current;
    const io = v ? new IntersectionObserver(([e]) => (e.isIntersecting ? v.play().catch(() => {}) : v.pause()), { threshold: 0.1 }) : null;
    if (v && io) io.observe(v);
    if (reduced()) return () => io?.disconnect();
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ scrollTrigger: { trigger: el, start: "top top", end: "+=140%", scrub: 0.6, pin: "[data-pin]" } });
      tl.fromTo("[data-frame]", { width: "min(46vw, 620px)", height: "min(30vw, 380px)", borderRadius: 28 }, { width: "100vw", height: "100svh", borderRadius: 0, ease: "power2.inOut" }, 0)
        .to("[data-left]", { xPercent: -120, opacity: 0, ease: "power2.in" }, 0)
        .to("[data-right]", { xPercent: 120, opacity: 0, ease: "power2.in" }, 0)
        .fromTo("[data-veil]", { opacity: 0.35 }, { opacity: 0 }, 0)
        .fromTo("[data-tag]", { opacity: 0, y: 20 }, { opacity: 1, y: 0 }, 0.6);
    }, el);
    return () => {
      ctx.revert();
      io?.disconnect();
    };
  }, []);
  return (
    <section ref={root} className="relative" aria-label={label}>
      <div data-pin className="relative flex h-[100svh] items-center justify-center overflow-hidden">
        <h2 className="display d-xl pointer-events-none absolute inset-x-0 z-10 flex items-center justify-between px-[4vw]" dir="ltr">
          <span data-left className="block">{left}</span>
          <span data-right className="block text-end">{right}</span>
        </h2>
        <div data-frame className="relative overflow-hidden" style={{ width: "min(46vw, 620px)", height: "min(30vw, 380px)", borderRadius: 28 }}>
          <video ref={vid} src={src} poster={poster} muted loop playsInline preload="metadata" className="absolute inset-0 h-full w-full object-cover" />
          <div data-veil className="absolute inset-0 bg-black" />
          <div data-tag className="absolute bottom-6 start-6 flex items-center gap-3 rounded-full bg-black/40 px-4 py-2 text-sm text-white opacity-0 backdrop-blur">
            <span className="h-2 w-2 rounded-full bg-[var(--color-mint)]" /> {label}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------------------
   Manifesto: words light up one by one as you scroll through.
   ------------------------------------------------------------------------- */
export function Manifesto({ text, eyebrow }: { text: string; eyebrow: string }) {
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = root.current;
    if (!el || reduced()) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(".mw", { opacity: 0.12 }, { opacity: 1, stagger: 0.1, ease: "none", scrollTrigger: { trigger: el, start: "top 70%", end: "bottom 60%", scrub: true } });
    }, el);
    return () => ctx.revert();
  }, []);
  return (
    <section ref={root} className="section">
      <div className="wrap">
        <p className="eyebrow mb-10">{eyebrow}</p>
        <p className="display d-lg max-w-[22ch] !leading-[1.12]" style={{ maxWidth: "26ch" }}>
          {text.split(/\s+/).map((w, i) => (
            <span key={i} className="mw">
              {w}{" "}
            </span>
          ))}
        </p>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------------------
   Horizontal pinned track. Children are panels laid out in a row; vertical
   scroll moves them sideways. Falls back to a normal stack on small screens.
   ------------------------------------------------------------------------- */
export function HorizontalTrack({ children, lang, head }: { children: React.ReactNode; lang: Lang; head: React.ReactNode }) {
  const root = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = root.current;
    const tr = track.current;
    if (!el || !tr || reduced()) return;
    const mm = gsap.matchMedia();
    mm.add("(min-width: 1024px)", () => {
      const dist = () => tr.scrollWidth - window.innerWidth + 80;
      const dir = lang === "ar" ? 1 : -1;
      const tween = gsap.to(tr, { x: () => dir * dist(), ease: "none", scrollTrigger: { trigger: el, start: "top top", end: () => `+=${dist()}`, scrub: 0.8, pin: true, invalidateOnRefresh: true, anticipatePin: 1 } });
      gsap.to("[data-progress]", { scaleX: 1, ease: "none", scrollTrigger: { trigger: el, start: "top top", end: () => `+=${dist()}`, scrub: true } });
      return () => tween.kill();
    });
    return () => mm.revert();
  }, [lang]);
  return (
    <section ref={root} className="relative overflow-hidden py-24 lg:flex lg:h-[100svh] lg:flex-col lg:justify-center lg:py-0">
      <div className="wrap mb-12 lg:mb-10">{head}</div>
      <div ref={track} className="flex flex-col gap-5 px-[clamp(1.25rem,4vw,3.5rem)] lg:w-max lg:flex-row lg:gap-6">
        {children}
      </div>
      <div className="wrap mt-10 hidden lg:block">
        <div className="h-px w-full bg-[var(--line)]">
          <div data-progress className="h-px origin-left bg-[var(--color-mint)] rtl:origin-right" style={{ transform: "scaleX(0)" }} />
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------------------
   Stacking cards: each card sticks, and the ones beneath shrink and dim as the
   next one slides over them.
   ------------------------------------------------------------------------- */
export function StackCards({ children }: { children: React.ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = root.current;
    if (!el || reduced()) return;
    const ctx = gsap.context(() => {
      const cards = gsap.utils.toArray<HTMLElement>("[data-stack-card]");
      cards.forEach((card, i) => {
        if (i === cards.length - 1) return;
        gsap.to(card.querySelector("[data-stack-inner]"), {
          scale: 0.9 + i * 0.008,
          opacity: 0.35,
          filter: "blur(2px)",
          ease: "none",
          scrollTrigger: { trigger: cards[i + 1], start: "top bottom", end: "top 15%", scrub: true },
        });
      });
    }, el);
    return () => ctx.revert();
  }, []);
  return (
    <div ref={root} className="relative">
      {children}
    </div>
  );
}

/* ---------------------------------------------------------------------------
   Social wall: columns of posts drifting at different speeds.
   ------------------------------------------------------------------------- */
export function DriftColumns({ columns }: { columns: string[][] }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = root.current;
    if (!el || reduced()) return;
    const ctx = gsap.context(() => {
      gsap.utils.toArray<HTMLElement>("[data-col]").forEach((col, i) => {
        const dist = [-22, 14, -30, 18, -16][i % 5];
        gsap.fromTo(col, { yPercent: dist > 0 ? -dist : 0 }, { yPercent: dist > 0 ? 0 : dist, ease: "none", scrollTrigger: { trigger: el, start: "top bottom", end: "bottom top", scrub: true } });
      });
    }, el);
    return () => ctx.revert();
  }, []);
  return (
    <div ref={root} className="relative h-[115vh] overflow-hidden" dir="ltr">
      <div className="absolute inset-x-[-4vw] top-[-10vh] grid grid-cols-3 gap-4 md:grid-cols-5">
        {columns.map((col, i) => (
          <div key={i} data-col className={`flex flex-col gap-4 ${i > 2 ? "hidden md:flex" : ""}`}>
            {col.map((src) => (
              <div key={src} className="overflow-hidden rounded-[14px] border border-[var(--line)] bg-[var(--bg-2)]" style={{ aspectRatio: "4/5" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-1000 hover:scale-105" />
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="pointer-events-none absolute inset-0" style={{ background: "linear-gradient(var(--bg) 0%, transparent 18%, transparent 82%, var(--bg) 100%)" }} />
    </div>
  );
}

/* ---------------------------------------------------------------------------
   Process line: a vertical line that draws itself as you scroll.
   ------------------------------------------------------------------------- */
export function DrawLine() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reduced()) return;
    const t = gsap.fromTo(el, { scaleY: 0 }, { scaleY: 1, ease: "none", scrollTrigger: { trigger: el.parentElement, start: "top 70%", end: "bottom 60%", scrub: true } });
    return () => {
      t.scrollTrigger?.kill();
      t.kill();
    };
  }, []);
  return (
    <div className="absolute bottom-0 start-[7px] top-0 w-px bg-[var(--line)] md:start-[calc(25%-0.5px)]">
      <div ref={ref} className="h-full w-px origin-top bg-[var(--color-mint)]" />
    </div>
  );
}

export function TabLink({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}
