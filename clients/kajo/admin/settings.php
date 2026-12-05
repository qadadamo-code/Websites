<?php
declare(strict_types=1);
require_once __DIR__ . '/_init.php';
require_perm('settings.manage');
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
    'phone' => ['رقم التليفون', 'text'], 'whatsapp' => ['واتساب (بالكود الدولي، مثال 2010…)', 'text'], 'address_ar' => ['العنوان', 'text'], 'address_en' => ['العنوان بالإنجليزي', 'text'],
    'hours_ar' => ['مواعيد العمل', 'text'], 'hours_en' => ['المواعيد بالإنجليزي', 'text'], 'receipt_footer' => ['آخر سطر في الإيصال', 'text'], 'tax_reg' => ['رقم التسجيل الضريبي', 'text'],
    'instapay_handle' => ['عنوان InstaPay', 'text'], 'vfcash_number' => ['رقم فودافون كاش', 'text'],
    'delivery_fee' => ['رسوم التوصيل (ج.م)', 'money'], 'online_min' => ['أقل طلب أونلاين (ج.م)', 'money'], 'online_open' => ['استقبال طلبات الموقع', 'bool'],
    'points_per_egp' => ['نقاط لكل 1 ج.م (0.1 = نقطة كل 10 ج.م)', 'num'], 'point_value' => ['قيمة النقطة بالقرش', 'num'],
    'scale_prefixes' => ['بادئة باركود الميزان (مثال: 20,21)', 'list'], 'scale_mode' => ['باركود الميزان فيه', 'mode'], 'max_discount_default' => ['حد الخصم الافتراضي للكاشير الجديد %', 'num'],
];
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    foreach ($fields as $k => [$l, $type]) {
        $v = $_POST[$k] ?? null;
        $v = match ($type) { 'money' => to_cents($v), 'bool' => !empty($v), 'num' => (float)$v, 'list' => array_values(array_filter(array_map('trim', explode(',', (string)$v)))), default => trim((string)$v) };
        set_setting($k, $v);
    }
    audit('settings.save', 'settings');
    flash('اتحفظت الإعدادات');
    redirect('settings.php');
}
layout_head('الإعدادات', 'settings.php');
?>
<form method="post" class="card"><?= csrf_field() ?><div class="grid2">
<?php foreach ($fields as $k => [$l, $type]): $v = setting($k); ?>
  <div><label><?= e($l) ?></label>
  <?php if ($type === 'bool'): ?><label class="chk"><input type="checkbox" name="<?= $k ?>" value="1"<?= $v ? ' checked' : '' ?>> مفعّل</label>
  <?php elseif ($type === 'mode'): ?><select name="<?= $k ?>"><?= sel(['weight' => 'الوزن بالجرام', 'price' => 'السعر بالقرش'], $v) ?></select>
  <?php else: ?><input name="<?= $k ?>" value="<?= e($type === 'money' ? (int)$v / 100 : ($type === 'list' ? implode(',', (array)$v) : $v)) ?>"<?= in_array($type, ['money', 'num'], true) ? ' inputmode="decimal"' : '' ?>><?php endif; ?></div>
<?php endforeach; ?>
</div><div class="bar-actions" style="margin-top:18px"><button class="btn primary">حفظ</button></div></form>
<div class="card"><h3>نسخة احتياطية</h3><p class="help">نزّل نسخة كاملة من قاعدة البيانات (أصناف، فواتير، مخزون، عملاء). احتفظ بيها في مكان آمن.</p><a class="btn" href="?backup=1">تنزيل نسخة احتياطية</a></div>
<div class="card"><h3>تشغيل الكاشير على الجهاز</h3><ol class="small">
  <li>افتح <b>Chrome</b> أو <b>Edge</b> على جهاز الكاشير وادخل على شاشة الكاشير، واختار «تثبيت التطبيق» من شريط العنوان عشان تفتح ملء الشاشة وتشتغل بدون نت.</li>
  <li><b>ماسح الباركود:</b> أي ماسح USB أو بلوتوث بيشتغل ككيبورد. اضبطه يبعت Enter بعد الكود (الإعداد الافتراضي في أغلبها).</li>
  <li><b>طابعة الإيصالات 80مم:</b> عرّفها على الويندوز وخليها الطابعة الافتراضية. للطباعة من غير نافذة تأكيد شغّل Chrome بالخيار <code dir="ltr">--kiosk-printing</code>.</li>
  <li><b>درج الكاش:</b> بيتوصل بالطابعة (RJ11)، وفعّل «فتح الدرج مع كل طباعة» من إعدادات درايفر الطابعة.</li>
  <li><b>الميزان:</b> ميزان بمنفذ USB/Serial بيتوصل من «القائمة ← توصيل الميزان». أو ميزان بيطبع ليبل باركود: خليه يطبع بالصيغة 20 + كود PLU (5) + الوزن بالجرام (5).</li>
</ol></div>
<?php layout_foot();
