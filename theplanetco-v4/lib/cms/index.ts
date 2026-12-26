import "server-only";
import { cache } from "react";
import { db as prisma } from "@/lib/db";
import { DEFAULTS } from "./defaults";
import { defaultSettings, type Settings } from "@/content/v2/settings";
import type { Capability, Project, SystemProduct, WebsiteShot, TeamMember, ClientLogo, Clip, Step, Faq, Pillar } from "@/content/v2/types";

const hasDb = () => !!process.env.DATABASE_URL;

async function load<T>(collection: string): Promise<T[]> {
  const fallback = (DEFAULTS[collection] ?? []) as unknown as T[];
  if (!hasDb()) return fallback;
  try {
    const rows = await prisma.cmsEntry.findMany({
      where: { collection },
      orderBy: [{ order: "asc" }, { createdAt: "asc" }],
    });
    if (rows.length === 0) return fallback;
    return rows
      .filter((r) => r.status === "PUBLISHED")
      .map((r) => ({ ...(r.data as object), slug: r.slug }) as T);
  } catch {
    return fallback;
  }
}

export const getCapabilities = cache(() => load<Capability>("capabilities"));
export const getProjects = cache(() => load<Project>("projects"));
export const getSystems = cache(() => load<SystemProduct>("systems"));
export const getWebsites = cache(() => load<WebsiteShot>("websites"));
export const getTeam = cache(() => load<TeamMember>("team"));
export const getClients = cache(() => load<ClientLogo>("clients"));
export const getClips = cache(() => load<Clip>("clips"));
export const getSteps = cache(() => load<Step>("steps"));
export const getPillars = cache(() => load<Pillar>("pillars"));
export const getFaqs = cache(() => load<Faq>("faqs"));

export const getSettings = cache(async (): Promise<Settings> => {
  if (!hasDb()) return defaultSettings;
  try {
    const row = await prisma.cmsBlock.findUnique({ where: { key: "settings" } });
    if (!row) return defaultSettings;
    return { ...defaultSettings, ...(row.data as Partial<Settings>) };
  } catch {
    return defaultSettings;
  }
});
