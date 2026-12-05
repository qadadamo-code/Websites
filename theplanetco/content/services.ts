import type { Service } from "@/types";

/**
 * The services. Order here drives /services and the homepage overview.
 *
 * Copy is written for a reader with no marketing background: what the service
 * does for them, what they get, and what changes as a result. Where an industry
 * term is unavoidable (CRM, admin area, right-to-left), it is explained in the
 * same sentence rather than assumed.
 */
export const services: Service[] = [
  {
    slug: "brand-strategy",
    index: "01",
    title: "Brand Strategy",
    tagline: "Work out what your brand stands for, before you spend money saying it.",
    description:
      "We work out what makes you different from your competitors, who your customers are, and what your brand should say. You get a short, written guide your whole team can follow, so everyone describes the business the same way.",
    deliverables: [
      "A review of your market and your competitors",
      "A clear picture of who your customers are",
      "What makes you different, and the proof behind it",
      "The main things to say, and how to say them",
      "Names and taglines",
      "Your brand story in Arabic and English",
    ],
    benefits: [
      "Everyone describes the business the same way",
      "Less back-and-forth approving new work",
      "Writing that works in Arabic and English",
    ],
    relatedProject: "wakeelak-legal-awareness",
    icon: "compass",
  },
  {
    slug: "branding-identity",
    index: "02",
    title: "Branding & Visual Identity",
    tagline: "More than a logo — everything that makes you recognisable.",
    description:
      "We design your logo, colours, fonts and graphics, and set simple rules for using them. Everything is tested at real sizes, from a shop sign to a phone screen. You get a guide anyone on your team, or your printer, can follow.",
    deliverables: [
      "Your logo, in versions for every size and place",
      "Your colours and fonts, with rules for using them",
      "Arabic and English versions of everything",
      "Icons and graphics that match",
      "A brand guide your team can follow",
      "Business cards, letterheads and templates",
    ],
    benefits: [
      "People recognise you before they see the logo",
      "You look the same everywhere customers find you",
      "Your team can keep it consistent without us",
    ],
    relatedProject: "qidra-hospitality-identity",
    icon: "orbit",
  },
  {
    slug: "content-social",
    index: "03",
    title: "Content & Social Media",
    tagline: "Posts with a reason behind them, not just posts.",
    description:
      "We plan what you post and why, then write, design, film and schedule it for you. Each month we look at what people actually responded to, and change the next month's plan to match.",
    deliverables: [
      "A plan for what to post and why",
      "A monthly calendar of posts",
      "Writing in Arabic and English",
      "Designed posts, carousels and short videos",
      "Replying to comments and messages",
      "A monthly report in plain language",
    ],
    benefits: [
      "Your pages look like one brand, not many",
      "Fewer posts that work harder",
      "Reports that tie back to your business goals",
    ],
    relatedProject: "fly-29-travel",
    icon: "layers",
  },
  {
    slug: "campaigns",
    index: "04",
    title: "Creative Campaigns",
    tagline: "One strong idea, used everywhere your customers are.",
    description:
      "We build one clear campaign idea and carry it across video, social media, billboards and in-store, so it stays strong everywhere instead of being watered down. You get everything ready for launch day.",
    deliverables: [
      "The campaign idea and its main image",
      "Where it runs, and in what order",
      "Versions sized for every place it appears",
      "Everything your team needs to launch",
      "Files ready to send to media partners",
      "A clear report on how it performed",
    ],
    benefits: [
      "One strong idea instead of five weak ones",
      "The same message everywhere people see you",
      "Everything ready before launch day",
    ],
    relatedProject: "al-zaytouna-campaign",
    icon: "megaphone",
  },
  {
    slug: "motion-video",
    index: "05",
    title: "Motion & Video",
    tagline: "Video and animation that hold attention.",
    description:
      "We plan, film and edit your videos in-house — from a main brand film to short clips for social media and animated versions of your logo. One shoot gives you many videos, with subtitles in Arabic and English.",
    deliverables: [
      "The idea, planned out scene by scene",
      "Directing and filming",
      "Editing, colour and sound",
      "Animation and an animated logo",
      "Short versions for each platform, with subtitles",
      "Reels and other short videos",
    ],
    benefits: [
      "Video that looks like the rest of your brand",
      "One filming day, months of content",
      "Subtitles in Arabic and English",
    ],
    relatedProject: "terhal-brand-film",
    icon: "clapperboard",
  },
  {
    slug: "web-digital",
    index: "06",
    title: "Web Design & Development",
    tagline: "A fast website your own team can update.",
    description:
      "We design and build your website in one team, so nothing gets lost in between. It works in Arabic and English and loads quickly on a phone. You also get a simple admin area, so your team can change text and images without calling a developer.",
    deliverables: [
      "A plan of the pages and how people move through them",
      "The visual design of every screen",
      "Building the site itself",
      "A simple admin area, and training to use it",
      "A proper Arabic version, reading right to left",
      "Visitor tracking and speed setup",
    ],
    benefits: [
      "Loads fast on Egyptian mobile networks",
      "Usable by people with visual or motor difficulties",
      "Your team can update it without a developer",
    ],
    relatedProject: "united-investment-platform",
    icon: "monitor",
  },
  {
    slug: "apps-software",
    index: "07",
    title: "Apps & Software",
    tagline: "Mobile apps and business systems, built around how your team works.",
    description:
      "We design and build iOS and Android apps, customer portals and internal systems such as dashboards, booking tools and ordering platforms. One team handles the product thinking, the design, the code and the launch, and stays on for support.",
    deliverables: [
      "Product discovery and a written scope",
      "UX flows and interface design",
      "iOS and Android apps",
      "Web apps, portals and dashboards",
      "Integrations with payments, CRM and your existing tools",
      "Launch, store submission, support and maintenance",
    ],
    benefits: [
      "One accountable team from idea to launch",
      "Built to scale with your business",
      "Arabic and English from day one",
    ],
    icon: "smartphone",
  },
  {
    slug: "performance-marketing",
    index: "08",
    title: "Performance Marketing",
    tagline: "Paid ads, with clear proof of what they returned.",
    description:
      "We run your paid ads on Facebook, Instagram, Google, TikTok and LinkedIn. We set up tracking from day one, so you can see what each pound brought back — not just how many people saw the ad. We test different versions instead of guessing which works.",
    deliverables: [
      "Which platforms to use, and how to split the budget",
      "Setting up the ads and the tracking",
      "Testing different versions to find the best",
      "Improving the page people land on",
      "Seeing which ads led to real sales or enquiries",
      "A live dashboard and a monthly report",
    ],
    benefits: [
      "You can see what every pound brought back",
      "Ads proven to work, not assumed to",
      "Reports clear enough to show your board",
    ],
    relatedProject: "fly-29-travel",
    icon: "trending",
  },
  {
    slug: "marketing-consulting",
    index: "09",
    title: "Marketing Consulting",
    tagline: "Advice and training, so your own team can run it.",
    description:
      "For companies with a marketing team that needs direction rather than extra hands. We review what you are doing now, write the plan for the year, and train your people to run it themselves.",
    deliverables: [
      "A review of your marketing and your brand",
      "A plan and budget for the year",
      "Advice on how to structure your team",
      "Simpler ways of working, step by step",
      "Training for your team",
      "A check-in session every three months",
    ],
    benefits: [
      "A clear plan before you spend money",
      "A team that gets better over time",
      "An honest outside view of your market",
    ],
    relatedProject: "gms-medical-repositioning",
    icon: "handshake",
  },
];

