import type { Metadata } from "next";
import Link from "next/link";
import type { Lang } from "@/content/v2/types";
import { t } from "@/content/v2/types";
import { dict, href } from "@/content/v2/dict";
import { getSettings, getSystems } from "@/lib/cms";
import { Arrow, CtaBand, PageHero, SectionHead } from "@/components/v2/blocks";
import { SystemsShowcase } from "@/components/v2/sections/systems";

export const revalidate = 60;
export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const lang = (await params).lang as Lang;
  return { title: lang === "ar" ? "أنظمة ERP وإدارة الأعمال" : "ERP & business systems" };
}

const AREAS = [
  { en: ["CRM & sales", "Leads, pipelines, quotations, contracts and client history in one place."], ar: ["CRM والمبيعات", "العملاء المحتملين، مراحل البيع، عروض الأسعار، العقود وتاريخ كل عميل في مكان واحد."] },
  { en: ["HR & people", "Attendance, leaves, payroll inputs, rewards, recruiting and performance."], ar: ["الموارد البشرية", "الحضور، الإجازات، مدخلات الرواتب، المكافآت، التوظيف وتقييم الأداء."] },
  { en: ["Finance", "Invoices, collections, expenses, multi-currency and cash-flow reports."], ar: ["المالية", "الفواتير، التحصيل، المصروفات، تعدد العملات وتقارير التدفق النقدي."] },
  { en: ["Operations", "Tasks, production tracking, approvals and SLAs across departments."], ar: ["التشغيل", "المهام، متابعة الإنتاج، الموافقات واتفاقيات الخدمة بين الأقسام."] },
  { en: ["Inventory & POS", "Stock, branches, purchasing, point of sale and supplier management."], ar: ["المخزون والكاشير", "المخزون، الفروع، المشتريات، نقاط البيع وإدارة الموردين."] },
  { en: ["Portals & apps", "Client, partner and staff portals on web and mobile, in Arabic and English."], ar: ["البوابات والتطبيقات", "بوابات للعملاء والشركاء والموظفين على الويب والموبايل، بالعربي والإنجليزي."] },
  { en: ["AI assistants", "Assistants that answer, summarise and act inside your own data."], ar: ["مساعدين ذكاء اصطناعي", "مساعدين بيردوا ويلخّصوا وينفّذوا جوه بياناتك."] },
  { en: ["Integrations", "WhatsApp, email, payment gateways, e-invoicing and your existing tools."], ar: ["الربط والتكامل", "واتساب، الإيميل، بوابات الدفع، الفاتورة الإلكترونية، وأدواتك الحالية."] },
];

const PHASES = [
  { en: ["Map", "We sit with each department and map how work really flows today."], ar: ["التحليل", "بنقعد مع كل قسم ونرسم الشغل ماشي إزاي فعلًا النهارده."] },
  { en: ["Design", "Screens, roles and data model approved before a line of code."], ar: ["التصميم", "الشاشات والصلاحيات وهيكل البيانات بتتعتمد قبل أي سطر كود."] },
  { en: ["Build in phases", "The most painful process ships first, so the team feels value in weeks."], ar: ["البناء على مراحل", "أكتر عملية متعبة بتتسلّم الأول، فالفريق يحس بالفرق في أسابيع."] },
  { en: ["Train & support", "Onboarding, documentation and a support line while the system grows with you."], ar: ["التدريب والدعم", "تدريب، توثيق، وخط دعم والنظام بيكبر معاك."] },
];

export default async function SystemsPage({ params }: { params: Promise<{ lang: string }> }) {
  const lang = (await params).lang as Lang;
  const d = dict(lang);
  const [systems, s] = await Promise.all([getSystems(), getSettings()]);
  const L = (x: { en: string[]; ar: string[] }) => (lang === "ar" ? x.ar : x.en);
  return (
    <>
      <PageHero eyebrow={d.sections.systems} title={d.sections.systemsTitle} lead={lang === "ar" ? "إحنا بنشغّل وكالتنا على نظام بنيناه بنفسنا — وبنبني نفس المستوى لشركات تانية. أنظمة مخصصة، بلغتين، على الويب والموبايل." : "We run our own agency on a platform we built ourselves — and build the same for other companies. Custom, bilingual, on web and mobile."}>
        <div className="mt-10 flex flex-wrap gap-3" data-reveal="up">
          <Link href={href(lang, "/quote?s=erp-systems")} className="btn btn-primary">{d.quote} <Arrow /></Link>
          <a href="#live" className="btn btn-ghost">{lang === "ar" ? "شوف الأنظمة الشغالة" : "See live systems"}</a>
        </div>
      </PageHero>

      <section id="live" className="section border-t border-[var(--line)]">
        <div className="wrap">
          <SystemsShowcase items={systems} lang={lang} />
        </div>
      </section>

      <section className="section border-t border-[var(--line)]">
        <div className="wrap">
          <SectionHead eyebrow={lang === "ar" ? "اللي بنبنيه" : "What we build"} title={lang === "ar" ? "كل جزء من الشركة، في نظام واحد مترابط." : "Every part of the company, in one connected system."} />
          <div className="mt-14 grid gap-px overflow-hidden rounded-[24px] border border-[var(--line)] bg-[var(--line)] sm:grid-cols-2 lg:grid-cols-4" data-reveal="stagger">
            {AREAS.map((a, i) => (
              <div key={i} data-item className="group relative bg-[var(--bg)] p-7 transition-colors hover:bg-[var(--bg-2)]">
                <span className="mono text-[var(--mint-ink)]" dir="ltr">{String(i + 1).padStart(2, "0")}</span>
                <h3 className="mt-6 text-lg font-semibold">{L(a)[0]}</h3>
                <p className="mt-2 text-sm text-[var(--fg-2)]">{L(a)[1]}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section border-t border-[var(--line)]">
        <div className="wrap grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <p className="eyebrow">{lang === "ar" ? "طريقة التسليم" : "How we deliver"}</p>
            <h2 className="display d-md mt-5">{lang === "ar" ? "نظام بيتستخدم من أول شهر." : "A system people use from month one."}</h2>
          </div>
          <ol className="grid gap-4 sm:grid-cols-2 lg:col-span-8" data-reveal="stagger">
            {PHASES.map((p, i) => (
              <li key={i} data-item className="card p-8">
                <span className="display text-4xl text-[var(--mint-ink)]" dir="ltr">{String(i + 1).padStart(2, "0")}</span>
                <h3 className="mt-6 text-xl font-semibold">{L(p)[0]}</h3>
                <p className="mt-2 text-[var(--fg-2)]">{L(p)[1]}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <CtaBand lang={lang} title={lang === "ar" ? "خلّينا نبني نظام شركتك." : "Let's build your company's system."} lead={t(s.ctaLead, lang)} />
    </>
  );
}
