'use client';
import Link from 'next/link';
import { SiteHeader, SiteFooter, PageHero } from '@/components/SiteChrome';
import { useUI } from '@/components/providers';

export default function Refund() {
  const { t, lang } = useUI();
  return (
    <div className="site pg">
      <SiteHeader />
      <main>
        <PageHero pill={t('قانوني', 'Legal')} title={t('سياسة الاسترداد والإلغاء', 'Refund and cancellation policy')} sub={t('متى تسترد ما دفعته، وكيف تلغي اشتراكك، وكم يستغرق ذلك.', 'When you get your money back, how to cancel, and how long it takes.')} />
        <article className="prose sx lgp">
          <p className="upd">{t('آخر تحديث: 10 ديسمبر 2026', 'Last updated: 10 December 2026')}</p>
          {lang === 'ar' ? <>
            <h2>الاسترداد خلال 14 يوماً</h2>
            <p>يمكنك طلب استرداد كامل المبلغ خلال 14 يوماً من تاريخ الدفع. ينطبق ذلك على الاشتراك الأول وعلى كل تجديد، وعلى الباقات وإضافة فريق واتساب.</p>
            <p>إذا استُهلك جزء من نجوم الباقة قبل الطلب، نراجع الطلب خلال يومي عمل، وقد نخصم قيمة ما استُهلك فعلاً ونعيد الباقي.</p>
            <h2>إلغاء الاشتراك</h2>
            <p>تستطيع إلغاء اشتراكك في أي وقت. اشتراك البطاقة يُلغى من صفحة حسابك عبر «إدارة الاشتراك والبطاقة»، فيتوقف التجديد التلقائي وتبقى باقتك فعّالة حتى نهاية مدتها. اشتراك التحويل (إنستاباي، فودافون كاش، التحويل البنكي) لا يتجدد تلقائياً، فلا يحتاج إلى إلغاء.</p>
            <p>بعد انتهاء المدة يعود حسابك إلى الباقة المجانية، وتبقى مشاريعك وبياناتك محفوظة.</p>
            <h2>كيف تطلب الاسترداد</h2>
            <p>أرسل طلبك إلى info@theplanetco.com من البريد المسجَّل في حسابك، أو من محادثة الدعم داخل نجم، واذكر تاريخ الدفع وطريقته. نرد خلال يومي عمل.</p>
            <h2>مدة وصول المبلغ</h2>
            <p>يعود المبلغ إلى وسيلة الدفع نفسها. مدفوعات البطاقة وPayPal تعالجها Paddle، وهي البائع المسجَّل لهذه العمليات، ويظهر المبلغ في حسابك خلال 5 إلى 10 أيام عمل حسب البنك. مدفوعات إنستاباي وفودافون كاش والتحويل البنكي نعيدها خلال 5 أيام عمل.</p>
            <h2>النجوم وبلاغات الأخطاء</h2>
            <p>إذا ظهر خطأ في بناء أو تعديل، استخدم «الإبلاغ عن خطأ» داخل المشروع خلال 72 ساعة. نصلح الخطأ مجاناً أو نعيد النجوم التي خُصمت على تلك العملية. هذا التعويض بالنجوم مستقل عن استرداد المبلغ المدفوع.</p>
            <h2>حالات لا يشملها الاسترداد</h2>
            <p>لا نعيد المبلغ بعد مرور 14 يوماً على الدفع، ولا عند إيقاف الحساب بسبب مخالفة <Link href="/terms">شروط الاستخدام</Link>.</p>
            <h2>النطاقات</h2><p>إن تعذّر تسجيل النطاق الذي طلبته يُعاد المبلغ كاملاً. بعد تسجيل النطاق باسمك لا يُسترد ثمنه، لأن جهة التسجيل لا تعيده.</p>
            <h2>التواصل</h2><p>info@theplanetco.com أو محادثة الدعم داخل نجم.</p>
          </> : <>
            <h2>Refunds within 14 days</h2>
            <p>You can request a full refund within 14 days of the payment date. This applies to your first subscription and to every renewal, for plans and for the WhatsApp team add-on.</p>
            <p>If part of the plan’s stars was used before the request, we review it within two business days and may deduct the value actually used and refund the rest.</p>
            <h2>Cancelling a subscription</h2>
            <p>You can cancel at any time. Card subscriptions are cancelled from your account page under “Manage subscription & card”: automatic renewal stops and your plan stays active until the end of its period. Transfer payments (InstaPay, Vodafone Cash, bank transfer) do not renew automatically, so there is nothing to cancel.</p>
            <p>When the period ends your account returns to the free plan and your projects and data stay saved.</p>
            <h2>How to request a refund</h2>
            <p>Email info@theplanetco.com from the address registered on your account, or use the support chat inside Najm, and mention the payment date and method. We reply within two business days.</p>
            <h2>How long it takes</h2>
            <p>The money returns to the same payment method. Card and PayPal payments are processed by Paddle, the Merchant of Record for those orders, and appear in your account within 5 to 10 business days depending on your bank. InstaPay, Vodafone Cash and bank transfer payments are returned within 5 business days.</p>
            <h2>Stars and problem reports</h2>
            <p>If a build or edit has a defect, use “Report a problem” inside the project within 72 hours. We fix it for free or return the stars charged for that request. This star compensation is separate from refunding money paid.</p>
            <h2>What is not covered</h2>
            <p>We do not refund after 14 days from payment, or when an account is suspended for breaking the <Link href="/terms">Terms of use</Link>.</p>
            <h2>Domains</h2><p>If the domain you ordered cannot be registered, you are refunded in full. Once a domain is registered in your name its price is not refundable, because the registry does not return it.</p>
            <h2>Contact</h2><p>info@theplanetco.com or the support chat inside Najm.</p>
          </>}
        </article>
      </main>
      <SiteFooter />
    </div>
  );
}
