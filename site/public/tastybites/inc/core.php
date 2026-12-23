<?php
/**
 * Tasty Bites — shared core: JSON storage, settings, menu, pricing, orders, loyalty, messages.
 * Live data lives in /storage (created on first run from /data). Deploys never overwrite storage/*.json.
 * Every path is relative to this folder, so the site works in any sub-folder or domain.
 */
declare(strict_types=1);

const ZZ_VERSION = '3.0.0';
define('ZZ_ROOT', dirname(__DIR__));
define('ZZ_STORAGE', ZZ_ROOT . '/storage');
define('ZZ_UPLOADS', ZZ_ROOT . '/uploads');

ini_set('display_errors', '0');
date_default_timezone_set('Africa/Cairo');
mb_internal_encoding('UTF-8');

if (!headers_sent()) {
    header_remove('X-Powered-By');
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: strict-origin-when-cross-origin');
    header('X-Frame-Options: SAMEORIGIN');
}

/* ================= storage ================= */
function zz_load(string $name): array {
    $f = ZZ_STORAGE . "/$name.json";
    $d = is_file($f) ? json_decode((string)file_get_contents($f), true) : null;
    return is_array($d) ? $d : [];
}
function zz_save(string $name, $data): void {
    $f = ZZ_STORAGE . "/$name.json";
    $tmp = $f . '.' . bin2hex(random_bytes(4)) . '.tmp';
    file_put_contents($tmp, json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT), LOCK_EX);
    rename($tmp, $f);
    zz_cache_bust($name);
}
/** Read-modify-write under an exclusive lock. */
function zz_tx(string $name, callable $fn) {
    $lock = fopen(ZZ_STORAGE . "/$name.lock", 'c');
    flock($lock, LOCK_EX);
    $data = zz_load($name);
    $res = $fn($data);
    zz_save($name, $data);
    flock($lock, LOCK_UN); fclose($lock);
    return $res;
}

function zz_boot(): void {
    foreach ([ZZ_STORAGE, ZZ_UPLOADS, ZZ_UPLOADS . '/items'] as $d) if (!is_dir($d)) @mkdir($d, 0755, true);
    if (!is_file(ZZ_STORAGE . '/.htaccess')) @file_put_contents(ZZ_STORAGE . '/.htaccess', "Require all denied\nDeny from all\n");
    if (!is_file(ZZ_UPLOADS . '/.htaccess')) @file_put_contents(ZZ_UPLOADS . '/.htaccess', "Options -Indexes\n<FilesMatch \"\\.(php|phtml|phar|pl|py|cgi|sh|htaccess)$\">\nRequire all denied\n</FilesMatch>\n");
    if (!is_file(ZZ_STORAGE . '/settings.json')) {
        $menu = json_decode((string)file_get_contents(ZZ_ROOT . '/data/menu.seed.json'), true);
        $seed = json_decode((string)file_get_contents(ZZ_ROOT . '/data/settings.seed.json'), true);
        zz_save('categories', $menu['categories']);
        zz_save('items', $menu['items']);
        zz_save('branches', $menu['branches']);
        zz_save('settings', $seed['settings']);
        zz_save('coupons', $seed['coupons']);
        zz_save('templates', $seed['templates']);
        foreach (['orders', 'reservations', 'calls', 'customers', 'outbox', 'log', 'meta'] as $k) zz_save($k, []);
        $tables = [];
        foreach ($menu['branches'] as $b) {
            if (empty($b['dinein']) || empty($b['active'])) continue;
            for ($i = 1; $i <= 12; $i++) $tables[] = ['id' => zz_id('t'), 'branch' => $b['id'], 'name' => (string)$i, 'seats' => $i <= 8 ? 4 : 6, 'zone' => $i <= 6 ? 'indoor' : 'outdoor', 'code' => zz_code(), 'active' => true];
        }
        zz_save('tables', $tables);
        if (is_file(ZZ_ROOT . '/data/users.seed.json')) @copy(ZZ_ROOT . '/data/users.seed.json', ZZ_STORAGE . '/users.json');
        if (is_file(ZZ_ROOT . '/data/demo.php')) { require ZZ_ROOT . '/data/demo.php'; if (function_exists('zz_demo_seed')) zz_demo_seed(); }
    }
    zz_v3_migrate();
    tb_img_migrate();
    tb_menu_migrate();
    tb_menu_img_migrate();
}
/* Tasty Bites: fill item photos added after launch (only empty images, never overwrites admin uploads) */
function tb_img_migrate(): void {
    $meta = zz_load('meta');
    if ((int)($meta['tbimg'] ?? 0) >= 2) return;
    $seed = json_decode((string)@file_get_contents(ZZ_ROOT . '/data/menu.seed.json'), true);
    $map = [];
    foreach (($seed['items'] ?? []) as $s) if (!empty($s['image'])) $map[$s['id']] = $s['image'];
    $items = zz_load('items');
    $names = ['sw-turkey' => ['ديك رومي مدخن PRM', 'ديك رومي مدخن بالبيستو والرانش'], 'sw-plt' => ['PLT بالبيكون والجبن', 'ساندويتش البيكون والجبن']];
    foreach ($items as &$it) {
        if (empty($it['image']) && isset($map[$it['id']])) $it['image'] = $map[$it['id']];
        if (isset($names[$it['id']]) && ($it['nameAr'] ?? '') === $names[$it['id']][0]) $it['nameAr'] = $names[$it['id']][1];
    }
    unset($it); zz_save('items', $items);
    $meta['tbimg'] = 2; zz_save('meta', $meta);
}
require_once __DIR__ . '/v3.php';
zz_boot();

