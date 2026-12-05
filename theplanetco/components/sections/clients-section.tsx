import { clients } from "@/content/clients";
import { brandCount } from "@/content/about";
import { caseStudies } from "@/content/work";
import { SectionHeading } from "@/components/ui/section-heading";
import { ClientCard } from "@/components/ui/client-card";
import { Reveal } from "@/components/animations/reveal";

/**
 * Client roster.
 *
 * Clients are matched to their case study by logo path, which is the same
 * asset filename in both `content/clients.ts` and `content/work.ts` — a more
 * reliable join than the display name, which can drift.
 *
 * Every client gets a card, and every card links somewhere: a case study
 * where one is published, otherwise the client's own profile page under
 * /clients. The card picks the best real asset for its image — cover, then a
 * sample of the client's own work, then their logo. Nothing is substituted.
 */
export function ClientsSection() {
  const studyByLogo = new Map(caseStudies.map((study) => [study.logo, study]));

  const profiled = clients.filter((client) => studyByLogo.has(client.logo));
  const roster = clients.filter((client) => !studyByLogo.has(client.logo));
  const ordered = [...profiled, ...roster];

  return (
    <section
      className="surface-deep grain relative overflow-hidden py-20 sm:py-28"
      aria-labelledby="clients-heading"
    >
      <div className="relative z-10 mx-auto max-w-[var(--container-wide)] px-5 sm:px-8">
        <SectionHeading
          eyebrow={`Clients — ${clients.length} of ${brandCount}`}
          title="The brands we work with."
          description={`Every client links to their profile. ${profiled.length} of them have a full published case study.`}
        />

        {/* One card per client, case study or not.
            Clients with a published study sort first so the strongest work
            leads, but every client gets the same card rather than being
            demoted to a small logo tile in a second grid. */}
        <ul className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {ordered.map((client, i) => (
            <li key={client.logo} className="flex">
              <Reveal delay={Math.min(i, 8) * 50} className="flex w-full">
                <ClientCard client={client} study={studyByLogo.get(client.logo)} />
              </Reveal>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
