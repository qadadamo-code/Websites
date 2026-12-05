import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Lang } from "@/content/v2/types";
import { t } from "@/content/v2/types";
import { dict, href } from "@/content/v2/dict";
import { getCapabilities, getProjects, getSettings, getSystems, getWebsites } from "@/lib/cms";
import { Arrow, CtaBand, WorkCard } from "@/components/v2/blocks";
import { Words } from "@/components/v2/motion";
import { SystemsShowcase } from "@/components/v2/sections/systems";
import { projects as seedProjects } from "@/content/v2/projects";

export const revalidate = 60;
export const dynamicParams = true;

export function generateStaticParams() {
  return seedProjects.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ lang: string; slug: string }> }): Promise<Metadata> {
  const { lang, slug } = (await params) as { lang: Lang; slug: string };
  const p = (await getProjects()).find((x) => x.slug === slug);
  if (!p) return {};
  return { title: lang === "ar" ? p.clientAr : p.client, description: t(p.summary, lang), openGraph: { images: p.cover ? [p.cover] : [] } };
}

const SYS: Record<string, string> = { westeros: "westeros-os", wakeelak: "wakeelak-os" };

export default async function CasePage({ params }: { params: Promise<{ lang: string; slug: string }> }) {
  const { lang: l, slug } = await params;
  const lang = l as Lang;
  const d = dict(lang);
  const [projects, websites, systems, caps, s] = await Promise.all([getProjects(), getWebsites(), getSystems(), getCapabilities(), getSettings()]);
  const i = projects.findIndex((x) => x.slug === slug);
  if (i < 0) notFound();
  const p = projects[i];
  const next = projects[(i + 1) % projects.length];
  const site = websites.find((w) => w.slug === slug || (p.website && w.url.replace(/\/$/, "") === p.website.replace(/\/$/, "")));
  const sys = systems.filter((x) => x.slug === SYS[slug]);
  const related = projects.filter((x) => x.slug !== p.slug && x.disciplines.some((dd) => p.disciplines.includes(dd))).slice(0, 3);
  const name = lang === "ar" ? p.clientAr || p.client : p.client;
  const services = caps.filter((c) =>
    p.disciplines.some((dd) => ({ social: ["social-media"], web: ["websites"], systems: ["erp-systems"], film: ["production"], brand: ["branding"] })[dd]?.includes(c.slug)),
  );

  return (
    <>
      <section className="relative overflow-hidden pb-16 pt-40 md:pt-48">
        <div className="pointer-events-none absolute -end-40 -top-40 h-[640px] w-[640px] rounded-full opacity-40 blur-[130px]" style={{ background: p.accent || "#92C5B4" }} />
        <div className="wrap relative">
          <Link href={href(lang, "/work")} className="mono text-[var(--muted)] hover:text-[var(--fg)]">
            ← {d.allWork}
          </Link>
          <div className="mt-10 grid gap-10 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-8">
              <span className="logo-mask block h-20 w-48 text-[var(--fg)]" data-reveal="fade" style={{ ["--src" as string]: `url(${p.logo})`, maskPosition: lang === "ar" ? "right center" : "left center", WebkitMaskPosition: lang === "ar" ? "right center" : "left center" }} />
              <h1 className="display d-xl mt-8">
                <Words text={name} />
              </h1>
              <p className="lead mt-6 max-w-2xl" data-reveal="up">
                {t(p.summary, lang)}
              </p>
            </div>
            <dl className="grid grid-cols-2 gap-6 border-t border-[var(--line)] pt-6 text-sm lg:col-span-4 lg:grid-cols-1" data-reveal="up">
              <div>
                <dt className="mono text-[var(--muted)]">{d.industry}</dt>
                <dd className="mt-1 font-medium">{t(p.industry, lang)}</dd>
              </div>
              <div>
                <dt className="mono text-[var(--muted)]">{d.location}</dt>
                <dd className="mt-1 font-medium">{t(p.location, lang)}</dd>
              </div>
              <div className="col-span-2 lg:col-span-1">
                <dt className="mono text-[var(--muted)]">{d.disciplines}</dt>
                <dd className="mt-2 flex flex-wrap gap-2">
                  {services.map((c) => (
                    <Link key={c.slug} href={href(lang, `/services/${c.slug}`)} className="chip hover:border-[var(--fg)]">
                      {t(c.title, lang)}
                    </Link>
                  ))}
                </dd>
              </div>
              {p.website && (
                <div>
                  <a href={p.website} target="_blank" rel="noopener" className="btn btn-ghost h-11 px-5 text-sm">
                    {d.visit} <span dir="ltr">↗</span>
                  </a>
                </div>
              )}
            </dl>
          </div>
        </div>
      </section>

      {/* Masonry gallery */}
      <section className="pb-24">
        <div className="wrap">
          <div className="columns-2 gap-4 md:columns-3 lg:columns-4 [&>*]:mb-4" dir="ltr">
            {p.gallery.map((src, k) => (
              <figure key={src} className="break-inside-avoid overflow-hidden rounded-[18px] border border-[var(--line)] bg-[var(--bg-2)]" data-reveal={k < 8 ? "scale" : "up"}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt={`${p.client} — ${k + 1}`} loading={k < 4 ? "eager" : "lazy"} className="w-full transition-transform duration-[1.2s] hover:scale-[1.03]" />
              </figure>
            ))}
          </div>
        </div>
      </section>

      {site && (
        <section className="section border-t border-[var(--line)]">
          <div className="wrap grid gap-12 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-4">
              <p className="eyebrow">{d.sections.web}</p>
              <h2 className="display d-md mt-5">{site.name}</h2>
              <p className="mt-4 text-[var(--fg-2)]">{lang === "ar" ? "موقع بلغتين، متصمم ومتبرمج داخل بلانيت. مرّر على الشاشة عشان تشوف الصفحة كاملة." : "A bilingual website, designed and built in-house. Hover the screen to scroll the full page."}</p>
              <a href={site.url} target="_blank" rel="noopener" className="btn btn-primary mt-8">
                {d.visit} <span dir="ltr">↗</span>
              </a>
            </div>
            <div className="lg:col-span-8" data-reveal="clip">
              <div className="browser">
                <div className="browser-bar">
                  <i /> <i /> <i />
                  <span dir="ltr">{site.url.replace(/^https?:\/\//, "")}</span>
                </div>
                <div className="relative aspect-[16/10] overflow-hidden" style={{ ["--frame-h" as string]: "100%" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={site.long} alt={site.name} className="long-shot absolute inset-x-0 top-0 w-full" />
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {sys.length > 0 && (
        <section className="section border-t border-[var(--line)]">
          <div className="wrap">
            <p className="eyebrow mb-12">{d.sections.systems}</p>
            <SystemsShowcase items={sys} lang={lang} />
          </div>
        </section>
      )}

      {related.length > 0 && (
        <section className="section border-t border-[var(--line)]">
          <div className="wrap">
            <h2 className="display d-md">{d.relatedWork}</h2>
            <div className="mt-10 grid gap-6 md:grid-cols-3" data-reveal="stagger">
              {related.map((r) => (
                <WorkCard key={r.slug} p={r} lang={lang} />
              ))}
            </div>
          </div>
        </section>
      )}

      <Link href={href(lang, `/work/${next.slug}`)} className="group block border-t border-[var(--line)]">
        <div className="wrap flex items-center justify-between gap-6 py-16">
          <div>
            <p className="mono text-[var(--muted)]">{lang === "ar" ? "المشروع التالي" : "Next project"}</p>
            <p className="display d-lg mt-3 transition-colors group-hover:text-[var(--mint-ink)]">{lang === "ar" ? next.clientAr : next.client}</p>
          </div>
          <span className="grid h-20 w-20 shrink-0 place-items-center rounded-full border border-[var(--line-2)] text-2xl transition-all duration-700 group-hover:bg-[var(--color-mint)] group-hover:text-black rtl:rotate-180">
            <Arrow />
          </span>
        </div>
      </Link>

      <CtaBand lang={lang} title={t(s.ctaTitle, lang)} lead={t(s.ctaLead, lang)} />
    </>
  );
}
