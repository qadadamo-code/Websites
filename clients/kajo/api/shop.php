<?php
// Public website API: catalogue + place order (prices always taken from the catalogue) + order tracking.
declare(strict_types=1);
require_once __DIR__ . '/../inc/logic.php';

$a = $_GET['a'] ?? '';

/** Price a website cart on the server: weights from the product presets, options/notes per line, tiers, best offer or coupon, free delivery. */
function shop_quote(array $items, string $coupon, string $fulfil): array
{
    $raw = [];
    foreach (array_slice($items, 0, 40) as $it) {
        $p = product((int)($it['id'] ?? 0));
        if (!$p || !(int)$p['active'] || !(int)$p['online'] || $p['kind'] === 'raw') continue;
        $n = max(1, min(50, (int)($it['n'] ?? 1)));
        $extra = trim(mb_substr(implode(' · ', array_filter([(string)($it['o'] ?? ''), (string)($it['note'] ?? '')])), 0, 100));
        if ($p['unit'] === 'kg') {
            $g = (int)($it['g'] ?? 0);
            $allowed = json_decode($p['presets'] ?: '[]', true) ?: [100, 250, 500, 1000];
            if (!in_array($g, $allowed, true)) continue;
            $raw[] = ['product_id' => (int)$p['id'], 'qty' => round($g * $n / 1000, 3), 'note' => trim($n . ' × ' . ($g >= 1000 ? ($g / 1000) . ' كجم' : $g . ' جم') . ($extra ? ' · ' . $extra : ''))];
        } else {
            $raw[] = ['product_id' => (int)$p['id'], 'qty' => $n, 'note' => $extra];
        }
    }
    $lines = build_lines($raw, false);
    $sub = array_sum(array_column($lines, 'total'));
    $of = apply_offers($lines, 'online', $coupon);
    $fee = $fulfil === 'delivery' && !$of['free_delivery'] ? (int)setting('delivery_fee', 0) : 0;
    return ['lines' => $lines, 'sub' => $sub, 'discount' => $of['discount'], 'offer_id' => $of['offer'] ? (int)$of['offer']['id'] : null,
        'offer' => $of['offer'] ? ['name' => $of['offer']['name_ar'], 'name_en' => $of['offer']['name_en']] : null,
        'coupon' => $of['offer'] && (string)$of['offer']['code'] !== '' ? strtoupper((string)$of['offer']['code']) : '', 'coupon_error' => $of['coupon_error'],
        'free_delivery' => $of['free_delivery'], 'fee' => $fee, 'total' => $sub - $of['discount'] + $fee,
        'saved' => array_sum(array_column($lines, 'discount')) + $of['discount']];
}

