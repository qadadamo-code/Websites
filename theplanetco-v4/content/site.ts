import type { NavLink } from "@/types";

/**
 * Single source of truth for identity, contact details and navigation.
 * Edit here — nothing is hardcoded in components.
 */

/**
 * The site's own address, used for canonical URLs, the sitemap and Open Graph.
 *
 * It has to differ between a preview deployment, a staging domain and
 * production, so it comes from the environment. `NEXT_PUBLIC_` because client
 * components import this file too, which means the value is inlined at build
 * time — set it before building, not after.
 */
const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://theplanetco.com").replace(
  /\/+$/,
  "",
);

export const site = {
  name: "Planet",
  legalName: "Planet — Creative Marketing",
  /** Formal lockup only: documents and legal use (guidelines 03/13). */
  descriptor: "Creative Marketing",
  url: siteUrl,
  tagline: "Good marketing doesn't sell. It connects.",
  description:
    "Planet Creative Marketing is a full-service marketing agency in Cairo: brand strategy, identity, social media, campaigns, video, websites, apps and performance marketing for companies across Egypt and the Gulf.",

  base: {
    city: "New Cairo",
    country: "Egypt",
    /** Coordinates are a brand signature — used as a mono sign-off. */
    coordinates: "30.0131°N 31.4969°E",
    lat: 30.0131,
    lng: 31.4969,
  },

  contact: {
    email: "info@theplanetco.com",
    /* Supplied by Planet as 00201203101104; stored in +E.164 grouping so the
       `tel:` link works from outside Egypt, where a leading 00 does not. */
    phone: "+20 120 310 1104",
    phoneIsPlaceholder: false,
    /* Confirmed as city-level. No street address has been supplied. */
    address: "New Cairo, Egypt",
    addressIsPlaceholder: false,
    hours: [
      { days: "Sunday — Thursday", time: "10:00 — 18:00 EET" },
      { days: "Friday — Saturday", time: "Closed" },
    ],
  },

  social: [
    { label: "Instagram", href: "https://instagram.com/planet4cm", handle: "@planet4cm" },
    { label: "LinkedIn", href: "https://linkedin.com/company/planet4cm", handle: "@planet4cm" },
    { label: "Facebook", href: "https://facebook.com/planet4cm", handle: "@planet4cm" },
    { label: "YouTube", href: "https://youtube.com/@planet4cm", handle: "@planet4cm" },
  ],
} as const;

export const mainNav: NavLink[] = [
  { label: "Home", href: "/" },
  { label: "About", href: "/about" },
  { label: "Services", href: "/services" },
  { label: "Work", href: "/work" },
  { label: "Blog", href: "/blog" },
  { label: "Careers", href: "/careers" },
  { label: "Contact", href: "/contact" },
];

export const legalNav: NavLink[] = [
  { label: "Privacy Policy", href: "/privacy-policy" },
  { label: "Terms & Conditions", href: "/terms-and-conditions" },
  { label: "Cookie Policy", href: "/cookie-policy" },
];

/**
 * Calls to action.
 *
 * Each label says plainly what happens next. The brand's space language lives
 * in the design and the writing voice; a button is the wrong place for it,
 * because a visitor deciding whether to click should never have to work out
 * what "Start your orbit" meant.
 */
export const ctas = {
  primary: { label: "Start a project", href: "/start-a-project" },
  work: { label: "See our work", href: "/work" },
  contact: { label: "Contact us", href: "/contact" },
  careers: { label: "See open roles", href: "/careers" },
} as const;
