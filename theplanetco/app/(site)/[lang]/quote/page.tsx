import type { Metadata } from "next";
import type { Lang } from "@/content/v2/types";
import { t } from "@/content/v2/types";
import { dict } from "@/content/v2/dict";
import { getCapabilities } from "@/lib/cms";
import { PageHero } from "@/components/v2/blocks";
import { QuoteWizard } from "@/components/v2/forms";

export const revalidate = 60;
export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  return { title: dict((await params).lang as Lang).quote };
}
export default async function QuotePage({ params }: { params: Promise<{ lang: string }> }) {
  const lang = (await params).lang as Lang;
  const caps = await getCapabilities();
  return (
    <>
      <PageHero eyebrow={dict(lang).quote} title={lang === "ar" ? "عرض سعر في أقل من دقيقتين." : "A quote in under two minutes."} lead={lang === "ar" ? "أربع خطوات سريعة. بنرد بعرض مكتوب خلال يوم عمل." : "Four quick steps. We reply with a written proposal within one working day."} />
      <section className="pb-32">
        <div className="wrap">
          <QuoteWizard lang={lang} services={caps.map((c) => ({ v: c.slug, en: t(c.title, "en"), ar: t(c.title, "ar") }))} />
        </div>
      </section>
    </>
  );
}
