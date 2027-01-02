<?php
// Public website API: catalogue, server-side cart pricing (promos, coupon, points, stock), place order, tracking.
declare(strict_types=1);
require_once __DIR__ . '/../inc/logic.php';
require_once __DIR__ . '/../inc/member.php';

$a = $_GET['a'] ?? '';

/**
 * Price a website cart on the server. Items:
 *   product: {id, g (kg products: preset grams), n, o (options text), note}
 *   saved/house recipe: {r: recipe_id, g, n}
 *   custom blend (not saved): {blend: {name, parts:[{id,pct}], roast, grind, extras:[]}, g, n}
 */
function shop_quote(array $items, string $coupon, string $fulfil, int $points = 0): array
{
    $m = member();
    $rc = recipe_cfg();
    $raw = [];
    foreach (array_slice($items, 0, 40) as $it) {
        $n = max(1, min(50, (int)($it['n'] ?? 1)));
        $g = (int)($it['g'] ?? 0);
        if (!empty($it['r']) || !empty($it['blend'])) {
            if (!$rc['enabled'] || !in_array($g, array_map('intval', $rc['sizes']), true)) continue;
            if (!empty($it['r'])) {
                $r = q1('SELECT * FROM recipes WHERE id=? AND active=1', [(int)$it['r']]);
                if (!$r || ($r['customer_id'] && (!$m || (int)$r['customer_id'] !== (int)$m['id'])) || (!$r['customer_id'] && !(int)$r['public'])) continue;
            } else {
                if (!$rc['online_builder']) continue;
                $b = (array)$it['blend'];
                try { $parts = recipe_parts((array)($b['parts'] ?? [])); } catch (Throwable $e) { continue; }
                $r = ['id' => 0, 'customer_id' => null, 'name' => trim(mb_substr((string)($b['name'] ?? ''), 0, 40)) ?: 'خلطتي', 'parts' => json_encode($parts),
                    'roast' => in_array($b['roast'] ?? '', $rc['roasts'], true) ? $b['roast'] : '', 'grind' => in_array($b['grind'] ?? '', $rc['grinds'], true) ? $b['grind'] : '',
                    'extras' => json_encode(array_values(array_intersect((array)($b['extras'] ?? []), array_column($rc['extras'], 'name'))), JSON_UNESCAPED_UNICODE), 'default_g' => $g, 'note' => '', 'public' => 0, 'times' => 0, 'image' => ''];
            }
            $line = recipe_line($r, $g, $n);
            if (!$line['recipe_id']) $line['recipe_id'] = null;
            $raw[] = $line + ['extras' => json_decode($r['extras'] ?: '[]', true) ?: []];
            continue;
        }
        $p = product((int)($it['id'] ?? 0));
        if (!$p || !(int)$p['active'] || !(int)$p['online'] || $p['kind'] === 'raw') continue;
        $extra = trim(mb_substr(implode(' · ', array_filter([(string)($it['o'] ?? ''), (string)($it['note'] ?? '')])), 0, 100));
        if ($p['unit'] === 'kg') {
            $allowed = json_decode($p['presets'] ?: '[]', true) ?: [100, 250, 500, 1000];
            if (!in_array($g, $allowed, true)) continue;
            $raw[] = ['product_id' => (int)$p['id'], 'qty' => round($g * $n / 1000, 3), 'note' => trim($n . ' × ' . ($g >= 1000 ? ($g / 1000) . ' كجم' : $g . ' جم') . ($extra ? ' · ' . $extra : ''))];
        } else {
            $raw[] = ['product_id' => (int)$p['id'], 'qty' => $n, 'note' => $extra];
        }
    }
    $lines = build_lines($raw, false);

    // stock check (website never oversells unless the shop allows it)
    $av = availability('online');
    $need = [];
    foreach ($lines as $l) foreach (line_parts($l) as [$pid, $q]) $need[$pid] = ($need[$pid] ?? 0) + $q;
    $short = [];
    foreach ($need as $pid => $q) {
        $a = $av[$pid] ?? null;
        if (!$a || $a['qty'] === null || (string)setting('stock_online', 'soldout') === 'allow' || (product($pid)['avail'] ?? '') === 'allow') continue;
        if ($q > max(0, $a['qty']) + 1e-6) $short[] = ['id' => $pid, 'name' => product($pid)['name_ar'], 'name_en' => product($pid)['name_en'], 'have' => max(0, (float)$a['qty']), 'unit' => product($pid)['unit']];
    }

    $sub = array_sum(array_column($lines, 'total'));
    $pc = price_cart($lines, 'online', $coupon, $m);
    $disc = $pc['promo_discount'] + $pc['discount'];
    $fee = $fulfil === 'delivery' && !$pc['free_delivery'] ? (int)setting('delivery_fee', 0) : 0;
    $payable = max(0, $sub - $disc);
    $cap = $m ? redeem_cap($m, $payable) : 0;
    $use = min(max(0, $points), $cap);
    $pv = $use * (int)loyalty_cfg()['point_value'];
    $earn = $m ? points_for($m, $payable - $pv, 'online') : points_for(['total_spent' => 0], $payable - $pv, 'online');
    return ['lines' => $lines, 'sub' => $sub, 'promos' => $pc['promos'], 'promo_discount' => $pc['promo_discount'], 'discount' => $disc,
        'offer_id' => $pc['offer'] ? (int)$pc['offer']['id'] : null,
        'offer' => $pc['offer'] ? ['name' => $pc['offer']['name_ar'], 'name_en' => $pc['offer']['name_en'], 'amount' => $pc['discount']] : null,
        'coupon' => $pc['offer'] && (string)$pc['offer']['code'] !== '' ? strtoupper((string)$pc['offer']['code']) : '', 'coupon_error' => $pc['coupon_error'],
        'free_delivery' => $pc['free_delivery'], 'fee' => $fee, 'points_cap' => $cap, 'points' => $use, 'points_value' => $pv, 'earn' => $earn,
        'total' => $payable - $pv + $fee, 'saved' => array_sum(array_column($lines, 'discount')) + $disc + $pv, 'short' => $short];
}

