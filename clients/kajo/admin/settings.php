<?php
declare(strict_types=1);
require_once __DIR__ . '/_init.php';
$u = require_perm('settings.manage');
if (($_GET['backup'] ?? '') === '1') {
    $tmp = KJ_STORAGE . '/backup-' . date('Ymd-His') . '.sqlite';
    db()->exec('VACUUM INTO ' . db()->quote($tmp));
    audit('backup.download', 'settings');
    header('Content-Type: application/octet-stream');
    header('Content-Disposition: attachment; filename="kajo-' . date('Y-m-d-His') . '.sqlite"');
    readfile($tmp);
    @unlink($tmp);
    exit;
}
$fields = [
    'store_name_ar' => ['اسم المحل', 'text'], 'store_name_en' => ['الاسم بالإنجليزي', 'text'], 'tagline_ar' => ['الوصف المختصر', 'text'], 'tagline_en' => ['الوصف بالإنجليزي', 'text'],
    'phone' => ['رقم التليفون', 'text'], 'whatsapp' => ['واتساب (بالكود الدولي، مثال 2010…)', 'text'], 'address_ar' => ['عنوان الفرع (الاستلام من الفرع بيتقفل لحد ما يتكتب عنوان حقيقي)', 'text'], 'address_en' => ['العنوان بالإنجليزي', 'text'], 'map_url' => ['لينك اللوكيشن على جوجل ماب', 'text'],
    'hours_ar' => ['مواعيد العمل', 'text'], 'hours_en' => ['المواعيد بالإنجليزي', 'text'], 'receipt_footer' => ['آخر سطر في الإيصال', 'text'], 'tax_reg' => ['رقم التسجيل الضريبي', 'text'],
    'instapay_handle' => ['عنوان InstaPay', 'text'], 'vfcash_number' => ['رقم فودافون كاش', 'text'],
    'delivery_fee' => ['رسوم التوصيل (ج.م)', 'money'], 'online_min' => ['أقل طلب أونلاين (ج.م)', 'money'], 'online_open' => ['استقبال طلبات الموقع', 'bool'],
    'order_eta_delivery' => ['وقت التوصيل المتوقع اللي بيظهر للزبون (دقيقة)', 'num'], 'order_eta_pickup' => ['وقت تجهيز طلب الاستلام من المحل (دقيقة)', 'num'],
    'stock_online' => ['الموقع: لما الصنف يخلص من المخزن', ['soldout' => 'يفضل ظاهر ومكتوب عليه «خلصان»', 'hide' => 'يختفي من الموقع', 'allow' => 'يتطلب عادي (بالحجز)']],
    'stock_pos' => ['الكاشير: لما الكمية متكفيش', ['warn' => 'تنبيه والكاشير يكمل', 'block' => 'منع البيع (المدير يقدر يسمح)', 'allow' => 'بيع عادي من غير تنبيه']],
    'stock_low' => ['يتكتب «باقي كمية قليلة» لما الرصيد أقل من (كجم أو قطعة)', 'num'], 'stock_show_qty' => ['إظهار الكمية المتاحة للزبون على الموقع', 'bool'],
    'stock_reserve' => ['حجز الكمية لطلبات الموقع اللي لسه متسلمتش', 'bool'],
    'scale_prefixes' => ['بادئة باركود ميزان خارجي (مثال: 20,21)', 'list'], 'scale_mode' => ['باركود الميزان الخارجي فيه', 'mode'], 'max_discount_default' => ['حد الخصم الافتراضي للكاشير الجديد %', 'num'],
    'receipt_width' => ['مقاس الإيصال', ['58' => 'حراري 58 مم', '80' => 'حراري 80 مم', 'a4' => 'A4 (طابعة عادية)']], 'receipt_qr' => ['QR الفاتورة الإلكترونية على الإيصال', 'bool'], 'logo_receipt' => ['اللوجو على الإيصال', 'bool'],
    'scale_label_mode' => ['باركود ستيكر محطة الميزان', ['serial' => 'رقم ستيكر فريد (موصى به: بيتتبع ويتباع مرة واحدة)', 'weight' => 'كود الصنف + الوزن (21)', 'price' => 'كود الصنف + السعر (22)']],
    'scale_label_size' => ['مقاس ستيكر الميزان الافتراضي', ['30x20' => '30 × 20 مم', '40x30' => '40 × 30 مم', '50x30' => '50 × 30 مم', '58x40' => '58 × 40 مم', '60x40' => '60 × 40 مم', '70x50' => '70 × 50 مم', '100x50' => '100 × 50 مم', '100x70' => '100 × 70 مم']],
    'denoms' => ['فئات العملة لعدّ الدرج (مفصولة بفاصلة)', 'list'],
];
if ($_SERVER['REQUEST_METHOD'] === 'POST' && post('act') === 'wa') {
    $c = wa_cfg();
    $c['on'] = !empty($_POST['wa_on']);
    $c['phone_id'] = preg_replace('/\D+/', '', (string)post('wa_phone_id'));
    if (trim((string)post('wa_token')) !== '') $c['token'] = trim((string)post('wa_token'));
    if (post('wa_clear')) { $c['token'] = ''; $c['on'] = false; }
    $c['notify_to'] = implode(',', array_filter(array_map('wa_norm', explode(',', (string)post('wa_notify_to')))));
    $c['owner_new'] = !empty($_POST['wa_owner_new']);
    $c['events'] = array_values(array_intersect(array_keys(KJ_WA_EVENTS), (array)($_POST['wa_events'] ?? [])));
    $c['tpl'] = preg_replace('/[^a-z0-9_]/', '', strtolower((string)post('wa_tpl')));
    $c['tpl_lang'] = preg_replace('/[^a-zA-Z_]/', '', (string)post('wa_tpl_lang')) ?: 'ar';
    set_setting('wa_cfg', $c);
    audit('settings.wa', 'settings');
    if (post('wa_test') && ($to = wa_norm((string)post('wa_test_to'))) !== '') {
        if (!wa_ready()) flash('اتحفظ، بس الإرسال التلقائي مش شغال لسه (لازم التوكن ورقم الـ Phone number ID والتفعيل)', 'err');
        else {
            $id = insert('wa_log', ['to_phone' => $to, 'event' => 'test', 'body' => 'رسالة تجربة من سستم كاچو و بن. لو وصلتك يبقى إشعارات الطلبات شغالة.', 'status' => 'queued', 'at' => now()]);
            $ok = wa_deliver($id);
            flash($ok ? 'اتبعتت رسالة التجربة' : 'الإرسال فشل: ' . (string)qv('SELECT error FROM wa_log WHERE id=?', [$id]), $ok ? 'ok' : 'err');
        }
    } else flash('اتحفظت إعدادات واتساب');
    redirect('settings.php#wa');
}
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    foreach ($fields as $k => [$l, $type]) {
        $v = $_POST[$k] ?? null;
        if (is_array($type)) { set_setting($k, array_key_exists((string)$v, $type) ? (string)$v : array_key_first($type)); continue; }
        $v = match ($type) { 'money' => to_cents($v), 'bool' => !empty($v), 'num' => (float)$v, 'list' => array_values(array_filter(array_map('trim', explode(',', (string)$v)))), default => trim((string)$v) };
        set_setting($k, $v);
    }
    audit('settings.save', 'settings');
    flash('اتحفظت الإعدادات');
    redirect('settings.php');
}
layout_head('الإعدادات', 'settings.php');
?>
<div class="card" id="stock"><p class="help" style="margin:0">المخزن اللي كل قناة بتبيع منه في <a href="stock.php?tab=wh">المخازن</a>. النقاط والمستويات في <a href="loyalty.php">الولاء والنقاط</a>. الفيديوهات في <a href="media.php">فيديو الموقع</a>. الخلطات في <a href="recipes.php">وصفات البن</a>.</p></div>
<form method="post" class="card"><?= csrf_field() ?><div class="grid2">
<?php foreach ($fields as $k => [$l, $type]): $v = setting($k); ?>
  <div><label><?= e($l) ?></label>
  <?php if (is_array($type)): ?><select name="<?= $k ?>"><?= sel($type, (string)$v) ?></select>
  <?php elseif ($type === 'bool'): ?><label class="chk"><input type="checkbox" name="<?= $k ?>" value="1"<?= $v ? ' checked' : '' ?>> مفعّل</label>
  <?php elseif ($type === 'mode'): ?><select name="<?= $k ?>"><?= sel(['weight' => 'الوزن بالجرام', 'price' => 'السعر بالقرش'], $v) ?></select>
  <?php else: ?><input name="<?= $k ?>" value="<?= e($type === 'money' ? (int)$v / 100 : ($type === 'list' ? implode(',', (array)$v) : $v)) ?>"<?= in_array($type, ['money', 'num'], true) ? ' inputmode="decimal"' : '' ?>><?php endif; ?></div>
