import { Mail, Phone, MapPin, Clock, ArrowUpRight } from "lucide-react";
import { ctas, site } from "@/content/site";
import { buildMetadata } from "@/lib/seo";
import { PageHero } from "@/components/sections/page-hero";
import { SectionDivider } from "@/components/ui/section-divider";
import { ContactForm } from "@/components/sections/contact-form";
import { CtaSection } from "@/components/sections/cta-section";
import { Reveal } from "@/components/animations/reveal";
import { PlaceholderTag } from "@/components/ui/chip";

export const metadata = buildMetadata({
  title: "Contact",
  description:
    "Get in touch with Planet — a creative marketing agency in New Cairo. Email, phone, address, opening hours and an enquiry form.",
  path: "/contact",
});

export default function ContactPage() {
  return (
    <>
      <PageHero
        eyebrow="Contact — New Cairo"
        title="Get in touch."
        personality="we would love to hear from you"
        description="A new project, a partnership, or just a question — this reaches the whole team, not an inbox nobody checks."
        crumbs={[
          { name: "Home", path: "/" },
          { name: "Contact", path: "/contact" },
        ]}
      />

      <section className="surface-deep grain relative overflow-hidden py-16 sm:py-20">
        <div className="relative z-10 mx-auto grid max-w-[var(--container-wide)] gap-10 px-5 sm:px-8 lg:grid-cols-[0.85fr_1.15fr] lg:gap-14">
          {/* Details */}
          <div className="flex flex-col gap-4">
            <Reveal>
              <a
                href={`mailto:${site.contact.email}`}
                className="glass glass-sheen group flex items-start gap-4 p-6 transition-colors duration-200 hover:border-signal/40"
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-[var(--line)] text-signal">
                  <Mail size={16} strokeWidth={1.5} aria-hidden="true" />
                </span>
                <span className="flex flex-col gap-1">
                  <span className="t-mono text-text-dim">Email</span>
                  <span className="inline-flex items-center gap-1.5 text-body font-medium text-white">
                    {site.contact.email}
                    <ArrowUpRight
                      size={13}
                      strokeWidth={2}
                      className="text-signal transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    />
                  </span>
                </span>
              </a>
            </Reveal>

            <Reveal delay={70}>
              <a
                href={`tel:${site.contact.phone.replace(/\s/g, "")}`}
                className="glass glass-sheen group flex items-start gap-4 p-6 transition-colors duration-200 hover:border-signal/40"
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-[var(--line)] text-signal">
                  <Phone size={16} strokeWidth={1.5} aria-hidden="true" />
                </span>
                <span className="flex flex-col gap-1">
                  <span className="t-mono flex items-center gap-2 text-text-dim">
                    Phone
                    {site.contact.phoneIsPlaceholder && <PlaceholderTag />}
                  </span>
                  <span className="text-body font-medium text-white">{site.contact.phone}</span>
                </span>
              </a>
            </Reveal>

            <Reveal delay={140}>
              <div className="glass glass-sheen flex items-start gap-4 p-6">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-[var(--line)] text-signal">
                  <MapPin size={16} strokeWidth={1.5} aria-hidden="true" />
                </span>
                <span className="flex flex-col gap-1">
                  <span className="t-mono flex items-center gap-2 text-text-dim">
                    Studio
                    {site.contact.addressIsPlaceholder && <PlaceholderTag label="Add street" />}
                  </span>
                  <span className="text-body font-medium text-white">{site.contact.address}</span>
                  <span className="t-mono mt-1 text-signal">{site.base.coordinates}</span>
                </span>
              </div>
            </Reveal>

            <Reveal delay={210}>
              <div className="glass glass-sheen flex items-start gap-4 p-6">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-[var(--line)] text-signal">
                  <Clock size={16} strokeWidth={1.5} aria-hidden="true" />
                </span>
                <span className="flex flex-1 flex-col gap-1">
                  <span className="t-mono text-text-dim">Working hours</span>
                  <ul className="flex flex-col gap-1">
                    {site.contact.hours.map((entry) => (
                      <li
                        key={entry.days}
                        className="flex flex-wrap justify-between gap-x-4 text-body-sm text-white"
                      >
                        <span>{entry.days}</span>
                        <span className="text-text-dim">{entry.time}</span>
                      </li>
                    ))}
                  </ul>
                </span>
              </div>
            </Reveal>

            <Reveal delay={280}>
              <div className="glass glass-sheen flex flex-col gap-3 p-6">
                <span className="t-mono text-text-dim">Follow</span>
                <ul className="flex flex-wrap gap-x-5 gap-y-2">
                  {site.social.map((channel) => (
                    <li key={channel.label}>
                      <a
                        href={channel.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group inline-flex items-center gap-1 text-body-sm text-white transition-colors duration-200 hover:text-ionosphere"
                      >
                        {channel.label}
                        <ArrowUpRight
                          size={12}
                          strokeWidth={2}
                          className="text-signal transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                        />
                      </a>
                    </li>
                  ))}
                </ul>
                <p className="t-mono mt-1 text-signal">{site.social[0].handle}</p>
              </div>
            </Reveal>

            {/* Location visual — an orbital plot rather than an embedded map,
                so no third-party tracker loads before consent. */}
            <Reveal delay={350}>
              <div className="mframe relative aspect-[4/3] overflow-hidden rounded-[var(--radius-card)] bg-void dot-grid">
                <div
                  aria-hidden="true"
                  className="glow-source anim-glow"
                  style={{
                    width: "60%",
                    height: "60%",
                    left: "50%",
                    top: "50%",
                    transform: "translate(-50%,-50%)",
                  }}
                />
                <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-center">
                  <span className="relative mx-auto block h-3 w-3">
                    <span className="absolute inset-0 rounded-full bg-signal shadow-[0_0_18px_rgba(57,134,211,1)]" />
                  </span>
                  <p className="t-mono mt-4 text-white">{site.base.city}</p>
                  <p className="t-mono mt-1 text-text-dim">{site.base.coordinates}</p>
                </div>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${site.base.lat},${site.base.lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="absolute bottom-3 right-3 z-10 inline-flex items-center gap-1.5 rounded-full border border-[var(--glass-border)] bg-white/[0.06] px-3 py-1.5 text-[0.6875rem] uppercase tracking-[0.14em] text-white backdrop-blur transition-colors duration-200 hover:border-signal/50"
                >
                  Open in Maps
                  <ArrowUpRight size={11} strokeWidth={2} aria-hidden="true" />
                </a>
              </div>
            </Reveal>
          </div>

          {/* Form */}
          <div className="lg:sticky lg:top-28 lg:self-start">
            <ContactForm />
          </div>
        </div>
      </section>

      <SectionDivider from="deep" to="stratus" />

      <CtaSection
        eyebrow="Got a project in mind"
        title="Send us the details instead."
        personality="let's begin"
        description="The project form takes about three minutes, and means our first reply is far more useful."
        primary={ctas.primary}
        secondary={ctas.work}
        tone="light"
      />
    </>
  );
}
