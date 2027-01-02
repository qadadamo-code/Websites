<?php
// POS JSON API: boot, sync (offline queue), online orders, today's orders, refunds, customers, manager approval.
declare(strict_types=1);
require_once __DIR__ . '/../inc/logic.php';

$a = $_GET['a'] ?? '';
$u = require_login();
if (!can('pos.sell', $u) && !can('online.manage', $u)) json_out(['ok' => false, 'error' => 'مش عندك صلاحية الكاشير'], 403);
if ($_SERVER['REQUEST_METHOD'] === 'POST') csrf_check();

/** Verify a manager's username + password (or PIN) and that they hold $perm. */
function manager_ok(array $in, string $perm): ?array
{
    $name = trim((string)($in['mgr_user'] ?? ''));
    $pass = (string)($in['mgr_pass'] ?? '');
    if ($name === '' || $pass === '') return null;
    if (!rate_limit('mgr:' . ($_SERVER['REMOTE_ADDR'] ?? ''), 10, 300)) return null;
    $m = q1('SELECT * FROM users WHERE username=? AND active=1', [$name]);
    if (!$m) return null;
    $ok = password_verify($pass, $m['pass_hash']) || ($m['pin_hash'] && password_verify($pass, $m['pin_hash']));
    return $ok && can($perm, $m) ? $m : null;
}

/** Shift report for the till: a blind close hides the expected cash and the difference from the cashier. */
function pos_summary(int $sid, array $u, bool $x = false): array
{
    $z = shift_summary($sid);
    $z['x'] = $x;
    if (pos_ctl()['blind_close'] && !can('shifts.manage', $u)) { $z['blind'] = true; unset($z['expected_cash'], $z['diff'], $z['expected_now']); }
    return $z;
}

/** Customer card for the cashier: profile, tier, points, redeem rules, addresses, recipes, last orders. */
function pos_customer(array $c): array
{
    $cfg = loyalty_cfg();
    [, $tier, $next] = tier_of($c);
    return ['id' => (int)$c['id'], 'name' => (string)$c['name'], 'phone' => $c['phone'], 'birthday' => (string)$c['birthday'], 'note' => (string)$c['note'], 'tags' => (string)$c['tags'],
        'points' => (int)$c['points'], 'orders_count' => (int)$c['orders_count'], 'total_spent' => (int)$c['total_spent'], 'member' => $c['pin_hash'] ? 1 : 0,
        'tier' => $tier['name'], 'mult' => (float)($tier['mult'] ?? 1), 'next' => $next ? ['name' => $next['name'], 'left' => max(0, (int)round((float)$next['min'] * 100) - (int)$c['total_spent'])] : null,
        'redeem' => ['enabled' => (bool)$cfg['enabled'], 'min' => (int)$cfg['min_redeem'], 'max_pct' => (float)$cfg['max_redeem_pct'], 'value' => (int)$cfg['point_value']],
        'addresses' => array_map(fn($a) => ['id' => (int)$a['id'], 'label' => $a['label'], 'text' => $a['text'], 'map' => $a['map'], 'lat' => $a['lat'], 'lng' => $a['lng'], 'is_default' => (int)$a['is_default'],
            'area' => $a['area'], 'street' => $a['street'], 'building' => $a['building'], 'floor' => $a['floor'], 'apt' => $a['apt'], 'landmark' => $a['landmark'], 'phone2' => $a['phone2']], addresses_of((int)$c['id'])),
        'recipes' => array_map('recipe_public', qall('SELECT * FROM recipes WHERE customer_id=? AND active=1 ORDER BY times DESC, id DESC', [$c['id']])),
        'last' => qall("SELECT code, total, created_at FROM orders WHERE customer_id=? AND status='paid' ORDER BY id DESC LIMIT 5", [$c['id']]),
    ];
}

