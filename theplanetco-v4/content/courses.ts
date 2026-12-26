/**
 * Course catalogue — EXAMPLES ONLY.
 *
 * The learning platform is in development and none of this is confirmed. Every
 * entry below is an illustrative placeholder so the preview has something real
 * to render; titles, descriptions, levels and durations are all editable and
 * expected to change.
 *
 * Deliberately absent, because Planet has not supplied them and inventing them
 * would misrepresent the offer:
 *   · prices and payment plans
 *   · launch or enrolment dates
 *   · instructor names and credentials
 *   · certifications, accreditation or partner bodies
 *   · lesson counts and syllabus detail
 *
 * Add, remove or reorder freely — the preview grid and the interest form both
 * read from this file and need no structural change.
 */

export type CourseCategory =
  | "Marketing"
  | "Graphic Design"
  | "Motion Graphics"
  | "Video Editing";

export type CourseLevel = "Beginner" | "Intermediate" | "Advanced";

/** Only `coming-soon` is in use today; the others exist for when it launches. */
export type CourseStatus = "coming-soon" | "in-development" | "open";

export interface Course {
  slug: string;
  title: string;
  category: CourseCategory;
  /** Two lines at most — this is a card, not a syllabus. */
  description: string;
  level: CourseLevel;
  /** Indicative only, e.g. "6 weeks". Not a commitment. */
  duration: string;
  status: CourseStatus;
  /**
   * Cover image. Points at Planet's own campaign work rather than stock —
   * replace with real course artwork once it exists.
   */
  image?: string;
}

export const courseCategories: CourseCategory[] = [
  "Marketing",
  "Graphic Design",
  "Motion Graphics",
  "Video Editing",
];

export const courses: Course[] = [
  {
    slug: "digital-marketing-fundamentals",
    title: "Digital Marketing Fundamentals",
    category: "Marketing",
    description:
      "How search, social media, paid adverts and email fit together, and how to work out which one your business actually needs.",
    level: "Beginner",
    duration: "6 weeks",
    status: "coming-soon",
    image: "/work/planet/01.jpg",
  },
  {
    slug: "social-media-content-strategy",
    title: "Social Media Content Strategy",
    category: "Marketing",
    description:
      "How to plan what you post and why, so your pages keep working past the third month instead of running out of ideas.",
    level: "Intermediate",
    duration: "5 weeks",
    status: "coming-soon",
    image: "/work/planet/03.jpg",
  },
  {
    slug: "graphic-design-essentials",
    title: "Graphic Design Essentials",
    category: "Graphic Design",
    description:
      "Fonts, colour, layout and what to make most important on a page — the decisions that make a design look considered rather than assembled.",
    level: "Beginner",
    duration: "8 weeks",
    status: "coming-soon",
    image: "/work/planet/05.jpg",
  },
  {
    slug: "branding-visual-identity",
    title: "Branding and Visual Identity",
    category: "Graphic Design",
    description:
      "Turning what a brand stands for into a complete look: logo, colours, fonts and a guide a team can actually follow.",
    level: "Intermediate",
    duration: "7 weeks",
    status: "coming-soon",
    image: "/work/planet/07.jpg",
  },
  {
    slug: "introduction-to-motion-graphics",
    title: "Introduction to Motion Graphics",
    category: "Motion Graphics",
    description:
      "Making things move so they feel natural rather than mechanical, and animating a logo without breaking it.",
    level: "Beginner",
    duration: "6 weeks",
    status: "coming-soon",
    image: "/work/planet/09.jpg",
  },
  {
    slug: "video-editing-fundamentals",
    title: "Video Editing Fundamentals",
    category: "Video Editing",
    description:
      "Editing for pace and meaning, then colour and finishing — including the short versions a campaign runs on.",
    level: "Beginner",
    duration: "6 weeks",
    status: "coming-soon",
    image: "/work/planet/11.jpg",
  },
];

/**
 * Capabilities planned for the learning platform.
 *
 * Presented as intent, not as shipped features — the site has no learning
 * backend today.
 */
export const platformPlans: { title: string; description: string }[] = [
  {
    title: "Video lessons",
    description: "Short, practical lessons built around a real job rather than a lecture.",
  },
  {
    title: "Student accounts",
    description: "Save progress, return where you left off, and keep your working files.",
  },
  {
    title: "Progress and assessment",
    description: "See how far you have got, with exercises and a check at the end of each section.",
  },
  {
    title: "Downloadable resources",
    description: "Templates, source files and checklists you keep after the course.",
  },
];

export const getCourse = (slug: string) =>
  courses.find((course) => course.slug === slug);