/* ================= helpers ================= */
function e($s): string { return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8'); }
function zz_id(string $p = ''): string { return $p . bin2hex(random_bytes(5)); }
function zz_code(int $n = 7): string { $a = 'abcdefghjkmnpqrstuvwxyz23456789'; $c = ''; for ($i = 0; $i < $n; $i++) $c .= $a[random_int(0, strlen($a) - 1)]; return $c; }
function now_iso(): string { return date('c'); }
function today(): string { return date('Y-m-d'); }
function clean($s, int $max = 300): string { return mb_substr(trim(strip_tags((string)$s)), 0, $max); }
function digits_en(string $s): string { return strtr($s, ['٠'=>'0','١'=>'1','٢'=>'2','٣'=>'3','٤'=>'4','٥'=>'5','٦'=>'6','٧'=>'7','٨'=>'8','٩'=>'9']); }
/** Normalise phones: Egyptian mobiles become 01XXXXXXXXX, others keep their digits. */
function norm_phone(string $p): string {
    $d = preg_replace('/\D+/', '', digits_en($p));
    if (strpos($d, '0020') === 0) $d = substr($d, 4);
    if (strlen($d) === 12 && strpos($d, '20') === 0) $d = substr($d, 2);
    if (strlen($d) === 10 && $d[0] === '1') $d = '0' . $d;
    return $d;
}
function wa_number(string $p): string { $d = norm_phone($p); return (strlen($d) === 11 && $d[0] === '0') ? '2' . $d : $d; }
function wa_link(string $phone, string $text = ''): string { return 'https://wa.me/' . wa_number($phone) . ($text !== '' ? '?text=' . rawurlencode($text) : ''); }
function valid_email(string $e): bool { return $e !== '' && (bool)filter_var($e, FILTER_VALIDATE_EMAIL); }
function json_out($data, int $code = 200): void {
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}
function read_json_body(): array {
    $raw = (string)file_get_contents('php://input');
    if (strlen($raw) > 60000) json_out(['ok' => false, 'msg' => 'Request too large'], 413);
    $d = json_decode($raw, true);
    return is_array($d) ? $d : $_POST;
}
function sort_by_order(array $a): array { usort($a, fn($x, $y) => ((int)($x['order'] ?? 0)) <=> ((int)($y['order'] ?? 0))); return $a; }
function settings(): array { static $s = null; if ($s === null) $s = zz_load('settings'); return $s; }
function site_url(): string {
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    $host = preg_replace('/[^A-Za-z0-9.:-]/', '', $_SERVER['HTTP_HOST'] ?? 'localhost');
    $dir = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/')), '/');
    $dir = preg_replace('#/(api|admin)$#', '', $dir);
    return ($https ? 'https' : 'http') . '://' . $host . $dir . '/';
}
function money($n): string { return number_format((float)$n, 0) . ' EGP'; }
function L(array $row, string $field, string $lang): string { $v = $row[$field . ($lang === 'en' ? 'En' : 'Ar')] ?? ''; return $v !== '' ? (string)$v : (string)($row[$field . 'Ar'] ?? $row[$field . 'En'] ?? ''); }

/** Sliding-window rate limit, one small file per visitor+bucket (no global lock, so 2,000 visitors never wait on each other). */
function rate_ok(string $bucket, int $max = 10, int $window = 600): bool {
    $dir = ZZ_STORAGE . '/rl'; if (!is_dir($dir)) @mkdir($dir, 0755, true);
    $key = substr(hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? '0') . '|' . $bucket), 0, 20);
    $fh = @fopen("$dir/$key", 'c+'); if (!$fh) return true;
    flock($fh, LOCK_EX);
    $now = time(); $hits = array_values(array_filter(array_map('intval', explode(',', (string)stream_get_contents($fh))), fn($t) => $t > $now - $window));
    $ok = count($hits) < $max; if ($ok) $hits[] = $now;
    ftruncate($fh, 0); rewind($fh); fwrite($fh, implode(',', $hits)); flock($fh, LOCK_UN); fclose($fh);
    if (random_int(1, 400) === 1) foreach ((array)glob("$dir/*") as $f) if (is_file($f) && filemtime($f) < $now - 86400) @unlink($f);
    return $ok;
}

/* ================= branches, tables ================= */
function branches(bool $activeOnly = false): array {
    $b = sort_by_order(zz_load('branches'));
    return $activeOnly ? array_values(array_filter($b, fn($x) => !empty($x['active']))) : $b;
}
function branch(string $id): ?array { foreach (zz_load('branches') as $b) if ($b['id'] === $id) return $b; return null; }
function table_by_code(string $code): ?array {
    $code = preg_replace('/[^a-z0-9]/', '', strtolower($code));
    if ($code === '') return null;
    foreach (zz_load('tables') as $t) if (!empty($t['active']) && hash_equals((string)$t['code'], $code)) return $t;
    return null;
}

