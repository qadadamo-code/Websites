// Home page content: project types, "who are you" personas and the "surprise me" pool. Modern Standard Arabic, direct, no marketing tone.
export const KINDS = [
  { id: 'website', ar: 'موقع تعريفي', en: 'Website', exAr: 'موقع تعريفي لعيادة أسنان في المعادي: الخدمات، الأطباء، صور العيادة، آراء المرضى، وحجز موعد عبر واتساب', exEn: 'A website for a dental clinic in Maadi: services, doctors, clinic photos, patient reviews and WhatsApp booking' },
  { id: 'store', ar: 'متجر', en: 'Store', exAr: 'متجر لملابس الأطفال في الإسكندرية: أقسام حسب العمر، مقاسات وألوان، سلة مشتريات، وتوصيل مع دفع عند الاستلام', exEn: 'A kids clothing store in Alexandria: sections by age, sizes and colours, cart, delivery and cash on delivery' },
  { id: 'menu', ar: 'قائمة مطعم', en: 'Menu', exAr: 'قائمة إلكترونية لمطعم مشويات في القاهرة: أقسام الأطباق بالصور والأسعار، عروض اليوم، وطلب عبر واتساب برمز QR على كل طاولة', exEn: 'A digital menu for a grill restaurant in Cairo: dishes with photos and prices, daily offers and WhatsApp ordering via a QR code on each table' },
  { id: 'booking', ar: 'حجوزات', en: 'Bookings', exAr: 'نظام حجز لصالون تجميل: اختيار الخدمة والموظفة والموعد المتاح، تأكيد فوري، وتذكير قبل الموعد', exEn: 'A booking system for a beauty salon: choose service, stylist and available slot, instant confirmation and a reminder before the appointment' },
  { id: 'landing', ar: 'صفحة هبوط', en: 'Landing page', exAr: 'صفحة هبوط لحملة خصم 30% على دورة تصميم جرافيك: محتوى الدورة، المدرّب، عدّاد تنازلي للعرض، ونموذج تسجيل', exEn: 'A landing page for a 30% off graphic design course: curriculum, instructor, countdown timer and a sign-up form' },
  { id: 'app', ar: 'تطبيق جوال', en: 'Mobile app', exAr: 'تطبيق جوال لنادي رياضي: جدول الحصص، حجز مكان، متابعة الاشتراك، وإشعارات بالعروض', exEn: 'A mobile app for a gym: class schedule, spot booking, membership tracking and offer notifications' },
  { id: 'system', ar: 'نظام إدارة', en: 'Business system', exAr: 'نظام إدارة لمحل قطع غيار سيارات: المخزون، فواتير البيع، العملاء والموردون، وتقرير يومي بالأرباح', exEn: 'A management system for a car parts shop: inventory, sales invoices, customers and suppliers, and a daily profit report' },
];

type Idea = { short: string; shortEn: string; ar: string; en: string; kind: string };
type Feature = { ar: string; en: string; dAr: string; dEn: string };
export type Persona = { id: string; ar: string; en: string; needAr: string; needEn: string; problemAr: string; problemEn: string; solveAr: string; solveEn: string; features: Feature[]; ideas: Idea[] };

