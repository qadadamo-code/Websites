/**
 * What the admin editor knows about each content collection: its label, the
 * fields an item has and how each one is edited. The public site never reads
 * this — it only shapes the forms in /admin/content.
 */
export type FieldType =
  | "text"
  | "url"
  | "image"
  | "images"
  | "number"
  | "bool"
  | "color"
  | "i18n"
  | "i18nText"
  | "i18nLines"
  | "tags"
  | "select";

export type Field = {
  key: string;
  label: string;
  type: FieldType;
  help?: string;
  options?: string[];
};

export type CollectionDef = {
  name: string;
  label: string;
  labelAr: string;
  description: string;
  titleField: string;
  imageField?: string;
  fields: Field[];
};

const slug: Field = { key: "slug", label: "Slug (URL id)", type: "text", help: "Lowercase, no spaces. Used in links." };

export const COLLECTIONS: CollectionDef[] = [
  {
    name: "capabilities",
    label: "Services",
    labelAr: "الخدمات",
    description: "The disciplines shown on the home page and /services.",
    titleField: "title",
    imageField: "image",
    fields: [
      slug,
      { key: "title", label: "Title", type: "i18n" },
      { key: "kicker", label: "Kicker (short line)", type: "i18n" },
      { key: "summary", label: "Summary", type: "i18nText" },
      { key: "body", label: "Full description", type: "i18nText" },
      { key: "deliverables", label: "Deliverables (one per line)", type: "i18nLines" },
      { key: "image", label: "Image", type: "image" },
      { key: "icon", label: "Icon", type: "select", options: ["compass", "diamond", "grid", "film", "trend", "browser", "phone", "layers", "spark", "flag"] },
    ],
  },
  {
    name: "projects",
    label: "Work / case studies",
    labelAr: "الأعمال",
    description: "Client portfolios. Featured items appear in the home page stack.",
    titleField: "client",
    imageField: "cover",
    fields: [
      slug,
      { key: "client", label: "Client name (English)", type: "text" },
      { key: "clientAr", label: "Client name (Arabic)", type: "text" },
      { key: "logo", label: "Logo (white on transparent PNG)", type: "image" },
      { key: "industry", label: "Industry", type: "i18n" },
      { key: "location", label: "Location", type: "i18n" },
      { key: "disciplines", label: "Disciplines", type: "tags", help: "Any of: social, web, systems, film, brand" },
      { key: "summary", label: "Summary", type: "i18nText" },
      { key: "cover", label: "Cover image", type: "image" },
      { key: "gallery", label: "Gallery", type: "images" },
      { key: "website", label: "Live website (optional)", type: "url" },
      { key: "accent", label: "Accent colour", type: "color" },
      { key: "featured", label: "Featured on home page", type: "bool" },
    ],
  },
  {
    name: "systems",
    label: "ERP & systems",
    labelAr: "أنظمة ERP",
    description: "Platforms Planet has built (Planet CRM, Westeros OS, Wakeelak OS…).",
    titleField: "name",
    imageField: "image",
    fields: [
      slug,
      { key: "name", label: "Name", type: "text" },
      { key: "url", label: "Link", type: "url" },
      { key: "tagline", label: "Tagline", type: "i18n" },
      { key: "description", label: "Description", type: "i18nText" },
      { key: "modules", label: "Modules (one per line)", type: "i18nLines" },
      { key: "facts", label: "Facts (one per line: value|label)", type: "i18nLines" },
      { key: "image", label: "Screenshot (16:10). Leave empty for the designed mock-up", type: "image" },
      { key: "accent", label: "Accent colour", type: "color" },
    ],
  },
  {
    name: "websites",
    label: "Websites gallery",
    labelAr: "المواقع",
    description: "Websites shown in the Web & apps section.",
    titleField: "name",
    imageField: "shot",
    fields: [
      slug,
      { key: "name", label: "Name", type: "text" },
      { key: "sector", label: "Sector", type: "i18n" },
      { key: "url", label: "Live link", type: "url" },
      { key: "shot", label: "Screenshot (1440×900)", type: "image" },
      { key: "long", label: "Full-page screenshot (tall)", type: "image" },
    ],
  },
  {
    name: "team",
    label: "Team",
    labelAr: "الفريق",
    description: "People shown on the home page and /team.",
    titleField: "name",
    imageField: "photo",
    fields: [
      slug,
      { key: "name", label: "Name", type: "i18n" },
      { key: "role", label: "Role", type: "i18n" },
      { key: "group", label: "Group", type: "select", options: ["leadership", "creative", "production", "growth", "operations"] },
      { key: "photo", label: "Portrait (square)", type: "image" },
      { key: "lead", label: "Leadership card", type: "bool" },
    ],
  },
  {
    name: "clients",
    label: "Client logos",
    labelAr: "لوجوهات العملاء",
    description: "Logo wall. Use white-on-transparent PNGs so they work in day and night mode.",
    titleField: "name",
    imageField: "logo",
    fields: [slug, { key: "name", label: "Name", type: "text" }, { key: "logo", label: "Logo", type: "image" }, { key: "sector", label: "Sector", type: "i18n" }],
  },
  {
    name: "clips",
    label: "Film & motion",
    labelAr: "الفيديو والموشن",
    description: "Vertical video previews (MP4, muted) in the production section.",
    titleField: "title",
    imageField: "poster",
    fields: [
      slug,
      { key: "title", label: "Title", type: "i18n" },
      { key: "client", label: "Client", type: "text" },
      { key: "video", label: "Video (MP4)", type: "url" },
      { key: "poster", label: "Poster image", type: "image" },
    ],
  },
  {
    name: "steps",
    label: "Process steps",
    labelAr: "خطوات العمل",
    description: "How we work.",
    titleField: "title",
    fields: [slug, { key: "title", label: "Title", type: "i18n" }, { key: "duration", label: "Timing", type: "i18n" }, { key: "body", label: "Description", type: "i18nText" }],
  },
  {
    name: "pillars",
    label: "Why Planet",
    labelAr: "ليه بلانيت",
    description: "Reasons enterprise clients choose Planet.",
    titleField: "title",
    fields: [slug, { key: "title", label: "Title", type: "i18n" }, { key: "body", label: "Description", type: "i18nText" }],
  },
  {
    name: "faqs",
    label: "FAQs",
    labelAr: "الأسئلة الشائعة",
    description: "Questions and answers.",
    titleField: "q",
    fields: [slug, { key: "q", label: "Question", type: "i18n" }, { key: "a", label: "Answer", type: "i18nText" }],
  },
];

