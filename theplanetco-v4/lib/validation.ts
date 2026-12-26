import { z } from "zod";

/** Shared between client validation and the API routes. */

export const projectEnquirySchema = z.object({
  // Step 1 — who
  name: z.string().min(2, "Tell us your name."),
  company: z.string().min(1, "Company or organisation is required."),
  email: z.string().email("Enter a valid email address."),
  phone: z.string().min(6, "Enter a contactable phone number."),
  location: z.string().min(2, "Where are you based?"),

  // Step 2 — what
  services: z.array(z.string()).min(1, "Pick at least one discipline."),
  description: z.string().min(30, "A little more detail helps — 30 characters minimum."),
  goals: z.string().min(10, "What would success look like?"),

  // Step 3 — how
  budget: z.string().min(1, "Choose a budget range."),
  timeline: z.string().min(1, "Choose a timeline."),
  referral: z.string().optional(),
  consent: z
    .boolean()
    .refine((v) => v === true, "Please confirm before sending."),

  /** Honeypot — must stay empty. Bots fill it in. */
  website: z.string().max(0).optional(),
});

export type ProjectEnquiry = z.infer<typeof projectEnquirySchema>;

export const contactSchema = z.object({
  name: z.string().min(2, "Tell us your name."),
  email: z.string().email("Enter a valid email address."),
  company: z.string().optional(),
  subject: z.string().min(1, "Choose a subject."),
  message: z.string().min(20, "A little more detail helps — 20 characters minimum."),
  consent: z.boolean().refine((v) => v === true, "Please confirm before sending."),
  website: z.string().max(0).optional(),
});

export type ContactEnquiry = z.infer<typeof contactSchema>;

export const applicationSchema = z.object({
  name: z.string().min(2, "Tell us your name."),
  email: z.string().email("Enter a valid email address."),
  phone: z.string().min(6, "Enter a contactable phone number."),
  role: z.string().min(1, "Which role are you applying for?"),
  portfolio: z
    .string()
    .url("Enter a full URL, including https://")
    .or(z.literal("")),
  message: z.string().min(20, "Tell us a little about yourself — 20 characters minimum."),
  consent: z.boolean().refine((v) => v === true, "Please confirm before sending."),
  website: z.string().max(0).optional(),
});

export type Application = z.infer<typeof applicationSchema>;

export const newsletterSchema = z.object({
  email: z.string().email("Enter a valid email address."),
});

/* ---------------------------------------------------------------------------
   New service enquiries — courses, CRM demo, chatbot lead capture.
   -------------------------------------------------------------------------- */

export const courseInterestSchema = z.object({
  name: z.string().min(2, "Tell us your name."),
  email: z.string().email("Enter a valid email address."),
  subjects: z.array(z.string()).min(1, "Pick at least one subject."),
  consent: z.boolean().refine((v) => v === true, "Please confirm before sending."),
  website: z.string().max(0).optional(),
});

export type CourseInterest = z.infer<typeof courseInterestSchema>;

export const crmDemoSchema = z.object({
  name: z.string().min(2, "Tell us your name."),
  company: z.string().min(1, "Company or organisation is required."),
  email: z.string().email("Enter a valid email address."),
  phone: z.string().min(6, "Enter a contactable phone number."),
  teamSize: z.string().min(1, "Roughly how many people sell?"),
  message: z.string().optional(),
  consent: z.boolean().refine((v) => v === true, "Please confirm before sending."),
  website: z.string().max(0).optional(),
});

export type CrmDemo = z.infer<typeof crmDemoSchema>;

export const chatLeadSchema = z.object({
  name: z.string().min(2, "Tell us your name."),
  email: z.string().email("Enter a valid email address."),
  phone: z.string().optional(),
  company: z.string().optional(),
  enquiry: z.string().min(5, "A line about what you need helps."),
  /** Transcript so the team has the conversation that produced the lead. */
  transcript: z.string().optional(),
});

export type ChatLead = z.infer<typeof chatLeadSchema>;

export const chatRequestSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(2000),
      }),
    )
    .max(50),
});
