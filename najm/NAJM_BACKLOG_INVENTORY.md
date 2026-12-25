# نجم: جرد بنود الخطة الـ271 بندًا بندًا

آخر تحديث: 20 ديسمبر 2026، عند النسخة المنشورة `0135e8a` (الدفعة 13).

## كيف يُقرأ

- كل بند من ملحق خطة V4 (32 محورًا) له حالة وموضع الدليل في المستودع.
- الحالات: **مبني** (الكود موجود ويؤدي البند)، **جزئي** (موجود وينقصه ما بين القوسين)، **مفقود**، **ينتظر المالك**، **قرار** (قرار محرك أو قرار تجاري).
- الدليل هو ملف في المستودع. تحققت آليًا أن كل ملف مذكور موجود، وراجعت محتوى عينة من نحو 60 ملفًا بالبحث داخلها. لم أراجع كل ملف سطرًا سطرًا.
- **«مبني» هنا تعني وجود الكود بالقراءة، لا نجاح اختبار من أول الرحلة لآخرها.** معيار الخطة للإنجاز أعلى من ذلك، وما اجتاز اختبارًا فعليًا مسجل في `NAJM_ENGINE_ACCEPTANCE.md` و`NAJM_TEST_RESULTS.md`.
- بنود `najm_*` بلا مسار هي جداول أو دوال في قاعدة البيانات.

## المجموع

| الحالة | العدد | في تقرير الأساس صباح 20 ديسمبر |
|---|---|---|
| مبني | 123 | 110 |
| جزئي | 113 | 116 |
| مفقود | 7 | 16 |
| ينتظر المالك | 7 | 7 |
| قرار | 21 | 22 |
| **المجموع** | **271** | **271** |

الفرق عن تقرير الأساس سببه دفعات اليوم (Playwright في CI، كتالوج المنتجات، الفاتورة، الربح) وتصحيح ثلاثة بنود وُجد كودها عند المراجعة: مفاتيح المرور، التقويم الهجري، وعرض الاستعلامات البطيئة للمدير.

## 01 محرك الذكاء الاصطناعي

| البند | الحالة | الدليل والملاحظة |
|---|---|---|
| وكلاء متخصصون متعددون (Multi-Agent) | قرار | lib/engine/registry.ts (محرك واحد يخدم الآن؛ التقسيم لوكلاء قرار محرك) |
| توزيع المهام على النماذج والتنفيذ بالتوازي | جزئي | lib/models.ts، lib/modelHealth.ts (اختيار نموذج وبديل؛ لا تنفيذ متوازٍ) |
| استكمال بناء متوقف من نقطة حفظ | مبني | app/api/generate/route.ts (`salvage` يحفظ الأقسام المكتملة)، lib/resume.ts (نقطة الحفظ في ذاكرة المشروع: الطلب الأصلي ومتطلباته، و«كمّل الباقي» يضيف الناقص فقط)، tests/resume.test.ts (بضغطة من المالك لا تلقائيًا، لأن الإكمال يخصم نجومًا؛ لم يجرب ببناء حقيقي مقطوع) |
| إيقاف وإلغاء البناء الجاري | مبني | app/api/generate/cancel |
| عرض التقدم الحقيقي والمرحلة | مبني | components/BuildStage.tsx، components/buildPhase.ts، supabase/schema_v65_build_live.sql |
| تقدير النجوم قبل التنفيذ وعرض الفعلي | مبني | app/api/estimate، lib/charge.ts |
| اختيار النموذج تلقائياً (واليدوي عند الحاجة) | قرار | lib/models.ts (قرار المالك 12 ديسمبر: لا اختيار يدوي للعملاء) |
| بديل عند تعطل المزود ومراقبته وتخزين مؤقت | جزئي | lib/modelHealth.ts، app/api/brain-check (لا تخزين مؤقت للطلبات) |
| إدارة سياق المشاريع الكبيرة واسترجاع المعرفة | جزئي | lib/brain.ts، lib/attach.ts |
| تعديل المتأثر فقط وتحليل الأثر | مبني | lib/textEdit.ts، lib/visualEdit.ts، lib/systemEditEvidence.ts، tests/system-edit-evidence.test.ts |
| طوابير البناء والأولويات والحدود | جزئي | lib/rateLimit.ts، supabase/schema_v81_build_runs.sql (حدود ومحاولات؛ لا طابور دائم) |
| مهام طويلة في الخلفية وإشعار عند الانتهاء | جزئي | lib/ownerMail.ts، supabase/schema_v42_push.sql (إشعار؛ التنفيذ داخل الطلب نفسه) |

## 02 المحادثة وتجربة البناء

| البند | الحالة | الدليل والملاحظة |
|---|---|---|
| Ask Mode بلا تعديل | مبني | app/api/ask |
| Plan Mode بموافقة المستخدم | مبني | app/api/plan، lib/localPlan.ts |
| أوضاع الإصلاح والتصميم والمراجعة والتحسين | مبني | lib/intent.ts (نجم يختار الوضع؛ لا قائمة أوضاع بقرار المالك) |
| مرفقات متعددة وتسجيل صوتي إلى متطلبات | مبني | lib/attach.ts، app/api/transcribe |
| تحديد عنصر أو ملف داخل الطلب | مبني | app/api/visual، lib/visualEdit.ts |
| تعديل رسالة سابقة وتفريع المحادثة | مبني | app/build/[id]/page.tsx («عدّل وأعد الإرسال» و«فرّع من هنا»)، lib/chatBranch.ts، tests/chat-branch.test.ts، supabase/schema_v24_chats.sql (التفريع للمحادثة فقط، والموقع صفحة واحدة نسخها في الأرشيف؛ لم يجرب بحساب مالك حقيقي) |
| بحث في المحادثات واقتراح الخطوة التالية | مبني | app/build/[id]/page.tsx (بحث في المحادثة المفتوحة، ويعرض عدد المطابقات في محادثات المشروع الأخرى مع زر للانتقال إليها)، lib/chatBranch.ts (likePattern، otherChatHits)، tests/chat-branch.test.ts |
| الملفات المتغيرة ومقارنة قبل وبعد | مبني | app/api/check/diff، app/api/versions |
| موافقة على التعديلات الحساسة | مبني | lib/projectGate.ts، supabase/schema_v54_charges_roles_approvals.sql |
| وثيقة متطلبات قابلة للتعديل والإصدارات | مبني | app/api/reqs، components/hub/ReqsBox.tsx |
| ذاكرة منظمة للهوية والقرارات | مبني | lib/brain.ts |
| استخراج المعرفة من PDF و Word و Excel والصور | مبني | lib/extract.ts، lib/office.ts، lib/sheet.ts |
| عزل المعرفة وحماية من النصوص المدسوسة | مبني | lib/untrusted.ts |

