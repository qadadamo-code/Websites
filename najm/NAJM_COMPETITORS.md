# Najm: competitor matrix

Research date: 11 December 2026. Web only: each product's own pricing pages, docs and help centers, plus a few dated reviews (TechRadar, Website Builder Expert, CartMango). Pages were read on this date; some came from a fetch cache dated between late September and December 2026, as noted in Sources. Where a page did not state a fact, the cell says "not confirmed". Prices are the USD figures the vendors show, monthly billing unless noted, and can vary by region, tax and promotion.

Najm, as described for this comparison: Arabic-first AI builder that turns a chat into a site, store, restaurant menu or business system; publishes it; visual editor; data tables; automations; payments through Paymob and Stripe; edits over WhatsApp; team roles; API.

Note on Zyro: Zyro was folded into Hostinger Website Builder, so it is covered under Hostinger.

## Comparison table

| Product | What it builds | Code output | Backend / database | Hosting and custom domain | Visual editor | Arabic / RTL | Middle East payments | Entry paid price (USD/mo) | Free plan | Export / GitHub | Team collaboration | Notable strengths |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **Lovable** | Full-stack web apps and sites | React-based (review); TanStack Start upgrade path in docs; TypeScript not confirmed | Lovable Cloud (Supabase foundation): DB, auth, storage, edge functions, jobs | lovable.app hosting; custom domain on Pro; can buy domains | Preview toolbar: select element, inline text edit | Not confirmed (no docs page) | Stripe and Paddle only; others via custom code | Pro $25 (100 credits) | Yes: Cloud, 5 lovable.app domains, invite-only publishing, no custom domain | Two-way GitHub sync on all plans; GitLab/Bitbucket sync; download on paid | Pro: roles and permissions; Business $50: team workspace, SSO | Strong full-stack generation, mature integrations |
| **Bolt.new** | Full-stack JS web apps; mobile via Expo | JavaScript frameworks + Node.js only (no PHP/Python) | Bolt Cloud: unlimited DBs, auth, edge functions, file storage | bolt.host hosting; custom domain on paid plans; can buy domains | Not confirmed | Not confirmed | Stripe only (needs Bolt DB or Supabase) | Pro $25 (10M tokens) | Yes: 1M tokens/mo (300K/day), hosting, Bolt branding | GitHub sync (auto commits); download not confirmed | Teams $30/member: admin controls, central billing | Fast prompt-to-app, web + mobile in one tool |
| **Replit (Agent)** | Full-stack web apps; native mobile (Expo/React Native) | "Any framework" per docs; not a fixed stack | Built-in SQL DB (dev + prod); Replit Auth or Clerk | Replit publishing; custom domains and domain purchase (plan not confirmed) | Design Canvas mentioned; full visual editor not confirmed | Not confirmed | Stripe, Whop, RevenueCat | Core $20 ($18 annual) | Starter plan closed to new users; Core includes "Free Mode" usage | GitHub on Core/Pro; Git pane | Team Workspaces; Pro $100 up to 15 collaborators | Broadest scope (any stack, mobile, DB rollback 28 days on Pro) |
| **v0 (Vercel)** | Full-stack web apps, UI | Next.js by default (other frameworks possible) | Supabase, Neon, Upstash, Vercel Blob integrations | Deploy to Vercel | Design Mode: select elements, restyle, writes to code | Not confirmed | Not confirmed (no payment provider page read) | Plus $30/user | Yes: 7 messages/day | GitHub sync; Vercel deploy | Plus: shared chats, central billing; Enterprise: RBAC, SSO | Best-in-class Next.js output, Vercel ecosystem |
| **Wix (Harmony / Studio)** | Websites, stores, bookings | None (closed platform) | Wix CMS and business apps | Wix hosting; custom domain on Premium | Full drag-and-drop editor; Harmony adds AI agent "Aria" | Arabic text supported; RTL in many but not all components; editor UI not in Arabic | Kashier (Egypt) listed; Paymob/Tap/HyperPay/Moyasar not listed | Light $17 (annual); payments need Core $29 | Yes: wixsite.com address, Wix branding | No code export (closed platform; not stated on pages read) | Wix Studio (from $19 annual): real-time co-editing, roles, client hub | Mature ecosystem, ecommerce depth, Harmony included free |
| **Framer (AI)** | Marketing websites with CMS | None (Framer-hosted); custom code components only | CMS collections (2 on Basic, 10 on Pro) | Framer hosting; custom domain on paid plans | Full design canvas; AI agents edit on canvas | RTL layout direction since Oct 2025 (auto-mirrors stacks/grids); locales $20 each | No built-in checkout; Stripe/Shopify via plugins | Basic $10 | Yes: Framer domain, 3 editors, 500 AI credits | Not mentioned on pages read | Editors $20/seat, up to 10 seats | Design quality, animation, RTL mirroring |
| **Durable** | Small-business sites + CRM, bookings, invoices | None | Built-in CRM (10 contacts free, unlimited on Grow) | durable.site subdomain; custom domain on Launch | Drag-and-drop editor, section regenerate (TechRadar, 2024) | Grow: auto-translate site + switcher; Arabic not confirmed | Stripe (invoice links); Durable Money is US-only | Launch $25 (card) / $22 (table) | Yes: 300 AI credits, subdomain, preview | Not mentioned; domain/site transfer only | Grow $49: unlimited team members | All-in-one for service businesses (CRM, bookings, invoicing) |
| **Hostinger AI Website Builder** (ex-Zyro) | Sites, stores; agentic mode builds web apps | Agentic mode: React + Vite front end, Node.js backend | Integrated backend with Data mode (DB type not stated) | Hostinger hosting; free domain 1 year | Drag-and-drop (manual mode) plus Code mode | Up to 4 languages per site; Arabic/RTL not confirmed | Stripe, PayPal (country-dependent), Razorpay (India), Paysera, dLocal Go (LatAm), manual/COD | $1.99 promo on 48-month prepay ($95.52), renews $10.99 | No free plan found | Export not confirmed | Not confirmed | Lowest entry price, hosting + domain bundled |
| **10Web** | AI-built sites and online stores | Not confirmed on pages read | Not confirmed | Free: 10web.site; paid: custom domain, Google Cloud hosting on upper tiers | Not confirmed | Not confirmed | 10Web Payments on Stripe; 7% fee on free, 2% Starter, 0% Premium+ | AI Starter $14 (annual) | Yes: 15 one-time AI credits, 9K visitors | Not confirmed | Not confirmed | Cheap store with low transaction fees |

