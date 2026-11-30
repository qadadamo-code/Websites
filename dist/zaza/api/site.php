<?php
/** Zaza public API: menu, quotes, orders, bookings, tracking, loyalty, table QR (waiter calls). */
require dirname(__DIR__) . '/inc/actions.php';
reminders_tick();
$a = (string)($_GET['a'] ?? '');
$post = ($_SERVER['REQUEST_METHOD'] ?? '') === 'POST';
$in = $post ? read_json_body() : $_GET;
$lang = ($in['lang'] ?? 'ar') === 'en' ? 'en' : 'ar';

switch ($a) {
case 'boot':
    $s = settings(); $l = loyalty_cfg();
    $coupons = [];
    foreach (zz_load('coupons') as $c) if (!empty($c['public']) && !empty($c['active']) && empty($c['phone']) && in_window($c['from'] ?? null, $c['to'] ?? null))
        $coupons[] = ['code' => $c['code'], 'type' => $c['type'], 'value' => (float)$c['value'], 'min' => (float)($c['min'] ?? 0), 'noteAr' => $c['noteAr'] ?? '', 'noteEn' => $c['noteEn'] ?? ''];
    json_out(['ok' => true, 'v' => ZZ_VERSION,
        'config' => ['whatsapp' => $s['whatsapp'] ?? '', 'hotline' => $s['hotline'] ?? '', 'email' => $s['email'] ?? '', 'instagram' => $s['instagram'] ?? '', 'facebook' => $s['facebook'] ?? '',
            'orders' => !empty($s['ordersEnabled']), 'reservations' => !empty($s['reservationsEnabled']), 'charges' => charges(), 'recommend' => array_values((array)($s['recommendIds'] ?? [])),
            'announceAr' => $s['announceAr'] ?? '', 'announceEn' => $s['announceEn'] ?? ''],
        'loyalty' => ['enabled' => (bool)$l['enabled'], 'welcome' => $l['welcome'], 'points' => $l['points'], 'tiers' => $l['tiers']],
        'coupons' => $coupons, 'branches' => public_branches(), 'menu' => public_menu((string)($in['branch'] ?? ''))]);

case 'quote':
    if (!$post) json_out(['ok' => false], 405);
    if (!rate_ok('quote', 120, 600)) json_out(['ok' => false, 'msg' => '…'], 429);
    $P = price_cart($in);
    json_out(['ok' => true, 'subtotal' => $P['subtotal'], 'discounts' => $P['discounts'], 'service' => $P['service'], 'servicePct' => $P['servicePct'], 'vat' => $P['vat'], 'vatPct' => $P['vatPct'],
        'delivery' => $P['delivery'], 'total' => $P['total'], 'coupon' => $P['coupon'], 'couponMsg' => $P['couponMsg'] ? t2($P['couponMsg']['msg'], $lang) : '', 'couponOk' => (bool)$P['coupon'],
        'unavailable' => $P['unavailable'], 'loyalty' => !empty($in['phone']) && strlen(norm_phone((string)$in['phone'])) >= 10 ? (function ($s) { $s['name'] = ''; return $s; })(loyalty_summary((string)$in['phone'])) : null]);

case 'order':
    if (!$post) json_out(['ok' => false], 405);
    $isTable = !empty($in['tableCode']);
    if (!rate_ok($isTable ? 'order_t' : 'order', $isTable ? 60 : 12, 600)) json_out(['ok' => false, 'msg' => t2(['طلبات كتير، جرّب بعد شوية', 'Too many orders, try again shortly'], $lang)], 429);
    if (!empty($in['website'])) json_out(['ok' => true]);
    $r = create_order($in);
    if (!$r['ok']) json_out($r, 422);
    $o = $r['order'];
    json_out(['ok' => true, 'no' => $o['no'], 'track' => $o['track'], 'total' => $o['total'], 'eta' => $o['eta'], 'wa' => wa_link((string)(branch($o['branch'])['whatsapp'] ?? '') ?: (settings()['whatsapp'] ?? ''),
        ($lang === 'en' ? "Hello Zaza, this is my order #{$o['no']}\n" : "أهلاً Zaza، ده طلبي رقم #{$o['no']}\n") . site_url() . 'track.php?k=' . $o['track'])]);

case 'reserve':
    if (!$post) json_out(['ok' => false], 405);
    if (!rate_ok('reserve', 8, 600)) json_out(['ok' => false, 'msg' => t2(['محاولات كتير، جرّب بعد شوية', 'Too many attempts'], $lang)], 429);
    if (!empty($in['website'])) json_out(['ok' => true]);
    $r = create_reservation($in);
    if (!$r['ok']) json_out($r, 422);
    $x = $r['res'];
    json_out(['ok' => true, 'code' => $x['code'], 'status' => $x['status'], 'track' => $x['track'], 'preorder' => 'preorder.php?k=' . $x['track'], 'manage' => 'reservation.php?k=' . $x['track']]);

case 'track':
    $o = order_by_track((string)($in['k'] ?? ''));
    if (!$o) json_out(['ok' => false, 'msg' => t2(['الطلب غير موجود', 'Order not found'], $lang)], 404);
    json_out(['ok' => true, 'order' => order_public($o)]);

case 'loyalty':
    if (!rate_ok('loyal', 30, 600)) json_out(['ok' => false, 'msg' => '…'], 429);
    $p = norm_phone((string)($in['phone'] ?? ''));
    if (strlen($p) < 10) json_out(['ok' => false, 'msg' => t2(['اكتب رقم موبايل صحيح', 'Enter a valid mobile number'], $lang)], 422);
    $sum = loyalty_summary($p);
    if ($sum['name'] !== '') $sum['name'] = mb_substr($sum['name'], 0, 1) . str_repeat('•', max(2, mb_strlen($sum['name']) - 1));
    json_out(['ok' => true] + $sum);

case 'table':
    $t = table_by_code((string)($in['t'] ?? ''));
    if (!$t) json_out(['ok' => false, 'msg' => t2(['الـ QR ده مش شغال، اطلب من الويتر', 'This QR is not active, please ask your waiter'], $lang)], 404);
    $b = branch($t['branch']);
    $orders = [];
    foreach (zz_load('orders') as $o) if (($o['tableId'] ?? '') === $t['id'] && substr($o['at'], 0, 10) === today() && !in_array($o['status'], ['cancelled'], true) && strtotime($o['at']) > time() - 6 * 3600)
        $orders[] = ['no' => $o['no'], 'track' => $o['track'], 'status' => $o['status'], 'statusAr' => status_label($o['status'], 'dinein', 'ar'), 'statusEn' => status_label($o['status'], 'dinein', 'en'), 'total' => $o['total']];
    $calls = [];
    foreach (zz_load('calls') as $c) if ($c['tableId'] === $t['id'] && $c['status'] !== 'done' && strtotime($c['at']) > time() - 3 * 3600) $calls[] = ['kind' => $c['kind'], 'status' => $c['status'], 'at' => $c['at']];
    json_out(['ok' => true, 'table' => ['name' => $t['name'], 'zone' => $t['zone'] ?? '', 'seats' => $t['seats'] ?? 4], 'branch' => ['id' => $b['id'], 'nameAr' => $b['nameAr'], 'nameEn' => $b['nameEn']],
        'ordering' => !empty(settings()['tableOrdering']), 'orders' => $orders, 'calls' => $calls]);

case 'call':
    if (!$post) json_out(['ok' => false], 405);
    if (!rate_ok('call', 20, 600)) json_out(['ok' => false, 'msg' => t2(['استنى شوية، الويتر جاي', 'Your waiter is on the way'], $lang)], 429);
    $t = table_by_code((string)($in['tableCode'] ?? ''));
    if (!$t) json_out(['ok' => false, 'msg' => t2(['كود الترابيزة غير صحيح', 'Invalid table code'], $lang)], 422);
    $kind = in_array($in['kind'] ?? '', ['waiter', 'bill', 'water', 'napkins', 'clean', 'other'], true) ? $in['kind'] : 'waiter';
    $dup = false;
    foreach (zz_load('calls') as $c) if ($c['tableId'] === $t['id'] && $c['kind'] === $kind && $c['status'] !== 'done' && strtotime($c['at']) > time() - 900) $dup = true;
    if (!$dup) zz_tx('calls', function (&$d) use ($t, $kind, $in) {
        array_unshift($d, ['id' => zz_id('w'), 'at' => now_iso(), 'branch' => $t['branch'], 'table' => $t['name'], 'tableId' => $t['id'], 'kind' => $kind,
            'note' => clean($in['note'] ?? '', 160), 'pay' => in_array($in['pay'] ?? '', ['cash', 'card', 'instapay'], true) ? $in['pay'] : '', 'status' => 'open', 'seen' => false]);
        if (count($d) > 3000) $d = array_slice($d, 0, 3000);
    });
    json_out(['ok' => true, 'dup' => $dup]);

case 'res':
    $k = preg_replace('/[^a-f0-9]/', '', (string)($in['k'] ?? ''));
    foreach (zz_load('reservations') as $r) if ($k !== '' && hash_equals((string)$r['track'], $k)) {
        $b = branch($r['branch']); $o = $r['orderId'] ? find_order($r['orderId']) : null;
        json_out(['ok' => true, 'res' => ['code' => $r['code'], 'name' => $r['name'], 'date' => $r['date'], 'time' => $r['time'], 'guests' => $r['guests'], 'status' => $r['status'], 'table' => $r['table'],
            'occasion' => $r['occasion'], 'branch' => ['id' => $b['id'], 'nameAr' => $b['nameAr'], 'nameEn' => $b['nameEn'], 'phone' => $b['phone'] ?? '', 'map' => $b['map'] ?? ''],
            'order' => $o ? ['no' => $o['no'], 'track' => $o['track'], 'total' => $o['total'], 'status' => $o['status']] : null]]);
    }
    json_out(['ok' => false, 'msg' => t2(['الحجز غير موجود', 'Booking not found'], $lang)], 404);

case 'rescancel':
    if (!$post) json_out(['ok' => false], 405);
    $k = preg_replace('/[^a-f0-9]/', '', (string)($in['k'] ?? '')); $done = null;
    zz_tx('reservations', function (&$d) use ($k, &$done) {
        foreach ($d as &$r) if ($k !== '' && hash_equals((string)$r['track'], $k) && in_array($r['status'], ['pending', 'confirmed'], true)) {
            $r['status'] = 'cancelled'; $r['history'][] = ['s' => 'cancelled', 'at' => now_iso(), 'by' => 'customer']; $r['seen'] = false; $done = $r;
        }
    });
    if (!$done) json_out(['ok' => false, 'msg' => t2(['مينفعش نلغي الحجز ده أونلاين، كلمنا', 'This booking cannot be cancelled online, please call us'], $lang)], 422);
    notify('res_cancelled', res_vars($done), ['phone' => $done['phone'], 'email' => $done['email'] ?? '', 'lang' => $done['lang'] ?? 'ar', 'name' => $done['name']], ['res' => $done['id']]);
    json_out(['ok' => true]);
}
json_out(['ok' => false, 'msg' => 'unknown action'], 400);
