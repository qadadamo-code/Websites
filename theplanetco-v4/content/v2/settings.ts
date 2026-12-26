import { BP } from "@/lib/asset";
import type { L } from "./types";

/** Global, single-value content. Editable from Admin → Site settings. */
export const defaultSettings = {
  heroEyebrow: { en: "Planet Creative Marketing — Cairo · Gulf · Europe", ar: "بلانيت كرييتيف ماركتينج — القاهرة · الخليج · أوروبا" } as L,
  heroTitle: { en: "Marketing that thinks like a business.", ar: "تسويق بيفكّر بعقلية البزنس." } as L,
  heroLead: {
    en: "Strategy, creative, film, websites, apps and ERP systems — one senior team, one plan, measurable progress.",
    ar: "استراتيجية، إبداع، فيديو، مواقع، تطبيقات وأنظمة ERP — فريق واحد، خطة واحدة، وتقدّم تقدر تقيسه.",
  } as L,
  heroWords: { en: "Brands\nPlatforms\nSystems\nGrowth", ar: "علامات\nمنصّات\nأنظمة\nنمو" } as L,
  stats: {
    en: "370+|brands served\n24|industries\n17|in-house specialists\n3|ERP platforms built",
    ar: "+370|علامة تجارية\n24|قطاع\n17|متخصص داخلي\n3|أنظمة ERP مبنية",
  } as L,
  manifesto: {
    en: "Big companies don't need more posts. They need a partner who understands the business, builds the systems behind it, and tells the story in front of it.",
    ar: "الشركات الكبيرة مش محتاجة بوستات أكتر. محتاجة شريك فاهم البزنس، بيبني الأنظمة اللي وراه، وبيحكي القصة اللي قدامه.",
  } as L,
  ctaTitle: { en: "Let's build what's next.", ar: "يلا نبني اللي جاي." } as L,
  ctaLead: {
    en: "Tell us where you want the business to be in twelve months. We'll come back with a plan.",
    ar: "قولنا عايز شغلك يكون فين بعد 12 شهر، وإحنا هنرجعلك بخطة.",
  } as L,
  email: "info@theplanetco.com",
  phone: "+20 120 310 1104",
  whatsapp: "201203101104",
  address: { en: "New Cairo, Egypt", ar: "القاهرة الجديدة، مصر" } as L,
  hours: { en: "Sunday – Thursday, 10:00 – 18:00 (Cairo)", ar: "الأحد – الخميس، 10:00 – 18:00 (بتوقيت القاهرة)" } as L,
  instagram: "https://instagram.com/planet4cm",
  linkedin: "https://linkedin.com/company/planet4cm",
  facebook: "https://facebook.com/planet4cm",
  youtube: "https://youtube.com/@planet4cm",
  showreel: BP + "/media/reel/showreel.mp4",
  showreelPoster: BP + "/media/reel/showreel.jpg",
  seoTitle: { en: "Planet Creative Marketing — Brands, platforms & systems", ar: "بلانيت كرييتيف ماركتينج — علامات، منصّات وأنظمة" } as L,
  seoDescription: {
    en: "Planet Creative Marketing is a Cairo-based growth partner: brand strategy, identity, social media, film, websites, apps and custom ERP systems for companies across Egypt, the Gulf and Europe.",
    ar: "بلانيت كرييتيف ماركتينج شريك نمو من القاهرة: استراتيجية العلامة، الهوية، السوشيال ميديا، الفيديو، المواقع، التطبيقات وأنظمة ERP مخصصة لشركات في مصر والخليج وأوروبا.",
  } as L,
};

export type Settings = typeof defaultSettings;
