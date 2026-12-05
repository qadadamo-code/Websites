/**
 * Sales CRM — product content.
 *
 * NOTE: no pricing, tiers, seat counts or contract terms appear here. Planet
 * has not supplied them, so the page runs a "request a demo" flow instead.
 * Add a `plans` export here when commercial terms are decided; the page will
 * need a pricing block added to render it.
 */

export interface CrmCapability {
  index: string;
  title: string;
  description: string;
}

export interface CrmGroup {
  title: string;
  capabilities: CrmCapability[];
}

export const crm = {
  eyebrow: "Sales CRM",
  headline: "See exactly where every sale has got to.",
  intro:
    "Software that keeps your customers, enquiries and sales in one place, for teams that have outgrown a spreadsheet. Buy it as it is, or have it adjusted to the way your team already works.",
  /** Shown on the page so buyers know what they are being offered. */
  availability:
    "Available to buy outright, as a monthly subscription, or built specially for your team. We quote each company separately, so there is no published price list.",
} as const;

export const crmGroups: CrmGroup[] = [
  {
    title: "Customers and open sales",
    capabilities: [
      {
        index: "01",
        title: "Customer and lead management",
        description:
          "One page for each company and person, with everything attached to it. No more searching through inboxes.",
      },
      {
        index: "02",
        title: "Track every open sale",
        description:
          "See every sale still in progress, what it is worth and how long it has been open — on one screen instead of a spreadsheet per salesperson.",
      },
      {
        index: "03",
        title: "Stages that match how you sell",
        description:
          "Name the steps of a sale after the way your team actually works, rather than accepting a standard set.",
      },
      {
        index: "04",
        title: "Know which enquiries are worth chasing",
        description:
          "Mark how serious each enquiry is, so nobody wastes time on a dead one or forgets a live one.",
      },
    ],
  },
  {
    title: "Working the deal",
    capabilities: [
      {
        index: "05",
        title: "Tasks and follow-up reminders",
        description:
          "Every next step has a person and a date against it. A forgotten follow-up is usually a lost sale.",
      },
      {
        index: "06",
        title: "Every conversation in one place",
        description:
          "Calls, emails and notes saved against the customer, so anyone taking over has the full story.",
      },
      {
        index: "07",
        title: "Routine steps handled for you",
        description:
          "Repetitive steps — passing an enquiry to the right person, moving it along, sending reminders — happen automatically.",
      },
      {
        index: "08",
        title: "See how the team is doing",
        description:
          "Who is responsible for which customers and areas, and how much each person is handling.",
      },
    ],
  },
  {
    title: "Insight and control",
    capabilities: [
      {
        index: "09",
        title: "Reports on what is working",
        description:
          "See how many enquiries turn into sales, where they came from and who closed them.",
      },
      {
        index: "10",
        title: "A screen for each role",
        description:
          "Everyone sees what they need: a salesperson's day, a manager's forecast, an owner's quarter.",
      },
      {
        index: "11",
        title: "Control who sees what",
        description:
          "Set what each person can see, so sensitive figures stay with the people who need them.",
      },
      {
        index: "12",
        title: "Your data stays yours",
        description:
          "Bring your existing records in, and take everything out again whenever you want. You are not locked in.",
      },
    ],
  },
];

/** Reasons a team typically moves off spreadsheets — used on the service page. */
export const crmOutcomes: { title: string; description: string }[] = [
  {
    title: "Fewer lost follow-ups",
    description:
      "Every lead has an owner and a next action with a date against it.",
  },
  {
    title: "Sales forecasts you can trust",
    description:
      "Forecasts based on what is actually recorded, rather than what people remember.",
  },
  {
    title: "Faster handovers",
    description:
      "The full history is on the record, so covering for someone or training a new starter does not begin from nothing.",
  },
];
