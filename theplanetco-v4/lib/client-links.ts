import { clients } from "@/content/clients";
import { caseStudies } from "@/content/work";
import type { CaseStudy, Client } from "@/types";

/**
 * Where a client's box navigates.
 *
 * Clients are keyed by the basename of their logo path, which is the same
 * asset filename used across `content/clients.ts`, `content/work.ts` and
 * `content/work-images.ts` — a more reliable join than the display name.
 */

/** "/clients/fly29.png" -> "fly29" */
export function clientSlug(logo: string): string {
  return logo.split("/").pop()?.replace(/\.[a-z]+$/i, "") ?? "";
}

/**
 * The branded cover supplied for a client, if one has arrived.
 *
 * Looked up by logo path rather than name so case studies — which store the
 * logo but not the client record — can reach it too. Without this a cover
 * would be invisible for any client that has a published case study, because
 * their box links to `/work/...` and never to the profile page.
 */
export function coverForLogo(logo: string): string | undefined {
  return clients.find((client) => client.logo === logo)?.cover;
}

/** The case study for a client, if one is published. */
export function caseStudyForLogo(logo: string): CaseStudy | undefined {
  return caseStudies.find((study) => study.logo === logo);
}

/**
 * Destination for a client box, wherever it appears.
 *
 * A published case study wins; otherwise the client's own profile page, which
 * carries their logo and whatever work Planet supplied for them.
 */
export function clientHref(logo: string): string {
  const study = caseStudyForLogo(logo);
  return study ? `/work/${study.slug}` : `/clients/${clientSlug(logo)}`;
}

/** Clients without a published case study — these get a `/clients` profile. */
export const profileOnlyClients: Client[] = clients.filter(
  (client) => !caseStudyForLogo(client.logo),
);

export function clientBySlug(slug: string): Client | undefined {
  return clients.find((client) => clientSlug(client.logo) === slug);
}
