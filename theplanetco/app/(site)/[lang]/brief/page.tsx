import type { Metadata } from "next";
import type { Lang } from "@/content/v2/types";
import { t } from "@/content/v2/types";
import { dict } from "@/content/v2/dict";
import { getCapabilities } from "@/lib/cms";
import { PageHero } from "@/components/v2/blocks";
import { BriefBuilder } from "@/components/v2/forms";

export const revalidate = 60;
export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  return { title: dict((await params).lang as Lang).brief };
}
export default async function BriefPage({ params }: { params: Promise<{ lang: string }> }) {
  const lang = (await params).lang as Lang;
  const caps = await getCapabilities();
  return (
    <>
      <PageHero eyebrow={dict(lang).brief} title={lang === "ar" ? "ابني البريف بتاعك — زي ما الوكالات الكبيرة بتطلبه." : "Build your brief — the way great agencies ask for it."} lead={lang === "ar" ? "ستة أقسام بتساعدك ترتّب أفكارك. بيتحفظ تلقائيًا، وتقدر تطبعه أو تبعته لينا مباشرة." : "Six short sections that help you think it through. Autosaved, printable, and sent straight to our strategy team."} />
      <section className="pb-32">
        <div className="wrap">
          <BriefBuilder lang={lang} services={caps.map((c) => ({ v: c.slug, en: t(c.title, "en"), ar: t(c.title, "ar") }))} />
        </div>
      </section>
    </>
  );
}
