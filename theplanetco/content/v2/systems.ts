import type { SystemProduct } from "./types";

export const systems: SystemProduct[] = [
  {
    slug: "planet-crm",
    name: "Planet CRM",
    url: "https://erp.theplanetco.com",
    tagline: { en: "The operating system of a creative agency", ar: "نظام تشغيل وكالة إبداعية كاملة" },
    description: {
      en: "The platform Planet itself runs on, every single day: clients, content production, approvals, invoicing, collections, attendance, leaves, rewards, team chat and an AI assistant — with a portal for every role.",
      ar: "المنصة اللي بلانيت نفسها شغالة عليها كل يوم: العملاء، إنتاج المحتوى، الموافقات، الفواتير، التحصيل، الحضور، الإجازات، المكافآت، شات الفريق، ومساعد ذكاء اصطناعي — مع بوابة لكل دور.",
    },
    modules: {
      en: "Clients & accounts\nContent studio & calendar\nClient approvals portal\nProduction tracking\nInvoices & collections\nAttendance & leaves\nRewards & performance\nTeam chat & walkie-talkie\nAI assistant\nRecruiting",
      ar: "العملاء والحسابات\nاستوديو المحتوى والتقويم\nبوابة موافقات العملاء\nمتابعة الإنتاج\nالفواتير والتحصيل\nالحضور والإجازات\nالمكافآت والأداء\nشات الفريق ووكي توكي\nمساعد ذكاء اصطناعي\nالتوظيف",
    },
    facts: { en: "50+|modules\n4|portals\n4+|currencies\n3|platforms", ar: "+50|موديول\n4|بوابات\n+4|عملات\n3|منصات" },
    image: "",
    accent: "#92C5B4",
  },
  {
    slug: "westeros-os",
    name: "Westeros OS",
    url: "https://westeros-os.vercel.app",
    tagline: { en: "Restaurant operations, in one place", ar: "تشغيل المطعم في مكان واحد" },
    description: {
      en: "A custom operations platform built for the Westeros restaurant group, giving management one view of the business behind the counter.",
      ar: "منصة تشغيل مخصصة اتبنت لمجموعة مطاعم ويستروس، بتدي الإدارة صورة واحدة عن كل اللي بيحصل ورا الكاونتر.",
    },
    modules: {
      en: "Operations dashboard\nStaff & roles\nBranches\nReporting\nArabic & English",
      ar: "لوحة التشغيل\nالموظفين والصلاحيات\nالفروع\nالتقارير\nعربي وإنجليزي",
    },
    facts: { en: "Web|platform\nAR/EN|bilingual", ar: "ويب|منصة\nعربي/إنجليزي|بلغتين" },
    image: "",
    accent: "#E8B33A",
  },
  {
    slug: "wakeelak-os",
    name: "Wakeelak OS",
    url: "https://wakeelak-os.vercel.app",
    tagline: { en: "Case and client management for business services", ar: "إدارة الملفات والعملاء لخدمات الأعمال" },
    description: {
      en: "The internal platform behind Wakeelak's corporate, legal and trademark services: every client, case and deadline tracked in one system.",
      ar: "المنصة الداخلية ورا خدمات وكيلك للشركات والخدمات القانونية والعلامات التجارية: كل عميل وكل ملف وكل ميعاد متتبَّع في نظام واحد.",
    },
    modules: {
      en: "Clients & cases\nDeadlines & follow-ups\nTeam workflow\nReporting\nArabic & English",
      ar: "العملاء والملفات\nالمواعيد والمتابعات\nسير عمل الفريق\nالتقارير\nعربي وإنجليزي",
    },
    facts: { en: "Web|platform\nAR/EN|bilingual", ar: "ويب|منصة\nعربي/إنجليزي|بلغتين" },
    image: "",
    accent: "#D4A64A",
  },
];