/* ================= menu & pricing ================= */
function in_window(?string $from, ?string $to): bool { $t = today(); return !(($from && $t < $from) || ($to && $t > $to)); }
/** [final, was|null] for one item (sale price inside its dates). $variant 2 = the second price (e.g. roll). */
function item_price(array $it, int $variant = 1): array {
    $p = (float)($variant === 2 && !empty($it['price2']) ? $it['price2'] : $it['price']);
    if ($variant === 1 && !empty($it['sale']) && (float)$it['sale'] > 0 && (float)$it['sale'] < $p && in_window($it['saleFrom'] ?? null, $it['saleTo'] ?? null)) return [(float)$it['sale'], $p];
    return [$p, null];
}
function item_available(array $it, string $branch = ''): bool {
    if (empty($it['visible']) || empty($it['available'])) return false;
    if ($branch !== '' && in_array($branch, (array)($it['offAt'] ?? []), true)) return false;
    return true;
}
/** Public menu with live prices, optional branch filter (items marked unavailable at that branch are flagged). */
function public_menu(string $branch = ''): array {
    $cats = array_values(array_filter(sort_by_order(zz_load('categories')), fn($c) => !empty($c['visible'])));
    $items = sort_by_order(zz_load('items'));
    $rates = dish_ratings();
    $out = [];
    foreach ($cats as $c) {
        $list = [];
        foreach ($items as $it) {
            if (($it['cat'] ?? '') !== $c['id'] || empty($it['visible'])) continue;
            [$price, $was] = item_price($it);
            $row = ['id' => $it['id'], 'nameAr' => $it['nameAr'], 'nameEn' => $it['nameEn'], 'descAr' => $it['descAr'] ?? '', 'descEn' => $it['descEn'] ?? '',
                'price' => $price, 'image' => $it['image'] ?? '', 'sig' => !empty($it['signature']), 'chef' => !empty($it['chef'])];
            if ($was) $row['was'] = $was;
            if (!empty($it['price2'])) { $row['price2'] = (float)$it['price2']; $row['l1Ar'] = $it['priceLabelAr'] ?? ''; $row['l1En'] = $it['priceLabelEn'] ?? ''; $row['l2Ar'] = $it['price2Ar'] ?? ''; $row['l2En'] = $it['price2En'] ?? ''; }
            if (!item_available($it, $branch)) $row['off'] = true;
            if (!empty($it['offAt'])) $row['offAt'] = array_values((array)$it['offAt']);
            if (!empty($it['tags'])) $row['tags'] = array_values((array)$it['tags']);
            if (!empty($it['addons'])) $row['addons'] = array_values(array_map(fn($a) => ['id' => $a['id'], 'nameAr' => $a['nameAr'], 'nameEn' => $a['nameEn'], 'price' => (float)$a['price']], (array)$it['addons']));
            if (!empty($it['choice']['opts'])) $row['choice'] = $it['choice'];
            if (!empty($it['grpAr'])) { $row['grpAr'] = $it['grpAr']; $row['grpEn'] = $it['grpEn'] ?? ''; }
            if (isset($rates[$it['id']])) { $row['rating'] = $rates[$it['id']][0]; $row['ratingN'] = $rates[$it['id']][1]; }
            $list[] = $row;
        }
        if ($list) $out[] = ['id' => $c['id'], 'icon' => $c['icon'] ?? 'plate', 'nameAr' => $c['nameAr'], 'nameEn' => $c['nameEn'], 'noteAr' => $c['noteAr'] ?? '', 'noteEn' => $c['noteEn'] ?? '', 'items' => $list];
    }
    return $out;
}
function charges(): array {
    $c = settings()['charges'] ?? [];
    return [
        'service' => max(0, min(30, (float)($c['service'] ?? 12))),
        'serviceTypes' => array_values((array)($c['serviceTypes'] ?? ['dinein', 'preorder'])),
        'vat' => max(0, min(30, (float)($c['vat'] ?? 14))),
    ];
}
function public_branches(): array {
    return array_map(fn($b) => [
        'id' => $b['id'], 'nameAr' => $b['nameAr'], 'nameEn' => $b['nameEn'], 'cityAr' => $b['cityAr'], 'cityEn' => $b['cityEn'], 'addrAr' => $b['addrAr'], 'addrEn' => $b['addrEn'],
        'phone' => $b['phone'] ?? '', 'map' => $b['map'] ?? '', 'img' => $b['img'] ?? '', 'tagAr' => $b['tagAr'] ?? '', 'tagEn' => $b['tagEn'] ?? '',
        'active' => !empty($b['active']), 'online' => !empty($b['active']) && !empty($b['online']), 'delivery' => !empty($b['delivery']), 'pickup' => !empty($b['pickup']),
        'reservations' => !empty($b['active']) && !empty($b['reservations']), 'deliveryFee' => (float)($b['deliveryFee'] ?? 0), 'minOrder' => (float)($b['minOrder'] ?? 0),
        'prepMin' => (int)($b['prepMin'] ?? 35) + (int)($b['extraPrep'] ?? 0), 'open' => $b['open'] ?? '', 'close' => $b['close'] ?? '', 'busy' => !empty($b['busy']),
        'gallery' => array_values((array)($b['gallery'] ?? [])), 'dinein' => !empty($b['dinein']),
        'zones' => array_values(array_map(fn($z) => ['id' => $z['id'], 'nameAr' => $z['nameAr'], 'nameEn' => $z['nameEn'], 'fee' => (float)$z['fee'], 'min' => (float)$z['min'], 'eta' => (int)$z['eta']], (array)($b['zones'] ?? []))),
    ], branches());
}

/* ================= order flow ================= */
const ORDER_TYPES = ['delivery' => ['توصيل', 'Delivery'], 'pickup' => ['استلام من الفرع', 'Pickup'], 'dinein' => ['داخل المطعم', 'Dine-in'], 'preorder' => ['طلب مسبق مع الحجز', 'Pre-order with booking']];
const STATUS = [
    'new' => ['تم استلام الطلب', 'Order received'],
    'confirmed' => ['تم تأكيد الطلب', 'Confirmed'],
    'cooking' => ['قيد الطبخ', 'In the kitchen'],
    'ready' => ['جاهز', 'Ready'],
    'out' => ['مع الدليفري', 'With the driver'],
    'arriving' => ['على وصول', 'Arriving'],
    'done' => ['تم', 'Completed'],
    'cancelled' => ['ملغي', 'Cancelled'],
];
function status_flow(string $type): array {
    return $type === 'delivery' ? ['new', 'confirmed', 'cooking', 'ready', 'out', 'arriving', 'done'] : ['new', 'confirmed', 'cooking', 'ready', 'done'];
}
function status_label(string $status, string $type, string $lang = 'ar'): string {
    $i = $lang === 'en' ? 1 : 0;
    if ($status === 'done') return [ 'delivery' => ['تم التوصيل', 'Delivered'], 'pickup' => ['تم الاستلام', 'Picked up'], 'dinein' => ['تم التقديم', 'Served'], 'preorder' => ['تم التقديم', 'Served'] ][$type][$i] ?? STATUS['done'][$i];
    if ($status === 'ready') return [ 'pickup' => ['جاهز للاستلام', 'Ready for pickup'], 'preorder' => ['جاهز على وصولك', 'Ready for your arrival'], 'dinein' => ['جاهز للتقديم', 'Ready to serve'], 'delivery' => ['جاهز للتوصيل', 'Packed & ready'] ][$type][$i] ?? STATUS['ready'][$i];
    return STATUS[$status][$i] ?? $status;
}
function next_order_no(): string {
    return (string)zz_tx('meta', function (&$m) { $m['orderNo'] = max(1000, (int)($m['orderNo'] ?? 1000)) + 1; return $m['orderNo']; });
}
function find_order(string $id): ?array { foreach (zz_load('orders') as $o) if ($o['id'] === $id) return $o; return null; }
function order_by_track(string $k): ?array {
    $k = preg_replace('/[^a-f0-9]/', '', $k); if ($k === '') return null;
    foreach (zz_load('orders') as $o) if (hash_equals((string)$o['track'], $k)) return $o;
    return null;
}

