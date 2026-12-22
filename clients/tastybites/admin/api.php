<?php
/** Tasty Bites dashboard JSON API. Every call needs a signed-in user; every POST needs the CSRF token. */
require __DIR__ . '/inc.php';
reminders_tick();
$u = me();
if (!$u) json_out(['ok' => false, 'msg' => 'انتهت الجلسة، سجّل دخول تاني', 'auth' => false], 401);
$a = (string)($_GET['a'] ?? '');
$post = ($_SERVER['REQUEST_METHOD'] ?? '') === 'POST';
if ($post && !hash_equals(csrf(), (string)($_SERVER['HTTP_X_CSRF'] ?? ''))) json_out(['ok' => false, 'msg' => 'انتهت صلاحية الصفحة، اعمل تحديث'], 403);
$in = $post ? read_json_body() : $_GET;
function need(string $s): void { if (!can($s)) json_out(['ok' => false, 'msg' => 'العملية دي مش ضمن صلاحياتك'], 403); }
function only_branch(array $rows, string $key = 'branch'): array { $mb = my_branch(); return $mb === '' ? $rows : array_values(array_filter($rows, fn($r) => ($r[$key] ?? '') === $mb)); }
function num($v, float $min = 0, float $max = 1e9): float { return max($min, min($max, (float)$v)); }
function boolv($v): bool { return !empty($v) && $v !== 'false' && $v !== '0'; }
/** "اسم عربي | English | السعر" per line → add-ons list. */
function parse_addons(string $t): array {
    $out = [];
    foreach (preg_split('/\R/', $t) as $i => $line) { $p = array_map('trim', explode('|', $line)); if (($p[0] ?? '') === '') continue;
        $out[] = ['id' => 'a' . substr(md5($p[0]), 0, 6), 'nameAr' => clean($p[0], 60), 'nameEn' => clean($p[1] ?? $p[0], 60), 'price' => num($p[2] ?? 0, 0, 100000)]; if (count($out) >= 12) break; }
    return $out;
}
/** First line "عنوان | Title", then one option per line "عربي | English". Empty → no choice. */
function parse_choice(string $t): ?array {
    $lines = array_values(array_filter(array_map('trim', preg_split('/\R/', $t)), fn($l) => $l !== ''));
    if (count($lines) < 3) return null;
    $h = array_map('trim', explode('|', array_shift($lines))); $opts = [];
    foreach (array_slice($lines, 0, 8) as $l) { $p = array_map('trim', explode('|', $l)); $opts[] = ['id' => 'o' . substr(md5($p[0]), 0, 6), 'nameAr' => clean($p[0], 40), 'nameEn' => clean($p[1] ?? $p[0], 40)]; }
    return ['nameAr' => clean($h[0], 60), 'nameEn' => clean($h[1] ?? $h[0], 60), 'opts' => $opts];
}

require __DIR__ . '/api3.php';

