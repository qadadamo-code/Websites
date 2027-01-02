<?php
// Delivery: ordering apps and delivery companies (contracts, commissions, current accounts, settlements),
// drivers registered as employees (token link, live location), dispatch states. Every money event posts to the journal.
declare(strict_types=1);

const KJ_PARTNER_KINDS = [
    'orders' => 'تطبيق طلبات فقط (إحنا بنوصّل)',
    'orders_delivery' => 'تطبيق طلبات + توصيل',
    'delivery' => 'شركة توصيل فقط',
];
const KJ_DLV_STATUS = [
    'new' => 'مستني مندوب', 'assigned' => 'اتعيّن', 'picked' => 'خرج مع المندوب', 'delivered' => 'اتسلّم', 'failed' => 'ماتسلمش', 'returned' => 'رجع المحل', 'cancelled' => 'ملغي',
];
const KJ_CHANNELS = ['store' => 'المحل', 'phone' => 'تليفون', 'whatsapp' => 'واتساب', 'site' => 'الموقع', 'partner' => 'تطبيق طلبات'];

function partners(bool $activeOnly = true, ?array $kinds = null): array
{
    $rows = qall('SELECT * FROM delivery_partners' . ($activeOnly ? ' WHERE active=1' : '') . ' ORDER BY active DESC, name');
    return $kinds ? array_values(array_filter($rows, fn($p) => in_array($p['kind'], $kinds, true))) : $rows;
}
function partner(int $id): ?array { return $id ? q1('SELECT * FROM delivery_partners WHERE id=?', [$id]) : null; }

/** Each partner gets its own current account under 1450: debit = they owe us, credit = we owe them. */
function partner_account(int $pid): int
{
    $p = partner($pid);
    if (!$p) throw new RuntimeException('الشركة مش موجودة');
    if ((int)$p['account_id'] && qv('SELECT id FROM accounts WHERE id=?', [(int)$p['account_id']])) return (int)$p['account_id'];
    $code = '1450' . str_pad((string)$pid, 2, '0', STR_PAD_LEFT);
    $id = (int)qv('SELECT id FROM accounts WHERE code=?', [$code]) ?: insert('accounts', ['code' => $code, 'name' => 'حساب ' . $p['name'], 'type' => 'asset', 'parent_code' => '1450', 'is_cash' => 0, 'system' => 1, 'active' => 1]);
    q('UPDATE delivery_partners SET account_id=? WHERE id=?', [$id, $pid]);
    return $id;
}

function partner_save(array $in, int $id = 0): int
{
    $row = [
        'name' => trim((string)($in['name'] ?? '')), 'kind' => array_key_exists($in['kind'] ?? '', KJ_PARTNER_KINDS) ? $in['kind'] : 'orders',
        'phone' => trim((string)($in['phone'] ?? '')), 'contact' => trim((string)($in['contact'] ?? '')), 'email' => trim((string)($in['email'] ?? '')),
        'contract_no' => trim((string)($in['contract_no'] ?? '')), 'contract_from' => ($in['contract_from'] ?? '') ?: null, 'contract_to' => ($in['contract_to'] ?? '') ?: null,
        'commission_pct' => max(0, min(100, (float)($in['commission_pct'] ?? 0))), 'fee_per_order' => max(0, to_cents($in['fee_per_order'] ?? 0)),
        'collects_cash' => !empty($in['collects_cash']) ? 1 : 0, 'settle_days' => max(0, (int)($in['settle_days'] ?? 7)), 'store_ref' => trim((string)($in['store_ref'] ?? '')),
        'active' => !empty($in['active']) ? 1 : 0, 'note' => trim((string)($in['note'] ?? '')),
    ];
    if ($row['name'] === '') throw new RuntimeException('اكتب اسم الشركة');
    if ($id) { update('delivery_partners', $id, $row); audit('delivery.partner.edit', 'partner', $id); }
    else { $id = insert('delivery_partners', $row + ['created_at' => now()]); audit('delivery.partner.add', 'partner', $id); }
    $acc = partner_account($id);
    q('UPDATE accounts SET name=?, active=? WHERE id=?', ['حساب ' . $row['name'], $row['active'], $acc]);
    return $id;
}

/** Balance of the partner's account: >0 they owe us, <0 we owe them. */
function partner_balance(int $pid): int
{
    $acc = (int)qv('SELECT account_id FROM delivery_partners WHERE id=?', [$pid]);
    return $acc ? (int)qv('SELECT COALESCE(SUM(debit-credit),0) FROM journal_lines WHERE account_id=?', [$acc]) : 0;
}

