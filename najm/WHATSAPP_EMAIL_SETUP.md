# WhatsApp and email: setup checklist

Everything below switches on by itself once its environment variables exist in Vercel
(Project, Settings, Environment Variables, Production). Until then each feature is skipped quietly:
no errors, no failed requests, the site and the hub keep working.

After adding or changing any variable, **redeploy** (Deployments, latest, Redeploy). Server variables are read
at run time, but `NEXT_PUBLIC_*` variables are baked into the browser code at build time.

## 0. Already required (check they exist)

| Variable | What it is | Notes |
|---|---|---|
| `NAJM_CRON_SECRET` | Server secret for privileged database calls | Must equal `najm_settings.cron_secret` in Supabase. Without it: no alerts, no webhooks, no emails, no assistant bookings. |
| `CRON_SECRET` | Vercel Cron bearer token (16+ characters) | Vercel sends it to `/api/cron/report` every night at 20:00 UTC (10 PM Cairo). |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service key | Needed only for "sign in with WhatsApp". |
| `NEXT_PUBLIC_SITE_URL` | Optional, default `https://najm.theplanetco.com` | Used in links inside emails and WhatsApp messages. |

Also run `supabase/schema_v28_integrations.sql` once in the Supabase SQL editor (webhooks, calendar feed,
assistant bookings, report emails, low-balance and expiry emails all need it).

## 1. Email (SMTP), owner adds `SMTP_PASS`

| Variable | Where to get it | Example |
|---|---|---|
| `SMTP_HOST` | Your mail provider's SMTP server (Google Workspace: `smtp.gmail.com`; Zoho: `smtp.zoho.com`; cPanel hosting: `mail.yourdomain.com`) | `smtp.gmail.com` |
| `SMTP_PORT` | `465` (SSL, default) or `587` (STARTTLS) | `465` |
| `SMTP_USER` | The full mailbox address that sends | `info@theplanetco.com` |
| `SMTP_PASS` | The mailbox password. For Google Workspace use an **App Password** (Google Account, Security, 2-Step Verification, App passwords), not the normal password | (secret, never commit) |
| `MAIL_FROM` | Optional display sender; must be the same mailbox or an allowed alias | `"Najm" <info@theplanetco.com>` |
| `ADMIN_EMAIL` | Optional, internal alerts inbox, default `info@theplanetco.com` | |

Email is on when `SMTP_HOST`, `SMTP_USER` and `SMTP_PASS` all exist (`mailReady()` in `lib/mail.ts`). Then:

- Internal alerts to `ADMIN_EMAIL`: new signup, new payment receipt, new card subscription (already existed).
- Payment receipt and activation emails to customers (already existed).
- **Nightly report by email** to each site owner (and the weekly report on Thursday), for published projects with the automatic report on. Owners can turn email off per project in the hub, tab "الربط / Integrations".
- **Low balance email**: once when a paid user's stars drop under 300; it re-arms after they top up to 300 or more.
- **Plan expiry email**: once, 3 days before `plan_expires_at` (not for active card subscriptions, which renew by themselves).
- The in-site notifications (bell) keep working as before, with or without email.

Deliverability: add SPF and DKIM for the sending domain at your DNS provider (your mail provider shows the
records), otherwise emails may land in spam.

Quick test after adding the variables: create a new account (the admin inbox should receive "مستخدم جديد سجّل في نجم").

## 2. WhatsApp Cloud API (Meta), owner adds `WA_TOKEN` and `WA_PHONE_ID`

