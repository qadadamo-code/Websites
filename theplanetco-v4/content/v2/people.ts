import { BP } from "@/lib/asset";
import type { TeamMember, ClientLogo, Clip, Step, Faq, Pillar } from "./types";

type T = [slug: string, en: string, ar: string, roleEn: string, roleAr: string, group: TeamMember["group"], photo?: boolean, lead?: boolean];
const team: T[] = [
  ["mohammed-qadada", "Mohammed Qadada", "محمد قدادة", "CEO & Founder", "المؤسس والرئيس التنفيذي", "leadership", true, true],
  ["tareq-nasr", "Tareq Nasr", "طارق نصر", "Chief Operating Officer", "الرئيس التنفيذي للعمليات", "leadership", true, true],
  ["aya-alashi", "Aya Alashi", "آية العشي", "Head of Accounts & Team Management", "رئيسة الحسابات وإدارة الفريق", "leadership", true, true],
  ["mohammed-foad", "Mohammed Foad", "محمد فؤاد", "Creative Director, Photography", "المدير الإبداعي للتصوير", "leadership", false, true],
  ["ahmed-qadada", "Ahmed Qadada", "أحمد قدادة", "Motion Graphics Lead & Video Editor", "قائد الموشن جرافيك ومونتير", "production", true],
  ["mohammed-maged", "Mohammed Maged", "محمد ماجد", "Video Editor", "مونتير", "production", true],
  ["amira-qadada", "Amira Qadada", "أميرة قدادة", "Video Editor", "مونتيرة", "production", true],
  ["dana-qadada", "Dana Qadada", "دانة قدادة", "AI Visual Production", "إنتاج بصري بالذكاء الاصطناعي", "production", true],
  ["bassant-ahmed", "Bassant Ahmed", "بسنت أحمد", "Graphic Designer", "مصممة جرافيك", "creative", true],
  ["mustafa-hamdy", "Mustafa Hamdy", "مصطفى حمدي", "Graphic Designer", "مصمم جرافيك", "creative", true],
  ["mohammed-anan", "Mohammed Anan", "محمد عنان", "Graphic Designer", "مصمم جرافيك", "creative", true],
  ["menna-hani", "Menna Hani", "منة هاني", "Marketing Strategist & Content Creator", "استراتيجية تسويق وصانعة محتوى", "growth", false],
  ["shahinda-hamed", "Shahinda Hamed", "شاهندة حامد", "Publishing & Scheduling Specialist", "أخصائية النشر والجدولة", "growth", true],
  ["mark-george", "Mark George", "مارك جورج", "Account Management", "إدارة الحسابات", "growth", false],
  ["bassel-mutair", "Bassel Mutair", "باسل مطير", "Finance, Collections & Logistics Manager", "مدير المالية والتحصيل واللوجستيات", "operations", true],
  ["mohammed-adel", "Mohammed Adel", "محمد عادل", "Financial Controller", "المراقب المالي", "operations", false],
  ["nadia-ahmed", "Nadia Ahmed", "نادية أحمد", "Administrative Assistant", "مساعدة إدارية", "operations", false],
];

export const teamMembers: TeamMember[] = team.map(([slug, en, ar, roleEn, roleAr, group, photo, lead]) => ({
  slug,
  name: { en, ar },
  role: { en: roleEn, ar: roleAr },
  group,
  photo: photo ? `${BP}/team/${slug}.jpg` : "",
  lead: !!lead,
}));

