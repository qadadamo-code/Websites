# Najm gap analysis

Updated 20 Dec 2026. The item-by-item record is now `NAJM_BACKLOG_INVENTORY.md` (all 271 items, each with its status and the file that proves it). This file keeps the summary and the history.

| Status | 11 Dec | 20 Dec |
| --- | --- | --- |
| Built (code exists, by reading) | 98 | 116 |
| Partial | 125 | 118 |
| Missing | 22 | 9 |
| Waits on the owner (keys, DNS, accounts) | 6 | 7 |
| Needs an engine or business decision | 20 | 21 |

"Built" means the code is there and does the item. It does not mean tried end to end with a real owner account or a real model build; `NAJM_ENGINE_ACCEPTANCE.md` says what was actually tested.

## Missing on 20 Dec 2026 (9 items)
Can be built without the owner, each is large (also partial and large: continuing a cut-off build automatically; today its finished sections are saved and the owner asks for the rest):
- Branching a chat from an earlier message ("edit and resend" exists).
- Reusable Studio components with variants.
- A preview per branch.

Need the owner, an account or a decision:
- Shipping companies (sandbox accounts).
- Outside databases, an integrations store, ad campaign management, enterprise access and retention policies (product decisions).
- Load test and capacity limits (the script exists; running it on production needs approval).
- One shared benchmark of Najm against competitors (needs accounts on each product). Najm's own before/after benchmark is ready at /admin/bench and waits for the owner to run it (5 USD cap).

Known open risk, not a missing item: online payment does not hold stock for an unpaid order, so the last piece can be paid for twice. The fix changes live order functions and needs a test store first.

## History: status after batch 23 (11 Dec 2026)
Closed since batch 14:
- Databases: import from Google Sheets or a CSV link (batch 18); test orders kept apart from real ones (batch 20); owner-chosen data retention (batch 19).
- Code and Git: formatting and checks in Files (batch 17); GitLab (batch 22) and Bitbucket (batch 23) next to GitHub.
- Tests: payments in a sandbox, using the owner's Paymob or Stripe test keys, labelled and cleared apart (batch 20).
- Integrations: HubSpot, Shopify and WooCommerce import (batch 16); Odoo (batch 21).
- Agents: a voice assistant inside built sites (batch 17).
- Marketing: editable presentations (batch 18).
- Super admin: limited, logged support access (batch 17).
- Docs: competitor matrix (NAJM_COMPETITORS.md, batch 17).

Still open:
- Integrations that need a registered developer app from Planet first (OAuth): Zoho, Salesforce, QuickBooks, Xero, Salla, Zid. Each needs Planet to register an app with that company and add its client ID and secret to Vercel; the code can follow the HubSpot and Odoo pattern.
- Agencies: a reseller model (agency pricing, commission and white-label scope) is a business decision for the owner; teams with shared billing and the referral commission program already exist.
- Databases: slow query monitoring (site data lives in JSON tables, so there is no query planner to watch).
- Cloud: buying domains and business email automatically (spends money on the owner's behalf; kept as a request that the team completes).
- Stars: a wider free trial (pricing decision, held for the owner).
- Public site: a professional demo video (needs filming).
- Docs: a shared benchmark of time, cost and quality against competitors (needs a fixed test set run on each product).

## Waits on the owner
- SMTP or WhatsApp API keys so site customers receive codes (or each owner connects Resend or Twilio, batch 16).
- najmbot.com wildcard DNS records for site subdomains.
- Expo, Google Play and Apple Developer accounts for Najm's own phone app.
- Choosing asknajm.com as the main domain, with 301 redirects and canonical links.
- Real customer testimonials with permission.

## Needs an engine decision
Najm builds one HTML page per project (plus extra files edited by hand). These need a different engine that generates full projects: React and TypeScript output, a backend per project, REST APIs with OpenAPI per project, WebSockets and server functions, npm packages, Dockerfile and standalone running, multi-company SaaS apps, package management, an isolated terminal, importing React projects, unit, integration, end-to-end and API test suites, an isolated runtime with limits, full export that runs without Najm, native mobile apps (React Native or Expo, Android and iOS builds, device testing, push, deep links, camera and location), and load testing.

Decision (11 Dec 2026, delegated by the owner): keep the single-page engine for sites, because it is what makes builds fast and cheap, and add around it what customers need (full export, API description, wider tests, integrations). A full-project engine is a separate phase.
