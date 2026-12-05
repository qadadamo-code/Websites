/**
 * The sections a page can be built from.
 *
 * A page is assembled out of components that already exist and are already
 * designed — never out of markup typed into a box. This registry is that list:
 * it names each section, says which page it belongs to, and describes its
 * fields so the editor can draw the right control for each one.
 *
 * Adding a section type here (and rendering it on the public page) is how the
 * site grows. Nothing outside this list can be added from the admin.
 */

export type FieldKind = "text" | "long" | "image" | "url" | "list" | "group";

export interface FieldSpec {
  key: string;
  label: string;
  kind: FieldKind;
  hint?: string;
  /** For `group`: the fields inside each repeated item. */
  of?: FieldSpec[];
}

export interface SectionSpec {
  key: string;
  label: string;
  description: string;
  /** Page slugs this section can appear on. */
  pages: string[];
  fields: FieldSpec[];
  /** Used when the section is added back after being removed. */
  defaults: Record<string, unknown>;
  /** Sections whose content comes from elsewhere in the admin. */
  managedElsewhere?: string;
}

const headerFields: FieldSpec[] = [
  { key: "eyebrow", label: "Small label above the title", kind: "text" },
  { key: "heading", label: "Title", kind: "text" },
  { key: "description", label: "Intro paragraph", kind: "long" },
];