switch ($a) {

/* ---------------- session / live poll ---------------- */
case 'me':
    json_out(['ok' => true, 'me' => ['id' => $u['id'], 'user' => $u['user'], 'name' => $u['name'], 'role' => $u['role'], 'roleLabel' => ROLES[$u['role']][0] ?? '', 'branch' => my_branch()],
        'sections' => my_perms(), 'perms' => PERMS, 'presets' => ['owner' => role_perms('owner'), 'manager' => role_perms('manager'), 'branch' => role_perms('branch'), 'staff' => role_perms('staff')], 'roles' => ROLES, 'branches' => array_map(fn($b) => ['id' => $b['id'], 'nameAr' => $b['nameAr'], 'active' => !empty($b['active'])], branches()),
        'statuses' => STATUS, 'types' => ORDER_TYPES, 'site' => site_url(), 'version' => ZZ_VERSION]);

case 'poll':
    $orders = only_branch(zz_load('orders')); $calls = only_branch(zz_load('calls')); $res = only_branch(zz_load('reservations'));
    $newO = array_values(array_filter($orders, fn($o) => empty($o['seen']) && $o['status'] !== 'cancelled'));
    $openC = array_values(array_filter($calls, fn($c) => $c['status'] !== 'done' && strtotime($c['at']) > time() - 6 * 3600));
    $newR = array_values(array_filter($res, fn($r) => empty($r['seen'])));
    $pendingWA = count(array_filter(array_slice(zz_load('outbox'), 0, 400), fn($m) => $m['channel'] === 'whatsapp' && $m['status'] === 'pending'));
    json_out(['ok' => true, 'now' => now_iso(),
        'orders' => array_map(fn($o) => ['id' => $o['id'], 'no' => $o['no'], 'branch' => $o['branch'], 'type' => $o['type'], 'table' => $o['table'] ?? '', 'total' => $o['total'], 'name' => $o['name'], 'at' => $o['at']], array_slice($newO, 0, 20)),
        'calls' => array_map(fn($c) => ['id' => $c['id'], 'branch' => $c['branch'], 'table' => $c['table'], 'kind' => $c['kind'], 'status' => $c['status'], 'note' => $c['note'] ?? '', 'pay' => $c['pay'] ?? '', 'at' => $c['at'], 'seen' => !empty($c['seen'])], $openC),
        'res' => array_map(fn($r) => ['id' => $r['id'], 'code' => $r['code'], 'branch' => $r['branch'], 'name' => $r['name'], 'date' => $r['date'], 'time' => $r['time'], 'guests' => $r['guests'], 'status' => $r['status']], array_slice($newR, 0, 20)),
        'active' => count(array_filter($orders, fn($o) => !in_array($o['status'], ['done', 'cancelled'], true))), 'pendingWA' => $pendingWA]);

/* ---------------- dashboard ---------------- */
case 'dash':
    $orders = only_branch(zz_load('orders')); $res = only_branch(zz_load('reservations'));
    $t = today(); $by = [];
    foreach (branches() as $b) if (branch_ok($b['id']) && !empty($b['active'])) $by[$b['id']] = ['name' => $b['nameAr'], 'orders' => 0, 'sales' => 0, 'active' => 0];
    $tot = ['orders' => 0, 'sales' => 0, 'avg' => 0, 'active' => 0, 'online' => 0, 'table' => 0, 'pre' => 0, 'cancel' => 0];
    $hours = array_fill(0, 24, 0); $top = [];
    foreach ($orders as $o) {
        if (!in_array($o['status'], ['done', 'cancelled'], true)) { $tot['active']++; if (isset($by[$o['branch']])) $by[$o['branch']]['active']++; }
        if (substr($o['at'], 0, 10) !== $t) continue;
        if ($o['status'] === 'cancelled') { $tot['cancel']++; continue; }
        $tot['orders']++; $tot['sales'] += $o['total'];
        if (isset($by[$o['branch']])) { $by[$o['branch']]['orders']++; $by[$o['branch']]['sales'] += $o['total']; }
        $tot[$o['channel'] === 'table' ? 'table' : ($o['channel'] === 'preorder' ? 'pre' : 'online')]++;
        $hours[(int)date('G', strtotime($o['at']))] += $o['total'];
        foreach ($o['items'] as $l) { $top[$l['nameAr']] = ($top[$l['nameAr']] ?? 0) + $l['qty']; }
    }
    $tot['avg'] = $tot['orders'] ? round($tot['sales'] / $tot['orders']) : 0;
    arsort($top);
    $up = array_values(array_filter($res, fn($r) => in_array($r['status'], ['pending', 'confirmed'], true) && $r['date'] . ' ' . $r['time'] >= date('Y-m-d H:i', time() - 3600)));
    usort($up, fn($a, $b) => strcmp($a['date'] . $a['time'], $b['date'] . $b['time']));
    $cust = zz_load('customers');
    json_out(['ok' => true, 'tot' => $tot, 'branches' => array_values($by), 'hours' => $hours, 'top' => array_slice($top, 0, 6, true),
        'upcoming' => array_slice($up, 0, 8), 'resToday' => count(array_filter($res, fn($r) => $r['date'] === $t && !in_array($r['status'], ['cancelled'], true))),
        'customers' => count($cust), 'newCustomers' => count(array_filter($cust, fn($c) => substr($c['first'] ?? '', 0, 10) === $t))]);

/* ---------------- orders ---------------- */
case 'orders':
    need('orders');
    $rows = only_branch(zz_load('orders'));
    $br = (string)($in['branch'] ?? ''); $st = (string)($in['status'] ?? ''); $q = mb_strtolower(trim((string)($in['q'] ?? ''))); $from = (string)($in['from'] ?? ''); $to = (string)($in['to'] ?? ''); $type = (string)($in['type'] ?? '');
    $rows = array_values(array_filter($rows, function ($o) use ($br, $st, $q, $from, $to, $type) {
        if ($br && $o['branch'] !== $br) return false;
        if ($type && $o['type'] !== $type) return false;
        if ($st === 'active' && in_array($o['status'], ['done', 'cancelled'], true)) return false;
        if ($st && $st !== 'active' && $o['status'] !== $st) return false;
        $d = substr($o['at'], 0, 10); if ($from && $d < $from) return false; if ($to && $d > $to) return false;
        if ($q !== '' && mb_strpos(mb_strtolower($o['no'] . ' ' . $o['name'] . ' ' . $o['phone'] . ' ' . ($o['table'] ?? '') . ' ' . ($o['address'] ?? '')), $q) === false) return false;
        return true;
    }));
    json_out(['ok' => true, 'rows' => array_slice($rows, 0, 300), 'count' => count($rows)]);

case 'order.status':
    need('orders');
    $id = (string)($in['id'] ?? ''); $s = (string)($in['status'] ?? '');
    if (!isset(STATUS[$s])) json_out(['ok' => false, 'msg' => 'حالة غير معروفة'], 422);
    $before = null; $after = null;
    zz_tx('orders', function (&$d) use ($id, $s, $in, &$before, &$after) {
        foreach ($d as &$o) if ($o['id'] === $id && branch_ok($o['branch'])) {
            $before = $o; if ($o['status'] === 'done' && $s !== 'done' && !empty($o['completedAt'])) { /* keep loyalty as given */ }
            $o['status'] = $s; $o['seen'] = true; $o['history'][] = ['s' => $s, 'at' => now_iso(), 'by' => who()];
            if (isset($in['driver'])) $o['driver'] = clean($in['driver'], 60);
            if (isset($in['driverPhone'])) $o['driverPhone'] = norm_phone((string)$in['driverPhone']);
            if (isset($in['eta'])) $o['eta'] = (int)num($in['eta'], 0, 600);
            if (!empty($in['run'])) $o['run'] = clean((string)$in['run'], 12);
            $after = $o;
        }
    });
    if (!$after) json_out(['ok' => false, 'msg' => 'الطلب غير موجود'], 404);
    $extra = [];
    if ($s === 'done' && empty($before['completedAt'])) {
        zz_tx('orders', function (&$d) use ($id) { foreach ($d as &$o) if ($o['id'] === $id) $o['completedAt'] = now_iso(); });
        $extra = order_completed($after);
    } elseif ($s !== $before['status'] && $after['phone'] !== '' && in_array($s, (array)(settings()['notifyStatuses'] ?? ['confirmed', 'cooking', 'ready', 'out', 'arriving', 'cancelled']), true)) {
        notify('order_status', order_vars($after), ['phone' => $after['phone'], 'email' => $after['email'] ?? '', 'lang' => $after['lang'] ?? 'ar', 'name' => $after['name']], ['order' => $id]);
    }
    log_event(who(), "طلب #{$after['no']}: " . STATUS[$s][0]);
    $v = order_vars($after);
    json_out(['ok' => true, 'order' => $after, 'loyalty' => $extra, 'wa' => $after['phone'] ? wa_link($after['phone'], ($after['lang'] ?? 'ar') === 'en'
        ? "{$after['name']}, your Tasty Bites order #{$after['no']} is now: {$v['status']}.\n{$v['track']}" : "{$after['name']}، طلبك من Tasty Bites رقم #{$after['no']} دلوقتي: {$v['status']}.\n{$v['track']}") : '']);

case 'order.update':
    need('orders');
    $id = (string)($in['id'] ?? ''); $res = null;
    zz_tx('orders', function (&$d) use ($id, $in, &$res) {
        foreach ($d as &$o) if ($o['id'] === $id && branch_ok($o['branch'])) {
            if (isset($in['qty']) && is_array($in['qty'])) {
                $lines = [];
                foreach ($o['items'] as $i => $l) { $q = isset($in['qty'][$i]) ? (int)num($in['qty'][$i], 0, 50) : $l['qty']; if ($q > 0) { $l['qty'] = $q; $lines[] = $l; } }
                if ($lines) $o['items'] = $lines;
            }
            if (isset($in['manual']) && can('discount')) {
                $o['discounts'] = array_values(array_filter($o['discounts'] ?? [], fn($x) => $x['kind'] !== 'manual'));
                $m = $in['manual']; $sub = 0; foreach ($o['items'] as $l) $sub += $l['price'] * $l['qty'];
                $amt = ($m['type'] ?? 'fixed') === 'percent' ? round($sub * num($m['value'] ?? 0, 0, 100) / 100) : num($m['value'] ?? 0, 0, $sub);
                if ($amt > 0) $o['discounts'][] = ['kind' => 'manual', 'labelAr' => 'خصم من الإدارة' . (!empty($m['reason']) ? ': ' . clean($m['reason'], 60) : ''), 'labelEn' => 'Courtesy discount', 'amount' => $amt, 'by' => who()];
            }
            if (isset($in['staffNote'])) $o['staffNote'] = clean($in['staffNote'], 200);
            if (isset($in['table'])) $o['table'] = clean($in['table'], 20);
            if (isset($in['eta'])) $o['eta'] = (int)num($in['eta'], 0, 600);
            if (isset($in['paid'])) $o['paid'] = boolv($in['paid']);
            $o['seen'] = true;
            order_retotal($o); $res = $o;
        }
    });
    if (!$res) json_out(['ok' => false, 'msg' => 'الطلب غير موجود'], 404);
    log_event(who(), "تعديل طلب #{$res['no']}");
    json_out(['ok' => true, 'order' => $res]);

case 'seen':
    $kind = (string)($in['kind'] ?? ''); $ids = (array)($in['ids'] ?? []);
    $file = ['orders' => 'orders', 'res' => 'reservations', 'calls' => 'calls'][$kind] ?? '';
    if ($file) zz_tx($file, function (&$d) use ($ids) { foreach ($d as &$r) if (in_array($r['id'], $ids, true) && branch_ok($r['branch'])) $r['seen'] = true; });
    json_out(['ok' => true]);

/* ---------------- reservations ---------------- */
case 'res':
    need('res');
    $rows = only_branch(zz_load('reservations'));
    $br = (string)($in['branch'] ?? ''); $st = (string)($in['status'] ?? ''); $date = (string)($in['date'] ?? ''); $q = mb_strtolower(trim((string)($in['q'] ?? '')));
    $rows = array_values(array_filter($rows, function ($r) use ($br, $st, $date, $q) {
        if ($br && $r['branch'] !== $br) return false;
        if ($st === 'upcoming') { if (!in_array($r['status'], ['pending', 'confirmed', 'seated', 'awaiting_deposit', 'waitlist'], true) || $r['date'] < today()) return false; }
        elseif ($st && $r['status'] !== $st) return false;
        if ($date && $r['date'] !== $date) return false;
        if ($q !== '' && mb_strpos(mb_strtolower($r['code'] . ' ' . $r['name'] . ' ' . $r['phone']), $q) === false) return false;
        return true;
    }));
    usort($rows, fn($a, $b) => strcmp($a['date'] . $a['time'], $b['date'] . $b['time']));
    $orders = []; foreach (zz_load('orders') as $o) if (!empty($o['resId'])) $orders[$o['resId']] = ['no' => $o['no'], 'total' => $o['total'], 'status' => $o['status'], 'id' => $o['id'], 'items' => $o['items'], 'when' => $o['when'] ?? ''];
    foreach ($rows as &$r) $r['order'] = $orders[$r['id']] ?? null;
    json_out(['ok' => true, 'rows' => array_slice($rows, 0, 400)]);

case 'res.update':
    need('res');
    $id = (string)($in['id'] ?? ''); $before = null; $after = null;
    zz_tx('reservations', function (&$d) use ($id, $in, &$before, &$after) {
        foreach ($d as &$r) if ($r['id'] === $id && branch_ok($r['branch'])) {
            $before = $r;
            if (!empty($in['status']) && in_array($in['status'], ['pending', 'confirmed', 'seated', 'done', 'cancelled', 'noshow', 'waitlist', 'awaiting_deposit'], true) && $in['status'] !== $r['status']) {
                $r['status'] = $in['status']; $r['history'][] = ['s' => $in['status'], 'at' => now_iso(), 'by' => who()];
            }
            foreach (['table' => 20, 'staffNote' => 200] as $k => $max) if (isset($in[$k])) $r[$k] = clean($in[$k], $max);
            if (!empty($in['date']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $in['date'])) $r['date'] = $in['date'];
            if (!empty($in['time']) && preg_match('/^\d{2}:\d{2}$/', $in['time'])) $r['time'] = $in['time'];
            if (isset($in['guests'])) $r['guests'] = (int)num($in['guests'], 1, 60);
            $r['seen'] = true; $after = $r;
        }
    });
    if (!$after) json_out(['ok' => false, 'msg' => 'الحجز غير موجود'], 404);
    $to = ['phone' => $after['phone'], 'email' => $after['email'] ?? '', 'lang' => $after['lang'] ?? 'ar', 'name' => $after['name']];
    if ($after['status'] !== $before['status']) {
        if ($after['status'] === 'confirmed') notify('res_confirmed', res_vars($after), $to, ['res' => $id]);
        if ($after['status'] === 'cancelled') notify('res_cancelled', res_vars($after), $to, ['res' => $id]);
        if ($after['status'] === 'done') zz_tx('customers', function (&$all) use ($after) { foreach ($all as &$c) if ($c['phone'] === norm_phone($after['phone'])) $c['visits'] = (int)($c['visits'] ?? 0) + 1; });
        log_event(who(), "حجز {$after['code']}: {$after['status']}");
    }
    $v = res_vars($after);
    json_out(['ok' => true, 'res' => $after, 'wa' => wa_link($after['phone'], ($after['lang'] ?? 'ar') === 'en'
        ? "Hello {$after['name']}, your Tasty Bites table is confirmed: {$v['branch']}, {$after['date']} at {$after['time']}, {$after['guests']} guests.\nPre-order so it's ready when you arrive: {$v['preorder']}"
        : "أهلاً {$after['name']}، حجزك في Tasty Bites {$v['branch']} يوم {$after['date']} الساعة {$after['time']} لـ {$after['guests']} أشخاص مؤكد 🤍\nتحب نجهّز أكلك على وصولك؟ اطلب من هنا: {$v['preorder']}")]);

case 'res.create':
    need('res');
    $in['lang'] = $in['lang'] ?? 'ar';
    if (!branch_ok((string)($in['branch'] ?? ''))) json_out(['ok' => false, 'msg' => 'فرع غير مسموح'], 403);
    $in["_staff"] = 1; $r = create_reservation($in);
    if (!$r['ok']) json_out($r, 422);
    log_event(who(), 'حجز يدوي ' . $r['res']['code']);
    json_out(['ok' => true, 'res' => $r['res']]);

/* ---------------- tables + waiter calls ---------------- */
case 'tables':
    need('tables');
    $calls = array_values(array_filter(only_branch(zz_load('calls')), fn($c) => strtotime($c['at']) > time() - 12 * 3600));
    $act = []; foreach (only_branch(zz_load('orders')) as $o) if (!empty($o['tableId']) && !in_array($o['status'], ['done', 'cancelled'], true)) $act[$o['tableId']][] = ['no' => $o['no'], 'status' => $o['status'], 'total' => $o['total'], 'id' => $o['id']];
    json_out(['ok' => true, 'tables' => only_branch(zz_load('tables')), 'calls' => array_slice($calls, 0, 200), 'active' => $act]);

case 'table.save':
    need('tables');
    $row = (array)($in['row'] ?? []);
    $b = (string)($row['branch'] ?? ''); if (!branch($b) || !branch_ok($b)) json_out(['ok' => false, 'msg' => 'اختار الفرع'], 422);
    $name = clean($row['name'] ?? '', 20); if ($name === '') json_out(['ok' => false, 'msg' => 'اكتب رقم/اسم الترابيزة'], 422);
    $saved = zz_tx('tables', function (&$d) use ($row, $b, $name) {
        foreach ($d as $t) if ($t['branch'] === $b && $t['name'] === $name && $t['id'] !== ($row['id'] ?? '')) return null;
        foreach ($d as &$t) if ($t['id'] === ($row['id'] ?? '')) { $t = array_merge($t, ['branch' => $b, 'name' => $name, 'seats' => (int)num($row['seats'] ?? 4, 1, 40), 'zone' => clean($row['zone'] ?? '', 30), 'active' => boolv($row['active'] ?? true)]); return $t; }
        $t = ['id' => zz_id('t'), 'branch' => $b, 'name' => $name, 'seats' => (int)num($row['seats'] ?? 4, 1, 40), 'zone' => clean($row['zone'] ?? '', 30), 'code' => zz_code(), 'active' => true];
        $d[] = $t; return $t;
    });
    if (!$saved) json_out(['ok' => false, 'msg' => 'فيه ترابيزة بنفس الرقم في الفرع ده'], 422);
    json_out(['ok' => true, 'row' => $saved]);

case 'table.bulk':
    need('tables');
    $b = (string)($in['branch'] ?? ''); $n = (int)num($in['count'] ?? 0, 1, 200);
    if (!branch($b) || !branch_ok($b)) json_out(['ok' => false, 'msg' => 'اختار الفرع'], 422);
    zz_tx('tables', function (&$d) use ($b, $n) {
        $names = array_column(array_filter($d, fn($t) => $t['branch'] === $b), 'name'); $i = 0; $added = 0;
        while ($added < $n) { $i++; if (in_array((string)$i, $names, true)) continue; $d[] = ['id' => zz_id('t'), 'branch' => $b, 'name' => (string)$i, 'seats' => 4, 'zone' => '', 'code' => zz_code(), 'active' => true]; $added++; }
    });
    json_out(['ok' => true]);

case 'table.delete': case 'table.regen':
    need('tables');
    $id = (string)($in['id'] ?? '');
    zz_tx('tables', function (&$d) use ($id, $a) {
        foreach ($d as $i => &$t) if ($t['id'] === $id && branch_ok($t['branch'])) { if ($a === 'table.delete') array_splice($d, $i, 1); else $t['code'] = zz_code(); return; }
    });
    json_out(['ok' => true]);

case 'call.update':
    need('tables');
    $id = (string)($in['id'] ?? ''); $s = in_array($in['status'] ?? '', ['open', 'ack', 'done'], true) ? $in['status'] : 'done';
    zz_tx('calls', function (&$d) use ($id, $s) { foreach ($d as &$c) if ($c['id'] === $id && branch_ok($c['branch'])) { $c['status'] = $s; $c['seen'] = true; $c[$s . 'At'] = now_iso(); $c['by'] = who(); } });
    json_out(['ok' => true]);

/* ---------------- menu ---------------- */
case 'menu':
    need('menu');
    json_out(['ok' => true, 'cats' => sort_by_order(zz_load('categories')), 'items' => sort_by_order(zz_load('items'))]);

case 'item.save':
    need('menu');
    $row = (array)($in['row'] ?? []); $branchOnly = my_branch() !== '';
    $saved = zz_tx('items', function (&$d) use ($row, $branchOnly) {
        foreach ($d as &$it) if ($it['id'] === ($row['id'] ?? '')) {
            if ($branchOnly) { // a branch manager only switches availability at their own branch
                $off = (array)($it['offAt'] ?? []); $mb = my_branch();
                $off = boolv($row['offHere'] ?? false) ? array_values(array_unique(array_merge($off, [$mb]))) : array_values(array_diff($off, [$mb]));
                $it['offAt'] = $off; return $it;
            }
            foreach (['nameAr' => 120, 'nameEn' => 120, 'descAr' => 300, 'descEn' => 300, 'cat' => 40, 'image' => 300, 'price2Ar' => 20, 'price2En' => 20, 'priceLabelAr' => 20, 'priceLabelEn' => 20] as $k => $m) if (isset($row[$k])) $it[$k] = clean($row[$k], $m);
            foreach (['price', 'price2', 'sale'] as $k) if (isset($row[$k])) $it[$k] = num($row[$k], 0, 100000);
            foreach (['saleFrom', 'saleTo'] as $k) if (isset($row[$k])) $it[$k] = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)$row[$k]) ? $row[$k] : '';
            foreach (['available', 'visible', 'signature', 'chef'] as $k) if (isset($row[$k])) $it[$k] = boolv($row[$k]);
            if (isset($row['offAt'])) $it['offAt'] = array_values(array_filter((array)$row['offAt'], fn($b) => branch((string)$b)));
            if (isset($row['order'])) $it['order'] = (int)$row['order'];
            if (isset($row['tags'])) $it['tags'] = array_values(array_intersect(is_array($row['tags']) ? $row['tags'] : array_map('trim', explode(',', strtolower((string)$row['tags']))), ['sig', 'pop', 'veg', 'spicy', 'new', 'share']));
            if (isset($row['addonsText'])) $it['addons'] = parse_addons((string)$row['addonsText']);
            if (isset($row['choiceText'])) $it['choice'] = parse_choice((string)$row['choiceText']);
            return $it;
        }
        if ($branchOnly) return null;
        if (trim((string)($row['nameAr'] ?? '')) === '' || empty($row['cat'])) return null;
        $it = ['id' => zz_id('i'), 'cat' => clean($row['cat'], 40), 'nameAr' => clean($row['nameAr'], 120), 'nameEn' => clean($row['nameEn'] ?? '', 120), 'descAr' => clean($row['descAr'] ?? '', 300), 'descEn' => clean($row['descEn'] ?? '', 300),
            'price' => num($row['price'] ?? 0, 0, 100000), 'image' => clean($row['image'] ?? '', 300), 'available' => true, 'visible' => true, 'order' => 9999, 'signature' => boolv($row['signature'] ?? false), 'chef' => boolv($row['chef'] ?? false)];
        $d[] = $it; return $it;
    });
    if (!$saved) json_out(['ok' => false, 'msg' => 'اكتب اسم الصنف واختار القسم'], 422);
    log_event(who(), 'صنف: ' . $saved['nameAr']);
    json_out(['ok' => true, 'row' => $saved]);