## 03 Full Stack وبناء الأنظمة

| البند | الحالة | الدليل والملاحظة |
|---|---|---|
| مشاريع متعددة الملفات والمجلدات | جزئي | app/api/files، components/hub/FilesBox.tsx (ملفات مرفقة بالمشروع؛ الناتج صفحة واحدة) |
| React و TypeScript وأطر حديثة | قرار | lib/engine/registry.ts (FULL_STACK = planned) |
| خادم ومنطق أعمال لكل مشروع | قرار | lib/engine/registry.ts |
| REST API و OpenAPI | جزئي | app/api/v1/openapi.json، lib/apiV1.ts (واجهة نجم العامة لا واجهة لكل مشروع) |
| WebSockets وتحديث لحظي ودوال خادم | جزئي | lib/useLive.ts، app/api/db/[slug] |
| عمال خلفية ومهام مجدولة | جزئي | app/api/cron/flows، app/api/cron/report |
| إدارة حزم NPM وأمانها | قرار | غير منطبق على محرك الصفحة الواحدة |
| متغيرات البيئة والأسرار | مبني | lib/secrets.ts، app/api/secrets، supabase/schema_v72_project_secrets.sql |
| خدمات مستقلة واستيراد مشاريع و ZIP | جزئي | app/api/import، app/new/import |
| تصدير الواجهة والخادم وقاعدة البيانات | جزئي | app/p/[id]/data (تصدير الصفحة والبيانات؛ لا خادم مستقل) |
| Dockerfile وتشغيل مستقل و env.example | قرار | ينتظر محرك المشاريع الكاملة |
| تعدد المؤسسات والفروع | قرار | ينتظر محرك المشاريع الكاملة |
| منطق ERP و CRM مخصص | جزئي | lib/systemQuality.ts، lib/craft.ts (أنظمة تتولد داخل الصفحة مع قاعدة بيانات المشروع) |
| معاملات مالية ذرية ومنع التكرار | مبني | lib/charge.ts، supabase/schema_v54_charges_roles_approvals.sql، دوال الطلبات في supabase/schema_v35_commerce.sql |
| CRUD فعلي مع تحقق ومعالجة أخطاء | جزئي | app/api/db/[slug]، supabase/schema_v17_db_roles.sql |
| أنظمة تتوسع بلا إعادة بناء | قرار | lib/engine/contracts.ts (ProjectSpec v1 أساس فقط) |

## 04 قواعد البيانات

| البند | الحالة | الدليل والملاحظة |
|---|---|---|
| مخطط ديناميكي لكل مشروع | مبني | supabase/schema_v32_data.sql، app/api/db/[slug] |
| محرر بصري للجداول والحقول | مبني | components/hub/DataBox.tsx |
| علاقات وعرض ERD | مبني | components/hub/DataMap.tsx، supabase/schema_v48_db_map.sql |
| مفاتيح وفهارس وقيود | جزئي | supabase/schema_v32_data.sql (قيود حقول؛ لا فهارس يحددها المالك) |
| ترحيلات ومعاينة أثرها | جزئي | components/hub/DataBox.tsx (تغيير حقول؛ لا معاينة أثر كاملة) |
| استعراض وبحث وفلترة وتعديل جماعي | مبني | components/hub/DataBox.tsx، app/p/[id]/data |
| استيراد وتصدير Excel و CSV و JSON | مبني | lib/xlsx.ts، lib/sheet.ts، app/api/import/sheet |
| تحويل Excel إلى نظام | مبني | app/api/import/sheet، lib/sheet.ts |
| ربط قواعد خارجية | مفقود | لا يوجد |
| نسخ تجريبية وفصل التطوير عن الإنتاج | جزئي | supabase/schema_v85_verified_system_drafts.sql (مسودة ومنشور) |
| نسخ احتياطي واستعادة لنقطة زمنية | جزئي | najm_backups (نسخ ليلي)، لا استعادة لنقطة زمنية |
| مراقبة الاستعلامات البطيئة | جزئي | components/admin/SlowQueries.tsx (عرض للمدير؛ لا تنبيه) |
| RLS وعزل بيانات العملاء | مبني | كل جداول najm_ بحماية الصفوف (فحص 20 ديسمبر، NAJM_ENGINE_ACCEPTANCE.md COM-05) |
| بيانات تجريبية قابلة للإزالة ومنع التكرار | جزئي | lib/sampleRows.ts |

## 05 المستخدمون والصلاحيات داخل المشاريع

