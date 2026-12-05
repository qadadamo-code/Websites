# Planet — Creative Marketing

The website for Planet, a creative marketing agency in New Cairo, with a
private admin dashboard the owner uses to edit the site's content.

New to this project and about to deploy it? Read **[DEPLOYMENT.md](DEPLOYMENT.md)**
— it takes you from an empty machine to a live site. **[HANDOFF_CHECKLIST.md](HANDOFF_CHECKLIST.md)**
is the same journey as a tick list.

---

## Stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16.2 (App Router, React 19, Turbopack) |
| Language | TypeScript, strict |
| Styling | Tailwind CSS v4 (CSS-first `@theme`, no config file) |
| Animation | Framer Motion, plus Three.js and raw WebGL for two scenes |
| Database | PostgreSQL |
| ORM | Prisma 7 with the `@prisma/adapter-pg` driver adapter |
| Auth | `jose` JWT in an http-only cookie; scrypt password hashing |
| Media | S3-compatible object storage (Cloudflare R2, AWS S3, …), local folder in development |
| Runtime | Node.js 20.9+ (developed on 24) |
| Package manager | npm (`package-lock.json` is committed) |

## Folder structure

```
app/                  Routes. Public pages at the top level, admin under /admin,
                      HTTP endpoints under /api.
  admin/              The private dashboard: pages, projects, media, login.
  api/                Form handlers, chat, and the owner-only media endpoints.
components/
  sections/           Large page sections (hero, testimonials, showreels…).
  ui/                 Small reusable pieces (buttons, cards, chips).
  layout/             Navbar, footer, site chrome, preview banner.
  admin/              Admin-only building blocks. Shares nothing with the site.
  animations/         Reveal, counters, scroll effects.
content/              The original hand-written copy. Still the fallback for
                      anything the CMS has not overridden.
lib/
  auth/               Sessions, password hashing, rate limiting, route guards.
  content/            Cached readers that fetch published content from the DB.
  media/              Storage drivers and image-dimension parsing.
  admin/              Shared helpers for admin mutations.
  generated/          Prisma client. Generated, git-ignored, never edited.
prisma/               schema.prisma and the migration history.
database/             Content export used to seed a new deployment.
scripts/              Setup and maintenance commands (see below).
public/               Static assets served as-is: images, fonts, showreel video.
fonts/                One OTF read at build time for the social sharing card.
                      Not served publicly — that is what `public/fonts` is for.
```

## Local development

Requires Node.js 20.9 or newer and npm.

```bash
npm install
cp .env.example .env.local
```

Fill in `.env.local`. For a database with nothing to install, this project
bundles PGlite — real PostgreSQL compiled to WebAssembly:

```bash
npm run db:local
```

Leave that running and, in `.env.local`, set:

```
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:55432/postgres
LOCAL_DB=1
AUTH_SECRET=<paste `openssl rand -base64 32`>
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

Then, in a second terminal:

```bash
npm run db:deploy        # create the tables
npm run content:restore  # load the website's content
npm run create-owner -- you@example.com "Your Name"
npm run dev
```

The site is at http://localhost:3000 and the dashboard at
http://localhost:3000/admin.

For a real Postgres instead, point `DATABASE_URL` at it and leave `LOCAL_DB`
unset. Nothing else changes.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Production build. **Needs `DATABASE_URL`** — pages are pre-rendered from the database |
| `npm start` | Serves the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript, no emit |
| `npm run db:local` | PGlite Postgres for local work, data in `.pglite/` |
| `npm run db:deploy` | Applies migrations (production-safe) |
| `npm run db:migrate` | Creates a new migration from schema changes (development) |
| `npm run db:generate` | Regenerates the Prisma client |
| `npm run db:studio` | Prisma's database browser |
| `npm run content:restore` | Loads `database/content-export.json` into an empty database |
| `npm run content:export` | Writes the current CMS content back to that file |
| `npm run content:import` | Rebuilds content from the files in `content/` — the fallback if there is no export |
| `npm run create-owner` | Creates or resets the owner account. Prompts for the password |

## Important URLs

| Path | What |
| --- | --- |
| `/` | Home |
| `/work`, `/work/[slug]` | Case studies |
| `/services`, `/services/[slug]` | Services |
| `/blog`, `/blog/[slug]` | Articles |
| `/about`, `/careers`, `/contact` | Standard pages |
| `/clients/[slug]` | Client profiles |
| `/admin/login` | Owner sign-in — the only way in |
| `/admin` | Dashboard |
| `/api/admin/media` | Upload endpoint, owner-only |

There is deliberately **no link to the admin anywhere on the public site**, and
`/admin` is `noindex, nofollow`. That is convenience, not security — see below.

## How the admin is protected

- One account, role `OWNER`. There is no sign-up, no public registration and no
  customer accounts anywhere in the project.
- Passwords are hashed with scrypt (`lib/auth/password.ts`) and compared in
  constant time. Plain text is never stored.
- Sessions are a signed JWT in an http-only, `sameSite=lax` cookie, `secure` in
  production, expiring after 7 days (`lib/auth/session.ts`).
- `middleware.ts` blocks every `/admin` route that lacks a valid owner session
  and redirects to `/admin/login`.
- **Every** mutation independently calls `requireOwner()` (`lib/auth/guard.ts`).
  Middleware guards navigation; it is not what protects the data.
- Sign-in is rate limited to 8 attempts per 15 minutes per email and per IP,
  tracked in the database so it works across serverless instances.

## What the CMS can edit today

Built and connected to the live site:

- **Pages** — the sections of all 7 pages: reorder, hide, remove, add back, and
  edit their wording. Picture fields are wired for the home hero, the About
  strip and the closing band.
- **Work** — full control of case studies: create, edit, publish, unpublish,
  duplicate, reorder, archive, delete, and preview a draft on its real page.
- **Media** — upload images and video, alt text, archive and delete.

Listed in the sidebar but **not built yet** (marked "soon" in the interface):
Services, Blog, Careers, Team, Clients, Navigation, Settings. Their data is in
the database and the public pages still read it from `content/`, so the site is
complete — it just cannot be edited from the dashboard yet.
`lib/admin/crud.ts`, `components/admin/collection-list.tsx` and
`components/admin/repeatable.tsx` are the shared scaffolding those editors are
meant to be built on; `app/admin/projects/` is the pattern to copy.

## Where the content lives

| Content | Where |
| --- | --- |
| Page sections, projects, clients, services, posts, jobs, team, settings, navigation | PostgreSQL, seeded from `database/content-export.json` |
| Photography, logos, showreel video | `public/` in this repository |
| Files uploaded through the admin | S3-compatible bucket in production, `public/uploads` locally |
| Original hand-written copy | `content/*.ts`, still the fallback for anything not overridden |

