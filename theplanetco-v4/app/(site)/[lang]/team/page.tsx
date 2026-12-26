import type { Metadata } from "next";
import type { Lang, TeamMember } from "@/content/v2/types";
import { t } from "@/content/v2/types";
import { dict } from "@/content/v2/dict";
import { getSettings, getTeam } from "@/lib/cms";
import { CtaBand, PageHero, TeamCard } from "@/components/v2/blocks";
import { CrmTeam } from "@/components/v4/crm";
import { getFeed } from "@/lib/crm";

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  return { title: dict((await params).lang as Lang).nav.team };
}

const GROUPS: { key: TeamMember["group"]; en: string; ar: string; dEn: string; dAr: string }[] = [
  { key: "leadership", en: "Leadership", ar: "القيادة", dEn: "Accountable for your results.", dAr: "مسؤولين عن نتايجك." },
  { key: "creative", en: "Design", ar: "التصميم", dEn: "Identity, social and campaign design.", dAr: "الهوية والسوشيال وتصميم الحملات." },
  { key: "production", en: "Film, motion & AI", ar: "الفيديو والموشن والذكاء الاصطناعي", dEn: "Editing, motion graphics and AI visual production.", dAr: "المونتاج والموشن جرافيك والإنتاج البصري بالذكاء الاصطناعي." },
  { key: "growth", en: "Strategy & accounts", ar: "الاستراتيجية والحسابات", dEn: "Planning, content, publishing and client care.", dAr: "التخطيط والمحتوى والنشر ومتابعة العملاء." },
  { key: "operations", en: "Finance & operations", ar: "المالية والتشغيل", dEn: "The systems that keep projects on time and on budget.", dAr: "الأنظمة اللي بتخلّي المشاريع في ميعادها وميزانيتها." },
];

export default async function TeamPage({ params }: { params: Promise<{ lang: string }> }) {
  const lang = (await params).lang as Lang;
  const d = dict(lang);
  const [v2team, s, feed] = await Promise.all([getTeam(), getSettings(), getFeed()]);
  const team = feed.team.length ? feed.team : v2team;
  return (
    <>
      <PageHero eyebrow={d.sections.team} title={d.sections.teamTitle} lead={lang === "ar" ? `${team.length} متخصص داخلي في الاستراتيجية والتصميم والفيديو والتشغيل — كلهم شغالين على نفس النظام، ونفس الخطة، ونفس الأهداف.` : `${team.length} in-house specialists across strategy, design, film and operations — all working in one system, to one plan, toward the same numbers.`} />
      {feed.team.length ? (
        <section className="border-t border-[var(--line)] py-20">
          <div className="wrap">
            <CrmTeam initial={feed} lang={lang} all />
          </div>
        </section>
      ) : GROUPS.map((g) => {
        const people = v2team.filter((m) => m.group === g.key);
        if (!people.length) return null;
        return (
          <section key={g.key} className="border-t border-[var(--line)] py-20">
            <div className="wrap grid gap-10 lg:grid-cols-12">
              <div className="lg:col-span-3">
                <div className="lg:sticky lg:top-28">
                  <h2 className="display d-sm">{lang === "ar" ? g.ar : g.en}</h2>
                  <p className="mt-3 text-sm text-[var(--muted)]">{lang === "ar" ? g.dAr : g.dEn}</p>
                  <p className="mono mt-6 text-[var(--muted)]" dir="ltr">{String(people.length).padStart(2, "0")}</p>
                </div>
              </div>
              <div className={`grid gap-6 lg:col-span-9 ${g.key === "leadership" ? "grid-cols-2 lg:grid-cols-4" : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4"}`} data-reveal="stagger">
                {people.map((m) => (
                  <TeamCard key={m.slug} m={m} lang={lang} big={g.key === "leadership"} />
                ))}
              </div>
            </div>
          </section>
        );
      })}
      <section className="section border-t border-[var(--line)]">
        <div className="wrap grid gap-10 lg:grid-cols-2 lg:items-center">
          <h2 className="display d-lg">{lang === "ar" ? "عايز تنضم للفريق؟" : "Want to join the team?"}</h2>
          <div>
            <p className="lead">{lang === "ar" ? "بندوّر دايمًا على مصممين ومونتيرين وكتّاب ومطورين شاطرين. ابعت شغلك وسيرتك الذاتية." : "We're always looking for sharp designers, editors, writers and developers. Send us your portfolio and CV."}</p>
            <a href={`mailto:${s.email}?subject=Careers`} className="btn btn-ghost mt-8">{s.email}</a>
          </div>
        </div>
      </section>
      <CtaBand lang={lang} title={t(s.ctaTitle, lang)} lead={t(s.ctaLead, lang)} />
    </>
  );
}