/**
 * Products and platforms.
 *
 * Kept in a separate list from the services above because these are things
 * Planet builds and offers as products, rather than work delivered per client
 * brief — the homepage and the services page present them as their own group.
 *
 * Their availability differs, and copy must not flatten that into one claim:
 *   · Online Courses — in development. Not purchasable. No dates or prices.
 *   · Sales CRM      — genuinely available to licence or subscribe to.
 *   · AI Chatbot     — built for a client's own site; not sold off the shelf.
 *
 * NOTE: nothing here states a price, launch date, instructor or certification.
 * Courses are described as in development throughout; see `content/courses.ts`.
 */
export const solutions: Service[] = [
  {
    slug: "online-courses",
    index: "10",
    title: "Online Courses",
    tagline: "Learn the skills we use every day.",
    description:
      "We are building an online course platform covering marketing, graphic design, animation and video editing. The lessons are based on real client work rather than theory. The course list is still being put together.",
    deliverables: [
      "Video lessons in a clear order",
      "Exercises based on real briefs",
      "Files you can download and work from",
      "A record of how far you have got",
      "Available in Arabic and English",
      "Works on your phone",
    ],
    benefits: [
      "Skills you can use the same week",
      "Based on real client projects",
      "Learn at your own pace",
    ],
    icon: "graduation",
  },
  {
    slug: "sales-crm",
    index: "11",
    title: "Sales CRM",
    tagline: "See exactly where every sale has got to.",
    description:
      "Software that keeps track of your customers and sales in one place, for teams that have outgrown a spreadsheet. You can see every enquiry, who is handling it, what stage it has reached and what to do next. Use it as it is, or have it adjusted to the way your team already works.",
    deliverables: [
      "One record for every customer and enquiry",
      "A view of every open sale and its stage",
      "Reminders so follow-ups are not forgotten",
      "Every call and email, saved against the contact",
      "Reports and dashboards",
      "Control over who sees what, and data you can export",
    ],
    benefits: [
      "No enquiry gets forgotten",
      "Sales forecasts you can trust",
      "Set up around how your team already sells",
    ],
    icon: "pipeline",
  },
  {
    slug: "ai-chatbot",
    index: "12",
    title: "AI Chatbot",
    tagline: "Answer customers instantly, day or night.",
    description:
      "An assistant on your website that replies to visitors straight away. It answers common questions, points people to the right service, and passes serious enquiries to your team with the details already collected.",
    deliverables: [
      "An assistant that knows your business",
      "Helps visitors find the right service",
      "Collects enquiry details and sorts the serious ones",
      "Passes the visitor to a person when asked",
      "Talks in Arabic and English",
      "A record of what people are asking about",
    ],
    benefits: [
      "Visitors get an answer immediately",
      "Enquiries reach you with the details already there",
      "Your team answers fewer repeat questions",
    ],
    icon: "bot",
  },
];

/** Everything Planet offers — disciplines first, then products. */
export const allServices: Service[] = [...services, ...solutions];

export const getService = (slug: string) =>
  allServices.find((s) => s.slug === slug);
