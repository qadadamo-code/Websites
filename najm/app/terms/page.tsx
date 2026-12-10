'use client';
import { SiteHeader, SiteFooter, PageHero } from '@/components/SiteChrome';
import Link from 'next/link';
import { useUI } from '@/components/providers';

export default function Terms() {
  const { t, lang } = useUI();
  return (
    <div className="site pg">
      <SiteHeader />
      <main>
        <PageHero pill={t('قانوني', 'Legal')} title={t('شروط الاستخدام', 'Terms of use')} sub={t('باستخدامك نجم فإنك توافق على الشروط التالية.', 'By using Najm you agree to the following terms.')} />
        <article className="prose sx lgp">
          <p className="upd">{t('آخر تحديث: 10 ديسمبر 2026', 'Last updated: 10 December 2026')}</p>
          {lang === 'ar' ? <>
            <h2>من نحن</h2><p>نجم خدمة يملكها ويشغّلها محمد تيسير مصطفى قداده، تحت الاسم التجاري «بلانت كرييتيف ماركتينج» (Planet Creative Marketing)، وموقعها theplanetco.com. كلمة «نحن» في هذه الشروط تعني مالك الخدمة باسمه التجاري.</p>
            <h2>الحساب</h2><p>أنت مسؤول عن سرية بيانات دخولك وعن كل ما يتم عبر حسابك. يجب أن تكون المعلومات التي تقدمها صحيحة.</p>
            <h2>ملكية المحتوى</h2><p>المواقع التي تبنيها ومحتواها ملك لك. تمنحنا الإذن بحفظها واستضافتها ونشرها لتقديم الخدمة فقط.</p>
            <h2>الاستخدام المقبول</h2><p>يُمنع استخدام نجم لبناء مواقع احتيالية أو مخالفة للقانون أو تنتحل صفة جهات أخرى أو تجمع بيانات الدفع أو كلمات المرور بطرق مضللة. يحق لنا إيقاف أي حساب أو موقع يخالف ذلك.</p>
            <h2>النجوم والباقات</h2><p>تُخصم النجوم حسب الاستهلاك الفعلي لكل طلب مكتمل. مدة الباقة 30 يوماً من التفعيل. يمكن طلب استرداد المبلغ خلال 14 يوماً من الدفع وفق <Link href="/refund">سياسة الاسترداد والإلغاء</Link>.</p>
            <h2>الدفع بالبطاقة</h2><p>مدفوعات البطاقة وPayPal تتم عبر Paddle.com، وهي البائع المسجَّل (Merchant of Record) لهذه الطلبات. تتولى Paddle تحصيل المبلغ والضرائب وخدمة العملاء الخاصة بالدفع والاسترداد، وتُحتسب الأسعار فيها بالدولار الأمريكي. اشتراك البطاقة يتجدد تلقائياً كل 30 يوماً حتى تلغيه من حسابك.</p>
            <h2>الذكاء الاصطناعي</h2><p>المحتوى والصور مولّدة آلياً، وقد تحتاج إلى مراجعة. راجع الأسعار والعناوين والمعلومات القانونية في موقعك قبل نشره.</p>
            <h2>توفر الخدمة</h2><p>نعمل على أن تكون الخدمة متاحة دائماً، لكننا لا نضمن خلوها من الانقطاع. نحتفظ بنسخ احتياطية من المشاريع بانتظام.</p>
            <h2>التواصل</h2><p>لأي استفسار: info@theplanetco.com أو واتساب من صفحة الدعم.</p>
          </> : <>
            <h2>Who we are</h2><p>Najm is owned and operated by Mohammed T. Qadada, trading as Planet Creative Marketing (theplanetco.com). “We” in these terms means the owner under that trading name.</p>
            <h2>Account</h2><p>You are responsible for keeping your credentials safe and for all activity under your account. Information you provide must be accurate.</p>
            <h2>Content ownership</h2><p>The sites you build and their content belong to you. You grant us permission to store, host and publish them only to provide the service.</p>
            <h2>Acceptable use</h2><p>You may not use Najm to build fraudulent or illegal sites, impersonate others, or collect payment details or passwords deceptively. We may suspend any account or site that does.</p>
            <h2>Stars and plans</h2><p>Stars are charged by the actual usage of each completed request. A plan lasts 30 days from activation. Refunds can be requested within 14 days of payment under the <Link href="/refund">Refund and cancellation policy</Link>.</p>
            <h2>Card payments</h2><p>Card and PayPal orders are processed by our online reseller Paddle.com. Paddle.com is the Merchant of Record for those orders; it handles payment, taxes, and payment-related customer service and returns. Card prices are in US dollars. Card subscriptions renew automatically every 30 days until you cancel from your account.</p>
            <h2>AI output</h2><p>Content and images are generated automatically and may need review. Check prices, addresses and legal information on your site before publishing.</p>
            <h2>Availability</h2><p>We aim for continuous availability but cannot guarantee it is uninterrupted. Projects are backed up regularly.</p>
            <h2>Contact</h2><p>info@theplanetco.com or WhatsApp from the support page.</p>
          </>}
        </article>
      </main>
      <SiteFooter />
    </div>
  );
}
