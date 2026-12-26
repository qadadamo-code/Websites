"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import type { Lang } from "@/content/v2/types";
import { dict, href } from "@/content/v2/dict";

export function PMark({ className = "" }: { className?: string }) {
  return (
    <span className={`pmark ${className}`} aria-hidden>
      <i />
    </span>
  );
}

export function Logo({ lang }: { lang: Lang }) {
  return (
    <Link href={href(lang, "/")} className="group flex items-center gap-3" aria-label="Planet Creative Marketing">
      <PMark className="text-[2rem] transition-transform duration-700 group-hover:-rotate-6" />
      <span className="leading-none" dir="ltr">
        <span className="block font-[family-name:var(--font-armstrong)] text-[1.05rem] font-extrabold tracking-[0.02em]">PLANET</span>
        <span className="mt-1 block text-[0.62rem] tracking-[0.12em] text-[var(--muted)]">CREATIVE MARKETING</span>
      </span>
    </Link>
  );
}

export function altPath(pathname: string, lang: Lang) {
  const to = lang === "ar" ? "/en" : "/ar";
  return pathname.replace(/^\/(ar|en)(?=\/|$)/, to);
}

export function ThemeToggle({ lang, compact = false }: { lang: Lang; compact?: boolean }) {
  const d = dict(lang);
  const [theme, setTheme] = useState<"night" | "day">("night");
  useEffect(() => {
    setTheme((document.documentElement.dataset.theme as "night" | "day") || "night");
  }, []);
  const toggle = () => {
    const next = theme === "night" ? "day" : "night";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try {
      sessionStorage.setItem("planet-theme", next);
    } catch {}
  };
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={d.theme.toggle}
      className="relative flex h-10 items-center gap-2 rounded-full border border-[var(--line-2)] px-1.5 text-xs transition-colors hover:border-[var(--fg)]"
    >
      <span className="relative grid h-7 w-7 place-items-center overflow-hidden rounded-full bg-[var(--surface-2)]">
        {/* sun / moon morph */}
        <span
          className="block h-3.5 w-3.5 rounded-full transition-all duration-700"
          style={{
            background: theme === "night" ? "transparent" : "#f2b84b",
            boxShadow: theme === "night" ? "inset -4px -2px 0 0 var(--fg)" : "0 0 12px #f2b84b",
            transform: theme === "night" ? "rotate(-30deg)" : "rotate(0)",
          }}
        />
      </span>
      {!compact && <span className="pe-2 font-medium">{theme === "night" ? d.theme.night : d.theme.day}</span>}
    </button>
  );
}

export function LangSwitch({ lang }: { lang: Lang }) {
  const pathname = usePathname() || "/";
  const d = dict(lang);
  return (
    <Link
      href={altPath(pathname, lang)}
      data-no-transition
      aria-label={d.langLabel}
      hrefLang={lang === "en" ? "ar" : "en"}
      className="flex h-10 items-center rounded-full border border-[var(--line-2)] px-4 text-sm font-medium transition-colors hover:border-[var(--fg)]"
      style={{ fontFamily: lang === "en" ? "var(--font-plex-ar)" : "var(--font-montserrat)" }}
    >
      {d.langName}
    </Link>
  );
}