try {
    loyalty_daily();
    switch ($a) {
        case 'boot': {
            if ((int)($_GET['wh'] ?? 0)) $GLOBALS['kj_wh_pos'] = (int)$_GET['wh'];
            $device = preg_replace('/[^A-Z0-9]/', '', strtoupper((string)($_GET['device'] ?? '')));
            if ($device === '') {
                $n = (int)setting('device_seq', 0) + 1;
                set_setting('device_seq', $n);
                $device = 'K' . $n;
            }
            $shift = q1('SELECT * FROM shifts WHERE user_id=? AND closed_at IS NULL ORDER BY id DESC LIMIT 1', [$u['id']])
                ?: q1('SELECT * FROM shifts WHERE device=? AND closed_at IS NULL ORDER BY id DESC LIMIT 1', [$device]); // quick user switch keeps the drawer's shift
            json_out(['ok' => true, 'csrf' => csrf_token(), 'device' => $device, 'version' => KJ_VERSION,
                'user' => ['id' => (int)$u['id'], 'name' => $u['name'], 'role' => $u['role'], 'max_discount' => (float)$u['max_discount'], 'must_change' => (int)$u['must_change']],
                'perms' => user_perms($u),
                'ctl' => (function () use ($u) { $c = pos_ctl(); return ['reasons' => approval_reasons(), 'limits' => role_limits((string)$u['role']), 'blind' => (bool)$c['blind_close'],
                    'tolerance' => (int)$c['diff_tolerance'], 'remote_timeout' => (int)$c['remote_timeout'], 'line_rm' => (bool)$c['line_rm_approval'], 'refund_days' => (int)$c['refund_days'],
                    'kinds' => array_map(fn($k) => ['label' => $k[0], 'perm' => $k[1]], KJ_APPROVAL_KINDS), 'pin' => $u['pin_hash'] ? 1 : 0]; })(),
                'shift' => $shift ? ['uuid' => $shift['uuid'], 'opened_at' => $shift['opened_at'], 'opening_cash' => (int)$shift['opening_cash']] : null,
                'settings' => [
                    'name' => setting('store_name_ar'), 'name_en' => setting('store_name_en'), 'tagline' => setting('tagline_ar'), 'phone' => setting('phone'),
                    'address' => setting('address_ar'), 'footer' => setting('receipt_footer'), 'tax_reg' => setting('tax_reg'),
                    'pay_methods' => setting('pay_methods'), 'scale_prefixes' => setting('scale_prefixes', ['20', '21']), 'scale_mode' => setting('scale_mode', 'weight'),
                    'points_per_egp' => (float)setting('points_per_egp', 0.1),
                    'receipt_width' => (string)setting('receipt_width', '80'), 'receipt_qr' => (bool)setting('receipt_qr', true), 'denoms' => setting('denoms', [200, 100, 50, 20, 10, 5, 1]),
                    'employees' => array_map(fn($e) => ['id' => (int)$e['id'], 'name' => $e['name']], qall('SELECT id, name FROM employees WHERE active=1 ORDER BY name')),
                    'label_mode' => (string)setting('scale_label_mode', 'serial'), 'logo_receipt' => (bool)setting('logo_receipt', true),
                    'expense_accounts' => array_map(fn($x) => ['id' => (int)$x['id'], 'name' => $x['name']], expense_accounts()),
                    'warehouses' => array_map(fn($w) => ['id' => (int)$w['id'], 'name' => $w['name']], warehouses()), 'wh_pos' => wh_for('pos'),
                    'delivery_fee' => (int)setting('delivery_fee', 0),
                    'channels' => ['store' => 'المحل', 'phone' => 'تليفون', 'whatsapp' => 'واتساب'],
                    'partners' => array_map(fn($p) => ['id' => (int)$p['id'], 'name' => $p['name'], 'kind' => $p['kind']], partners(true, ['orders', 'orders_delivery'])),
                    'pay_extra' => ['partner' => 'مدفوع عبر التطبيق', 'cod' => 'عند التسليم (مع المندوب)', 'credit_note' => 'إشعار مرتجع (رصيد)'],
                    'weighs' => (function () { $c = (array)setting('scale_link', []); return !empty($c['token']) && !empty($c['pull_sales'] ?? 1); })(),
                ],
                'labels' => array_map(fn($l) => ['code' => $l['code'], 'pid' => (int)$l['product_id'], 'qty' => (float)$l['qty'], 'price' => (int)$l['unit_price'], 'discount' => (int)$l['discount'], 'total' => (int)$l['total'], 'note' => (string)$l['note']],
                    qall("SELECT * FROM scale_labels WHERE status='printed' AND printed_at>=? ORDER BY id DESC LIMIT 500", [date('Y-m-d H:i:s', time() - 3 * 86400)])),
                'catalogue' => catalogue(true),
            ]);
        }

        case 'sync': {
            $in = json_in();
            $res = ['ok' => true, 'shifts' => [], 'cash' => [], 'orders' => [], 'errors' => []];
            foreach (($in['shifts'] ?? []) as $s) {
                $uuid = (string)($s['uuid'] ?? '');
                if ($uuid === '') continue;
                $row = q1('SELECT * FROM shifts WHERE uuid=?', [$uuid]);
                if (!$row) {
                    $id = insert('shifts', ['uuid' => $uuid, 'user_id' => $u['id'], 'device' => mb_substr((string)($s['device'] ?? ''), 0, 20),
                        'opened_at' => $s['opened_at'] ?? now(), 'opening_cash' => max(0, (int)($s['opening_cash'] ?? 0)),
                        'handover_from' => mb_substr((string)($s['handover_from'] ?? ''), 0, 60) ?: null, 'handover_amount' => isset($s['handover_amount']) ? (int)$s['handover_amount'] : null]);
                    audit('shift.open', 'shift', $id, ['opening' => (int)($s['opening_cash'] ?? 0)]);
                    $row = q1('SELECT * FROM shifts WHERE id=?', [$id]);
                }
                $res['shifts'][] = $uuid;
            }
            foreach (($in['cash'] ?? []) as $c) {
                $uuid = (string)($c['uuid'] ?? '');
                if ($uuid === '' || q1('SELECT id FROM cash_moves WHERE uuid=?', [$uuid])) { $res['cash'][] = $uuid; continue; }
                $sid = (int)qv('SELECT id FROM shifts WHERE uuid=?', [$c['shift_uuid'] ?? '']);
                if (!$sid) continue;
                $type = in_array($c['type'] ?? '', ['in', 'out', 'nosale', 'expense', 'drop'], true) ? $c['type'] : 'in';
                $amt = $type === 'nosale' ? 0 : abs((int)($c['amount'] ?? 0));
                // A manager's approval (code on the till or from his phone) stands in for the cashier's own permission
                $apOk = fn(string $k) => approval_ok((int)($c['approval_id'] ?? 0), $k, (int)$u['id'], $amt);
                $isAdv = $type === 'out' && (int)($c['employee_id'] ?? 0) > 0;
                $allowed = match (true) {
                    $isAdv => can('hr.manage', $u) || $apOk('advance'),
                    $type === 'out' => can('pos.drawer', $u) || $apOk('cash_out'),
                    $type === 'expense' => can('pos.expense', $u) || $apOk('expense'),
                    $type === 'nosale' => can('pos.drawer', $u) || can('pos.nosale', $u) || $apOk('nosale'),
                    default => can('pos.drawer', $u),
                };
                if (!$allowed) { $res['errors'][] = 'حركة الدرج محتاجة صلاحية أو موافقة مدير'; $res['cash'][] = $uuid; continue; }
                $reason = mb_substr((string)($c['reason'] ?? ''), 0, 120);
                try {
                db()->beginTransaction();
                $id = insert('cash_moves', ['uuid' => $uuid, 'shift_id' => $sid, 'type' => $type, 'amount' => $amt, 'reason' => $reason, 'user_id' => $u['id'], 'at' => $c['at'] ?? now(),
                    'approval_id' => (int)($c['approval_id'] ?? 0) ?: null]);
                if (!empty($c['approval_id'])) approvals_mark_used([(int)$c['approval_id']], 'cash#' . $id);
                if ($type === 'expense') record_expense((int)($c['account_id'] ?? 0) ?: acc_id('6900'), $amt, acc_id('1100'), $reason . ' (من درج الكاشير)', null, $sid, $c['at'] ?? null);
                elseif ($type === 'out' && ($eid = (int)($c['employee_id'] ?? 0))) { // employee advance paid from the drawer → HR advance, deducted from salary
                    $emp = q1('SELECT * FROM employees WHERE id=? AND active=1', [$eid]);
                    if (!$emp) throw new RuntimeException('الموظف مش موجود');
                    $aid = insert('advances', ['employee_id' => $eid, 'amount' => $amt, 'at' => $c['at'] ?? now(), 'note' => 'من درج الكاشير: ' . $reason, 'paid_from' => acc_id('1100'), 'user_id' => $u['id']]);
                    update('advances', $aid, ['journal_id' => post_journal('سلفة للموظف ' . $emp['name'] . ' (من الدرج)', [[acc_id('1300'), $amt, 0], [acc_id('1100'), 0, $amt]], 'advance', $aid)]);
                }
                else journal_cash_move($type, $amt, $reason, $id);
                db()->commit();
                } catch (Throwable $e) {
                    if (db()->inTransaction()) db()->rollBack();
                    $res['errors'][] = 'حركة الدرج: ' . $e->getMessage();
                    $res['cash'][] = $uuid;
                    continue;
                }
                audit('cash.' . $type, 'shift', $sid, ['amount' => $amt, 'reason' => $reason]);
                $res['cash'][] = $uuid;
            }
            foreach (($in['orders'] ?? []) as $o) {
                try {
                    save_pos_order($o, $u);
                    $res['orders'][] = $o['uuid'];
                } catch (Throwable $e) {
                    $res['errors'][] = ($o['code'] ?? '?') . ': ' . $e->getMessage();
                }
            }
            foreach (($in['closes'] ?? []) as $c) {
                $s = q1('SELECT * FROM shifts WHERE uuid=?', [$c['uuid'] ?? '']);
                if (!$s) continue;
                if ($s['closed_at']) { $res['closed'][] = $s['uuid']; continue; }
                $exp = shift_expected((int)$s['id']);
                $counted = (int)($c['counted_cash'] ?? 0);
                q('UPDATE shifts SET closed_at=?, expected_cash=?, counted_cash=?, diff=?, note=?, closed_by=?, denoms=? WHERE id=?',
                    [$c['closed_at'] ?? now(), $exp, $counted, $counted - $exp, mb_substr((string)($c['note'] ?? ''), 0, 300), $u['id'], json_encode($c['denoms'] ?? null), $s['id']]);
                journal_shift_diff((int)$s['id'], $counted - $exp);
                $ctl = pos_ctl();
                if (abs($counted - $exp) > (int)$ctl['diff_tolerance']) { // a manager reviews it (and may charge a shortage to the cashier)
                    try { approval_create($u, 'shift_diff', ['reason' => ($counted < $exp ? 'عجز' : 'زيادة') . ' في تقفيل الوردية', 'amount' => abs($counted - $exp), 'order_ref' => $s['uuid'],
                        'note' => mb_substr((string)($c['note'] ?? ''), 0, 200), 'device' => $s['device'], 'detail' => ['expected' => $exp, 'counted' => $counted, 'shift_id' => (int)$s['id']]]); } catch (Throwable) { }
                }
                audit('shift.close', 'shift', (int)$s['id'], ['expected' => $exp, 'counted' => $counted]);
                $res['closed'][] = $s['uuid'];
                $res['summaries'][$s['uuid']] = pos_summary((int)$s['id'], $u);
            }
            eta_tick();
            json_out($res);
        }

        case 'label': { // scale sticker lookup (serial labels)
            $l = q1('SELECT * FROM scale_labels WHERE code=?', [(string)($_GET['code'] ?? '')]);
            if (!$l) json_out(['ok' => false, 'error' => 'الستيكر ده مش متسجل']);
            json_out(['ok' => true, 'label' => ['code' => $l['code'], 'pid' => (int)$l['product_id'], 'qty' => (float)$l['qty'], 'price' => (int)$l['unit_price'], 'discount' => (int)$l['discount'], 'total' => (int)$l['total'], 'note' => (string)$l['note'], 'status' => $l['status']]]);
        }

        case 'clock': { // attendance by employee PIN
            $in = json_in();
            $pin = preg_replace('/\D/', '', (string)($in['pin'] ?? ''));
            if (!rate_limit('clock:' . ($_SERVER['REMOTE_ADDR'] ?? ''), 20, 300)) json_out(['ok' => false, 'error' => 'محاولات كتير، استنى شوية']);
            $emp = null;
            foreach (qall('SELECT * FROM employees WHERE active=1 AND clock_pin IS NOT NULL') as $e) if (password_verify($pin, $e['clock_pin'])) { $emp = $e; break; }
            if (!$emp) json_out(['ok' => false, 'error' => 'الرقم السري غلط']);
            $open = q1('SELECT * FROM attendance WHERE employee_id=? AND out_at IS NULL ORDER BY id DESC LIMIT 1', [$emp['id']]);
            if ($open) {
                $min = (int)round((time() - strtotime($open['in_at'])) / 60);
                q('UPDATE attendance SET out_at=?, minutes=? WHERE id=?', [now(), $min, $open['id']]);
                json_out(['ok' => true, 'name' => $emp['name'], 'action' => 'out', 'minutes' => $min]);
            }
            insert('attendance', ['employee_id' => $emp['id'], 'in_at' => now(), 'source' => 'pos']);
            json_out(['ok' => true, 'name' => $emp['name'], 'action' => 'in']);
        }

        case 'shift_summary': {
            $s = q1('SELECT id FROM shifts WHERE uuid=?', [$_GET['uuid'] ?? '']);
            json_out(['ok' => (bool)$s, 'summary' => $s ? pos_summary((int)$s['id'], $u) : null]);
        }

        case 'online': {
            if (!can('online.manage', $u)) json_out(['ok' => false, 'error' => 'صلاحية'], 403);
            if ($_SERVER['REQUEST_METHOD'] === 'POST') {
                $in = json_in();
                $id = (int)($in['id'] ?? 0);
                $act = (string)($in['act'] ?? '');
                $o = q1("SELECT * FROM orders WHERE id=? AND source='online'", [$id]);
                if (!$o) json_out(['ok' => false, 'error' => 'الطلب مش موجود'], 404);
                $flow = ['accept' => 'accepted', 'ready' => 'ready', 'out' => 'out', 'cancel' => 'cancelled'];
                if ($act === 'complete') {
                    $sid = (int)qv('SELECT id FROM shifts WHERE uuid=?', [$in['shift_uuid'] ?? '']) ?: null;
                    complete_online_order($id, (string)($in['method'] ?? ($o['pay_method'] ?: 'cash')), $sid);
                    wa_order_event($id, 'paid');
                    if ($o['fulfil'] === 'delivery' && !in_array($o['dlv_status'], ['delivered', 'cancelled'], true)) { q("UPDATE orders SET dlv_status='delivered', delivered_at=? WHERE id=?", [now(), $id]); dlv_log($id, 'delivered', ['note' => 'من الكاشير']); }
                } elseif (isset($flow[$act])) {
                    if ($o['status'] === 'paid') json_out(['ok' => false, 'error' => 'الطلب اتسلم خلاص'], 409);
                    if (in_array($o['status'], ['cancelled', 'refunded'], true)) json_out(['ok' => false, 'error' => 'الطلب ده ملغي، مينفعش يرجع يتحضّر. اعمل طلب جديد'], 409);
                    q('UPDATE orders SET status=?, void_reason=?, updated_at=? WHERE id=?', [$flow[$act], $act === 'cancel' ? mb_substr((string)($in['reason'] ?? ''), 0, 200) : $o['void_reason'], now(), $id]);
                    if ($act === 'cancel' && (int)$o['points_used'] && $o['customer_id'] && $o['status'] !== 'cancelled') loyalty_add((int)$o['customer_id'], (int)$o['points_used'], 'refund', $id, 'رجوع نقاط طلب ملغي ' . $o['code']);
                    if ($o['fulfil'] === 'delivery' && in_array($act, ['out', 'cancel'], true) && !in_array($o['dlv_status'], ['delivered', 'cancelled'], true)) {
                        if ($act === 'out') q("UPDATE orders SET dlv_status='picked', picked_at=? WHERE id=?", [now(), $id]);
                        else q("UPDATE orders SET dlv_status='cancelled' WHERE id=?", [$id]);
                        dlv_log($id, $act === 'out' ? 'picked' : 'cancelled', ['note' => 'من الكاشير']);
                    }
                    audit('online.' . $act, 'order', $id);
                    if ($o['status'] !== $flow[$act]) wa_order_event($id, $flow[$act]);
                }
            }
            $rows = qall("SELECT * FROM orders WHERE source='online' AND (status IN ('pending','accepted','ready','out') OR (updated_at>=? AND status IN ('paid','cancelled'))) ORDER BY id DESC LIMIT 60", [date('Y-m-d H:i:s', time() - 6 * 3600)]);
            $ids = array_column($rows, 'id');
            $lines = [];
            if ($ids) foreach (qall('SELECT * FROM order_lines WHERE order_id IN (' . implode(',', array_map('intval', $ids)) . ')') as $l) $lines[(int)$l['order_id']][] = $l;
            $waAuto = wa_ready();
            foreach ($rows as &$r) { $r['lines'] = $lines[(int)$r['id']] ?? []; $r['has_proof'] = $r['pay_proof'] ? 1 : 0; $ev = $r['status'] === 'pending' ? 'new' : $r['status']; $r['wa'] = !$waAuto && $r['customer_phone'] && isset(KJ_WA_EVENTS[$ev]) ? wa_link((string)$r['customer_phone'], wa_order_text($r, $ev)) : null; unset($r['pay_proof'], $r['track_key']); }
            unset($r);
            json_out(['ok' => true, 'wa_auto' => $waAuto, 'orders' => $rows, 'pending' => (int)qv("SELECT COUNT(*) FROM orders WHERE source='online' AND status='pending'")]);
        }

        case 'orders': {
            $mine = can('orders.view', $u) ? '' : ' AND o.cashier_id=' . (int)$u['id'];
            $rows = qall("SELECT o.id, o.uuid, o.code, o.source, o.status, o.total, o.paid, o.change_due, o.discount, o.subtotal, o.pay_method, o.customer_name, o.customer_phone, o.created_at, o.void_reason, u.name cashier
                FROM orders o LEFT JOIN users u ON u.id=o.cashier_id WHERE o.created_at>=? $mine ORDER BY o.id DESC LIMIT 150", [date('Y-m-d 00:00:00', strtotime('-1 day'))]);
            $ids = array_column($rows, 'id');
            $lines = [];
            if ($ids) foreach (qall('SELECT order_id, name, unit, qty, price, discount, total FROM order_lines WHERE order_id IN (' . implode(',', array_map('intval', $ids)) . ')') as $l) $lines[(int)$l['order_id']][] = $l;
            foreach ($rows as &$r) $r['lines'] = $lines[(int)$r['id']] ?? [];
            json_out(['ok' => true, 'orders' => $rows]);
        }

        case 'refund': { // partial / full return, exchange (credit note) or return without receipt
            $in = json_in();
            $reason = trim((string)($in['reason'] ?? ''));
            if ($reason === '') json_out(['ok' => false, 'error' => 'اختار سبب المرتجع'], 422);
            $sid = (int)qv('SELECT id FROM shifts WHERE uuid=?', [$in['shift_uuid'] ?? '']) ?: null;
            $o = null;
            if ((int)($in['id'] ?? 0)) { $o = q1('SELECT * FROM orders WHERE id=?', [(int)$in['id']]); if (!$o) json_out(['ok' => false, 'error' => 'الفاتورة مش موجودة'], 404); }
            $kind = $o ? 'refund' : 'refund_noreceipt';
            $method = (string)($in['method'] ?? 'same');
            $okMethods = array_keys((array)setting('pay_methods', [])) + [100 => 'same', 101 => 'credit_note'];
            if (!in_array($method, $okMethods, true)) $method = 'same';
            $items = array_slice((array)($in['items'] ?? []), 0, 80);
            if (!$items && $o && !empty($in['all'])) foreach (qall('SELECT id, qty, returned_qty FROM order_lines WHERE order_id=? AND qty>0', [$o['id']]) as $l) $items[] = ['line_id' => $l['id'], 'qty' => (float)$l['qty'] - (float)$l['returned_qty'], 'action' => 'restock'];
            $apId = (int)($in['approval_id'] ?? 0) ?: null;
            $old = $o && pos_ctl()['refund_days'] > 0 && strtotime((string)$o['created_at']) < strtotime('-' . (int)pos_ctl()['refund_days'] . ' days');
            $pdo = db();
            $pdo->beginTransaction();
            try {
                $r = return_items($o, $items, $method, $reason, $sid, null);
                $need = approval_needed($u, $kind, (int)$r['total']) || $old;
                if ($need) {
                    $ap = $apId ? q1("SELECT * FROM approvals WHERE id=? AND kind=? AND status='approved' AND used_at IS NULL", [$apId, $kind]) : null;
                    if (!$ap || (int)$ap['amount'] < (int)$r['total']) {
                        $pdo->rollBack();
                        json_out(['ok' => false, 'need_approval' => true, 'kind' => $kind, 'amount' => (int)$r['total'], 'error' => $old ? 'الفاتورة أقدم من ' . (int)pos_ctl()['refund_days'] . ' يوم، المرتجع محتاج موافقة مدير' : 'المرتجع محتاج موافقة مدير'], 403);
                    }
                    approval_use($apId, $kind, $r['code']);
                    q('UPDATE orders SET void_reason=? WHERE id=?', [$reason . ' (موافقة: ' . qv('SELECT name FROM users WHERE id=?', [$ap['approver_id']]) . ')', $r['id']]);
                }
                $pdo->commit();
            } catch (Throwable $e) {
                if ($pdo->inTransaction()) $pdo->rollBack();
                throw $e;
            }
            json_out(['ok' => true, 'refund_id' => $r['id']] + $r);
        }

        case 'order_lines': { // a paid order with what is left to return per line
            $o = q1('SELECT * FROM orders WHERE id=?', [(int)($_GET['id'] ?? 0)]);
            if (!$o) json_out(['ok' => false, 'error' => 'الفاتورة مش موجودة'], 404);
            $lines = qall('SELECT id, product_id, name, unit, qty, price, total, returned_qty FROM order_lines WHERE order_id=? AND qty>0', [$o['id']]);
            $sub = (int)$o['subtotal']; $ratio = $sub > 0 ? ((int)$o['total'] - (int)$o['delivery_fee']) / $sub : 1;
            foreach ($lines as &$l) { $l['net'] = (int)round((int)$l['total'] * $ratio); $l['left'] = round((float)$l['qty'] - (float)$l['returned_qty'], 3); }
            $days = (int)pos_ctl()['refund_days'];
            json_out(['ok' => true, 'order' => ['id' => (int)$o['id'], 'code' => $o['code'], 'status' => $o['status'], 'total' => (int)$o['total'], 'pay_method' => $o['pay_method'], 'created_at' => $o['created_at'],
                'customer' => $o['customer_name'] ?: $o['customer_phone'], 'old' => $days > 0 && strtotime((string)$o['created_at']) < strtotime("-$days days")], 'lines' => $lines]);
        }

        case 'find_order': { // receipt lookup by code (any date) for returns
            $code = trim((string)($_GET['code'] ?? ''));
            $o = $code !== '' ? q1("SELECT id FROM orders WHERE code=? OR uuid=? ORDER BY id DESC LIMIT 1", [$code, $code]) : null;
            json_out($o ? ['ok' => true, 'id' => (int)$o['id']] : ['ok' => false, 'error' => 'مفيش فاتورة بالرقم ده']);
        }

        case 'approval': { // ask for a manager: on this device (PIN / user+password) or remote (manager's phone)
            $in = json_in();
            $kind = (string)($in['kind'] ?? '');
            if (!isset(KJ_APPROVAL_KINDS[$kind])) json_out(['ok' => false, 'error' => 'نوع غلط'], 422);
            $amount = (int)($in['amount'] ?? 0); $pct = (float)($in['pct'] ?? 0);
            if (!approval_needed($u, $kind, $amount, $pct))
                json_out(['ok' => true, 'status' => 'approved', 'self' => true, 'id' => null, 'by' => $u['name']]);
            if (($in['mode'] ?? 'device') === 'remote') {
                $r = approval_create($u, $kind, $in);
                json_out(['ok' => true] + $r);
            }
            $m = approver_by_credentials($in);
            if (!$m) json_out(['ok' => false, 'error' => 'الرقم السري أو بيانات المدير مش صحيحة'], 403);
            if (!can('pos.approve', $m) && $m['role'] !== 'owner') json_out(['ok' => false, 'error' => $m['name'] . ' ما عندوش صلاحية الموافقة'], 403);
            $r = approval_create($u, $kind, $in, $m);
            json_out(['ok' => true, 'max' => (float)$m['max_discount']] + $r);
        }

        case 'approval_status': {
            $a = q1('SELECT a.*, u.name approver FROM approvals a LEFT JOIN users u ON u.id=a.approver_id WHERE a.id=? AND a.requested_by=?', [(int)($_GET['id'] ?? 0), $u['id']]);
            if (!$a) json_out(['ok' => false, 'error' => 'الطلب مش موجود'], 404);
            $ttl = (int)pos_ctl()['remote_timeout'];
            if ($a['status'] === 'pending' && $ttl > 0 && strtotime((string)$a['created_at']) < time() - $ttl) { q("UPDATE approvals SET status='expired' WHERE id=?", [$a['id']]); $a['status'] = 'expired'; }
            json_out(['ok' => true, 'id' => (int)$a['id'], 'status' => $a['status'], 'by' => $a['approver'], 'note' => $a['decision_note']]);
        }

        case 'approval_cancel': {
            $in = json_in();
            q("UPDATE approvals SET status='cancelled', decided_at=? WHERE id=? AND requested_by=? AND status='pending'", [now(), (int)($in['id'] ?? 0), $u['id']]);
            json_out(['ok' => true]);
        }

        case 'switch': { // quick user switch / unlock by PIN (same drawer, same shift)
            $in = json_in();
            if (!rate_limit('pin:' . ($_SERVER['REMOTE_ADDR'] ?? ''), 15, 300)) json_out(['ok' => false, 'error' => 'محاولات كتير، استنى شوية'], 429);
            $m = user_by_pin((string)($in['pin'] ?? ''));
            if (!$m || !can('pos.sell', $m)) json_out(['ok' => false, 'error' => 'الرقم السري مش صحيح'], 403);
            if ((int)$m['must_change']) json_out(['ok' => false, 'error' => $m['name'] . ' لازم يغيّر كلمة السر من الإدارة الأول'], 403);
            if ((int)$m['id'] !== (int)$u['id']) { login_user($m); audit('pos.switch', 'user', (int)$m['id'], ['from' => (int)$u['id'], 'device' => $in['device'] ?? '']); }
            json_out(['ok' => true, 'id' => (int)$m['id'], 'name' => $m['name'], 'same' => (int)$m['id'] === (int)$u['id'], 'csrf' => csrf_token()]);
        }

        case 'xreport': { // mid-shift report, shift stays open
            $s = q1('SELECT id FROM shifts WHERE uuid=?', [$_GET['uuid'] ?? '']);
            if (!$s) json_out(['ok' => false, 'error' => 'الوردية لسه ما اتزامنتش'], 404);
            audit('shift.x', 'shift', (int)$s['id']);
            json_out(['ok' => true, 'summary' => pos_summary((int)$s['id'], $u, true)]);
        }

        case 'voucher': { // credit note (store credit) lookup
            $c = credit_note_check((string)($_GET['code'] ?? ''));
            json_out($c ? ['ok' => true, 'code' => $c['code'], 'left' => (int)$c['left_amount'], 'expires_on' => $c['expires_on']] : ['ok' => false, 'error' => 'الإشعار مش صحيح أو خلص أو انتهى']);
        }

        case 'approve': { // manager approval for a discount above the cashier's limit
            $in = json_in();
            $m = manager_ok($in, 'pos.discount');
            if (!$m) json_out(['ok' => false, 'error' => 'بيانات المدير مش صحيحة أو ما عندوش صلاحية'], 403);
            audit('discount.approve', 'user', (int)$m['id'], ['for' => $u['id'], 'pct' => $in['pct'] ?? null]);
            json_out(['ok' => true, 'name' => $m['name'], 'max' => (float)$m['max_discount']]);
        }

        case 'customer': { // lookup by phone (legacy) or id: full card for the cashier
            $id = (int)($_GET['id'] ?? 0);
            $phone = norm_phone((string)($_GET['phone'] ?? ''));
            $c = $id ? q1('SELECT * FROM customers WHERE id=?', [$id]) : (strlen($phone) >= 8 ? q1('SELECT * FROM customers WHERE phone=?', [$phone]) : null);
            json_out(['ok' => true, 'customer' => $c ? pos_customer($c) : null]);
        }

        case 'customers': { // search by phone digits or name
            $q = trim((string)($_GET['q'] ?? ''));
            if (mb_strlen($q) < 2) json_out(['ok' => true, 'list' => []]);
            $d = preg_replace('/\D+/', '', $q);
            $rows = qall('SELECT id, name, phone, points, orders_count FROM customers WHERE blocked=0 AND (' . ($d !== '' && strlen($d) >= 3 ? 'phone LIKE ? OR ' : '') . 'name LIKE ?) ORDER BY orders_count DESC LIMIT 12',
                $d !== '' && strlen($d) >= 3 ? ["%$d%", "%$q%"] : ["%$q%"]);
            json_out(['ok' => true, 'list' => $rows]);
        }

        case 'customer_save': {
            $in = json_in();
            $id = (int)($in['id'] ?? 0);
            $phone = norm_phone((string)($in['phone'] ?? ''));
            if (!preg_match('/^\d{8,15}$/', $phone)) json_out(['ok' => false, 'error' => 'رقم الموبايل مش صحيح'], 422);
            if (($ex = q1('SELECT id FROM customers WHERE phone=?', [$phone])) && (int)$ex['id'] !== $id) json_out(['ok' => false, 'error' => 'الرقم ده مسجل لعميل تاني'], 409);
            $row = ['name' => trim(mb_substr((string)($in['name'] ?? ''), 0, 60)) ?: null, 'phone' => $phone,
                'birthday' => preg_match('/^\d{4}-\d\d-\d\d$/', (string)($in['birthday'] ?? '')) ? $in['birthday'] : null,
                'note' => trim(mb_substr((string)($in['note'] ?? ''), 0, 300)), 'updated_at' => now()];
            if ($id) update('customers', $id, $row); else $id = insert('customers', $row + ['source' => 'pos', 'created_at' => now()]);
            if (!empty($in['address']) && is_array($in['address'])) address_save($id, $in['address'], (int)($in['address']['id'] ?? 0));
            audit($id ? 'customer.update' : 'customer.add', 'customer', $id);
            json_out(['ok' => true, 'customer' => pos_customer(q1('SELECT * FROM customers WHERE id=?', [$id]))]);
        }

        case 'address_save': {
            $in = json_in();
            $cid = (int)($in['customer_id'] ?? 0);
            if (!q1('SELECT id FROM customers WHERE id=?', [$cid])) json_out(['ok' => false, 'error' => 'العميل مش موجود'], 404);
            if (!empty($in['delete'])) q('DELETE FROM customer_addresses WHERE id=? AND customer_id=?', [(int)$in['id'], $cid]);
            else address_save($cid, $in, (int)($in['id'] ?? 0));
            json_out(['ok' => true, 'customer' => pos_customer(q1('SELECT * FROM customers WHERE id=?', [$cid]))]);
        }

        case 'recipe_save': {
            $in = json_in();
            $cid = (int)($in['customer_id'] ?? 0) ?: null;
            if ($cid && !q1('SELECT id FROM customers WHERE id=?', [$cid])) json_out(['ok' => false, 'error' => 'العميل مش موجود'], 404);
            if (!empty($in['delete'])) { q('UPDATE recipes SET active=0 WHERE id=? AND customer_id IS ?', [(int)$in['id'], $cid]); $rid = 0; }
            else $rid = recipe_save($cid, $in, (int)($in['id'] ?? 0), 'staff');
            audit('recipe.save', 'recipe', $rid ?: (int)($in['id'] ?? 0), ['customer' => $cid]);
            json_out(['ok' => true, 'id' => $rid, 'customer' => $cid ? pos_customer(q1('SELECT * FROM customers WHERE id=?', [$cid])) : null]);
        }

        case 'claim_code': { // activation code so an in-store customer can open a website account on the same number
            $in = json_in();
            $cid = (int)($in['customer_id'] ?? 0);
            $code = (string)random_int(100000, 999999);
            q('UPDATE customers SET claim_code=? WHERE id=?', [$code, $cid]);
            audit('customer.claim_code', 'customer', $cid);
            json_out(['ok' => true, 'code' => $code]);
        }

        case 'weighs': { // weighs printed on the Rongta scale, waiting for the cashier
            if ($_SERVER['REQUEST_METHOD'] === 'POST') {
                $in = json_in();
                $ids = array_map('intval', (array)($in['ids'] ?? []));
                $dev = mb_substr((string)($in['device'] ?? ''), 0, 20);
                if ($ids) {
                    $ph = implode(',', array_fill(0, count($ids), '?'));
                    if (($in['act'] ?? '') === 'take') q("UPDATE scale_weighs SET status='taken', taken_by=?, taken_at=? WHERE status='new' AND id IN ($ph)", array_merge([$dev, now()], $ids));
                    elseif (($in['act'] ?? '') === 'release') q("UPDATE scale_weighs SET status='new', taken_by=NULL, taken_at=NULL WHERE status='taken' AND id IN ($ph)", $ids);
                    elseif (($in['act'] ?? '') === 'dismiss') q("UPDATE scale_weighs SET status='dismissed', taken_at=? WHERE status='new' AND id IN ($ph)", array_merge([now()], $ids));
                }
            }
            $rows = qall("SELECT id, plu, product_id, name, grams, unit_price, total, weighed_at, status, taken_by FROM scale_weighs WHERE (status='new' AND received_at>=?) OR (status='taken' AND taken_at>=?) ORDER BY id DESC LIMIT 80",
                [date('Y-m-d H:i:s', time() - 12 * 3600), date('Y-m-d H:i:s', time() - 3600)]);
            $st = (array)setting('scale_link_status', []); $seen = (string)setting('scale_link_seen', '');
            $live = $seen !== '' && strtotime($seen) > time() - 150; // the bridge checks in every second, writes at most once a minute
            json_out(['ok' => true, 'weighs' => $rows, 'new' => count(array_filter($rows, fn($r) => $r['status'] === 'new')),
                'link' => ['live' => $live, 'ok' => $live && !empty($st['ok']), 'msg' => (string)($st['msg'] ?? ''), 'at' => (string)($st['at'] ?? '')]]);
        }
        case 'ping':
            json_out(['ok' => true, 'pending' => can('online.manage', $u) ? (int)qv("SELECT COUNT(*) FROM orders WHERE source='online' AND status='pending'") : 0, 'time' => now()]);
    }
    json_out(['ok' => false, 'error' => 'unknown action'], 400);
} catch (Throwable $e) {
    json_out(['ok' => false, 'error' => $e->getMessage()], 400);
}
