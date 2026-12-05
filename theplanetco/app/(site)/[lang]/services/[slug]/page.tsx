import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Lang } from "@/content/v2/types";
import { t, lines } from "@/content/v2/types";
import { dict, href } from "@/content/v2/dict";
import { getCapabilities, getFaqs, getProjects, getSettings, getSteps, getWebsites } from "@/lib/cms";
import { Arrow, CtaBand, FaqList, WebCard, WorkCard } from "@/components/v2/blocks";
import { Words } from "@/components/v2/motion";
import { capabilities as seed } from "@/content/v2/capabilities";

export const revalidate = 60;
export const dynamicParams = true;
export function generateStaticParams() {
  return seed.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ lang: string; slug: string }> }): Promise<Metadata> {
  const { lang, slug } = (await params) as { lang: Lang; slug: string };
  const c = (await getCapabilities()).find((x) => x.slug === slug);
  return c ? { title: t(c.title, lang), description: t(c.summary, lang) } : {};
}

const MAP: Record<string, string> = { "social-media": "social", websites: "web", "apps-software": "web", "erp-systems": "systems", production: "film", branding: "brand", "brand-strategy": "brand", campaigns: "social", performance: "social", "ai-automation": "systems" };

export default async function ServicePage({ params }: { params: Promise<{ lang: string; slug: string }> }) {
  const { lang: l, slug } = await params;
  const lang = l as Lang;
  const d = dict(lang);
  const [caps, projects, websites, steps, faqs, s] = await Promise.all([getCapabilities(), getProjects(), getWebsites(), getSteps(), getFaqs(), getSettings()]);
  const i = caps.findIndex((c) => c.slug === slug);
  if (i < 0) notFound();
  const c = caps[i];
  const disc = MAP[slug];
  const work = projects.filter((p) => p.disciplines.includes(disc as never)).slice(0, 3);
  const next = caps[(i + 1) % caps.length];
  const showWeb = disc === "web";

  return (
    <>
      <section className="relative overflow-hidden pb-20 pt-40 md:pt-48">
        <div className="grid-bg pointer-events-none absolute inset-0 opacity-50" />
        <div className="pointer-events-none absolute -top-40 end-0 h-[600px] w-[600px] rounded-full opacity-60 blur-[120px]" style={{ background: "var(--glow)" }} />
        <div className="wrap relative grid gap-12 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <Link href={href(lang, "/services")} className="mono text-[var(--muted)] hover:text-[var(--fg)]">← {d.allServices}</Link>
            <p className="eyebrow mt-10">{t(c.kicker, lang)}</p>
            <h1 className="display d-xl mt-6"><Words text={t(c.title, lang)} /></h1>
            <p className="lead mt-8 max-w-2xl" data-reveal="up">{t(c.body, lang)}</p>
            <div className="mt-10 flex flex-wrap gap-3" data-reveal="up">
              <Link href={href(lang, `/quote?s=${c.slug}`)} className="btn btn-primary">{d.quote} <Arrow /></Link>
              <Link href={href(lang, "/brief")} className="btn btn-ghost">{d.brief}</Link>
            </div>
          </div>
          <div className="lg:col-span-5" data-reveal="clip">
            <div className="aspect-[4/5] overflow-hidden rounded-[26px] border border-[var(--line)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={c.image} alt="" className="h-full w-full object-cover object-top" data-parallax="0.1" />
            </div>
          </div>
        </div>
      </section>

      <section className="section border-t border-[var(--line)]">
        <div className="wrap grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <p className="eyebrow">{d.deliverables}</p>
            <h2 className="display d-md mt-5">{lang === "ar" ? "اللي بنسلّمه فعلًا." : "What we actually deliver."}</h2>
          </div>
          <ol className="grid gap-px overflow-hidden rounded-[22px] border border-[var(--line)] bg-[var(--line)] sm:grid-cols-2 lg:col-span-8" data-reveal="stagger">
            {lines(c.deliverables, lang).map((x, k) => (
              <li key={x} data-item className="flex items-start gap-4 bg-[var(--bg)] p-7">
                <span className="mono mt-1 text-[var(--mint-ink)]" dir="ltr">{String(k + 1).padStart(2, "0")}</span>
                <span className="text-lg font-medium">{x}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {(work.length > 0 || showWeb) && (
        <section className="section border-t border-[var(--line)]">
          <div className="wrap">
            <h2 className="display d-md">{d.relatedWork}</h2>
            <div className="mt-10 grid gap-6 md:grid-cols-3" data-reveal="stagger">
              {showWeb ? websites.slice(0, 6).map((w) => <WebCard key={w.slug} w={w} lang={lang} />) : work.map((p) => <WorkCard key={p.slug} p={p} lang={lang} />)}
            </div>
          </div>
        </section>
      )}

      <section className="section border-t border-[var(--line)]">
        <div className="wrap grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <p className="eyebrow">{d.sections.process}</p>
            <h2 className="display d-md mt-5">{d.sections.processTitle}</h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:col-span-8" data-reveal="stagger">
            {steps.map((st, k) => (
              <div key={st.slug} data-item className="card p-7">
                <div className="flex items-center justify-between">
                  <span className="mono text-[var(--muted)]" dir="ltr">{String(k + 1).padStart(2, "0")}</span>
                  <span className="chip">{t(st.duration, lang)}</span>
                </div>
                <h3 className="mt-6 text-xl font-semibold">{t(st.title, lang)}</h3>
                <p className="mt-2 text-[var(--fg-2)]">{t(st.body, lang)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section border-t border-[var(--line)]">
        <div className="wrap grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-4"><p className="eyebrow">{d.sections.faq}</p></div>
          <div className="lg:col-span-8"><FaqList items={faqs} lang={lang} /></div>
        </div>
      </section>

      <Link href={href(lang, `/services/${next.slug}`)} className="group block border-t border-[var(--line)]">
        <div className="wrap flex items-center justify-between gap-6 py-16">
          <div>
            <p className="mono text-[var(--muted)]">{lang === "ar" ? "الخدمة التالية" : "Next service"}</p>
            <p className="display d-lg mt-3 transition-colors group-hover:text-[var(--mint-ink)]">{t(next.title, lang)}</p>
          </div>
          <span className="grid h-20 w-20 shrink-0 place-items-center rounded-full border border-[var(--line-2)] text-2xl transition-all duration-700 group-hover:bg-[var(--color-mint)] group-hover:text-black rtl:rotate-180"><Arrow /></span>
        </div>
      </Link>
      <CtaBand lang={lang} title={t(s.ctaTitle, lang)} lead={t(s.ctaLead, lang)} />
    </>
  );
}
