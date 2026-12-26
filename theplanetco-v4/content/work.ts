import type { CaseStudy } from "@/types";

/**
 * Case studies.
 *
 * Client names and logos are real (supplied by Planet). The narrative copy is
 * written from the brand's own positioning and is awaiting client sign-off.
 *
 * Written to be readable by someone with no marketing background: the problem,
 * what we did, and what changed. Result labels say what was actually counted
 * ("Advertising cost per booking") rather than the industry shorthand ("CPA").
 *
 * IMPORTANT: every entry in `results` carries `isPlaceholder`. No figure here
 * has been verified with a client, so all are flagged `true` and render with a
 * visible placeholder marker. Replace the value and set the flag to `false`
 * once a number is confirmed — the marker disappears automatically.
 */
export const caseStudies: CaseStudy[] = [
  {
    slug: "fly-29-travel",
    client: "Fly 29",
    title: "Turning cheap seats into steady bookings.",
    industry: "Travel & Tourism",
    year: "2025",
    services: ["content-social", "performance-marketing", "campaigns"],
    logo: "/clients/fly29.png",
    summary:
      "A travel company with good prices but few bookings. We rebuilt their social media and advertising around why people travel, not where they fly to.",
    challenge:
      "Fly 29 had good prices but almost nobody was talking about them. Their social media was just a stream of price posts, and their ads were chasing cheap clicks from people who browsed and left. Nothing explained why you should choose Fly 29 over an airline charging the same.",
    approach:
      "We grouped customers by their reason for travelling rather than by destination — a trip that cannot be missed, a family visit, a first holiday in years. Each reason got its own message, its own proof, and its own page on the website.",
    concept:
      "\"The trip you have been putting off.\" Instead of selling escape, the campaign named the everyday reasons people delay booking, and answered them one at a time. Warm, specific and clearly of this region — no stock photos of beaches.",
    execution:
      "A twelve-week rollout. We built a clear posting plan for Instagram and TikTok, in Arabic and English. We tested six different ad ideas against each other. We rebuilt the website pages so they matched what the ad had promised. And we stopped reporting on how many people saw the ads, reporting on seats actually booked instead.",
    results: [
      { label: "Likes, comments and shares", value: "+214%", isPlaceholder: true },
      { label: "Advertising cost per booking", value: "−38%", isPlaceholder: true },
      { label: "Bookings made directly", value: "+61%", isPlaceholder: true },
    ],
    testimonial: {
      quote:
        "They stopped asking us what to post and started asking who we were selling to. The plan got simpler and the numbers moved.",
      author: "Marketing Lead",
      role: "Marketing Lead",
      company: "Fly 29",
      isPlaceholder: true,
    },
    gallery: [
      { kind: "composition", caption: "The main campaign image", variant: "plinth" },
      { kind: "composition", caption: "The social media plan", variant: "grid" },
      { kind: "composition", caption: "The booking pages", variant: "frame" },
      { kind: "composition", caption: "The different ad versions", variant: "orbit" },
    ],
    featured: true,
    accent: "signal",
  },
  {
    slug: "wakeelak-legal-awareness",
    client: "Wakeelak",
    title: "Explaining legal rights in plain Arabic.",
    industry: "Legal Services",
    year: "2025",
    services: ["brand-strategy", "content-social", "motion-video"],
    logo: "/clients/wakeelak.png",
    summary:
      "A legal service whose biggest problem was that people could not understand it. We rewrote everything in plain Arabic and turned the explanations into short videos.",
    challenge:
      "The people who needed Wakeelak most were the least likely to understand what it did. Legal wording pushed them away at the exact moment they needed to trust someone. Every competitor sounded the same: formal, guarded, and impossible to follow on a phone.",
    approach:
      "We made being understood the whole point. Every sentence was tested against one question: would a worried person understand this the first time they read it? That ruled out most legal wording — and made Wakeelak sound different from everyone else simply by being clear.",
    concept:
      "\"Know where you stand.\" Short videos that each answer one real question. No small print used as decoration, no pictures of scales and gavels. Trust earned by being clear rather than by sounding official.",
    execution:
      "A core set of messages in formal Arabic, with everyday Egyptian Arabic on social media. A library of short vertical videos, and a posting plan organised around life events people actually face rather than legal categories.",
    results: [
      { label: "Videos watched to the end", value: "+180%", isPlaceholder: true },
      { label: "Serious enquiries", value: "+47%", isPlaceholder: true },
      { label: "People who remembered the brand", value: "2.3×", isPlaceholder: true },
    ],
    testimonial: {
      quote:
        "We had been explaining our service. Planet explained the situation the client was in. That was the whole difference.",
      author: "Founder",
      role: "Founder",
      company: "Wakeelak",
      isPlaceholder: true,
    },
    gallery: [
      { kind: "composition", caption: "The explainer videos", variant: "frame" },
      { kind: "composition", caption: "What to say, and when", variant: "orbit" },
      { kind: "composition", caption: "The social media library", variant: "grid" },
    ],
    featured: true,
    accent: "ionosphere",
  },
  {
    slug: "qidra-hospitality-identity",
    client: "Qidra",
    title: "A heritage name, given a modern look.",
    industry: "Hospitality & Food",
    year: "2024",
    services: ["branding-identity", "brand-strategy", "content-social"],
    logo: "/clients/qidra.png",
    summary:
      "A restaurant brand named after a traditional dish. The look had to be proud of that history without feeling old-fashioned.",
    challenge:
      "The name carries real history. The danger was a heavily decorated, folk-art look — patterns used in place of an idea. Qidra needed to feel like a modern restaurant while still being clearly and proudly local.",
    approach:
      "We kept the heritage in the words and the materials, and kept the design itself simple and modern. The Arabic lettering was drawn first and the English matched to it, rather than the usual way round.",
    concept:
      "\"Slow food, drawn sharp.\" A logo built around the Arabic first, warm neutral colours taken from the dish itself, and food photography that shows real ingredients rather than styled plates.",
    execution:
      "The full brand look, menus and signs, packaging, and a set of launch posts. The brand guide was written in Arabic and English, so the kitchen team and the agency were reading the same thing.",
    results: [
      { label: "People reached at launch", value: "1.2M", isPlaceholder: true },
      { label: "Diners per week", value: "+34%", isPlaceholder: true },
      { label: "New social media followers", value: "+8.4k", isPlaceholder: true },
    ],
    gallery: [
      { kind: "composition", caption: "The logo, in Arabic and English", variant: "plinth" },
      { kind: "composition", caption: "Menus and signs", variant: "frame" },
      { kind: "composition", caption: "Packaging", variant: "grid" },
    ],
    featured: true,
    accent: "solar",
  },
  {
    slug: "al-zaytouna-campaign",
    client: "Al Zaytouna",
    title: "A charity campaign people trusted.",
    industry: "Non-profit",
    year: "2024",
    services: ["campaigns", "motion-video", "brand-strategy"],
    logo: "/clients/alzaytouna.png",
    summary:
      "A campaign for a charity that could not afford to sound like advertising. Holding back was the whole idea.",
    challenge:
      "Charity campaigns run on urgency, and people have stopped noticing. Al Zaytouna needed attention without the emotional pressure donors now scroll straight past — and every claim had to stand up if questioned.",
    approach:
      "We took the persuasion out and led with facts. The campaign states what is true, plainly, and lets people reach their own conclusion. Every claim can be traced back to a source the charity can stand behind.",
    concept:
      "\"Read it twice.\" The words are the artwork — no photographs of people in distress, no invented urgency. Quiet enough to be believed, short enough to be read to the end.",
    execution:
      "An Arabic and English campaign across billboards, social media and video. One set of type rules carried every format, and partner organisations in other countries could adapt the files without breaking the design.",
    results: [
      { label: "People who saw the campaign", value: "3.1M", isPlaceholder: true },
      { label: "Posts shared by the public", value: "+92%", isPlaceholder: true },
      { label: "New supporters", value: "+2.7k", isPlaceholder: true },
    ],
    gallery: [
      { kind: "composition", caption: "The type and layout rules", variant: "orbit" },
      { kind: "composition", caption: "Billboards and posters", variant: "plinth" },
      { kind: "composition", caption: "Stills from the film", variant: "frame" },
    ],
    featured: false,
    accent: "nebula",
  },
  {
    slug: "united-investment-platform",
    client: "United Investment",
    title: "A finance site that two audiences could use.",
    industry: "Finance & Investment",
    year: "2025",
    services: ["web-digital", "branding-identity", "brand-strategy"],
    logo: "/clients/unitedinvestment.png",
    summary:
      "A finance company whose website had to satisfy large investors and still make sense to individuals. One site, two very different audiences.",
    challenge:
      "The old site read like a printed brochure and worked like one. Large investors could not find the detail they needed, and individual investors could not find where to begin. The Arabic version had been added on top of an English layout, so it read awkwardly.",
    approach:
      "We designed the Arabic version first and built the English from it, so the right-to-left layout was properly designed rather than flipped. We then split the content by who was reading: full detail for institutions, a clear starting point for individuals, both using the same design.",
    concept:
      "\"Precision you can read.\" Fine lines, clear tables and plenty of space, so dense financial information stays easy to scan. Serious without feeling cold.",
    execution:
      "We planned the pages, designed them, and built the site with an admin area the in-house team runs themselves. We checked it works for people using screen readers or keyboard navigation, and tuned it to load quickly on mobile networks.",
    results: [
      { label: "Google speed score, out of 100", value: "98", isPlaceholder: true },
      { label: "Enquiry forms completed", value: "+53%", isPlaceholder: true },
      { label: "Visits to the Arabic site", value: "+2.1×", isPlaceholder: true },
    ],
    testimonial: {
      quote:
        "The Arabic version is not a translation of the site. It is the site. That difference mattered more than we expected.",
      author: "Head of Communications",
      role: "Head of Communications",
      company: "United Investment",
      isPlaceholder: true,
    },
    gallery: [
      { kind: "composition", caption: "The screen designs", variant: "frame" },
      { kind: "composition", caption: "The Arabic, right-to-left layout", variant: "grid" },
      { kind: "composition", caption: "How figures and tables are shown", variant: "orbit" },
    ],
    featured: true,
    accent: "signal",
  },
  {
    slug: "gms-medical-repositioning",
    client: "GMS",
    title: "Talking about patients, not equipment.",
    industry: "Healthcare",
    year: "2024",
    services: ["marketing-consulting", "brand-strategy", "branding-identity"],
    logo: "/clients/gms.png",
    summary:
      "A medical group that talked about its machines. We moved the focus to the patient standing in front of them.",
    challenge:
      "GMS talked about its equipment, certificates and specialisms, while patients were simply deciding who to trust. The marketing team was good, but had no plan to work to and no basis for turning down requests.",
    approach:
      "We advised before we designed. We followed the steps a patient takes from first hearing about GMS to booking, found where trust was won or lost, and rebuilt the year's plan around those moments. Then we handed the in-house team the system to run it.",
    concept:
      "\"Care you can ask questions about.\" A tone built on answering rather than announcing, with the equipment used as proof in the background and the doctors brought forward as people.",
    execution:
      "A review of the brand, a new direction, an updated look, a marketing plan for the year, and training for the in-house team. We still meet them every three months.",
    results: [
      { label: "Appointment enquiries", value: "+44%", isPlaceholder: true },
      { label: "Marketing cost per new patient", value: "−29%", isPlaceholder: true },
      { label: "Work produced by their own team", value: "2×", isPlaceholder: true },
    ],
    gallery: [
      { kind: "composition", caption: "The new brand direction", variant: "orbit" },
      { kind: "composition", caption: "The updated look", variant: "plinth" },
      { kind: "composition", caption: "Training the in-house team", variant: "grid" },
    ],
    featured: false,
    accent: "ionosphere",
  },
  {
    slug: "terhal-brand-film",
    client: "Terhal",
    title: "One filming day, a year of video.",
    industry: "Travel & Lifestyle",
    year: "2025",
    services: ["motion-video", "campaigns"],
    logo: "/clients/terhal.png",
    summary:
      "A three-minute film plus forty short clips, all from a single day of filming and one idea.",
    challenge:
      "Terhal wanted a brand film. The problem is that most brand films are watched once, by the people who paid for them. This one had to work as a launch and as a year's worth of social media content.",
    approach:
      "We planned the short clips before filming started. Every scene was set up to give both a moment for the main film and a vertical clip for social media, so the whole library came out of one budget instead of two.",
    concept:
      "\"Distance is the point.\" A film about the part of a journey between leaving and arriving, filmed at the edges of the trip rather than at the destination.",
    execution:
      "Directed, filmed and edited in-house. One three-minute film, six 30-second versions, forty short vertical clips, and subtitles in Arabic and English.",
    results: [
      { label: "Viewers who watched to the end", value: "68%", isPlaceholder: true },
      { label: "Videos from one filming day", value: "47", isPlaceholder: true },
      { label: "Views without paid promotion", value: "1.8M", isPlaceholder: true },
    ],
    gallery: [
      { kind: "composition", caption: "Stills from the film", variant: "plinth" },
      { kind: "composition", caption: "The short social versions", variant: "grid" },
      { kind: "composition", caption: "How the subtitles look", variant: "frame" },
    ],
    featured: false,
    accent: "nebula",
  },
  {
    slug: "mavi-realty-launch",
    client: "Mavi Realty",
    title: "Answering what buyers actually ask.",
    industry: "Real Estate",
    year: "2024",
    services: ["campaigns", "web-digital", "performance-marketing"],
    logo: "/clients/mavirealty.png",
    summary:
      "A property launch in a market where every competitor shows the same sunset picture. We sold the decision instead of the view.",
    challenge:
      "Property adverts in the region all look the same. Mavi Realty had something genuinely different to offer, but it was buried under the usual imagery that made them look like everyone else.",
    approach:
      "We listened to what buyers actually asked on sales calls, and built the campaign around those questions, answered in order. The pictures of the building became supporting evidence rather than the message.",
    concept:
      "\"The questions before the keys.\" The campaign ran as a series of real buyer questions, each answered with specifics: how payments work, when it will be finished, what you own, and why the location makes sense.",
    execution:
      "A launch campaign, a small website showing which units are still available, and paid ads matched to the question a buyer was asking at that point.",
    results: [
      { label: "Serious enquiries", value: "+76%", isPlaceholder: true },
      { label: "Advertising cost per enquiry", value: "−41%", isPlaceholder: true },
      { label: "Properties reserved at launch", value: "+58%", isPlaceholder: true },
    ],
    gallery: [
      { kind: "composition", caption: "The order the questions were answered in", variant: "orbit" },
      { kind: "composition", caption: "The availability website", variant: "frame" },
      { kind: "composition", caption: "The adverts", variant: "grid" },
    ],
    featured: false,
    accent: "signal",
  },
];

export const getCaseStudy = (slug: string) => caseStudies.find((c) => c.slug === slug);

export const featuredCaseStudies = caseStudies.filter((c) => c.featured);

export const industries = Array.from(new Set(caseStudies.map((c) => c.industry))).sort();
