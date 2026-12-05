import { services } from "@/content/services";

/** Options shared by the project, contact and careers forms. */

export const serviceOptions = services.map((service) => ({
  value: service.slug as string,
  label: service.title,
}));

export const budgetRanges = [
  { value: "under-100k", label: "Under EGP 100k" },
  { value: "100-250k", label: "EGP 100k — 250k" },
  { value: "250-500k", label: "EGP 250k — 500k" },
  { value: "500k-1m", label: "EGP 500k — 1M" },
  { value: "over-1m", label: "Over EGP 1M" },
  { value: "unsure", label: "Not sure yet" },
];

export const timelines = [
  { value: "asap", label: "As soon as possible" },
  { value: "1-3-months", label: "Within 1–3 months" },
  { value: "3-6-months", label: "Within 3–6 months" },
  { value: "6-months-plus", label: "6 months or later" },
  { value: "exploring", label: "Just exploring" },
];

export const referralSources = [
  { value: "search", label: "Search engine" },
  { value: "social", label: "Social media" },
  { value: "referral", label: "Referred by someone" },
  { value: "existing-client", label: "We already work together" },
  { value: "event", label: "Event or conference" },
  { value: "other", label: "Somewhere else" },
];

export const contactSubjects = [
  { value: "new-project", label: "A new project" },
  { value: "partnership", label: "Partnership or collaboration" },
  { value: "careers", label: "Careers and recruitment" },
  { value: "press", label: "Press or speaking" },
  { value: "other", label: "Something else" },
];