Stripe availability check (stripe.com/global): of Egypt, Saudi Arabia, UAE, Jordan, Kuwait, Qatar, Bahrain and Oman, only the UAE is listed as supported. So every competitor that relies only on Stripe cannot take card payments natively for an Egyptian or Saudi merchant, unless the merchant has a supported entity elsewhere.

## Where Najm leads

- **Local payments.** Paymob support is the clearest gap in the market. None of the pages read for Lovable, Bolt, Replit, v0, Wix, Framer, Durable, Hostinger or 10Web lists Paymob, Tap, HyperPay or Moyasar. Most rely on Stripe, which stripe.com lists for the UAE only in this region. Wix lists only Kashier for Egypt.
- **Arabic-first experience.** No competitor confirms Arabic as an interface language: Wix's editor and dashboard come in 21 languages, none of them Arabic. RTL is partial at Wix (some components unsupported) and recent at Framer (Oct 2025). Lovable, Bolt, Replit, v0, Hostinger and Durable have no RTL or Arabic documentation.
- **WhatsApp edits.** No competitor page read offers editing a site over WhatsApp. That fits how Egyptian and Gulf business owners already work.
- **Vertical templates for the region.** Restaurant menus and business systems out of one chat sit between two camps: the AI-app builders (Lovable, Bolt, Replit, v0), which need technical users, and the site builders (Wix, Durable, Hostinger), which don't build data-driven systems from chat.
- **One product for site, store and back-office.** Data tables, automations, team roles and an API in one product put Najm closer to Lovable/Replit in depth, but with a non-developer audience like Durable's.
- **Price position.** Paid entry points are $10 to $30/month for most competitors. A local-currency price under those amounts would be a clear advantage. Najm's own pricing was not part of this research.

## Where Najm trails

- **Code ownership and export.** Lovable (two-way GitHub on all plans), Bolt (GitHub sync), v0 (GitHub sync) and Replit (GitHub on Core/Pro) let users take the code away. Najm's export/GitHub story is not described.
- **Stack breadth and mobile apps.** Replit and Bolt build native mobile apps via Expo. Replit works in "any framework". Najm's described scope is web only.
- **Backend maturity.** Lovable Cloud and Bolt Cloud ship auth (including Google sign-in), storage, edge functions, realtime and jobs. Replit has separate dev/prod databases and 28-day DB rollback on Pro. Najm's data tables and automations need to match on auth, storage and rollback.
- **Design ceiling.** Framer and Wix Studio offer full design canvases, animation and real-time co-editing. Wix Harmony now pairs an AI agent with drag-and-drop on every plan, including free.
- **Ecosystem and trust.** Wix (app market, ecommerce depth, SOC 2/PCI per TechRadar), Vercel (v0) and Hostinger (hosting + domain bundle at $1.99 promo) bring scale, compliance badges and integrations that a new entrant lacks.
- **Enterprise features.** SSO, SCIM, audit logs and data residency are standard on Lovable, Bolt, Replit and v0 Enterprise tiers.
- **Free tiers set expectations.** Lovable, Bolt, v0, Wix, Framer, Durable and 10Web all have a free plan. Najm needs a comparable free path to win trial users.