try {
    if ($a === 'quote' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        $in = json_decode((string)file_get_contents('php://input'), true) ?: [];
        if (!rate_limit('quote:' . ($_SERVER['REMOTE_ADDR'] ?? ''), 180, 600)) json_out(['ok' => false, 'error' => 'rate'], 429);
        $q = shop_quote((array)($in['items'] ?? []), (string)($in['coupon'] ?? ''), ($in['fulfil'] ?? '') === 'delivery' ? 'delivery' : 'pickup', (int)($in['points'] ?? 0));
        $q['lines'] = array_map(fn($l) => ['name' => $l['name'], 'qty' => $l['qty'], 'total' => $l['total'], 'discount' => $l['discount'], 'price' => $l['price']], $q['lines']);
        unset($q['offer_id']);
        json_out(['ok' => true] + $q);
    }

    if ($a === 'catalogue') json_out(['ok' => true] + catalogue(false));

    if ($a === 'video_view' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        if (rate_limit('vv:' . ($_SERVER['REMOTE_ADDR'] ?? ''), 60, 600)) q('UPDATE videos SET views=views+1 WHERE id=?', [(int)($_GET['id'] ?? 0)]);
        json_out(['ok' => true]);
    }

    if ($a === 'track') {
        $o = q1('SELECT id, code, status, total, delivery_fee, discount, points_used, points_value, points_earned, fulfil, pay_method, created_at, updated_at, customer_name, driver_id, dlv_status FROM orders WHERE code=? AND track_key=?', [(string)($_GET['c'] ?? ''), (string)($_GET['k'] ?? '')]);
        if (!$o) json_out(['ok' => false, 'error' => 'not found'], 404);
        $o['lines'] = qall('SELECT name, unit, qty, total, note FROM order_lines WHERE order_id=?', [$o['id']]);
        $o['driver'] = null;
        // While the order is out, the customer sees the driver's first name and last known spot (if the shop allows it).
        if ($o['driver_id'] && $o['dlv_status'] === 'picked' && (setting('delivery', [])['show_driver'] ?? true)) {
            $d = q1('SELECT name, phone, last_lat, last_lng, last_seen FROM employees WHERE id=?', [(int)$o['driver_id']]);
            if ($d) $o['driver'] = ['name' => explode(' ', trim((string)$d['name']))[0], 'phone' => (setting('delivery', [])['show_driver_phone'] ?? false) ? $d['phone'] : null,
                'lat' => $d['last_seen'] && strtotime($d['last_seen']) > time() - 600 ? (float)$d['last_lat'] : null, 'lng' => $d['last_seen'] && strtotime($d['last_seen']) > time() - 600 ? (float)$d['last_lng'] : null];
            if (!KJ_LIVE_TRACKING && isset($o['driver'])) { $o['driver']['lat'] = null; $o['driver']['lng'] = null; }
        }
        unset($o['id'], $o['driver_id']);
        json_out(['ok' => true, 'order' => $o]);
    }

    if ($a === 'order' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        if (!setting('online_open', true)) json_out(['ok' => false, 'error' => 'closed'], 409);
        $ip = $_SERVER['REMOTE_ADDR'] ?? '';
        if (!rate_limit('shop:' . $ip, 8, 600)) json_out(['ok' => false, 'error' => 'rate'], 429);
        if (!empty($_POST['website'])) json_out(['ok' => true, 'code' => 'W0000', 'k' => '']); // honeypot
        // Idempotency: the same checkout key (double tap / retry) returns the order already created, never a second one.
        $idem = preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/', (string)($_POST['idem'] ?? '')) ? (string)$_POST['idem'] : '';
        if ($idem && ($dup = q1("SELECT code, track_key, total FROM orders WHERE uuid=? AND source='online'", [$idem]))) json_out(['ok' => true, 'code' => $dup['code'], 'k' => $dup['track_key'], 'total' => (int)$dup['total'], 'earn' => 0, 'dup' => true]);
        $m = member();

        $name = trim(mb_substr((string)($_POST['name'] ?? ''), 0, 60));
        $phone = norm_phone((string)($_POST['phone'] ?? ''));
        if ($m) { $phone = $m['phone']; $name = $name ?: (string)$m['name']; }
        $fulfil = ($_POST['fulfil'] ?? '') === 'delivery' ? 'delivery' : 'pickup';
        if ($fulfil === 'pickup' && !kj_pickup_ready()) json_out(['ok' => false, 'error' => 'pickup_off'], 422);
        $address = trim(mb_substr((string)($_POST['address'] ?? ''), 0, 300));
        $addrId = null; $lat = null; $lng = null;
        if ($fulfil === 'delivery' && $m && (int)($_POST['address_id'] ?? 0)) {
            $ad = q1('SELECT * FROM customer_addresses WHERE id=? AND customer_id=?', [(int)$_POST['address_id'], $m['id']]);
            if ($ad) { $addrId = (int)$ad['id']; $address = address_text($ad); $lat = $ad['lat']; $lng = $ad['lng']; }
        }
        if ($fulfil === 'delivery' && !$addrId && is_numeric($_POST['lat'] ?? null) && is_numeric($_POST['lng'] ?? null)) { $lat = (float)$_POST['lat']; $lng = (float)$_POST['lng']; }
        $method = (string)($_POST['pay'] ?? 'cash');
        if (!in_array($method, ['cash', 'instapay', 'vfcash'], true)) $method = 'cash';
        if ($name === '') json_out(['ok' => false, 'error' => 'contact'], 422);
        if (!$m && !valid_mobile($phone)) json_out(['ok' => false, 'error' => 'phone'], 422);
        if ($fulfil === 'delivery' && mb_strlen($address) < 6 && $lat === null) json_out(['ok' => false, 'error' => 'address'], 422);

        $q = shop_quote(json_decode((string)($_POST['items'] ?? '[]'), true) ?: [], (string)($_POST['coupon'] ?? ''), $fulfil, $m ? (int)($_POST['points'] ?? 0) : 0);
        $lines = $q['lines'];
        if (!$lines) json_out(['ok' => false, 'error' => 'empty'], 422);
        if ($q['short']) json_out(['ok' => false, 'error' => 'stock', 'short' => $q['short']], 409);
        if ($q['sub'] < (int)setting('online_min', 0)) json_out(['ok' => false, 'error' => 'min', 'min' => (int)setting('online_min', 0)], 422);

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
        // Take SQLite's write lock first, then re-check stock inside the transaction: two orders racing for the last kilo
        // are serialised, so the second one sees the first one's reservation and gets «stock» instead of overselling.
        q("INSERT INTO kv(key,value) VALUES('lock:shop_order',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", [now()]);
        $q = shop_quote(json_decode((string)($_POST['items'] ?? '[]'), true) ?: [], (string)($_POST['coupon'] ?? ''), $fulfil, $m ? (int)($_POST['points'] ?? 0) : 0);
        $lines = $q['lines'];
        if ($q['short']) { $pdo->rollBack(); json_out(['ok' => false, 'error' => 'stock', 'short' => $q['short']], 409); }
        // Guest: the order is linked to the customer with that number, but their saved profile/address is never changed
        // (the address stays on the order only). Only a signed-in member can update their own profile.
        $cid = $m ? (int)$m['id'] : upsert_customer($name, $phone, 'online', false);
        if ($m && $fulfil === 'delivery' && !$addrId && $address !== '') {
            q('UPDATE customers SET address=? WHERE id=?', [$address, $cid]);
            if (!empty($_POST['save_address'])) $addrId = address_save($cid, ['label' => 'العنوان', 'street' => $address, 'lat' => $lat, 'lng' => $lng]);
        }
        $code = next_online_code();
        $key = bin2hex(random_bytes(8));
        $total = $q['total'];
        $oid = insert('orders', [
            'uuid' => $idem ?: uuid4(), 'code' => $code, 'source' => 'online', 'status' => 'pending', 'customer_id' => $cid, 'customer_name' => $name, 'customer_phone' => $phone,
            'subtotal' => $q['sub'], 'discount' => $q['discount'], 'delivery_fee' => $q['fee'], 'total' => $total, 'offer_id' => $q['offer_id'], 'coupon' => $q['coupon'] ?: null,
            'fulfil' => $fulfil, 'channel' => 'site', 'dlv_status' => $fulfil === 'delivery' ? 'new' : null, 'address' => $fulfil === 'delivery' ? $address : null, 'address_id' => $addrId, 'lat' => $lat, 'lng' => $lng, 'wh_id' => wh_for('online'),
            'promos' => $q['promos'] ? json_encode($q['promos'], JSON_UNESCAPED_UNICODE) : null,
            'note' => trim(mb_substr((string)($_POST['note'] ?? ''), 0, 300)), 'pay_method' => $method, 'pay_proof' => $proof, 'track_key' => $key,
            'created_at' => now(), 'updated_at' => now(),
        ]);
        foreach ($lines as $l) insert('order_lines', array_intersect_key($l, array_flip(['product_id', 'name', 'unit', 'qty', 'price', 'discount', 'total', 'note', 'recipe_id', 'parts'])) + ['order_id' => $oid]);
        if ($m && $q['points'] > 0) {
            [$used, $val] = loyalty_redeem($cid, $q['points'], $q['sub'] - $q['discount'], $oid);
            q('UPDATE orders SET points_used=?, points_value=?, total=? WHERE id=?', [$used, $val, $q['sub'] - $q['discount'] - $val + $q['fee'], $oid]);
            $total = $q['sub'] - $q['discount'] - $val + $q['fee'];
        }
        $pdo->commit();
        audit('online.new', 'order', $oid, ['total' => $total]);
        wa_order_event($oid, 'new');
        json_out(['ok' => true, 'code' => $code, 'k' => $key, 'total' => $total, 'earn' => $q['earn']]);
    }
    json_out(['ok' => false, 'error' => 'unknown'], 400);
} catch (Throwable $e) {
    if (db()->inTransaction()) db()->rollBack();
    error_log('kajo shop: ' . $e->getMessage());
    json_out(['ok' => false, 'error' => 'server'], 500);
}
