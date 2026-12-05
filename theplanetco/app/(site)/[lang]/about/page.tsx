import type { Metadata } from "next";
import Link from "next/link";
import type { Lang } from "@/content/v2/types";
import { t, lines } from "@/content/v2/types";
import { dict, href } from "@/content/v2/dict";
import { getClients, getPillars, getSettings, getTeam } from "@/lib/cms";
import { Arrow, CtaBand, LogoTile, PageHero, SectionHead, TeamCard } from "@/components/v2/blocks";
import { CountUp } from "@/components/v2/bits";
import { Manifesto } from "@/components/v2/sections/scroll";

export const revalidate = 60;
export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  return { title: dict((await params).lang as Lang).nav.about };
}

const MARKETS = [
  { en: "Egypt", ar: "مصر", sub: { en: "Headquarters — New Cairo", ar: "المقر — القاهرة الجديدة" } },
  { en: "The Gulf", ar: "الخليج", sub: { en: "Travel, services & retail", ar: "سياحة وخدمات وتجزئة" } },
  { en: "Palestine", ar: "فلسطين", sub: { en: "Retail, tech & beverages", ar: "تجزئة وتكنولوجيا ومشروبات" } },
  { en: "Türkiye", ar: "تركيا", sub: { en: "Real estate & investment", ar: "عقارات واستثمار" } },
  { en: "Sweden", ar: "السويد", sub: { en: "Security & services", ar: "أمن وخدمات" } },
  { en: "Oman", ar: "عُمان", sub: { en: "Tourism", ar: "سياحة" } },
];

export default async function AboutPage({ params }: { params: Promise<{ lang: string }> }) {
  const lang = (await params).lang as Lang;
  const d = dict(lang);
  const [s, pillars, team, clients] = await Promise.all([getSettings(), getPillars(), getTeam(), getClients()]);
  const stats = lines(s.stats, lang).map((x) => x.split("|"));
  return (
    <>
      <PageHero eyebrow={d.nav.about} title={lang === "ar" ? "وكالة تسويق متكاملة، بعقلية شركة تقنية." : "A full-service agency with the mind of a tech company."} lead={lang === "ar" ? "بلانيت كرييتيف ماركتينج بدأت من القاهرة بفكرة بسيطة: التسويق لازم يتقاس بنتايج البزنس. النهارده بنجمع الاستراتيجية والإبداع والإنتاج والمواقع والتطبيقات وأنظمة ERP في فريق واحد." : "Planet Creative Marketing started in Cairo with a simple belief: marketing should answer to business results. Today we bring strategy, creative, production, websites, apps and ERP systems together in one team."} />

      <section className="border-y border-[var(--line)]">
        <div className="wrap grid grid-cols-2 lg:grid-cols-4">
          {stats.map(([v, l], i) => (
            <div key={i} className="border-[var(--line)] py-12 [&:nth-child(n+2)]:border-s max-lg:[&:nth-child(3)]:border-s-0 max-lg:[&:nth-child(n+3)]:border-t lg:px-8" data-reveal="up" data-delay={String(i * 0.08)}>
              <div className="display text-[clamp(2.6rem,5vw,4.5rem)]"><CountUp value={v} /></div>
              <p className="mt-2 text-[var(--muted)]">{l}</p>
            </div>
          ))}
        </div>
      </section>

      <Manifesto eyebrow={lang === "ar" ? "بنؤمن بإيه" : "What we believe"} text={t(s.manifesto, lang)} />

      <section className="section border-t border-[var(--line)]">
        <div className="wrap">
          <SectionHead eyebrow={d.sections.why} title={d.sections.whyTitle} />
          <div className="mt-14 grid gap-4 md:grid-cols-2 lg:grid-cols-3" data-reveal="stagger">
            {pillars.map((p, i) => (
              <div key={p.slug} data-item className="card p-8">
                <span className="mono text-[var(--mint-ink)]" dir="ltr">{String(i + 1).padStart(2, "0")}</span>
                <h3 className="mt-6 text-xl font-semibold">{t(p.title, lang)}</h3>
                <p className="mt-3 text-[var(--fg-2)]">{t(p.body, lang)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section border-t border-[var(--line)]">
        <div className="wrap grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <p className="eyebrow">{lang === "ar" ? "بنشتغل فين" : "Where we work"}</p>
            <h2 className="display d-md mt-5">{lang === "ar" ? "من القاهرة لستة أسواق." : "From Cairo to six markets."}</h2>
          </div>
          <ul className="divide-y divide-[var(--line)] border-y border-[var(--line)] lg:col-span-7" data-reveal="stagger">
            {MARKETS.map((m, i) => (
              <li key={i} data-item className="flex items-center justify-between gap-6 py-6">
                <span className="text-2xl font-semibold">{lang === "ar" ? m.ar : m.en}</span>
                <span className="text-sm text-[var(--muted)]">{t(m.sub, lang)}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section border-t border-[var(--line)]">
        <div className="wrap">
          <SectionHead eyebrow={d.sections.team} title={d.sections.teamTitle} action={<Link href={href(lang, "/team")} className="btn btn-ghost">{d.meetTeam} <Arrow /></Link>} />
          <div className="mt-14 grid grid-cols-2 gap-5 lg:grid-cols-4" data-reveal="stagger">
            {team.filter((m) => m.lead).map((m) => <TeamCard key={m.slug} m={m} lang={lang} big />)}
          </div>
        </div>
      </section>

      <section className="section border-t border-[var(--line)]">
        <div className="wrap">
          <SectionHead eyebrow={d.sections.clients} title={d.sections.clientsTitle} />
          <div className="mt-14 grid grid-cols-2 border-s border-t border-[var(--line)] sm:grid-cols-4 lg:grid-cols-6 [&>*]:border-b [&>*]:border-e" data-reveal="stagger">
            {clients.map((c) => <div key={c.slug} data-item><LogoTile c={c} lang={lang} /></div>)}
          </div>
        </div>
      </section>
      <CtaBand lang={lang} title={t(s.ctaTitle, lang)} lead={t(s.ctaLead, lang)} />
    </>
  );
}
