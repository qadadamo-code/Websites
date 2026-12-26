import Link from "next/link";
import type { ClientLogo, Faq, Lang, Project, TeamMember, WebsiteShot, Capability } from "@/content/v2/types";
import { t, lines } from "@/content/v2/types";
import { dict, href } from "@/content/v2/dict";
import { Words } from "./motion";
import { Magnetic } from "./bits";

export function SectionHead({ eyebrow, title, lead, action, center = false }: { eyebrow: string; title: string; lead?: string; action?: React.ReactNode; center?: boolean }) {
  return (
    <div className={`flex flex-col gap-8 ${center ? "items-center text-center" : "lg:flex-row lg:items-end lg:justify-between"}`}>
      <div className={center ? "max-w-4xl" : "max-w-4xl"}>
        <p className="eyebrow" data-reveal="fade">
          {eyebrow}
        </p>
        <h2 className="display d-lg mt-6">
          <Words text={title} kw />
        </h2>
        {lead && (
          <p className="lead mt-6 max-w-2xl" data-reveal="up" data-delay="0.15">
            {lead}
          </p>
        )}
      </div>
      {action && (
        <div data-reveal="up" className="shrink-0">
          {action}
        </div>
      )}
    </div>
  );
}

export function Arrow() {
  return <span className="arrow">→</span>;
}

export function LogoTile({ c, lang }: { c: ClientLogo; lang: Lang }) {
  return (
    <div className="group relative flex aspect-[3/2] items-center justify-center overflow-hidden border-[var(--line)] p-4 transition-colors duration-500 hover:bg-[var(--surface)]" title={c.name}>
      <span className="logo-mask block h-[58%] w-[78%] text-[var(--fg-2)] transition-all duration-500 group-hover:scale-105 group-hover:text-[var(--fg)]" style={{ ["--src" as string]: `url(${c.logo})` }} role="img" aria-label={c.name} />
      <span className="absolute bottom-2 start-3 text-[10px] text-[var(--muted)] opacity-0 transition-opacity duration-500 group-hover:opacity-100">{t(c.sector, lang)}</span>
    </div>
  );
}

export function LogoMarquee({ logos, reverse = false, dur = 60 }: { logos: ClientLogo[]; reverse?: boolean; dur?: number }) {
  const row = (
    <div className="marquee-track gap-16 pe-16" style={{ ["--dur" as string]: `${dur}s` }}>
      {logos.map((c) => (
        <span key={c.slug} className="logo-mask block h-12 w-32 shrink-0 text-[var(--fg-2)]" style={{ ["--src" as string]: `url(${c.logo})` }} role="img" aria-label={c.name} />
      ))}
    </div>
  );
  return (
    <div className={`marquee ${reverse ? "reverse" : ""}`} dir="ltr">
      {row}
      <div aria-hidden className="contents">
        {row}
      </div>
    </div>
  );
}

export function WorkCard({ p, lang, tall = false }: { p: Project; lang: Lang; tall?: boolean }) {
  const d = dict(lang);
  const pics = p.gallery.slice(0, 3);
  return (
    <Link href={href(lang, `/work/${p.slug}`)} className="group block" data-item>
      <div className={`relative overflow-hidden rounded-[22px] border border-[var(--line)] bg-[var(--bg-2)] ${tall ? "aspect-[4/5]" : "aspect-[5/4]"}`}>
        <div className="absolute inset-0 grid grid-cols-3 gap-1.5 p-1.5 transition-transform duration-[1.2s] ease-[cubic-bezier(.16,1,.3,1)] group-hover:scale-[1.04]">
          {pics.map((src, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={src} src={src} alt="" loading="lazy" className={`h-full w-full rounded-[14px] object-cover ${i === 1 ? "translate-y-6" : ""}`} />
          ))}
        </div>
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 p-6 text-white">
          <div>
            <span className="logo-mask mb-4 block h-9 w-24 text-white" style={{ ["--src" as string]: `url(${p.logo})`, maskPosition: lang === "ar" ? "right center" : "left center", WebkitMaskPosition: lang === "ar" ? "right center" : "left center" }} />
            <h3 className="text-2xl font-semibold">{lang === "ar" ? p.clientAr || p.client : p.client}</h3>
            <p className="mt-1 text-sm text-white/70">
              {t(p.industry, lang)} · {t(p.location, lang)}
            </p>
          </div>
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white text-black transition-transform duration-700 group-hover:-rotate-45 rtl:group-hover:rotate-[225deg] rtl:rotate-180">→</span>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {p.disciplines.map((x) => (
          <span key={x} className="chip text-[11px]">
            {d.disciplineNames[x]}
          </span>
        ))}
      </div>
    </Link>
  );
}

