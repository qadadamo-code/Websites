"use client";

import { createContext, useContext, useEffect, useLayoutEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";

if (typeof window !== "undefined") gsap.registerPlugin(ScrollTrigger);

const useIso = typeof window !== "undefined" ? useLayoutEffect : useEffect;

type Ctx = { lenis: () => Lenis | null };
const MotionCtx = createContext<Ctx>({ lenis: () => null });
export const useMotion = () => useContext(MotionCtx);

const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Smooth scroll, scroll reveals and the page-transition curtain, for the whole public site. */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  const lenisRef = useRef<Lenis | null>(null);
  const curtainRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const router = useRouter();
  const navigating = useRef(false);

  // Lenis + GSAP ticker
  useEffect(() => {
    if (reduced()) return;
    const lenis = new Lenis({ duration: 1.15, easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)), smoothWheel: true });
    lenisRef.current = lenis;
    lenis.on("scroll", ScrollTrigger.update);
    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    return () => {
      gsap.ticker.remove(tick);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, []);

  // Reveal-on-scroll for every [data-reveal] on the current page
  useIso(() => {
    const ctx = gsap.context(() => {
      const els = gsap.utils.toArray<HTMLElement>("[data-reveal]");
      if (reduced()) {
        els.forEach((el) => el.classList.add("is-in"));
        return;
      }
      els.forEach((el) => {
        const kind = el.dataset.reveal || "up";
        const delay = Number(el.dataset.delay || 0);
        const st = { trigger: el, start: el.dataset.start || "top 88%", once: true };
        gsap.set(el, { opacity: 1 });
        el.classList.add("is-in");
        if (kind === "words") {
          const parts = el.querySelectorAll<HTMLElement>(".w > span");
          gsap.fromTo(parts, { yPercent: 115, rotate: 4 }, { yPercent: 0, rotate: 0, duration: 1.2, ease: "expo.out", stagger: 0.045, delay, scrollTrigger: st });
        } else if (kind === "lines") {
          const parts = el.querySelectorAll<HTMLElement>(".line-mask > span");
          gsap.fromTo(parts, { yPercent: 110 }, { yPercent: 0, duration: 1.3, ease: "expo.out", stagger: 0.09, delay, scrollTrigger: st });
        } else if (kind === "stagger") {
          const parts = el.querySelectorAll<HTMLElement>("[data-item]");
          gsap.fromTo(parts, { y: 50, opacity: 0 }, { y: 0, opacity: 1, duration: 1.1, ease: "expo.out", stagger: 0.07, delay, scrollTrigger: st });
        } else if (kind === "scale") {
          gsap.fromTo(el, { scale: 0.9, opacity: 0, filter: "blur(8px)" }, { scale: 1, opacity: 1, filter: "blur(0px)", duration: 1.4, ease: "expo.out", delay, scrollTrigger: st });
        } else if (kind === "fade") {
          gsap.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 1.2, ease: "power2.out", delay, scrollTrigger: st });
        } else if (kind === "clip") {
          gsap.fromTo(el, { clipPath: "inset(18% 12% 18% 12% round 28px)" }, { clipPath: "inset(0% 0% 0% 0% round 22px)", duration: 1.6, ease: "expo.out", delay, scrollTrigger: st });
        } else {
          gsap.fromTo(el, { y: 60, opacity: 0 }, { y: 0, opacity: 1, duration: 1.2, ease: "expo.out", delay, scrollTrigger: st });
        }
      });

      gsap.utils.toArray<HTMLElement>("[data-parallax]").forEach((el) => {
        if (reduced()) return;
        const speed = Number(el.dataset.parallax || 0.15);
        gsap.fromTo(el, { yPercent: -speed * 50 }, { yPercent: speed * 50, ease: "none", scrollTrigger: { trigger: el.parentElement || el, start: "top bottom", end: "bottom top", scrub: true } });
      });
    });
    const t = setTimeout(() => ScrollTrigger.refresh(), 400);
    return () => {
      clearTimeout(t);
      ctx.revert();
    };
  }, [pathname]);

  // Curtain out after navigation
  useIso(() => {
    lenisRef.current?.scrollTo(0, { immediate: true });
    window.scrollTo(0, 0);
    const c = curtainRef.current;
    if (!c) return;
    if (navigating.current) {
      gsap.fromTo(c, { yPercent: 0 }, { yPercent: -100, duration: 0.9, ease: "expo.inOut", delay: 0.05, onComplete: () => { gsap.set(c, { yPercent: 100 }); } });
      navigating.current = false;
    }
  }, [pathname]);

  // Intercept internal links → curtain in → navigate
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement).closest("a");
      if (!a || a.target === "_blank" || a.hasAttribute("download") || a.dataset.noTransition !== undefined) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;
      if (url.pathname.startsWith("/admin") || url.pathname.startsWith("/api")) return;
      if (url.pathname === location.pathname) {
        if (url.hash) {
          e.preventDefault();
          const target = document.querySelector(url.hash);
          if (target) lenisRef.current ? lenisRef.current.scrollTo(target as HTMLElement, { offset: -80 }) : target.scrollIntoView({ behavior: "smooth" });
        }
        return;
      }
      e.preventDefault();
      if (navigating.current) return;
      navigating.current = true;
      const c = curtainRef.current;
      const go = () => router.push(url.pathname + url.search + url.hash);
      if (!c || reduced()) return go();
      gsap.fromTo(c, { yPercent: 100 }, { yPercent: 0, duration: 0.7, ease: "expo.inOut", onComplete: go });
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [router]);

  return (
    <MotionCtx.Provider value={{ lenis: () => lenisRef.current }}>
      {children}
      <div ref={curtainRef} className="curtain" aria-hidden>
        <span className="pmark">
          <i />
        </span>
      </div>
    </MotionCtx.Provider>
  );
}

/** Split a heading into word masks for the "words" reveal. Server-safe. */
export function Words({ text, className, kw = false }: { text: string; className?: string; kw?: boolean }) {
  const words = text.split(/\s+/).filter(Boolean);
  return (
    <span className={className} data-reveal="words">
      {words.map((w, i) => (
        <span key={i} className={kw && i === words.length - 1 ? "w kw" : "w"} style={{ display: "inline-block", overflow: "hidden", verticalAlign: "top", paddingBottom: "0.1em", marginBottom: "-0.1em" }}>
          <span style={{ display: "inline-block" }}>{w}</span>
          {i < words.length - 1 ? " " : ""}
        </span>
      ))}
    </span>
  );
}