type C = [slug: string, name: string, en: string, ar: string];
const c: C[] = [
  ["westeros", "Westeros", "Restaurants", "مطاعم"], ["uber", "Uber Energy Drink", "Beverages", "مشروبات"],
  ["tadawa", "Tadawa", "Healthcare", "رعاية صحية"], ["wakeelak", "Wakeelak", "Business services", "خدمات أعمال"],
  ["gms", "GMS Säkerhet", "Security", "أمن"], ["mavirealty", "Mavi Realty", "Real estate", "عقارات"],
  ["qidra", "Qidra", "Restaurants", "مطاعم"], ["lorya", "Lorya", "Jewellery", "مجوهرات"],
  ["gaza-sky-geeks", "Gaza Sky Geeks", "Tech & education", "تكنولوجيا وتعليم"], ["ipp", "IPP", "Industrial", "صناعة"],
  ["fly29", "Fly 29", "Travel", "سياحة"], ["alzaytouna", "Al Zaytouna", "Retail", "تجزئة"],
  ["value", "Value Dental", "Healthcare", "رعاية صحية"], ["implant-gate", "Implant Gate", "Healthcare", "رعاية صحية"],
  ["sunlight", "Sunlight", "Energy", "طاقة"], ["platfarm", "Platfarm", "Agriculture", "زراعة"],
  ["unitedinvestment", "United Investment", "Investment", "استثمار"], ["topaz", "Topaz", "Retail", "تجزئة"],
  ["aljamalla", "Al Jamalla", "Restaurants", "مطاعم"], ["alshawa", "Al Shawwa", "Restaurants", "مطاعم"],
  ["belalhanif", "Belal Hanif", "Travel", "سياحة"], ["seha-practo", "Seha Practo", "Healthcare", "رعاية صحية"],
  ["jagal", "Jagal", "Fashion", "أزياء"], ["best-one", "Best One", "Automotive", "سيارات"],
  ["terhal", "Terhal Almosafer", "Travel", "سياحة"], ["alashi", "Alashi", "Services", "خدمات"],
  ["mo-adel", "Mohamed Adel", "Consulting", "استشارات"], ["busla", "Busla", "Technology", "تكنولوجيا"],
  ["nexa", "NEXA", "Education", "تعليم"], ["palesta", "Palesta", "Travel", "سياحة"],
  ["palestine-drinks", "Palestine Drinks", "Beverages", "مشروبات"], ["reesha", "Reesha", "Fashion", "أزياء"],
  ["rocab", "ROCAB", "Construction", "مقاولات"], ["hcsb", "HCSB", "Non-profit", "عمل خيري"],
  ["healthy-choice", "Healthy Choice", "Food", "أغذية"], ["tulip-online", "Tulip Online", "E-commerce", "تجارة إلكترونية"],
  ["tablia", "Tabliyya", "Catering", "خدمات طعام"], ["dive-art-oman", "Dive Art Oman", "Tourism", "سياحة"],
  ["graphic-in-motion", "Graphic in Motion", "Creative", "إبداع"], ["bossco", "Bossco", "Coffee", "قهوة"],
];
export const clientLogos: ClientLogo[] = c.map(([slug, name, en, ar]) => ({ slug, name, logo: `${BP}/media/logos/${slug}.png`, sector: { en, ar } }));

type K = [slug: string, en: string, ar: string, client: string];
const k: K[] = [
  ["uber-17-8", "Energy drink launch", "إطلاق مشروب طاقة", "Uber Energy Drink"],
  ["west-dance", "Brand film", "فيلم للعلامة", "Westeros"],
  ["al-shawwa-14-7", "Restaurant reel", "ريل مطعم", "Al Shawwa"],
  ["14-08-2026", "Motion design", "موشن ديزاين", "Planet"],
  ["jamala-14-8", "Food reel", "ريل أكل", "Al Jamalla"],
  ["westreos-22-7", "Product reel", "ريل منتج", "Westeros"],
  ["13-08-2026", "Motion design", "موشن ديزاين", "Planet"],
  ["chicken-stick-burger-2-1", "Menu launch", "إطلاق صنف جديد", "Westeros"],
  ["24-07-2026", "Explainer", "فيديو شرح", "Planet"],
  ["03-06-2026", "Motion design", "موشن ديزاين", "Planet"],
  ["01-07-2026-1", "Social motion", "موشن سوشيال", "Planet"],
  ["09-05-2026", "Motion design", "موشن ديزاين", "Planet"],
];
export const clips: Clip[] = k.map(([slug, en, ar, client]) => ({ slug, title: { en, ar }, client, video: `${BP}/media/reel/${slug}.mp4`, poster: `${BP}/media/reel/${slug}.jpg` }));

export const steps: Step[] = [
  { slug: "discover", title: { en: "Discover", ar: "الاكتشاف" }, duration: { en: "Week 1", ar: "الأسبوع 1" },
    body: { en: "Workshops with your team, a market and competitor audit, and a clear picture of where growth will come from.", ar: "ورش عمل مع فريقك، تحليل السوق والمنافسين، وصورة واضحة لمصدر النمو." } },
  { slug: "plan", title: { en: "Plan", ar: "التخطيط" }, duration: { en: "Week 2", ar: "الأسبوع 2" },
    body: { en: "Strategy, scope, timeline, budget and KPIs in one document your leadership can approve.", ar: "الاستراتيجية، النطاق، الجدول الزمني، الميزانية ومؤشرات الأداء في مستند واحد تعتمده الإدارة." } },
  { slug: "build", title: { en: "Create & build", ar: "الإبداع والتنفيذ" }, duration: { en: "Weeks 3–8", ar: "الأسابيع 3–8" },
    body: { en: "Identity, content, film, websites and systems produced in-house, reviewed in our client portal.", ar: "الهوية، المحتوى، الفيديو، المواقع والأنظمة بتتنفّذ داخليًا، وبتتراجع في بوابة العملاء." } },
  { slug: "launch", title: { en: "Launch", ar: "الإطلاق" }, duration: { en: "Go-live", ar: "الإطلاق" },
    body: { en: "A coordinated go-live across channels, with tracking in place before the first post or ad.", ar: "إطلاق منسّق على كل القنوات، والتتبع جاهز قبل أول بوست أو إعلان." } },
  { slug: "grow", title: { en: "Measure & grow", ar: "القياس والنمو" }, duration: { en: "Monthly", ar: "شهريًا" },
    body: { en: "Monthly reporting, optimisation and a standing review with your team. We stay accountable to the numbers.", ar: "تقارير شهرية، تحسين مستمر، واجتماع مراجعة ثابت مع فريقك. بنفضل مسؤولين قدام الأرقام." } },
];

