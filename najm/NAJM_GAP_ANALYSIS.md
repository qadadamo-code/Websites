# Najm gap analysis

Checked against the code on 11 Dec 2026 after batch 14 (commit 6144937), item by item for the 271-item development backlog. The table is that count; the list below is updated after batch 23.

| Status | Items |
| --- | --- |
| Built end to end | 98 |
| Partial | 125 |
| Missing | 22 |
| Waits on the owner (keys, DNS, store accounts) | 6 |
| Needs an engine decision | 20 |

## Missing: status after batch 23 (11 Dec 2026)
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
