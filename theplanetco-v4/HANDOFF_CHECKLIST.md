# Handoff checklist

Tick these off in order. Full detail for every step is in
[DEPLOYMENT.md](DEPLOYMENT.md); this is the short form.

## Before you start

- [ ] Node.js 20.9+ installed (`node -v`)
- [ ] Received the hosting account invitation
- [ ] Received the PostgreSQL connection string
- [ ] Received the Cloudflare / R2 access
- [ ] Received domain or DNS access

## Get it running locally

- [ ] `npm ci`
- [ ] `cp .env.example .env.local`
- [ ] Set `DATABASE_URL`
- [ ] Set `AUTH_SECRET` — generate with `openssl rand -base64 32`, do not reuse any value from another environment
- [ ] Set `NEXT_PUBLIC_SITE_URL`
- [ ] `npm run db:deploy` — creates the tables
- [ ] `npm run content:restore` — loads the website's content (482 rows)
- [ ] `npm run create-owner -- you@example.com "Your Name"`
- [ ] `npm run dev`, open http://localhost:3000
- [ ] Sign in at http://localhost:3000/admin/login

## Prepare production

- [ ] Production database created and reachable
- [ ] `npm run db:deploy` against the production database
- [ ] `npm run content:restore` against the production database
- [ ] R2 bucket created
- [ ] Bucket public read enabled, on r2.dev or a custom domain
- [ ] R2 API token created with Object Read & Write
- [ ] All five `S3_*` variables set, plus `S3_PUBLIC_URL`
- [ ] Every environment variable added to the host, for Production and Preview
- [ ] `npm run build` passes locally against the production database

## Deploy

- [ ] Repository pushed to Git
- [ ] Project connected to the host
- [ ] Deployed successfully
- [ ] Domain added
- [ ] DNS records pointed at the host
- [ ] HTTPS certificate issued
- [ ] `NEXT_PUBLIC_SITE_URL` matches the live domain **and the site was rebuilt afterwards**

## Verify the live site

- [ ] Home page loads with its artwork
- [ ] `/work` lists 8 case studies and the industry filters work
- [ ] A case study page opens
- [ ] `/services`, `/blog`, `/about`, `/careers`, `/contact` all load
- [ ] `/sitemap.xml` and `/robots.txt` show the live domain, not localhost

## Verify the admin

- [ ] `/admin` signed out redirects to `/admin/login`
- [ ] Owner account created on the production database
- [ ] Sign-in works
- [ ] Eight wrong passwords trigger the rate limit
- [ ] `/admin/pages/home` → Hero → Edit content shows the live copy
- [ ] Changing the headline and saving updates the public home page
- [ ] `/admin/projects` → unpublish removes a project from `/work`; republish restores it
- [ ] Preview on a draft project shows it; signed out, the same URL 404s
- [ ] Sign out works

## Verify media

- [ ] Upload an image in `/admin/media`
- [ ] It appears in the library and renders
- [ ] **Its URL points at the bucket, not `/uploads/`** — if it starts with `/uploads/`, the `S3_*` variables are missing in the running environment
- [ ] Replace the home hero image from Pages → Home → Hero, and see it change on `/`

## Security

- [ ] No `.env` or `.env.local` was committed
- [ ] `AUTH_SECRET` in production differs from any development value
- [ ] The owner password was set by the owner, not shared over chat or email
- [ ] The bucket token is scoped to the one bucket, not account-wide

## Known state on handover

- [ ] Read the "What the CMS can edit today" section of [README.md](README.md)
- [ ] Understood that Services, Blog, Careers, Team, Clients, Navigation and Settings appear in the sidebar marked "soon" and have no editor yet — their content is live on the site but is edited in `content/*.ts`, not the dashboard
- [ ] Understood that the S3 upload path has not been tested against a live bucket, so step "Verify media" is the first real test of it
