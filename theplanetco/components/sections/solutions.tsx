import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { solutions } from "@/content/services";
import { SectionHeading } from "@/components/ui/section-heading";
import { ServiceIcon } from "@/components/ui/service-icon";
import { Reveal } from "@/components/animations/reveal";

/**
 * Products and platforms on the homepage.
 *
 * Separate from the disciplines grid because these are bought rather than
 * commissioned — courses, the CRM and the assistant are sold to businesses and
 * individuals, not delivered as client projects.
 *
 * Short blurbs live here rather than reusing `service.description`: the cards
 * need one line, the service pages need a paragraph.
 */
const blurbs: Record<string, string> = {
  "online-courses":
    "Upcoming practical courses in marketing, graphic design, motion graphics and video editing.",
  "sales-crm":
    "Software that keeps your customers, enquiries and sales in one place.",
  "ai-chatbot":
    "An assistant on your website that answers visitors and collects enquiries.",
};

/** What these three actually change for a business or an individual. */
const outcomes = [
  {
    title: "Creative and professional skills",
    description:
      "Practical training in the work we do every day, based on real projects rather than theory.",
  },
  {
    title: "Sales management",
    description:
      "Every open sale, its stage and its next step in one place, so forecasting stops being guesswork.",
  },
  {
    title: "Customer communication",
    description:
      "Every call and message saved against the customer, and an assistant that replies the moment someone asks.",
  },
  {
    title: "Getting more enquiries",
    description:
      "Enquiries collected and sorted as they come in, with the details your team needs to act on them.",
  },
  {
    title: "Business automation",
    description:
      "Repetitive steps — assigning work, sending reminders, first replies — handled automatically instead of by memory.",
  },
];

export function Solutions() {
  return (
    <section
      className="surface-deep grain py-20 sm:py-28"
      aria-labelledby="solutions-heading"
    >
      <div className="mx-auto max-w-[var(--container-wide)] px-5 sm:px-8">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <SectionHeading
            eyebrow="Products"
            title="Three things we build ourselves."
            description="These are our own products, built alongside the client work. The course platform is still in development. The sales software is available now. And we can build a website assistant like the one running in the corner of this page."
          />
        </div>

        <ul className="mt-14 grid gap-4 lg:grid-cols-3">
          {solutions.map((solution, i) => (
            <li key={solution.slug} className="flex">
              <Reveal delay={i * 60} className="flex w-full">
                <Link
                  href={`/services/${solution.slug}`}
                  className="group flex w-full flex-col gap-4 rounded-[var(--radius-glass-sm)] border border-white/10 bg-white/[0.04] p-7 backdrop-blur-xl transition-all duration-300 ease-[var(--ease-gravity)] hover:-translate-y-1 hover:border-signal/40 hover:bg-white/[0.07] hover:shadow-[0_30px_70px_-30px_rgba(0,0,0,.9)] sm:rounded-[var(--radius-glass)]"
                >
                  <div className="flex items-start justify-between gap-4">
                    <span className="grid h-12 w-12 place-items-center rounded-full border border-[var(--line)] text-ionosphere transition-colors duration-200 group-hover:border-signal/60 group-hover:text-signal">
                      <ServiceIcon name={solution.icon} size={22} />
                    </span>
                    <span className="t-mono text-text-dim">{solution.index}</span>
                  </div>

                  <h3 className="t-h3 text-[1.0625rem] text-white">
                    {solution.title}
                  </h3>

                  <p className="flex-1 text-body-sm leading-relaxed text-text-dim">
                    {blurbs[solution.slug] ?? solution.tagline}
                  </p>

                  <span className="t-mono inline-flex items-center gap-1.5 pt-1 text-signal transition-colors duration-200 group-hover:text-ionosphere">
                    Learn more
                    <ArrowUpRight
                      size={12}
                      strokeWidth={2}
                      aria-hidden="true"
                      className="transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    />
                  </span>
                </Link>
              </Reveal>
            </li>
          ))}
        </ul>

        {/* What they change */}
        <div className="mt-16 border-t border-[var(--line-soft)] pt-12">
          <p className="t-mono mb-8 flex items-center gap-2.5 text-text-dim">
            <span className="dot !h-1.5 !w-1.5" aria-hidden="true" />
            What they improve
          </p>

          <ul className="grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-5">
            {outcomes.map((outcome, i) => (
              <li key={outcome.title}>
                <Reveal delay={i * 50} className="flex flex-col gap-2">
                  <h3 className="t-h3 text-[0.9375rem] text-white">
                    {outcome.title}
                  </h3>
                  <p className="text-body-sm leading-relaxed text-text-dim">
                    {outcome.description}
                  </p>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