export const pillars: Pillar[] = [
  { slug: "one-team", title: { en: "One senior team", ar: "فريق واحد بخبرة" },
    body: { en: "Strategy, creative, production, web and systems under one roof. One account lead, one plan, no hand-offs between agencies.", ar: "الاستراتيجية والإبداع والإنتاج والويب والأنظمة تحت سقف واحد. مدير حساب واحد، خطة واحدة، ومفيش تنقّل بين وكالات." } },
  { slug: "systems", title: { en: "We build systems too", ar: "بنبني أنظمة كمان" },
    body: { en: "Few agencies can build the ERP your marketing feeds into. We run our own company on software we wrote.", ar: "قليل من الوكالات تقدر تبني نظام الـERP اللي تسويقك بيصب فيه. إحنا بنشغّل شركتنا على برمجيات كتبناها بنفسنا." } },
  { slug: "governance", title: { en: "Process & governance", ar: "عمليات وحوكمة" },
    body: { en: "Approvals, versions and deadlines tracked in a client portal. Clear SLAs, monthly reports and a named owner for every task.", ar: "الموافقات والنسخ والمواعيد متتبَّعة في بوابة العملاء. اتفاقيات خدمة واضحة، تقارير شهرية، ومسؤول محدد لكل مهمة." } },
  { slug: "bilingual", title: { en: "Arabic & English, natively", ar: "عربي وإنجليزي بإتقان" },
    body: { en: "Copy written, not translated, for Egypt, the Gulf and Europe. Sites and systems ship bilingual by default.", ar: "محتوى بيتكتب مش بيتترجم، لمصر والخليج وأوروبا. المواقع والأنظمة بتتسلّم بلغتين من الأساس." } },
  { slug: "in-house", title: { en: "Production in-house", ar: "إنتاج داخلي" },
    body: { en: "Our own designers, editors, motion artists and photographers. Faster turnaround and consistent quality.", ar: "مصممين ومونتيرين وفناني موشن ومصورين من فريقنا. تسليم أسرع وجودة ثابتة." } },
  { slug: "measured", title: { en: "Measured, not guessed", ar: "قياس مش تخمين" },
    body: { en: "Tracking set up before launch, KPIs agreed in writing, and reports built around your business numbers.", ar: "التتبع بيتجهّز قبل الإطلاق، مؤشرات الأداء متفق عليها كتابةً، والتقارير مبنية على أرقام شغلك." } },
];

export const faqs: Faq[] = [
  { slug: "start", q: { en: "How do we start working together?", ar: "إزاي نبدأ نشتغل مع بعض؟" },
    a: { en: "Send a brief or request a quote on this site. We reply within one working day, book a discovery call, then send a written proposal with scope, timeline and cost.", ar: "ابعت بريف أو اطلب عرض سعر من الموقع. بنرد خلال يوم عمل، بنحدد مكالمة تعارف، وبعدين بنبعت عرض مكتوب بالنطاق والجدول الزمني والتكلفة." } },
  { slug: "retainer", q: { en: "Do you work on retainers or projects?", ar: "بتشتغلوا بعقد شهري ولا بالمشروع؟" },
    a: { en: "Both. Social media and performance are usually monthly retainers; identity, websites, apps and systems are scoped as projects with milestones.", ar: "الاتنين. السوشيال ميديا والتسويق بالأداء غالبًا عقود شهرية؛ الهوية والمواقع والتطبيقات والأنظمة بتتحدد كمشاريع بمراحل." } },
  { slug: "markets", q: { en: "Which markets do you serve?", ar: "بتخدموا أنهي أسواق؟" },
    a: { en: "We're based in New Cairo and work with brands across Egypt, the Gulf, the Levant, Türkiye and Sweden.", ar: "مقرنا في القاهرة الجديدة، وبنشتغل مع علامات في مصر والخليج والشام وتركيا والسويد." } },
  { slug: "ownership", q: { en: "Who owns the work and the code?", ar: "مين بيملك التصميمات والكود؟" },
    a: { en: "You do. On final payment, you receive the source files, brand assets and, for software, the code and admin access.", ar: "إنت. بعد الدفعة الأخيرة، بتستلم الملفات المفتوحة وأصول الهوية، وفي البرمجيات بتستلم الكود وصلاحيات لوحة التحكم." } },
  { slug: "erp", q: { en: "Can you build an ERP for our company?", ar: "ممكن تعملوا ERP لشركتنا؟" },
    a: { en: "Yes. We map your processes first, then build modules in phases — CRM, HR, finance, inventory, portals — so your team uses it from the first month.", ar: "أيوه. بنحلل عملياتك الأول، وبعدين بنبني الموديولات على مراحل — CRM، موارد بشرية، مالية، مخزون، بوابات — عشان فريقك يستخدمه من أول شهر." } },
];
