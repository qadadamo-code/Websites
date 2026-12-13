<?php
// Feed for the Rongta scale bridge on the cashier PC (assets/scale-bridge). Auth: X-Kajo-Token = setting scale_link.token.
declare(strict_types=1);
require_once __DIR__ . '/../inc/logic.php';
require_once __DIR__ . '/../inc/scalelabel.php';

$cfg = (array)setting('scale_link', []);
$tok = (string)($_SERVER['HTTP_X_KAJO_TOKEN'] ?? '');
if (empty($cfg['token']) || !hash_equals((string)$cfg['token'], $tok)) json_out(['ok' => false, 'error' => 'bad token'], 403);

if (($_GET['a'] ?? '') === 'status' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $in = json_decode((string)file_get_contents('php://input'), true) ?: [];
    set_setting('scale_link_status', ['ok' => !empty($in['ok']), 'msg' => mb_substr((string)($in['msg'] ?? ''), 0, 300), 'count' => (int)($in['count'] ?? 0),
        'pc' => mb_substr((string)($in['pc'] ?? ''), 0, 60), 'at' => now()]);
    json_out(['ok' => true]);
}

if (($_GET['a'] ?? '') === 'sales' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    // Weigh records pulled from the scale (rtscaleUploadSaleData JSON, one per printed sticker).
    $in = json_decode((string)file_get_contents('php://input'), true) ?: [];
    $added = 0;
    foreach (array_slice((array)($in['records'] ?? []), 0, 500) as $r) {
        if (!is_array($r)) continue;
        $plu = str_pad((string)(int)($r['LFCode'] ?? 0), 5, '0', STR_PAD_LEFT);
        $w = (float)($r['Weight'] ?? 0);
        $grams = (int)round(($r['WeightUnit'] ?? 4) == 1 ? $w : $w * 1000);
        if ($grams <= 0) continue;
        $p = q1("SELECT * FROM products WHERE plu=? LIMIT 1", [$plu]);
        $t = (string)($r['SaleTime'] ?? '');
        $at = preg_match('/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)$/', $t, $m) ? "$m[1]-$m[2]-$m[3] $m[4]:$m[5]:$m[6]" : now();
        $ext = md5(($in['ip'] ?? '') . '|' . $t . '|' . $plu . '|' . $grams . '|' . ($r['SerialNum'] ?? '') . '|' . ($r['UserID'] ?? '') . '|' . ($r['_n'] ?? ''));
        if (qv('SELECT id FROM scale_weighs WHERE ext=?', [$ext])) continue;
        $up = $p ? ((int)$p['sale_price'] > 0 && (int)$p['sale_price'] < (int)$p['price'] ? (int)$p['sale_price'] : (int)$p['price']) : (int)round((float)($r['UnitPrice'] ?? 0) * 100);
        insert('scale_weighs', ['ext' => $ext, 'plu' => $plu, 'product_id' => $p ? (int)$p['id'] : null, 'name' => $p ? $p['name_ar'] : mb_substr((string)($r['PluName'] ?? ''), 0, 60),
            'grams' => $grams, 'unit_price' => $up, 'total' => (int)round($up * $grams / 1000), 'weighed_at' => $at, 'received_at' => now(), 'status' => 'new',
            'raw' => mb_substr(json_encode($r, JSON_UNESCAPED_UNICODE), 0, 1000)]);
        $added++;
    }
    json_out(['ok' => true, 'added' => $added]);
}

if (($_GET['a'] ?? '') === 'label') { // the sticker design built in admin/labeldesign.php
    if (!is_file(kj_label_file())) json_out(['ok' => false, 'error' => 'no label'], 404);
    header('Content-Type: application/octet-stream');
    header('Content-Length: ' . filesize(kj_label_file()));
    readfile(kj_label_file()); exit;
}

$dec = max(0, min(3, (int)($cfg['price_decimals'] ?? 2)));
$items = [];
foreach (qall("SELECT p.* FROM products p LEFT JOIN categories c ON c.id=p.cat_id WHERE p.kind<>'raw' AND p.active=1 AND p.plu IS NOT NULL AND p.plu<>'' AND p.unit='kg' ORDER BY c.sort, p.sort, p.plu") as $p) {
    $pr = (int)$p['sale_price'] > 0 && (int)$p['sale_price'] < (int)$p['price'] ? (int)$p['sale_price'] : (int)$p['price']; // piastres per kg
    $items[] = ['plu' => (int)$p['plu'], 'code' => str_pad((string)$p['plu'], 5, '0', STR_PAD_LEFT), 'name_ar' => (string)$p['name_ar'], 'name_en' => (string)$p['name_en'],
        'unit_price' => (int)round($pr / 100 * (10 ** $dec)), 'weight_unit' => 4, 'shelf_days' => max(0, min(365, (int)$p['shelf_days']))];
}
$set = ['ip' => $cfg['ip'] ?? '', 'lang' => $cfg['name_lang'] ?? 'en', 'bt' => $cfg['barcode_type'] ?? 7, 'dept' => $cfg['department'] ?? 21, 'dec' => $dec];
$seen = (string)setting('scale_link_seen', '');
if ($seen === '' || strtotime($seen) < time() - 60) set_setting('scale_link_seen', now()); // at most one write a minute
// Live settings: the bridge applies these on every check, so saving the dashboard page is enough (no new download).
$live = ['scale_ip' => (string)($cfg['ip'] ?? ''), 'name_lang' => (string)($cfg['name_lang'] ?? 'en'), 'codepage' => (int)($cfg['codepage'] ?? 1256),
    'barcode_type' => (int)($cfg['barcode_type'] ?? 7), 'department' => (int)($cfg['department'] ?? 21), 'hotkeys' => !empty($cfg['hotkeys'] ?? 1),
    'clear_first' => !empty($cfg['clear_first'] ?? 1), 'interval_sec' => max(1, (int)($cfg['poll'] ?? 1)),
    'pull_sales' => !empty($cfg['pull_sales'] ?? 1), 'sales_sec' => max(1, (int)($cfg['sales_sec'] ?? 2))];
$lbl = (array)setting('scale_label', []);
$label = !empty($lbl['on']) && !empty($lbl['hash']) && is_file(kj_label_file()) ? ['hash' => (string)$lbl['hash'], 'kind' => (int)$lbl['kind'], 'paper' => (int)($lbl['paper'] ?? 0)] : null;
// Products print with the downloaded design: LabelId bit A0=1, A1=2, B0=4, B1=8 (0 = the scale's own default).
$live['label_id'] = $label ? (1 << max(0, min(7, $label['kind']))) : 0;
$hash = md5(json_encode([$items, $set, $live, $label]));
if (($_GET['a'] ?? '') === 'hash') json_out(['ok' => true, 'hash' => $hash]); // cheap check, polled every second
json_out(['ok' => true, 'hash' => $hash, 'settings' => $live, 'items' => $items, 'label' => $label]);
