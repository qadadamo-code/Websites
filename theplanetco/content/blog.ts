import type { Article, ArticleCategory } from "@/types";

export const articleCategories: ArticleCategory[] = [
  "Branding",
  "Marketing",
  "Social Media",
  "Strategy",
  "Creative Trends",
  "Agency News",
];

export const articles: Article[] = [
  {
    slug: "arabic-first-design",
    title: "Design the Arabic first, then the English.",
    excerpt:
      "Most brands design in English and add the Arabic at the end. Doing it the other way round solves more problems than it causes.",
    category: "Branding",
    date: "2026-06-18",
    readingTime: "6 min",
    author: "Planet",
    featured: true,
    body: [
      {
        type: "paragraph",
        text: "Almost every bilingual identity in the region is built the same way. The Latin wordmark is designed, approved and signed off. Then, near the end, someone asks for the Arabic version — and a type designer is given three days to match a system that was never built with Arabic proportions in mind.",
      },
      {
        type: "paragraph",
        text: "The result is predictable. The Arabic sits lower or higher than it should. Its weight looks thinner because the Latin was optimised for a different rhythm. Letterspacing gets applied to Arabic, which breaks the connected script entirely. And the brand ends up with a primary language and a tolerated one.",
      },
      { type: "heading", text: "Why the order matters" },
      {
        type: "paragraph",
        text: "Arabic is more constrained than Latin. Letters connect, baselines behave differently, and the script has far less tolerance for the distortions Latin absorbs quietly. A system designed to Arabic's constraints will almost always translate cleanly into Latin. The reverse is rarely true.",
      },
      {
        type: "list",
        items: [
          "Set the Arabic weight and optical size first, then match the Latin to it.",
          "Never letterspace Arabic — if it needs air, the type size or the typeface is wrong.",
          "Design the Arabic layout properly, rather than flipping the English one.",
          "Test both versions at the smallest size you will actually use before approving either.",
        ],
      },
      { type: "heading", text: "What changes in practice" },
      {
        type: "paragraph",
        text: "On a recent finance website we designed the Arabic version first and built the English from it. The effect was immediate: the right-to-left layout stopped being something to fix at the end. Menus, tables and forms were laid out correctly from the start, so nothing had to be flipped and patched afterwards.",
      },
      {
        type: "quote",
        text: "If your Arabic looks like a translation, that is because it was treated like one.",
      },
      {
        type: "paragraph",
        text: "The cost of this approach is roughly one extra week at the start of a project. The cost of not doing it is every subsequent piece of Arabic communication looking slightly wrong for as long as the brand exists.",
      },
    ],
  },
  {
    slug: "stop-measuring-reach",
    title: "Being seen is not the same as being chosen.",
    excerpt:
      "The number of people who saw your post is the easiest figure to grow, and the one least connected to sales. What to measure instead.",
    category: "Marketing",
    date: "2026-05-30",
    readingTime: "5 min",
    author: "Planet",
    featured: false,
    body: [
      {
        type: "paragraph",
        text: "Reach is reported more than any other marketing number, and it is close to meaningless on its own. It is the metric most easily inflated by budget, most weakly correlated with revenue, and most often used to end a conversation that should have continued.",
      },
      { type: "heading", text: "The substitution test" },
      {
        type: "paragraph",
        text: "Before a metric goes into a monthly report, ask whether a decision would change if the number doubled or halved. If nothing would change, it is context, not a result — move it to an appendix and stop leading with it.",
      },
      {
        type: "list",
        items: [
          "Count serious enquiries or actual sales, not how many people saw the post.",
          "Replace follower growth with returning-audience rate.",
          "Instead of counting likes, count how many people watched to the end or saved the post.",
          "Replace cost per click with cost per qualified conversation.",
        ],
      },
      { type: "heading", text: "What to keep" },
      {
        type: "paragraph",
        text: "Reach still matters as a diagnostic. When conversions fall, knowing whether fewer people saw the work or the same number saw it and responded less is the first branch of the diagnosis. Keep the number. Stop calling it an outcome.",
      },
      {
        type: "quote",
        text: "Claim, then prove. If the claim has no number behind it, it is not ready for the deck.",
      },
    ],
  },
  {
    slug: "brief-that-writes-itself",
    title: "A good brief writes the work for you.",
    excerpt:
      "Most creative work goes wrong at the instructions, not the making. Six questions that find the real problem before anyone starts designing.",
    category: "Strategy",
    date: "2026-05-12",
    readingTime: "7 min",
    author: "Planet",
    featured: false,
    body: [
      {
        type: "paragraph",
        text: "When a project goes badly, everyone blames the work itself. In our experience the instructions were the problem — usually because they listed what to make instead of what to fix.",
      },
      { type: "heading", text: "Six questions" },
      {
        type: "list",
        items: [
          "What decision do we want someone to make, and what are they choosing instead today?",
          "What do they currently believe that would have to change?",
          "What is the one thing we could say that a competitor could not copy tomorrow?",
          "What has already been tried, and what happened?",
          "What does success look like as a number, by when?",
          "What are we willing to give up to get it?",
        ],
      },
      {
        type: "paragraph",
        text: "The last question is the one most briefs avoid. A brand that will not give anything up — not a segment, not a message, not a channel — is asking for work that appeals to everyone, which is the reliable route to work that moves no one.",
      },
      { type: "heading", text: "Writing it down together" },
      {
        type: "paragraph",
        text: "We write the brief in the room with the client rather than sending it for approval. It takes one longer meeting and removes weeks of correction later. It also surfaces disagreement inside the client's own team early, while it is still cheap to resolve.",
      },
    ],
  },
  {
    slug: "content-architecture",
    title: "Decide why you post, not just when.",
    excerpt:
      "A calendar tells you when to post. A plan tells you why. The difference shows up around month three.",
    category: "Social Media",
    date: "2026-04-24",
    readingTime: "5 min",
    author: "Planet",
    featured: false,
    body: [
      {
        type: "paragraph",
        text: "Most social plans begin as a calendar: thirty slots, filled. They work for about eight weeks. Then the ideas thin out, the posts start repeating, and the brand drifts back to whatever is easiest to produce.",
      },
      { type: "heading", text: "Pillars are not topics" },
      {
        type: "paragraph",
        text: "Give each post a job to do, not just a subject to cover. \"Our product\" is a subject, and it runs out quickly. \"Answer the reason people hesitate before buying\" is a job — and it never runs out, because new hesitations keep appearing.",
      },
      {
        type: "list",
        items: [
          "Proof — evidence the brand does what it claims.",
          "Objection — the specific reason someone hesitates, answered.",
          "Authority — the thing you know that your audience does not.",
          "Culture — the people, quarantined from client-facing claims.",
        ],
      },
      {
        type: "paragraph",
        text: "With four pillars defined this way, the calendar becomes a scheduling exercise rather than a creative one. Volume stops being the constraint, and consistency stops depending on whoever is feeling inspired that week.",
      },
    ],
  },
  {
    slug: "glass-and-restraint",
    title: "Why some frosted-glass designs look cheap.",
    excerpt:
      "See-through, frosted panels are everywhere in design right now. What separates the ones that look expensive from the ones that look like a phone settings screen.",
    category: "Creative Trends",
    date: "2026-04-02",
    readingTime: "6 min",
    author: "Planet",
    featured: false,
    body: [
      {
        type: "paragraph",
        text: "Glassmorphism is now default. Blur a panel, drop the opacity, add a hairline border — and the interface reads as contemporary. It also reads as every other interface, which is the problem with any technique that becomes free.",
      },
      { type: "heading", text: "Three rules that keep it premium" },
      {
        type: "list",
        items: [
          "One light source. Glass is only convincing if it agrees about where the light is coming from. Two glows on one surface and the illusion collapses.",
          "Never stack glass on glass. A translucent card inside a translucent panel produces mud, not depth.",
          "Give it something to refract. Glass over a flat colour is just a lighter rectangle — it needs texture, grain or a gradient underneath to do any work.",
        ],
      },
      { type: "heading", text: "Contrast is not negotiable" },
      {
        type: "paragraph",
        text: "The most common failure is legibility. Translucency lowers contrast by definition, and a card that passes over one background section will fail over the next as the page scrolls. Test text contrast against the darkest and lightest points the panel will ever sit on, not the one in the mockup.",
      },
      {
        type: "quote",
        text: "Depth is a lighting decision. Blur is only the last step.",
      },
    ],
  },
  {
    slug: "saying-no-to-briefs",
    title: "The work we turn down.",
    excerpt:
      "Saying no to a job is a business decision, not a luxury. What we turn down, and the reasons we give.",
    category: "Agency News",
    date: "2026-03-14",
    readingTime: "4 min",
    author: "Planet",
    featured: false,
    body: [
      {
        type: "paragraph",
        text: "We turn down a meaningful share of the work that comes to us. Not because we are busy — because taking it would produce a bad outcome for someone, usually the client.",
      },
      { type: "heading", text: "What we decline" },
      {
        type: "list",
        items: [
          "Requests for a specific thing with no reason behind it. A new logo asked for because the old one feels tired rarely survives once we find the real business problem.",
          "Budgets that cannot support the scope. We would rather propose a smaller piece of work done properly than a full scope done thinly.",
          "Projects where we would be the fourth agency in two years without anything having changed internally.",
          "Work where the measurement is impossible and nobody wants to fix that.",
        ],
      },
      {
        type: "paragraph",
        text: "In most of these cases we say what we would do instead, even when that means recommending no agency at all. It costs us the project and occasionally wins us the next one.",
      },
    ],
  },
  {
    slug: "motion-with-mass",
    title: "Why good animation feels physical.",
    excerpt:
      "Animation on a website looks cheap when things start and stop unnaturally. How we make movement feel like it has weight.",
    category: "Creative Trends",
    date: "2026-02-20",
    readingTime: "5 min",
    author: "Planet",
    featured: false,
    body: [
      {
        type: "paragraph",
        text: "The fastest way to make an interface feel expensive is to make its motion obey physics. Objects with mass do not start and stop at the same rate. They accelerate reluctantly and settle quickly, and our eyes know this without being told.",
      },
      { type: "heading", text: "One curve, three durations" },
      {
        type: "paragraph",
        text: "We use a single easing curve across an entire product — a steep decelerating curve that starts fast and settles slowly. Consistency here matters more than the specific values, because mixed easing reads as mixed craftsmanship.",
      },
      {
        type: "list",
        items: [
          "150–250ms for micro-interactions — hovers, presses, toggles.",
          "Up to 300ms for reveals — anything entering the viewport.",
          "Up to 1.2s for identity moments only, and only once per session.",
        ],
      },
      { type: "heading", text: "Content first, always" },
      {
        type: "paragraph",
        text: "The rule that matters most: never let animation gate content. Text should be in the DOM and readable whether or not the reveal has fired, and every motion decision should degrade to nothing under a reduced-motion preference without losing information.",
      },
    ],
  },
];

export const getArticle = (slug: string) => articles.find((a) => a.slug === slug);

export const featuredArticle = articles.find((a) => a.featured) ?? articles[0];