case 'item.delete':
    need('menu'); if (my_branch() !== '') json_out(['ok' => false, 'msg' => 'غير مسموح'], 403);
    $id = (string)($in['id'] ?? '');
    zz_tx('items', function (&$d) use ($id) { $d = array_values(array_filter($d, fn($it) => $it['id'] !== $id)); });
    json_out(['ok' => true]);

case 'cat.save':
    need('menu'); if (my_branch() !== '') json_out(['ok' => false, 'msg' => 'غير مسموح'], 403);
    $row = (array)($in['row'] ?? []);
    $saved = zz_tx('categories', function (&$d) use ($row) {
        foreach ($d as &$c) if ($c['id'] === ($row['id'] ?? '')) {
            foreach (['nameAr', 'nameEn', 'noteAr', 'noteEn', 'icon'] as $k) if (isset($row[$k])) $c[$k] = clean($row[$k], 160);
            if (isset($row['visible'])) $c['visible'] = boolv($row['visible']); if (isset($row['order'])) $c['order'] = (int)$row['order'];
            return $c;
        }
        if (trim((string)($row['nameAr'] ?? '')) === '') return null;
        $c = ['id' => 'c' . zz_code(5), 'icon' => 'plate', 'nameAr' => clean($row['nameAr'], 80), 'nameEn' => clean($row['nameEn'] ?? '', 80), 'noteAr' => '', 'noteEn' => '', 'order' => count($d) * 10 + 10, 'visible' => true];
        $d[] = $c; return $c;
    });
    if (!$saved) json_out(['ok' => false, 'msg' => 'اكتب اسم القسم'], 422);
    json_out(['ok' => true, 'row' => $saved]);

