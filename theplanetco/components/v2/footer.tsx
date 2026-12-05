import Link from "next/link";
import type { Lang } from "@/content/v2/types";
import { t } from "@/content/v2/types";
import { dict, href } from "@/content/v2/dict";
import type { Settings } from "@/content/v2/settings";
import { PMark } from "./header";
import { CairoClock, Magnetic } from "./bits";

export function Footer({ lang, s }: { lang: Lang; s: Settings }) {
  const d = dict(lang);
  const year = new Date().getFullYear();
  const explore = [
    ["/work", d.nav.work],
    ["/services", d.nav.services],
    ["/systems", d.nav.systems],
    ["/about", d.nav.about],
    ["/team", d.nav.team],
    ["/contact", d.nav.contact],
    ["/brief", d.brief],
    ["/quote", d.quote],
  ];
  const social = [
    ["Instagram", s.instagram],
    ["LinkedIn", s.linkedin],
    ["Facebook", s.facebook],
    ["YouTube", s.youtube],
  ].filter(([, u]) => u);

  return (
    <footer className="relative overflow-hidden border-t border-[var(--line)] bg-[var(--bg-2)] pt-24">
      <div className="wrap">
        <div className="grid gap-14 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <p className="eyebrow">{d.footer.say}</p>
            <a href={`mailto:${s.email}`} className="display mt-6 block text-[clamp(1.35rem,3.4vw,3rem)] transition-colors hover:text-[var(--mint-ink)]" dir="ltr" style={{ textAlign: lang === "ar" ? "right" : "left" }}>
              {s.email}
            </a>
            <div className="mt-10 flex flex-wrap gap-3">
              <Magnetic>
                <Link href={href(lang, "/brief")} className="btn btn-primary">
                  {d.brief} <span className="arrow">→</span>
                </Link>
              </Magnetic>
              <a href={`https://wa.me/${s.whatsapp}`} target="_blank" rel="noopener" className="btn btn-ghost">
                WhatsApp <span dir="ltr" className="num">{s.phone}</span>
              </a>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-10 sm:grid-cols-3 lg:col-span-6">
            <div>
              <p className="mono mb-5 text-[var(--muted)]">{d.footer.explore}</p>
              <ul className="space-y-2.5">
                {explore.map(([p, l]) => (
                  <li key={p}>
                    <Link href={href(lang, p)} className="link-u text-[var(--fg-2)] hover:text-[var(--fg)]">
                      {l}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="mono mb-5 text-[var(--muted)]">{d.footer.connect}</p>
              <ul className="space-y-2.5">
                {social.map(([l, u]) => (
                  <li key={l}>
                    <a href={u} target="_blank" rel="noopener" className="link-u text-[var(--fg-2)] hover:text-[var(--fg)]">
                      {l} ↗
                    </a>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="mono mb-5 text-[var(--muted)]">{d.footer.office}</p>
              <p className="text-[var(--fg-2)]">{t(s.address, lang)}</p>
              <p className="mt-2 text-sm text-[var(--muted)]">{t(s.hours, lang)}</p>
              <p className="mt-5 flex items-center gap-2 text-sm">
                <span className="dot-live" /> <CairoClock /> <span className="text-[var(--muted)]">{d.localTime}</span>
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="relative mt-24 select-none" aria-hidden dir="ltr">
        <div className="flex justify-center overflow-hidden">
          <span className="font-[family-name:var(--font-armstrong)] text-[19vw] font-extrabold leading-[0.78] tracking-[-0.04em] text-[var(--fg)] opacity-[0.06]">PLANET</span>
        </div>
      </div>

      <div className="border-t border-[var(--line)]">
        <div className="wrap flex flex-col items-center justify-between gap-4 py-6 text-sm text-[var(--muted)] md:flex-row">
          <p className="flex items-center gap-3">
            <PMark className="text-xl text-[var(--fg)]" />
            <span>
              © <span className="num">{year}</span> {lang === "ar" ? "بلانيت كرييتيف ماركتينج" : "Planet Creative Marketing"}. {d.footer.rights}
            </span>
          </p>
          <div className="flex gap-5">
            <Link href={href(lang, "/privacy-policy")} className="link-u">{d.footer.legal.privacy}</Link>
            <Link href={href(lang, "/terms-and-conditions")} className="link-u">{d.footer.legal.terms}</Link>
            <Link href={href(lang, "/cookie-policy")} className="link-u">{d.footer.legal.cookies}</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
