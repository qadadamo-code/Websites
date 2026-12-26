/**
 * The tables that hold website content, in dependency order.
 *
 * Export and restore both walk this list — restoring in order so a row's
 * parent always exists first, and exporting in the same order so the file
 * reads in the order it will be loaded.
 *
 * Three tables are deliberately absent:
 *
 *   · `User`          — password hashes. The owner is created after deployment.
 *   · `LoginAttempt`  — rate-limiting state, meaningless elsewhere.
 *   · `AuditEntry`    — who edited what, and it points at user ids.
 *
 * That is what makes the export safe to hand to someone else.
 */
export const CONTENT_TABLES = [
  "mediaAsset",
  "seo",
  "client",
  "service",
  "project",
  "projectImage",
  "projectResult",
  "projectService",
  "testimonial",
  "post",
  "job",
  "teamMember",
  "showreelClip",
  "page",
  "pageSection",
  "siteSettings",
  "socialLink",
  "office",
  "navLink",
] as const;

export type ContentTable = (typeof CONTENT_TABLES)[number];
