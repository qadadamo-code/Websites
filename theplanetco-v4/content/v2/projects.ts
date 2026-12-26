import { BP } from "@/lib/asset";
import type { Project, Discipline } from "./types";
import gallery from "./gallery.json";

const g = gallery as Record<string, string[]>;
const pics = (k: string) => (g[k] ?? []).map((n) => `${BP}/media/thumbs/${k}/${n}.webp`);

type Row = [slug: string, client: string, clientAr: string, logo: string, en: string, ar: string, locEn: string, locAr: string, d: Discipline[], sumEn: string, sumAr: string, extra?: Partial<Project>];

const rows: Row[] = [
  ["westeros", "Westeros", "ويستروس", "westeros", "Burger restaurant", "مطعم برجر", "Cairo, Egypt", "القاهرة، مصر", ["social", "film", "web", "systems"],
    "A full-stack partnership: social content, reels and launch films, a bilingual website with a live menu, and Westeros OS — the operations system the restaurant runs on.",
    "شراكة متكاملة: محتوى سوشيال، ريلز وأفلام إطلاق، موقع بلغتين بمنيو مباشر، وWesteros OS — نظام التشغيل اللي المطعم شغال عليه.", { featured: true, website: "https://web.theplanetco.com/westeros/", accent: "#E8B33A" }],
  ["uber-energy", "Uber Energy Drink", "أوبر إنرجي درينك", "uber", "Beverage brand", "مشروبات طاقة", "Egypt", "مصر", ["social", "film", "brand"],
    "Launch content for an energy drink: a bold visual language, lifestyle shoots and short-form video built to stop the scroll.",
    "محتوى إطلاق لمشروب طاقة: لغة بصرية جريئة، تصوير لايف ستايل، وفيديوهات قصيرة معمولة عشان توقف السكرول.", { featured: true, accent: "#E5262B" }],
  ["tadawa", "Tadawa", "تداوي", "tadawa", "Telemedicine app", "تطبيق رعاية صحية عن بُعد", "Egypt", "مصر", ["social", "brand"],
    "A trustworthy, human voice for a digital health app — explaining services clearly and building confidence in online care.",
    "صوت إنساني وموثوق لتطبيق صحة رقمي — بيشرح الخدمات بوضوح وبيبني الثقة في الرعاية أونلاين.", { featured: true, accent: "#2BB3A8" }],
  ["qidra", "Qidra", "قدرة", "qidra", "Palestinian cuisine", "مطبخ فلسطيني", "Cairo, Egypt", "القاهرة، مصر", ["social", "film"],
    "Heritage food made irresistible: dish-led art direction, ingredient stories and seasonal campaigns for a Palestinian kitchen.",
    "أكل تراثي بشكل لا يُقاوَم: إخراج فني يبدأ من الطبق، قصص المكونات، وحملات موسمية لمطبخ فلسطيني.", { featured: true, accent: "#C8892E" }],
  ["wakeelak", "Wakeelak", "وكيلك", "wakeelak", "Business & trademark services", "خدمات أعمال وعلامات تجارية", "Egypt & Gulf", "مصر والخليج", ["social", "systems", "brand"],
    "Social content that makes legal and corporate services easy to understand — and Wakeelak OS, the platform that manages their cases and clients.",
    "محتوى بيخلّي الخدمات القانونية وخدمات الشركات سهلة الفهم — وWakeelak OS، المنصة اللي بتدير قضاياهم وعملاءهم.", { featured: true, accent: "#D4A64A" }],
  ["gms", "GMS Säkerhet", "جي إم إس", "gms", "Security services", "خدمات أمن وحراسة", "Umeå, Sweden", "أوميو، السويد", ["social", "web"],
    "Swedish-language content and a bilingual website for a security company in northern Sweden.",
    "محتوى باللغة السويدية وموقع بلغتين لشركة أمن في شمال السويد.", { featured: true, website: "https://gmsakerhet.com", accent: "#F5C400" }],
  ["lorya", "Lorya Jewelry", "لوريا للمجوهرات", "lorya", "Fine jewellery", "مجوهرات", "Egypt", "مصر", ["social", "film"],
    "Quiet-luxury art direction for a jewellery label: macro product imagery, editorial layouts and restraint.",
    "إخراج فني بروح الفخامة الهادئة لعلامة مجوهرات: صور ماكرو للمنتج، تصميمات تحريرية، وبساطة محسوبة.", { featured: true, accent: "#C9A27E" }],
  ["mavi-realty", "Mavi Realty", "مافي العقارية", "mavirealty", "Real estate", "عقارات", "Istanbul, Türkiye", "إسطنبول، تركيا", ["social"],
    "Arabic-language real estate content for investors buying in Istanbul: projects, neighbourhoods and investment logic.",
    "محتوى عقاري بالعربي لمستثمرين بيشتروا في إسطنبول: المشاريع، الأحياء، ومنطق الاستثمار.", { featured: true, accent: "#3E7CB1" }],
  ["fly29", "Fly 29", "فلاي 29", "fly29", "Travel & tourism", "سياحة وسفر", "Egypt", "مصر", ["social"],
    "Destination-led content for a travel agency — packages, seasons and offers designed to convert.",
    "محتوى مبني على الوجهات لشركة سياحة — باقات ومواسم وعروض متصممة عشان تبيع.", {}],
  ["al-zaytouna", "Al Zaytouna Market", "الزيتونة ماركت", "alzaytouna", "Supermarket & retail", "سوبرماركت وتجزئة", "Beit Jala", "بيت جالا", ["social", "web"],
    "Weekly offers, product spotlights and seasonal campaigns for a neighbourhood supermarket, plus a smart online catalogue.",
    "عروض أسبوعية، إبراز منتجات، وحملات موسمية لسوبرماركت الحي، مع كتالوج أونلاين ذكي.", {}],
  ["al-jamalla", "Al Jamalla", "الجملة", "aljamalla", "Grill restaurant", "مطعم مشويات", "Cairo, Egypt", "القاهرة، مصر", ["social", "film"],
    "Appetite-first content and reels for a grill house, from daily specials to Eid campaigns.",
    "محتوى وريلز بتفتح النفس لمطعم مشويات، من عروض اليوم لحملات العيد.", {}],
  ["belal-hanif", "Belal Hanif", "بلال حنيف", "belalhanif", "Travel, visas & Umrah", "سياحة وتأشيرات وعمرة", "Gulf", "الخليج", ["social"],
    "Clear, deadline-driven content for visa, Umrah and travel services.",
    "محتوى واضح ومرتبط بالمواعيد لخدمات التأشيرات والعمرة والسفر.", {}],
  ["al-ashi", "Alashi", "العشي", "alashi", "Tailoring & textile care", "خياطة والعناية بالمنسوجات", "Sweden", "السويد", ["social", "web"],
    "Swedish-market content and web presence for a tailoring and repair business.",
    "محتوى وحضور رقمي للسوق السويدي لنشاط خياطة وإصلاح ملابس.", {}],
  ["value-dental", "Value Dental Clinic", "فاليو لطب الأسنان", "value", "Dental clinic", "عيادة أسنان", "Egypt", "مصر", ["social"],
    "Medical content with warmth: treatments explained, doctors introduced and offers presented responsibly.",
    "محتوى طبي بروح دافية: شرح العلاجات، تقديم الأطباء، وعرض العروض بمسؤولية.", {}],
  ["implant-gate", "Implant Gate", "إمبلانت جيت", "implant-gate", "Dental implants", "زراعة أسنان", "Egypt", "مصر", ["social"],
    "Social presence for a specialist implant centre, balancing clinical credibility with approachable design.",
    "حضور سوشيال لمركز متخصص في زراعة الأسنان، بيوازن بين المصداقية الطبية والتصميم القريب من الناس.", {}],
  ["seha-practo", "Seha Practo", "صحة براكتو", "seha-practo", "Healthcare", "رعاية صحية", "Egypt", "مصر", ["social"],
    "Health-awareness content and service campaigns for a medical provider.",
    "محتوى توعية صحية وحملات خدمات لمقدّم رعاية طبية.", {}],
  ["jagal", "Jagal", "جاجال", "jagal", "Men's accessories", "إكسسوارات رجالي", "Egypt", "مصر", ["social", "film"],
    "Product-hero visuals for a leather and accessories brand.",
    "صور بتخلي المنتج هو البطل لعلامة جلود وإكسسوارات.", {}],
  ["best-one", "Best One", "بست وان", "best-one", "Mobile tyre service", "خدمة إطارات متنقلة", "Egypt", "مصر", ["social"],
    "Service-led content for an on-site tyre business, built around speed and convenience.",
    "محتوى مبني على الخدمة لنشاط إطارات متنقل، بيركّز على السرعة والراحة.", {}],
  ["8one", "8one", "إيت وان", "8one", "Burgers & fries", "برجر وبطاطس", "Egypt", "مصر", ["social"],
    "Playful, appetite-driven social content for a fast-casual burger brand.",
    "محتوى سوشيال مرح وبيفتح النفس لعلامة برجر سريعة.", {}],
  ["mohamed-adel", "Mohamed Adel", "محمد عادل", "mo-adel", "Business consultant", "مستشار أعمال", "Egypt", "مصر", ["social", "brand"],
    "A personal brand for a business consultant: identity, thought-leadership content and a consistent voice.",
    "براند شخصي لمستشار أعمال: هوية، محتوى ريادة فكرية، وصوت ثابت.", {}],
];

export const projects: Project[] = rows.map(([slug, client, clientAr, logo, en, ar, locEn, locAr, d, sumEn, sumAr, extra]) => {
  const key = logo === "uber" ? "uber" : logo;
  const gal = pics(key);
  return {
    slug,
    client,
    clientAr,
    logo: `${BP}/media/logos/${logo}.png`,
    industry: { en, ar },
    location: { en: locEn, ar: locAr },
    disciplines: d,
    summary: { en: sumEn, ar: sumAr },
    cover: gal[0] ?? "",
    gallery: gal,
    featured: false,
    ...extra,
  };
});