case 'upload':
    need('menu');
    $f = $_FILES['file'] ?? null;
    if (!$f || $f['error'] !== UPLOAD_ERR_OK || $f['size'] > 4 * 1024 * 1024) json_out(['ok' => false, 'msg' => 'الصورة لازم تكون أقل من 4 ميجا'], 422);
    $info = @getimagesize($f['tmp_name']); $ext = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'][$info['mime'] ?? ''] ?? '';
    if (!$ext) json_out(['ok' => false, 'msg' => 'صيغة الصورة لازم JPG أو PNG أو WEBP'], 422);
    $name = 'uploads/items/' . zz_id() . '.' . $ext;
    if (!move_uploaded_file($f['tmp_name'], ZZ_ROOT . '/' . $name)) json_out(['ok' => false, 'msg' => 'تعذّر حفظ الصورة'], 500);
    json_out(['ok' => true, 'url' => $name]);

/* ---------------- branches ---------------- */
case 'branches':
    need('branches'); json_out(['ok' => true, 'rows' => branches()]);
case 'branch.save':
    need('branches');
    $row = (array)($in['row'] ?? []);
    $saved = zz_tx('branches', function (&$d) use ($row) {
        $isNew = true; foreach ($d as $b) if ($b['id'] === ($row['id'] ?? '')) $isNew = false;
        if ($isNew) { if (trim((string)($row['nameAr'] ?? '')) === '') return null; $d[] = ['id' => 'b' . zz_code(5), 'order' => count($d) * 10 + 10, 'img' => 'hero-s']; $row['id'] = $d[count($d) - 1]['id']; }
        foreach ($d as &$b) if ($b['id'] === $row['id']) {
            foreach (['nameAr', 'nameEn', 'cityAr', 'cityEn', 'addrAr', 'addrEn', 'tagAr', 'tagEn', 'map', 'open', 'close', 'img'] as $k) if (isset($row[$k])) $b[$k] = clean($row[$k], 200);
            if (isset($row['phone'])) $b['phone'] = norm_phone((string)$row['phone']);
            if (isset($row['whatsapp'])) $b['whatsapp'] = norm_phone((string)$row['whatsapp']);
            if (isset($row['email'])) $b['email'] = valid_email(trim((string)$row['email'])) ? trim((string)$row['email']) : '';
            foreach (['active', 'online', 'delivery', 'pickup', 'dinein', 'reservations', 'busy'] as $k) if (isset($row[$k])) $b[$k] = boolv($row[$k]);
            foreach (['deliveryFee' => 1000, 'minOrder' => 100000, 'prepMin' => 300, 'extraPrep' => 180] as $k => $m) if (isset($row[$k])) $b[$k] = num($row[$k], 0, $m);
            if (isset($row['zonesText'])) {
                $z = []; foreach (preg_split('/\R/', (string)$row['zonesText']) as $line) { $p = array_map('trim', explode('|', $line)); if (($p[0] ?? '') === '') continue;
                    $z[] = ['id' => 'z' . substr(md5($p[0]), 0, 6), 'nameAr' => clean($p[0], 80), 'nameEn' => clean($p[1] ?? $p[0], 80), 'fee' => num($p[2] ?? 0, 0, 5000), 'min' => num($p[3] ?? 0, 0, 100000), 'eta' => (int)num($p[4] ?? 45, 5, 300)]; if (count($z) >= 30) break; }
                $b['zones'] = $z;
            }
            return $b;
        }
        return null;
    });
    if (!$saved) json_out(['ok' => false, 'msg' => 'اكتب اسم الفرع'], 422);
    log_event(who(), 'فرع: ' . $saved['nameAr']);
    json_out(['ok' => true, 'row' => $saved]);

