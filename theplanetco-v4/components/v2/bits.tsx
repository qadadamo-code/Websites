"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";

/** Live Cairo clock. */
export function CairoClock() {
  const [now, setNow] = useState<string>("");
  useEffect(() => {
    const f = () =>
      setNow(new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).format(new Date()));
    f();
    const id = setInterval(f, 1000);
    return () => clearInterval(id);
  }, []);
  return <span className="num" dir="ltr">{now || "--:--:--"}</span>;
}

/** Magnetic hover — the element leans toward the cursor. */
export function Magnetic({ children, strength = 0.35, className }: { children: React.ReactNode; strength?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(pointer: coarse)").matches) return;
    const xTo = gsap.quickTo(el, "x", { duration: 0.8, ease: "elastic.out(1,0.4)" });
    const yTo = gsap.quickTo(el, "y", { duration: 0.8, ease: "elastic.out(1,0.4)" });
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      xTo((e.clientX - (r.left + r.width / 2)) * strength);
      yTo((e.clientY - (r.top + r.height / 2)) * strength);
    };
    const leave = () => {
      xTo(0);
      yTo(0);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
    };
  }, [strength]);
  return (
    <span ref={ref} className={className} style={{ display: "inline-block" }}>
      {children}
    </span>
  );
}

/** Counts up to a number when it scrolls into view. Keeps any prefix/suffix (e.g. "+370"). */
export function CountUp({ value }: { value: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const m = value.match(/^(\D*)(\d+)(\D*)$/);
  useEffect(() => {
    const el = ref.current;
    if (!el || !m) return;
    const target = Number(m[2]);
    const obj = { v: 0 };
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        gsap.to(obj, { v: target, duration: 2.2, ease: "expo.out", onUpdate: () => { el.textContent = `${m[1]}${Math.round(obj.v)}${m[3]}`; } });
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [m]);
  return (
    <span ref={ref} className="num" dir="ltr">
      {value}
    </span>
  );
}

/** Soft spotlight that follows the cursor inside its parent. */
export function Spotlight({ size = 520, color = "var(--glow)" }: { size?: number; color?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    const parent = el?.parentElement;
    if (!el || !parent || window.matchMedia("(pointer: coarse)").matches) return;
    const xTo = gsap.quickTo(el, "x", { duration: 1.2, ease: "power3.out" });
    const yTo = gsap.quickTo(el, "y", { duration: 1.2, ease: "power3.out" });
    const move = (e: PointerEvent) => {
      const r = parent.getBoundingClientRect();
      xTo(e.clientX - r.left - size / 2);
      yTo(e.clientY - r.top - size / 2);
    };
    parent.addEventListener("pointermove", move);
    return () => parent.removeEventListener("pointermove", move);
  }, [size]);
  return (
    <div
      ref={ref}
      aria-hidden
      className="pointer-events-none absolute left-0 top-0 z-0 rounded-full"
      style={{ width: size, height: size, background: `radial-gradient(circle, ${color} 0%, transparent 65%)`, filter: "blur(10px)" }}
    />
  );
}

/** Video that plays only while visible (saves battery and bandwidth). */
export function InViewVideo({ src, poster, className, hoverOnly = false }: { src: string; poster?: string; className?: string; hoverOnly?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v || hoverOnly) return;
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? v.play().catch(() => {}) : v.pause()), { threshold: 0.25 });
    io.observe(v);
    return () => io.disconnect();
  }, [hoverOnly]);
  return (
    <video
      ref={ref}
      className={className}
      src={src}
      poster={poster}
      muted
      loop
      playsInline
      preload="none"
      onMouseEnter={hoverOnly ? (e) => e.currentTarget.play().catch(() => {}) : undefined}
      onMouseLeave={hoverOnly ? (e) => e.currentTarget.pause() : undefined}
    />
  );
}
