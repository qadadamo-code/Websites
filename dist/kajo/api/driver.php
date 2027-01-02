<?php
// Driver phone API (driver/?t=TOKEN). Auth: the driver's personal token (X-Driver header), set from the delivery page.
declare(strict_types=1);
require_once __DIR__ . '/../inc/logic.php';

$d = driver_by_token((string)($_SERVER['HTTP_X_DRIVER'] ?? ($_GET['t'] ?? '')));
if (!$d) json_out(['ok' => false, 'error' => 'اللينك ده مش شغال. اطلب لينك جديد من الإدارة.'], 403);
$a = (string)($_GET['a'] ?? 'me');
$in = $_SERVER['REQUEST_METHOD'] === 'POST' ? json_in() : [];
$eid = (int)$d['id'];
$num = fn($v, $min, $max) => is_numeric($v) && (float)$v >= $min && (float)$v <= $max ? (float)$v : null;

try {
    if ($a === 'ping' && !KJ_LIVE_TRACKING) json_out(['ok' => true, 'off' => true]);
    if ($a === 'ping' && $in) {
        $lat = $num($in['lat'] ?? null, -90, 90); $lng = $num($in['lng'] ?? null, -180, 180);
        if ($lat === null || $lng === null) json_out(['ok' => false, 'error' => 'location'], 422);
        q('UPDATE employees SET last_lat=?, last_lng=?, last_seen=? WHERE id=?', [$lat, $lng, now(), $eid]);
        $last = (string)qv('SELECT at FROM driver_pings WHERE emp_id=? ORDER BY id DESC LIMIT 1', [$eid]);
        if (!$last || strtotime($last) < time() - 8) {
            $oid = (int)qv("SELECT id FROM orders WHERE driver_id=? AND dlv_status='picked' ORDER BY picked_at LIMIT 1", [$eid]) ?: null;
            insert('driver_pings', ['emp_id' => $eid, 'order_id' => $oid, 'lat' => $lat, 'lng' => $lng, 'acc' => $num($in['acc'] ?? null, 0, 100000), 'at' => now()]);
        }
        json_out(['ok' => true]);
    }
    if ($a === 'on' && $in) {
        q('UPDATE employees SET driver_on=? WHERE id=?', [!empty($in['on']) ? 1 : 0, $eid]);
        audit('driver.' . (!empty($in['on']) ? 'on' : 'off'), 'employee', $eid);
        $d['driver_on'] = !empty($in['on']) ? 1 : 0;
    }
    if ($a === 'status' && $in) {
        $oid = (int)($in['id'] ?? 0);
        $st = (string)($in['st'] ?? '');
        $o = q1('SELECT id, dlv_status FROM orders WHERE id=? AND driver_id=?', [$oid, $eid]);
        if (!$o) json_out(['ok' => false, 'error' => 'الطلب ده مش معاك'], 404);
        $flow = ['picked' => ['assigned'], 'delivered' => ['picked', 'assigned'], 'failed' => ['picked', 'assigned']];
        if (!isset($flow[$st]) || !in_array($o['dlv_status'], $flow[$st], true)) json_out(['ok' => false, 'error' => 'الحالة اتغيرت، حدّث الصفحة'], 409);
        dlv_set($oid, $st, ['emp' => $eid, 'lat' => $num($in['lat'] ?? null, -90, 90), 'lng' => $num($in['lng'] ?? null, -180, 180),
            'note' => trim(mb_substr((string)($in['note'] ?? ''), 0, 200)) . ' · ' . $d['name']]);
    }

    $orders = [];
    foreach (qall("SELECT * FROM orders WHERE driver_id=? AND dlv_status IN ('assigned','picked') ORDER BY CASE dlv_status WHEN 'picked' THEN 0 ELSE 1 END, assigned_at", [$eid]) as $o) {
        $due = $o['status'] === 'paid' ? (int)$o['cod'] : (int)$o['total'];
        $orders[] = ['id' => (int)$o['id'], 'code' => $o['code'], 'st' => $o['dlv_status'], 'name' => (string)$o['customer_name'], 'phone' => (string)$o['customer_phone'],
            'address' => (string)$o['address'], 'lat' => $o['lat'] !== null ? (float)$o['lat'] : null, 'lng' => $o['lng'] !== null ? (float)$o['lng'] : null,
            'note' => (string)$o['note'], 'due' => $due, 'total' => (int)$o['total'],
            'items' => array_map(fn($l) => $l['name'] . ' ' . qty_fmt((float)$l['qty'], $l['unit']), qall('SELECT name, qty, unit FROM order_lines WHERE order_id=?', [$o['id']]))];
    }
    $today = q1("SELECT COUNT(*) n, COALESCE(SUM(driver_fee),0) fee FROM orders WHERE driver_id=? AND dlv_status='delivered' AND delivered_at>=?", [$eid, today() . ' 00:00:00']);
    json_out(['ok' => true, 'me' => ['name' => $d['name'], 'on' => (int)$d['driver_on']], 'orders' => $orders,
        'today' => ['n' => (int)$today['n'], 'fee' => (int)$today['fee']], 'cash' => driver_cash($eid),
        'ping_sec' => (int)((setting('delivery', [])['ping_sec'] ?? 20)), 'live' => KJ_LIVE_TRACKING, 'store' => ['name' => setting('store_name_ar'), 'phone' => setting('phone')]]);
} catch (Throwable $e) {
    json_out(['ok' => false, 'error' => $e->getMessage()], 400);
}
