/**
 * Content schemas for Planet.
 * Every content file in /content and /data conforms to one of these.
 * Designed to map 1:1 onto headless-CMS collections later.
 */

export type ServiceSlug =
  | "brand-strategy"
  | "branding-identity"
  | "content-social"
  | "campaigns"
  | "motion-video"
  | "web-digital"
  | "apps-software"
  | "performance-marketing"
  | "marketing-consulting"
  // Product and platform services, distinct from the client-work disciplines
  // above: these are sold to businesses rather than delivered as projects.
  | "online-courses"
  | "sales-crm"
  | "ai-chatbot";

export interface Service {
  slug: ServiceSlug;
  /** Instrument-voice index, e.g. "01" */
  index: string;
  title: string;
  /** One-line positioning, sentence case, ends hard. */
  tagline: string;
  description: string;
  deliverables: string[];
  benefits: string[];
  /** Slug of a case study in /content/work.ts */
  relatedProject?: string;
  icon: IconName;
}

export type IconName =
  | "compass"
  | "smartphone"
  | "orbit"
  | "layers"
  | "megaphone"
  | "clapperboard"
  | "monitor"
  | "trending"
  | "handshake"
  | "graduation"
  | "pipeline"
  | "bot";

export interface CaseStudyResult {
  label: string;
  value: string;
  /** Results without a client-verified source MUST set this true. */
  isPlaceholder: boolean;
}

export interface CaseStudy {
  slug: string;
  client: string;
  title: string;
  industry: string;
  year: string;
  /** Service slugs delivered — drives the /work filter. */
  services: ServiceSlug[];
  /** Client logo in /public/clients */
  logo: string;
  summary: string;
  challenge: string;
  approach: string;
  concept: string;
  execution: string;
  results: CaseStudyResult[];
  testimonial?: Testimonial;
  gallery: GalleryItem[];
  featured: boolean;
  /** Accent used for the generated cover composition. */
  accent: "signal" | "nebula" | "ionosphere" | "solar";
}

export interface GalleryItem {
  /** Generated brand composition — no stock imagery is used anywhere. */
  kind: "composition";
  caption: string;
  variant: "plinth" | "frame" | "grid" | "orbit";
}

export interface Testimonial {
  quote: string;
  author: string;
  role: string;
  company: string;
  /** True when the quote is illustrative copy awaiting client sign-off. */
  isPlaceholder: boolean;
}

export interface Article {
  slug: string;
  title: string;
  excerpt: string;
  category: ArticleCategory;
  date: string;
  readingTime: string;
  author: string;
  /** Body as structured blocks so a CMS can supply the same shape. */
  body: ArticleBlock[];
  featured: boolean;
}

export type ArticleCategory =
  | "Branding"
  | "Marketing"
  | "Social Media"
  | "Strategy"
  | "Creative Trends"
  | "Agency News";

export type ArticleBlock =
  | { type: "paragraph"; text: string }
  | { type: "heading"; text: string }
  | { type: "list"; items: string[] }
  | { type: "quote"; text: string };

export interface TeamMember {
  name: string;
  role: string;
  /** Department, as recorded in Planet's own HR system. */
  department: string;
  /**
   * Portrait in /public/team. Optional: photographs are exported from the CRM
   * in batches, and a member without one falls back to an initials monogram
   * rather than a placeholder face.
   */
  photo?: string;
  /** Optional one-line bio. Omitted rather than invented. */
  log?: string;
}

export interface Vacancy {
  slug: string;
  title: string;
  type: "Full-time" | "Part-time" | "Freelance" | "Internship";
  location: string;
  discipline: string;
  summary: string;
  responsibilities: string[];
  requirements: string[];
}

export interface Client {
  name: string;
  logo: string;
  /**
   * Branded cover supplied by the client, in /public/clients/covers.
   * Optional: covers arrive in batches, and a client without one falls back to
   * the logo card rather than showing an empty frame.
   */
  cover?: string;
}

export interface ProcessStep {
  index: string;
  title: string;
  description: string;
}

export interface ValueItem {
  title: string;
  description: string;
}

export interface StatItem {
  value: string;
  label: string;
  isPlaceholder: boolean;
}

export interface NavLink {
  label: string;
  href: string;
}
