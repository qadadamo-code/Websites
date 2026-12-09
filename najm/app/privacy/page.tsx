'use client';
import { SiteHeader, SiteFooter, PageHead } from '@/components/SiteChrome';
import { useUI } from '@/components/providers';

export default function Privacy() {
  const { t, lang } = useUI();
  const ar = lang === 'ar';
  return (
    <div className="site">
      <SiteHeader />
      <main className="sx">
        <PageHead eyebrow={t('قانوني', 'Legal')} title={t('سياسة الخصوصية', 'Privacy policy')} sub={t('توضح هذه الصفحة البيانات التي نجمعها، وسبب جمعها، وكيف نحميها.', 'What data we collect, why, and how we protect it.')} />
        <article className="prose">
          <p className="upd">{t('آخر تحديث: 9 ديسمبر 2026', 'Last updated: 9 December 2026')}</p>
          {ar ? <>
            <h2>من نحن</h2><p>نجم منصة تديرها بلانت كرييتيف ماركتينج في القاهرة، مصر. للتواصل بخصوص الخصوصية: info@theplanetco.com.</p>
            <h2>البيانات التي نجمعها</h2><ul>
              <li>بيانات الحساب: البريد الإلكتروني، والاسم ورقم الهاتف إن أضفتهما.</li>
              <li>محتوى المشاريع: أوصافك وطلباتك والملفات التي ترفقها والمواقع الناتجة.</li>
              <li>بيانات الدفع: إيصالات التحويل التي ترفعها. لا نجمع أرقام البطاقات أو الحسابات البنكية.</li>
              <li>بيانات الاستخدام: سجل استهلاك النجوم، وآخر دخول، لتشغيل الحساب ومنع إساءة الاستخدام.</li>
              <li>بيانات زوار مواقعك: الطلبات والحجوزات والتقييمات التي يرسلها زوار المواقع المنشورة، وتصل إليك وحدك.</li>
            </ul>
            <h2>كيف نستخدم البيانات</h2><p>نستخدمها لتقديم الخدمة فقط: بناء المشاريع وحفظها ونشرها، وتفعيل الباقات، والدعم الفني، وإرسال الإشعارات التي تطلبها. لا نبيع بياناتك، ولا نستخدمها في الإعلانات، ولا نشاركها مع أي جهة لأغراض تسويقية.</p>
            <h2>مزودو الخدمة</h2><p>تُحفظ البيانات في Supabase داخل الاتحاد الأوروبي، ويُستضاف التطبيق على Vercel. تُرسل أوصاف المشاريع إلى نماذج الذكاء الاصطناعي عبر Vercel AI Gateway لتوليد المحتوى والصور فقط، دون أن تُستخدم لتدريب النماذج.</p>
            <h2>الحماية</h2><ul>
              <li>سياسات أمان على مستوى قاعدة البيانات تمنع أي حساب من قراءة بيانات حساب آخر.</li>
              <li>إيصالات الدفع في مخزن خاص لا يصل إليه إلا صاحبها والإدارة.</li>
              <li>الاتصال مشفر بالكامل، ويمكنك تفعيل الدخول بمفاتيح المرور.</li>
              <li>الملفات المرفقة في المحادثة تُحفظ بروابط عشوائية يصعب تخمينها، فلا ترفق مستندات سرية.</li>
            </ul>
            <h2>حقوقك</h2><p>يمكنك تعديل بيانات حسابك في أي وقت من صفحة الحساب، وطلب نسخة من بياناتك، أو حذف حسابك وكل مشاريعه نهائياً بمراسلتنا. ننفذ طلبات الحذف خلال 14 يوماً.</p>
            <h2>ملفات تعريف الارتباط</h2><p>نستخدم ملفات ضرورية فقط لتسجيل الدخول وحفظ اللغة والمظهر. لا نستخدم ملفات تتبع إعلانية.</p>
          </> : <>
            <h2>Who we are</h2><p>Najm is operated by Planet Creative Marketing in Cairo, Egypt. Privacy contact: info@theplanetco.com.</p>
            <h2>Data we collect</h2><ul>
              <li>Account data: email, and name and phone if you add them.</li>
              <li>Project content: your descriptions, requests, attachments and generated sites.</li>
              <li>Payment data: transfer receipts you upload. We never collect card or bank account numbers.</li>
              <li>Usage data: star usage and last sign-in, to run your account and prevent abuse.</li>
              <li>Your visitors’ data: orders, bookings and reviews sent through your published sites, visible only to you.</li>
            </ul>
            <h2>How we use data</h2><p>Only to provide the service: building, saving and publishing projects, activating plans, support and the notifications you ask for. We do not sell your data, use it for ads, or share it for marketing.</p>
            <h2>Service providers</h2><p>Data is stored with Supabase in the EU and the app is hosted on Vercel. Project descriptions are sent to AI models through Vercel AI Gateway only to generate content and images, and are not used to train models.</p>
            <h2>Protection</h2><ul>
              <li>Database-level security policies stop any account from reading another account’s data.</li>
              <li>Payment receipts are kept in private storage accessible only to their owner and our admins.</li>
              <li>All traffic is encrypted, and you can sign in with passkeys.</li>
              <li>Chat attachments are stored under random, hard-to-guess links; do not attach confidential documents.</li>
            </ul>
            <h2>Your rights</h2><p>Edit your account data anytime, request a copy of your data, or ask us to permanently delete your account and all its projects. Deletion requests are completed within 14 days.</p>
            <h2>Cookies</h2><p>We only use essential cookies for sign-in, language and theme. No advertising trackers.</p>
          </>}
        </article>
      </main>
      <SiteFooter />
    </div>
  );
}