/* ================= loyalty ================= */
function loyalty_cfg(): array {
    $l = settings()['loyalty'] ?? [];
    return array_replace_recursive([
        'enabled' => true,
        'welcome' => ['enabled' => true, 'type' => 'percent', 'value' => 10, 'days' => 30, 'min' => 0],
        'points' => ['enabled' => true, 'earnPer' => 10, 'redeemPoints' => 100, 'redeemValue' => 25, 'minRedeem' => 100],
        'tiers' => [],
    ], $l);
}
function customer(string $phone): ?array { $p = norm_phone($phone); foreach (zz_load('customers') as $c) if ($c['phone'] === $p) return $c; return null; }
function customer_tier(array $c): ?array {
    $best = null;
    foreach (loyalty_cfg()['tiers'] as $t) if ((int)($c['orders'] ?? 0) >= (int)($t['minOrders'] ?? 0) || ((float)($t['minSpent'] ?? 0) > 0 && (float)($c['spent'] ?? 0) >= (float)$t['minSpent'])) {
        if (!$best || (float)$t['pct'] >= (float)$best['pct']) $best = $t;
    }
    return $best;
}
/** Personal rewards still usable by this phone (codes bound to the phone). */
function customer_rewards(string $phone): array {
    $p = norm_phone($phone); $out = [];
    foreach (zz_load('coupons') as $c) {
        if (($c['phone'] ?? '') !== $p || empty($c['active']) || !in_window($c['from'] ?? null, $c['to'] ?? null)) continue;
        if (!empty($c['limit']) && (int)($c['uses'] ?? 0) >= (int)$c['limit']) continue;
        $out[] = ['code' => $c['code'], 'type' => $c['type'], 'value' => (float)$c['value'], 'to' => $c['to'] ?? '', 'min' => (float)($c['min'] ?? 0), 'noteAr' => $c['noteAr'] ?? '', 'noteEn' => $c['noteEn'] ?? ''];
    }
    return $out;
}
function loyalty_summary(string $phone): array {
    $cfg = loyalty_cfg(); $c = customer($phone);
    $pts = (int)($c['points'] ?? 0); $tier = $c ? customer_tier($c) : null;
    $redeemable = 0;
    if ($cfg['points']['enabled'] && $pts >= (int)$cfg['points']['minRedeem'] && (int)$cfg['points']['redeemPoints'] > 0)
        $redeemable = (int)floor($pts / (int)$cfg['points']['redeemPoints']) * (float)$cfg['points']['redeemValue'];
    return ['known' => (bool)$c, 'name' => $c['name'] ?? '', 'orders' => (int)($c['orders'] ?? 0), 'points' => $pts, 'redeemable' => $redeemable,
        'tier' => $tier ? ['id' => $tier['id'], 'nameAr' => $tier['nameAr'], 'nameEn' => $tier['nameEn'], 'pct' => (float)$tier['pct']] : null,
        'rewards' => customer_rewards($phone), 'isNew' => !$c || (int)($c['orders'] ?? 0) === 0];
}

/* ================= coupons ================= */
function coupon_check(string $code, float $subtotal, string $phone = '', string $branch = '', string $type = ''): array {
    $code = strtoupper(trim($code));
    if ($code === '') return ['ok' => false, 'msg' => ['اكتب كود الخصم', 'Enter a code']];
    foreach (zz_load('coupons') as $c) {
        if (strtoupper($c['code']) !== $code) continue;
        if (empty($c['active'])) return ['ok' => false, 'msg' => ['الكود غير مفعّل', 'This code is not active']];
        if (!in_window($c['from'] ?? null, $c['to'] ?? null)) return ['ok' => false, 'msg' => ['الكود خارج فترة صلاحيته', 'This code has expired']];
        if (!empty($c['limit']) && (int)($c['uses'] ?? 0) >= (int)$c['limit']) return ['ok' => false, 'msg' => ['الكود اتستخدم بالكامل', 'This code is fully used']];
        if (!empty($c['phone']) && $c['phone'] !== norm_phone($phone)) return ['ok' => false, 'msg' => ['الكود ده خاص برقم موبايل تاني', 'This code belongs to another phone number']];
        if (!empty($c['branches']) && $branch !== '' && !in_array($branch, (array)$c['branches'], true)) return ['ok' => false, 'msg' => ['الكود مش متاح في الفرع ده', 'Not valid at this branch']];
        if (!empty($c['types']) && $type !== '' && !in_array($type, (array)$c['types'], true)) return ['ok' => false, 'msg' => ['الكود مش متاح لنوع الطلب ده', 'Not valid for this order type']];
        if (!empty($c['firstOrder'])) { $cu = $phone ? customer($phone) : null; if ($cu && (int)($cu['orders'] ?? 0) > 0) return ['ok' => false, 'msg' => ['الكود للطلب الأول فقط', 'First order only']]; }
        if (!empty($c['min']) && $subtotal < (float)$c['min']) return ['ok' => false, 'msg' => ['الحد الأدنى ' . (int)$c['min'] . ' جنيه', 'Minimum order ' . (int)$c['min'] . ' EGP']];
        $d = ($c['type'] ?? 'percent') === 'fixed' ? (float)$c['value'] : round($subtotal * min(100, (float)$c['value']) / 100);
        if (!empty($c['max']) && (float)$c['max'] > 0) $d = min($d, (float)$c['max']);
        $d = min($d, $subtotal);
        $label = ($c['type'] ?? 'percent') === 'fixed' ? ((int)$c['value'] . ' EGP') : ((float)$c['value'] . '%');
        return ['ok' => true, 'code' => $c['code'], 'discount' => $d, 'label' => $label, 'msg' => ['تم تطبيق خصم ' . $label, $label . ' discount applied']];
    }
    return ['ok' => false, 'msg' => ['الكود غير صحيح', 'Invalid code']];
}