<?php endforeach; ?>
</div><div class="bar-actions" style="margin-top:18px"><button class="btn primary">حفظ</button></div></form>
<?php $wa = wa_cfg(); $waLog = qall('SELECT * FROM wa_log ORDER BY id DESC LIMIT 15'); ?>
<form method="post" class="card" id="wa"><?= csrf_field() ?><input type="hidden" name="act" value="wa">
  <h3>إشعارات الطلبات على واتساب <span class="badge <?= wa_ready() ? 'ok' : 'mute' ?>"><?= wa_ready() ? 'شغالة تلقائي' : 'يدوي (زرار واتساب عند الكاشير)' ?></span></h3>
  <p class="help">الزبون بيوصله رسالة لما طلبه يتأكد، يجهز، يخرج مع السواق أو يتلغى، فيها رابط يتابع منه الطلب. وإنت بيوصلك إشعار بكل طلب جديد من الموقع.
  الإرسال التلقائي محتاج حساب <b>WhatsApp Business Platform (Cloud API)</b> من Meta على رقم المحل: من business.facebook.com ← WhatsApp ← API Setup خد «Phone number ID» واعمل «System user token» دائم بصلاحية whatsapp_business_messaging.
  لحد ما يتوصل، شاشة الكاشير بتطلع زرار «واتساب للزبون» جنب كل طلب، بيفتح المحادثة والرسالة جاهزة.</p>
  <div class="grid2">
    <div><label>تشغيل الإرسال التلقائي</label><label class="chk"><input type="checkbox" name="wa_on" value="1"<?= !empty($wa['on']) ? ' checked' : '' ?>> مفعّل</label></div>
    <div><label>Phone number ID</label><input name="wa_phone_id" dir="ltr" inputmode="numeric" value="<?= e($wa['phone_id']) ?>"></div>
    <div><label>Access token <?= $wa['token'] !== '' ? '(محفوظ، اكتب جديد عشان تغيّره)' : '' ?></label><input name="wa_token" dir="ltr" type="password" autocomplete="off" placeholder="<?= $wa['token'] !== '' ? '••••••••' . e(substr($wa['token'], -4)) : 'EAAG…' ?>"><?php if ($wa['token'] !== ''): ?><label class="chk"><input type="checkbox" name="wa_clear" value="1"> امسح التوكن</label><?php endif; ?></div>
    <div><label>أرقام توصلها إشعارات الطلبات الجديدة (مفصولة بفاصلة)</label><input name="wa_notify_to" dir="ltr" value="<?= e($wa['notify_to']) ?>" placeholder="2010xxxxxxxx"><label class="chk"><input type="checkbox" name="wa_owner_new" value="1"<?= !empty($wa['owner_new']) ? ' checked' : '' ?>> ابعت لي كل طلب جديد</label></div>
    <div><label>رسائل الزبون</label><?php foreach (KJ_WA_EVENTS as $k => $l): ?><label class="chk"><input type="checkbox" name="wa_events[]" value="<?= $k ?>"<?= in_array($k, (array)$wa['events'], true) ? ' checked' : '' ?>> <?= e($l) ?></label><?php endforeach; ?></div>
    <div><label>اسم القالب المعتمد من Meta (اختياري)</label><input name="wa_tpl" dir="ltr" value="<?= e($wa['tpl']) ?>" placeholder="order_update"><label>لغة القالب</label><input name="wa_tpl_lang" dir="ltr" value="<?= e($wa['tpl_lang']) ?>">
      <p class="help">واتساب بيسمح برسالة حرة لو الزبون كتبلك خلال آخر 24 ساعة. غير كده لازم قالب معتمد فيه متغير واحد {{1}} في النص، والسستم بيحط فيه الرسالة.</p></div>
  </div>
  <div class="bar-actions" style="margin-top:14px"><button class="btn primary">حفظ</button><span class="grow"></span><input name="wa_test_to" dir="ltr" placeholder="رقم للتجربة" style="max-width:180px"><button class="btn" name="wa_test" value="1">حفظ وابعت تجربة</button></div>
  <?php if ($waLog): ?><table class="t" style="margin-top:14px"><tr><th>الوقت</th><th>الرقم</th><th>النوع</th><th>الحالة</th></tr><?php foreach ($waLog as $w) echo '<tr><td>' . e(substr($w['at'], 5, 11)) . '</td><td dir="ltr">' . e($w['to_phone']) . '</td><td>' . e(KJ_WA_EVENTS[$w['event']] ?? ($w['event'] === 'owner_new' ? 'إشعار طلب جديد ليك' : $w['event'])) . '</td><td>' . ['sent' => '<span class="badge ok">اتبعتت</span>', 'failed' => '<span class="badge warn" title="' . e((string)$w['error']) . '">فشلت</span>', 'queued' => '<span class="badge info">في الطابور</span>', 'off' => '<span class="badge mute">يدوي</span>'][$w['status']] . '</td></tr>'; ?></table><?php endif; ?>
