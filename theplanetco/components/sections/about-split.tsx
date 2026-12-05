import Image from "next/image";
import { about, values } from "@/content/about";
import { workImages } from "@/content/work-images";
import { ctas } from "@/content/site";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Reveal } from "@/components/animations/reveal";
import { getSection } from "@/lib/content/pages";

/**
 * About split — image left, copy right.
 *
 * Mirrors the reference's "about" band: a single tall image against a dark
 * ground, with the eyebrow, heading, tag row, paragraph and two actions
 * stacked in the right column. The wording and the picture are editable from
 * Pages → Home → About strip.
 */
export async function AboutSplit() {
  // Planet's own campaign posts live under the "planet" key.
  const fallbackImage = workImages.planet?.[2] ?? workImages.planet?.[0];

  const copy = await getSection("home", "aboutSplit", {
    eyebrow: "About us",
    heading: about.headline,
    body: about.story[1],
    image: fallbackImage ?? "",
  });

  const aboutImage = copy.image || fallbackImage;
  if (!aboutImage) return null;

  return (
    <section className="surface-void grain py-20 sm:py-28" aria-labelledby="about-split-heading">
      <div className="mx-auto grid max-w-[var(--container-wide)] items-center gap-12 px-5 sm:px-8 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20">
        {/* Planet's own brand posts, not a client's work — this section is
            about the studio, so borrowing a client campaign to illustrate it
            would misattribute both. */}
        <Reveal>
          <div className="relative aspect-[4/5] w-full overflow-hidden rounded-[var(--radius-glass-sm)] border border-white/10 sm:rounded-[var(--radius-glass)]">
            <Image
              src={aboutImage}
              alt="Planet brand campaign — good marketing performs, great marketing resonates"
              fill
              sizes="(max-width: 1024px) 100vw, 40vw"
              className="object-cover"
            />
          </div>
        </Reveal>

        <div className="flex flex-col gap-6">
          <Reveal delay={60}>
            <p className="t-mono flex items-center gap-2.5 text-ionosphere/85">
              <span className="dot !h-1.5 !w-1.5" aria-hidden="true" />
              {copy.eyebrow}
            </p>
          </Reveal>

          <Reveal delay={110}>
            <h2 id="about-split-heading" className="t-hero max-w-[16ch] text-white">
              {copy.heading}
            </h2>
          </Reveal>

          <Reveal delay={150}>
            <ul className="flex flex-wrap gap-2">
              {values.slice(0, 3).map((value) => (
                <li key={value.title}>
                  <Chip>{value.title}</Chip>
                </li>
              ))}
            </ul>
          </Reveal>

          <Reveal delay={190}>
            <p className="max-w-[52ch] text-body leading-relaxed text-text-dim">
              {copy.body}
            </p>
          </Reveal>

          <Reveal delay={230}>
            <div className="mt-1 flex flex-wrap items-center gap-3">
              <Button href="/about" withArrow>
                Learn more
              </Button>
              <Button href={ctas.work.href} variant="glass">
                {ctas.work.label}
              </Button>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
