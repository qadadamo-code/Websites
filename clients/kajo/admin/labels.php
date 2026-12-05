<?php
declare(strict_types=1);
require_once __DIR__ . '/_init.php';
require_perm('stock.manage');

function ean13_check(string $d12): int
{
    $s = 0;
    for ($i = 0; $i < 12; $i++) $s += (int)$d12[$i] * ($i % 2 ? 3 : 1);
    return (10 - $s % 10) % 10;
}
/** EAN-13 as inline SVG (module width 1). */
function ean13_svg(string $code, float $h = 26): string
{
    if (!preg_match('/^\d{12,13}$/', $code)) return '';
    $code = substr($code, 0, 12) . ean13_check(substr($code, 0, 12));
    $L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
    $G = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111'];
    $R = ['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100'];
    $P = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
    $bits = '101';
    $par = $P[(int)$code[0]];
    for ($i = 1; $i <= 6; $i++) $bits .= $par[$i - 1] === 'L' ? $L[(int)$code[$i]] : $G[(int)$code[$i]];
    $bits .= '01010';
    for ($i = 7; $i <= 12; $i++) $bits .= $R[(int)$code[$i]];
    $bits .= '101';
    $w = strlen($bits) + 14;
    $rects = '';
    $guard = [0, 1, 2, 45, 46, 47, 48, 49, 92, 93, 94];
    for ($i = 0, $n = strlen($bits); $i < $n; $i++) if ($bits[$i] === '1') $rects .= '<rect x="' . ($i + 7) . '" y="0" width="1" height="' . (in_array($i, $guard, true) ? $h + 4 : $h) . '"/>';
    $txt = '<text x="3" y="' . ($h + 9) . '">' . $code[0] . '</text><text x="' . (7 + 24) . '" y="' . ($h + 9) . '" text-anchor="middle">' . substr($code, 1, 6) . '</text><text x="' . (7 + 70) . '" y="' . ($h + 9) . '" text-anchor="middle">' . substr($code, 7, 6) . '</text>';
    return '<svg class="bc" viewBox="0 0 ' . $w . ' ' . ($h + 11) . '" xmlns="http://www.w3.org/2000/svg"><g fill="#000">' . $rects . '</g><g font-family="monospace" font-size="8" fill="#000">' . $txt . '</g></svg>';
}

$pid = (int)($_GET['pid'] ?? 0);
$lotId = (int)($_GET['lot'] ?? 0);
$roastId = (int)($_GET['roast'] ?? 0);
$lot = null;
if ($roastId) $lotId = (int)qv('SELECT lot_id FROM roasts WHERE id=?', [$roastId]);
if ($lotId) { $lot = q1('SELECT * FROM lots WHERE id=?', [$lotId]); if ($lot) $pid = (int)$lot['product_id']; }
$p = $pid ? product($pid) : null;
$grams = (int)($_GET['g'] ?? 250);
$count = max(1, min(200, (int)($_GET['n'] ?? 10)));
$size = $_GET['size'] ?? '60x40';
$showPrice = !empty($_GET['price']);
$prods = qall("SELECT id, name_ar, unit FROM products WHERE active=1 AND kind<>'raw' ORDER BY sort");

