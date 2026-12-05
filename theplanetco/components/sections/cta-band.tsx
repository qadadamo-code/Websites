import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import { ctas } from "@/content/site";
import { workImages } from "@/content/work-images";
import { Reveal } from "@/components/animations/reveal";
import { getSection } from "@/lib/content/pages";

/**
 * Full-bleed closing band.
 *
 * The reference ends on one wide image with the heading set into the bottom-left
 * and a short line of copy opposite it. Replaces the centred CTA block on the
 * homepage so the page finishes on an image rather than more text. Wording,
 * button and background are editable from Pages → Home → Closing band.
 */
export async function CtaBand() {
  /* Planet's own campaign art. The band sits directly above the footer's
     "start a project" call, so this one points at the work instead — two
     identical calls stacked back to back read as a mistake. */
  const fallbackImage = workImages.planet?.[3] ?? workImages.planet?.[0];

  const copy = await getSection("home", "ctaBand", {
    heading: "See what we have made.",
    body: "Campaigns, branding and websites for companies across Egypt and the region — nine services, one accountable team.",
    ctaLabel: ctas.work.label,
    ctaHref: ctas.work.href,
    image: fallbackImage ?? "",
  });

  const image = copy.image || fallbackImage;

  return (
    <section className="surface-void grain py-16 sm:py-20">
      <div className="mx-auto max-w-[var(--container-wide)] px-5 sm:px-8">
        <Reveal>
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[var(--radius-glass)] border border-white/10 sm:aspect-[21/9]">
            {image && (
              <Image
                src={image}
                alt=""
                fill
                sizes="100vw"
                className="object-cover"
              />
            )}

            {/* Legibility wash — the heading sits directly on the image */}
            <span
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-tr from-void via-void/70 to-void/25"
            />

            <div className="absolute inset-0 flex flex-col justify-end gap-6 p-7 sm:p-12 lg:flex-row lg:items-end lg:justify-between lg:gap-16">
              <h2 className="t-hero max-w-[14ch] text-white">{copy.heading}</h2>

              <div className="flex flex-col gap-4 lg:max-w-[34ch] lg:pb-2">
                <p className="text-body-sm leading-relaxed text-white/75">
                  {copy.body}
                </p>
                <Link href={copy.ctaHref} className="btn btn-primary w-fit">
                  {copy.ctaLabel}
                  <span className="btn-arrow" aria-hidden="true">
                    <ArrowUpRight size={13} strokeWidth={2} />
                  </span>
                </Link>
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
