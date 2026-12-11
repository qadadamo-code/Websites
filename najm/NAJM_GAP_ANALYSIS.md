# Najm gap analysis

Checked against the code on 11 Dec 2026 after batch 14 (commit 6144937), item by item for the 271-item development backlog. Batches 15 and 16 close part of the "partial" list below.

| Status | Items |
| --- | --- |
| Built end to end | 98 |
| Partial | 125 |
| Missing | 22 |
| Waits on the owner (keys, DNS, store accounts) | 6 |
| Needs an engine decision | 20 |

## Missing (after batch 14)
- Databases: connect or import outside databases; separate test and live data; slow query monitoring.
- Code and Git: type checking, formatting and linting; commit history, pull requests and conflicts; GitLab and Bitbucket.
- Tests: payments in a sandbox.
- Cloud: buying domains and business email automatically.
- Integrations: business systems (Odoo, Zoho, HubSpot, Salesforce, QuickBooks, Xero, Shopify, WooCommerce, Salla, Zid).
- Agents: a voice assistant inside built sites.
- Marketing: editable presentations; ad campaigns through official integrations.
- Agencies: resellers; dedicated environments.
- Stars: a wider free trial.
- Public site: a professional demo video.
- Super admin: limited, logged support access to a customer account.
- Docs: competitor matrix, shared benchmark, time, cost and quality against competitors.

## Waits on the owner
- SMTP or WhatsApp API keys so site customers receive codes (or each owner connects Resend or Twilio, batch 16).
- najmbot.com wildcard DNS records for site subdomains.
- Expo, Google Play and Apple Developer accounts for Najm's own phone app.
- Choosing asknajm.com as the main domain, with 301 redirects and canonical links.
- Real customer testimonials with permission.

## Needs an engine decision
Najm builds one HTML page per project (plus extra files edited by hand). These need a different engine that generates full projects: React and TypeScript output, a backend per project, REST APIs with OpenAPI per project, WebSockets and server functions, npm packages, Dockerfile and standalone running, multi-company SaaS apps, package management, an isolated terminal, importing React projects, unit, integration, end-to-end and API test suites, an isolated runtime with limits, full export that runs without Najm, native mobile apps (React Native or Expo, Android and iOS builds, device testing, push, deep links, camera and location), and load testing.

Decision (11 Dec 2026, delegated by the owner): keep the single-page engine for sites, because it is what makes builds fast and cheap, and add around it what customers need (full export, API description, wider tests, integrations). A full-project engine is a separate phase.