try {
    if ($a === 'quote' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        $in = json_decode((string)file_get_contents('php://input'), true) ?: [];
        if (!rate_limit('quote:' . ($_SERVER['REMOTE_ADDR'] ?? ''), 120, 600)) json_out(['ok' => false, 'error' => 'rate'], 429);
        $q = shop_quote((array)($in['items'] ?? []), (string)($in['coupon'] ?? ''), ($in['fulfil'] ?? '') === 'delivery' ? 'delivery' : 'pickup');
        unset($q['lines'], $q['offer_id']);
        json_out(['ok' => true] + $q);
    }

    if ($a === 'catalogue') json_out(['ok' => true] + catalogue(false));

    if ($a === 'track') {
        $o = q1('SELECT id, code, status, total, delivery_fee, fulfil, pay_method, created_at, updated_at, customer_name FROM orders WHERE code=? AND track_key=?', [(string)($_GET['c'] ?? ''), (string)($_GET['k'] ?? '')]);
        if (!$o) json_out(['ok' => false, 'error' => 'not found'], 404);
        $o['lines'] = qall('SELECT name, unit, qty, total FROM order_lines WHERE order_id=?', [$o['id']]);
        unset($o['id']);
        json_out(['ok' => true, 'order' => $o]);
    }

    if ($a === 'order' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        if (!setting('online_open', true)) json_out(['ok' => false, 'error' => 'closed'], 409);
        $ip = $_SERVER['REMOTE_ADDR'] ?? '';
        if (!rate_limit('shop:' . $ip, 6, 600)) json_out(['ok' => false, 'error' => 'rate'], 429);
        if (!empty($_POST['website'])) json_out(['ok' => true, 'code' => 'W0000', 'k' => '']); // honeypot

        $name = trim(mb_substr((string)($_POST['name'] ?? ''), 0, 60));
        $phone = preg_replace('/\D+/', '', (string)($_POST['phone'] ?? ''));
        $fulfil = ($_POST['fulfil'] ?? '') === 'delivery' ? 'delivery' : 'pickup';
        $address = trim(mb_substr((string)($_POST['address'] ?? ''), 0, 300));
        $method = (string)($_POST['pay'] ?? 'cash');
        if (!in_array($method, ['cash', 'instapay', 'vfcash'], true)) $method = 'cash';
        if ($name === '' || !preg_match('/^(01\d{9}|20\d{10}|\d{8,15})$/', $phone)) json_out(['ok' => false, 'error' => 'contact'], 422);
        if ($fulfil === 'delivery' && mb_strlen($address) < 6) json_out(['ok' => false, 'error' => 'address'], 422);

        $q = shop_quote(json_decode((string)($_POST['items'] ?? '[]'), true) ?: [], (string)($_POST['coupon'] ?? ''), $fulfil);
        $lines = $q['lines'];
        if (!$lines) json_out(['ok' => false, 'error' => 'empty'], 422);
        $sub = $q['sub'];
        if ($sub < (int)setting('online_min', 0)) json_out(['ok' => false, 'error' => 'min', 'min' => (int)setting('online_min', 0)], 422);
        $fee = $q['fee'];
        $disc = $q['discount'];

        $proof = null;
        if ($method !== 'cash' && !empty($_FILES['proof']['tmp_name']) && is_uploaded_file($_FILES['proof']['tmp_name'])) {
            $info = @getimagesize($_FILES['proof']['tmp_name']);
            $ext = [IMAGETYPE_JPEG => 'jpg', IMAGETYPE_PNG => 'png', IMAGETYPE_WEBP => 'webp'][$info[2] ?? 0] ?? null;
            if ($ext && $_FILES['proof']['size'] <= 6 * 1024 * 1024) {
                $dir = KJ_STORAGE . '/proofs';
                if (!is_dir($dir)) @mkdir($dir, 0775, true);
                $proof = date('Ymd-His') . '-' . bin2hex(random_bytes(5)) . '.' . $ext;
                if (!move_uploaded_file($_FILES['proof']['tmp_name'], "$dir/$proof")) $proof = null;
            }
        }

        $pdo = db();
        $pdo->beginTransaction();
        $cid = upsert_customer($name, $phone);
        if ($cid && $fulfil === 'delivery') q('UPDATE customers SET address=? WHERE id=?', [$address, $cid]);
        $code = next_online_code();
        $key = bin2hex(random_bytes(8));
        $oid = insert('orders', [
            'uuid' => uuid4(), 'code' => $code, 'source' => 'online', 'status' => 'pending', 'customer_id' => $cid, 'customer_name' => $name, 'customer_phone' => $phone,
            'subtotal' => $sub, 'discount' => $disc, 'delivery_fee' => $fee, 'total' => $sub - $disc + $fee, 'offer_id' => $q['offer_id'], 'coupon' => $q['coupon'] ?: null, 'fulfil' => $fulfil, 'address' => $fulfil === 'delivery' ? $address : null,
            'note' => trim(mb_substr((string)($_POST['note'] ?? ''), 0, 300)), 'pay_method' => $method, 'pay_proof' => $proof, 'track_key' => $key,
            'created_at' => now(), 'updated_at' => now(),
        ]);
        foreach ($lines as $l) insert('order_lines', $l + ['order_id' => $oid]);
        $pdo->commit();
        audit('online.new', 'order', $oid, ['total' => $sub - $disc + $fee]);
        json_out(['ok' => true, 'code' => $code, 'k' => $key, 'total' => $sub - $disc + $fee]);
    }
    json_out(['ok' => false, 'error' => 'unknown'], 400);
} catch (Throwable $e) {
    if (db()->inTransaction()) db()->rollBack();
    json_out(['ok' => false, 'error' => 'server'], 500);
}
