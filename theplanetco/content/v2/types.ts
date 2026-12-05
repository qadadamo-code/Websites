/** Bilingual text. Every visible string on the public site is one of these. */
export type L = { en: string; ar: string };
export type Lang = "en" | "ar";

export const LANGS: Lang[] = ["en", "ar"];

export function t(v: L | string | undefined | null, lang: Lang): string {
  if (!v) return "";
  if (typeof v === "string") return v;
  return (lang === "ar" ? v.ar || v.en : v.en || v.ar) ?? "";
}

/** Multi-line bilingual field → list of lines for the active language. */
export function lines(v: L | undefined, lang: Lang): string[] {
  return t(v, lang)
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
}

export type Capability = {
  slug: string;
  icon: string;
  title: L;
  kicker: L;
  summary: L;
  body: L;
  deliverables: L; // one per line
  image: string;
};

export type Discipline = "social" | "web" | "systems" | "film" | "brand";

export type Project = {
  slug: string;
  client: string;
  clientAr: string;
  logo: string;
  industry: L;
  location: L;
  disciplines: Discipline[];
  summary: L;
  cover: string;
  gallery: string[];
  website?: string;
  featured?: boolean;
  accent?: string;
};

export type SystemProduct = {
  slug: string;
  name: string;
  url: string;
  tagline: L;
  description: L;
  modules: L; // one per line
  facts: L; // one per line, "value|label"
  image: string;
  accent: string;
};

export type WebsiteShot = {
  slug: string;
  name: string;
  sector: L;
  url: string;
  shot: string;
  long: string;
};

export type TeamMember = {
  slug: string;
  name: L;
  role: L;
  group: "leadership" | "creative" | "production" | "growth" | "operations";
  photo: string;
  lead?: boolean;
};

export type ClientLogo = { slug: string; name: string; logo: string; sector: L };

export type Clip = { slug: string; title: L; client: string; video: string; poster: string };

export type Step = { slug: string; title: L; body: L; duration: L };

export type Faq = { slug: string; q: L; a: L };

export type Pillar = { slug: string; title: L; body: L };
