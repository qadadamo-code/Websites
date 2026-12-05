import { services } from "@/content/services";
import { SectionHeading } from "@/components/ui/section-heading";
import { ServiceCard } from "@/components/ui/service-card";
import { Button } from "@/components/ui/button";
import { Reveal } from "@/components/animations/reveal";

export function ServicesOverview() {
  return (
    <section className="surface-light py-20 sm:py-28" aria-labelledby="services-heading">
      <div className="mx-auto max-w-[var(--container-wide)] px-5 sm:px-8">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <SectionHeading
            eyebrow="01 — Services"
            title={
              <>
                Nine services.{" "}
                <span className="t-gradient-word">One team.</span>
              </>
            }
            description="Strategy, branding, social media, campaigns, video, websites, apps, paid ads and consulting — one accountable team, one plan, one point of contact."
            tone="light"
          />
          <Reveal delay={200}>
            <Button href="/services" variant="outline-light" withArrow>
              All services
            </Button>
          </Reveal>
        </div>

        {/* Three on the homepage, not all eight — the full set lives on
            /services. The reference runs a single row of three. */}
        <ul className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {services.slice(0, 3).map((service, i) => (
            <li key={service.slug} className="flex">
              <Reveal delay={i * 50} className="flex w-full">
                <ServiceCard service={service} tone="light" className="w-full" />
              </Reveal>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
