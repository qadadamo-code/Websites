import type { Metadata } from "next";
import type { Lang } from "@/content/v2/types";
import { t } from "@/content/v2/types";
import { dict } from "@/content/v2/dict";
import { getClips, getProjects, getSettings, getWebsites } from "@/lib/cms";
import { CtaBand, PageHero } from "@/components/v2/blocks";
import { WorkExplorer } from "@/components/v2/work-explorer";

export const revalidate = 60;

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = (await params) as { lang: Lang };
  return { title: dict(lang).nav.work };
}

export default async function WorkPage({ params }: { params: Promise<{ lang: string }> }) {
  const lang = (await params).lang as Lang;
  const [projects, websites, clips, s] = await Promise.all([getProjects(), getWebsites(), getClips(), getSettings()]);
  return (
    <>
      <PageHero
        eyebrow={dict(lang).sections.work}
        title={lang === "ar" ? "شغل حقيقي، لعلامات حقيقية." : "Real work, for real brands."}
        lead={lang === "ar" ? "سوشيال ميديا، مواقع، أنظمة، فيديو وهوية — لعملاء في مصر والخليج وتركيا والسويد." : "Social media, websites, systems, film and identity — for clients across Egypt, the Gulf, Türkiye and Sweden."}
      />
      <section className="pb-24">
        <div className="wrap">
          <WorkExplorer lang={lang} projects={projects} websites={websites} clips={clips} />
        </div>
      </section>
      <CtaBand lang={lang} title={t(s.ctaTitle, lang)} lead={t(s.ctaLead, lang)} />
    </>
  );
}