/* ---------------- offers / coupons ---------------- */
case 'coupons':
    need('offers'); json_out(['ok' => true, 'rows' => array_values(array_filter(zz_load('coupons'), fn($c) => empty($c['personal']) || !empty($in['all'])))]);
case 'coupon.save':
    need('offers');
    $row = (array)($in['row'] ?? []);
    $code = strtoupper(preg_replace('/[^A-Za-z0-9_-]/', '', (string)($row['code'] ?? '')));
    if (strlen($code) < 3) json_out(['ok' => false, 'msg' => 'الكود لازم 3 حروف/أرقام على الأقل (إنجليزي)'], 422);
    $saved = zz_tx('coupons', function (&$d) use ($row, $code) {
        foreach ($d as $c) if (strtoupper($c['code']) === $code && $c['id'] !== ($row['id'] ?? '')) return null;
        $data = ['code' => $code, 'type' => ($row['type'] ?? '') === 'fixed' ? 'fixed' : 'percent', 'value' => num($row['value'] ?? 0, 0, 100000), 'min' => num($row['min'] ?? 0), 'max' => num($row['max'] ?? 0),
            'from' => preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)($row['from'] ?? '')) ? $row['from'] : '', 'to' => preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)($row['to'] ?? '')) ? $row['to'] : '',
            'limit' => (int)num($row['limit'] ?? 0, 0, 1e6), 'active' => boolv($row['active'] ?? true), 'public' => boolv($row['public'] ?? false), 'firstOrder' => boolv($row['firstOrder'] ?? false),
            'branches' => array_values(array_filter((array)($row['branches'] ?? []), fn($b) => branch((string)$b))), 'types' => array_values(array_intersect((array)($row['types'] ?? []), array_keys(ORDER_TYPES))),
            'noteAr' => clean($row['noteAr'] ?? '', 140), 'noteEn' => clean($row['noteEn'] ?? '', 140)];
        foreach ($d as &$c) if ($c['id'] === ($row['id'] ?? '')) { $c = array_merge($c, $data); return $c; }
        $c = $data + ['id' => zz_id('c'), 'uses' => 0, 'created' => now_iso()]; $d[] = $c; return $c;
    });
    if (!$saved) json_out(['ok' => false, 'msg' => 'الكود ده موجود قبل كده'], 422);
    log_event(who(), 'كوبون ' . $code);
    json_out(['ok' => true, 'row' => $saved]);