export function WebCard({ w, lang }: { w: WebsiteShot; lang: Lang }) {
  return (
    <a href={w.url} target="_blank" rel="noopener" className="web-card group block" data-item>
      <div className="browser">
        <div className="browser-bar">
          <i /> <i /> <i />
          <span dir="ltr">{w.url.replace(/^https?:\/\//, "").replace(/\/$/, "")}</span>
        </div>
        <div className="relative aspect-[16/11] overflow-hidden" style={{ ["--frame-h" as string]: "100%" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={w.long || w.shot} alt={w.name} loading="lazy" className="long-shot absolute inset-x-0 top-0 w-full" />
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold">{w.name}</h3>
          <p className="text-sm text-[var(--muted)]">{t(w.sector, lang)}</p>
        </div>
        <span className="text-sm text-[var(--muted)] transition-colors group-hover:text-[var(--fg)]" dir="ltr">
          ↗
        </span>
      </div>
    </a>
  );
}

export function TeamCard({ m, lang, big = false }: { m: TeamMember; lang: Lang; big?: boolean }) {
  const name = t(m.name, lang);
  const initials = m.name.en
    .split(" ")
    .map((s) => s[0])
    .slice(0, 2)
    .join("");
  return (
    <figure className="group" data-item>
      <div className={`relative overflow-hidden rounded-[20px] border border-[var(--line)] bg-[var(--bg-2)] ${big ? "aspect-[4/5]" : "aspect-square"}`}>
        {m.photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={m.photo} alt={name} loading="lazy" className="h-full w-full object-cover grayscale transition-all duration-[1.2s] ease-[cubic-bezier(.16,1,.3,1)] group-hover:scale-105 group-hover:grayscale-0" />
        ) : (
          <div className="relative grid h-full w-full place-items-center overflow-hidden">
            <div className="absolute inset-0 opacity-70" style={{ background: "radial-gradient(circle at 30% 20%, var(--glow), transparent 60%), radial-gradient(circle at 80% 90%, var(--navy-glow), transparent 60%)" }} />
            <span className="display relative text-[clamp(2.5rem,5vw,4rem)] text-[var(--fg)] opacity-80" dir="ltr">
              {initials}
            </span>
            <span className="pmark absolute bottom-4 end-4 text-xl text-[var(--muted)]">
              <i />
            </span>
          </div>
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 transition-opacity duration-700 group-hover:opacity-100" />
      </div>
      <figcaption className="mt-4">
        <p className={`${big ? "text-xl" : "text-base"} font-semibold`}>{name}</p>
        <p className="mt-0.5 text-sm text-[var(--muted)]">{t(m.role, lang)}</p>
      </figcaption>
    </figure>
  );
}

export function CapabilityPanel({ c, i, lang }: { c: Capability; i: number; lang: Lang }) {
  const d = dict(lang);
  return (
    <Link href={href(lang, `/services/${c.slug}`)} className="group relative flex shrink-0 flex-col overflow-hidden rounded-[26px] border border-[var(--line)] bg-[var(--surface)] p-7 transition-colors duration-500 hover:border-[var(--line-2)] lg:h-[62vh] lg:w-[min(30rem,80vw)]">
      <div className="flex items-start justify-between">
        <span className="mono text-[var(--muted)]" dir="ltr">
          {String(i + 1).padStart(2, "0")} / 10
        </span>
        <span className="grid h-11 w-11 place-items-center rounded-full border border-[var(--line-2)] transition-all duration-700 group-hover:-rotate-45 group-hover:bg-[var(--color-mint)] group-hover:text-black rtl:rotate-180 rtl:group-hover:rotate-[225deg]">→</span>
      </div>
      <h3 className="display mt-8 text-[clamp(1.6rem,2.3vw,2.2rem)]">{t(c.title, lang)}</h3>
      <p className="mint mt-2 text-sm font-medium">{t(c.kicker, lang)}</p>
      <p className="mt-4 text-[var(--fg-2)]">{t(c.summary, lang)}</p>
      <div className="relative mt-6 min-h-[140px] flex-1 overflow-hidden rounded-[16px]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={c.image} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover object-top opacity-80 transition-all duration-[1.2s] group-hover:scale-105 group-hover:opacity-100" />
        <div className="absolute inset-0 bg-gradient-to-t from-[var(--bg)] via-transparent to-transparent" />
        <div className="absolute inset-x-3 bottom-3 flex flex-wrap gap-1.5">
          {lines(c.deliverables, lang)
            .slice(0, 3)
            .map((x) => (
              <span key={x} className="glass rounded-full px-2.5 py-1 text-[11px]">
                {x}
              </span>
            ))}
        </div>
      </div>
      <span className="sr-only">{d.learnMore}</span>
    </Link>
  );
}

export function FaqList({ items, lang }: { items: Faq[]; lang: Lang }) {
  return (
    <div className="divide-y divide-[var(--line)] border-y border-[var(--line)]">
      {items.map((f) => (
        <details key={f.slug} className="group py-6" data-reveal="up">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-lg font-semibold [&::-webkit-details-marker]:hidden">
            {t(f.q, lang)}
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-[var(--line-2)] transition-transform duration-500 group-open:rotate-45">+</span>
          </summary>
          <p className="mt-4 max-w-3xl text-[var(--fg-2)]">{t(f.a, lang)}</p>
        </details>
      ))}
    </div>
  );
}

export function CtaBand({ lang, title, lead }: { lang: Lang; title: string; lead: string }) {
  const d = dict(lang);
  return (
    <section className="section relative overflow-hidden">
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-[90vmin] w-[90vmin] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[var(--line)]" aria-hidden>
        <div className="spin-slow absolute inset-0">
          <span className="absolute -top-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rounded-full bg-[var(--color-mint)] shadow-[0_0_20px_#92C5B4]" />
        </div>
      </div>
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-[60vmin] w-[60vmin] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-70 blur-[100px]" style={{ background: "var(--glow)" }} aria-hidden />
      <div className="wrap relative text-center">
        <h2 className="display d-xxl mx-auto max-w-[14ch]">
          <Words text={title} kw />
        </h2>
        <p className="lead mx-auto mt-8 max-w-xl" data-reveal="up">
          {lead}
        </p>
        <div className="mt-12 flex flex-wrap justify-center gap-3" data-reveal="up" data-delay="0.1">
          <Magnetic>
            <Link href={href(lang, "/brief")} className="btn btn-primary h-14 px-8 text-base">
              {d.brief} <Arrow />
            </Link>
          </Magnetic>
          <Magnetic>
            <Link href={href(lang, "/quote")} className="btn btn-ghost h-14 px-8 text-base">
              {d.quote}
            </Link>
          </Magnetic>
        </div>
      </div>
    </section>
  );
}

export function PageHero({ eyebrow, title, lead, children }: { eyebrow: string; title: string; lead?: string; children?: React.ReactNode }) {
  return (
    <section className="relative overflow-hidden pb-16 pt-40 md:pb-24 md:pt-48">
      <div className="grid-bg pointer-events-none absolute inset-0 opacity-50" aria-hidden />
      <div className="pointer-events-none absolute -top-40 start-[-10%] h-[520px] w-[520px] rounded-full opacity-60 blur-[120px]" style={{ background: "var(--glow)" }} aria-hidden />
      <div className="wrap relative">
        <p className="eyebrow" data-reveal="fade">
          {eyebrow}
        </p>
        <h1 className="display d-xl mt-6 max-w-[18ch]">
          <Words text={title} kw />
        </h1>
        {lead && (
          <p className="lead mt-8 max-w-2xl" data-reveal="up" data-delay="0.2">
            {lead}
          </p>
        )}
        {children}
      </div>
    </section>
  );
}
