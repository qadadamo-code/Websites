import type { Vacancy, ValueItem } from "@/types";

export const careers = {
  eyebrow: "Careers",
  headline: "We are hiring.",
  intro:
    "Planet is a small studio doing work that bigger agencies would split across three departments. You get more responsibility, a wider range of work, and less waiting for permission. The standard is high and the feedback is direct.",
  culture: [
    "We work from the New Cairo studio four days a week, and from home on Sundays. Our main hours overlap so we can review work together in person; you arrange the rest of your day.",
    "Work gets discussed, not just signed off. Everyone presents their own ideas, including the most junior people, and everyone is expected to explain them. Being senior means more responsibility, not more airtime.",
    "We protect your focus. Meetings are grouped together, messages do not need an instant reply, and nobody is expected to answer anything after hours.",
  ],
} as const;

export const benefits: ValueItem[] = [
  {
    title: "Ownership from day one",
    description:
      "You present your own work to clients. Nobody else takes your idea into the room.",
  },
  {
    title: "Learning budget",
    description:
      "An annual allowance for courses, conferences, books and software, plus the time to actually use it.",
  },
  {
    title: "Four days in studio",
    description:
      "Sundays remote, the rest together. Craft transfers faster in a room, and we would rather not pretend otherwise.",
  },
  {
    title: "Real equipment",
    description:
      "Up-to-date computers, properly licensed software, and camera equipment you can borrow for your own projects.",
  },
  {
    title: "Bilingual practice",
    description:
      "You will write, design and present in Arabic and English. If you are strong in only one, we will help you build the other.",
  },
  {
    title: "Protected leave",
    description:
      "Holiday that you actually take, public holidays off, and someone covering your work so you do not return to a crisis.",
  },
];

export const vacancies: Vacancy[] = [
  {
    slug: "senior-designer",
    title: "Senior Designer",
    type: "Full-time",
    location: "New Cairo — Studio",
    discipline: "Creative",
    summary:
      "Take branding and campaign work from first idea to final files. You will lead projects and guide one or two designers.",
    responsibilities: [
      "Lead the visual ideas for branding and campaign projects",
      "Build brand guides that clients can follow themselves",
      "Present work to clients and explain the thinking behind it",
      "Keep the quality standard high across everything we make",
      "Mentor junior designers through critique",
    ],
    requirements: [
      "5+ years in an agency or studio environment",
      "A portfolio showing complete brand systems, not only single pieces",
      "Confident with Arabic and English typography",
      "Comfortable presenting, and being disagreed with",
      "Knows how to prepare files for print and production",
    ],
  },
  {
    slug: "content-strategist",
    title: "Content Strategist",
    type: "Full-time",
    location: "New Cairo — Studio",
    discipline: "Strategy",
    summary:
      "Plan what our clients post and why, across healthcare, finance and hospitality. Write and edit in both Arabic and English.",
    responsibilities: [
      "Decide what each brand should talk about, and why",
      "Write both long and short pieces in Arabic and English",
      "Run the monthly posting calendar for several clients",
      "Turn last month's results into next month's plan",
      "Give designers and video editors clear instructions",
    ],
    requirements: [
      "3+ years in content strategy or editorial",
      "Native-level Arabic writing and strong English",
      "Examples of work that changed a result, not just filled a feed",
      "Comfortable reading analytics tools",
    ],
  },
  {
    slug: "motion-designer",
    title: "Motion Designer",
    type: "Full-time",
    location: "New Cairo — Studio",
    discipline: "Motion",
    summary:
      "Animate brand designs, edit brand films, and build the libraries of short clips that keep campaigns running all year.",
    responsibilities: [
      "Animate logos, brand elements and website motion",
      "Edit and colour-correct brand films and their short versions",
      "Build subtitle and on-screen caption styles in both languages",
      "Keep animation consistent across every client",
    ],
    requirements: [
      "3+ years in motion design",
      "After Effects and Premiere to a professional standard",
      "A showreel with real client work, not only personal experiments",
      "Helpful to have: Cinema 4D or Blender, and colour grading experience",
    ],
  },
  {
    slug: "performance-marketing-specialist",
    title: "Performance Marketing Specialist",
    type: "Full-time",
    location: "New Cairo — Hybrid",
    discipline: "Media",
    summary:
      "Plan, run and improve paid advertising on Facebook, Instagram, Google and TikTok — and tell clients honestly what the results show.",
    responsibilities: [
      "Set up and manage advertising campaigns",
      "Plan tests to find which adverts work best",
      "Set up tracking so we can see which ads led to sales",
      "Present the monthly results to clients",
    ],
    requirements: [
      "3+ years managing advertising budgets",
      "Meta and Google Ads certification, or equivalent proof",
      "Strong with analytics tools and spreadsheets",
      "Willing to recommend spending less when that is the right answer",
    ],
  },
  {
    slug: "design-internship",
    title: "Design Internship",
    type: "Internship",
    location: "New Cairo — Studio",
    discipline: "Creative",
    summary:
      "A paid six-month internship with real client work, weekly feedback sessions, and a mentor from day one. Two places each intake.",
    responsibilities: [
      "Help on live branding and campaign projects",
      "Resize and adapt designs for social media and campaigns",
      "Present your own work in the weekly feedback session",
      "Keep files and image libraries organised",
    ],
    requirements: [
      "A portfolio showing potential and curiosity",
      "Working knowledge of Figma and Adobe CC",
      "Arabic and English",
      "Available four days a week for six months",
    ],
  },
  {
    slug: "freelance-network",
    title: "Freelance Talent Network",
    type: "Freelance",
    location: "Remote — Region",
    discipline: "All",
    summary:
      "A list of trusted freelancers we call when we are busy or need a specialist: illustrators, editors, photographers, developers, translators and voice artists.",
    responsibilities: [
      "Take on project work and deliver it on the agreed date",
      "Follow Planet's brand guides and file standards",
      "Tell us honestly and early when you are not available",
    ],
    requirements: [
      "A portfolio in your discipline",
      "Reliable delivery on agreed dates",
      "Comfortable working within an existing brand guide",
    ],
  },
];

export const getVacancy = (slug: string) => vacancies.find((v) => v.slug === slug);