case 'coupon.delete':
    need('offers'); $id = (string)($in['id'] ?? '');
    zz_tx('coupons', function (&$d) use ($id) { $d = array_values(array_filter($d, fn($c) => $c['id'] !== $id)); });
    json_out(['ok' => true]);

/* ---------------- loyalty & customers ---------------- */
case 'customers':
    need('loyalty');
    $rows = zz_load('customers'); $q = mb_strtolower(trim((string)($in['q'] ?? '')));
    if (my_branch() !== '') $rows = array_values(array_filter($rows, fn($c) => ($c['branch'] ?? '') === my_branch()));
    if ($q !== '') $rows = array_values(array_filter($rows, fn($c) => mb_strpos(mb_strtolower($c['name'] . ' ' . $c['phone'] . ' ' . ($c['email'] ?? '')), $q) !== false));
    usort($rows, fn($a, $b) => strcmp($b['last'] ?? '', $a['last'] ?? ''));
    foreach ($rows as &$c) { $t = customer_tier($c); $c['tier'] = $t ? $t['nameAr'] : ''; $c['tierId'] = $t['id'] ?? ''; $c['rewards'] = customer_rewards($c['phone']); }
    json_out(['ok' => true, 'rows' => array_slice($rows, 0, 500), 'count' => count($rows), 'cfg' => loyalty_cfg()]);
case 'customer.points':
    need('loyalty');
    $p = norm_phone((string)($in['phone'] ?? '')); $delta = (int)num($in['delta'] ?? 0, -100000, 100000);
    if (!$delta || !customer($p)) json_out(['ok' => false, 'msg' => 'العميل غير موجود'], 422);
    points_add($p, $delta, 'manual: ' . clean($in['why'] ?? '', 60) . ' · ' . who());
    log_event(who(), "نقاط {$delta} للعميل {$p}");
    json_out(['ok' => true, 'points' => customer($p)['points']]);
case 'customer.gift':
    need('loyalty');
    $c = customer((string)($in['phone'] ?? '')); if (!$c) json_out(['ok' => false, 'msg' => 'العميل غير موجود'], 422);
    $code = issue_reward($c['phone'], (string)($in['type'] ?? 'percent'), num($in['value'] ?? 10, 1, 100000), (int)num($in['days'] ?? 30, 1, 365), num($in['min'] ?? 0), clean($in['noteAr'] ?? 'هدية من Tasty Bites', 100), clean($in['noteEn'] ?? 'A gift from Tasty Bites', 100), 'GIFT');
    $val = ($in['type'] ?? 'percent') === 'fixed' ? (int)$in['value'] . ' EGP' : (float)$in['value'] . '%';
    $lang = $c['lang'] ?? 'ar';
    $msg = $lang === 'en' ? "Hello {$c['name']}, a gift from Tasty Bites: {$val} off your next order with code {$code} (valid " . (int)($in['days'] ?? 30) . " days). " . site_url()
        : "أهلاً {$c['name']} 🤍 هدية من Tasty Bites: خصم {$val} على طلبك الجاي بالكود {$code} (صالح " . (int)($in['days'] ?? 30) . " يوم). " . site_url();
    zz_tx('outbox', function (&$d) use ($c, $msg) { array_unshift($d, ['id' => zz_id('m'), 'at' => now_iso(), 'tpl' => 'gift', 'channel' => 'whatsapp', 'to' => $c['phone'], 'status' => 'pending', 'subject' => 'هدية', 'body' => $msg, 'name' => $c['name'], 'wa' => wa_link($c['phone'], $msg), 'ref' => []]); });
    if (valid_email((string)($c['email'] ?? '')) && !empty(settings()['mail']['enabled'])) send_mail($c['email'], $lang === 'en' ? 'A gift from Tasty Bites' : 'هدية من Tasty Bites', $msg, $lang);
    log_event(who(), "هدية {$code} للعميل {$c['phone']}");
    json_out(['ok' => true, 'code' => $code, 'wa' => wa_link($c['phone'], $msg)]);
case 'loyalty.save':
    need('loyalty'); if (my_branch() !== '') json_out(['ok' => false, 'msg' => 'غير مسموح'], 403);
    $l = (array)($in['cfg'] ?? []);
    $cfg = ['enabled' => boolv($l['enabled'] ?? true),
        'welcome' => ['enabled' => boolv($l['welcome']['enabled'] ?? true), 'type' => ($l['welcome']['type'] ?? '') === 'fixed' ? 'fixed' : 'percent', 'value' => num($l['welcome']['value'] ?? 10, 0, 100000), 'days' => (int)num($l['welcome']['days'] ?? 30, 1, 365), 'min' => num($l['welcome']['min'] ?? 0)],
        'points' => ['enabled' => boolv($l['points']['enabled'] ?? true), 'earnPer' => num($l['points']['earnPer'] ?? 10, 1, 10000), 'redeemPoints' => (int)num($l['points']['redeemPoints'] ?? 100, 1, 1e6), 'redeemValue' => num($l['points']['redeemValue'] ?? 25, 0, 1e6), 'minRedeem' => (int)num($l['points']['minRedeem'] ?? 100, 0, 1e6)],
        'tiers' => array_values(array_map(fn($t) => ['id' => preg_replace('/[^a-z0-9]/', '', strtolower((string)($t['id'] ?? 't' . zz_code(3)))) ?: 't' . zz_code(3), 'nameAr' => clean($t['nameAr'] ?? '', 30), 'nameEn' => clean($t['nameEn'] ?? '', 30),
            'minOrders' => (int)num($t['minOrders'] ?? 0, 0, 10000), 'minSpent' => num($t['minSpent'] ?? 0), 'pct' => num($t['pct'] ?? 0, 0, 50)], array_slice((array)($l['tiers'] ?? []), 0, 6)))];
    $s = zz_load('settings'); $s['loyalty'] = $cfg; zz_save('settings', $s);
    log_event(who(), 'إعدادات الولاء');
    json_out(['ok' => true, 'cfg' => $cfg]);

