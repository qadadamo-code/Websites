import type { Client, Testimonial } from "@/types";

/**
 * Real client logos supplied by Planet — /public/clients.
 *
 * `cover` points at a branded cover card supplied for that client
 * (/public/clients/covers). They arrive in batches, so most entries do not have
 * one yet; the profile page falls back to the logo card when it is absent.
 */
export const clients: Client[] = [
  { name: "Fly 29", logo: "/clients/fly29.png" },
  { name: "Wakeelak", logo: "/clients/wakeelak.png", cover: "/clients/covers/wakeelak.jpg" },
  { name: "Qidra", logo: "/clients/qidra.png", cover: "/clients/covers/qidra.jpg" },
  { name: "Al Zaytouna", logo: "/clients/alzaytouna.png", cover: "/clients/covers/zayrouna.jpg" },
  { name: "United Investment", logo: "/clients/unitedinvestment.png", cover: "/clients/covers/united.jpg" },
  { name: "GMS", logo: "/clients/gms.png", cover: "/clients/covers/gms.jpg" },
  { name: "Terhal", logo: "/clients/terhal.png", cover: "/clients/covers/terhal.jpg" },
  { name: "Mavi Realty", logo: "/clients/mavirealty.png", cover: "/clients/covers/mavi.jpg" },
  { name: "Uber Energy Drink", logo: "/clients/uber.png", cover: "/clients/covers/uber.jpg" },
  { name: "Al Ashi", logo: "/clients/alashi.png", cover: "/clients/covers/alashi.jpg" },
  { name: "Al Shawa", logo: "/clients/alshawa.png", cover: "/clients/covers/alshawwa.jpg" },
  { name: "Al Jamalla", logo: "/clients/aljamalla.png", cover: "/clients/covers/aljamalla.jpg" },
  {
    name: "Mohamed Adel",
    logo: "/clients/mo-adel.png",
    cover: "/clients/covers/mo-adel.jpg",
  },
  { name: "Belal Hanif", logo: "/clients/belalhanif.png", cover: "/clients/covers/hnaif.jpg" },
  { name: "Jagal", logo: "/clients/jagal.png", cover: "/clients/covers/jagal.jpg" },
  { name: "Lorya", logo: "/clients/lorya.png", cover: "/clients/covers/lorya.jpg" },
  { name: "Tadawa", logo: "/clients/tadawa.png", cover: "/clients/covers/tadawa.jpg" },
  { name: "Value", logo: "/clients/value.png", cover: "/clients/covers/value.jpg" },
  { name: "Westeros", logo: "/clients/westeros.png", cover: "/clients/covers/westeros.jpg" },
  /*
   * Both were already carrying galleries under /public/work but had no entry
   * here, so nothing on the site linked to them. Their logo files are the
   * lockup cropped from the cover Planet supplied — the same opaque-background
   * form the other logo files take (gms.png is yellow on black), and the
   * filenames match the existing `work-images` keys so the galleries join up.
   */
  {
    name: "Best One",
    logo: "/clients/best-one.png",
    cover: "/clients/covers/bestone.jpg",
  },
  {
    name: "SehaPracto",
    logo: "/clients/seha-practo.png",
    cover: "/clients/covers/seha.jpg",
  },
  {
    /* Gallery was already on disk under `implant-gate`; the logo file is the
       lockup cropped from the supplied cover, so the filename joins it up. */
    name: "Implant Gate",
    logo: "/clients/implant-gate.png",
    cover: "/clients/covers/implant-gate.jpg",
  },
  {
    /* No work supplied for this account yet, so the profile says so rather than
       showing anything invented. The logo file is the "B" monogram lifted from
       the cover — Planet has not supplied a standalone logo, and because the
       cover takes priority everywhere the mark is never actually drawn. Replace
       it when the real file arrives. */
    name: "Bossco",
    logo: "/clients/bossco.png",
    cover: "/clients/covers/bossco.jpg",
  },
  /*
   * Added 2026-12-05 from the client folders Planet keeps on Drive (past and
   * current clients). Logo only for now: no cover or case study supplied yet.
   */
  { name: "Sunlight", logo: "/clients/sunlight.png" },
  { name: "HCSB", logo: "/clients/hcsb.png" },
  { name: "Topaz", logo: "/clients/topaz.png" },
  { name: "Platfarm", logo: "/clients/platfarm.png" },
  { name: "Busla", logo: "/clients/busla.png" },
  { name: "Tulip Online", logo: "/clients/tulip-online.png" },
  { name: "Reesha", logo: "/clients/reesha.png" },
  { name: "Healthy Choice", logo: "/clients/healthy-choice.png" },
  { name: "Graphic in Motion", logo: "/clients/graphic-in-motion.png" },
  { name: "Gaza Sky Geeks", logo: "/clients/gaza-sky-geeks.png" },
  { name: "Tabliyya", logo: "/clients/tablia.png" },
  { name: "IPP", logo: "/clients/ipp.png" },
  { name: "Palesta", logo: "/clients/palesta.png" },
  { name: "NEXA", logo: "/clients/nexa.png" },
  { name: "ROCAB", logo: "/clients/rocab.png" },
  { name: "Dive Art Oman", logo: "/clients/dive-art-oman.png" },
  { name: "Palestine Drinks", logo: "/clients/palestine-drinks.png" },
];

/**
 * Testimonials.
 * All are currently illustrative and flagged — replace with signed-off quotes
 * and set `isPlaceholder: false` to remove the visible marker.
 */
export const testimonials: Testimonial[] = [
  {
    quote:
      "They stopped asking us what to post and started asking who we were selling to. The plan got simpler and the numbers moved.",
    author: "Marketing Lead",
    role: "Marketing Lead",
    company: "Fly 29",
    isPlaceholder: true,
  },
  {
    quote:
      "We had been explaining our service. Planet explained the situation the client was in. That was the whole difference.",
    author: "Founder",
    role: "Founder",
    company: "Wakeelak",
    isPlaceholder: true,
  },
  {
    quote:
      "The Arabic version is not a translation of the site. It is the site. That difference mattered more than we expected.",
    author: "Head of Communications",
    role: "Head of Communications",
    company: "United Investment",
    isPlaceholder: true,
  },
  {
    quote:
      "Most agencies sent us mood boards. Planet sent us a clear direction and the reasons behind it. We argued about it, then we agreed.",
    author: "Managing Director",
    role: "Managing Director",
    company: "GMS",
    isPlaceholder: true,
  },
  {
    quote:
      "They understood the heritage without turning it into decoration. That is harder than it sounds.",
    author: "Operations Director",
    role: "Operations Director",
    company: "Qidra",
    isPlaceholder: true,
  },
];
