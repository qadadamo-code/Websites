<?php
declare(strict_types=1);
require_once __DIR__ . '/_init.php';
require_perm('stock.manage');

$pid = (int)($_GET['pid'] ?? 0);
$lotId = (int)($_GET['lot'] ?? 0);
$roastId = (int)($_GET['roast'] ?? 0);
$lot = null;
if ($roastId) $lotId = (int)qv('SELECT lot_id FROM roasts WHERE id=?', [$roastId]);
if ($lotId) { $lot = q1('SELECT * FROM lots WHERE id=?', [$lotId]); if ($lot) $pid = (int)$lot['product_id']; }
$p = $pid ? product($pid) : null;
$grams = (int)($_GET['g'] ?? 250);
$count = max(1, min(200, (int)($_GET['n'] ?? 10)));
$size = $_GET['size'] ?? (string)setting('scale_label_size', '58x40');
const KJ_LABEL_SIZES = ['30x20' => '30 × 20 مم', '40x30' => '40 × 30 مم', '50x30' => '50 × 30 مم', '58x40' => '58 × 40 مم', '60x40' => '60 × 40 مم', '70x50' => '70 × 50 مم', '100x50' => '100 × 50 مم', '100x70' => '100 × 70 مم'];
$showPrice = !empty($_GET['price']);
$prods = qall("SELECT id, name_ar, unit FROM products WHERE active=1 AND kind<>'raw' ORDER BY sort");

