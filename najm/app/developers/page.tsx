'use client';
import Link from 'next/link';
import { SiteHeader, SiteFooter, PageHero } from '@/components/SiteChrome';
import { useUI } from '@/components/providers';

const BASE = 'https://najm.theplanetco.com/api/v1';

const Code = ({ children }: { children: string }) => (
  <pre dir="ltr" style={{ background: 'var(--card-2)', border: '1px solid var(--line-2)', borderRadius: 14, padding: '14px 16px', overflowX: 'auto', fontFamily: 'ui-monospace,monospace', fontSize: 13, lineHeight: 1.6, textAlign: 'left', whiteSpace: 'pre', margin: '10px 0 0' }}>{children}</pre>
);

export default function Developers() {
  const { t } = useUI();
  const eps: { m: string; path: string; ar: string; en: string; curl: string; out: string }[] = [
    { m: 'GET', path: '/me', ar: 'بيانات حسابك: الاسم والبريد والباقة ورصيد النجوم.', en: 'Your account: name, email, plan and star balance.',
      curl: `curl ${BASE}/me \\\n  -H "Authorization: Bearer najm_sk_YOUR_KEY"`,
      out: `{\n  "data": {\n    "id": "6f1c…",\n    "email": "you@example.com",\n    "name": "Mona",\n    "company": "Mona Bakery",\n    "plan": "pro",\n    "plan_expires_at": "2027-01-09T10:00:00Z",\n    "stars": 8450\n  }\n}` },
    { m: 'GET', path: '/projects', ar: 'كل مشاريعك، الأحدث تعديلاً أولاً، مع رابط الموقع المنشور.', en: 'All your projects, most recently updated first, with the live address.',
      curl: `curl ${BASE}/projects \\\n  -H "Authorization: Bearer najm_sk_YOUR_KEY"`,
      out: `{\n  "data": [\n    {\n      "id": "1b2c…",\n      "name": "Mona Bakery",\n      "slug": "mona-bakery",\n      "kind": "website",\n      "published": true,\n      "domain": null,\n      "archived": false,\n      "live_url": "https://najm-six.vercel.app/s/mona-bakery",\n      "created_at": "2026-11-02T09:12:00Z",\n      "updated_at": "2026-12-08T17:40:00Z"\n    }\n  ]\n}` },
    { m: 'GET', path: '/projects/{id}', ar: 'مشروع واحد: الاسم والرابط المختصر وحالة النشر والرابط المنشور وآخر تعديل.', en: 'One project: name, slug, published state, live address and last update.',
      curl: `curl ${BASE}/projects/PROJECT_ID \\\n  -H "Authorization: Bearer najm_sk_YOUR_KEY"`,
      out: `{\n  "data": {\n    "id": "1b2c…",\n    "name": "Mona Bakery",\n    "slug": "mona-bakery",\n    "published": true,\n    "published_at": "2026-11-03T12:00:00Z",\n    "live_url": "https://najm-six.vercel.app/s/mona-bakery",\n    "updated_at": "2026-12-08T17:40:00Z"\n  }\n}` },
    { m: 'GET', path: '/projects/{id}/orders', ar: 'الطلبات التي استقبلها موقعك المنشور، الأحدث أولاً.', en: 'Orders your published site received, newest first.',
      curl: `curl "${BASE}/projects/PROJECT_ID/orders?since=2026-12-01T00:00:00Z&limit=100" \\\n  -H "Authorization: Bearer najm_sk_YOUR_KEY"`,
      out: `{\n  "data": [\n    {\n      "id": 5521,\n      "type": "order",\n      "status": "new",\n      "total": 340,\n      "data": { "items": [ … ], "customer": { … } },\n      "created_at": "2026-12-09T19:05:11Z"\n    }\n  ],\n  "count": 1\n}` },
  ];
  const errs: [string, string, string, string][] = [
    ['400', 'bad_request', 'معامل غير صحيح في الطلب.', 'A query parameter is not valid.'],
    ['401', 'invalid', 'المفتاح مفقود أو غير صحيح أو ملغى.', 'The key is missing, wrong or revoked.'],
    ['403', 'plan', 'الواجهة متاحة في باقتي «احترافي» و«أعمال» فقط.', 'The API is available on Pro and Business only.'],
    ['404', 'not_found', 'المشروع غير موجود أو ليس من مشاريعك.', 'The project does not exist or is not yours.'],
    ['429', 'rate', 'تجاوزت 120 طلباً في الدقيقة لهذا المفتاح.', 'More than 120 requests a minute on this key.'],
  ];

  return (
    <div className="site pg">
      <SiteHeader />
      <main>
        <PageHero pill={t('المطورون', 'Developers')} title={t('واجهة نجم البرمجية', 'The Najm API')}
          sub={t('اقرأ مشاريعك وطلبات مواقعك المنشورة من برنامجك أو من أدوات الأتمتة، بمفتاح خاص من حسابك.', 'Read your projects and the orders of your published sites from your own code or automation tools, with a private key from your account.')} />
        <section className="sx" style={{ maxWidth: 900, display: 'grid', gap: 18, paddingBottom: 60 }}>
          <div className="card">
            <h3>{t('البداية', 'Getting started')}</h3>
            <p>{t('1. افتح حسابك ثم تبويب «المطورون» وأنشئ مفتاحاً. يظهر المفتاح مرة واحدة فقط، فانسخه واحفظه في مكان آمن.', '1. Open your account, go to the Developers tab and create a key. The key is shown once only, so copy it and keep it somewhere safe.')}</p>
            <p>{t('2. أرسل المفتاح في ترويسة Authorization مع كل طلب. لا تضعه في صفحة يراها الزوار أو في كود يعمل داخل المتصفح.', '2. Send the key in the Authorization header with every request. Never put it in a page visitors can see or in code that runs in the browser.')}</p>
            <p>{t('3. الواجهة للقراءة فقط، ومتاحة في باقتي «احترافي» و«أعمال». الحد 120 طلباً في الدقيقة لكل مفتاح.', '3. The API is read only and available on Pro and Business. The limit is 120 requests a minute per key.')}</p>
            <Code>{`Authorization: Bearer najm_sk_YOUR_KEY`}</Code>
            <p style={{ marginTop: 12 }}>{t('العنوان الأساسي:', 'Base address:')} <code dir="ltr">{BASE}</code></p>
            <p>{t('وصف الواجهة الكامل بصيغة OpenAPI 3.1 لاستخدامه في Postman أو Swagger أو مولّدات الكود:', 'The full API description in OpenAPI 3.1, for Postman, Swagger or code generators:')} <a href="/api/v1/openapi.json" dir="ltr">{BASE}/openapi.json</a></p>
            <div style={{ marginTop: 14 }}><Link href="/account?tab=developers" className="btn btn-mint sm">{t('إنشاء مفتاح من حسابك', 'Create a key in your account')}</Link></div>
          </div>

          {eps.map((e) => (
            <div key={e.path} className="card">
              <h3 dir="ltr" style={{ textAlign: 'start' }}><span className="badge" style={{ marginInlineEnd: 8 }}>{e.m}</span><code>/api/v1{e.path}</code></h3>
              <p>{t(e.ar, e.en)}</p>
              {e.path.endsWith('/orders') && (
                <table className="table" style={{ marginTop: 10 }}>
                  <thead><tr><th>{t('المعامل', 'Parameter')}</th><th>{t('الوصف', 'Description')}</th></tr></thead>
                  <tbody>
                    <tr><td dir="ltr"><code>since</code></td><td>{t('تاريخ ووقت بصيغة ISO 8601. يعيد ما وصل بعده فقط، وهو مناسب للمزامنة الدورية.', 'An ISO 8601 date and time. Returns only what arrived after it, handy for periodic sync.')}</td></tr>
                    <tr><td dir="ltr"><code>limit</code></td><td>{t('عدد النتائج من 1 إلى 200. الافتراضي 50.', 'Number of results from 1 to 200. Default 50.')}</td></tr>
                    <tr><td dir="ltr"><code>type</code></td><td>{t('order افتراضياً، أو booking أو contact أو review أو whatsapp أو visit، أو all لكل الأنواع.', 'order by default, or booking, contact, review, whatsapp, visit, or all for every type.')}</td></tr>
                  </tbody>
                </table>
              )}
              <Code>{e.curl}</Code>
              <Code>{e.out}</Code>
            </div>
          ))}

          <div className="card">
            <h3>{t('حدود الاستخدام', 'Rate limits')}</h3>
            <p>{t('كل رد يحمل ترويسات توضح الحد والمتبقي ووقت إعادة الضبط. عند تجاوز الحد يصلك الرمز 429 مع Retry-After بالثواني.', 'Every response carries headers with the limit, what is left and the reset time. Past the limit you get 429 with Retry-After in seconds.')}</p>
            <Code>{`x-ratelimit-limit: 120\nx-ratelimit-remaining: 117\nx-ratelimit-reset: 1765390860`}</Code>
          </div>

          <div className="card">
            <h3>{t('الأخطاء', 'Errors')}</h3>
            <p>{t('تعود الأخطاء بالشكل التالي:', 'Errors come back in this shape:')}</p>
            <Code>{`{ "error": { "code": "invalid", "message": "Missing, invalid or revoked API key." } }`}</Code>
            <table className="table" style={{ marginTop: 10 }}>
              <thead><tr><th>HTTP</th><th>code</th><th>{t('المعنى', 'Meaning')}</th></tr></thead>
              <tbody>{errs.map(([h, c, ar, en]) => <tr key={c}><td dir="ltr">{h}</td><td dir="ltr"><code>{c}</code></td><td>{t(ar, en)}</td></tr>)}</tbody>
            </table>
          </div>

          <div className="card">
            <h3>{t('مثال: مزامنة الطلبات كل خمس دقائق', 'Example: sync orders every five minutes')}</h3>
            <p>{t('احفظ وقت آخر طلب وصلك، ثم اطلب ما بعده فقط.', 'Keep the time of the last order you received, then ask only for what came after it.')}</p>
            <Code>{`const res = await fetch(
  "${BASE}/projects/PROJECT_ID/orders?since=" + encodeURIComponent(lastSeen),
  { headers: { Authorization: "Bearer " + process.env.NAJM_API_KEY } }
);
const { data } = await res.json();
if (data.length) lastSeen = data[0].created_at;`}</Code>
          </div>

          <div className="card">
            <h3>{t('الأمان', 'Security')}</h3>
            <p>{t('نحفظ بصمة المفتاح فقط ولا نحفظ المفتاح نفسه، لذلك لا يمكن عرضه مرة أخرى. إن ظننت أن مفتاحاً تسرّب فألغِه من حسابك فوراً وأنشئ غيره.', 'We keep only a fingerprint of the key, never the key itself, so it cannot be shown again. If you think a key leaked, revoke it from your account at once and create a new one.')}</p>
            <div style={{ marginTop: 14 }}><Link href="/account?tab=developers" className="btn btn-mint sm">{t('إدارة مفاتيحك', 'Manage your keys')}</Link></div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
