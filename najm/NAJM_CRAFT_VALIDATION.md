# NAJM Craft validation

Status of every item in `lib/craft.ts` (craft version `2026-12-20.2`). Written 2026-12-20.

Classes used here:

- **Prompt-only**: the model is told to do it; nothing in the engine checks that it did.
- **Engine-enforced**: code outside the model makes it true or refuses the result.
- **Tested-E2E**: seen working in a generated project, by an independent test.
- **Missing**: asked for by the plan, not built.
- **Needs-owner**: waits for a decision or data from the owner.

No item is marked Tested-E2E, because no project has been generated with a real model under this craft and checked. A passing unit test below proves the text reaches the model, not that the model obeys it.

## What is proven by tests (run `npm test`, file `tests/craft.test.ts`)

| Check | Result on 2026-12-20 |
|---|---|
| First build of every kind (website, store, menu, booking, landing, app, unknown) carries the method and the site craft, never the system craft | pass |
| System build carries the method, the system craft and the data API | pass |
| A limited change carries only the short edit craft, and keeps the feature library and payment rules | pass |
| An explicit rebuild in the owner's words gets the full method on WhatsApp and MCP (`REBUILD_RE`), a small change does not | pass |
| Craft text holds no secrets and stays inside a size budget (site under 9,500 chars, system under 7,500, edit under 900) | pass (7,968 / 5,628 / 569) |

Not covered by these tests: the web route's own choice (`und.scope !== 'rebuild'` in `app/api/generate/route.ts`), which depends on the understanding step and needs a route test with a mocked model.

## Method (`CRAFT_METHOD`)

| Item | Class | Evidence or gap |
|---|---|---|
| Read the order twice, list stated and unstated needs | Prompt-only | Requirements list exists in `brain.reqs` (engine keeps it), but nothing checks each stated point against the page |
| Know the business before the design | Prompt-only | none |
| Resolve gaps like an expert, mark guesses | Prompt-only, partly enforced | `data-najm-needs` is read by the builder UI («needs from owner»); nothing detects an unmarked guess |
| One idea, everything serves it | Prompt-only | no check possible without a visual review |
| Build in layers | Prompt-only | none |
| Reject the first draft | Prompt-only | No second pass runs. The after-edit page test (`lib/probe.ts`) catches dead buttons and script errors only |

## Sites (`SITE_CRAFT`)

| Item | Class | Evidence or gap |
|---|---|---|
| Fit before decoration; owner's identity first | Prompt-only | Logo rule in `SYSTEM` is also prompt-only, with a runtime fallback for a broken logo image |
| Facts are the owner's (no invented numbers, reviews, claims) | Prompt-only | `SYSTEM` wording for stats and reviews changed on 2026-12-20 to stand-ins marked `data-najm-needs`. No scanner flags unmarked claims: **Missing** |
| Signature idea from the business | Prompt-only | needs a before/after benchmark with screenshots: **Missing** |
| One interactive piece, fully working | Prompt-only, partly enforced | `lib/probe.ts` clicks controls and reports dead ones; it does not know which piece is the signature one |
| Drawn inline SVG | Prompt-only | `lib/svgSafe.ts` cleans SVG; nothing measures use |
| Depth and material | Prompt-only | none |
| Scroll story, vanilla only, off under reduced motion and on phones | Prompt-only | no test at 390px or with reduced motion: **Missing** |
| Short opening moment, once per visit, under 1.5 s | Prompt-only | no timing check: **Missing** |
| Type with character | Prompt-only | none |
| Writing in the owner's voice | Prompt-only | none |
| Photography direction | Prompt-only, partly enforced | image host and generation are the engine's (`/api/img`); the look is prompt-only |
| Phone is the main screen | Prompt-only, partly enforced | preview widths 280 to 2560 exist for the owner; no automatic screenshot check: **Missing** |
| Studio finish (favicon, selection colour, footer) | Prompt-only | none |

## Systems (`SYSTEM_CRAFT`)

| Item | Class | Evidence or gap |
|---|---|---|
| Start from a working day per role | Prompt-only | `lib/systemQuality.ts` checks shell, data API use, labels, viewport; not role screens |
| Every record has a life (statuses, allowed moves, history) | Prompt-only | The state machine lives in generated JavaScript. The server stores rows and enforces roles, not transitions: **Missing** as an engine rule |
| Numbers that can be trusted (one function per figure, stock only by movements) | Prompt-only | No server ledger. Totals are computed in the page: **Missing** as an engine rule |
| Speed for repetitive work | Prompt-only | none |
| Connected screens | Prompt-only | none |
| Safe by design (confirm, reverse not delete, no double save) | Prompt-only, partly enforced | Field validation rules are enforced by the server (`INVALID:<field>:<reason>`); double submit and reversal are prompt-only |
| Paper and sharing (80mm, A4, CSV, WhatsApp) | Prompt-only | none |
| Look of a tool | Prompt-only, partly enforced | static checks in `lib/systemQuality.ts` |
| Guided first run | Prompt-only | none |
| Roles and private data | Engine-enforced | server rules for `my_`, `shared_` and per-member permissions (documented in `SYSTEM_DB_DOC`); not re-tested in this pass |

## Edits (`EDIT_CRAFT`)

| Item | Class | Evidence or gap |
|---|---|---|
| Change every place the request touches | Prompt-only | `repairPatches` re-places pairs that did not land; it cannot know about a place the model never touched |
| Keep concept and components | Prompt-only | none; the plan's «10 small edits in a row» test is **Missing** |
| Nothing saved or charged when nothing changed | Engine-enforced | `NO_CHANGE` in the generate route (unit tested 2026-12-15 with a mocked model, not with a real one) |

## Known cost of the craft

Every first build and rebuild sends about 7,900 more characters for a site and 5,600 for a system (roughly 1,500 to 2,200 input tokens). Edits send 569. Output length may grow because the craft asks for more; this has not been measured.

## What has to happen before any row can move to Tested-E2E

1. A benchmark of 8 to 12 fixed briefs (fashion store, restaurant, furniture workshop, engineering firm, services office, agency CRM, POS, multi-role ERP) built before and after the craft with the same model, saving HTML and screenshots. This spends real model credit and needs the owner's budget: **Needs-owner**.
2. A browser test per generated page: every control, 390px and desktop, both directions, reduced motion, console errors.
3. For systems: transitions, stock and money moved to server rules, then tested with two users and two tenants.
