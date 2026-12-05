import { site } from "@/content/site";

/**
 * Chatbot knowledge base.
 *
 * Every answer below is drawn from content that already exists on this site —
 * services, courses, contact details. Nothing about pricing, timelines,
 * headcount or guarantees is stated, because Planet has not supplied it and a
 * chatbot inventing commercial terms is worse than one saying "I don't know".
 *
 * This is the demo brain. When a real model is connected (see `lib/chatbot.ts`
 * and `app/api/chat/route.ts`) these entries become the retrieval corpus /
 * system context rather than the literal replies.
 */

export interface ChatIntent {
  id: string;
  /** Lowercase keywords; matching is a simple scored keyword overlap. */
  keywords: string[];
  reply: string;
  /** Suggested next questions, shown as tappable chips. */
  suggestions?: string[];
  /** Offer the lead form after this reply. */
  offerLead?: boolean;
}

export const chatbot = {
  name: "Orbit",
  title: "Ask Planet",
  /** Shown when the panel opens with no history. */
  greeting:
    "Hi — I'm Orbit, Planet's assistant. I can explain our services, the courses we're building, or our sales software. What would you like to know?",
  placeholder: "Ask about our services, courses or sales software…",
  /** Displayed under the header so nobody mistakes this for a human. */
  disclaimer: "Automated assistant — a person replies to anything it can't answer.",
  openingSuggestions: [
    "What does Planet do?",
    "Tell me about the courses",
    "How does the sales software work?",
    "I'd like to start a project",
  ],
  /** Used for the offline and error states. */
  fallback: `I can't reach the assistant right now. Email ${site.contact.email} and a person will pick it up.`,
  unknown:
    "I'm not sure about that one. I can pass it to the team, or you can email us directly — which would you prefer?",
} as const;

export const intents: ChatIntent[] = [
  {
    id: "about",
    keywords: ["who", "what", "planet", "about", "agency", "company", "do you do"],
    reply:
      "Planet is a creative marketing agency in New Cairo. We cover nine areas in-house — planning, branding, social media, campaigns, video, websites, apps and software, paid ads and marketing advice — plus three of our own products: online courses, sales software, and this assistant.",
    suggestions: ["Show me your work", "What services do you offer?", "Where are you based?"],
  },
  {
    id: "services",
    keywords: ["service", "services", "offer", "disciplines", "help with", "capabilities"],
    reply:
      "We offer brand strategy, branding and visual identity, content and social media, creative campaigns, video and animation, web design and development, paid advertising, and marketing advice. We also sell online courses, sales software, and an assistant like this one.",
    suggestions: ["Tell me about the courses", "How does the CRM work?", "I'd like to start a project"],
  },
  {
    id: "courses",
    keywords: ["course", "courses", "learn", "learning", "training", "class", "teach", "study", "academy"],
    reply:
      "We're building an online course platform covering marketing, graphic design, animation and video editing. It isn't open yet and the course list is still being decided, so there are no dates or prices yet. You can tell us which subjects you want and we'll let you know when it opens.",
    suggestions: ["What subjects will be covered?", "How do I register interest?"],
  },
  {
    id: "courses-subjects",
    keywords: ["subject", "subjects", "topics", "syllabus", "curriculum", "which courses", "catalogue"],
    reply:
      "The examples on the courses page cover digital marketing, social media planning, graphic design, branding, animation and video editing. These are examples of the direction — the final list isn't confirmed yet.",
    suggestions: ["Register my interest", "Tell me about Planet"],
  },
  {
    id: "crm",
    keywords: ["crm", "sales", "pipeline", "leads", "deal", "deals", "customer management"],
    reply:
      "Our sales software keeps your customers and enquiries in one place. You can see every sale in progress and what stage it has reached, set follow-up reminders, keep a record of every call and email, run reports, and control who sees what. Buy it outright, subscribe monthly, or have it adjusted to the way your team sells.",
    suggestions: ["Request a CRM demo", "Can it be customised?"],
    offerLead: true,
  },
  {
    id: "crm-pricing",
    keywords: ["price", "pricing", "cost", "how much", "quote", "budget", "fees", "rates"],
    reply:
      "We don't publish prices — it depends on how much you need, how many people will use it, and how much we change to suit you. The quickest way is to tell me about your team and someone will come back with a real figure.",
    suggestions: ["Request a demo"],
    offerLead: true,
  },
  {
    id: "chatbot",
    keywords: ["chatbot", "bot", "ai", "assistant", "automation", "automate"],
    reply:
      "We build assistants like this one for other businesses. It learns your own information, points visitors to the right service, collects enquiry details, and passes people to a real person when asked. It works in Arabic and English.",
    suggestions: ["I want one for my site", "What can it answer?"],
    offerLead: true,
  },
  {
    id: "work",
    keywords: ["work", "portfolio", "case study", "case studies", "projects", "clients", "examples"],
    reply:
      "There are full write-ups for Fly 29, Wakeelak, Qidra, Al Zaytouna, United Investment, GMS, Terhal and Mavi Realty, plus pages for our other clients. The Work page has all of them, with the designs.",
    suggestions: ["What services do you offer?", "I'd like to start a project"],
  },
  {
    id: "contact",
    keywords: ["contact", "email", "phone", "call", "reach", "address", "location", "where", "office"],
    reply: `We're in ${site.base.city}, ${site.base.country}. Email ${site.contact.email}, or send a brief through the Start a Project form and you'll get a reply within two working days.`,
    suggestions: ["I'd like to start a project"],
  },
  {
    id: "start-project",
    keywords: ["start", "project", "brief", "hire", "work with", "enquiry", "quote", "brief you"],
    reply:
      "Happy to help. The project form takes about three minutes and means our first reply is far more useful — or I can take your details here and pass them straight to the team.",
    suggestions: ["Take my details"],
    offerLead: true,
  },
  {
    id: "careers",
    keywords: ["job", "jobs", "career", "careers", "hiring", "vacancy", "internship", "apply", "work for"],
    reply:
      "We hire through the Careers page — open roles, internships and freelance work, all through one application form. Roles are based at the New Cairo studio unless we say otherwise.",
    suggestions: ["What does Planet do?"],
  },
  {
    id: "languages",
    keywords: ["arabic", "english", "language", "bilingual", "عربي"],
    reply:
      "We work in Arabic and English. We design the Arabic version first rather than translating the English at the end, so neither reads like a translation. That applies to campaigns, websites and the courses we're building.",
    suggestions: ["What services do you offer?"],
  },
  {
    id: "human",
    keywords: ["human", "person", "someone", "talk to", "speak to", "real person", "agent"],
    reply:
      "Of course. Leave your details and the team will get back to you within two working days — or email us directly if that's easier.",
    offerLead: true,
  },
];
