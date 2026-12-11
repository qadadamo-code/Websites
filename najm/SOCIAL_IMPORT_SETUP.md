# Social import: what works and which keys it needs

"ابدأ من حساباتك على السوشيال ميديا" (/new/import?mode=social) reads public business profiles. Each platform is read the way it allows.

| Platform | How Najm reads it | Key needed (Vercel env, Production) |
|---|---|---|
| Instagram | Meta Graph API, Business Discovery (business and creator accounts only) | `META_ACCESS_TOKEN` + `META_IG_USER_ID` |
| Facebook Page | Meta Graph API, page public fields | `META_ACCESS_TOKEN` (or `META_APP_ID` + `META_APP_SECRET`) |
| YouTube | YouTube Data API v3 when the key is set, otherwise the public page | `YOUTUBE_API_KEY` (optional) |
| TikTok | Public oEmbed endpoint + public page where robots.txt allows | none |
| Telegram, Linktree, Snapchat, Threads, Pinterest, Behance, any website | Public page share tags (Open Graph, JSON-LD), only where robots.txt allows | none |
| WhatsApp (wa.me link) | Number taken from the link | none |
| X, LinkedIn | Not read: no free API and automated reading is not allowed | — |

Without the Meta keys, Instagram and Facebook links show "غير متاح الآن" and the client can upload the logo and write the bio.

## Meta keys
1. A Meta app (developers.facebook.com) of type Business, with Instagram Graph API and Pages access.
2. An Instagram professional account connected to a Facebook Page that the app can manage. Its numeric id is `META_IG_USER_ID`.
3. A long-lived token for that account with `instagram_basic`, `pages_show_list`, `pages_read_engagement` (and `business_management` if the page is in a Business Manager): `META_ACCESS_TOKEN`.
4. Reading other businesses' Facebook Pages needs the app feature "Page Public Metadata Access" (Meta app review).
Keys go in Vercel → najm → Settings → Environment Variables. Never in chat.

## YouTube key
Google Cloud console → enable "YouTube Data API v3" → Credentials → API key (restrict it to that API) → `YOUTUBE_API_KEY`.

Images (logo, cover, up to 8 post photos) are copied into the client's own folder in `najm-uploads`, so the site never depends on links that expire.
The AI brand read (logo colours, field, tagline, suggested logo animations) uses the fast model, is free for the client and limited to 20 reads per hour per account.