export const PERSONAS: Persona[] = [
  {
    id: 'dev', ar: 'مبرمج', en: 'Developer',
    needAr: 'تسليم مشاريع العملاء في وقت أقل', needEn: 'Ship client projects in less time',
    problemAr: 'معظم وقتك يذهب إلى واجهات وأقسام تتكرر في كل مشروع: صفحة رئيسية، نماذج، جداول، لوحات تحكم.',
    problemEn: 'Most of your time goes into screens that repeat in every project: home pages, forms, tables, dashboards.',
    solveAr: 'يكتب نجم الهيكل الكامل خلال دقائق، ثم تعدّل أجزاء محددة بطلب واضح، وتنزّل الكود لتكمل عليه بأدواتك.',
    solveEn: 'Najm writes the full structure in minutes, you refine specific parts with clear requests, then download the code and continue with your own tools.',
    features: [
      { ar: 'كود قابل للتنزيل', en: 'Downloadable code', dAr: 'ملف HTML وCSS وJavaScript واحد ونظيف، بلا اعتماد على منصتنا.', dEn: 'One clean HTML, CSS and JavaScript file, with no lock-in.' },
      { ar: 'تعديلات دقيقة', en: 'Precise edits', dAr: 'يعدّل الجزء المطلوب فقط بدل إعادة كتابة الصفحة، فتدفع على حجم التعديل.', dEn: 'Changes only the requested part instead of rewriting the page, so you pay for the size of the change.' },
      { ar: 'اختيار النموذج', en: 'Model choice', dAr: 'Gemini وClaude وGPT وغيرها، لكل مهمة النموذج المناسب لها.', dEn: 'Gemini, Claude, GPT and more, the right model for each task.' },
      { ar: 'ملفات مرجعية', en: 'Reference files', dAr: 'أرفق صوراً أو ملفات أو روابط ليبني نجم عليها.', dEn: 'Attach images, files or links for Najm to build on.' },
    ],
    ideas: [
      { short: 'لوحة تحكم لفريق عمل', shortEn: 'Team dashboard', ar: 'لوحة تحكم لإدارة مهام فريق عمل: تسجيل دخول، قائمة مهام بحالات، جدول زمني، وتقرير أسبوعي بالإنجاز', en: 'A team task dashboard: login, tasks with statuses, a timeline and a weekly progress report', kind: 'system' },
      { short: 'موقع شركة برمجيات', shortEn: 'Software company site', ar: 'موقع لشركة برمجيات ناشئة: الخدمات، دراسات حالة، فريق العمل، ونموذج لطلب عرض سعر', en: 'A website for a software startup: services, case studies, team and a quote request form', kind: 'website' },
    ],
  },
  {
    id: 'marketer', ar: 'مسوّق', en: 'Marketer',
    needAr: 'صفحات حملات سريعة تجمع العملاء', needEn: 'Fast campaign pages that capture leads',
    problemAr: 'كل حملة تحتاج صفحة جديدة، وانتظار المصمم والمبرمج يؤخر الإطلاق أياماً.',
    problemEn: 'Every campaign needs a new page, and waiting for a designer and a developer delays launch by days.',
    solveAr: 'تصف الحملة والجمهور والعرض، فيبني نجم صفحة هبوط كاملة بنموذج تسجيل، وتصلك بيانات كل عميل محتمل فوراً.',
    solveEn: 'Describe the campaign, audience and offer, and Najm builds a complete landing page with a sign-up form. Every lead reaches you instantly.',
    features: [
      { ar: 'صفحات هبوط خلال دقائق', en: 'Landing pages in minutes', dAr: 'عنوان واضح، عرض، شهادات، عدّاد تنازلي، ونموذج تسجيل.', dEn: 'Clear headline, offer, testimonials, countdown and a sign-up form.' },
      { ar: 'متابعة العملاء المحتملين', en: 'Lead tracking', dAr: 'كل تسجيل يظهر في لوحة المشروع، ويمكن أن يصلك على واتساب.', dEn: 'Every sign-up appears in the project panel and can reach you on WhatsApp.' },
      { ar: 'محتوى للمنشورات والإعلانات', en: 'Post and ad copy', dAr: 'نصوص جاهزة مبنية على بيانات المشروع ونبرة العلامة.', dEn: 'Ready copy based on the project data and brand tone.' },
      { ar: 'صور مولّدة لكل منتج', en: 'Generated product photos', dAr: 'كل صورة تُنشأ خصيصاً للعنصر الذي تعرضه، لا صور عامة مكررة.', dEn: 'Every photo is created for the exact item it shows, never generic stock.' },
    ],
    ideas: [
      { short: 'صفحة حملة خصومات', shortEn: 'Sale campaign page', ar: 'صفحة هبوط لحملة خصومات نهاية العام لمتجر عطور: العرض، أكثر المنتجات مبيعاً، عدّاد تنازلي، ونموذج تسجيل للحصول على كود الخصم', en: 'A landing page for a perfume store year-end sale: the offer, best sellers, a countdown and a sign-up form for a discount code', kind: 'landing' },
      { short: 'صفحة إطلاق منتج', shortEn: 'Product launch page', ar: 'صفحة إطلاق لتطبيق لياقة بدنية جديد: المزايا، لقطات من التطبيق، الأسعار، وقائمة انتظار بالبريد', en: 'A launch page for a new fitness app: features, app screenshots, pricing and an email waitlist', kind: 'landing' },
    ],
  },
  {
    id: 'brand', ar: 'صاحب علامة تجارية', en: 'Brand owner',
    needAr: 'حضور رقمي يليق بعلامتك', needEn: 'A digital presence worthy of your brand',
    problemAr: 'القوالب الجاهزة تبدو متشابهة، والتصميم المخصص مكلف ويأخذ أسابيع.',
    problemEn: 'Templates all look alike, and custom design is expensive and takes weeks.',
    solveAr: 'يبني نجم واجهة بألوانك وشعارك وأسلوبك، مع متجر كامل وصور منتجات تُنشأ لكل صنف، ويمكنك طلب فريق بلانت لأي تطوير إضافي.',
    solveEn: 'Najm builds a storefront in your colours, logo and style, with a full store and photos made for each product. Planet’s team is available for anything extra.',
    features: [
      { ar: 'هوية متّسقة', en: 'Consistent identity', dAr: 'ألوانك وخطوطك وشعارك في كل قسم، بالوضعين الفاتح والداكن.', dEn: 'Your colours, fonts and logo in every section, in light and dark modes.' },
      { ar: 'متجر متكامل', en: 'Complete store', dAr: 'كتالوج، تصنيفات، بحث، سلة، وطلب عبر واتساب أو نموذج.', dEn: 'Catalog, categories, search, cart and ordering via WhatsApp or a form.' },
      { ar: 'تقارير المبيعات', en: 'Sales reports', dAr: 'ملخص يومي وأسبوعي بالطلبات والزيارات وأكثر المنتجات طلباً.', dEn: 'Daily and weekly summaries of orders, visits and top products.' },
      { ar: 'فريق بلانت عند الحاجة', en: 'Planet team on demand', dAr: 'هوية بصرية، تصوير، إعلانات، أو تطوير خاص من فريق حقيقي.', dEn: 'Branding, photography, ads or custom development from a real team.' },
    ],
    ideas: [
      { short: 'متجر علامة قهوة', shortEn: 'Coffee brand store', ar: 'متجر لعلامة قهوة مختصة: صفحات المحاصيل مع بلد المنشأ ودرجة التحميص، اشتراك شهري، وطلب عبر واتساب', en: 'A store for a specialty coffee brand: origin pages with roast level, a monthly subscription and WhatsApp ordering', kind: 'store' },
      { short: 'موقع دار أزياء', shortEn: 'Fashion house site', ar: 'موقع لدار أزياء نسائية: المجموعة الجديدة، صفحة لكل قطعة بالمقاسات، حجز موعد قياس، وقسم عن المصممة', en: 'A site for a womenswear label: the new collection, a page per piece with sizes, fitting appointments and an about the designer section', kind: 'store' },
    ],
  },
  {
    id: 'business', ar: 'صاحب نشاط يحتاج نظاماً', en: 'Business needing a system',
    needAr: 'تنظيم الطلبات والعملاء والمخزون', needEn: 'Organise orders, customers and stock',
    problemAr: 'الطلبات موزعة بين الواتساب والدفاتر وملفات إكسل، ولا تعرف الأرقام الحقيقية إلا بعد جهد.',
    problemEn: 'Orders are spread across WhatsApp, notebooks and Excel files, and the real numbers take effort to find.',
    solveAr: 'يبني نجم نظاماً لنشاطك يجمع الطلبات والحجوزات والعملاء والمخزون في مكان واحد، بصلاحيات للموظفين وتقرير يومي.',
    solveEn: 'Najm builds a system for your business that brings orders, bookings, customers and stock together, with staff access and a daily report.',
    features: [
      { ar: 'الطلبات والحجوزات', en: 'Orders and bookings', dAr: 'كل طلب أو حجز من الموقع يُسجَّل مع بيانات العميل وحالته.', dEn: 'Every order or booking from the site is recorded with customer details and status.' },
      { ar: 'رمز دخول للموظفين', en: 'Staff access code', dAr: 'يفتح الفريق النظام برمز تحدده أنت، دون الوصول إلى حسابك.', dEn: 'Your team opens the system with a code you set, without access to your account.' },
      { ar: 'اسأل بياناتك', en: 'Ask your data', dAr: 'اكتب سؤالاً مثل «ما أكثر صنف مبيعاً هذا الشهر؟» واحصل على الإجابة من أرقامك.', dEn: 'Ask “What sold most this month?” and get the answer from your own numbers.' },
      { ar: 'تقرير كل ليلة', en: 'Nightly report', dAr: 'ملخص بالمبيعات والحجوزات وما يحتاج قرارك، الساعة العاشرة مساءً.', dEn: 'A summary of sales, bookings and what needs your decision, at 10 PM.' },
    ],
    ideas: [
      { short: 'نظام إدارة عيادة', shortEn: 'Clinic system', ar: 'نظام لإدارة عيادة أسنان: مواعيد الأطباء، ملفات المرضى، الفواتير، ورسالة تذكير قبل الموعد', en: 'A dental clinic system: doctor schedules, patient files, invoices and an appointment reminder', kind: 'system' },
      { short: 'مخزون وفواتير لمحل', shortEn: 'Shop stock & invoices', ar: 'نظام مخزون وفواتير لمحل قطع غيار سيارات: الأصناف، الكميات، تنبيه عند النقص، فواتير البيع، وتقرير يومي', en: 'A stock and invoicing system for a car parts shop: items, quantities, low-stock alerts, sales invoices and a daily report', kind: 'system' },
    ],
  },
];

