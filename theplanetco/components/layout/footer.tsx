import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { ctas, legalNav, mainNav, site } from "@/content/site";
import { allServices } from "@/content/services";
import { Wordmark } from "@/components/ui/wordmark";
import { Button } from "@/components/ui/button";
import { NewsletterForm } from "@/components/ui/newsletter-form";

export function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="surface-void grain relative overflow-hidden border-t border-[var(--line-soft)]">
      {/* One glow, behind the CTA */}
      <div
        aria-hidden="true"
        className="glow-source anim-glow"
        style={{ width: "70%", height: "60%", left: "50%", top: "-10%", transform: "translateX(-50%)" }}
      />

      <div className="relative z-10 mx-auto max-w-[var(--container-wide)] px-5 sm:px-8">
        {/* Closing CTA */}
        <div className="flex flex-col items-start gap-8 border-b border-[var(--line-soft)] py-16 sm:py-20 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-col gap-4">
            <p className="t-mono flex items-center gap-2.5 text-signal">
              <span className="dot !h-1.5 !w-1.5" aria-hidden="true" />
              Start here
            </p>
            <h2 className="t-display text-[clamp(2rem,1.2rem+3.6vw,3.75rem)] text-white">
              Let&rsquo;s get you noticed.
            </h2>
            <p className="t-personality text-[clamp(1.25rem,1rem+1.4vw,1.875rem)] text-ionosphere">
              results you can measure
            </p>
          </div>

          <Button href={ctas.primary.href} size="lg" withArrow>
            {ctas.primary.label}
          </Button>
        </div>

        {/* Link architecture */}
        <div className="grid gap-12 py-14 sm:grid-cols-2 lg:grid-cols-12 lg:gap-8">
          <div className="flex flex-col gap-5 lg:col-span-4">
            <Wordmark asLink variant="full" tone="light" className="h-20" />
            <p className="max-w-xs text-body-sm leading-relaxed text-text-dim">
              {site.description}
            </p>
            <p className="t-mono text-text-dim">
              {site.base.city} · {site.base.coordinates}
            </p>
          </div>

          <nav aria-label="Footer" className="flex flex-col gap-4 lg:col-span-2">
            <h2 className="t-mono text-white">Navigate</h2>
            <ul className="flex flex-col gap-2.5">
              {mainNav.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="link-underline text-body-sm text-text-dim transition-colors duration-200 hover:text-white"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="flex flex-col gap-4 lg:col-span-3">
            <h2 className="t-mono text-white">Services</h2>
            <ul className="flex flex-col gap-2.5">
              {allServices.map((service) => (
                <li key={service.slug}>
                  <Link
                    href={`/services/${service.slug}`}
                    className="link-underline text-body-sm text-text-dim transition-colors duration-200 hover:text-white"
                  >
                    {service.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-col gap-4 lg:col-span-3">
            <h2 className="t-mono text-white">Contact</h2>
            <ul className="flex flex-col gap-2.5 text-body-sm text-text-dim">
              <li>
                <a
                  href={`mailto:${site.contact.email}`}
                  className="link-underline transition-colors duration-200 hover:text-white"
                >
                  {site.contact.email}
                </a>
              </li>
              <li>
                <a
                  href={`tel:${site.contact.phone.replace(/\s/g, "")}`}
                  className="link-underline transition-colors duration-200 hover:text-white"
                >
                  {site.contact.phone}
                </a>
              </li>
              <li>{site.contact.address}</li>
            </ul>

            <h2 className="t-mono mt-3 text-white">Follow</h2>
            <ul className="flex flex-wrap gap-x-4 gap-y-2">
              {site.social.map((channel) => (
                <li key={channel.label}>
                  <a
                    href={channel.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group inline-flex items-center gap-1 text-body-sm text-text-dim transition-colors duration-200 hover:text-white"
                  >
                    {channel.label}
                    <ArrowUpRight
                      size={12}
                      strokeWidth={2}
                      className="transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Newsletter */}
        <div className="flex flex-col gap-6 border-t border-[var(--line-soft)] py-10 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-1.5">
            <h2 className="t-h3 text-[1.0625rem] text-white">Orbit Notes — our newsletter</h2>
            <p className="text-body-sm text-text-dim">
              One email a month, with practical marketing advice and what we have learned the hard way.
            </p>
          </div>
          <NewsletterForm />
        </div>

        {/* Legal */}
        <div className="flex flex-col gap-4 border-t border-[var(--line-soft)] py-7 sm:flex-row sm:items-center sm:justify-between">
          <p className="t-mono text-text-dim">
            © {year} {site.legalName}
          </p>
          <ul className="flex flex-wrap gap-x-6 gap-y-2">
            {legalNav.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="t-mono text-text-dim transition-colors duration-200 hover:text-white"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </footer>
  );
}
