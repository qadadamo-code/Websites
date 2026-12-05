import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { site } from "@/content/site";
import { Button } from "@/components/ui/button";
import { AlienMark } from "@/components/ui/alien-mark";

/** Branded 404 — one of the three surfaces where the Alien is allowed. */
export default function NotFound() {
  const links = [
    { label: "Home", href: "/", caption: "Back to the start" },
    { label: "Work", href: "/work", caption: "Selected case studies" },
    { label: "Contact", href: "/contact", caption: "Get in touch" },
  ];

  return (
    <section className="surface-void grain starfield relative flex min-h-[100svh] items-center overflow-hidden py-24">
      <div
        aria-hidden="true"
        className="glow-source anim-glow"
        style={{
          width: "60%",
          height: "60%",
          left: "50%",
          top: "45%",
          transform: "translate(-50%,-50%)",
        }}
      />

      <div className="relative z-10 mx-auto grid max-w-[var(--container-content)] items-center gap-12 px-5 sm:px-8 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="flex flex-col gap-6">
          <p className="t-mono flex items-center gap-2.5 text-signal">
            <span className="dot !h-1.5 !w-1.5" aria-hidden="true" />
            Error 404 — page not found
          </p>

          <h1 className="t-hero text-white">
            <span className="t-haze">We can&rsquo;t find</span> that page.
          </h1>

          <p className="t-personality text-[clamp(1.5rem,1rem+2vw,2.5rem)] text-ionosphere">
            nothing here but stars
          </p>

          <p className="t-prose text-body text-text-dim">
            The link you followed doesn&rsquo;t lead anywhere on this site. The page may
            have moved, or it may never have existed. Here are three that definitely
            do work.
          </p>

          <ul className="mt-2 flex flex-col gap-2">
            {links.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="group flex items-center justify-between gap-4 border-b border-[var(--line-soft)] py-4 transition-colors duration-200 hover:border-signal/50"
                >
                  <span className="flex flex-col">
                    <span className="t-h3 text-[1.0625rem] text-white transition-colors duration-200 group-hover:text-ionosphere">
                      {link.label}
                    </span>
                    <span className="t-mono mt-1 text-text-dim">{link.caption}</span>
                  </span>
                  <ArrowUpRight
                    size={18}
                    strokeWidth={1.5}
                    aria-hidden="true"
                    className="shrink-0 text-signal transition-transform duration-200 group-hover:translate-x-1 group-hover:-translate-y-1"
                  />
                </Link>
              </li>
            ))}
          </ul>

          <div className="mt-4">
            <Button href="/start-a-project" withArrow>
              Start a project
            </Button>
          </div>
        </div>

        <div className="flex flex-col items-center gap-6">
          <AlienMark className="w-48 text-ionosphere anim-float sm:w-64" />
          <p className="t-mono text-center text-text-dim">
            {site.base.city} · {site.base.coordinates}
          </p>
        </div>
      </div>
    </section>
  );
}
