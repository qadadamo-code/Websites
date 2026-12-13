<?php
// Feed for the Rongta scale bridge on the cashier PC (assets/scale-bridge). Auth: X-Kajo-Token = setting scale_link.token.
declare(strict_types=1);
require_once __DIR__ . '/../inc/logic.php';

$cfg = (array)setting('scale_link', []);
$tok = (string)($_SERVER['HTTP_X_KAJO_TOKEN'] ?? '');
if (empty($cfg['token']) || !hash_equals((string)$cfg['token'], $tok)) json_out(['ok' => false, 'error' => 'bad token'], 403);

if (($_GET['a'] ?? '') === 'status' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $in = json_decode((string)file_get_contents('php://input'), true) ?: [];
    set_setting('scale_link_status', ['ok' => !empty($in['ok']), 'msg' => mb_substr((string)($in['msg'] ?? ''), 0, 300), 'count' => (int)($in['count'] ?? 0),
        'pc' => mb_substr((string)($in['pc'] ?? ''), 0, 60), 'at' => now()]);
    json_out(['ok' => true]);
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
    'clear_first' => !empty($cfg['clear_first'] ?? 1), 'interval_sec' => max(1, (int)($cfg['poll'] ?? 1))];
$hash = md5(json_encode([$items, $set, $live]));
if (($_GET['a'] ?? '') === 'hash') json_out(['ok' => true, 'hash' => $hash]); // cheap check, polled every second
json_out(['ok' => true, 'hash' => $hash, 'settings' => $live, 'items' => $items]);