export const SETTINGS_FIELDS: Field[] = [
  { key: "heroEyebrow", label: "Hero — small line above headline", type: "i18n" },
  { key: "heroTitle", label: "Hero — headline", type: "i18n" },
  { key: "heroLead", label: "Hero — paragraph", type: "i18nText" },
  { key: "heroWords", label: "Hero — rotating words (one per line)", type: "i18nLines" },
  { key: "stats", label: "Numbers (one per line: value|label)", type: "i18nLines" },
  { key: "manifesto", label: "Manifesto statement", type: "i18nText" },
  { key: "ctaTitle", label: "Closing call-to-action — headline", type: "i18n" },
  { key: "ctaLead", label: "Closing call-to-action — paragraph", type: "i18nText" },
  { key: "showreel", label: "Showreel video (MP4)", type: "url" },
  { key: "showreelPoster", label: "Showreel poster", type: "image" },
  { key: "email", label: "Email", type: "text" },
  { key: "phone", label: "Phone (display)", type: "text" },
  { key: "whatsapp", label: "WhatsApp number (digits, with country code)", type: "text" },
  { key: "address", label: "Address", type: "i18n" },
  { key: "hours", label: "Working hours", type: "i18n" },
  { key: "instagram", label: "Instagram URL", type: "url" },
  { key: "linkedin", label: "LinkedIn URL", type: "url" },
  { key: "facebook", label: "Facebook URL", type: "url" },
  { key: "youtube", label: "YouTube URL", type: "url" },
  { key: "seoTitle", label: "SEO — title", type: "i18n" },
  { key: "seoDescription", label: "SEO — description", type: "i18nText" },
];

export const getCollectionDef = (name: string) => COLLECTIONS.find((c) => c.name === name);
