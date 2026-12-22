<?php
/** Tasty Bites public API: menu, quotes, orders, bookings, tracking, loyalty, table QR (waiter calls). */
require dirname(__DIR__) . '/inc/actions.php';
reminders_tick();
$a = (string)($_GET['a'] ?? '');
$post = ($_SERVER['REQUEST_METHOD'] ?? '') === 'POST';
$in = $post ? read_json_body() : $_GET;
$lang = ($in['lang'] ?? 'ar') === 'en' ? 'en' : 'ar';

require __DIR__ . '/site3.php';

switch ($a) {
case 'quote':
    if (!$post) json_out(['ok' => false], 405);
    if (!rate_ok('quote', 120, 600)) json_out(['ok' => false, 'msg' => '…'], 429);
    $P = price_cart($in);
    json_out(['ok' => true, 'subtotal' => $P['subtotal'], 'discounts' => $P['discounts'], 'service' => $P['service'], 'servicePct' => $P['servicePct'], 'vat' => $P['vat'], 'vatPct' => $P['vatPct'],
        'delivery' => $P['delivery'], 'total' => $P['total'], 'gift' => $P['gift'], 'giftUsed' => $P['giftUsed'], 'giftMsg' => $P['giftMsg'] ? t2($P['giftMsg'] === 'used' ? ['رصيد الكارت خلص', 'No balance left on this card'] : ['كارت الهدية غير صحيح', 'Invalid gift card'], $lang) : '', 'due' => $P['due'],
        'zone' => $P['zone'] ? ['id' => $P['zone']['id'], 'eta' => (int)$P['zone']['eta'], 'min' => (float)$P['zone']['min']] : null, 'coupon' => $P['coupon'], 'couponMsg' => $P['couponMsg'] ? t2($P['couponMsg']['msg'], $lang) : '', 'couponOk' => (bool)$P['coupon'],
        'unavailable' => $P['unavailable'], 'loyalty' => !empty($in['phone']) && strlen(norm_phone((string)$in['phone'])) >= 10 ? (function ($s) { $s['name'] = ''; return $s; })(loyalty_summary((string)$in['phone'])) : null]);

case 'order':
    if (!$post) json_out(['ok' => false], 405);
    $isTable = !empty($in['tableCode']);
    if (!rate_ok($isTable ? 'order_t' : 'order', $isTable ? 60 : 12, 600)) json_out(['ok' => false, 'msg' => t2(['طلبات كتير، جرّب بعد شوية', 'Too many orders, try again shortly'], $lang)], 429);
    if (!empty($in['website'])) json_out(['ok' => true]);
    $r = create_order($in);
    if (!$r['ok']) json_out($r, 422);
    $o = $r['order'];
    json_out(['ok' => true, 'no' => $o['no'], 'track' => $o['track'], 'total' => $o['total'], 'due' => $o['due'], 'eta' => $o['eta'], 'when' => $o['when'], 'payStatus' => $o['payStatus'], 'wa' => wa_link((string)(branch($o['branch'])['whatsapp'] ?? '') ?: (settings()['whatsapp'] ?? ''),
        ($lang === 'en' ? "Hello Tasty Bites, this is my order #{$o['no']}\n" : "أهلاً Tasty Bites، ده طلبي رقم #{$o['no']}\n") . site_url() . 'track.php?k=' . $o['track'])]);

case 'reserve':
    if (!$post) json_out(['ok' => false], 405);
    if (!rate_ok('reserve', 8, 600)) json_out(['ok' => false, 'msg' => t2(['محاولات كتير، جرّب بعد شوية', 'Too many attempts'], $lang)], 429);
    if (!empty($in['website'])) json_out(['ok' => true]);
    unset($in["_staff"]); $r = create_reservation($in);
    if (!$r['ok']) json_out($r, empty($r['full']) ? 422 : 409);
    $x = $r['res'];
    json_out(['ok' => true, 'code' => $x['code'], 'status' => $x['status'], 'track' => $x['track'], 'deposit' => $x['deposit'], 'pay' => pay_info(), 'preorder' => 'preorder.php?k=' . $x['track'], 'manage' => 'reservation.php?k=' . $x['track']]);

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
    foreach (zz_load('calls') as $c) if ($c['tableId'] === $t['id'] && strtotime($c['at']) > time() - 2 * 3600 && ($c['status'] !== 'done' || strtotime($c['doneAt'] ?? $c['at']) > time() - 600))
        $calls[] = ['id' => $c['id'], 'kind' => $c['kind'], 'status' => $c['status'], 'at' => $c['at'], 'ackAt' => $c['ackAt'] ?? '', 'doneAt' => $c['doneAt'] ?? '', 'by' => preg_replace('/\s*\(.*$/', '', (string)($c['by'] ?? '')), 'note' => $c['note'] ?? ''];
    header('Cache-Control: no-store');
    json_out(['ok' => true, 'table' => ['name' => $t['name'], 'zone' => $t['zone'] ?? '', 'seats' => $t['seats'] ?? 4], 'branch' => ['id' => $b['id'], 'nameAr' => $b['nameAr'], 'nameEn' => $b['nameEn']],
        'ordering' => !empty(settings()['tableOrdering']), 'orders' => $orders, 'calls' => $calls, 'kinds' => cfg('tablePage')['kinds'] ?? ['waiter', 'water', 'napkins', 'bill', 'clean', 'other']]);

case 'call':
    if (!$post) json_out(['ok' => false], 405);
    if (!rate_ok('call', 20, 600)) json_out(['ok' => false, 'msg' => t2(['استنى شوية، الويتر جاي', 'Your waiter is on the way'], $lang)], 429);
    $t = table_by_code((string)($in['tableCode'] ?? ''));
    if (!$t) json_out(['ok' => false, 'msg' => t2(['كود الترابيزة غير صحيح', 'Invalid table code'], $lang)], 422);
    $kind = in_array($in['kind'] ?? '', ['waiter', 'bill', 'water', 'napkins', 'clean', 'cutlery', 'other'], true) ? $in['kind'] : 'waiter';
    $dup = false;
    foreach (zz_load('calls') as $c) if ($c['tableId'] === $t['id'] && $c['kind'] === $kind && $c['status'] !== 'done' && strtotime($c['at']) > time() - 900) $dup = true;
    if (!$dup) zz_tx('calls', function (&$d) use ($t, $kind, $in) {
        array_unshift($d, ['id' => zz_id('w'), 'at' => now_iso(), 'branch' => $t['branch'], 'table' => $t['name'], 'tableId' => $t['id'], 'kind' => $kind,
            'note' => clean($in['note'] ?? '', 160), 'pay' => in_array($in['pay'] ?? '', ['cash', 'card', 'instapay'], true) ? $in['pay'] : '', 'status' => 'open', 'seen' => false]);
        if (count($d) > 3000) $d = array_slice($d, 0, 3000);
    });
    json_out(['ok' => true, 'dup' => $dup]);

case 'call.cancel':
    if (!$post) json_out(['ok' => false], 405);
    $t = table_by_code((string)($in['tableCode'] ?? '')); if (!$t) json_out(['ok' => false], 422);
    $cid = (string)($in['id'] ?? '');
    zz_tx('calls', function (&$d) use ($t, $cid) { foreach ($d as &$c) if ($c['id'] === $cid && $c['tableId'] === $t['id'] && $c['status'] === 'open') { $c['status'] = 'done'; $c['doneAt'] = now_iso(); $c['by'] = 'customer'; } });
    json_out(['ok' => true]);

case 'res':
    $k = preg_replace('/[^a-f0-9]/', '', (string)($in['k'] ?? ''));
    foreach (zz_load('reservations') as $r) if ($k !== '' && hash_equals((string)$r['track'], $k)) {
        $b = branch($r['branch']); $o = $r['orderId'] ? find_order($r['orderId']) : null;
        json_out(['ok' => true, 'res' => ['code' => $r['code'], 'name' => $r['name'], 'date' => $r['date'], 'time' => $r['time'], 'guests' => $r['guests'], 'status' => $r['status'], 'table' => $r['table'],
            'occasion' => $r['occasion'], 'branch' => ['id' => $b['id'], 'nameAr' => $b['nameAr'], 'nameEn' => $b['nameEn'], 'phone' => $b['phone'] ?? '', 'map' => $b['map'] ?? ''],
            'deposit' => $r['deposit'] ?? null, 'extras' => $r['extras'] ?? [], 'pay' => pay_info(),
            'order' => $o ? ['no' => $o['no'], 'track' => $o['track'], 'total' => $o['total'], 'status' => $o['status']] : null]]);
    }
    json_out(['ok' => false, 'msg' => t2(['الحجز غير موجود', 'Booking not found'], $lang)], 404);

case 'rescancel':
    if (!$post) json_out(['ok' => false], 405);
    $k = preg_replace('/[^a-f0-9]/', '', (string)($in['k'] ?? '')); $done = null;
    zz_tx('reservations', function (&$d) use ($k, &$done) {
        foreach ($d as &$r) if ($k !== '' && hash_equals((string)$r['track'], $k) && in_array($r['status'], ['pending', 'confirmed', 'awaiting_deposit', 'waitlist'], true)) {
            $r['status'] = 'cancelled'; $r['history'][] = ['s' => 'cancelled', 'at' => now_iso(), 'by' => 'customer']; $r['seen'] = false; $done = $r;
        }
    });
    if (!$done) json_out(['ok' => false, 'msg' => t2(['مينفعش نلغي الحجز ده أونلاين، كلمنا', 'This booking cannot be cancelled online, please call us'], $lang)], 422);
    notify('res_cancelled', res_vars($done), ['phone' => $done['phone'], 'email' => $done['email'] ?? '', 'lang' => $done['lang'] ?? 'ar', 'name' => $done['name']], ['res' => $done['id']]);
    json_out(['ok' => true]);
}
json_out(['ok' => false, 'msg' => 'unknown action'], 400);