/* ---------------- messages ---------------- */
case 'outbox':
    need('messages');
    $rows = zz_load('outbox'); $st = (string)($in['status'] ?? '');
    if ($st) $rows = array_values(array_filter($rows, fn($m) => $m['status'] === $st));
    json_out(['ok' => true, 'rows' => array_slice($rows, 0, 300), 'templates' => zz_load('templates'), 'mail' => settings()['mail'] ?? [], 'wa' => array_diff_key(settings()['wa'] ?? [], ['token' => 1]) + ['hasToken' => !empty(settings()['wa']['token'])]]);
case 'outbox.mark':
    need('messages'); $id = (string)($in['id'] ?? '');
    zz_tx('outbox', function (&$d) use ($id) { foreach ($d as &$m) if ($m['id'] === $id) { $m['status'] = 'sent'; $m['sentBy'] = who(); $m['sentAt'] = now_iso(); } });
    json_out(['ok' => true]);
case 'template.save':
    need('messages'); if (my_branch() !== '') json_out(['ok' => false, 'msg' => 'غير مسموح'], 403);
    $k = (string)($in['key'] ?? ''); $row = (array)($in['row'] ?? []);
    $saved = zz_tx('templates', function (&$d) use ($k, $row) {
        if (!isset($d[$k])) return null;
        foreach (['subjectAr' => 200, 'subjectEn' => 200, 'bodyAr' => 3000, 'bodyEn' => 3000] as $f => $m) if (isset($row[$f])) $d[$k][$f] = mb_substr(trim(strip_tags((string)$row[$f])), 0, $m);
        if (isset($row['enabled'])) $d[$k]['enabled'] = boolv($row['enabled']);
        if (isset($row['channels'])) $d[$k]['channels'] = array_values(array_intersect((array)$row['channels'], ['email', 'whatsapp']));
        return $d[$k];
    });
    if (!$saved) json_out(['ok' => false, 'msg' => 'رسالة غير موجودة'], 404);
    json_out(['ok' => true, 'row' => $saved]);
case 'mail.test':
    need('messages');
    $to = trim((string)($in['to'] ?? '')); if (!valid_email($to)) json_out(['ok' => false, 'msg' => 'اكتب إيميل صحيح'], 422);
    [$ok, $err] = send_mail($to, 'Tasty Bites | رسالة تجربة', "دي رسالة تجربة من لوحة تحكم Tasty Bites.\nلو وصلتك، يبقى إرسال الإيميل شغال ✔", 'ar');
    json_out(['ok' => $ok, 'msg' => $ok ? 'اتبعتت رسالة التجربة، شوف الـ Inbox أو الـ Spam' : 'السيرفر رفض الإرسال: ' . $err]);

/* ---------------- reports ---------------- */
case 'reports':
    need('reports');
    $from = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)($in['from'] ?? '')) ? $in['from'] : date('Y-m-d', strtotime('-29 days'));
    $to = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)($in['to'] ?? '')) ? $in['to'] : today();
    $rows = array_values(array_filter(only_branch(zz_load('orders')), fn($o) => substr($o['at'], 0, 10) >= $from && substr($o['at'], 0, 10) <= $to && $o['status'] !== 'cancelled'));
    $days = []; $br = []; $types = []; $items = []; $disc = 0; $sales = 0;
    foreach ($rows as $o) {
        $d = substr($o['at'], 0, 10); $days[$d] = ($days[$d] ?? 0) + $o['total'];
        $br[$o['branch']] = ($br[$o['branch']] ?? ['orders' => 0, 'sales' => 0]); $br[$o['branch']]['orders']++; $br[$o['branch']]['sales'] += $o['total'];
        $types[$o['type']] = ($types[$o['type']] ?? 0) + 1; $disc += $o['discount']; $sales += $o['total'];
        foreach ($o['items'] as $l) { $items[$l['nameAr']] = $items[$l['nameAr']] ?? ['qty' => 0, 'sales' => 0]; $items[$l['nameAr']]['qty'] += $l['qty']; $items[$l['nameAr']]['sales'] += $l['qty'] * $l['price']; }
    }
    ksort($days); uasort($items, fn($a, $b) => $b['sales'] <=> $a['sales']);
    $names = []; foreach (branches() as $b) $names[$b['id']] = $b['nameAr'];
    $brOut = []; foreach ($br as $id => $v) $brOut[] = ['name' => $names[$id] ?? $id] + $v;
    if (($in['csv'] ?? '') === '1') {
        header('Content-Type: text/csv; charset=utf-8'); header('Content-Disposition: attachment; filename="tb-orders-' . $from . '-' . $to . '.csv"');
        echo "\xEF\xBB\xBF" . "رقم,التاريخ,الفرع,النوع,العميل,الموبايل,المجموع,الخصم,الخدمة,الضريبة,التوصيل,الإجمالي,الحالة\n";
        foreach ($rows as $o) echo implode(',', array_map(fn($v) => '"' . str_replace('"', '""', (string)$v) . '"', [$o['no'], date('Y-m-d H:i', strtotime($o['at'])), $names[$o['branch']] ?? '', ORDER_TYPES[$o['type']][0], $o['name'], $o['phone'], $o['subtotal'], $o['discount'], $o['service'], $o['vat'], $o['delivery'], $o['total'], STATUS[$o['status']][0]])) . "\n";
        exit;
    }
    json_out(['ok' => true, 'from' => $from, 'to' => $to, 'orders' => count($rows), 'sales' => $sales, 'avg' => count($rows) ? round($sales / count($rows)) : 0, 'discounts' => $disc,
        'days' => $days, 'branches' => $brOut, 'types' => $types, 'items' => array_slice($items, 0, 15, true)]);

/* ---------------- users ---------------- */
case 'users':
    need('users');
    json_out(['ok' => true, 'rows' => array_map(fn($x) => array_diff_key($x, ['hash' => 1]), users_all())]);