export function Header({ lang }: { lang: Lang }) {
  const d = dict(lang);
  const pathname = usePathname() || "/";
  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const last = useRef(0);

  const links = [
    { href: "/work", label: d.nav.work },
    { href: "/services", label: d.nav.services },
    { href: "/systems", label: d.nav.systems },
    { href: "/about", label: d.nav.about },
    { href: "/team", label: d.nav.team },
    { href: "/contact", label: d.nav.contact },
  ];

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 40);
      setHidden(y > 300 && y > last.current && !open);
      last.current = y;
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [open]);

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    const el = menuRef.current;
    if (!el) return;
    if (open) {
      gsap.set(el, { display: "flex" });
      gsap.fromTo(el, { clipPath: "circle(0% at 100% 0%)" }, { clipPath: "circle(150% at 100% 0%)", duration: 0.9, ease: "expo.inOut" });
      gsap.fromTo(el.querySelectorAll("[data-m]"), { yPercent: 120 }, { yPercent: 0, duration: 1, ease: "expo.out", stagger: 0.05, delay: 0.3 });
    } else {
      gsap.to(el, { clipPath: "circle(0% at 100% 0%)", duration: 0.6, ease: "expo.inOut", onComplete: () => { gsap.set(el, { display: "none" }); } });
    }
  }, [open]);

  const isActive = (p: string) => {
    const clean = lang === "ar" ? pathname.replace(/^\/ar/, "") || "/" : pathname;
    return clean === p || clean.startsWith(p + "/");
  };

  return (
    <>
      <header
        className={`fixed inset-x-0 top-0 z-[100] transition-transform duration-700 ${hidden ? "-translate-y-full" : "translate-y-0"}`}
        style={{ transitionTimingFunction: "cubic-bezier(.16,1,.3,1)" }}
      >
        <div className={`transition-all duration-700 ${scrolled ? "glass border-b border-[var(--line)]" : ""}`}>
          <div className="wrap flex h-[76px] items-center justify-between gap-6">
            <Logo lang={lang} />
            <nav className="hidden items-center gap-1 lg:flex" aria-label="Main">
              {links.map((l) => (
                <Link
                  key={l.href}
                  href={href(lang, l.href)}
                  className={`relative rounded-full px-4 py-2 text-[0.92rem] font-medium transition-colors ${isActive(l.href) ? "text-[var(--fg)]" : "text-[var(--fg-2)] hover:text-[var(--fg)]"}`}
                >
                  {l.label}
                  {isActive(l.href) && <span className="absolute inset-x-4 -bottom-0.5 mx-auto h-[5px] w-[5px] rounded-full bg-[var(--color-mint)]" />}
                </Link>
              ))}
            </nav>
            <div className="flex items-center gap-2">
              <div className="hidden items-center gap-2 md:flex">
                <ThemeToggle lang={lang} compact />
                <LangSwitch lang={lang} />
              </div>
              <Link href={href(lang, "/brief")} className="btn btn-primary hidden h-10 px-5 text-sm sm:inline-flex">
                {d.brief}
              </Link>
              <button
                type="button"
                onClick={() => setOpen((o) => !o)}
                className="relative z-[120] grid h-10 w-10 place-items-center rounded-full border border-[var(--line-2)] lg:hidden"
                aria-expanded={open}
                aria-label={open ? d.close : d.menu}
              >
                <span className="relative block h-3 w-4">
                  <span className={`absolute left-0 top-0 h-[1.5px] w-4 bg-current transition-transform duration-500 ${open ? "translate-y-[5px] rotate-45" : ""}`} />
                  <span className={`absolute bottom-0 left-0 h-[1.5px] w-4 bg-current transition-transform duration-500 ${open ? "-translate-y-[5px] -rotate-45" : ""}`} />
                </span>
              </button>
            </div>
          </div>
        </div>
      </header>

      <div ref={menuRef} className="fixed inset-0 z-[95] hidden flex-col justify-between gap-8 overflow-y-auto overscroll-contain bg-[var(--bg-2)] px-6 pb-10 pt-28" style={{ clipPath: "circle(0% at 100% 0%)" }}>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label={d.close}
          className="absolute end-6 top-6 grid h-11 w-11 place-items-center rounded-full border border-[var(--line-2)] text-[var(--fg)]"
        >
          <span className="relative block h-3 w-4">
            <span className="absolute left-0 top-[5px] h-[1.5px] w-4 rotate-45 bg-current" />
            <span className="absolute left-0 top-[5px] h-[1.5px] w-4 -rotate-45 bg-current" />
          </span>
        </button>
        <nav className="flex flex-col gap-1">
          {[{ href: "/", label: lang === "ar" ? "الرئيسية" : "Home" }, ...links, { href: "/quote", label: d.quote }].map((l) => (
            <span key={l.href} className="block overflow-hidden">
              <Link data-m href={href(lang, l.href)} onClick={() => setOpen(false)} className="display block py-1 text-[clamp(1.7rem,5.6svh,2.6rem)]">
                {l.label}
              </Link>
            </span>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <ThemeToggle lang={lang} />
          <LangSwitch lang={lang} />
        </div>
      </div>
    </>
  );
}
