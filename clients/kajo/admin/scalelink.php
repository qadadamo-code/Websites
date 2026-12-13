<?php
// Link a Rongta RLS label scale (RLS1000/RLS1100) to the system through the bridge on the cashier PC.
declare(strict_types=1);
require_once __DIR__ . '/_init.php';
require_perm('settings.manage');

$def = ['token' => '', 'ip' => '192.168.1.87', 'name_lang' => 'en', 'codepage' => 1256, 'price_decimals' => 2, 'barcode_type' => 7, 'department' => 21, 'hotkeys' => 1, 'clear_first' => 1, 'poll' => 1, 'pull_sales' => 1, 'sales_sec' => 2];
$cfg = array_merge($def, (array)setting('scale_link', []));
if ($cfg['token'] === '') { $cfg['token'] = bin2hex(random_bytes(20)); set_setting('scale_link', $cfg); }

$base = (($_SERVER['HTTPS'] ?? '') && $_SERVER['HTTPS'] !== 'off' ? 'https' : 'http') . '://' . $_SERVER['HTTP_HOST'] . dirname(dirname($_SERVER['SCRIPT_NAME']));
$base = rtrim($base, '/');

function bridge_config(array $cfg, string $base): string
{
    return json_encode(['feed_url' => $base . '/api/scale_feed.php?v=1', 'token' => $cfg['token'], 'scale_ip' => $cfg['ip'], 'name_lang' => $cfg['name_lang'],
        'codepage' => (int)$cfg['codepage'], 'barcode_type' => (int)$cfg['barcode_type'], 'department' => (int)$cfg['department'], 'hotkeys' => (bool)$cfg['hotkeys'],
        'clear_first' => (bool)$cfg['clear_first'], 'interval_sec' => (int)$cfg['poll']], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
}

$dl = $_GET['dl'] ?? '';
if ($dl === 'config' || $dl === 'zip') {
    audit('scale_link.download', 'settings', null, ['what' => $dl]);
    $json = bridge_config($cfg, $base);
    if ($dl === 'zip' && class_exists('ZipArchive')) {
        $tmp = tempnam(sys_get_temp_dir(), 'kjz');
        $z = new ZipArchive(); $z->open($tmp, ZipArchive::OVERWRITE);
        foreach (['kajo-scale.ps1', 'start.bat', 'install-autostart.bat', 'rtslabelscale.dll', 'SYSTEM.CFG', 'README-AR.txt'] as $f) $z->addFile(KJ_ROOT . '/assets/scale-bridge/' . $f, 'kajo-scale/' . $f);
        $z->addFromString('kajo-scale/config.json', $json);
        $z->close();
        header('Content-Type: application/zip');
        header('Content-Disposition: attachment; filename="kajo-scale.zip"');
        header('Content-Length: ' . filesize($tmp));
        readfile($tmp); @unlink($tmp); exit;
    }
    header('Content-Type: application/json; charset=utf-8');
    header('Content-Disposition: attachment; filename="config.json"');
    echo $json; exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $act = post('act');
    if ($act === 'save') {
        $ip = trim((string)post('ip'));
        if (!filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4)) { flash('اكتب IP صحيح للميزان، مثال 192.168.1.200', 'err'); redirect('scalelink.php'); }
        $cfg = array_merge($cfg, ['ip' => $ip, 'name_lang' => post('name_lang') === 'ar' ? 'ar' : 'en', 'price_decimals' => max(0, min(3, (int)post('price_decimals'))),
            'barcode_type' => max(0, min(99, (int)post('barcode_type'))), 'department' => max(0, min(99, (int)post('department'))),
            'hotkeys' => post('hotkeys') ? 1 : 0, 'clear_first' => post('clear_first') ? 1 : 0, 'poll' => max(1, min(3600, (int)post('poll'))), 'pull_sales' => post('pull_sales') ? 1 : 0, 'sales_sec' => max(1, min(60, (int)post('sales_sec')))]);
        set_setting('scale_link', $cfg);
        $pf = (array)setting('scale_prefixes', ['20', '21']);
        $dd = str_pad((string)$cfg['department'], 2, '0', STR_PAD_LEFT);
        if (!in_array($dd, $pf, true)) { $pf[] = $dd; set_setting('scale_prefixes', array_values($pf)); }
        audit('scale_link.save', 'settings', null, array_diff_key($cfg, ['token' => 1]));
        flash('اتحفظ. البرنامج على الجهاز بياخد الإعداد الجديد لحاله خلال ثواني، مش لازم تنزله من جديد.');
        redirect('scalelink.php');
    }
    if ($act === 'token') {
        $cfg['token'] = bin2hex(random_bytes(20)); set_setting('scale_link', $cfg);
        audit('scale_link.token', 'settings');
        flash('اتغير مفتاح الربط. لازم تنزّل ملف الإعداد الجديد على جهاز الكاشير.');
        redirect('scalelink.php');
    }
}

