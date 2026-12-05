import { capabilities } from "@/content/v2/capabilities";
import { projects } from "@/content/v2/projects";
import { systems } from "@/content/v2/systems";
import { websites } from "@/content/v2/websites";
import { teamMembers, clientLogos, clips, steps, pillars, faqs } from "@/content/v2/people";

/** Shipped defaults, used whenever a collection has no rows in the database. */
export const DEFAULTS: Record<string, { slug: string }[]> = {
  capabilities,
  projects,
  systems,
  websites,
  team: teamMembers,
  clients: clientLogos,
  clips,
  steps,
  pillars,
  faqs,
};