export const SECTIONS: SectionSpec[] = [
  {
    key: "hero",
    label: "Header",
    description: "The band at the top of the page.",
    pages: ["work", "blog", "careers", "contact", "services"],
    fields: headerFields,
    defaults: { eyebrow: "", heading: "", description: "" },
  },
  {
    key: "hero",
    label: "Hero",
    description: "The first thing visitors see, with the floating artwork.",
    pages: ["home"],
    fields: [
      { key: "eyebrow", label: "Small label above the title", kind: "text" },
      { key: "headingLine1", label: "Headline, first line", kind: "text" },
      { key: "headingLine2", label: "Headline, second line", kind: "text" },
      {
        key: "astronautImage",
        label: "Centre image",
        kind: "image",
        hint: "The figure the client work floats around. A cut-out PNG works best.",
      },
      { key: "primaryCtaLabel", label: "Main button text", kind: "text" },
      { key: "primaryCtaHref", label: "Main button link", kind: "url" },
      { key: "secondaryCtaLabel", label: "Second button text", kind: "text" },
      { key: "secondaryCtaHref", label: "Second button link", kind: "url" },
      { key: "proofLabel", label: "Line under the buttons", kind: "text" },
    ],
    defaults: {
      eyebrow: "",
      headingLine1: "",
      headingLine2: "",
      astronautImage: "/astronaut.png",
      primaryCtaLabel: "Start a project",
      primaryCtaHref: "/start-a-project",
      secondaryCtaLabel: "See our work",
      secondaryCtaHref: "/work",
      proofLabel: "",
    },
  },
  {
    key: "logoWall",
    label: "Client logo wall",
    description: "The strip of client marks.",
    pages: ["home"],
    fields: [{ key: "title", label: "Heading", kind: "text" }],
    defaults: { title: "Brands we work with" },
    managedElsewhere: "The logos themselves come from Clients.",
  },
  {
    key: "aboutSplit",
    label: "About strip",
    description: "A short introduction with a link through to the About page.",
    pages: ["home"],
    fields: [
      { key: "eyebrow", label: "Small label", kind: "text" },
      { key: "heading", label: "Title", kind: "text" },
      { key: "body", label: "Paragraph", kind: "long" },
      { key: "image", label: "Picture", kind: "image", hint: "Shown tall, beside the text." },
    ],
    defaults: { eyebrow: "About us", heading: "", body: "", image: "" },
  },
  {
    key: "servicesOverview",
    label: "Services overview",
    description: "The grid of services.",
    pages: ["home"],
    fields: headerFields,
    defaults: { eyebrow: "", heading: "", description: "" },
    managedElsewhere: "The services themselves are edited under Services.",
  },
  {
    key: "solutions",
    label: "Products",
    description: "The products Planet sells directly.",
    pages: ["home"],
    fields: headerFields,
    defaults: { eyebrow: "Products", heading: "", description: "" },
  },
  {
    key: "featuredWork",
    label: "Featured work",
    description: "Projects marked as featured.",
    pages: ["home"],
    fields: [],
    defaults: {},
    managedElsewhere: "Tick “Show this project on the home page” on a project under Work.",
  },
  {
    key: "testimonials",
    label: "Testimonials",
    description: "What clients said.",
    pages: ["home"],
    fields: [],
    defaults: {},
    managedElsewhere: "Quotes are edited on each project under Work.",
  },
  {
    key: "ctaBand",
    label: "Closing band",
    description: "The invitation at the bottom of the page.",
    pages: ["home"],
    fields: [
      { key: "heading", label: "Title", kind: "text" },
      { key: "body", label: "Paragraph", kind: "long" },
      { key: "ctaLabel", label: "Button text", kind: "text" },
      { key: "ctaHref", label: "Button link", kind: "url" },
      { key: "image", label: "Background picture", kind: "image" },
    ],
    defaults: { heading: "", body: "", ctaLabel: "See our work", ctaHref: "/work", image: "" },
  },
  {
    key: "parallaxHeader",
    label: "Header scene",
    description: "The astronaut scene with the word behind it.",
    pages: ["about"],
    fields: [
      { key: "word", label: "Word behind the figure", kind: "text" },
      { key: "figure", label: "Figure", kind: "image" },
      { key: "background", label: "Background", kind: "image" },
    ],
    defaults: { word: "PLANET", figure: "", background: "" },
  },
  {
    key: "story",
    label: "Our story",
    description: "How Planet started, plus the mission and vision.",
    pages: ["about"],
    fields: [
      { key: "eyebrow", label: "Small label", kind: "text" },
      { key: "heading", label: "Title", kind: "text" },
      { key: "paragraphs", label: "Paragraphs", kind: "list" },
      { key: "mission", label: "Mission", kind: "long" },
      { key: "vision", label: "Vision", kind: "long" },
      { key: "philosophy", label: "Philosophy", kind: "long" },
    ],
    defaults: { eyebrow: "", heading: "", paragraphs: [], mission: "", vision: "", philosophy: "" },
  },
  {
    key: "stats",
    label: "Statistics",
    description: "The row of figures.",
    pages: ["about"],
    fields: [
      {
        key: "items",
        label: "Figures",
        kind: "group",
        of: [
          { key: "value", label: "Figure", kind: "text" },
          { key: "label", label: "What it counts", kind: "text" },
        ],
      },
    ],
    defaults: { items: [] },
  },
  {
    key: "values",
    label: "What we believe",
    description: "The principles list.",
    pages: ["about"],
    fields: [
      { key: "eyebrow", label: "Small label", kind: "text" },
      { key: "heading", label: "Title", kind: "text" },
      {
        key: "items",
        label: "Principles",
        kind: "group",
        of: [
          { key: "title", label: "Title", kind: "text" },
          { key: "body", label: "Explanation", kind: "long" },
        ],
      },
    ],
    defaults: { eyebrow: "", heading: "", items: [] },
  },
  {
    key: "process",
    label: "How we work",
    description: "The numbered steps.",
    pages: ["about"],
    fields: [
      {
        key: "steps",
        label: "Steps",
        kind: "group",
        of: [
          { key: "title", label: "Step", kind: "text" },
          { key: "body", label: "What happens", kind: "long" },
        ],
      },
    ],
    defaults: { steps: [] },
  },
  {
    key: "team",
    label: "The team",
    description: "The people carousel.",
    pages: ["about"],
    fields: [
      { key: "eyebrow", label: "Small label", kind: "text" },
      { key: "heading", label: "Title", kind: "text" },
    ],
    defaults: { eyebrow: "", heading: "" },
    managedElsewhere: "People and photos are edited under Team.",
  },
  {
    key: "whyPlanet",
    label: "Why Planet",
    description: "Reasons to choose Planet.",
    pages: ["about"],
    fields: [
      { key: "eyebrow", label: "Small label", kind: "text" },
      {
        key: "items",
        label: "Reasons",
        kind: "group",
        of: [
          { key: "title", label: "Title", kind: "text" },
          { key: "body", label: "Explanation", kind: "long" },
        ],
      },
    ],
    defaults: { eyebrow: "", items: [] },
  },
  {
    key: "culture",
    label: "How we work",
    description: "Paragraphs about working at Planet.",
    pages: ["careers"],
    fields: [{ key: "paragraphs", label: "Paragraphs", kind: "list" }],
    defaults: { paragraphs: [] },
  },
  {
    key: "benefits",
    label: "Benefits",
    description: "What Planet offers the people who work there.",
    pages: ["careers"],
    fields: [
      {
        key: "items",
        label: "Benefits",
        kind: "group",
        of: [
          { key: "title", label: "Benefit", kind: "text" },
          { key: "body", label: "Detail", kind: "long" },
        ],
      },
    ],
    defaults: { items: [] },
  },
];

export function specFor(pageSlug: string, key: string): SectionSpec | undefined {
  return SECTIONS.find((section) => section.key === key && section.pages.includes(pageSlug));
}

/** Section types valid for a page that it does not already have. */
export function availableFor(pageSlug: string, existingKeys: string[]): SectionSpec[] {
  return SECTIONS.filter(
    (section) => section.pages.includes(pageSlug) && !existingKeys.includes(section.key),
  );
}
