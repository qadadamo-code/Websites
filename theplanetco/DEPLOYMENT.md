# Deploying Planet

From an empty machine to a live website. Every command here is real and has
been run against this project.

Nothing in this repository contains credentials. You will be given the accounts
listed in [What you need access to](#what-you-need-access-to) separately.

---

## Architecture

```
                 ┌──────────────────────────────────────────┐
   Visitor ─────►│  Next.js app (server-rendered + static)   │
                 │  Public pages read PUBLISHED content only │
                 └──────────────┬───────────────────────────┘
                                │  Prisma (@prisma/adapter-pg)
                                ▼
                 ┌──────────────────────────────────────────┐
                 │  PostgreSQL — all website content         │
                 │  plus the single owner account            │
                 └──────────────▲───────────────────────────┘
                                │  authenticated Server Actions
                 ┌──────────────┴───────────────────────────┐
   Owner ───────►│  /admin dashboard                         │
                 │  session verified on every mutation       │
                 └──────────────┬───────────────────────────┘
                                │  signed S3 requests, server-side only
                                ▼
                 ┌──────────────────────────────────────────┐
                 │  Cloudflare R2 / S3 bucket — uploads      │
                 │  public read, writes signed by the server │
                 └──────────────────────────────────────────┘
```

Three things worth knowing before you start:

1. **The build reads the database.** `next build` pre-renders case studies,
   services, blog posts and client pages, which means `DATABASE_URL` must be
   set and reachable *at build time*, not just at runtime.
2. **`NEXT_PUBLIC_SITE_URL` is baked in at build time.** Changing it later
   needs a rebuild, not just a restart.
3. **Uploads need a bucket in production.** Without the `S3_*` variables the
   app writes to `public/uploads`, which most hosts wipe on every deploy.

---

## 1. Required software

| Tool | Version | Notes |
| --- | --- | --- |
| Node.js | 20.9 or newer | Developed and verified on 24.16. `package.json` declares the floor |
| npm | 10 or newer | Ships with Node. `package-lock.json` is committed — use `npm ci` |
| PostgreSQL | 14 or newer | Managed service recommended; see step 4 |
| Git | any | |

No global installs are needed beyond Node.

## 2. Install dependencies

```bash
npm ci
```

`postinstall` runs `prisma generate`, which writes the Prisma client into
`lib/generated/`. That folder is intentionally not in the repository — it is
rebuilt on every install.

## 3. Configure environment variables

```bash
cp .env.example .env.local
```

Open `.env.example` — every variable is documented there. The three the site
cannot start without:

```
DATABASE_URL=postgresql://user:password@host:5432/planet?sslmode=require
AUTH_SECRET=<openssl rand -base64 32>
NEXT_PUBLIC_SITE_URL=https://theplanetco.com
```

Generate the secret with:

```bash
openssl rand -base64 32
```

`AUTH_SECRET` signs the admin session cookie. Store it somewhere durable:
changing it signs the owner out, and it cannot be recovered from the app.

## 4. Provision the database

Any PostgreSQL 14+ works. Neon, Supabase, Railway and AWS RDS have all been
considered; nothing in the code is provider-specific — the connection string is
the only thing that changes.

Requirements:

- PostgreSQL 14 or newer
- SSL (`?sslmode=require` on most managed providers)
- One database, one user with full rights on it
- Reachable from both your build environment and your running server

If your host builds in one place and runs in another, both need the connection.

## 5. Run migrations

```bash
npm run db:deploy
```

This applies `prisma/migrations/` and is the production-safe command — it never
prompts and never drops data. Two migrations exist:

- `20260820000000_init` — the full schema, 22 tables
- `20260820120000_owner_role` — renames the `ADMIN` role to `OWNER`

Do **not** use `npm run db:migrate` against production; that is the development
command and it wants to create new migrations.

## 6. Load the website's content

The database is empty after migrating. The site's real content ships as a
sanitised export:

```bash
npm run content:restore
```

That reads `database/content-export.json` — 482 rows across 17 tables: pages
and their sections, 8 case studies, 23 clients, 11 services, 7 blog posts,
6 job listings, 24 team members, 197 media records, navigation and site
settings. It contains **no** user accounts, password hashes, sessions or audit
history, which is what makes it safe to hand over.

Running it twice is safe: rows that already exist are skipped, so it will never
overwrite later edits.

If the export is ever lost, `npm run content:import` rebuilds equivalent content
from the TypeScript files in `content/`.

## 7. Configure media storage

Uploads made in the admin need somewhere durable to live. Any S3-compatible
service works; the variables are named `S3_*` and Cloudflare R2 is the intended
target.

**Cloudflare R2 setup**

1. Create a bucket, e.g. `planet-media`.
2. Enable public access — either the r2.dev development domain or, better, a
   custom domain such as `media.theplanetco.com`.
3. Create an R2 API token scoped to that bucket with **Object Read & Write**.
4. Set:

```
S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
S3_REGION=auto
S3_BUCKET=planet-media
S3_ACCESS_KEY_ID=<token access key id>
S3_SECRET_ACCESS_KEY=<token secret>
S3_PUBLIC_URL=https://media.theplanetco.com
```

`S3_PUBLIC_URL` is the address the site links images from, and its hostname is
added to the Next image allow-list automatically (see `next.config.ts`).

**Permissions.** Objects need public read so browsers can fetch them. Writes are
signed server-side with AWS Signature V4 (`lib/media/storage.ts`) — the keys are
never sent to the browser and never appear in client JavaScript.

**CORS.** Not required. The browser only ever *reads* from the bucket; uploads
go to this app's own `/api/admin/media` endpoint, which then writes to the
bucket server-side.

**Existing media.** The photographs, logos and showreel videos currently live in
`public/` inside this repository and are deployed with the code — they are not
in a bucket, so there is nothing to migrate. The bucket is only for files
uploaded through the admin from now on.

> The S3 driver has been reviewed but not exercised against a live bucket —
> there were no credentials available. Test one upload immediately after
> deploying (step 14) before assuming it works.

## 8. Build

```bash
npm run build
```

Expect roughly 71 pre-rendered pages and exit code 0. If it fails with a
database error, `DATABASE_URL` is not reachable from the build environment.

## 9. Run in production

```bash
npm start
```

Serves on port 3000 by default; set `PORT` to change it.

## 10. Deploy

**Vercel** is the path of least resistance for a Next.js app of this shape.

1. Push the repository to GitHub/GitLab.
2. Import it in Vercel. The framework, build command (`npm run build`) and
   output are all detected.
3. Add every environment variable from step 3 and step 7 under
   Settings → Environment Variables, for Production *and* Preview.
4. Deploy.

Anything that runs Node works equally well — Railway, Render, Fly.io, or a VPS
with `npm ci && npm run build && npm start` behind nginx. The only real
requirements are Node 20.9+, reachable Postgres, and the environment variables.

Note for a VPS: `public/` is about 470MB, mostly showreel video. Make sure your
deploy method copies it and your disk has room.

## 11. Domain and HTTPS

On Vercel: Settings → Domains → add `theplanetco.com` and `www`, then follow
the DNS records it gives you. Certificates are issued and renewed automatically.

Elsewhere: point an A/CNAME record at the server and terminate TLS with
Caddy, nginx + certbot, or Cloudflare.

Whatever you choose, `NEXT_PUBLIC_SITE_URL` must match the final address, and
the site must be rebuilt after changing it.

## 12. Create the owner account

Run this **against the production database**, from a machine that has the repo
and the production `DATABASE_URL`:

```bash
npm run create-owner -- owner@example.com "Owner Name"
```

It prompts for a password with the echo turned off — the password is never
passed as an argument, so it never reaches your shell history or the process
list. Minimum 12 characters.

Re-running it for the same email resets that account's password. That is also
the password-reset procedure: there is no "forgot password" email flow.

## 13. Verify

Work through these in order. Each one exercises a different layer.

| # | Check | Expected |
| --- | --- | --- |
| 1 | Visit `/` | Home page renders, hero artwork visible |
| 2 | Visit `/work` | 8 case studies, industry filters populated |
| 3 | Open a case study | Full page, no 404 |
| 4 | Visit `/admin` signed out | Redirects to `/admin/login` |
| 5 | Sign in | Lands on `/admin` |
| 6 | Wrong password ×9 | Locked out after 8 — rate limiting works |
| 7 | Open `/admin/pages/home` → Hero → Edit content | Fields show current copy |
| 8 | Change the headline, save, reload `/` | New headline live |
| 9 | Upload an image in `/admin/media` | Appears in the grid and loads |
| 10 | Check the uploaded file's URL | Points at your bucket, not `/uploads/` |
| 11 | `/admin/projects` → unpublish a project | Disappears from `/work` |
| 12 | Republish it | Returns |
| 13 | A draft project → Preview | Draft visible to you, 404 signed out |
| 14 | Sign out | Returns to the public site |

Step 10 is the one that catches a mis-configured bucket. If the URL starts with
`/uploads/`, the `S3_*` variables are not set in the running environment.

---

## What you need access to

**Required**

| Service | What for |
| --- | --- |
| Hosting account (Vercel or equivalent) | Deploying and environment variables |
| PostgreSQL database | Connection string with full rights |
| Cloudflare account with R2 | Media bucket, API token, public domain |
| Domain registrar / DNS | Pointing the domain at the host |

**Optional — only if these features are switched on**

| Service | What for |
| --- | --- |
| A webhook endpoint (Zapier, Make, n8n, a CRM) | `FORM_WEBHOOK_URL`, to receive form submissions |
| A transactional email provider | `EMAIL_API_KEY` / `EMAIL_FROM`; the provider call in `lib/notify.ts` is sketched, not wired |

No analytics, CAPTCHA or newsletter service is used. Earlier drafts of
`.env.example` listed some; they were never wired up and have been removed
rather than left as misleading configuration.

## Troubleshooting

**Build fails with a Prisma or connection error.** `DATABASE_URL` is unset or
unreachable from the build environment. The build pre-renders pages from the
database — it genuinely needs it.

**`PrismaClient is not exported` / missing `lib/generated`.** Run
`npm run db:generate`. It normally happens automatically via `postinstall`.

**Admin login always fails.** Check `AUTH_SECRET` is set and at least 32
characters, and that it is identical everywhere the app runs. A mismatch
invalidates every session silently.

**Uploads return 502.** The bucket rejected the write. Check the token has
Object Read & Write on that exact bucket and that `S3_ENDPOINT` includes your
account id.

**Uploaded images 404 in the browser.** The bucket has no public read access, or
`S3_PUBLIC_URL` does not match the domain actually serving it.

**Images from the bucket render broken with a Next.js error.** The hostname is
not in the image allow-list. It is derived from `S3_PUBLIC_URL`, so it must be
set at build time.