case 'user.save':
    need('users');
    $row = (array)($in['row'] ?? []);
    $user = strtolower(preg_replace('/[^A-Za-z0-9._-]/', '', (string)($row['user'] ?? '')));
    if (strlen($user) < 3) json_out(['ok' => false, 'msg' => 'اسم المستخدم 3 حروف إنجليزي على الأقل'], 422);
    $role = isset(ROLES[$row['role'] ?? '']) ? $row['role'] : 'staff';
    $br = in_array($role, ['branch', 'staff'], true) ? (string)($row['branch'] ?? '') : '';
    if (in_array($role, ['branch', 'staff'], true) && !branch($br)) json_out(['ok' => false, 'msg' => 'اختار الفرع لمدير الفرع/الموظف'], 422);
    $pass = (string)($row['pass'] ?? '');
    if ($pass !== '' && (strlen($pass) < 8 || !preg_match('/\d/', $pass) || !preg_match('/[A-Za-z]/', $pass))) json_out(['ok' => false, 'msg' => 'كلمة المرور 8 حروف على الأقل وفيها حروف وأرقام'], 422);
    $saved = zz_tx('users', function (&$d) use ($row, $user, $role, $br, $pass, $u) {
        foreach ($d as $x) if ($x['user'] === $user && $x['id'] !== ($row['id'] ?? '')) return null;
        foreach ($d as &$x) if ($x['id'] === ($row['id'] ?? '')) {
            $x['user'] = $user; $x['name'] = clean($row['name'] ?? $user, 60);
            if ($x['id'] !== $u['id']) { $x['role'] = $role; $x['branch'] = $br; $x['active'] = boolv($row['active'] ?? true); if (isset($row['perms'])) $x['perms'] = array_values(array_intersect(array_keys(PERMS), (array)$row['perms'])); }
            if ($pass !== '') $x['hash'] = password_hash($pass, PASSWORD_DEFAULT);
            return $x;
        }
        if ($pass === '') return false;
        $x = ['id' => zz_id('u'), 'user' => $user, 'name' => clean($row['name'] ?? $user, 60), 'role' => $role, 'branch' => $br, 'hash' => password_hash($pass, PASSWORD_DEFAULT), 'active' => true,
            'perms' => isset($row['perms']) ? array_values(array_intersect(array_keys(PERMS), (array)$row['perms'])) : role_perms($role)];
        $d[] = $x; return $x;
    });
    if ($saved === null) json_out(['ok' => false, 'msg' => 'اسم المستخدم موجود قبل كده'], 422);
    if ($saved === false) json_out(['ok' => false, 'msg' => 'اكتب كلمة مرور للمستخدم الجديد'], 422);
    log_event(who(), 'مستخدم: ' . $user);
    json_out(['ok' => true, 'row' => array_diff_key($saved, ['hash' => 1])]);
case 'user.delete':
    need('users'); $id = (string)($in['id'] ?? '');
    if ($id === $u['id']) json_out(['ok' => false, 'msg' => 'مينفعش تمسح حسابك'], 422);
    zz_tx('users', function (&$d) use ($id) { $d = array_values(array_filter($d, fn($x) => $x['id'] !== $id)); });
    json_out(['ok' => true]);
case 'password':
    $old = (string)($in['old'] ?? ''); $new = (string)($in['new'] ?? '');
    if (!password_verify($old, $u['hash'])) json_out(['ok' => false, 'msg' => 'كلمة المرور الحالية غلط'], 422);
    if (strlen($new) < 8 || !preg_match('/\d/', $new) || !preg_match('/[A-Za-z]/', $new)) json_out(['ok' => false, 'msg' => 'كلمة المرور 8 حروف على الأقل وفيها حروف وأرقام'], 422);
    zz_tx('users', function (&$d) use ($u, $new) { foreach ($d as &$x) if ($x['id'] === $u['id']) $x['hash'] = password_hash($new, PASSWORD_DEFAULT); });
    json_out(['ok' => true]);

/* ---------------- settings ---------------- */
case 'settings':
    need('settings'); $s = settings(); if (isset($s['wa']['token'])) { $s['wa']['hasToken'] = $s['wa']['token'] !== ''; $s['wa']['token'] = ''; }
    json_out(['ok' => true, 'settings' => $s, 'log' => array_slice(zz_load('log'), 0, 80)]);
case 'settings.save':
    need('settings');
    $r = (array)($in['row'] ?? []); $s = zz_load('settings');
    foreach (['brand' => 60, 'hotline' => 30, 'email' => 120, 'instagram' => 200, 'facebook' => 200, 'announceAr' => 200, 'announceEn' => 200] as $k => $m) if (isset($r[$k])) $s[$k] = clean($r[$k], $m);
    if (isset($r['whatsapp'])) $s['whatsapp'] = wa_number((string)$r['whatsapp']);
    foreach (['ordersEnabled', 'reservationsEnabled', 'tableOrdering', 'autoConfirm'] as $k) if (isset($r[$k])) $s[$k] = boolv($r[$k]);
    if (isset($r['reminderHours'])) $s['reminderHours'] = num($r['reminderHours'], 0.5, 48);
    if (isset($r['charges'])) $s['charges'] = ['service' => num($r['charges']['service'] ?? 12, 0, 30), 'vat' => num($r['charges']['vat'] ?? 14, 0, 30), 'serviceTypes' => array_values(array_intersect((array)($r['charges']['serviceTypes'] ?? []), array_keys(ORDER_TYPES)))];
    if (isset($r['mail'])) $s['mail'] = ['enabled' => boolv($r['mail']['enabled'] ?? false), 'from' => valid_email(trim((string)($r['mail']['from'] ?? ''))) ? trim($r['mail']['from']) : '', 'replyTo' => valid_email(trim((string)($r['mail']['replyTo'] ?? ''))) ? trim($r['mail']['replyTo']) : '', 'notify' => valid_email(trim((string)($r['mail']['notify'] ?? ''))) ? trim($r['mail']['notify']) : ''];
    if (isset($r['wa'])) { $tok = (string)($r['wa']['token'] ?? ''); $s['wa'] = ['enabled' => boolv($r['wa']['enabled'] ?? false), 'url' => preg_match('~^https://~', (string)($r['wa']['url'] ?? '')) ? trim($r['wa']['url']) : '', 'from' => clean($r['wa']['from'] ?? '', 30), 'token' => $tok !== '' ? $tok : ($s['wa']['token'] ?? '')]; }
    if (isset($r['recommendIds'])) $s['recommendIds'] = array_values(array_slice(array_map('strval', (array)$r['recommendIds']), 0, 8));
    if (isset($r['notifyStatuses'])) $s['notifyStatuses'] = array_values(array_intersect((array)$r['notifyStatuses'], array_keys(STATUS)));
    zz_save('settings', $s);
    log_event(who(), 'تعديل الإعدادات');
    json_out(['ok' => true]);
case 'demo.clear':
    need('settings'); if ($u['role'] !== 'owner') json_out(['ok' => false, 'msg' => 'للمدير العام فقط'], 403);
    foreach (['orders', 'reservations', 'calls', 'customers', 'outbox'] as $k) zz_tx($k, function (&$d) { $d = array_values(array_filter($d, fn($r) => empty($r['demo']))); });
    zz_tx('coupons', function (&$d) { $d = array_values(array_filter($d, fn($r) => empty($r['demo']))); });
    log_event(who(), 'مسح بيانات العرض التجريبية');
    json_out(['ok' => true]);
}
json_out(['ok' => false, 'msg' => 'unknown action'], 400);