/**
 * Price a cart on the server (the browser's numbers are never trusted).
 * $in: items[{id,qty,v,note}], branch, type, phone, coupon, usePoints
 */
function price_cart(array $in): array {
    $branch = branch((string)($in['branch'] ?? ''));
    $type = array_key_exists((string)($in['type'] ?? ''), ORDER_TYPES) ? (string)$in['type'] : 'pickup';
    $byId = []; foreach (zz_load('items') as $it) $byId[$it['id']] = $it;
    $lines = []; $sub = 0; $unavailable = [];
    foreach (array_slice((array)($in['items'] ?? []), 0, 80) as $row) {
        $id = (string)($row['id'] ?? ''); $q = max(0, min(50, (int)($row['qty'] ?? 0))); $v = (int)($row['v'] ?? 1) === 2 ? 2 : 1;
        if (!$q || !isset($byId[$id])) continue;
        $it = $byId[$id];
        if (!item_available($it, $branch['id'] ?? '')) { $unavailable[] = $it['nameAr']; continue; }
        if ($v === 2 && empty($it['price2'])) $v = 1;
        [$price] = item_price($it, $v);
        // add-ons are priced from the item's own list; unknown ids are ignored
        $adds = []; $addSum = 0; $want = array_slice(array_map('strval', (array)($row['add'] ?? [])), 0, 12);
        foreach ((array)($it['addons'] ?? []) as $a) if (in_array((string)$a['id'], $want, true)) { $adds[] = ['id' => $a['id'], 'nameAr' => $a['nameAr'], 'nameEn' => $a['nameEn'], 'price' => (float)$a['price']]; $addSum += (float)$a['price']; }
        $choice = null;
        if (!empty($it['choice']['opts'])) { foreach ($it['choice']['opts'] as $op) if ($op['id'] === (string)($row['ch'] ?? '')) $choice = $op; if (!$choice) $choice = $it['choice']['opts'][0]; }
        $lines[] = ['id' => $id, 'nameAr' => $it['nameAr'] . ($v === 2 ? ' (' . ($it['price2Ar'] ?? '') . ')' : ''), 'nameEn' => $it['nameEn'] . ($v === 2 ? ' (' . ($it['price2En'] ?? '') . ')' : ''),
            'v' => $v, 'qty' => $q, 'price' => $price + $addSum, 'base' => $price, 'add' => $adds, 'ch' => $choice ? ['id' => $choice['id'], 'nameAr' => $choice['nameAr'], 'nameEn' => $choice['nameEn']] : null,
            'note' => clean($row['note'] ?? '', 160)];
        $sub += ($price + $addSum) * $q;
    }
    $phone = norm_phone((string)($in['phone'] ?? ''));
    $cfg = loyalty_cfg(); $cust = $phone ? customer($phone) : null;
    $disc = []; $left = $sub;
    // 1) loyalty tier
    if ($cfg['enabled'] && $cust && ($t = customer_tier($cust)) && (float)$t['pct'] > 0) {
        $d = round($left * (float)$t['pct'] / 100); if ($d > 0) { $disc[] = ['kind' => 'tier', 'labelAr' => 'خصم عضوية ' . $t['nameAr'] . ' ' . (float)$t['pct'] . '%', 'labelEn' => $t['nameEn'] . ' member ' . (float)$t['pct'] . '%', 'amount' => $d]; $left -= $d; }
    }
    // 2) coupon / personal reward
    $couponMsg = null; $coupon = '';
    if (!empty($in['coupon'])) {
        $chk = coupon_check((string)$in['coupon'], $left, $phone, $branch['id'] ?? '', $type);
        $couponMsg = $chk;
        if ($chk['ok'] && $chk['discount'] > 0) { $coupon = $chk['code']; $disc[] = ['kind' => 'coupon', 'labelAr' => 'كود ' . $chk['code'] . ' (' . $chk['label'] . ')', 'labelEn' => 'Code ' . $chk['code'] . ' (' . $chk['label'] . ')', 'amount' => $chk['discount']]; $left -= $chk['discount']; }
    }
    // 3) points
    $pointsUsed = 0;
    if (!empty($in['usePoints']) && $cfg['enabled'] && $cfg['points']['enabled'] && $cust) {
        $pts = (int)($cust['points'] ?? 0); $rp = max(1, (int)$cfg['points']['redeemPoints']); $rv = (float)$cfg['points']['redeemValue'];
        if ($pts >= (int)$cfg['points']['minRedeem']) {
            $blocks = (int)floor($pts / $rp); $val = min($blocks * $rv, $left); $blocks = (int)ceil($val / max(1, $rv));
            if ($val > 0) { $pointsUsed = $blocks * $rp; $disc[] = ['kind' => 'points', 'labelAr' => 'استبدال ' . $pointsUsed . ' نقطة', 'labelEn' => 'Redeemed ' . $pointsUsed . ' points', 'amount' => $val]; $left -= $val; }
        }
    }
    $net = max(0, $left);
    $ch = charges();
    $service = in_array($type, $ch['serviceTypes'], true) ? round($net * $ch['service'] / 100) : 0;
    $vat = round(($net + $service) * $ch['vat'] / 100);
    $zone = null;
    if ($type === 'delivery') foreach ((array)($branch['zones'] ?? []) as $z) if ($z['id'] === (string)($in['zone'] ?? '')) $zone = $z;
    $delivery = $type === 'delivery' ? (float)($zone['fee'] ?? $branch['deliveryFee'] ?? 0) : 0;
    $total = $net + $service + $vat + $delivery;
    // gift card: paid like money after the bill is calculated
    $gift = null; $giftUsed = 0; $giftMsg = '';
    if (!empty($in['gift'])) {
        $g = gift_find((string)$in['gift']);
        if (gift_usable($g)) { $giftUsed = min((float)$g['balance'], $total); $gift = $g['code']; }
        else $giftMsg = $g ? 'used' : 'invalid';
    }
    return ['branch' => $branch, 'type' => $type, 'lines' => $lines, 'unavailable' => $unavailable, 'subtotal' => $sub, 'discounts' => $disc,
        'discount' => $sub - $net, 'coupon' => $coupon, 'couponMsg' => $couponMsg, 'pointsUsed' => $pointsUsed, 'net' => $net,
        'service' => $service, 'servicePct' => in_array($type, $ch['serviceTypes'], true) ? $ch['service'] : 0, 'vat' => $vat, 'vatPct' => $ch['vat'],
        'delivery' => $delivery, 'zone' => $zone, 'total' => $total, 'gift' => $gift, 'giftUsed' => $giftUsed, 'giftMsg' => $giftMsg, 'due' => $total - $giftUsed];
}