if (!empty($_GET['print']) && $p) {
    [$lw, $lh] = array_map('intval', explode('x', preg_match('/^\d{2,3}x\d{2,3}$/', $size) ? $size : '60x40'));
    $date = $lot['made_on'] ?? today();
    $isRoast = $lot && in_array($lot['source'], ['roast_in'], true);
    $prefix = (setting('scale_prefixes', ['20'])[0] ?? '20');
    if ($p['unit'] === 'kg' && $p['plu']) $code = ean13_check($prefix . str_pad($p['plu'], 5, '0', STR_PAD_LEFT) . str_pad((string)min(99999, $grams), 5, '0', STR_PAD_LEFT));
    else $code = $p['barcode'] && preg_match('/^\d{12,13}$/', $p['barcode']) ? ean13_check(substr($p['barcode'], 0, 12)) : '';
    $wtxt = $p['unit'] === 'kg' ? ($grams >= 1000 ? rtrim(rtrim(number_format($grams / 1000, 2), '0'), '.') . ' كجم' : $grams . ' جم') : '';
    $price = $p['unit'] === 'kg' ? (int)round($p['price'] * $grams / 1000) : (int)$p['price'];
    $cat = q1('SELECT line FROM categories WHERE id=?', [$p['cat_id']]);
    $stripe = ['coffee' => '#2B1D16', 'nuts' => '#6E7B4F', 'honey' => '#C8892E', 'gifts' => '#9b5d3a'][$cat['line'] ?? 'coffee'] ?? '#2B1D16';
    ?><!doctype html><html dir="rtl"><head><meta charset="utf-8"><title>ليبلات</title><link rel="stylesheet" href="../assets/fonts.css">
    <style>@page{size:<?= $lw ?>mm <?= $lh ?>mm;margin:0}*{box-sizing:border-box}body{margin:0;font-family:'IBM Plex Sans Arabic',sans-serif;color:#2B1D16}
    .lb{width:<?= $lw ?>mm;height:<?= $lh ?>mm;padding:2.2mm 3mm 2mm;display:flex;flex-direction:column;page-break-after:always;overflow:hidden;position:relative;background:#F4ECDD}
    .lb::before{content:"";position:absolute;inset-inline-start:0;top:0;bottom:0;width:2.2mm;background:<?= $stripe ?>}
    .top{display:flex;justify-content:space-between;align-items:flex-start;gap:2mm}
    .top img{height:<?= $lh >= 40 ? 9 : 7 ?>mm}
    h1{font-family:'Alexandria';font-weight:800;font-size:<?= $lh >= 40 ? 13 : 11 ?>pt;margin:0;line-height:1.15}
    .m{font-size:7.5pt;line-height:1.35;margin-top:.8mm}.m b{font-weight:600}
    .bot{margin-top:auto;display:flex;align-items:flex-end;justify-content:space-between;gap:2mm}
    .ean{height:<?= $lh >= 40 ? 11 : 9 ?>mm;width:auto;background:#fff;padding:.5mm}
    .pr{font-family:'Alexandria';font-weight:800;font-size:10pt;white-space:nowrap}
    @media screen{body{background:#888;padding:10px;display:flex;flex-wrap:wrap;gap:8px}.lb{box-shadow:0 2px 8px rgba(0,0,0,.3)}}</style></head><body onload="setTimeout(function(){print()},400)">
    <?php for ($i = 0; $i < $count; $i++): ?>
    <div class="lb"><div class="top"><div><h1><?= e($p['name_ar']) ?></h1>
      <div class="m"><?= $p['roast'] ? 'تحميص ' . e($p['roast']) . ' · ' : '' ?><?= $wtxt ? '<b>' . e($wtxt) . '</b>' : '' ?><?= $p['origin'] ? ' · المصدر: ' . e($p['origin']) : '' ?></div>
      <div class="m"><?= $isRoast || $p['roast'] ? 'تاريخ التحميص' : 'تاريخ التعبئة' ?>: <b><?= e(date('d/m/Y', strtotime($date))) ?></b><?= $lot && $lot['expires_on'] ? ' · ينتهي ' . e(date('d/m/Y', strtotime($lot['expires_on']))) : '' ?></div>
      <?php if ($lot && $lh >= 30): ?><div class="m" dir="ltr" style="text-align:right">LOT <?= e($lot['code']) ?></div><?php endif; ?></div>
      <img src="../assets/brand/logo.svg" alt=""></div>
      <div class="bot"><?= $code ? ean13_svg($code, 30) : '<span></span>' ?><?= $showPrice ? '<span class="pr">' . e(money($price)) . '</span>' : '' ?></div>
    </div>
    <?php endfor; ?></body></html><?php
    exit;
}

if (!empty($_GET['shelf'])) {
    $cat = (int)($_GET['cat'] ?? 0);
    $rows = qall("SELECT * FROM products WHERE active=1 AND kind<>'raw'" . ($cat ? ' AND cat_id=' . $cat : '') . ' ORDER BY cat_id, sort');
    $site = (empty($_SERVER['HTTPS']) && ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') !== 'https' ? 'http' : 'https') . '://' . ($_SERVER['HTTP_HOST'] ?? 'localhost') . kj_base_path();
    ?><!doctype html><html dir="rtl"><head><meta charset="utf-8"><title>بطاقات الرف</title><link rel="stylesheet" href="../assets/fonts.css"><script src="../assets/vendor/qrcode.js"></script>
    <style>@page{size:A4;margin:8mm}*{box-sizing:border-box}body{margin:0;font-family:'IBM Plex Sans Arabic',sans-serif;color:#2B1D16}
    .g{display:grid;grid-template-columns:repeat(3,1fr);gap:4mm}.t{border:1px solid #2B1D16;border-radius:3mm;padding:4mm;height:42mm;display:flex;gap:3mm;break-inside:avoid;background:#FBF8F2}
    .t div:first-child{flex:1;display:flex;flex-direction:column}.t h2{font-family:Alexandria,'IBM Plex Sans Arabic';font-size:13pt;margin:0 0 1mm;line-height:1.2}.t small{font-size:8pt;opacity:.75}
    .pr{margin-top:auto;font-weight:700;font-size:17pt}.pr s{font-size:10pt;opacity:.55;font-weight:400;margin-inline-start:2mm}.pr i{font-style:normal;font-size:9pt;font-weight:500}
    .q{width:22mm;display:flex;flex-direction:column;align-items:center;justify-content:space-between}.q img{width:22mm;height:22mm}.q span{font-size:6.5pt;text-align:center}.b{font-size:7.5pt;background:#C8892E;color:#fff;border-radius:2mm;padding:0 2mm;align-self:flex-start}</style></head>
    <body onload="setTimeout(function(){print()},500)"><div class="g">
    <?php foreach ($rows as $r): $sale = sale_active($r); ?>
      <div class="t"><div><?php if ($r['badge'] ?? ''): ?><span class="b"><?= e($r['badge']) ?></span><?php endif; ?><h2><?= e($r['name_ar']) ?></h2><small><?= e(trim(($r['origin'] ? $r['origin'] . ' · ' : '') . ($r['roast'] ? 'تحميص ' . $r['roast'] : ''), ' ·')) ?></small>
        <?php foreach (json_decode((string)($r['tiers'] ?? '[]'), true) ?: [] as $t): ?><small>خصم <?= (float)$t['pct'] ?>% من <?= (float)$t['min'] ?> <?= $r['unit'] === 'kg' ? 'كجم' : 'قطعة' ?></small><?php endforeach; ?>
        <div class="pr"><?= e(money(unit_price($r))) ?><?php if ($sale): ?><s><?= e(money((int)$r['price'])) ?></s><?php endif; ?> <i>/ <?= $r['unit'] === 'kg' ? 'كجم' : 'قطعة' ?></i></div></div>
        <div class="q"><img data-q="<?= e($site . '#p' . $r['id']) ?>" alt=""><span dir="ltr">PLU <?= e($r['plu'] ?: '-') ?></span></div></div>
    <?php endforeach; ?></div>
    <script>document.querySelectorAll('img[data-q]').forEach(function(i){var q=qrcode(0,'M');q.addData(i.dataset.q);q.make();i.src=q.createDataURL(4,0)})</script></body></html><?php
    exit;
}
if (!empty($_GET['reprint'])) {
    $l = q1('SELECT * FROM scale_labels WHERE id=?', [(int)$_GET['reprint']]);
    if (!$l) redirect('labels.php');
    $lp = product((int)$l['product_id']);
    [$lw, $lh] = array_map('intval', explode('x', preg_match('/^\d{2,3}x\d{2,3}$/', $size) ? $size : '58x40'));
    audit('scale.reprint', 'scale_label', (int)$l['id']);
    ?><!doctype html><html dir="rtl"><head><meta charset="utf-8"><title>ستيكر</title><link rel="stylesheet" href="../assets/fonts.css"><style>@page{size:<?= $lw ?>mm <?= $lh ?>mm;margin:0}body{margin:0;font-family:'IBM Plex Sans Arabic',sans-serif}
    .lb{width:<?= $lw ?>mm;height:<?= $lh ?>mm;padding:2mm 3mm;display:flex;flex-direction:column;overflow:hidden}h1{font-family:Alexandria,'IBM Plex Sans Arabic';font-size:11pt;margin:0}.m{font-size:8pt;display:flex;justify-content:space-between}.ean{margin-top:auto;height:<?= max(8, $lh * .38) ?>mm;width:100%}.t{font-weight:700;font-size:12pt}</style></head><body onload="setTimeout(function(){print()},300)">
    <div class="lb"><h1><?= e($lp['name_ar'] ?? '') ?></h1><div class="m"><span><?= $lp['unit'] === 'kg' ? e(rtrim(rtrim(number_format((float)$l['qty'], 3), '0'), '.')) . ' كجم' : (int)$l['qty'] . ' قطعة' ?> × <?= e(money((int)$l['unit_price'])) ?></span><span class="t"><?= e(money((int)$l['total'])) ?></span></div>
    <div class="m"><span><?= e(substr($l['printed_at'], 0, 16)) ?></span><span><?= e((string)$l['note']) ?></span></div><?= ean13_svg($l['code'], 40) ?></div></body></html><?php
    exit;
}
$lf = $_GET['from'] ?? today();
$lst = $_GET['st'] ?? '';
$scaleRows = qall('SELECT s.*, p.name_ar, p.unit, u.name AS uname FROM scale_labels s LEFT JOIN products p ON p.id=s.product_id LEFT JOIN users u ON u.id=s.user_id WHERE substr(s.printed_at,1,10)=?' . ($lst ? ' AND s.status=' . db()->quote($lst) : '') . ' ORDER BY s.id DESC LIMIT 300', [$lf]);
$scaleSum = q1("SELECT COUNT(*) n, SUM(CASE WHEN status='sold' THEN total ELSE 0 END) sold, SUM(CASE WHEN status='printed' THEN 1 ELSE 0 END) open, SUM(CASE WHEN status='void' THEN 1 ELSE 0 END) void FROM scale_labels WHERE substr(printed_at,1,10)=?", [$lf]);
$cats = qall('SELECT id, name_ar FROM categories ORDER BY sort');

layout_head('الطباعة والستيكرات', 'labels.php');
?>
<form method="get" class="card" target="_blank">
  <p class="help">ليبل الكيس حسب دليل البراند: المنتج، الوزن، المصدر، وتاريخ التحميص. الأصناف بالوزن بيطلع عليها باركود فيه كود الميزان والوزن، فالكاشير بيمسحه ويضيف الكيس بوزنه وسعره.</p>
  <input type="hidden" name="print" value="1"><?php if ($lotId): ?><input type="hidden" name="lot" value="<?= $lotId ?>"><?php endif; ?>
  <div class="row">
    <div><label>الصنف</label><select name="pid" <?= $lotId ? 'disabled' : '' ?>><?php foreach ($prods as $pp) echo '<option value="' . $pp['id'] . '"' . ($pp['id'] == $pid ? ' selected' : '') . '>' . e($pp['name_ar']) . '</option>'; ?></select><?php if ($lotId): ?><input type="hidden" name="pid" value="<?= $pid ?>"><div class="help">من الدفعة <?= e($lot['code'] ?? '') ?></div><?php endif; ?></div>
    <div><label>وزن الكيس (جرام)</label><select name="g"><?= sel([100 => '100 جم', 250 => '250 جم', 500 => '500 جم', 1000 => '1 كجم'], $grams) ?></select></div>
    <div><label>عدد الليبلات</label><input name="n" inputmode="numeric" value="<?= $count ?>"></div>
    <div><label>مقاس الليبل</label><select name="size"><?= sel(KJ_LABEL_SIZES, $size) ?></select></div>
  </div>
  <label class="chk" style="margin-top:12px"><input type="checkbox" name="price" value="1"> اطبع السعر على الليبل</label>
  <div class="bar-actions" style="margin-top:16px"><button class="btn primary">معاينة وطباعة</button></div>
</form>
<form method="get" class="card" target="_blank"><h3>بطاقات أسعار الرف (A4)</h3><p class="help">بطاقة لكل صنف فيها السعر، السعر قبل الخصم لو في عرض، خصم الكميات، وQR بيفتح الصنف على الموقع.</p>
  <input type="hidden" name="shelf" value="1"><div class="row"><div><label>القسم</label><select name="cat"><option value="0">كل الأقسام</option><?php foreach ($cats as $c) echo '<option value="' . $c['id'] . '">' . e($c['name_ar']) . '</option>'; ?></select></div></div>
  <div class="bar-actions" style="margin-top:14px"><button class="btn">طباعة بطاقات الرف</button></div></form>
<div class="card"><h3>ستيكرات الميزان</h3>
  <form method="get" class="row" style="align-items:flex-end"><div><label>اليوم</label><input type="date" name="from" value="<?= e($lf) ?>"></div>
  <div><label>الحالة</label><select name="st"><?= sel(['' => 'الكل', 'printed' => 'لسه ما اتباعش', 'sold' => 'اتباع', 'void' => 'ملغي'], $lst) ?></select></div><div><button class="btn">عرض</button></div></form>
  <div class="kpis" style="margin:14px 0"><div class="kpi"><b><?= (int)$scaleSum['n'] ?></b><span>ستيكر اتطبع</span></div><div class="kpi olive"><b><?= e(money((int)$scaleSum['sold'])) ?></b><span>اتباع على الكاشير</span></div><div class="kpi"><b><?= (int)$scaleSum['open'] ?></b><span>لسه ما اتحاسبش</span></div><div class="kpi brown"><b><?= (int)$scaleSum['void'] ?></b><span>ملغي</span></div></div>
  <p class="help">أي ستيكر «لسه ما اتحاسبش» بعد ما الزبون مشي معناه كيس اتوزن ومادفعش، راجعه مع الكاشير.</p>
  <table class="t"><tr><th>الوقت</th><th>الصنف</th><th>الكمية</th><th>الإجمالي</th><th>الباركود</th><th>بواسطة</th><th>الحالة</th><th></th></tr>
  <?php foreach ($scaleRows as $r): ?><tr><td><?= e(substr($r['printed_at'], 11, 5)) ?></td><td><?= e($r['name_ar']) ?><?= $r['note'] ? '<div class="small">' . e($r['note']) . '</div>' : '' ?></td>
    <td><?= $r['unit'] === 'kg' ? e(rtrim(rtrim(number_format((float)$r['qty'], 3), '0'), '.')) . ' كجم' : (int)$r['qty'] ?></td><td><?= e(money((int)$r['total'])) ?></td><td dir="ltr"><?= e($r['code']) ?></td><td><?= e((string)$r['uname']) ?></td>
    <td><?= ['printed' => '<span class="badge mute">مطبوع</span>', 'sold' => '<span class="badge ok">اتباع' . ($r['order_id'] ? ' #' . (int)$r['order_id'] : '') . '</span>', 'void' => '<span class="badge err">ملغي</span>'][$r['status']] ?? e($r['status']) ?></td>
    <td><?php if ($r['status'] === 'printed'): ?><a class="btn sm" target="_blank" href="?reprint=<?= (int)$r['id'] ?>">إعادة طباعة</a><?php endif; ?></td></tr><?php endforeach; ?>
  <?php if (!$scaleRows): ?><tr><td colspan="8" class="muted">مفيش ستيكرات في اليوم ده</td></tr><?php endif; ?></table></div>
<?php layout_foot();
