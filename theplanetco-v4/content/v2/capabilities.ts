import { BP } from "@/lib/asset";
import type { Capability } from "./types";

export const capabilities: Capability[] = [
  {
    slug: "brand-strategy",
    icon: "compass",
    title: { en: "Brand & Growth Strategy", ar: "استراتيجية العلامة والنمو" },
    kicker: { en: "Decide before you design", ar: "القرار قبل التصميم" },
    summary: {
      en: "Market research, positioning, audience and a growth plan your board can sign off on.",
      ar: "أبحاث السوق، التموضع، فهم الجمهور، وخطة نمو تقدر الإدارة تعتمدها بثقة.",
    },
    body: {
      en: "Every engagement starts with the business, not the moodboard. We audit your market, competitors and customers, then turn what we learn into a positioning, a message house and a 12-month plan with clear owners, budgets and KPIs.",
      ar: "كل مشروع يبدأ من البزنس، مش من لوحة الإلهام. بندرس السوق والمنافسين والعملاء، وبنحوّل اللي بنتعلمه لتموضع واضح، وهيكل رسائل، وخطة 12 شهر بمسؤوليات وميزانيات ومؤشرات أداء محددة.",
    },
    deliverables: {
      en: "Market & competitor audit\nPositioning & message house\nAudience personas\n12-month marketing plan\nKPI framework & reporting",
      ar: "تحليل السوق والمنافسين\nالتموضع وهيكل الرسائل\nشخصيات الجمهور\nخطة تسويق 12 شهر\nإطار مؤشرات الأداء والتقارير",
    },
    image: BP + "/media/thumbs/planet/03.webp",
  },
  {
    slug: "branding",
    icon: "diamond",
    title: { en: "Brand Identity", ar: "الهوية البصرية" },
    kicker: { en: "Systems, not logos", ar: "أنظمة، مش مجرد لوجو" },
    summary: {
      en: "Naming, logo, typography, colour and a guideline book that scales across every touchpoint.",
      ar: "الاسم، اللوجو، الخطوط، الألوان، ودليل هوية يشتغل على كل نقطة تواصل.",
    },
    body: {
      en: "We design identity systems that survive real use: on a shop sign, a 1080×1350 post, an invoice, a uniform and an app icon. Every system ships with a guideline book and production-ready files.",
      ar: "بنصمم أنظمة هوية بتعيش في الاستخدام الحقيقي: على اليافطة، البوست، الفاتورة، اليونيفورم وأيقونة التطبيق. كل نظام بيتسلّم مع دليل هوية وملفات جاهزة للإنتاج.",
    },
    deliverables: {
      en: "Naming & verbal identity\nLogo & visual system\nBrand guideline book\nPackaging & print\nSignage & environmental",
      ar: "التسمية والهوية اللفظية\nاللوجو والنظام البصري\nدليل الهوية\nالتغليف والمطبوعات\nاللافتات والبيئة",
    },
    image: BP + "/media/thumbs/westeros/02.webp",
  },
  {
    slug: "social-media",
    icon: "grid",
    title: { en: "Social Media Management", ar: "إدارة السوشيال ميديا" },
    kicker: { en: "Always on, always on-brand", ar: "حضور دائم بهوية ثابتة" },
    summary: {
      en: "Monthly content plans, design, copy, publishing and community management across every platform.",
      ar: "خطط محتوى شهرية، تصميم، كتابة، نشر، وإدارة المجتمع على كل المنصات.",
    },
    body: {
      en: "A dedicated account team plans, designs, writes, schedules and reports every month, with approvals handled inside our own client portal so nothing gets lost in WhatsApp threads.",
      ar: "فريق حساب مخصص بيخطط ويصمم ويكتب وينشر ويقدّم تقارير كل شهر، والموافقات بتتم جوه بوابة العملاء الخاصة بينا، فمفيش حاجة بتضيع في رسائل واتساب.",
    },
    deliverables: {
      en: "Monthly content calendar\nPost, carousel & story design\nArabic & English copywriting\nPublishing & community management\nMonthly performance report",
      ar: "تقويم محتوى شهري\nتصميم بوستات وكاروسيل وستوري\nكتابة محتوى عربي وإنجليزي\nالنشر وإدارة المجتمع\nتقرير أداء شهري",
    },
    image: BP + "/media/thumbs/tadawa/04.webp",
  },
  {
    slug: "production",
    icon: "film",
    title: { en: "Film, Motion & Photography", ar: "فيديو، موشن وتصوير" },
    kicker: { en: "Made in-house", ar: "إنتاج داخلي بالكامل" },
    summary: {
      en: "Reels, commercials, motion graphics, product and food photography, shot and edited by our own team.",
      ar: "ريلز، إعلانات، موشن جرافيك، تصوير منتجات وأكل — تصوير ومونتاج بفريقنا.",
    },
    body: {
      en: "Our production unit covers the full chain: concept, script, shoot, edit, motion, colour and sound. That keeps quality consistent and turnaround fast, from a single reel to a full launch campaign.",
      ar: "وحدة الإنتاج عندنا بتغطي السلسلة كاملة: الفكرة، السكريبت، التصوير، المونتاج، الموشن، الألوان والصوت. ده بيخلّي الجودة ثابتة والتسليم أسرع، من ريل واحد لحملة إطلاق كاملة.",
    },
    deliverables: {
      en: "Reels & short-form video\nTV & digital commercials\nMotion graphics & explainers\nProduct, food & corporate photography\nAI-assisted visual production",
      ar: "ريلز وفيديوهات قصيرة\nإعلانات تلفزيونية ورقمية\nموشن جرافيك وفيديوهات شرح\nتصوير منتجات وأكل وشركات\nإنتاج بصري بمساعدة الذكاء الاصطناعي",
    },
    image: BP + "/media/reel/west-dance.jpg",
  },
  {
    slug: "performance",
    icon: "trend",
    title: { en: "Performance Marketing", ar: "التسويق بالأداء" },
    kicker: { en: "Spend that reports back", ar: "إنفاق بيرجع بأرقام" },
    summary: {
      en: "Meta, Google, TikTok and Snapchat campaigns built around leads, sales and cost per result.",
      ar: "حملات ميتا وجوجل وتيك توك وسناب شات مبنية على العملاء المحتملين والمبيعات وتكلفة النتيجة.",
    },
    body: {
      en: "We plan, launch and optimise paid media against the numbers that matter to you, with tracking set up properly from day one and reporting you can read in five minutes.",
      ar: "بنخطط ونطلق ونحسّن الإعلانات المدفوعة على الأرقام اللي تهمك، مع إعداد تتبع صحيح من أول يوم، وتقارير تقدر تقراها في خمس دقايق.",
    },
    deliverables: {
      en: "Media planning & budgeting\nCampaign setup & creative testing\nPixel, CAPI & analytics tracking\nLead-gen & WhatsApp funnels\nWeekly optimisation & reporting",
      ar: "تخطيط الميديا والميزانيات\nإعداد الحملات واختبار الإعلانات\nالبيكسل والتتبع والتحليلات\nمسارات العملاء وواتساب\nتحسين وتقارير أسبوعية",
    },
    image: BP + "/media/thumbs/fly29/02.webp",
  },
  {
    slug: "websites",
    icon: "browser",
    title: { en: "Websites & E-commerce", ar: "المواقع والمتاجر الإلكترونية" },
    kicker: { en: "Fast, bilingual, editable", ar: "سريعة، بلغتين، وسهلة التعديل" },
    summary: {
      en: "Corporate sites, online stores and booking platforms in Arabic and English, with an admin you control.",
      ar: "مواقع شركات، متاجر إلكترونية، ومنصات حجز بالعربي والإنجليزي، مع لوحة تحكم في إيدك.",
    },
    body: {
      en: "From a corporate site to an online store with payments and inventory, we design and build every website in-house: Arabic and English, day and night themes, SEO-ready and fast on mobile.",
      ar: "من موقع شركة لمتجر إلكتروني بالدفع والمخزون، بنصمم ونبرمج كل موقع داخليًا: عربي وإنجليزي، وضع ليلي ونهاري، جاهز لمحركات البحث وسريع على الموبايل.",
    },
    deliverables: {
      en: "UX & interface design\nCorporate & landing sites\nE-commerce & payments\nBooking & ordering systems\nHosting, SEO & maintenance",
      ar: "تصميم تجربة وواجهة المستخدم\nمواقع شركات وصفحات هبوط\nمتاجر إلكترونية ودفع\nأنظمة حجز وطلبات\nاستضافة وSEO وصيانة",
    },
    image: BP + "/media/web/stern-ipr.webp",
  },
  {
    slug: "apps-software",
    icon: "phone",
    title: { en: "Apps & Software", ar: "التطبيقات والبرمجيات" },
    kicker: { en: "Products people use daily", ar: "منتجات بتتستخدم كل يوم" },
    summary: {
      en: "iOS, Android and web apps: customer apps, staff apps and internal tools built around your workflow.",
      ar: "تطبيقات iOS وAndroid والويب: تطبيقات عملاء، تطبيقات موظفين، وأدوات داخلية مبنية على طريقة شغلك.",
    },
    body: {
      en: "We scope, design and ship apps that solve one problem well, then grow with you: loyalty and ordering apps, field-team apps, portals and dashboards, all on a modern, maintainable stack.",
      ar: "بنحدد ونصمم ونطلق تطبيقات بتحل مشكلة واحدة كويس، وبعدين بتكبر معاك: تطبيقات ولاء وطلبات، تطبيقات فرق ميدانية، بوابات ولوحات تحكم، على تقنيات حديثة وسهلة الصيانة.",
    },
    deliverables: {
      en: "Product discovery & scoping\nMobile app design & build\nCustomer & staff portals\nPOS & ordering integrations\nSupport & iteration",
      ar: "اكتشاف المنتج وتحديد النطاق\nتصميم وبرمجة تطبيقات الموبايل\nبوابات العملاء والموظفين\nربط أنظمة الكاشير والطلبات\nدعم وتطوير مستمر",
    },
    image: BP + "/media/web/advland.webp",
  },
  {
    slug: "erp-systems",
    icon: "layers",
    title: { en: "ERP & Business Systems", ar: "أنظمة ERP وإدارة الأعمال" },
    kicker: { en: "Run the company on it", ar: "شغّل شركتك عليه" },
    summary: {
      en: "Custom ERP, CRM, HR, finance and operations platforms, built for how your company actually works.",
      ar: "أنظمة ERP وCRM وموارد بشرية ومالية وتشغيل مخصصة، مبنية على طريقة شغل شركتك فعلًا.",
    },
    body: {
      en: "We build the systems we run our own agency on. Westeros OS, Wakeelak OS and Planet CRM are live platforms covering sales, operations, HR, finance, approvals and client portals, in Arabic and English, on web and mobile.",
      ar: "بنبني الأنظمة اللي بنشغّل بيها وكالتنا نفسها. Westeros OS وWakeelak OS وPlanet CRM منصات شغالة فعلًا بتغطي المبيعات والتشغيل والموارد البشرية والمالية والموافقات وبوابات العملاء، بالعربي والإنجليزي، على الويب والموبايل.",
    },
    deliverables: {
      en: "Process mapping & system design\nCRM, sales & client portals\nHR, attendance & payroll\nFinance, invoicing & collections\nInventory, POS & branches",
      ar: "تحليل العمليات وتصميم النظام\nCRM والمبيعات وبوابات العملاء\nالموارد البشرية والحضور والرواتب\nالمالية والفواتير والتحصيل\nالمخزون والكاشير والفروع",
    },
    image: BP + "/media/web/westeros.webp",
  },
  {
    slug: "ai-automation",
    icon: "spark",
    title: { en: "AI & Automation", ar: "الذكاء الاصطناعي والأتمتة" },
    kicker: { en: "Fewer manual hours", ar: "ساعات يدوية أقل" },
    summary: {
      en: "AI assistants, WhatsApp automation and workflow integrations that take repetitive work off your team.",
      ar: "مساعدين ذكاء اصطناعي، أتمتة واتساب، وربط أنظمة بيشيل الشغل المتكرر من على فريقك.",
    },
    body: {
      en: "We put AI to work where it pays back: assistants inside your systems, automated lead follow-up, content pipelines and reporting that writes itself. Our own CRM runs an AI assistant daily.",
      ar: "بنستخدم الذكاء الاصطناعي في المكان اللي بيرجع فيه بفايدة: مساعدين جوه أنظمتك، متابعة تلقائية للعملاء المحتملين، خطوط إنتاج محتوى، وتقارير بتتكتب لوحدها. الـCRM بتاعنا نفسه بيشغّل مساعد ذكي كل يوم.",
    },
    deliverables: {
      en: "AI assistants & chatbots\nWhatsApp & email automation\nSystem integrations & APIs\nAI content production\nAutomated reporting",
      ar: "مساعدين ذكيين وشات بوت\nأتمتة واتساب والإيميل\nربط الأنظمة وواجهات API\nإنتاج محتوى بالذكاء الاصطناعي\nتقارير تلقائية",
    },
    image: BP + "/media/thumbs/planet/07.webp",
  },
  {
    slug: "campaigns",
    icon: "flag",
    title: { en: "Campaigns & Launches", ar: "الحملات والإطلاقات" },
    kicker: { en: "One idea, every channel", ar: "فكرة واحدة على كل القنوات" },
    summary: {
      en: "Launches, seasonal campaigns and openings, from the big idea to the last story frame.",
      ar: "إطلاق منتجات، حملات موسمية، وافتتاحات — من الفكرة الكبيرة لآخر ستوري.",
    },
    body: {
      en: "Ramadan, openings, new branches, new products: we build integrated campaigns that carry one idea across film, social, outdoor, web and paid media, and measure what each channel brought.",
      ar: "رمضان، افتتاحات، فروع جديدة، منتجات جديدة: بنبني حملات متكاملة بتشيل فكرة واحدة على الفيديو والسوشيال والإعلانات الخارجية والويب والإعلانات المدفوعة، وبنقيس كل قناة جابت إيه.",
    },
    deliverables: {
      en: "Campaign idea & key visual\nLaunch & opening plans\nOutdoor & print\nInfluencer coordination\nPost-campaign report",
      ar: "فكرة الحملة والصورة الرئيسية\nخطط الإطلاق والافتتاح\nإعلانات خارجية ومطبوعات\nالتنسيق مع المؤثرين\nتقرير ما بعد الحملة",
    },
    image: BP + "/media/thumbs/aljamalla/03.webp",
  },
];