</form>
<div class="card"><h3>نسخة احتياطية</h3><p class="help">نزّل نسخة كاملة من قاعدة البيانات (أصناف، فواتير، مخزون، عملاء). احتفظ بيها في مكان آمن.</p><a class="btn" href="?backup=1">تنزيل نسخة احتياطية</a></div>
<div class="card"><h3>تشغيل الكاشير على الجهاز</h3><ol class="small">
  <li>افتح <b>Chrome</b> أو <b>Edge</b> على جهاز الكاشير وادخل على شاشة الكاشير، واختار «تثبيت التطبيق» من شريط العنوان عشان تفتح ملء الشاشة وتشتغل بدون نت.</li>
  <li><b>ماسح الباركود:</b> أي ماسح USB أو بلوتوث بيشتغل ككيبورد. اضبطه يبعت Enter بعد الكود (الإعداد الافتراضي في أغلبها).</li>
  <li><b>طابعة الإيصالات 80مم:</b> عرّفها على الويندوز وخليها الطابعة الافتراضية. للطباعة من غير نافذة تأكيد شغّل Chrome بالخيار <code dir="ltr">--kiosk-printing</code>.</li>
  <li><b>درج الكاش:</b> بيتوصل بالطابعة (RJ11)، وفعّل «فتح الدرج مع كل طباعة» من إعدادات درايفر الطابعة.</li>
  <li><b>محطة الميزان:</b> جهاز (كمبيوتر أو تابلت ويندوز) جنب الميزان، عليه Chrome وطابعة ستيكرات حرارية (زي Xprinter أو Zebra أو TSC). افتح «محطة الميزان»، وصّل الميزان بـUSB/Serial، اختار الصنف، والوزن بيتقرا لوحده، اطبع الستيكر. الكاشير يمسح الستيكر والكيس بيتضاف بوزنه وسعره وخصمه.</li>
  <li><b>ميزان بيطبع باركود لوحده:</b> خليه يطبع بالصيغة 21 + كود PLU (5) + الوزن بالجرام (5)، أو 22 + PLU + السعر بالجنيه.</li>
  <li><b>أي طابعة:</b> الطباعة من المتصفح، فبتشتغل مع الحراري 58 و80 مم وطابعات A4 العادية. مقاس الإيصال من هنا، والكاشير يقدر يغيّره لجهازه من القائمة.</li>
</ol></div>
<?php if (($u['role'] ?? '') === 'owner'): $log = is_file(KJ_STORAGE . '/admin-errors.log') ? array_slice(file(KJ_STORAGE . '/admin-errors.log', FILE_IGNORE_NEW_LINES) ?: [], -30) : []; ?>
<div class="card"><h3>سجل أخطاء لوحة الإدارة</h3><p class="help">لو صفحة ظهر فيها «حصلت مشكلة» برقم مرجع، تلاقي التفاصيل هنا (آخر 30). للمالك بس.</p>
<?php if ($log): ?><pre dir="ltr" style="white-space:pre-wrap;font-size:12px;max-height:320px;overflow:auto;background:var(--soft);padding:10px;border-radius:8px"><?= e(implode("\n", array_reverse($log))) ?></pre><?php else: ?><p class="muted">مفيش أخطاء متسجلة.</p><?php endif; ?></div>
<?php endif; ?>
<?php layout_foot();