| البند | الحالة | الدليل والملاحظة |
|---|---|---|
| دخول مستقل لكل تطبيق | مبني | lib/siteAccount.ts، app/s/[slug]/account |
| بريد وكلمة مرور وتحقق واستعادة | جزئي | lib/password.ts، app/s/[slug]/account/api (إرسال البريد ينتظر SMTP_PASS) |
| روابط سحرية و OTP و Google و Microsoft و Apple | جزئي | lib/otp.ts، app/s/google.cb (Google ينتظر المفاتيح؛ لا Microsoft ولا Apple) |
| 2FA و Passkeys وإدارة الجلسات | جزئي | lib/mfa.ts، components/PasskeyBox.tsx، lib/siteSession.ts (لحسابات نجم؛ مواقع العملاء جلسات فقط) |
| أدوار مخصصة ومحرر RBAC | مبني | supabase/schema_v67_custom_roles.sql، components/hub/MembersBox.tsx |
| صلاحيات الصفحات والسجلات والحقول والفروع | جزئي | supabase/schema_v17_db_roles.sql، supabase/schema_v33_roles_password.sql (لا فروع) |
| دعوة وتعليق حسابات وسجل تدقيق | مبني | supabase/schema_v73_site_sessions_log.sql، components/hub/CustomersBox.tsx |
| فرض الصلاحيات على الخادم | مبني | app/api/db/[slug]، supabase/schema_v17_db_roles.sql |
| فصل حسابات نجم عن حسابات التطبيقات | جزئي | lib/siteAccount.ts، lib/siteSession.ts (مفصولة في الكود؛ بلا اختبار عبور منفذ) |

## 06 محرر التصميم Studio

| البند | الحالة | الدليل والملاحظة |
|---|---|---|
| سحب وإفلات وتحديد وإعادة ترتيب | مبني | components/Studio.tsx |
| لوحة الطبقات والتحديد المتعدد | مبني | components/Studio.tsx |
| تحكم Grid و Flexbox والمسافات | مبني | components/Studio.tsx |
| خطوط وألوان وتدرجات وحدود وظلال | مبني | components/Studio.tsx، lib/palette.ts |
| حركات وحالات Hover و Active و Focus | مبني | components/Studio.tsx |
| معاينات الأجهزة ونقاط توقف مخصصة | مبني | app/build/[id]/page.tsx (ثلاثة مقاسات وعرض مخصص بالبكسل؛ كان مبنياً والجرد لم يذكره) |
| مكونات قابلة لإعادة الاستخدام ومتغيراتها | مبني | components/Studio.tsx (حفظ القسم كمكوّن جديد أو كشكل آخر من مكوّن محفوظ، واختيار الشكل عند الإضافة)، lib/blockVariants.ts، tests/block-variants.test.ts، lib/library.ts، app/library. الحد: لا تحديث مرتبط، فتعديل المكوّن المحفوظ لا يغيّر النسخ المدرجة سابقاً. لم يُجرَّب بجلسة مالك حقيقية. |
| أنماط عامة و Design Tokens | جزئي | lib/palette.ts، lib/directions.ts |
| نسخ الخصائص وتراجع وإعادة | مبني | components/Studio.tsx |
| مزامنة التعديل البصري مع الكود | مبني | lib/visualEdit.ts، components/CodeEditor.tsx |
| تعديل عنصر محدد بالذكاء | مبني | app/api/visual |
| إدارة الأقسام والصفحات بصرياً | جزئي | lib/siteRoutes.ts، lib/blocks.ts |
| تعديلات يدوية بلا نجوم | مبني | components/Studio.tsx، app/api/textedit |

## 07 جودة التصميم والاستيراد

| البند | الحالة | الدليل والملاحظة |
|---|---|---|
| تنوع التصاميم واتجاهات للاختيار | مبني | lib/directions.ts، components/DirectionCards.tsx، lib/craft.ts |
| استيراد Figma و Stitch | جزئي | app/api/figma (Figma فقط) |
| تحويل الرسومات واللقطات إلى واجهات | جزئي | lib/attach.ts (الصورة مرجع للبناء) |
| استخراج نظام تصميم من مرجع مصرح | جزئي | lib/palette.ts، قاعدة ملكية الموقع في lib/intent.ts |
| مكتبات خطوط وأيقونات ورسومات مرخصة | جزئي | lib/library.ts، components/IconByName.tsx |
| مكتبة أصول لكل مشروع | مبني | supabase/schema_v55_assets_library.sql، components/LibraryPicker.tsx |
| توليد الصور وتحريرها وإزالة الخلفية وضغطها | جزئي | lib/genimg.ts، lib/images.ts (لا إزالة خلفية) |
| WebP و AVIF وتناسق الخطوط والألوان | جزئي | lib/webp.ts (WebP فقط) |
| فحص التباين وإمكانية الوصول | مبني | lib/probe.ts |
| مراجعة آلية بلقطات حقيقية | جزئي | tests/browser/run.ts (لقطات في CI لصفحات اختبار؛ لا مراجعة لكل بناء) |

## 08 محرر الكود

| البند | الحالة | الدليل والملاحظة |
|---|---|---|
| محرر وملفات وتبويبات | جزئي | components/CodeEditor.tsx (محرر خاص، لا Monaco) |
| بحث واستبدال وتلوين وإكمال | مبني | components/CodeEditor.tsx، lib/codeComplete.ts |
| تشخيص TypeScript وتنسيق وفحص | جزئي | lib/codeTools.ts (تنسيق وفحص HTML؛ لا TypeScript) |
| مقارنة واقتراحات وشرح وإعادة هيكلة | مبني | app/api/code-ai، app/api/check/diff |
| إدارة الحزم | قرار | غير منطبق على محرك الصفحة الواحدة |
| طرفية معزولة | قرار | غير منطبق على محرك الصفحة الواحدة |
| سجلات البناء والتشغيل والأخطاء والشبكة | جزئي | components/ConsolePanel.tsx، components/hub/BuildLogBox.tsx (لا مفتش شبكة) |
| أسرار بلا إظهار ووضع المطور | مبني | components/hub/SecretsBox.tsx، app/developers |
| تنزيل ورفع ملفات ومجلدات | مبني | components/hub/FilesBox.tsx، app/api/files |

## 09 Git وإدارة النسخ