/** What an ordering app takes from one order (percentage of the total + fixed fee). */
function partner_commission(array $p, int $total): int
{
    if ($p['kind'] === 'delivery') return 0;
    return (int)round($total * (float)$p['commission_pct'] / 100) + (int)$p['fee_per_order'];
}

function zones(bool $activeOnly = true): array { return qall('SELECT * FROM delivery_zones' . ($activeOnly ? ' WHERE active=1' : '') . ' ORDER BY sort, name'); }

function drivers(bool $activeOnly = true): array
{
    return qall('SELECT * FROM employees WHERE is_driver=1' . ($activeOnly ? ' AND active=1' : '') . ' ORDER BY name');
}
function driver_token(int $empId, bool $renew = false): string
{
    $t = (string)qv('SELECT driver_token FROM employees WHERE id=?', [$empId]);
    if ($t === '' || $renew) { $t = bin2hex(random_bytes(16)); q('UPDATE employees SET driver_token=? WHERE id=?', [$t, $empId]); }
    return $t;
}
function driver_by_token(string $t): ?array
{
    if (!preg_match('/^[a-f0-9]{32}$/', $t)) return null;
    $d = q1('SELECT * FROM employees WHERE driver_token=? AND is_driver=1 AND active=1', [$t]);
    return $d && hash_equals((string)$d['driver_token'], $t) ? $d : null;
}
function driver_link(int $empId): string { return kj_abs_url('driver/?t=' . driver_token($empId)); }

/** Cash a driver collected and still holds: delivered cash-on-delivery orders minus what he handed over. */
function driver_cash(int $empId): int
{
    $got = (int)qv("SELECT COALESCE(SUM(cod),0) FROM orders WHERE driver_id=? AND courier_id IS NULL AND dlv_status='delivered'", [$empId]);
    $back = (int)qv("SELECT COALESCE(SUM(amount),0) FROM delivery_settlements WHERE kind='driver' AND ref_id=?", [$empId]);
    return $got - $back;
}
/** Driver delivery fees in a month (added to the payroll). */
function driver_month(int $empId, string $month): array
{
    $f = $month . '-01 00:00:00'; $t = date('Y-m-t', strtotime($month . '-01')) . ' 23:59:59';
    $r = q1("SELECT COUNT(*) n, COALESCE(SUM(driver_fee),0) fee FROM orders WHERE driver_id=? AND dlv_status='delivered' AND delivered_at BETWEEN ? AND ?", [$empId, $f, $t]);
    return ['n' => (int)$r['n'], 'fee' => (int)$r['fee']];
}

/** Account a payment method posts to; 'partner' and 'cod' depend on the order. */
function order_pay_account(string $method, array $o): int
{
    if ($method === 'partner' && (int)$o['partner_id']) return partner_account((int)$o['partner_id']);
    if ($method === 'cod') return acc_id('1160');
    return pay_account($method);
}

/** After a partner order is paid: the app's commission is an expense and reduces what it owes us. */
function journal_partner_commission(int $orderId): void
{
    $o = q1('SELECT * FROM orders WHERE id=?', [$orderId]);
    if (!$o || !(int)$o['partner_id'] || $o['status'] !== 'paid') return;
    if (qv("SELECT id FROM journal WHERE ref_type='commission' AND ref_id=?", [$orderId])) return;
    $p = partner((int)$o['partner_id']);
    if (!$p) return;
    $c = partner_commission($p, (int)$o['total']);
    if ($c <= 0) return;
    q('UPDATE orders SET commission=? WHERE id=?', [$c, $orderId]);
    post_journal('عمولة ' . $p['name'] . ' على ' . $o['code'], [[acc_id('6710'), $c, 0], [partner_account((int)$p['id']), 0, $c]], 'commission', $orderId);
}

function dlv_log(int $oid, string $status, array $x = []): void
{
    insert('delivery_events', ['order_id' => $oid, 'status' => $status, 'at' => now(), 'user_id' => user()['id'] ?? null, 'emp_id' => $x['emp'] ?? null,
        'lat' => $x['lat'] ?? null, 'lng' => $x['lng'] ?? null, 'note' => isset($x['note']) ? mb_substr((string)$x['note'], 0, 300) : null]);
}

