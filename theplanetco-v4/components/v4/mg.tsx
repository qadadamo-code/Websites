"use client";

/* Motion-graphics sections, after the reels Mohammed sent (2026-12-26):
   glowing UI cards wired together, keyword chips, a scroll-driven step diagram,
   gauges that fill, and a checklist that ticks. They use the active theme's own
   colours (--accent, --c1..--c4) and the brand fonts only. */

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type { Lang } from "@/content/v2/types";

if (typeof window !== "undefined") gsap.registerPlugin(ScrollTrigger);

const pad = (n: number) => String(n).padStart(2, "0");
const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function Head({ eyebrow, title, kw }: { eyebrow: string; title: string; kw: string }) {
  return (
    <div className="max-w-4xl">
      <p className="eyebrow">{eyebrow}</p>
      <h2 className="display d-lg mt-6">
        {title} <span className="kw-chip">{kw}</span>
      </h2>
    </div>
  );
}

/* --------------------------------------------------------------- 1. the Planet system: one brand node wired to every service */

export function MgSystem({ lang, services, stats }: { lang: Lang; services: string[]; stats: [string, string][] }) {
  const root = useRef<HTMLElement>(null);
  const ar = lang === "ar";
  const nodes = services.slice(0, 8);
  // positions around the centre (percent of the board)
  const spots = [
    [14, 18], [50, 8], [86, 18], [92, 54], [80, 88], [20, 88], [8, 54], [50, 96],
  ].slice(0, nodes.length);

  useEffect(() => {
    const el = root.current;
    if (!el || reduced()) return;
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ scrollTrigger: { trigger: el, start: "top 70%", once: true } });
      tl.fromTo(".mgs-core", { scale: 0.6, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.9, ease: "back.out(1.8)" })
        .fromTo(".mgs-wire", { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 1, stagger: 0.06, ease: "power2.out" }, "-=0.3")
        .fromTo(".mgs-node", { scale: 0.7, opacity: 0, y: 14 }, { scale: 1, opacity: 1, y: 0, duration: 0.6, stagger: 0.07, ease: "back.out(2)" }, "-=0.8")
        .fromTo(".mgg", { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: 0.8, stagger: 0.1 }, "-=0.4")
        .add(() => el.classList.add("is-on"), "-=0.6");
    }, el);
    return () => ctx.revert();
  }, []);

  return (
    <section ref={root} className="section mg-system relative overflow-hidden">
      <div className="grid-bg pointer-events-none absolute inset-0 opacity-30" aria-hidden />
      <div className="wrap relative">
        <Head eyebrow={ar ? "النظام" : "The system"} title={ar ? "كل خدمة متوصّلة بعلامتك في" : "Every service wired into your brand, in"} kw={ar ? "خطة واحدة" : "one plan"} />
        <div className="mgs-board mt-14" dir="ltr">
          <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            {spots.map(([x, y], i) => (
              <path key={i} className="mgs-wire" pathLength={1} d={`M50 52 C ${50 + (x - 50) * 0.2} ${52 + (y - 52) * 0.8}, ${x - (x - 50) * 0.2} ${y}, ${x} ${y}`} style={{ ["--c" as string]: `var(--c${(i % 4) + 1})`, ["--d" as string]: `${i * 0.35}s` }} />
            ))}
          </svg>
          <div className="mgs-core">
            <span className="mgs-p">P<i /></span>
            <b>{ar ? "علامتك" : "Your brand"}</b>
          </div>
          {nodes.map((t, i) => (
            <div key={i} className="mgs-node" style={{ left: `${spots[i][0]}%`, top: `${spots[i][1]}%`, ["--c" as string]: `var(--c${(i % 4) + 1})` }} dir={ar ? "rtl" : "ltr"}>
              <span className="mgs-ix" dir="ltr">{pad(i + 1)}</span>
              {t}
            </div>
          ))}
        </div>
        <div className="mt-12 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {stats.map(([v, l], i) => (
            <div key={i} className="mgg" style={{ ["--c" as string]: `var(--c${(i % 4) + 1})`, ["--p" as string]: [0.92, 0.7, 0.8, 0.55][i] ?? 0.7 }}>
              <svg viewBox="0 0 100 100" aria-hidden>
                <circle cx="50" cy="50" r="42" />
                <circle cx="50" cy="50" r="42" className="on" pathLength={1} />
              </svg>
              <div>
                <b className="display" dir="ltr">{v}</b>
                <span>{l}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* --------------------------------------------------------------- 2. how we work: pinned diagram that builds itself as you scroll */

type Step = { title: string; body: string; dur: string };

export function MgProcess({ lang, eyebrow, title, steps }: { lang: Lang; eyebrow: string; title: string; steps: Step[] }) {
  const root = useRef<HTMLElement>(null);
  const ar = lang === "ar";
  const n = steps.length;

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const set = (k: number) => el.style.setProperty("--k", String(k));
    if (reduced() || window.matchMedia("(max-width: 1023px)").matches) {
      el.classList.add("is-static");
      set(n);
      return;
    }
    const st = ScrollTrigger.create({
      trigger: el,
      start: "top top",
      end: `+=${n * 70}%`,
      pin: el.querySelector<HTMLElement>(".mgp-pin"),
      scrub: true,
      onUpdate: (s) => {
        const k = Math.min(n - 1, Math.floor(s.progress * n * 0.999));
        if (el.dataset.k !== String(k)) {
          el.dataset.k = String(k);
          set(k);
        }
        el.style.setProperty("--prog", s.progress.toFixed(3));
      },
    });
    el.dataset.k = "0";
    set(0);
    return () => st.kill();
  }, [n]);

  return (
    <section ref={root} className="mg-process relative">
      <div className="mgp-pin section flex min-h-[100svh] items-center">
        <div className="wrap w-full">
          <Head eyebrow={eyebrow} title={title} kw={ar ? "خطوة بخطوة" : "step by step"} />
          <div className="mt-12 grid gap-8 lg:grid-cols-12">
            <ol className="mgp-list lg:col-span-5">
              {steps.map((s, i) => (
                <li key={i} style={{ ["--i" as string]: i }}>
                  <span className="mgp-n" dir="ltr">{pad(i + 1)}</span>
                  <div>
                    <b>{s.title}</b>
                    <small>{s.dur}</small>
                  </div>
                  <span className="mgp-ok">✓</span>
                </li>
              ))}
            </ol>
            <div className="mgp-board lg:col-span-7">
              <div className="mgp-bar" dir="ltr">
                <i /> <i /> <i />
                <span>planet / {ar ? "خطة-الشغل" : "the-plan"}</span>
                <em>
                  <u style={{ width: `calc(var(--prog, 1) * 100%)` }} />
                </em>
              </div>
              <div className="mgp-flow" dir="ltr">
                {steps.map((s, i) => (
                  <div key={i} className="mgp-node" style={{ ["--i" as string]: i, ["--c" as string]: `var(--c${(i % 4) + 1})` }}>
                    <span dir="ltr">{pad(i + 1)}</span>
                    <b dir={ar ? "rtl" : "ltr"}>{s.title}</b>
                  </div>
                ))}
              </div>
              <div className="mgp-caps">
                {steps.map((s, i) => (
                  <p key={i} className="mgp-cap" style={{ ["--i" as string]: i }}>
                    <span className="kw-chip">{s.title}</span> {s.body}
                  </p>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* --------------------------------------------------------------- 3. why Planet: a checklist that ticks, with a score dial */

export function MgChecklist({ lang, items }: { lang: Lang; items: { title: string; body: string }[] }) {
  const root = useRef<HTMLDivElement>(null);
  const ar = lang === "ar";
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    if (reduced()) {
      el.classList.add("is-on");
      return;
    }
    const st = ScrollTrigger.create({ trigger: el, start: "top 70%", once: true, onEnter: () => el.classList.add("is-on") });
    return () => st.kill();
  }, []);
  return (
    <div ref={root} className="mg-check mt-16 grid gap-6 lg:grid-cols-12">
      <div className="mgc-card lg:col-span-8">
        <div className="mgc-top">
          <b>{ar ? "قبل ما تختار وكالة" : "Before you pick an agency"}</b>
          <span className="kw-chip" dir="ltr">
            {items.length} {ar ? "بند" : "checks"}
          </span>
        </div>
        <ul>
          {items.map((it, i) => (
            <li key={i} style={{ ["--i" as string]: i }}>
              <span className="mgc-box">✓</span>
              <div>
                <b>{it.title}</b>
                <p>{it.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
      <div className="mgc-score lg:col-span-4">
        <svg viewBox="0 0 100 100" aria-hidden>
          <circle cx="50" cy="50" r="42" />
          <circle cx="50" cy="50" r="42" className="on" pathLength={1} />
        </svg>
        <div>
          <b className="display" dir="ltr">
            {items.length}/{items.length}
          </b>
          <span>{ar ? "كلها عندنا" : "all covered"}</span>
        </div>
      </div>
    </div>
  );
}