/** Recalculate an order's totals after the dashboard changes its lines or adds a manual discount. */
function order_retotal(array &$o): void {
    $sub = 0; foreach ($o['items'] as $l) $sub += (float)$l['price'] * (int)$l['qty'];
    $o['subtotal'] = $sub;
    $disc = 0; foreach ($o['discounts'] ?? [] as $d) $disc += (float)$d['amount'];
    $disc = min($disc, $sub); $net = $sub - $disc;
    $ch = charges();
    $o['discount'] = $disc; $o['net'] = $net;
    $o['service'] = in_array($o['type'], $ch['serviceTypes'], true) ? round($net * $ch['service'] / 100) : 0;
    $o['vat'] = round(($net + $o['service']) * $ch['vat'] / 100);
    $o['total'] = $net + $o['service'] + $o['vat'] + (float)($o['delivery'] ?? 0);
    $o['due'] = max(0, $o['total'] - (float)($o['giftUsed'] ?? 0));
}

/** Upsert the customer profile when an order or booking arrives. Returns [customer, isNew]. */
function touch_customer(string $phone, string $name, string $email = '', string $lang = 'ar', string $branch = ''): array {
    $p = norm_phone($phone); if ($p === '') return [null, false];
    return zz_tx('customers', function (&$all) use ($p, $name, $email, $lang, $branch) {
        foreach ($all as &$c) if ($c['phone'] === $p) {
            if ($name !== '') $c['name'] = $name; if ($email !== '') $c['email'] = $email; $c['lang'] = $lang; $c['last'] = now_iso(); if ($branch) $c['branch'] = $branch;
            return [$c, false];
        }
        unset($c);
        $c = ['phone' => $p, 'name' => $name, 'email' => $email, 'lang' => $lang, 'branch' => $branch, 'orders' => 0, 'spent' => 0, 'points' => 0, 'visits' => 0, 'first' => now_iso(), 'last' => now_iso(), 'history' => []];
        $all[] = $c;
        return [$c, true];
    });
}
function points_add(string $phone, int $delta, string $why): void {
    $p = norm_phone($phone); if (!$p || !$delta) return;
    zz_tx('customers', function (&$all) use ($p, $delta, $why) {
        foreach ($all as &$c) if ($c['phone'] === $p) {
            $c['points'] = max(0, (int)($c['points'] ?? 0) + $delta);
            $c['history'] = array_slice(array_merge([['at' => now_iso(), 'pts' => $delta, 'why' => $why]], (array)($c['history'] ?? [])), 0, 60);
        }
    });
}
/** Personal reward code bound to one phone (welcome gift, manual gift from the dashboard). */
function issue_reward(string $phone, string $type, float $value, int $days, float $min, string $noteAr, string $noteEn, string $prefix = 'TASTY'): string {
    $code = strtoupper($prefix) . '-' . strtoupper(zz_code(5));
    zz_tx('coupons', function (&$all) use ($code, $phone, $type, $value, $days, $min, $noteAr, $noteEn) {
        $all[] = ['id' => zz_id('c'), 'code' => $code, 'type' => $type === 'fixed' ? 'fixed' : 'percent', 'value' => $value, 'min' => $min, 'max' => 0,
            'from' => today(), 'to' => date('Y-m-d', strtotime('+' . max(1, $days) . ' days')), 'limit' => 1, 'uses' => 0, 'active' => true, 'public' => false,
            'phone' => norm_phone($phone), 'personal' => true, 'noteAr' => $noteAr, 'noteEn' => $noteEn, 'created' => now_iso()];
    });
    return $code;
}

/** Called once when an order reaches "done": counts the visit, adds points, sends thanks + the next-order gift. */
function order_completed(array $o): array {
    $cfg = loyalty_cfg(); $out = ['points' => 0, 'reward' => ''];
    $p = norm_phone((string)($o['phone'] ?? '')); if ($p === '') return $out;
    $prev = customer($p); $firstDone = !$prev || (int)($prev['orders'] ?? 0) === 0;
    zz_tx('customers', function (&$all) use ($p, $o) {
        foreach ($all as &$c) if ($c['phone'] === $p) { $c['orders'] = (int)($c['orders'] ?? 0) + 1; $c['spent'] = (float)($c['spent'] ?? 0) + (float)$o['total']; $c['last'] = now_iso(); }
    });
    if ($cfg['enabled'] && $cfg['points']['enabled'] && (float)$cfg['points']['earnPer'] > 0) {
        $pts = (int)floor((float)$o['net'] / (float)$cfg['points']['earnPer']);
        if ($pts > 0) { points_add($p, $pts, 'order #' . $o['no']); $out['points'] = $pts; }
    }
    $w = $cfg['welcome'];
    if ($cfg['enabled'] && !empty($w['enabled']) && $firstDone && (float)$w['value'] > 0) {
        $out['reward'] = issue_reward($p, (string)$w['type'], (float)$w['value'], (int)$w['days'], (float)$w['min'], 'هدية أول طلب: خصم على طلبك الجاي', 'First-order gift: off your next order', 'WELCOME');
    }
    if ($firstDone) referral_on_first_order($p);
    $label = ($w['type'] ?? 'percent') === 'fixed' ? ((int)$w['value'] . ' EGP') : ((float)$w['value'] . '%');
    notify('order_thanks', order_vars($o) + ['points' => (string)$out['points'], 'reward' => $out['reward'], 'rewardValue' => $label, 'rewardDays' => (string)($w['days'] ?? 30),
        'balance' => (string)(int)(customer($p)['points'] ?? 0)], ['phone' => $p, 'email' => $o['email'] ?? '', 'lang' => $o['lang'] ?? 'ar', 'name' => $o['name'] ?? ''], ['order' => $o['id']]);
    return $out;
}