/** Assign a driver (employee) or a delivery company to a delivery order. */
function dlv_assign(int $oid, ?int $driver, ?int $courier, ?int $zone): void
{
    $o = q1('SELECT * FROM orders WHERE id=?', [$oid]);
    if (!$o || $o['fulfil'] !== 'delivery') throw new RuntimeException('الطلب مش توصيل');
    if (in_array($o['dlv_status'], ['delivered', 'cancelled'], true)) throw new RuntimeException('الطلب خلص خلاص');
    $z = $zone ? q1('SELECT * FROM delivery_zones WHERE id=?', [$zone]) : null;
    $d = $driver ? q1('SELECT * FROM employees WHERE id=? AND is_driver=1', [$driver]) : null;
    $c = $courier ? partner($courier) : null;
    if ($driver && !$d) throw new RuntimeException('السائق مش موجود');
    if ($courier && (!$c || $c['kind'] === 'orders')) throw new RuntimeException('اختار شركة توصيل');
    $driverFee = $d ? ((int)$d['driver_fee'] ?: (int)($z['driver_fee'] ?? 0)) : 0;
    // A delivery-only company charges per trip; an app that also delivers is already paid by its commission.
    $courierFee = $c && $c['kind'] === 'delivery' ? ((int)($z['courier_fee'] ?? 0) ?: (int)$c['fee_per_order']) : 0;
    $st = ($d || $c) ? 'assigned' : 'new';
    q('UPDATE orders SET driver_id=?, courier_id=?, zone_id=?, driver_fee=?, courier_fee=?, dlv_status=?, assigned_at=?, updated_at=? WHERE id=?',
        [$d ? (int)$d['id'] : null, $c ? (int)$c['id'] : null, $z ? (int)$z['id'] : null, $driverFee, $courierFee, $st, $st === 'assigned' ? now() : null, now(), $oid]);
    dlv_log($oid, $st, ['note' => $d ? 'السائق: ' . $d['name'] : ($c ? 'شركة التوصيل: ' . $c['name'] : 'بدون مندوب')]);
    audit('delivery.assign', 'order', $oid, ['driver' => $driver, 'courier' => $courier]);
}

/**
 * Move a delivery forward. picked = left the shop, delivered = handed to the customer (an unpaid website order is completed
 * as cash on delivery), failed/returned = back to the shop (the manager refunds or re-sends).
 */
function dlv_set(int $oid, string $status, array $x = []): void
{
    if (!isset(KJ_DLV_STATUS[$status])) throw new RuntimeException('حالة غير معروفة');
    $o = q1('SELECT * FROM orders WHERE id=?', [$oid]);
    if (!$o || $o['fulfil'] !== 'delivery') throw new RuntimeException('الطلب مش توصيل');
    if (in_array($o['dlv_status'], ['delivered', 'cancelled'], true)) throw new RuntimeException('الطلب خلص خلاص');
    $pdo = db();
    $own = !$pdo->inTransaction();
    if ($own) $pdo->beginTransaction();
    try {
        $set = ['dlv_status' => $status, 'updated_at' => now()];
        if ($status === 'picked') {
            $set['picked_at'] = now();
            if ($o['source'] === 'online' && in_array($o['status'], ['pending', 'accepted', 'ready'], true)) $set['status'] = 'out';
        }
        if ($status === 'delivered') {
            $set['delivered_at'] = now();
            if ($o['source'] === 'online' && $o['status'] !== 'paid') {
                // Website order paid at the door: the money is with the driver (or the delivery company) until it is settled.
                complete_online_order($oid, 'cod', null);
                q('UPDATE orders SET cod=total WHERE id=?', [$oid]);
            }
            $o = q1('SELECT * FROM orders WHERE id=?', [$oid]);
            $c = (int)$o['courier_id'] ? partner((int)$o['courier_id']) : null;
            if ($c) {
                $acc = partner_account((int)$c['id']);
                if ((int)$o['courier_fee'] > 0) post_journal('رسوم توصيل ' . $c['name'] . ' · ' . $o['code'], [[acc_id('6720'), (int)$o['courier_fee'], 0], [$acc, 0, (int)$o['courier_fee']]], 'courier', $oid);
                if ((int)$o['cod'] > 0) post_journal('تحصيل ' . $c['name'] . ' من العميل · ' . $o['code'], [[$acc, (int)$o['cod'], 0], [acc_id('1160'), 0, (int)$o['cod']]], 'courier_cod', $oid);
            }
        }
        update('orders', $oid, $set);
        dlv_log($oid, $status, $x);
        if ($own) $pdo->commit();
    } catch (Throwable $e) {
        if ($own) $pdo->rollBack();
        throw $e;
    }
    audit('delivery.' . $status, 'order', $oid);
    if ($o['source'] === 'online' && function_exists('wa_order_event')) {
        if ($status === 'picked' && ($set['status'] ?? '') === 'out') wa_order_event($oid, 'out');
        if ($status === 'delivered') wa_order_event($oid, 'paid');
    }
}