| البند | الحالة | الدليل والملاحظة |
|---|---|---|
| GitHub App بأقل صلاحيات | ينتظر المالك | lib/github.ts، app/api/github (يعمل برمز المستخدم؛ التطبيق الرسمي ينتظر تسجيله) |
| استيراد وإنشاء مستودعات | جزئي | lib/github.ts |
| مزامنة ثنائية وفروع | جزئي | lib/github.ts (دفع وسحب؛ لا فروع) |
| سجل وطلبات دمج وحل تعارضات | جزئي | lib/github.ts |
| رسائل تلقائية ومراجعة قبل الدمج | جزئي | app/api/check/diff |
| GitLab و Bitbucket | مبني | lib/gitlab.ts، lib/bitbucket.ts |
| معاينة لكل فرع | مبني | lib/branchPreview.ts، lib/github.ts (listBranches، peekBranch)، app/api/github (branches، peek)، components/hub/FilesBox.tsx (زر «عاين فرعاً»)، tests/branch-preview.test.ts. تعرض الصفحة الرئيسية لأي فرع من مستودع GitHub مع ملفات CSS وJS الخاصة به داخل إطار مقفل، ولا تحفظ شيئاً. الحد: GitHub فقط، والصفحة الرئيسية فقط. لم يُجرَّب بمستودع مربوط حقيقي. |
| نقاط حفظ وإصدارات مسماة واستعادة | مبني | app/api/versions |
| استيراد مشاريع من منصات أخرى | قرار | app/new/import (صفحات فقط؛ مشاريع React تنتظر محرك المشاريع الكاملة) |

## 10 الاختبارات والجودة

