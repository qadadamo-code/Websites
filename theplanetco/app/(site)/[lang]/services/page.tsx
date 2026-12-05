import type { Metadata } from "next";
import Link from "next/link";
import type { Lang } from "@/content/v2/types";
import { t, lines } from "@/content/v2/types";
import { dict, href } from "@/content/v2/dict";
import { getCapabilities, getSettings, getSteps } from "@/lib/cms";
import { Arrow, CtaBand, PageHero } from "@/components/v2/blocks";

export const revalidate = 60;
export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  return { title: dict((await params).lang as Lang).nav.services };
}

export default async function ServicesPage({ params }: { params: Promise<{ lang: string }> }) {
  const lang = (await params).lang as Lang;
  const d = dict(lang);
  const [caps, s] = await Promise.all([getCapabilities(), getSettings(), getSteps()]);
  return (
    <>
      <PageHero eyebrow={d.sections.capabilities} title={d.sections.capabilitiesTitle} lead={lang === "ar" ? "10 تخصصات بفريق واحد. اختار اللي محتاجه، أو خلّينا نبني لك خطة كاملة." : "Ten disciplines, one team. Pick what you need, or let us build the whole plan."}>
        <div className="mt-12 flex flex-wrap gap-2" data-reveal="up" data-delay="0.3">
          {caps.map((c, i) => (
            <a key={c.slug} href={`#${c.slug}`} className="chip h-10 px-4 hover:border-[var(--fg)]">
              <span className="num text-[var(--muted)]">{String(i + 1).padStart(2, "0")}</span> {t(c.title, lang)}
            </a>
          ))}
        </div>
      </PageHero>
      <section className="pb-24">
        <div className="wrap divide-y divide-[var(--line)] border-y border-[var(--line)]">
          {caps.map((c, i) => (
            <article key={c.slug} id={c.slug} className="group grid scroll-mt-28 gap-8 py-14 lg:grid-cols-12 lg:gap-12">
              <div className="lg:col-span-1">
                <span className="mono text-[var(--muted)]" dir="ltr">{String(i + 1).padStart(2, "0")}</span>
              </div>
              <div className="lg:col-span-5" data-reveal="up">
                <h2 className="display d-md">{t(c.title, lang)}</h2>
                <p className="mint mt-2 font-medium">{t(c.kicker, lang)}</p>
                <p className="mt-5 text-[var(--fg-2)]">{t(c.body, lang)}</p>
                <Link href={href(lang, `/services/${c.slug}`)} className="btn btn-ghost mt-8 h-11 px-5 text-sm">
                  {d.learnMore} <Arrow />
                </Link>
              </div>
              <div className="lg:col-span-3" data-reveal="up" data-delay="0.1">
                <p className="mono mb-4 text-[var(--muted)]">{d.deliverables}</p>
                <ul className="space-y-2.5">
                  {lines(c.deliverables, lang).map((x) => (
                    <li key={x} className="flex gap-3 text-[var(--fg-2)]">
                      <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--color-mint)]" /> {x}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="lg:col-span-3" data-reveal="clip">
                <div className="aspect-[4/5] overflow-hidden rounded-[20px] border border-[var(--line)]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={c.image} alt="" loading="lazy" className="h-full w-full object-cover object-top transition-transform duration-[1.2s] group-hover:scale-105" />
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>
      <CtaBand lang={lang} title={t(s.ctaTitle, lang)} lead={t(s.ctaLead, lang)} />
    </>
  );
}