export const SURPRISE = [
  { kind: 'menu', ar: 'قائمة طعام رقمية لمطعم مشويات في المعادي: أقسام بالصور والأسعار، سلة، طلب عبر واتساب، ورمز QR لكل طاولة', en: 'A digital menu for a grill restaurant in Maadi: photo sections with prices, a cart, WhatsApp ordering and a QR code per table' },
  { kind: 'booking', ar: 'موقع لصالون تجميل في الشيخ زايد: قائمة الخدمات بالأسعار، حجز موعد باختيار الخبيرة والوقت، ومعرض أعمال', en: 'A beauty salon site in Sheikh Zayed: services with prices, booking by specialist and time, and a work gallery' },
  { kind: 'website', ar: 'موقع لمكتب محاماة في الإسكندرية: مجالات الممارسة، فريق المحامين، مقالات قانونية، وحجز استشارة', en: 'A law firm site in Alexandria: practice areas, the team, legal articles and consultation booking' },
  { kind: 'store', ar: 'متجر لمنتجات العناية بالبشرة الطبيعية: تصفية حسب نوع البشرة، صفحة لكل منتج بالمكونات، وسلة بالدفع عند الاستلام', en: 'A natural skincare store: filter by skin type, a page per product with ingredients and a cash-on-delivery cart' },
  { kind: 'system', ar: 'نظام لإدارة صالة رياضية: الاشتراكات وتواريخ التجديد، جدول الحصص، حضور الأعضاء، وتقرير الإيرادات', en: 'A gym management system: memberships and renewals, class schedule, member attendance and a revenue report' },
  { kind: 'app', ar: 'تطبيق جوال لمخبز: المنتجات اليومية، الطلب المسبق مع وقت الاستلام، وبرنامج نقاط للعملاء', en: 'A bakery mobile app: daily products, pre-orders with pickup time and a loyalty points program' },
  { kind: 'website', ar: 'موقع لمدرسة لغات: الدورات والمستويات، جدول المواعيد، اختبار تحديد مستوى قصير، ونموذج تسجيل', en: 'A language school site: courses and levels, timetable, a short placement test and a registration form' },
  { kind: 'store', ar: 'متجر أثاث منزلي: غرف وتصنيفات، صفحة لكل قطعة بالمقاسات والألوان، وحجز زيارة للمعرض', en: 'A home furniture store: rooms and categories, a page per piece with sizes and colours, and showroom visit booking' },
  { kind: 'landing', ar: 'صفحة هبوط لمؤتمر تقني في القاهرة: المتحدثون، جدول الجلسات، فئات التذاكر، وخريطة المكان', en: 'A landing page for a tech conference in Cairo: speakers, session schedule, ticket tiers and a venue map' },
  { kind: 'system', ar: 'نظام لإدارة مطبخ سحابي: الطلبات الواردة من عدة قنوات، حالة التحضير، السائقين، وتقرير المبيعات اليومي', en: 'A cloud kitchen system: orders from several channels, prep status, drivers and a daily sales report' },
  { kind: 'website', ar: 'موقع لشركة مقاولات وتشطيبات: المشاريع المنفذة بالصور، الخدمات، مراحل العمل، وطلب معاينة', en: 'A contracting and finishing company site: completed projects with photos, services, work stages and a site visit request' },
  { kind: 'booking', ar: 'موقع لعيادة علاج طبيعي: الحالات التي نعالجها، الأخصائيون، الباقات، وحجز جلسة أونلاين', en: 'A physiotherapy clinic site: conditions treated, specialists, packages and online session booking' },
];
