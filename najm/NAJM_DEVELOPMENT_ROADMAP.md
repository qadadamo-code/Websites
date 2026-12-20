# Najm development roadmap

Updated 20 Dec 2026. Day-by-day progress is in `NAJM_PROGRESS_TRACKER.md`; the full item list is `NAJM_BACKLOG_INVENTORY.md`.

## Done in the V4 plan (20 Dec 2026, all in production)
- Quality: tests run in CI on every push (16 unit files, a real-browser probe at 6 widths, a runtime check), one quality gate for web, WhatsApp and MCP with its verdicts stored, a page that changed during a build is never overwritten, strict rate limits on 20 sensitive routes, dependency audit in CI.
- Build craft: the studio method in `lib/craft.ts` with a version number, and a benchmark page (/admin/bench) capped at 5 USD.
- Engine: contracts, capability registry and router (`lib/engine/`); only the fast engine serves today.
- Commerce: product catalogue in the database with server-checked prices, CSV upload, cost and profit report, printable invoice, product reviews with owner approval.
- Published sites: a contact form the page forgot to report is still saved; wishlist, site-health and review calls now reach the server.

## Now
1. First real evidence: the owner runs /admin/bench, sends one site order and one system order.
2. A test store, then: order journey test through the server, and stock holds for unpaid online orders.

## Next, no owner needed (each is large)
Continue a cut-off build automatically, chat branching, reusable Studio components, preview per branch, Next 16 upgrade (clears the remaining high advisory in postcss).

## Later, needs a decision
FULL_STACK engine (hosting choice), shipping companies and Egyptian payment gateways (sandbox accounts), integrations that need a registered developer app (Zoho, Salesforce, QuickBooks, Xero, Salla, Zid), load test on production.

## Waits on the owner
See `NAJM_OWNER_BLOCKERS.md`: missing secrets in Vercel, wildcard DNS for najmbot.com, app store accounts, real testimonials.

## Earlier history

### Done by 11 Dec 2026
Batches 1-14: status page, comments and approvals, teams and shared billing, agents, templates and paid templates, ownership handoff, phone app code, integrations and store, multi-file projects, GitHub sync, visual database and automation editors, Figma import, heatmaps, live co-editing, analytics comparisons, roles, idempotent star charges, Excel tables, AI and approval steps, requirements page, design directions, asset library, Studio drag and drop and animations.

### Was "now" on 11 Dec
- Batch 15: Review, Optimize and Agent chat modes; Word, Excel and PowerPoint attachments; prompt-injection fence for attachments and links; JSON import; requirements history; more Studio style tools; WebP uploads; full project export; OpenAPI.
- Batch 16: Resend, Twilio and HubSpot with the owner's own accounts; SMS and HubSpot steps in automations; site sign-in codes from the owner's own accounts; products from Shopify and WooCommerce stores; Dependabot; this roadmap and the gap analysis.

### Was "next" on 11 Dec
1. Code tools: formatting and checks in the code editor; Studio layers tree and hover states.
2. Data: test and live data separation; slow query notes; outside database import.
3. Support: limited, logged support access for the Najm team, approved by the customer.
4. Payments: sandbox mode for Paymob and Stripe; Gulf providers.
5. Marketing: editable presentations from the content tools.

### Was "later"
A full-project engine (React or TypeScript, backend, packages, isolated runtime, native mobile builds, test suites). See NAJM_GAP_ANALYSIS.md.

### Waited on the owner on 11 Dec
WhatsApp and SMTP keys, najmbot.com DNS, app store accounts, main domain choice, real testimonials.