$st = setting('scale_link_status');
$seen = setting('scale_link_seen');
$count = (int)qv("SELECT COUNT(*) FROM products WHERE kind<>'raw' AND active=1 AND plu IS NOT NULL AND plu<>'' AND unit='kg'");
$noPlu = (int)qv("SELECT COUNT(*) FROM products WHERE kind<>'raw' AND active=1 AND (plu IS NULL OR plu='') AND unit='kg'");
layout_head('ربط ميزان Rongta', 'scalelink.php');
?>
<div class="card">
  <h2>حالة الربط</h2>
  <?php if ($st): ?>
    <p class="<?= !empty($st['ok']) ? 'pos' : 'neg' ?>"><b><?= !empty($st['ok']) ? 'آخر مزامنة نجحت' : 'آخر محاولة فشلت' ?></b> · <span dir="ltr"><?= e(substr((string)$st['at'], 0, 16)) ?></span> · <?= e($st['pc'] ?? '') ?></p>
    <p class="muted small" dir="ltr"><?= e($st['msg'] ?? '') ?></p>
  <?php else: ?>
    <p class="muted">البرنامج لسه ما اشتغلش على جهاز الكاشير.</p>
  <?php endif; ?>
  <?php if ($seen): ?><p class="muted small">آخر مرة البرنامج سأل عن الأصناف: <span dir="ltr"><?= e(substr((string)$seen, 0, 16)) ?></span></p><?php endif; ?>
  <p><?= $count ?> صنف بالوزن ليه كود ميزان (PLU) هينزل على الميزان.<?php if ($noPlu): ?> <span class="neg"><?= $noPlu ?> صنف بالوزن من غير PLU مش هينزل.</span> <a href="products.php">ضيف الأكواد</a><?php endif; ?></p>
</div>

<form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="save">
  <h2>إعدادات الميزان</h2>
  <div class="row">
    <div><label>IP الميزان</label><input name="ip" dir="ltr" value="<?= e($cfg['ip']) ?>" required><div class="help">بيظهر على شاشة الميزان أول ما يشتغل. المصنع: 192.168.1.87</div></div>
    <div><label>اسم الصنف على الاستيكر</label><select name="name_lang"><?= sel(['en' => 'إنجليزي (بيشتغل على كل الموازين)', 'ar' => 'عربي (محتاج نسخة الميزان العربي)'], $cfg['name_lang']) ?></select></div>
    <div><label>عدد الخانات العشرية للسعر على الميزان</label><select name="price_decimals"><?= sel([0 => '0 (820)', 1 => '1 (820.0)', 2 => '2 (820.00)', 3 => '3'], (int)$cfg['price_decimals']) ?></select></div>
  </div>
  <div class="row">
    <div><label>رقم شكل الباركود على الميزان</label><input name="barcode_type" inputmode="numeric" dir="ltr" value="<?= (int)$cfg['barcode_type'] ?>"><div class="help">7 = بادئة + كود الصنف + الوزن (اللي الكاشير بيقراه). 2 = بادئة + كود + السعر.</div></div>
    <div><label>البادئة (القسم)</label><input name="department" inputmode="numeric" dir="ltr" value="<?= (int)$cfg['department'] ?>"><div class="help">أول رقمين في الباركود. الكاشير بيقبلها تلقائي.</div></div>
    <div><label>كل كام ثانية يشيك على تغييرات</label><input name="poll" inputmode="numeric" dir="ltr" value="<?= (int)$cfg['poll'] ?>"><div class="help">1 = الميزان بيتحدث خلال ثانية من الحفظ.</div></div>
  </div>
  <label class="chk"><input type="checkbox" name="pull_sales" value="1" <?= $cfg['pull_sales'] ? 'checked' : '' ?>> كل وزنة بتنطبع على الميزان توصل الكاشير لحالها (كل <input name="sales_sec" inputmode="numeric" dir="ltr" style="width:60px" value="<?= (int)$cfg['sales_sec'] ?>"> ثانية)</label>
  <label class="chk"><input type="checkbox" name="hotkeys" value="1" <?= $cfg['hotkeys'] ? 'checked' : '' ?>> أزرار الميزان السريعة بنفس ترتيب الأصناف في السستم</label>
  <label class="chk"><input type="checkbox" name="clear_first" value="1" <?= $cfg['clear_first'] ? 'checked' : '' ?>> امسح أصناف الميزان القديمة قبل كل تحديث (عشان المحذوف يختفي)</label>
  <div class="bar-actions" style="margin-top:14px"><button class="btn primary">حفظ</button></div>
</form>

<div class="card">
  <h2>البرنامج على جهاز الكاشير (ويندوز)</h2>
  <ol>
    <li>نزّل البرنامج من الزر تحت، وفك الضغط في فولدر ثابت (مثلاً C:\kajo-scale).</li>
    <li>تأكد إن الميزان والجهاز على نفس الراوتر.</li>
    <li>شغّل <b dir="ltr">start.bat</b>: بيبعت كل الأصناف للميزان، وبعدين كل ما تغير سعر أو تضيف صنف هنا بيتحدث الميزان لحاله.</li>
    <li>عشان يشتغل لحاله مع الويندوز: شغّل <b dir="ltr">install-autostart.bat</b> مرة واحدة.</li>
    <li>على الميزان اختار الصنف واطبع الاستيكر، والكاشير بيعمله سكان.</li>
  </ol>
  <div class="bar-actions">
    <?php if (class_exists('ZipArchive')): ?><a class="btn primary" href="?dl=zip">تنزيل البرنامج (فيه الإعداد جاهز)</a><?php else: ?>
    <a class="btn primary" href="../assets/scale-bridge/kajo-scale.zip">تنزيل البرنامج</a><a class="btn" href="?dl=config">تنزيل ملف الإعداد config.json</a><?php endif; ?>
  </div>
  <p class="muted small">البرنامج بينزل مرة واحدة بس: أي تغيير بالـ IP أو الإعدادات هون بيوصله لحاله. ملف الإعداد فيه مفتاح ربط سري. لو ضاع الجهاز أو اتسرب الملف غيّر المفتاح.</p>
  <form method="post" onsubmit="return confirm('البرنامج على الجهاز هيقف لحد ما تنزّل الإعداد الجديد. متأكد؟')"><?= csrf_field() ?><input type="hidden" name="act" value="token"><button class="btn sm">تغيير مفتاح الربط</button></form>
</div>
<?php layout_foot();
