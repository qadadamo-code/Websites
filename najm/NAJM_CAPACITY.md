# Najm: capacity limits and load test plan

Last written: 12 Dec 2026, limits re-read from the code on 20 Dec 2026. This file lists the limits that are set in Najm's own code today, how to measure the rest, and what to do as use grows. Nothing here is a measured result until the "Results" table is filled in from a real run.

## 1. Limits set in the code

### Time per request (Vercel functions, `maxDuration`)
| Route | Limit | Why |
|---|---|---|
| `/api/generate` (site builds) | 800 s | a full build streams for minutes; progress is saved server-side every 3 s so a dropped phone connection does not lose it |
| `/api/wa` (WhatsApp edits), `/api/mcp` (builds from MCP clients), `/api/bench` (admin benchmark) | 800 s | each runs a build |
| `/api/cron/report`, `/api/cron/flows` | 300 s | daily report and scheduled automations |
| `/api/content`, `/api/logo` | 90 s | content and logo generation |
| `/api/ask`, `/api/plan`, `/api/agents`, `/api/agent/[slug]`, `/api/img`, `/api/transcribe`, `/api/report`, `/api/flows`, `/api/account` | 60 s | single model calls |
| `/api/pay/[slug]`, `/api/help`, `/api/brain-check` | 30 s | checkout, help assistant |
| `/s/[slug]/najm-call/[name]` | 20 s | a site's server call |
| `/api/intent` | 15 s | reads what a message asks for |

### Builds at once
A project carries `building_since` while a build runs, and a second build request on the same project is refused (409 BUSY) until it clears. One account can run at most 2 builds at once (a third gets 429 BUSY). Each running build holds one function for up to 800 s.

### Rate limits (shared limiter `najm_rate_hit`, per visitor address hash unless stated)
| Key | Window | Max |
|---|---|---|
| help assistant `help:` | 1 h | 30 |
| blog sign-up `sub:` | 1 h | 12 |
| GitHub actions `gh:` per project | 10 min | 10 |
| connection checks `conn:` per user | 10 min | 20 |
| sheet import per user | 10 min | 15 |
| store import per user | 10 min | 10 |
| social import per user | 1 h | 20 |
| Figma import per user | 1 h | 30 |
| site agent run per agent | 1 h | 6 |
| automation mail / SMS per project | 24 h | 200 each |
| site health per site | 1 h | 3000 |
| return requests per order | 1 h | 5 |
| product reviews `review:` | 1 h | 6 (plus 60 waiting reviews a day and 5,000 in all per store, in the database) |

If the limiter itself is unreachable: public read paths (visit tracking, health, wishlist, abuse reports, quotes) are allowed, so a missing database function never takes a public page down. Since 20 Dec 2026 the 20 sensitive routes (pay, secrets, connections, AI help and code, agents, imports, GitHub, Figma, MCP sign-in, site calls, automation mail and SMS, account export, reviews) use `allowStrict`, which falls back to an in-memory limiter on that server instance and logs an error instead of letting everything through.

### Data limits per project
| Item | Limit |
|---|---|
| project files | 60 files, 3 MB in all, 400 KB per file |
| blog posts | 500 |
| blog subscribers | 20,000 |
| Git sync | 60 files |

## 2. What is not known yet (measure, do not guess)
- Requests per second the public pages hold before p95 latency passes 1 s.
- How many builds can stream at once before the AI gateway or the database slows them.
- Database load at that point: use the admin tab «أداء قاعدة البيانات» (slowest statements by average time) before and after a run.
- The Supabase and Vercel plan limits that apply to this account (connections, function concurrency, bandwidth). Read them from each dashboard; they are not in the code.

## 3. How to run the load test
1. Use a preview deployment, never production first. The script refuses the production domains unless `--production` is passed on purpose.
2. Read-only pages only:
   `node scripts/loadtest.mjs --base https://<preview-url> --c 20 --s 30`
   then raise `--c` to 50, 100 and 200, one run each, 60 s per run.
3. A protected preview needs a share link or a cookie: `--cookie "<name>=<value>"`.
4. After each run, open «أداء قاعدة البيانات» and the Vercel function metrics, and note p95, error rate and any statement over 200 ms.
5. Build load is tested separately and by hand: start 3, then 5, then 10 builds on test projects at the same time and note how long each takes and whether any fails. Builds spend AI credit, so keep this small.

## 4. Targets to accept a release
- Public pages: p95 under 800 ms and errors under 0.5% at the highest concurrency tried.
- No database statement averaging over 200 ms on a page a visitor opens.
- Builds: no build fails because of load at 10 at once.

## 5. When use grows
- The site blog, its articles and the stats endpoint are served with `s-maxage=60` and stale-while-revalidate, so repeat visitor traffic there is answered by the CDN. Check the cache headers of the published site pages in the first run and make them cacheable the same way where they are not.
- If a statement passes 200 ms on average, add an index for its filter columns first, then reduce what it reads.
- If builds queue up, the first lever is the AI gateway quota, then Vercel function concurrency on the plan.
- Keep the 800 s build limit; progress already survives a dropped connection.

## Results
| Date | Target | Concurrency | Duration | req/s | p95 (ms) | errors | Notes |
|---|---|---|---|---|---|---|---|
| (not run yet) | | | | | | | |