| البند | الحالة | الدليل والملاحظة |
|---|---|---|
| Playwright ومتصفح حقيقي | مبني | tests/browser/run.ts، tests/browser/runtime.ts، ../.github/workflows/najm-ci.yml |
| اختبار الروابط والأزرار والنماذج والدخول و CRUD | جزئي | lib/probe.ts، lib/qa.ts، components/SiteTest.tsx |
| اختبار الدفع التجريبي | مبني | supabase/schema_v59_test_orders.sql |
| اختبارات وحدة وتكامل و E2E و API | جزئي | tests/*.test.ts (13 ملفاً، وحدة فقط؛ لا تكامل مع قاعدة بيانات) |
| مقارنة بصرية وإتاحة وأداء | جزئي | lib/probe.ts، lib/scan.ts (لا مقارنة بصرية) |
| أخطاء Console والشبكة والأصول المفقودة | مبني | lib/probe.ts، app/api/img-check |
| كل المقاسات و RTL/LTR | مبني | tests/browser/run.ts (ستة مقاسات من 280 إلى 2560) |
| تقارير نتائج بأدلة | جزئي | NAJM_TEST_RESULTS.md، لقطات CI |
| بوابة جودة تمنع النشر المعطوب | مبني | lib/qualityGate.ts، supabase/schema_v31_quality.sql (najm_publish_guard) |

## 11 الإصلاح التلقائي

| البند | الحالة | الدليل والملاحظة |
|---|---|---|
| كشف أخطاء البناء والتشغيل والتبعيات | جزئي | lib/qualityGate.ts، lib/probe.ts (لا تبعيات ولا TypeScript) |
| تشخيص وإصلاح محدود مع نقطة حفظ | مبني | app/api/generate/route.ts، app/api/versions |
| إعادة اختبار وتراجع تلقائي | مبني | app/api/generate/route.ts، lib/qualityGate.ts |
| شرح للمستخدم وحدود زمنية ومالية | مبني | lib/charge.ts |
| عدم تعديل الإنتاج تلقائياً | مبني | supabase/schema_v85_verified_system_drafts.sql |

## 12 الاستضافة والنشر

| البند | الحالة | الدليل والملاحظة |
|---|---|---|
| بيئة تشغيل معزولة بحدود موارد | قرار | ينتظر محرك المشاريع الكاملة |
| منع الوصول لأسرار المنصة والمشاريع الأخرى | جزئي | lib/safeRuntime.ts، lib/safeFetch.ts، NAJM_RUNTIME_SECURITY.md |
| نشر بنقرة ومراحل معاينة وإنتاج | جزئي | app/build/[id]/page.tsx، app/s/[slug] (مسودة ومنشور؛ لا Staging) |
| نطاقات فرعية ومخصصة و SSL | ينتظر المالك | lib/domains.ts، app/api/domains/check (سجلات DNS لـ najmbot.com) |
| شراء النطاق آلياً | ينتظر المالك | يدوي الآن؛ يحتاج حساب مزود وموافقة على الإنفاق |
| سجل النشر والرجوع وفحص الصحة | مبني | app/api/versions، app/api/health/[slug]، components/hub/HealthBox.tsx |
| مراقبة التوفر والموارد | جزئي | supabase/schema_v36_health_insights.sql، supabase/schema_v69_resources_alerts.sql |
| تخزين ملفات ونسخ احتياطية واستعادة | جزئي | app/api/upload-url، najm_backups (استعادة غير مختبرة) |
| تصدير كامل وتشغيل مستقل | جزئي | app/p/[id]/data، تنزيل الصفحة |
| بريد أعمال | جزئي | supabase/schema_v70_email_providers.sql (ربط مزود؛ لا شراء) |

## 13 الأتمتة

| البند | الحالة | الدليل والملاحظة |
|---|---|---|
| محرر مرئي للعقد | مبني | components/hub/FlowCanvas.tsx |
| محفزات (سجل، نموذج، طلب، دفع، وقت، Webhook) | مبني | lib/flows.ts، app/api/flows/hook/[token]، app/api/cron/flows |
| إجراءات (بيانات، بريد، واتساب، API، تقرير، ذكاء، موافقة) | مبني | lib/flows.ts |
| شروط وفروع وحلقات وتأخير | مبني | lib/flows.ts (خطوة `repeat` لكل عنصر من قائمة بحد 20 دورة)، components/hub/FlowCanvas.tsx، supabase/schema_v52_wish_waits.sql، tests/flows.test.ts (تصحيح 20 ديسمبر: الحلقات كانت مبنية) |
| إعادة محاولة ومعالجة أخطاء ومنع تكرار | جزئي | lib/flows.ts |
| وضع تجربة وسجل وإصدارات | مبني | app/api/hooks/test، supabase/schema_v79_flow_versions.sql، supabase/schema_v82_flow_report.sql |
| إنشاء مسار من وصف طبيعي | مبني | app/api/flows |

## 14 التكاملات

| البند | الحالة | الدليل والملاحظة |
|---|---|---|
| إطار موحد REST و OAuth و Webhooks و MCP | جزئي | lib/connections.ts، lib/hooks.ts، lib/mcp (لا GraphQL) |
| إدارة الأسرار والتحقق من الاتصال وصحته | جزئي | app/api/connections، components/hub/ConnectionsBox.tsx |
| بوابات الدفع (10) | جزئي | lib/paymob.ts، lib/stripePay.ts، lib/paypalPay.ts (3 من 10) |
| المراسلة | جزئي | lib/wa.ts، lib/mail.ts، lib/connections.ts (Telegram و Twilio و Resend؛ واتساب ينتظر المفاتيح) |
| أدوات الإنتاجية (Google و Microsoft و Slack و Notion) | جزئي | Slack فقط كخطوة في سير العمل: lib/connections.ts (لا Google ولا Microsoft ولا Notion) |
| أنظمة الأعمال (Odoo و Zoho و HubSpot وغيرها) | جزئي | supabase/schema_v60_odoo.sql، lib/connections.ts، app/api/import/store |
| شركات الشحن | مفقود | لا يوجد (يحتاج حسابات تجريبية) |
| التحليلات (GA4 و GTM و Meta و TikTok و Clarity) | مبني | lib/sitePixels.ts |
| متجر تكاملات | مفقود | لا يوجد |
| لا نجاح قبل التحقق الفعلي | جزئي | app/api/connections (تحقق لبعض المزودين) |

## 15 التجارة الإلكترونية

| البند | الحالة | الدليل والملاحظة |
|---|---|---|
| كتالوج وتصنيفات ومتغيرات ومخزون وسلة و Checkout | جزئي | lib/catalog.ts، supabase/schema_v89_products.sql، public/najm-runtime.js (لا صور متعددة ولا مجموعات؛ بلا طلب حقيقي مجرب) |
| حسابات العملاء وضيف وكوبونات وضرائب | مبني | lib/store.ts، supabase/schema_v35_commerce.sql، tests/store.test.ts |
| شحن وتتبع ودفع إلكتروني وعند الاستلام | جزئي | components/hub/StoreBox.tsx، app/api/pay/[slug] (مناطق وتتبع يدوي؛ لا شركات شحن) |
| طلبات ومرتجعات واسترداد وفواتير | جزئي | components/hub/StoreBox.tsx، lib/invoice.ts، app/s/[slug]/order/[ref]/invoice (الاسترداد عبر البوابة يدوي) |
| سلة متروكة وتقييمات ومفضلة | مبني | supabase/schema_v44_store_more.sql، app/api/wish، تقييمات المنتجات: supabase/schema_v91_product_reviews.sql، app/api/reviews، components/hub/ReviewsBox.tsx (لم تجرب بحساب مالك حقيقي) |
| منتجات رقمية واشتراكات وعملات ولغات | جزئي | supabase/schema_v44_store_more.sql (رقمية؛ لا اشتراكات) |
| تقارير المبيعات والمخزون والفروع | جزئي | najm_store_report، lib/profit.ts، tests/profit.test.ts (لا فروع) |
| فصل مدفوعات نجم عن التجار | مبني | lib/paddle.ts مقابل lib/payServer.ts |

## 16 إدارة الأعمال بعد النشر

| البند | الحالة | الدليل والملاحظة |
|---|---|---|
| لوحات بيانات مرتبطة بالتطبيق | جزئي | app/p/[id]/insights، components/hub/StatsBox.tsx |
| وحدات الأعمال (عملاء، مبيعات، حجوزات، مخزون...) | جزئي | components/hub/CustomersBox.tsx، lib/booking.ts، components/hub/StoreBox.tsx |
| وحدات حسب النشاط | جزئي | lib/features.ts |
| مساعد يجيب من البيانات بالصلاحيات | جزئي | app/api/agent/[slug]، lib/agentsCore.ts |
| تقارير دورية وتنبيهات | مبني | app/api/cron/report، lib/report.ts، supabase/schema_v78_overdue.sql |
| تصدير PDF و Excel وإرسال | مبني | app/p/[id]/report، lib/xlsx.ts |

## 17 الوكلاء

| البند | الحالة | الدليل والملاحظة |
|---|---|---|
| وكلاء مبيعات وخدمة وتسويق وتشغيل | جزئي | lib/agents.ts، lib/personas.ts |
| دور وهدف وأدوات وصلاحيات وميزانية | مبني | supabase/schema_v40_agents.sql، components/hub/AgentsBox.tsx |
| سجل وإيقاف واستئناف وإشعارات | مبني | supabase/schema_v53_stats_customers_agents.sql |
| موافقة بشرية قبل الحساس | مبني | lib/agentsCore.ts، supabase/schema_v54_charges_roles_approvals.sql |
| مساعد صوتي في التطبيقات الناتجة | مبني | app/s/[slug]/najm-call/[name]، supabase/schema_v19_voice.sql |

## 18 تطبيقات الجوال

| البند | الحالة | الدليل والملاحظة |
|---|---|---|
| PWA و Expo | جزئي | app/s/[slug]/manifest.webmanifest، app/s/[slug]/sw.js، ../najm-mobile (تطبيق نجم نفسه) |
| توليد Android و iOS أصلي لكل مشروع | قرار | ينتظر قرار المحرك |
| معاينة على الأجهزة والمحاكيات | قرار | ينتظر قرار المحرك |
| تنقل أصلي وإشعارات وعمل بلا اتصال | قرار | supabase/schema_v42_push.sql (للويب فقط) |
| كاميرا وموقع وتخزين | قرار | ينتظر قرار المحرك |
| أيقونات وشاشات بدء وملفات APK | قرار | ينتظر قرار المحرك |
| النشر في المتاجر | ينتظر المالك | يحتاج حسابات المطورين |

## 19 SEO والتسويق

| البند | الحالة | الدليل والملاحظة |
|---|---|---|
| عناوين ووصف و Canonical و OG وخريطة و robots | مبني | lib/siteSeo.ts، app/s/[slug]/sitemap.xml، app/s/[slug]/robots.txt |
| بيانات منظمة وتحويلات و Alt و hreflang | مبني | lib/siteSeo.ts، lib/siteRoutes.ts |
| تدقيق SEO وسرعة وروابط وإتاحة | مبني | lib/seoCheck.ts، lib/scan.ts |
| قابلية الاكتشاف في محركات الإجابة | مبني | app/s/[slug]/llms.txt |
| مدونة CMS بصلاحيات وجدولة | مبني | lib/blog.ts، components/hub/BlogPanel.tsx، supabase/schema_v66_blog_cms_subscribers.sql |
| أدوات المحتوى والفيديو والشعار | جزئي | components/hub/LogoMaker.tsx، components/hub/PromoVideo.tsx، components/hub/ContentCards.tsx |
| عروض تقديمية | جزئي | components/hub/SlidesDeck.tsx |
| إدارة حملات إعلانية | مفقود | لا يوجد |
| جدولة المحتوى وتتبع الأداء وإلغاء الاشتراك | جزئي | app/s/[slug]/blog/subscribe، components/hub/BlogPanel.tsx |

## 20 التحليلات والمراقبة

| البند | الحالة | الدليل والملاحظة |
|---|---|---|
| زيارات ومصادر وتحويلات وأحداث | مبني | app/api/track، app/api/stats، components/hub/StatsBox.tsx |
| مقارنة زمنية ولوحات وتصدير | جزئي | app/p/[id]/insights |
| تسجيل جلسات وخرائط حرارية | جزئي | components/hub/HeatmapBox.tsx، supabase/schema_v46_heatmaps.sql (لا تسجيل جلسات) |
| أداء المنشور وأخطاؤه و Core Web Vitals | مبني | najm_site_vitals، najm_site_errors، components/hub/HealthBox.tsx |
| تنبيهات الأعطال وصفحة حالة حقيقية | مبني | app/status، app/api/status/history، supabase/schema_v37_status.sql |
| تحليلات المنصة (تفعيل، احتفاظ، إيراد) | مبني | components/hub/RetentionBox.tsx، supabase/schema_v58_retention.sql، app/admin |
| تكلفة الذكاء لكل مستخدم ومشروع ونجاح البناء | جزئي | lib/aiCost.ts، components/admin/AiCosts.tsx، app/admin/gate (بيانات قليلة بعد) |

## 21 التعاون

| البند | الحالة | الدليل والملاحظة |
|---|---|---|
| صلاحيات دقيقة ومخصصة | مبني | supabase/schema_v67_custom_roles.sql |
| مساحات عمل ومؤسسات ودعوات | جزئي | supabase/schema_v39_team.sql، components/hub/MembersBox.tsx (لا مؤسسات متعددة لكل حساب) |
| تعليقات ومراجعات وموافقات | مبني | app/s/review/[token]، supabase/schema_v38_review_threads.sql |
| تعاون لحظي | مبني | components/LiveTogether.tsx، lib/useLive.ts |
| سجل نشاط ونقل ملكية ومشاركة أصول | مبني | components/hub/ActivityBox.tsx، components/hub/HandoffBox.tsx، supabase/schema_v77_project_activity.sql |
| ميزانية النجوم للفريق | مبني | supabase/schema_v39_team.sql |

## 22 المعرض والقوالب

| البند | الحالة | الدليل والملاحظة |
|---|---|---|
| معرض قوالب مواقع ومتاجر وأنظمة | جزئي | app/templates، lib/templates.ts، lib/tplBuilt.ts (القوالب الـ76 ليست كلها مبنية) |
| قوالب UI ومسارات ووكلاء | جزئي | lib/blocks.ts، lib/flows.ts |
| معاينات فعلية وبحث وتقييمات حقيقية | مبني | components/TplLive.tsx، supabase/schema_v80_gallery_ratings.sql |
| تثبيت وتحديث وإزالة بإصدارات | جزئي | app/api/templates/use (لا تحديث ولا إزالة) |
| مجانية ومدفوعة ومساهمات وترخيص | مبني | supabase/schema_v41_gallery_handoff.sql، app/admin/payouts |
| مراجعة أمنية للإضافات | جزئي | lib/scan.ts، app/admin/templates |

## 23 الوكالات والمؤسسات

| البند | الحالة | الدليل والملاحظة |
|---|---|---|
| مساحات وكالات بلا اختلاط | جزئي | supabase/schema_v63_agencies.sql، supabase/schema_v76_agency_access.sql |
| White Label وبوابات عملاء وتسليم | جزئي | components/ManagedBy.tsx، components/hub/HandoffBox.tsx |
| نسخ مشاريع وتقارير استخدام وفوترة عملاء | جزئي | components/AdminAgencies.tsx، app/account/AgencyBox.tsx |
| موزعون بشروط | قرار | قرار تجاري |
| SSO و SAML وحسابات خدمة و API | جزئي | lib/apiV1.ts، app/account/DevKeys.tsx (مفاتيح API؛ لا SSO) |
| سياسات وصول واحتفاظ وتدقيق مؤسسي | مفقود | لا يوجد |
| بيئات مخصصة | قرار | قرار تجاري |

## 24 النجوم والاشتراكات

| البند | الحالة | الدليل والملاحظة |
|---|---|---|
| تقدير قبل التنفيذ وتكلفة فعلية | مبني | app/api/estimate، lib/charge.ts |
| سجل ذري ومنع الخصم المزدوج | مبني | lib/charge.ts، supabase/schema_v54_charges_roles_approvals.sql |
| رد النجوم عند الفشل | مبني | lib/charge.ts |
| حدود وتنبيهات وشراء وتوزيع | مبني | lib/lowStars.ts، lib/planOverride.ts، app/billing |
| دراسة اقتصاديات الوحدة | جزئي | NAJM_CAPACITY.md، lib/aiCost.ts |
| تجربة مجانية أوسع | قرار | supabase/schema_v64_free_trial.sql (قرار تسعير) |
| لا تغيير أسعار أو أرصدة بلا موافقة | مبني | قاعدة عمل مطبقة؛ NAJM_DECISIONS.md |

## 25 الأمان والخصوصية

| البند | الحالة | الدليل والملاحظة |
|---|---|---|
| تدقيق OWASP وعزل المستأجرين واختبار العبور | جزئي | NAJM_RUNTIME_SECURITY.md، NAJM_ENGINE_ACCEPTANCE.md COM-05 (بالقراءة؛ لا اختبار بحسابين) |
| حماية الحقن و XSS و CSRF و SSRF والرفع | مبني | lib/safeFetch.ts، lib/svgSafe.ts، lib/untrusted.ts، lib/invoice.ts |
| حدود المعدل ومكافحة الإساءة | مبني | lib/rateLimit.ts، tests/rate-limit.test.ts |
| تشفير وإدارة أسرار وتدويرها | جزئي | lib/secrets.ts، supabase/schema_v50_vault_notify.sql (لا تدوير آلي) |
| فحص التبعيات ورؤوس الأمان والكوكيز | مبني | next.config.mjs (رؤوس الأمان)، supabase/schema_v30_security.sql، فحص الحزم في ../.github/workflows/najm-ci.yml، package.json (overrides: postcss 8.5.35، وnpm audit نظيف منذ 23 ديسمبر) |
| عزل تنفيذ الأكواد | قرار | lib/safeRuntime.ts (الصفحات على نطاق مواقع منفصل؛ تنفيذ خادم ينتظر المحرك) |
| فحص أمان المشاريع الناتجة | مبني | lib/scan.ts، lib/sitecheck.ts |
| منع النشر عند خطر حرج | مبني | supabase/schema_v31_quality.sql، supabase/schema_v84_require_system_pin_for_publication.sql |
| سجل تدقيق ونسخ مشفرة واستعادة مختبرة | جزئي | najm_admin_log، najm_backups (استعادة غير مختبرة) |
| تصدير وحذف بيانات المستخدم | جزئي | app/api/account (الحذف ينتظر مفتاح Supabase) |
| مكافحة التصيد وإساءة الاستضافة | مبني | app/api/abuse، app/report، supabase/schema_v74_abuse_reports.sql |
| لا شهادات امتثال غير مثبتة | مبني | app/privacy، app/terms |

## 26 العربية والتوسع

| البند | الحالة | الدليل والملاحظة |
|---|---|---|
| i18n عربي وإنجليزي و RTL/LTR | جزئي | components/providers.tsx (واجهة نجم الإنجليزية غير مكتملة) |
| اختبار التصميم العربي | جزئي | tests/browser/run.ts (صفحات اختبار عربية) |
| خطوط وبحث عربي وتنسيق عملات وتواريخ | جزئي | lib/cairo.ts، lib/paymob.ts (normName) |
| تقويم هجري وتوثيق بلغتين | جزئي | app/account/DatePref.tsx (هجري اختياري؛ التوثيق عربي فقط) |
| متطلبات الدفع والفوترة المحلية | جزئي | lib/invoice.ts، lib/store.ts (لا فاتورة ضريبية إلكترونية) |

## 27 الموقع العام والمصداقية

| البند | الحالة | الدليل والملاحظة |
|---|---|---|
| توحيد الدومين وتحويل 301 | ينتظر المالك | middleware.ts (النطاقات كلها تعمل؛ التوحيد قراره) |
| توحيد Canonical والروابط القديمة | جزئي | lib/siteSeo.ts |
| سجل مركزي لحالة المزايا | جزئي | lib/features.ts، app/features، app/changelog |
| معرض مشاريع حقيقية قابلة للتجربة | جزئي | components/WorkShowcase.tsx، lib/showcase.ts |
| فيديو استعراضي وصور فعلية | ينتظر المالك | يحتاج تسجيله وموافقته |
| دراسات حالة وشهادات حقيقية | ينتظر المالك | لا شهادات مختلقة؛ تنتظر عملاء حقيقيين |
| إخفاء العدادات الصفرية | مبني | app/page.tsx |
| صفحات حلول وأمان و Trust Center | جزئي | app/features، app/privacy، app/developers |
| صفحة حالة وخارطة طريق و FAQ | جزئي | app/status، app/help، app/changelog |
| تحسين التحويل والسرعة والموبايل | جزئي | app/page.tsx، lib/abTest.ts |

## 28 البداية وتجربة المستخدم

| البند | الحالة | الدليل والملاحظة |
|---|---|---|
| رحلة قصيرة لأول مشروع | مبني | app/welcome، components/OnboardGate.tsx، lib/onboarding.ts |
| اقتراحات حسب النشاط | مبني | lib/categories.ts، components/CategoryPicker.tsx |
| رفع شعار واستخراج الهوية | مبني | app/api/logo، lib/palette.ts |
| جولة تفاعلية ومساعدة سياقية | جزئي | components/GuidedTour.tsx، components/Tips.tsx |
| معاينة أمثلة وشرح النجوم | مبني | app/pricing، components/PriceLabel.tsx |
| قياس نقاط الانسحاب | مبني | components/AdminSurvey.tsx، supabase/schema_v58_retention.sql |

## 29 لوحة الإدارة العليا

| البند | الحالة | الدليل والملاحظة |
|---|---|---|
| المستخدمون والمشاريع والاشتراكات والنجوم | مبني | app/admin/page.tsx، supabase/schema_v11_admin.sql |
| النماذج والتكاليف والطوابير والأخطاء | مبني | components/admin/AiCosts.tsx، app/admin/gate، app/admin/bench |
| التكاملات والقوالب ومفاتيح المزايا | جزئي | app/admin/templates، supabase/schema_v68_ops_flags.sql (مفاتيح عامة؛ لا مفتاح لكل عميل) |
| تقارير إيراد وتكلفة وأمان وإساءة | مبني | app/admin/page.tsx، supabase/schema_v26_admin_plus.sql |
| صلاحيات إدارية وسجل وتصدير | جزئي | najm_admin_log (دور مدير واحد) |
| وصول الدعم المحدود والمسجل | مبني | components/AdminSupportAccess.tsx، supabase/schema_v57_support_access.sql |

## 30 الأداء والتوسع

| البند | الحالة | الدليل والملاحظة |
|---|---|---|
| قياس الأداء الحالي | جزئي | NAJM_CAPACITY.md، najm_site_vitals |
| استعلامات وفهارس وتخزين مؤقت | جزئي | components/admin/SlowQueries.tsx، lib/siteRender.ts |
| طوابير وعمال وبناء متزامن وبث | جزئي | app/api/generate/route.ts (بث؛ لا طابور) |
| تحميل متأخر وضغط أصول و CDN | جزئي | lib/webp.ts، app/api/img |
| تنظيف الموارد القديمة | مبني | supabase/schema_v75_housekeeping.sql، components/admin/HousekeepingBox.tsx |
| مراقبة الموارد وسجلات منظمة وتنبيهات | جزئي | supabase/schema_v69_resources_alerts.sql، lib/gateLog.ts |
| اختبار حمل وحدود السعة | مفقود | scripts/loadtest.mjs موجود ولم يُشغَّل (يحتاج موافقة) |

## 31 الدعم والنمو

| البند | الحالة | الدليل والملاحظة |
|---|---|---|
| مساعد دعم وقاعدة معرفة | مبني | lib/helpKb.ts، app/api/help، components/SupportChat.tsx |
| تذاكر وتقارير أخطاء وتصعيد بشري | جزئي | najm_support، supabase/schema_v6_issues.sql (محادثة دعم؛ لا نظام تذاكر كامل) |
| إرفاق تشخيص المشروع ومتابعة الرضا | جزئي | components/SupportAttach.tsx |
| إحالة وكوبونات وتتبع حملات | مبني | app/account/Partner.tsx، app/go/[code] |
| اختبار A/B وإعلانات التحديثات ومعرض المجتمع | مبني | lib/abTest.ts، components/Announce.tsx، components/GalleryList.tsx |

## 32 التوثيق والمقارنات

| البند | الحالة | الدليل والملاحظة |
|---|---|---|
| توثيق البنية والواجهات والتشغيل | جزئي | NAJM_ENGINE_ARCHITECTURE.md، app/developers (بعض الوثائق قديمة) |
| مصفوفة منافسين محدثة | مبني | NAJM_COMPETITORS.md، NAJM_VONDERA_PARITY.md |
| اختبار موحد على نجم والمنافسين | مفقود | لم يُنفذ |
| قياس الوقت والتكلفة والنجاح | جزئي | lib/bench.ts، app/admin/bench (مبني ولم يُشغَّل) |
| عدم اختلاق نتائج | مبني | NAJM_COMPETITORS.md، NAJM_CRAFT_VALIDATION.md |
| الملفات الدائمة | مبني | NAJM_*.md في المستودع |

## خدمة المحادثات (أضيفت 2026-12-24، خارج قائمة الـ271)

| البند | الحالة | الدليل |
|---|---|---|
| صندوق وارد موحد، إسناد، وسوم، ملاحظات، ردود جاهزة، ساعات عمل | مبني، جُرّب بمتصفح آلي على قاعدة وهمية | components/hub/InboxBox.tsx، supabase/schema_v92_inbox.sql |
| المساعد يرد باسم النشاط ويحوّل للفريق | مبني، لم يُجرَّب بنموذج حقيقي | lib/inboxServer.ts |
| دردشة الموقع ونافذة دردشة لأي موقع | مبني، جُرّب بالمتصفح الآلي | public/najm-runtime.js، public/najm-widget.js |
| تيليجرام | مبني، لم يُجرَّب ببوت حقيقي | app/api/inbox/hook/telegram |
| واتساب، ماسنجر، إنستغرام (تطبيق العميل على ميتا) | مبني، لم يُجرَّب بحساب ميتا حقيقي | app/api/inbox/hook/meta، lib/inboxChannels.ts |
| الربط بضغطة واحدة مع ميتا | يحتاج المالك (تطبيق ميتا لبلانت ومراجعته) | |
| تقرير الخدمة، توزيع بالدور، تنبيه التأخر، سجل المحادثة | مبني، قاعدة البيانات مفحوصة | supabase/schema_v93_inbox_team.sql |
| الحملات مع الجدولة وإيقاف الاستقبال | مبني، قاعدة البيانات مفحوصة، لا إرسال حقيقي | supabase/schema_v94_inbox_campaigns.sql |
| وسائط ورسائل صوتية، قناة البريد، قوالب واتساب بمتغيرات، صفحة دخول مستقلة للخدمة | ناقص | |
