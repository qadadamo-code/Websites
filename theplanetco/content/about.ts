import type { ProcessStep, StatItem, TeamMember, ValueItem } from "@/types";

export const about = {
  eyebrow: "About — Planet",
  headline: "We help brands get noticed — and remembered.",
  personalityLine: "attention has to be earned",

  story: [
    "Planet began as a small group of designers, writers and marketers who kept working together on the same kind of job. They were the ones where the client knew something was wrong, but not exactly what. Instead of carrying on separately, we built a studio for that work.",
    "We are a creative marketing agency in New Cairo, working with companies across Egypt and the region. We cover nine areas in-house: strategy, branding, social media, campaigns, video, websites, apps and software, paid ads and marketing consulting. One team, one plan, and one person you can call.",
    "We work with hospitals and clinics, charities, financial companies, restaurants and hotels. Their customers are choosing who to trust, so we would rather prove something than shout about it.",
  ],

  mission:
    "To make marketing that connects with people before it sells to them — and holds their attention long enough to matter.",

  vision:
    "A region where the most creative work is also the most carefully made, and where brands from Cairo can stand beside the best anywhere in the world.",

  philosophy: [
    "Planning and making are the same job. A plan nobody can carry out is just a document, and beautiful work with no plan behind it is only decoration. We do both, or neither.",
    "We work in the open. You see our thinking as it develops, including the ideas we end up dropping. It makes the work better, and it means no surprises later.",
  ],
} as const;

export const values: ValueItem[] = [
  {
    title: "Precise",
    description:
      "Every decision has a reason we can explain to you. Being careful is not the same as being cold — it is respect for your customers' time and your money.",
  },
  {
    title: "Magnetic",
    description:
      "We would rather draw people in than interrupt them. Adverts that shout get ignored. Work that people actually want to look at lasts much longer.",
  },
  {
    title: "At home in Arabic and English",
    description:
      "We write in both languages from the start, so the Arabic sounds natural instead of translated at the last minute. We are based in Cairo and know the region.",
  },
  {
    title: "Quietly playful",
    description:
      "Serious work does not have to be dull. We keep a light touch in the small details, and leave it out where it would not belong.",
  },
  {
    title: "Proof over promise",
    description:
      "If we claim something, we show the number or the example behind it. If we cannot back it up, we leave it out and tell you why.",
  },
  {
    title: "Built to hand over",
    description:
      "We build things your team can run without us: guides you can follow, websites you can edit and plans you can carry out. We do not want you dependent on us.",
  },
];

/** Figures confirmed by Planet — no longer placeholders. */
export const stats: StatItem[] = [
  { value: "370+", label: "Brands we have worked with", isPlaceholder: false },
  { value: "9", label: "Services, all in-house", isPlaceholder: false },
  { value: "7", label: "Languages we work in", isPlaceholder: false },
  { value: "24", label: "Industries served", isPlaceholder: false },
];

/**
 * The confirmed brand count, used wherever the site claims a total.
 *
 * Kept separate from `clients.length`, which only counts the logos supplied for
 * the wall (20). Deriving the claim from that array understated it by an order
 * of magnitude once the real figure arrived.
 */
export const brandCount = "370+";

export const processSteps: ProcessStep[] = [
  {
    index: "01",
    title: "Brief",
    description:
      "We meet properly before we quote. We ask what the business needs, what you have already tried, and what a good result would look like in numbers.",
  },
  {
    index: "02",
    title: "Research",
    description:
      "We look at your market, your competitors, your customers and your own figures. We come back with a recommendation, not a summary of what you already told us.",
  },
  {
    index: "03",
    title: "Concept",
    description:
      "We bring one clear idea and explain why. Not three options to pick from — our recommendation, the reasoning, and what we ruled out.",
  },
  {
    index: "04",
    title: "Execution",
    description:
      "Design, writing, filming and building — with agreed points along the way where you see progress. You will not go weeks without hearing from us.",
  },
  {
    index: "05",
    title: "Launch",
    description:
      "We hand everything over and train your team to use it. Guides, original files and logins — all of it yours to keep.",
  },
  {
    index: "06",
    title: "Measure",
    description:
      "What worked, what did not, and what we change next. We report against the goals we agreed at the start, not whichever numbers happen to look good.",
  },
];

