import { BP } from "@/lib/asset";
import type { WebsiteShot } from "./types";

type R = [slug: string, name: string, en: string, ar: string, url?: string];
const rows: R[] = [
  ["zaza", "Zaza Cuisine", "Fine-dining restaurant", "مطعم راقٍ"],
  ["stern-ipr", "STERN IP", "Intellectual property law", "ملكية فكرية ومحاماة"],
  ["westeros", "Westeros", "Burger restaurant", "مطعم برجر"],
  ["gmsakerhet", "GMS Säkerhet", "Security company, Sweden", "شركة أمن، السويد", "https://gmsakerhet.com"],
  ["bloommark", "BloomMark IP", "IP law firm", "مكتب ملكية فكرية"],
  ["marosca", "Marosca", "Furniture & lighting", "أثاث وإضاءة"],
  ["tablia", "Tabliyya", "Catering", "خدمات طعام", "https://tabliacatering.rest"],
  ["harmony", "Harmony Station", "Restaurant", "مطعم"],
  ["naama-bay", "Naama Bay Cafe", "Garden café", "كافيه"],
  ["aaa-ip", "AAA IP", "Intellectual property", "ملكية فكرية"],
  ["jinet", "Jinet", "Agriculture", "زراعة"],
  ["advland", "Adventure Land", "Family entertainment", "ترفيه عائلي"],
  ["qadada", "Qadada Family", "Heritage platform", "منصة تراث عائلي"],
  ["rose-house", "Rose House", "Furniture", "أثاث"],
  ["sonata", "Sonata", "Social house", "مطعم وكافيه"],
  ["tayseer", "Tayseer Foods", "Restaurant", "مطعم"],
  ["zaytouna", "Al Zaytouna Market", "Supermarket", "سوبرماركت"],
  ["glace", "glacé", "Café & ice cream", "كافيه وآيس كريم"],
  ["lamma", "Lamma", "Home kitchen", "مطبخ منزلي"],
  ["gamal-elraay", "Gamal Elraay", "Luxury furniture", "أثاث فاخر"],
  ["swedbevakning", "Swedbevakning", "Security, Sweden", "أمن، السويد"],
];

export const websites: WebsiteShot[] = rows.map(([slug, name, en, ar, url]) => ({
  slug,
  name,
  sector: { en, ar },
  url: url ?? `https://web.theplanetco.com/${slug}/`,
  shot: `${BP}/media/web/${slug}.webp`,
  long: `${BP}/media/web/${slug}-long.webp`,
}));
