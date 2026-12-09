'use client';
import { SiteHeader, SiteFooter, PageHead } from '@/components/SiteChrome';
import { useUI } from '@/components/providers';

export default function Terms() {
  const { t, lang } = useUI();
  return (
    <div className="site">
      <SiteHeader />
      <main className="sx">
        <PageHead eyebrow={t('قانوني', 'Legal')} title={t('شروط الاستخدام', 'Terms of use')} sub={t('باستخدامك نجم فإنك توافق على الشروط التالية.', 'By using Najm you agree to the following terms.')} />
        <article className="prose">
          <p className="upd">{t('آخر تحديث: 9 ديسمبر 2026', 'Last updated: 9 December 2026')}</p>
          {lang === 'ar' ? <>
            <h2>الحساب</h2><p>أنت مسؤول عن سرية بيانات دخولك وعن كل ما يتم عبر حسابك. يجب أن تكون المعلومات التي تقدمها صحيحة.</p>
            <h2>ملكية المحتوى</h2><p>المواقع التي تبنيها ومحتواها ملك لك. تمنحنا الإذن بحفظها واستضافتها ونشرها لتقديم الخدمة فقط.</p>
            <h2>الاستخدام المقبول</h2><p>يُمنع استخدام نجم لبناء مواقع احتيالية أو مخالفة للقانون أو تنتحل صفة جهات أخرى أو تجمع بيانات الدفع أو كلمات المرور بطرق مضللة. يحق لنا إيقاف أي حساب أو موقع يخالف ذلك.</p>
            <h2>النجوم والباقات</h2><p>تُخصم النجوم حسب الاستهلاك الفعلي لكل طلب مكتمل. مدة الباقة 30 يوماً من التفعيل. المبالغ المدفوعة غير قابلة للاسترداد بعد استخدام نجوم الباقة، ويمكن طلب الاسترداد خلال 7 أيام إذا لم تُستخدم.</p>
            <h2>الذكاء الاصطناعي</h2><p>المحتوى والصور مولّدة آلياً، وقد تحتاج إلى مراجعة. راجع الأسعار والعناوين والمعلومات القانونية في موقعك قبل نشره.</p>
            <h2>توفر الخدمة</h2><p>نعمل على أن تكون الخدمة متاحة دائماً، لكننا لا نضمن خلوها من الانقطاع. نحتفظ بنسخ احتياطية من المشاريع بانتظام.</p>
            <h2>التواصل</h2><p>لأي استفسار: info@theplanetco.com أو واتساب من صفحة الدعم.</p>
          </> : <>
            <h2>Account</h2><p>You are responsible for keeping your credentials safe and for all activity under your account. Information you provide must be accurate.</p>
            <h2>Content ownership</h2><p>The sites you build and their content belong to you. You grant us permission to store, host and publish them only to provide the service.</p>
            <h2>Acceptable use</h2><p>You may not use Najm to build fraudulent or illegal sites, impersonate others, or collect payment details or passwords deceptively. We may suspend any account or site that does.</p>
            <h2>Stars and plans</h2><p>Stars are charged by the actual usage of each completed request. A plan lasts 30 days from activation. Payments are non-refundable once plan stars are used; refunds can be requested within 7 days if unused.</p>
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