if (!empty($_GET['print']) && $p) {
    [$lw, $lh] = array_map('intval', explode('x', preg_match('/^\d{2}x\d{2}$/', $size) ? $size : '60x40'));
    $date = $lot['made_on'] ?? today();
    $isRoast = $lot && in_array($lot['source'], ['roast_in'], true);
    $prefix = (setting('scale_prefixes', ['20'])[0] ?? '20');
    if ($p['unit'] === 'kg' && $p['plu']) $code = $prefix . str_pad($p['plu'], 5, '0', STR_PAD_LEFT) . str_pad((string)min(99999, $grams), 5, '0', STR_PAD_LEFT);
    else $code = $p['barcode'] && preg_match('/^\d{12,13}$/', $p['barcode']) ? $p['barcode'] : '';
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
    .bc{height:<?= $lh >= 40 ? 11 : 9 ?>mm;width:auto;background:#fff;padding:.5mm}
    .pr{font-family:'Alexandria';font-weight:800;font-size:10pt;white-space:nowrap}
    @media screen{body{background:#888;padding:10px;display:flex;flex-wrap:wrap;gap:8px}.lb{box-shadow:0 2px 8px rgba(0,0,0,.3)}}</style></head><body onload="setTimeout(function(){print()},400)">
    <?php for ($i = 0; $i < $count; $i++): ?>
    <div class="lb"><div class="top"><div><h1><?= e($p['name_ar']) ?></h1>
      <div class="m"><?= $p['roast'] ? 'تحميص ' . e($p['roast']) . ' · ' : '' ?><?= $wtxt ? '<b>' . e($wtxt) . '</b>' : '' ?><?= $p['origin'] ? ' · المصدر: ' . e($p['origin']) : '' ?></div>
      <div class="m"><?= $isRoast || $p['roast'] ? 'تاريخ التحميص' : 'تاريخ التعبئة' ?>: <b><?= e(date('d/m/Y', strtotime($date))) ?></b><?= $lot && $lot['expires_on'] ? ' · ينتهي ' . e(date('d/m/Y', strtotime($lot['expires_on']))) : '' ?></div>
      <?php if ($lot): ?><div class="m" dir="ltr" style="text-align:right">LOT <?= e($lot['code']) ?></div><?php endif; ?></div>
      <img src="../assets/brand/logo.svg" alt=""></div>
      <div class="bot"><?= $code ? ean13_svg($code) : '<span></span>' ?><?= $showPrice ? '<span class="pr">' . e(money($price)) . '</span>' : '' ?></div>
    </div>
    <?php endfor; ?></body></html><?php
    exit;
}

layout_head('طباعة الليبلات', 'labels.php');
?>
<form method="get" class="card" target="_blank">
  <p class="help">ليبل الكيس حسب دليل البراند: المنتج، الوزن، المصدر، وتاريخ التحميص. الأصناف بالوزن بيطلع عليها باركود فيه كود الميزان والوزن، فالكاشير بيمسحه ويضيف الكيس بوزنه وسعره.</p>
  <input type="hidden" name="print" value="1"><?php if ($lotId): ?><input type="hidden" name="lot" value="<?= $lotId ?>"><?php endif; ?>
  <div class="row">
    <div><label>الصنف</label><select name="pid" <?= $lotId ? 'disabled' : '' ?>><?php foreach ($prods as $pp) echo '<option value="' . $pp['id'] . '"' . ($pp['id'] == $pid ? ' selected' : '') . '>' . e($pp['name_ar']) . '</option>'; ?></select><?php if ($lotId): ?><input type="hidden" name="pid" value="<?= $pid ?>"><div class="help">من الدفعة <?= e($lot['code'] ?? '') ?></div><?php endif; ?></div>
    <div><label>وزن الكيس (جرام)</label><select name="g"><?= sel([100 => '100 جم', 250 => '250 جم', 500 => '500 جم', 1000 => '1 كجم'], $grams) ?></select></div>
    <div><label>عدد الليبلات</label><input name="n" inputmode="numeric" value="<?= $count ?>"></div>
    <div><label>مقاس الليبل</label><select name="size"><?= sel(['60x40' => '60 × 40 مم', '50x30' => '50 × 30 مم', '70x50' => '70 × 50 مم'], $size) ?></select></div>
  </div>
  <label class="chk" style="margin-top:12px"><input type="checkbox" name="price" value="1"> اطبع السعر على الليبل</label>
  <div class="bar-actions" style="margin-top:16px"><button class="btn primary">معاينة وطباعة</button></div>
</form>
<?php layout_foot();
