import { ShieldCheck, Users, LineChart, Languages, FileText, LifeBuoy } from "lucide-react";
import { Reveal } from "@/components/animations/reveal";
import { Button } from "@/components/ui/button";
import { brandCount } from "@/content/about";

/**
 * For companies — replaces the old testimonials block.
 *
 * Large clients buy reliability before creativity: who is accountable, how the
 * work is scoped, and how results are reported. Every line here describes how
 * Planet works, not an outcome someone else has to vouch for, so nothing on
 * this section needs a client's sign-off to be true.
 */
const pillars = [
  {
    icon: Users,
    title: "One accountable team",
    body: "Strategy, creative, media buying, video and development are all in-house, with one account lead who owns your plan end to end.",
  },
  {
    icon: FileText,
    title: "Clear scope and contracts",
    body: "A written proposal with fixed monthly deliverables before work starts. NDAs and supplier onboarding handled on request.",
  },
  {
    icon: LineChart,
    title: "Reporting your board can read",
    body: "A monthly report on what was delivered and what it returned, plus a live dashboard for paid media spend and results.",
  },
  {
    icon: Languages,
    title: "Arabic and English, natively",
    body: "Copy is written in both languages from the start, by people who write them every day, for audiences in Egypt and the Gulf.",
  },
  {
    icon: ShieldCheck,
    title: "Brand-safe by process",
    body: "Every post, ad and page goes through an approval workflow, so nothing is published without the right person signing it off.",
  },
  {
    icon: LifeBuoy,
    title: "Built for the long term",
    body: "Retainers, support and maintenance after launch. Websites, apps and systems your own team can run without depending on us.",
  },
];

export function EnterpriseSection() {
  return (
    <section
      className="surface-void grain py-20 sm:py-28"
      aria-labelledby="enterprise-heading"
    >
      <div className="mx-auto grid max-w-[var(--container-wide)] gap-12 px-5 sm:px-8 lg:grid-cols-[0.85fr_1.15fr] lg:gap-20">
        <div className="flex flex-col gap-6 lg:sticky lg:top-28 lg:self-start">
          <Reveal>
            <p className="t-mono text-ionosphere">For companies</p>
          </Reveal>
          <Reveal delay={40}>
            <h2 id="enterprise-heading" className="t-hero max-w-[14ch] text-white">
              A partner built for serious brands.
            </h2>
          </Reveal>
          <Reveal delay={80}>
            <span aria-hidden="true" className="block h-px w-full bg-[var(--line-soft)]" />
          </Reveal>
          <Reveal delay={110}>
            <p className="max-w-[46ch] text-body-sm leading-relaxed text-text-dim">
              {brandCount} brands across 24 industries have worked with us, from
              local businesses to regional companies. Here is what working with
              Planet looks like when the stakes are high.
            </p>
          </Reveal>
          <Reveal delay={140}>
            <div className="flex flex-wrap gap-3">
              <Button href="/start-a-project" withArrow>
                Book a meeting
              </Button>
              <Button href="/services" variant="glass">
                Our services
              </Button>
            </div>
          </Reveal>
        </div>

        <ul className="grid gap-4 sm:grid-cols-2">
          {pillars.map(({ icon: Icon, title, body }, i) => (
            <li key={title}>
              <Reveal delay={i * 60}>
                <div className="flex h-full flex-col gap-3 rounded-[var(--radius-glass-sm)] border border-white/10 bg-white/[0.04] p-6 backdrop-blur-xl transition-colors duration-300 hover:border-ionosphere/40 sm:p-7">
                  <span className="grid h-10 w-10 place-items-center rounded-full border border-white/15 text-ionosphere">
                    <Icon size={18} strokeWidth={1.6} aria-hidden="true" />
                  </span>
                  <h3 className="text-body font-semibold text-white">{title}</h3>
                  <p className="text-body-sm leading-relaxed text-text-dim">{body}</p>
                </div>
              </Reveal>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
