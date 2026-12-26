import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLegalDocument } from "@/content/legal";
import type { Lang } from "@/content/v2/types";

export function legalMeta(slug: string): Metadata {
  const doc = getLegalDocument(slug);
  return doc ? { title: doc.title, description: doc.description } : {};
}

export function LegalDoc({ slug, lang }: { slug: string; lang: Lang }) {
  const doc = getLegalDocument(slug);
  if (!doc) notFound();
  return (
    <article className="pb-32 pt-40 md:pt-48">
      <div className="wrap max-w-3xl" dir="ltr" lang="en">
        <p className="eyebrow">Legal</p>
        <h1 className="display d-lg mt-6">{doc.title}</h1>
        {lang === "ar" && <p className="mt-4 text-sm text-[var(--muted)]" dir="rtl" lang="ar">هذه الوثيقة متاحة باللغة الإنجليزية.</p>}
        <p className="mono mt-4 text-[var(--muted)]">Updated {doc.updated}</p>
        <p className="lead mt-8">{doc.intro}</p>
        <div className="mt-12 space-y-10">
          {doc.sections.map((s) => (
            <section key={s.heading}>
              <h2 className="text-xl font-semibold">{s.heading}</h2>
              {s.paragraphs?.map((p, i) => (
                <p key={i} className="mt-3 text-[var(--fg-2)]">{p}</p>
              ))}
              {s.list && (
                <ul className="mt-3 list-disc space-y-1.5 ps-5 text-[var(--fg-2)]">
                  {s.list.map((x) => <li key={x}>{x}</li>)}
                </ul>
              )}
            </section>
          ))}
        </div>
      </div>
    </article>
  );
}