/* ================= messages (email + WhatsApp) ================= */
function order_vars(array $o): array {
    $lang = $o['lang'] ?? 'ar'; $b = branch((string)$o['branch']);
    $lines = array_map(fn($l) => $l['qty'] . '× ' . ($lang === 'en' ? $l['nameEn'] : $l['nameAr'])
        . (!empty($l['ch']) ? ' · ' . ($lang === 'en' ? $l['ch']['nameEn'] : $l['ch']['nameAr']) : '')
        . (!empty($l['add']) ? ' + ' . implode('، ', array_map(fn($a) => $lang === 'en' ? $a['nameEn'] : $a['nameAr'], $l['add'])) : ''), $o['items']);
    return ['name' => (string)$o['name'], 'no' => (string)$o['no'], 'branch' => $b ? L($b, 'name', $lang) : '', 'branchPhone' => (string)($b['phone'] ?? ''),
        'total' => money($o['total']), 'items' => implode("\n", $lines), 'type' => ORDER_TYPES[$o['type']][$lang === 'en' ? 1 : 0] ?? '',
        'track' => site_url() . 'track.php?k=' . $o['track'], 'status' => status_label((string)$o['status'], (string)$o['type'], $lang),
        'eta' => (string)($o['eta'] ?? ''), 'table' => (string)($o['table'] ?? '')];
}
function res_vars(array $r): array {
    $lang = $r['lang'] ?? 'ar'; $b = branch((string)$r['branch']);
    return ['name' => (string)$r['name'], 'code' => (string)$r['code'], 'branch' => $b ? L($b, 'name', $lang) : '', 'branchPhone' => (string)($b['phone'] ?? ''),
        'date' => (string)$r['date'], 'time' => (string)$r['time'], 'guests' => (string)$r['guests'],
        'preorder' => site_url() . 'preorder.php?k=' . $r['track'], 'manage' => site_url() . 'reservation.php?k=' . $r['track'], 'table' => (string)($r['table'] ?? ''),
        'deposit' => !empty($r['deposit']['amount']) ? money($r['deposit']['amount']) : ''];
}
function fill_tpl(string $s, array $vars): string {
    return preg_replace_callback('/\{(\w+)\}/', fn($m) => array_key_exists($m[1], $vars) ? (string)$vars[$m[1]] : $m[0], $s);
}
/**
 * Queue + send one templated message to a customer.
 * Email: sent now with PHP mail() when enabled. WhatsApp: sent through the configured API gateway when one is set,
 * otherwise kept in the outbox with a ready wa.me link for staff to send in one tap.
 */
