"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Menu, X, ChevronDown } from "lucide-react";
import { ctas, mainNav, site } from "@/content/site";
import { services, solutions } from "@/content/services";
import { cn } from "@/lib/utils";
import { Wordmark } from "@/components/ui/wordmark";
import { OwnerMenu } from "@/components/layout/owner-menu";
import { Button } from "@/components/ui/button";

export function Navbar() {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [servicesOpen, setServicesOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const servicesRef = useRef<HTMLLIElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const isAbout = pathname === "/about";

  // Lock scroll, trap focus and close on Escape while the menu is open.
  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        toggleRef.current?.focus();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;

      const focusables = panelRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input, [tabindex]:not([tabindex="-1"])',
      );
      if (focusables.length === 0) return;

      const first = focusables[0];
      const last = focusables[focusables.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    panelRef.current?.querySelector<HTMLElement>("a")?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  /* Services dropdown: close on outside click and on Escape. Ten top-level
     links would not fit the compact bar, so the eleven services live in a
     grouped panel instead. */
  useEffect(() => {
    if (!servicesOpen) return;

    const onPointerDown = (event: PointerEvent) => {
      if (!servicesRef.current?.contains(event.target as Node)) {
        setServicesOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setServicesOpen(false);
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [servicesOpen]);

  /* The homepage header runs on a pale ground, so white nav text would be
     invisible over it. The bar switches to ink until the page scrolls away
     from the hero, at which point the dark surfaces resume. */
  const onLight = pathname === "/" && !scrolled;

  /* About runs the bar with no panel at all — no fill, blur, rim or shadow —
     so it sits directly on the page. Contrast comes from `.nav-scrim` instead
     of from a surface of its own. */
  const overScene = isAbout;

  /* Ink content is needed on the homepage hero only. About deliberately does
     not adapt: the bar there sits on `.nav-scrim`, a dark gradient of its own,
     so switching to ink over a light section put dark text on a dark ground —
     the opposite of readable. The scrim is the contrast; the links stay white
     the whole way down, and nothing flickers at a section boundary because
     nothing is being detected any more. */
  const onInk = onLight;

  const linkTone = (active: boolean) =>
    onInk
      ? active
        ? "text-ink"
        : "text-ink/70 hover:text-ink"
      : active
        ? "text-white"
        : "text-text-dim hover:text-white";

  return (
    <header className="fixed inset-x-0 top-0 z-50">
      {/* About only — see `.nav-scrim`. First child, so it sits under the bar's
          own contents and over the page. */}
      {isAbout && <div aria-hidden="true" className="nav-scrim" />}

      {/* pt-3 + h-16 = --nav-h, so the floating bar occupies exactly the
          offset every header already reserves. */}
      <div className="mx-auto max-w-[var(--container-wide)] px-4 pt-3 sm:px-6">
        <nav
          aria-label="Main"
          className={cn(
            "glass-panel glass-panel-nav flex h-[3.25rem] items-center justify-between gap-6 px-3 sm:h-14 sm:px-5",
            onLight && "glass-panel-daylight",
            overScene && "glass-panel-clear",
            scrolled && "is-scrolled",
          )}
        >
          <Wordmark
            asLink
            priority
            variant="monogram"
            tone={onInk ? "dark" : "light"}
            className="h-7 sm:h-8"
          />

          {/* Desktop */}
          <ul className="hidden items-center gap-1 lg:flex">
          {mainNav.map((link) => {
            const active = isActive(link.href);

            /* Services carries a grouped panel of all eleven services. The
               label stays a link so it still reaches the overview page —
               the chevron beside it is what opens the menu. */
            if (link.href === "/services") {
              return (
                <li key={link.href} ref={servicesRef} className="relative">
                  <span className="flex items-center">
                    <Link
                      href={link.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group relative block py-2 pl-3.5 pr-1 text-body-sm font-medium transition-colors duration-200",
                        linkTone(active),
                      )}
                    >
                      {link.label}
                      <span
                        aria-hidden="true"
                        className={cn(
                          "absolute bottom-0.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-signal transition-all duration-200 ease-[var(--ease-gravity)]",
                          active
                            ? "scale-100 opacity-100 shadow-[0_0_10px_rgba(57,134,211,.9)]"
                            : "scale-0 opacity-0 group-hover:scale-100 group-hover:opacity-50",
                        )}
                      />
                    </Link>

                    <button
                      type="button"
                      onClick={() => setServicesOpen((v) => !v)}
                      aria-expanded={servicesOpen}
                      aria-controls="services-menu"
                      aria-label={servicesOpen ? "Hide services" : "Show all services"}
                      className={cn(
                        "rounded p-1.5 transition-colors duration-200",
                        linkTone(active),
                      )}
                    >
                      <ChevronDown
                        size={13}
                        strokeWidth={2}
                        aria-hidden="true"
                        className={cn(
                          "transition-transform duration-200",
                          servicesOpen && "rotate-180",
                        )}
                      />
                    </button>
                  </span>

                  {/* Positioning sits on the wrapper, the glass on the inner
                      box. `.glass-panel` declares `position: relative` in
                      unlayered CSS, which beats Tailwind's `absolute` utility —
                      putting both on one element dropped the menu into normal
                      flow and stretched its list item. */}
                  <div
                    id="services-menu"
                    hidden={!servicesOpen}
                    /* Centred on the trigger and clamped to the viewport. Right-aligning a
                       544px panel to a mid-nav item pushed it 62px off the left
                       edge at 1130px, where body `overflow-x: hidden` silently
                       clipped it rather than scrolling. */
                    className="absolute left-1/2 top-[calc(100%+0.75rem)] w-[min(34rem,calc(100vw-2rem))] -translate-x-1/2"
                  >
                    <div className="glass-panel glass-panel-opaque grid grid-cols-2 gap-x-8 gap-y-5 p-6 [--panel-radius:var(--radius-glass-sm)]">
                      <div>
                        <p className="t-mono mb-3 text-text-dim">Services</p>
                        <ul className="flex flex-col">
                          {services.map((service) => (
                            <li key={service.slug}>
                              <Link
                                href={`/services/${service.slug}`}
                                onClick={() => setServicesOpen(false)}
                                className="block rounded px-2 py-1.5 text-body-sm text-text-dim transition-colors duration-200 hover:bg-white/5 hover:text-white"
                              >
                                {service.title}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div>
                        <p className="t-mono mb-3 text-signal">Products</p>
                        <ul className="flex flex-col">
                          {solutions.map((solution) => (
                            <li key={solution.slug}>
                              <Link
                                href={`/services/${solution.slug}`}
                                onClick={() => setServicesOpen(false)}
                                className="block rounded px-2 py-1.5 text-body-sm text-text-dim transition-colors duration-200 hover:bg-white/5 hover:text-white"
                              >
                                {solution.title}
                              </Link>
                            </li>
                          ))}
                        </ul>

                        <Link
                          href="/services"
                          onClick={() => setServicesOpen(false)}
                          className="t-mono mt-4 inline-block px-2 text-signal transition-colors duration-200 hover:text-ionosphere"
                        >
                          All services →
                        </Link>
                      </div>

                      {/* The owner's way back to the dashboard once signed in.
                          A visitor sees nothing here at all — including the
                          rule, which is why the border is on the component
                          rather than on a wrapper that would always render. */}
                      <OwnerMenu
                        onNavigate={() => setServicesOpen(false)}
                        className="col-span-2 border-t border-[var(--line-soft)] pt-3"
                        linkClassName="t-mono rounded px-2 py-1 text-text-dim transition-colors duration-200 hover:text-white"
                      />
                    </div>
                  </div>
                </li>
              );
            }

            return (
              <li key={link.href}>
                <Link
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "group relative block px-3.5 py-2 text-body-sm font-medium transition-colors duration-200",
                    linkTone(active),
                  )}
                >
                  {link.label}
                  {/* Active state: a dot beneath the item (guidelines 09/13) */}
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute bottom-0.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-signal transition-all duration-200 ease-[var(--ease-gravity)]",
                      active
                        ? "scale-100 opacity-100 shadow-[0_0_10px_rgba(57,134,211,.9)]"
                        : "scale-0 opacity-0 group-hover:scale-100 group-hover:opacity-50",
                    )}
                  />
                </Link>
              </li>
            );
          })}
        </ul>

        <div className="flex items-center gap-3">
          {/* Wrapper carries the responsive hide. `hidden` on the Button
              itself loses to `.btn { display: inline-flex }`, which is
              unlayered CSS and therefore beats Tailwind's utility layer. */}
          <span className="hidden sm:block">
            <Button href={ctas.primary.href} size="sm" withArrow>
              {ctas.primary.label}
            </Button>
          </span>

          <button
            ref={toggleRef}
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? "Close menu" : "Open menu"}
            className={cn(
              "grid h-10 w-10 place-items-center rounded-full border transition-colors duration-200 hover:border-signal/60 lg:hidden",
              onInk
                ? "border-ink/25 text-ink"
                : "border-[var(--line)] text-white",
            )}
          >
            {open ? <X size={18} strokeWidth={1.5} /> : <Menu size={18} strokeWidth={1.5} />}
          </button>
        </div>
        </nav>
      </div>

      {/* Mobile menu */}
      <div
        id="mobile-menu"
        ref={panelRef}
        hidden={!open}
        className="fixed inset-x-0 top-[var(--nav-h)] bottom-0 z-40 overflow-y-auto border-t border-[var(--line-soft)] bg-void/95 backdrop-blur-2xl lg:hidden"
      >
        <div className="flex min-h-full flex-col justify-between px-5 py-8 sm:px-8">
          <ul className="flex flex-col">
            {mainNav.map((link, i) => {
              const active = isActive(link.href);
              return (
                <li key={link.href} className="border-b border-[var(--line-soft)]">
                  <Link
                    href={link.href}
                    onClick={() => setOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-baseline gap-4 py-4 transition-colors duration-200",
                      active ? "text-white" : "text-text-dim",
                    )}
                  >
                    <span className="t-mono text-signal">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span className="t-display text-[1.5rem]">{link.label}</span>
                    {active && <span className="dot ml-1" aria-hidden="true" />}
                  </Link>

                  {/* All eleven services listed inline on mobile — a nested
                      disclosure inside a full-screen menu is more taps than it
                      is worth. */}
                  {link.href === "/services" && (
                    <ul className="flex flex-col gap-1 pb-4 pl-10">
                      {[...services, ...solutions].map((service) => (
                        <li key={service.slug}>
                          <Link
                            href={`/services/${service.slug}`}
                            onClick={() => setOpen(false)}
                            className="block py-1.5 text-body-sm text-text-dim transition-colors duration-200 hover:text-white"
                          >
                            {service.title}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>

          <div className="mt-10 flex flex-col gap-6">
            <Button
              href={ctas.primary.href}
              withArrow
              magnetic={false}
              onClick={() => setOpen(false)}
              className="w-full"
            >
              {ctas.primary.label}
            </Button>
            <p className="t-mono text-text-dim">
              {site.base.city} · {site.base.coordinates}
            </p>

            <OwnerMenu
              onNavigate={() => setOpen(false)}
              className="-mt-3"
              linkClassName="t-mono rounded px-1 py-1 text-text-dim transition-colors duration-200 hover:text-white"
            />
          </div>
        </div>
      </div>
    </header>
  );
}