## Sources

Fetched or searched on 11 December 2026 (dates in brackets are the cached copy's retrieval date where the tool gave one).

- Lovable pricing: https://lovable.dev/pricing [2026-12-11]
- Lovable payments: https://docs.lovable.dev/features/payments [2026-10-27]
- Lovable Cloud: https://docs.lovable.dev/features/cloud [2026-10-27]
- Lovable GitHub sync: https://docs.lovable.dev/integrations/github.md [2026-10-28]
- Lovable docs index: https://docs.lovable.dev/llms.txt [2026-12-11]
- Lovable review (Jan 2026, upd. Apr 2026): https://www.websitebuilderexpert.com/vibe-coding/lovable-review/
- Bolt pricing: https://bolt.new/pricing
- Bolt Cloud: https://support.bolt.new/cloud/bolt-cloud
- Bolt Stripe: https://support.bolt.new/integrations/stripe [2026-10-26]
- Bolt supported technologies: https://support.bolt.new/building/supported-technologies
- Bolt Git integration: https://support.bolt.new/integrations/git
- Replit pricing: https://replit.com/pricing [2026-12-11]
- Replit plans: https://docs.replit.com/billing/plans [2026-10-28]
- Replit Starter plan: https://docs.replit.com/billing/plans/starter-plan
- Replit features: https://docs.replit.com/_llms/en/features/features.md [2026-12-11]
- Replit custom domains: https://docs.replit.com/features/publishing/custom-domains.md
- v0 pricing: https://v0.app/pricing [2026-12-11]
- v0 full-stack apps: https://v0.app/docs/full-stack-apps [2026-12-11]
- v0 Design Mode: https://v0.app/docs/design-mode [2026-12-11]
- Wix plans: https://www.wix.com/plans [2026-12-11]
- Wix Harmony cost (5 Nov 2026): https://www.wix.com/blog/how-much-does-wix-harmony-cost [2026-12-10]
- Wix payment providers: https://support.wix.com/en/article/available-payment-providers [2026-10-26]
- Wix RTL multilingual: https://support.wix.com/en/article/creating-a-multilingual-site-with-right-to-left-content [2026-10-02]
- Wix RTL editor request: https://support.wix.com/en/article/wix-editor-request-right-to-left-text-support-in-all-editor-components [2026-10-25]
- Wix editor languages: https://support.wix.com/en/article/languages-available-in-the-wix-editor-9444736 [2026-09-29]
- Wix Studio review (TechRadar, 11 Feb 2026): https://www.techradar.com/pro/website-building/wix-studio-review [2026-10-26]
- Framer pricing: https://www.framer.com/pricing [2026-12-11]
- Framer RTL layout direction (2 Oct 2025): https://www.framer.com/updates/right-to-left-layout-direction
- Framer AI: https://www.framer.com/features/ai/
- Framer ecommerce (CartMango): https://cartmango.com/framer-ecommerce/ [2026-12-11]
- Durable pricing: https://durable.com/pricing
- Durable payments: https://help.durable.com/en/articles/13704831-how-to-enable-payments-in-durable
- Durable review (TechRadar, upd. 29 May 2024): https://www.techradar.com/pro/software-services/durable [2026-10-27]
- Hostinger website builder: https://www.hostinger.com/website-builder [2026-12-11]
- Hostinger payment gateways: https://www.hostinger.com/support/6538413-hostinger-ai-builder-online-payment-gateways/
- Hostinger languages: https://www.hostinger.com/support/6435770-website-builder-how-to-add-multiple-languages/
- Hostinger agentic mode: https://www.hostinger.com/support/hostinger-ai-builder-agentic-mode-product-overview/
- Zyro merged into Hostinger: https://www.hostinger.com/blog/zyro-joins-forces-with-hostinger/
- 10Web pricing: https://10web.io/pricing-platform/ [2026-12-11]
- Stripe global availability: https://stripe.com/global [2026-12-11]
