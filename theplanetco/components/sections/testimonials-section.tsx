import Image from "next/image";
import { testimonials } from "@/content/clients";
import { caseStudies } from "@/content/work";
import { coverForLogo } from "@/lib/client-links";
import { Reveal } from "@/components/animations/reveal";
import { PlaceholderTag } from "@/components/ui/chip";

/**
 * Testimonials — heading left, quotes right.
 *
 * Matches the reference's split: a large heading with a rule and a short
 * paragraph in the left column, and a stack of compact quote cards in the
 * right. Each card carries the client's supplied profile cover in place of the
 * reference's portrait, since Planet has brand artwork rather than headshots —
 * falling back to the logo on a white disc for a client whose cover has not
 * arrived yet.
 */
export function TestimonialsSection() {
  const logoFor = (company: string) =>
    caseStudies.find((study) => study.client === company)?.logo;

  return (
    <section
      className="surface-void grain py-20 sm:py-28"
      aria-labelledby="testimonials-heading"
    >
      <div className="mx-auto grid max-w-[var(--container-wide)] gap-12 px-5 sm:px-8 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20">
        <div className="flex flex-col gap-6 lg:sticky lg:top-28 lg:self-start">
          <Reveal>
            <h2 id="testimonials-heading" className="t-hero max-w-[12ch] text-white">
              Voices of our partners.
            </h2>
          </Reveal>
          <Reveal delay={60}>
            <span aria-hidden="true" className="block h-px w-full bg-[var(--line-soft)]" />
          </Reveal>
          <Reveal delay={100}>
            <p className="max-w-[46ch] text-body-sm leading-relaxed text-text-dim">
              What the people who commissioned the work say about it. Each quote is
              illustrative until that client signs it off — unsigned ones are marked.
            </p>
          </Reveal>
        </div>

        <ul className="flex flex-col gap-4">
          {testimonials.slice(0, 3).map((testimonial, i) => {
            const logo = logoFor(testimonial.company);
            const cover = logo ? coverForLogo(logo) : undefined;
            return (
              <li key={testimonial.company}>
                <Reveal delay={i * 70}>
                  <figure className="flex items-start gap-5 rounded-[var(--radius-glass-sm)] border border-white/10 bg-white/[0.04] p-6 backdrop-blur-xl transition-colors duration-300 hover:border-signal/35 sm:p-7">
                    <div className="flex flex-1 flex-col gap-3">
                      <blockquote className="text-body-sm leading-relaxed text-text-on-dark">
                        {testimonial.quote}
                      </blockquote>
                      <figcaption className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="text-body-sm font-semibold text-white">
                          {testimonial.role}
                        </span>
                        <span className="t-mono text-signal">{testimonial.company}</span>
                        {testimonial.isPlaceholder && <PlaceholderTag label="Unsigned" />}
                      </figcaption>
                    </div>

                    {/* The cover fills the disc like a profile picture; the
                        logo keeps its white ground and padding, because a mark
                        cropped to a circle loses its shape. Slightly larger
                        than a logo-only disc so the artwork is still readable. */}
                    {cover ? (
                      <span className="relative h-20 w-20 shrink-0 overflow-hidden rounded-full border border-white/15">
                        <Image
                          src={cover}
                          alt={`${testimonial.company} brand cover`}
                          fill
                          loading="lazy"
                          sizes="80px"
                          className="object-cover"
                        />
                      </span>
                    ) : logo ? (
                      <span className="grid h-20 w-20 shrink-0 place-items-center rounded-full border border-white/15 bg-white/92 p-3">
                        <Image
                          src={logo}
                          alt={`${testimonial.company} logo`}
                          width={64}
                          height={32}
                          loading="lazy"
                          style={{ width: "auto", height: "auto" }}
                          className="max-h-7 max-w-full object-contain"
                        />
                      </span>
                    ) : null}
                  </figure>
                </Reveal>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
