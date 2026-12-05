import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import type { LegalDocument } from "@/content/legal";
import { legalNav } from "@/content/site";
import { formatDate } from "@/lib/utils";
import { PageHero } from "@/components/sections/page-hero";

/** Shared template for every legal document. */
export function LegalPage({ document: doc }: { document: LegalDocument }) {
  return (
    <>
      <PageHero
        eyebrow="Legal"
        title={doc.title}
        description={doc.intro}
        crumbs={[
          { name: "Home", path: "/" },
          { name: doc.title, path: `/${doc.slug}` },
        ]}
      >
        <p className="t-mono text-text-dim">
          Last updated — {formatDate(doc.updated)}
        </p>
      </PageHero>

      <section className="surface-light py-16 sm:py-24">
        <div className="mx-auto grid max-w-[var(--container-wide)] gap-12 px-5 sm:px-8 lg:grid-cols-[0.28fr_0.72fr] lg:gap-16">
          {/* Document switcher */}
          <nav aria-label="Legal documents" className="lg:sticky lg:top-28 lg:self-start">
            <p className="t-mono mb-4 text-nebula">Documents</p>
            <ul className="flex flex-col gap-1">
              {legalNav.map((link) => {
                const active = link.href === `/${doc.slug}`;
                return (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      aria-current={active ? "page" : undefined}
                      className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-body-sm transition-colors duration-200 ${
                        active
                          ? "bg-ink/[0.04] font-semibold text-ink"
                          : "text-ink/65 hover:text-ink"
                      }`}
                    >
                      {active && (
                        <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-signal" />
                      )}
                      {link.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div>
            {doc.needsCounsel && (
              <div className="placeholder-note flex items-start gap-3" role="note">
                <AlertTriangle
                  size={17}
                  strokeWidth={1.75}
                  aria-hidden="true"
                  className="mt-0.5 shrink-0 text-signal"
                />
                <span>
                  <strong className="font-semibold">Placeholder — not yet legally reviewed.</strong>{" "}
                  This document is written to the correct structure but is not legal advice
                  and is not ready to publish. Have a qualified adviser complete it for
                  Egyptian law, and for GDPR/UK GDPR if the site serves visitors in the EU or
                  UK. Edit the copy in{" "}
                  <code className="rounded bg-ink/[0.06] px-1.5 py-0.5 font-mono text-[0.8125rem]">
                    content/legal.ts
                  </code>{" "}
                  and remove the{" "}
                  <code className="rounded bg-ink/[0.06] px-1.5 py-0.5 font-mono text-[0.8125rem]">
                    needsCounsel
                  </code>{" "}
                  flag to hide this notice.
                </span>
              </div>
            )}

            <div className="prose-planet text-ink/75">
              {doc.sections.map((section) => (
                <section key={section.heading}>
                  <h2>{section.heading}</h2>
                  {section.paragraphs?.map((paragraph, i) => (
                    <p key={i}>{paragraph}</p>
                  ))}
                  {section.list && (
                    <ul>
                      {section.list.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