function notify(string $key, array $vars, array $to, array $ref = []): void {
    $tpls = zz_load('templates'); $t = $tpls[$key] ?? null; if (!$t || isset($t['enabled']) && !$t['enabled']) return;
    $lang = ($to['lang'] ?? 'ar') === 'en' ? 'en' : 'ar';
    $s = settings(); $brand = $s['brand'] ?? 'Tasty Bites';
    $vars += ['brand' => $brand, 'site' => site_url(), 'hotline' => $s['hotline'] ?? ''];
    $subject = fill_tpl((string)($t['subject' . ucfirst($lang)] ?? $t['subjectAr'] ?? ''), $vars);
    $body = fill_tpl((string)($t['body' . ucfirst($lang)] ?? $t['bodyAr'] ?? ''), $vars);
    $body = preg_replace("/\n{3,}/", "\n\n", $body);
    $rows = [];
    $chan = (array)($t['channels'] ?? ['email', 'whatsapp']);
    if (in_array('email', $chan, true) && valid_email((string)($to['email'] ?? ''))) {
        $st = 'off'; $err = '';
        if (!empty($s['mail']['enabled'])) { [$okm, $err] = send_mail((string)$to['email'], $subject, $body, $lang); $st = $okm ? 'sent' : 'failed'; }
        $rows[] = ['channel' => 'email', 'to' => $to['email'], 'status' => $st, 'err' => $err];
    }
    if (in_array('whatsapp', $chan, true) && norm_phone((string)($to['phone'] ?? '')) !== '') {
        $st = 'pending'; $err = '';
        if (!empty($s['wa']['enabled']) && !empty($s['wa']['url'])) { [$okw, $err] = send_wa_api((string)$to['phone'], $body); $st = $okw ? 'sent' : 'pending'; }
        $rows[] = ['channel' => 'whatsapp', 'to' => norm_phone((string)$to['phone']), 'status' => $st, 'err' => $err, 'wa' => wa_link((string)$to['phone'], $body)];
    }
    if (!$rows) return;
    zz_tx('outbox', function (&$d) use ($rows, $key, $subject, $body, $ref, $to) {
        foreach ($rows as $r) array_unshift($d, $r + ['id' => zz_id('m'), 'at' => now_iso(), 'tpl' => $key, 'subject' => $subject, 'body' => $body, 'name' => $to['name'] ?? '', 'ref' => $ref]);
        if (count($d) > 3000) $d = array_slice($d, 0, 3000);
    });
}
function send_mail(string $to, string $subject, string $body, string $lang = 'ar'): array {
    $s = settings();
    $from = $s['mail']['from'] ?? ''; if (!valid_email($from)) $from = 'no-reply@' . preg_replace('/^www\./', '', preg_replace('/:\d+$/', '', $_SERVER['HTTP_HOST'] ?? 'localhost'));
    $fromName = $s['brand'] ?? 'Tasty Bites';
    $dir = $lang === 'en' ? 'ltr' : 'rtl';
    $html = '<!doctype html><html><body style="margin:0;background:#0f182d;padding:24px;font-family:Tahoma,Arial,sans-serif">'
        . '<div dir="' . $dir . '" style="max-width:560px;margin:auto;background:#f6f1e7;border-radius:18px;overflow:hidden">'
        . '<div style="background:#6E131C;color:#FFF4F1;padding:22px 26px;font:700 20px Georgia,serif;letter-spacing:.12em">TASTY BITES</div>'
        . '<div style="padding:26px;color:#14213f;font-size:15px;line-height:1.8">' . nl2br(preg_replace('~(https?://[^\s<]+)~', '<a href="$1" style="color:#a8612f">$1</a>', e($body))) . '</div>'
        . '<div style="padding:16px 26px;background:#F7E9E6;color:#6b6250;font-size:12px">The tasty side of life · ' . e($s['hotline'] ?? '') . '</div></div></body></html>';
    $headers = "MIME-Version: 1.0\r\nContent-Type: text/html; charset=UTF-8\r\nFrom: =?UTF-8?B?" . base64_encode($fromName) . "?= <$from>\r\n";
    if (valid_email((string)($s['mail']['replyTo'] ?? ''))) $headers .= 'Reply-To: ' . $s['mail']['replyTo'] . "\r\n";
    $ok = function_exists('mail') ? @mail($to, '=?UTF-8?B?' . base64_encode($subject) . '?=', $html, $headers) : false;
    return [$ok, $ok ? '' : 'mail() failed'];
}
/** Generic WhatsApp gateway: POST JSON {to, text} (Bearer token). Works with most WhatsApp API providers via their webhook/endpoint. */
function send_wa_api(string $phone, string $text): array {
    $w = settings()['wa'] ?? []; $url = (string)($w['url'] ?? '');
    if (!preg_match('~^https://~', $url) || !function_exists('curl_init')) return [false, 'no gateway'];
    $ch = curl_init($url);
    curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 8,
        CURLOPT_HTTPHEADER => array_filter(['Content-Type: application/json', !empty($w['token']) ? 'Authorization: Bearer ' . $w['token'] : '']),
        CURLOPT_POSTFIELDS => json_encode(['to' => wa_number($phone), 'text' => $text, 'from' => $w['from'] ?? ''], JSON_UNESCAPED_UNICODE)]);
    $res = curl_exec($ch); $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE); curl_close($ch);
    return [$code >= 200 && $code < 300, $code ? 'HTTP ' . $code : 'no response'];
}
/** Staff alert email for every new order / booking (to the branch email, else the main notify email). */
function staff_alert(string $subject, string $body, ?array $branch): void {
    $s = settings(); if (empty($s['mail']['enabled'])) return;
    $to = valid_email((string)($branch['email'] ?? '')) ? $branch['email'] : ($s['mail']['notify'] ?? '');
    if (valid_email((string)$to)) send_mail((string)$to, $subject, $body, 'ar');
}

/* ================= reminders (run lazily on site/dashboard visits) ================= */
function reminders_tick(): void {
    $stamp = ZZ_STORAGE . '/.remind'; if (is_file($stamp) && time() - (int)filemtime($stamp) < 300) return; @touch($stamp);
    $now = time(); $send = [];
    zz_tx('reservations', function (&$all) use ($now, &$send) {
        foreach ($all as &$r) {
            if (!in_array($r['status'], ['confirmed', 'pending'], true) || !empty($r['reminded'])) continue;
            $at = strtotime($r['date'] . ' ' . $r['time']); if (!$at) continue;
            $h = (float)(settings()['reminderHours'] ?? 3);
            if ($at - $now <= $h * 3600 && $at > $now) { $r['reminded'] = now_iso(); $send[] = $r; }
        }
    });
    foreach ($send as $r) notify(empty($r['orderId']) ? 'res_reminder_preorder' : 'res_reminder', res_vars($r), ['phone' => $r['phone'], 'email' => $r['email'] ?? '', 'lang' => $r['lang'] ?? 'ar', 'name' => $r['name']], ['res' => $r['id']]);
}
function log_event(string $who, string $what): void {
    zz_tx('log', function (&$d) use ($who, $what) { array_unshift($d, ['at' => now_iso(), 'who' => $who, 'what' => $what]); if (count($d) > 2000) $d = array_slice($d, 0, 2000); });
}

/** 2026-12-23: replace the whole menu with the restaurant's new Excel (data/menu-v3.json), once. */
function tb_menu_migrate(): void {
    $meta = zz_load('meta');
    if ((int)($meta['tbmenu'] ?? 0) >= 3) return;
    $m = json_decode((string)@file_get_contents(ZZ_ROOT . '/data/menu-v3.json'), true);
    if (empty($m['items']) || empty($m['categories'])) return;
    zz_save('categories', $m['categories']);
    zz_save('items', $m['items']);
    $meta = zz_load('meta'); $meta['tbmenu'] = 3; $meta['tbimg'] = max(2, (int)($meta['tbimg'] ?? 0)); zz_save('meta', $meta);
}
/** Fill photos for menu items that had none (new photos ship in data/menu-v3.json). Bump TB_MENU_IMG when adding more. */

function tb_menu_img_migrate(): void {
    $meta = zz_load('meta');
    if ((int)($meta['tbmenuimg'] ?? 0) >= 6) return;
    $m = json_decode((string)@file_get_contents(ZZ_ROOT . '/data/menu-v3.json'), true);
    $map = []; foreach (($m['items'] ?? []) as $x) if (!empty($x['image'])) $map[$x['id']] = $x['image'];
    $items = zz_load('items');
    foreach ($items as &$it) if (empty($it['image']) && isset($map[$it['id']])) $it['image'] = $map[$it['id']];
    unset($it); zz_save('items', $items);
    $meta = zz_load('meta'); $meta['tbmenuimg'] = 6; zz_save('meta', $meta);
}