Where: [Meta for Developers](https://developers.facebook.com), your app, WhatsApp, API Setup; and
Business Settings for the permanent token.

| Variable | Where to get it | Turns on |
|---|---|---|
| `WA_TOKEN` | A **permanent System User token** (Business Settings, Users, System users, Generate token, permissions `whatsapp_business_messaging` and `whatsapp_business_management`). The temporary 24 hour token from API Setup stops working the next day | All sending |
| `WA_PHONE_ID` | API Setup, "Phone number ID" (a long number, not the phone number itself) | All sending |
| `WA_APP_SECRET` | App settings, Basic, "App secret" | **Required for inbound messages.** Without it the webhook refuses every incoming message (number linking, tap to confirm, owner chat with Najm), because anyone could fake them |
| `WA_VERIFY_TOKEN` | Any random string you choose; enter the same string in WhatsApp, Configuration, Webhook | Lets Meta verify the webhook `https://najm.theplanetco.com/api/wa` (subscribe to the `messages` field) |
| `NEXT_PUBLIC_NAJM_WA` | The Najm WhatsApp number in international digits, no plus, e.g. `201203101104` | "Open WhatsApp and send the code" buttons, tap to confirm sign-in. Needs a redeploy |
| `WA_ALERT_TEMPLATE` | Name of an approved **Utility** template with one body variable `{{1}}`, language Arabic. Example body: `تنبيه من نجم: {{1}}` | Alerts and reports outside the 24 hour window (otherwise WhatsApp only delivers free text to people who wrote to Najm in the last 24 hours) |
| `WA_ALERT_LANG` | Optional template language code, default `ar` | |
| `WA_OTP_TEMPLATE` | Name of an approved **Authentication** template with a "Copy code" button | Sending verification codes by WhatsApp |
| `WA_OTP_LANG` | Optional, default `ar` | |
| `WA_GRAPH_URL` | Optional, default `https://graph.facebook.com/v21.0` | |

What switches on once `WA_TOKEN` and `WA_PHONE_ID` exist (`waReady()` in `lib/wa.ts`):

- **New order, booking and review alerts** to owners who linked and verified their number and have the WhatsApp add-on active (`/api/track`, also bookings made by the site assistant).
- **Confirmed online payment alerts** (`lib/payServer.ts`).
- **Nightly and weekly reports** on WhatsApp for the same owners (`/api/cron/report`).
- **Payment receipt and activation messages** to customers (`/api/billing/notify`).
- **Verification codes**: by template when `WA_OTP_TEMPLATE` is set; tap to confirm when `NEXT_PUBLIC_NAJM_WA` and `WA_APP_SECRET` are set; sign in with WhatsApp additionally needs `SUPABASE_SERVICE_ROLE_KEY`.
- **Owner chat with Najm on WhatsApp** (`/api/wa`), needs `WA_APP_SECRET` and the webhook.

Safety built in: every WhatsApp call has a 10 second timeout and never throws, so a Meta outage or a wrong token
cannot break an order, a payment or the nightly job; failures are written to the Vercel logs as `wa send`.

Quick test: in the hub, tab "واتساب", link your number and send the code from your phone; then place a test order
on a published site and check that the alert arrives.

## 3. Webhooks, calendar and assistant bookings (no variables)

These need only `NAJM_CRON_SECRET` and the v28 SQL file:

- Hub, tab "الربط / Integrations": webhook links (signed with `X-Najm-Signature: sha256=<HMAC-SHA256 of the body>`), a test button and last delivery status.
- Private bookings calendar link (`/api/ics/<token>.ics`) for Google, Apple and Outlook, replaceable at any time.
- Booking hours for the site assistant; the assistant then offers only free times and records bookings in the hub.
- Printable invoice per order (button "فاتورة" in the Orders tab).

## الدخول بحساب Google لعملاء المواقع (اختياري)

يظهر زر «المتابعة بحساب Google» في صفحة حساب العميل بعد إضافة متغيرين في Vercel:

1. في Google Cloud Console: APIs & Services > Credentials > Create credentials > OAuth client ID، والنوع Web application.
2. في Authorized redirect URIs أضف: `https://najm-six.vercel.app/s/google.cb` (أو عنوان المواقع إن تغيّر `NEXT_PUBLIC_SITES_HOST`).
3. في OAuth consent screen: اسم التطبيق «نجم»، والنطاقات email وprofile وopenid فقط.
4. في Vercel أضف `GOOGLE_CLIENT_ID` و`GOOGLE_CLIENT_SECRET` ثم أعد النشر.

التحقق بخطوتين لعملاء المواقع يعمل بعد تفعيل واتساب أو البريد أعلاه، لأنه يرسل الرمز بأحدهما.

## تعديل المواقع من واتساب: خطوات التفعيل بالترتيب

بعد هذه الخطوات، أي صاحب موقع في نجم يربط رقمه ويرسل لرقم نجم على واتساب رسالة نصية أو فويس مثل «غيّر سعر الكنافة لـ 130»،
فيمرّ طلبه بنفس طريق محادثة بناء المواقع (نفس النموذج والمراجعة والمسودات وسجل النسخ وخصم النجوم حسب الاستهلاك)، ويصله الرد والرابط على واتساب خلال دقيقة إلى ثلاث.

### ما تفعله في Meta (مرة واحدة)
1. افتح developers.facebook.com، ثم My Apps، ثم Create App، واختر النوع Business، واربطه بحساب Business Manager الخاص بـ Planet.
2. داخل التطبيق: Add product، ثم WhatsApp، ثم Set up.
3. في WhatsApp ثم API Setup: أضف رقم نجم الحقيقي (Add phone number) وأكّده بالرسالة أو الاتصال. **الرقم يجب ألا يكون مفعّلاً على تطبيق واتساب العادي أو واتساب بزنس على الموبايل** (أو استخدم ميزة الربط المشترك إن ظهرت لك).
4. انسخ **Phone number ID** (رقم طويل تحت الرقم، وليس رقم الهاتف نفسه).
5. التوكن الدائم: Business Settings، ثم Users، ثم System users، ثم Add (دور Admin)، ثم Add assets واختر التطبيق بصلاحية كاملة، ثم Generate new token مع الصلاحيتين `whatsapp_business_messaging` و`whatsapp_business_management` ومدة Never. انسخ التوكن.
6. App secret: من التطبيق App settings، ثم Basic، ثم App secret، ثم Show.
7. اختر كلمة تحقق من عندك (أي نص عشوائي طويل، مثلاً 30 حرفاً) واحفظها، هذه هي `WA_VERIFY_TOKEN`.

### ما تضيفه في Vercel (مشروع najm، Settings، Environment Variables، بيئة Production)
لا تلصق أي قيمة منها في المحادثة.

| الاسم | القيمة |
|---|---|
| `WA_TOKEN` | التوكن الدائم من الخطوة 5 |
| `WA_PHONE_ID` | Phone number ID من الخطوة 4 |
| `WA_APP_SECRET` | App secret من الخطوة 6 |
| `WA_VERIFY_TOKEN` | كلمة التحقق من الخطوة 7 |
| `NEXT_PUBLIC_NAJM_WA` | رقم نجم بالأرقام الدولية بدون +، مثل `201203101104` |

ثم Deployments، آخر نشر، Redeploy (لازم بعد إضافة `NEXT_PUBLIC_NAJM_WA`).

### ربط الـ Webhook في Meta (بعد إعادة النشر)
1. WhatsApp، ثم Configuration، ثم Webhook، ثم Edit.
2. Callback URL: `https://najm.theplanetco.com/api/wa`
3. Verify token: نفس قيمة `WA_VERIFY_TOKEN`، ثم Verify and save.
4. تحت Webhook fields فعّل الحقل `messages` (Subscribe).
5. لاستقبال رسائل من أي رقم وليس أرقام الاختبار فقط: حوّل التطبيق إلى Live (App mode) وأكمل توثيق النشاط التجاري إن طلبه Meta.

### كيف يستعمله صاحب الموقع
1. يدخل نجم، المشروع، «إدارة البزنس»، تبويب «واتساب»، يكتب رقمه فيظهر له كود من 6 أرقام.
2. يرسل الكود من نفس الرقم إلى رقم نجم على واتساب. هكذا يثبت أن الرقم رقمه، فلا يستطيع أحد آخر تعديل موقعه من رقم غريب.
   الكود صالح 30 دقيقة، ويُلغى بعد 5 محاولات خاطئة.
3. يرسل طلب التعديل نصاً أو فويس. للتبديل بين مواقعه يكتب «اشتغل على موقع ...».

شروط الحساب: باقة مدفوعة، ورصيد نجوم كافٍ (التعديل يُخصم حسب الاستهلاك مثل المحادثة)، وإضافة واتساب مفعّلة (`/billing?plan=wa`).
إن كانت عند الموقع مسودة مفتوحة، أو وجد الفحص في التعديل مشكلة خطيرة على موقع منشور، يُحفظ التعديل مسودة ولا يتغيّر الموقع المنشور.

اختياري لاحقاً: `WA_ALERT_TEMPLATE` و`WA_OTP_TEMPLATE` (قوالب معتمدة من Meta) لرسائل التنبيه والأكواد خارج نافذة الـ24 ساعة. التعديل من واتساب لا يحتاجهما لأن الرد يكون داخل المحادثة نفسها.