/** Money between us and a partner. dir in = they paid us, out = we paid them. */
function settle_partner(int $pid, int $amount, string $dir, int $cashAcc, string $note): int
{
    $p = partner($pid);
    if (!$p || $amount <= 0) throw new RuntimeException('اختار الشركة واكتب المبلغ');
    if (!q1('SELECT id FROM accounts WHERE id=? AND is_cash=1', [$cashAcc])) throw new RuntimeException('اختار الخزنة أو البنك');
    $acc = partner_account($pid);
    $sid = insert('delivery_settlements', ['kind' => 'partner', 'ref_id' => $pid, 'amount' => $dir === 'out' ? -$amount : $amount, 'account_id' => $cashAcc, 'note' => $note, 'at' => now(), 'user_id' => user()['id'] ?? null]);
    $jid = post_journal(($dir === 'out' ? 'دفعنا لـ ' : 'استلمنا من ') . $p['name'] . ($note ? ' · ' . $note : ''),
        $dir === 'out' ? [[$acc, $amount, 0], [$cashAcc, 0, $amount]] : [[$cashAcc, $amount, 0], [$acc, 0, $amount]], 'settlement', $sid);
    update('delivery_settlements', $sid, ['journal_id' => $jid]);
    audit('delivery.settle.partner', 'partner', $pid, ['amount' => $amount, 'dir' => $dir]);
    return $sid;
}

/** A driver hands over the cash he collected. */
function settle_driver(int $empId, int $amount, int $cashAcc, string $note): int
{
    $d = q1('SELECT * FROM employees WHERE id=? AND is_driver=1', [$empId]);
    if (!$d || $amount <= 0) throw new RuntimeException('اختار السائق واكتب المبلغ');
    if (!q1('SELECT id FROM accounts WHERE id=? AND is_cash=1', [$cashAcc])) throw new RuntimeException('اختار الخزنة أو الدرج');
    $has = driver_cash($empId);
    if ($amount > $has) throw new RuntimeException('المبلغ أكبر من الكاش اللي مع ' . $d['name'] . ' (' . money($has) . ')');
    $sid = insert('delivery_settlements', ['kind' => 'driver', 'ref_id' => $empId, 'amount' => $amount, 'account_id' => $cashAcc, 'note' => $note, 'at' => now(), 'user_id' => user()['id'] ?? null]);
    $jid = post_journal('توريد نقدية من السائق ' . $d['name'] . ($note ? ' · ' . $note : ''), [[$cashAcc, $amount, 0], [acc_id('1160'), 0, $amount]], 'settlement', $sid);
    update('delivery_settlements', $sid, ['journal_id' => $jid]);
    audit('delivery.settle.driver', 'employee', $empId, ['amount' => $amount]);
    return $sid;
}

/** Orders on the delivery board (open ones + today's finished ones). */
function dlv_board(): array
{
    return qall("SELECT o.*, e.name driver_name, e.phone driver_phone, p.name courier_name, pp.name partner_name, z.name zone_name
        FROM orders o LEFT JOIN employees e ON e.id=o.driver_id LEFT JOIN delivery_partners p ON p.id=o.courier_id LEFT JOIN delivery_partners pp ON pp.id=o.partner_id LEFT JOIN delivery_zones z ON z.id=o.zone_id
        WHERE o.fulfil='delivery' AND o.status NOT IN ('void') AND (o.dlv_status IN ('new','assigned','picked','failed') OR o.delivered_at>=?)
        ORDER BY CASE COALESCE(o.dlv_status,'new') WHEN 'new' THEN 0 WHEN 'failed' THEN 1 WHEN 'assigned' THEN 2 WHEN 'picked' THEN 3 ELSE 4 END, o.id DESC LIMIT 200", [today() . ' 00:00:00']);
}

/** Absolute URL inside the app (for driver links shared on WhatsApp). */
function kj_abs_url(string $path): string
{
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
    $host = $_SERVER['HTTP_HOST'] ?? 'localhost';
    return ($https ? 'https://' : 'http://') . $host . kj_base_path() . ltrim($path, '/');
}