/**
 * Team.
 *
 * Exported from Planet's own HR system (names, roles, departments, portraits).
 * The English spellings are the ones the system records — they are the source
 * of truth, not a transliteration choice made here.
 *
 * No `log` is set: the export carries roles, not biographies, and writing one
 * for a named colleague would be putting words in their mouth. The card omits
 * the line when it is absent, and falls back to an initials monogram for the
 * one member with no portrait on file.
 */
export const team: TeamMember[] = [
  { name: "Mohammed Qadada", role: "CEO & Founder", department: "Management", photo: "/team/mohammed-qadada.jpg" },
  { name: "Tareq Nasr", role: "Chief Operating Officer (COO)", department: "Management", photo: "/team/tareq-nasr.jpg" },
  { name: "Aya Alashi", role: "Head of Accounts & Team Management", department: "Management", photo: "/team/aya-alashi.jpg" },
  { name: "Yomna Fathi", role: "Art Director", department: "Graphic Design", photo: "/team/yomna-fathi.jpg" },
  { name: "Noreen Nabil", role: "Account Manager", department: "Account Management", photo: "/team/noreen-nabil.jpg" },
  { name: "Dima Abdel Aal", role: "Trainee Account Manager", department: "Internship", photo: "/team/dima-abdel-aal.jpg" },
  { name: "Bassant Ahmed", role: "Senior Graphic Designer", department: "Graphic Design", photo: "/team/bassant-ahmed.jpg" },
  { name: "Mustafa Hamdy", role: "Senior Graphic Designer", department: "Graphic Design", photo: "/team/mustafa-hamdy.jpg" },
  { name: "Youstina Kamel", role: "Mid-Level Graphic Designer", department: "Graphic Design", photo: "/team/youstina-kamel.jpg" },
  { name: "Mohammed Anan", role: "Junior Graphic Designer", department: "Graphic Design", photo: "/team/mohammed-anan.jpg" },
  { name: "Dana Qadada", role: "AI Visual Production Trainee", department: "Graphic Design", photo: "/team/dana-qadada.jpg" },
  { name: "Ahmed Qadada", role: "Motion Graphics Lead & Video Editor", department: "Motion Graphics", photo: "/team/ahmed-qadada.jpg" },
  { name: "Ibrahem Mahmoud", role: "Video Editor", department: "Video Editing", photo: "/team/ibrahem-mahmoud.jpg" },
  { name: "Mohammed Maged", role: "Video Editor", department: "Video Editing", photo: "/team/mohammed-maged.jpg" },
  { name: "Amira Qadada", role: "Trainee Video Editor", department: "Video Editing", photo: "/team/amira-qadada.jpg" },
  { name: "Ibrahim Nasr", role: "Photographer & Videographer", department: "Photography", photo: "/team/ibrahim-nasr.jpg" },
  { name: "Hassan Fathi", role: "Assistant Photographer", department: "Photography", photo: "/team/hassan-fathi.jpg" },
  { name: "Jumana Shaheen", role: "Content Creator", department: "Content", photo: "/team/jumana-shaheen.jpg" },
  { name: "Yara Ameen", role: "Content Creator", department: "Content", photo: "/team/yara-ameen.jpg" },
  { name: "Youstina Nassef", role: "Content Creator", department: "Content", photo: "/team/youstina-nassef.jpg" },
  { name: "Shahinda Hamed", role: "Publishing & Scheduling Specialist", department: "Moderation", photo: "/team/shahinda-hamed.jpg" },
  { name: "Bassel Mutair", role: "Finance, Collections & Logistics Manager", department: "Finance", photo: "/team/bassel-mutair.jpg" },
  { name: "Mohammed Adel", role: "Finance", department: "Finance" },
  { name: "Aya Arabi", role: "Office Support", department: "Administration", photo: "/team/aya-arabi.jpg" },
];

export const whyPlanet: ValueItem[] = [
  {
    title: "One team, not a relay",
    description:
      "Planning, design, video and advertising all sit in the same room. Nothing gets lost being passed between agencies, because there is only one.",
  },
  {
    title: "Arabic from the start, not translated later",
    description:
      "We write for Arabic and English from the first draft, so neither reads like a translation. Arabic type is properly designed, not left to whatever font the software picks.",
  },
  {
    title: "You keep the system",
    description:
      "Brand guides, original files, website logins and training. Everything we build is meant for your team to run once we hand it over.",
  },
  {
    title: "We say no",
    description:
      "To work we would not do well, to ideas that would waste your budget, and to anything neither of us would be proud of in a year.",
  },
];
