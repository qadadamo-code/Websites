import type { Metadata } from "next";
import Link from "next/link";
import type { Lang } from "@/content/v2/types";
import { t } from "@/content/v2/types";
import { dict, href } from "@/content/v2/dict";
import { getSettings } from "@/lib/cms";
import { ContactForm } from "@/components/v2/forms";
import { Words } from "@/components/v2/motion";
import { CairoClock, Spotlight } from "@/components/v2/bits";

export const revalidate = 60;
export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  return { title: dict((await params).lang as Lang).nav.contact };
}

export default async function ContactPage({ params }: { params: Promise<{ lang: string }> }) {
  const lang = (await params).lang as Lang;
  const d = dict(lang);
  const s = await getSettings();
  const channels = [
    { k: "WhatsApp", v: s.phone, h: `https://wa.me/${s.whatsapp}`, d: lang === "ar" ? "أسرع طريقة — بنرد في نفس اليوم" : "Fastest — same-day replies", ltr: true },
    { k: lang === "ar" ? "الإيميل" : "Email", v: s.email, h: `mailto:${s.email}`, d: lang === "ar" ? "للعروض والمستندات" : "For proposals and documents", ltr: true },
    { k: lang === "ar" ? "اتصال" : "Call", v: s.phone, h: `tel:${s.phone.replace(/\s/g, "")}`, d: t(s.hours, lang), ltr: true },
    { k: "Instagram", v: "@planet4cm", h: s.instagram, d: lang === "ar" ? "شوف أحدث شغلنا" : "See our latest work", ltr: true },
  ];
  return (
    <>
      <section className="relative overflow-hidden pb-10 pt-40 md:pt-48">
        <div className="grid-bg pointer-events-none absolute inset-0 opacity-50" />
        <Spotlight size={700} />
        <div className="wrap relative">
          <p className="eyebrow" data-reveal="fade">{d.nav.contact}</p>
          <h1 className="display d-xxl mt-6 max-w-[12ch]">
            <Words text={lang === "ar" ? "يلا نتكلم." : "Let's talk."} />
          </h1>
          <div className="mt-10 flex flex-wrap items-center gap-6 text-[var(--fg-2)]" data-reveal="up">
            <span className="flex items-center gap-2"><span className="dot-live" /> <CairoClock /> {d.localTime}</span>
            <span>{t(s.address, lang)}</span>
          </div>
        </div>
      </section>

      <section className="pb-20">
        <div className="wrap grid gap-px overflow-hidden rounded-[26px] border border-[var(--line)] bg-[var(--line)] sm:grid-cols-2 lg:grid-cols-4" data-reveal="stagger">
          {channels.map((c) => (
            <a key={c.k} data-item href={c.h} target={c.h.startsWith("http") ? "_blank" : undefined} rel="noopener" className="group relative overflow-hidden bg-[var(--bg)] p-8 transition-colors duration-500 hover:bg-[var(--bg-2)]">
              <div className="pointer-events-none absolute -bottom-20 -end-20 h-48 w-48 rounded-full opacity-0 blur-[60px] transition-opacity duration-700 group-hover:opacity-100" style={{ background: "var(--glow)" }} />
              <div className="flex items-center justify-between">
                <span className="mono text-[var(--muted)]">{c.k}</span>
                <span className="transition-transform duration-500 group-hover:-translate-y-1 group-hover:translate-x-1" dir="ltr">↗</span>
              </div>
              <p className="mt-10 text-xl font-semibold" dir={c.ltr ? "ltr" : undefined} style={{ textAlign: lang === "ar" ? "right" : "left" }}>{c.v}</p>
              <p className="mt-2 text-sm text-[var(--muted)]">{c.d}</p>
            </a>
          ))}
        </div>
      </section>

      <section className="section border-t border-[var(--line)]">
        <div className="wrap grid gap-16 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <h2 className="display d-lg"><Words text={lang === "ar" ? "ابعتلنا رسالة." : "Send us a message."} /></h2>
            <p className="lead mt-6" data-reveal="up">{lang === "ar" ? "أو لو مشروعك كبير، ابني بريف كامل أو اطلب عرض سعر مفصّل." : "Or, for bigger projects, build a full brief or request a detailed quote."}</p>
            <div className="mt-8 flex flex-wrap gap-3" data-reveal="up">
              <Link href={href(lang, "/brief")} className="btn btn-ghost">{d.brief}</Link>
              <Link href={href(lang, "/quote")} className="btn btn-ghost">{d.quote}</Link>
            </div>
            <div className="card mt-12 overflow-hidden" data-reveal="clip">
              <iframe title="Map" src="https://www.openstreetmap.org/export/embed.html?bbox=31.43%2C30.0%2C31.53%2C30.05&layer=mapnik&marker=30.0131%2C31.4969" className="h-64 w-full grayscale" style={{ filter: "grayscale(1) contrast(1.1)", border: 0 }} loading="lazy" />
            </div>
          </div>
          <div className="lg:col-span-7">
            <ContactForm lang={lang} />
          </div>
        </div>
      </section>
    </>
  );
}
