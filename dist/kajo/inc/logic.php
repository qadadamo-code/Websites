<?php
// Business logic: stock (FIFO lots, kits), orders, payments, refunds, shifts, customers, roasting.
declare(strict_types=1);
require_once __DIR__ . '/boot.php';
require_once __DIR__ . '/pricing.php';
require_once __DIR__ . '/finance.php';
require_once __DIR__ . '/acct.php';
require_once __DIR__ . '/phase3.php';
require_once __DIR__ . '/delivery.php';
require_once __DIR__ . '/posctl.php';
require_once __DIR__ . '/vouchers.php';
require_once __DIR__ . '/wa.php';
require_once __DIR__ . '/eta.php';

const KJ_MOVE_TYPES = [
    'sale' => 'بيع', 'refund' => 'مرتجع', 'purchase' => 'استلام', 'roast_in' => 'ناتج تحميص', 'roast_out' => 'خامة تحميص',
    'adjust' => 'تسوية جرد', 'waste' => 'هالك', 'pack_in' => 'تعبئة (ناتج)', 'pack_out' => 'تعبئة (خامة)', 'opening' => 'رصيد أول المدة',
    'transfer_out' => 'تحويل (خارج)', 'transfer_in' => 'تحويل (داخل)',
];
const KJ_ORDER_STATUS = [
    'paid' => 'مدفوعة', 'void' => 'لاغية', 'refunded' => 'مرتجعة', 'refund' => 'مستند مرتجع',
    'pending' => 'جديد', 'accepted' => 'بيتحضّر', 'ready' => 'جاهز', 'out' => 'مع المندوب', 'cancelled' => 'ملغي',
];

function product(int $id): ?array { return q1('SELECT * FROM products WHERE id=?', [$id]); }

/** Stock of a product: all warehouses, or one ($wh). */
function stock_of(int $productId, ?int $wh = null): float
{
    return round((float)($wh ? qv('SELECT COALESCE(SUM(qty),0) FROM stock_moves WHERE product_id=? AND wh_id=?', [$productId, $wh])
        : qv('SELECT COALESCE(SUM(qty),0) FROM stock_moves WHERE product_id=?', [$productId])), 3);
}
function stock_map(?int $wh = null): array
{
    $m = [];
    $rows = $wh ? qall('SELECT product_id, ROUND(SUM(qty),3) s FROM stock_moves WHERE wh_id=? GROUP BY product_id', [$wh]) : qall('SELECT product_id, ROUND(SUM(qty),3) s FROM stock_moves GROUP BY product_id');
    foreach ($rows as $r) $m[(int)$r['product_id']] = (float)$r['s'];
    return $m;
}
/** [product_id => [wh_id => qty]] */
function stock_grid(): array
{
    $m = [];
    foreach (qall('SELECT product_id, wh_id, ROUND(SUM(qty),3) s FROM stock_moves GROUP BY product_id, wh_id') as $r) $m[(int)$r['product_id']][(int)$r['wh_id']] = (float)$r['s'];
    return $m;
}

/** Add stock as a new lot (purchase, roast output, opening, positive adjustment). Updates weighted average cost. */
function stock_in(int $productId, float $qty, int $unitCost, string $type, array $opt = []): int
{
    $p = product($productId);
    if (!$p || $qty <= 0) throw new RuntimeException('كمية غير صحيحة');
    $have = max(0.0, stock_of($productId));
    $wh = (int)($opt['wh'] ?? wh_for('pos'));
    if ($unitCost > 0 && empty($opt['keep_avg'])) {
        $avg = $have > 0 ? (int)round(($have * (int)$p['cost'] + $qty * $unitCost) / ($have + $qty)) : $unitCost;
        q('UPDATE products SET cost=?, updated_at=? WHERE id=?', [$avg, now(), $productId]);
    } elseif ($unitCost <= 0) {
        $unitCost = (int)$p['cost'];
    }
    $made = $opt['made_on'] ?? today();
    $exp = $opt['expires_on'] ?? ((int)$p['shelf_days'] > 0 ? date('Y-m-d', strtotime($made . ' +' . (int)$p['shelf_days'] . ' days')) : null);
    $lot = insert('lots', [
        'product_id' => $productId, 'wh_id' => $wh, 'code' => $opt['lot_code'] ?? lot_code($productId), 'qty_in' => $qty, 'qty_left' => $qty, 'unit_cost' => $unitCost,
        'made_on' => $made, 'expires_on' => $exp, 'source' => $type, 'note' => $opt['note'] ?? '', 'created_at' => now(),
    ]);
    insert('stock_moves', ['product_id' => $productId, 'lot_id' => $lot, 'wh_id' => $wh, 'qty' => $qty, 'unit_cost' => $unitCost, 'type' => $type,
        'ref_type' => $opt['ref_type'] ?? null, 'ref_id' => $opt['ref_id'] ?? null, 'note' => $opt['note'] ?? '', 'user_id' => $opt['user_id'] ?? user()['id'] ?? null, 'at' => $opt['at'] ?? now()]);
    return $lot;
}

function lot_code(int $productId): string
{
    $n = (int)qv('SELECT COUNT(*) FROM lots WHERE product_id=? AND made_on=?', [$productId, today()]) + 1;
    return date('ymd') . '-' . $productId . '-' . $n;
}

/** Remove stock FIFO by lot (oldest expiry first). Kits consume their components. Returns total cost in piastres. */
function stock_out(int $productId, float $qty, string $type, array $opt = []): int
{
    $p = product($productId);
    if (!$p || $qty <= 0) return 0;
    $comps = json_decode($p['components'] ?: '[]', true) ?: [];
    if ($comps) {
        $cost = 0;
        foreach ($comps as $c) $cost += stock_out((int)$c['id'], (float)$c['qty'] * $qty, $type, $opt);
        return $cost;
    }
    if (!(int)$p['track']) return (int)round((int)$p['cost'] * $qty);
    $left = $qty;
    $cost = 0;
    $uid = $opt['user_id'] ?? (user()['id'] ?? null);
    $wh = (int)($opt['wh'] ?? wh_for('pos'));
    $lots = qall('SELECT * FROM lots WHERE product_id=? AND wh_id=? AND qty_left>0 ORDER BY COALESCE(expires_on,"9999"), id', [$productId, $wh]);
    foreach ($lots as $l) {
        if ($left <= 0.0000001) break;
        $take = min($left, (float)$l['qty_left']);
        q('UPDATE lots SET qty_left=ROUND(qty_left-?,4) WHERE id=?', [$take, $l['id']]);
        insert('stock_moves', ['product_id' => $productId, 'lot_id' => $l['id'], 'wh_id' => $wh, 'qty' => -$take, 'unit_cost' => (int)$l['unit_cost'], 'type' => $type,
            'ref_type' => $opt['ref_type'] ?? null, 'ref_id' => $opt['ref_id'] ?? null, 'note' => $opt['note'] ?? '', 'user_id' => $uid, 'at' => $opt['at'] ?? now()]);
        $cost += (int)round($take * (int)$l['unit_cost']);
        $left -= $take;
    }
    if ($left > 0.0000001) { // sold more than recorded stock: keep the sale, stock goes negative until the next count
        insert('stock_moves', ['product_id' => $productId, 'lot_id' => null, 'wh_id' => $wh, 'qty' => -$left, 'unit_cost' => (int)$p['cost'], 'type' => $type,
            'ref_type' => $opt['ref_type'] ?? null, 'ref_id' => $opt['ref_id'] ?? null, 'note' => trim(($opt['note'] ?? '') . ' (بدون دفعة)'), 'user_id' => $uid, 'at' => $opt['at'] ?? now()]);
        $cost += (int)round($left * (int)$p['cost']);
    }
    return $cost;
}

/** Roast (or pack) X kg of an input into Y kg of an output. Records loss %, output lot with roast date and true unit cost. */
function do_roast(int $inId, float $inQty, int $outId, float $outQty, string $level, string $note, string $kind = 'roast', ?int $wh = null): array
{
    $wh = $wh ?: wh_for('roast');
    if ($inQty <= 0 || $outQty <= 0) throw new RuntimeException('اكتب الوزن الداخل والخارج');
    if ($outQty > $inQty * 1.02 && $kind === 'roast') throw new RuntimeException('الوزن بعد التحميص لازم يكون أقل من قبل التحميص');
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $code = ($kind === 'roast' ? 'R' : 'P') . date('ymd') . '-' . ((int)qv('SELECT COUNT(*) FROM roasts WHERE at>=?', [today()]) + 1);
        $rid = insert('roasts', ['code' => $code, 'kind' => $kind, 'in_product_id' => $inId, 'in_qty' => $inQty, 'out_product_id' => $outId, 'out_qty' => $outQty,
            'loss_pct' => round((1 - $outQty / $inQty) * 100, 2), 'level' => $level, 'note' => $note, 'user_id' => user()['id'] ?? null, 'at' => now(), 'wh_id' => $wh]);
        $inCost = stock_out($inId, $inQty, $kind === 'roast' ? 'roast_out' : 'pack_out', ['ref_type' => 'roast', 'ref_id' => $rid, 'note' => $code, 'wh' => $wh]);
        $unit = (int)round($inCost / $outQty);
        $lot = stock_in($outId, $outQty, $unit, $kind === 'roast' ? 'roast_in' : 'pack_in', ['ref_type' => 'roast', 'ref_id' => $rid, 'note' => $code, 'lot_code' => $code, 'wh' => $wh]);
        q('UPDATE roasts SET unit_cost=?, lot_id=? WHERE id=?', [$unit, $lot, $rid]);
        $pdo->commit();
        audit($kind, 'roast', $rid, ['in' => $inId, 'in_qty' => $inQty, 'out' => $outId, 'out_qty' => $outQty]);
        return q1('SELECT * FROM roasts WHERE id=?', [$rid]);
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }
}

function upsert_customer(?string $name, ?string $phone, string $source = 'pos', bool $touch = true): ?int
{
    $phone = norm_phone($phone);
    if (strlen($phone) < 8) return null;
    $c = q1('SELECT id, name FROM customers WHERE phone=?', [$phone]);
    if ($c) {
        // $touch=false (website guest): link the order to the existing customer but never edit their saved profile
        if ($touch && $name && !$c['name']) q('UPDATE customers SET name=?, updated_at=? WHERE id=?', [$name, now(), $c['id']]);
        return (int)$c['id'];
    }
    return insert('customers', ['name' => $name ?: null, 'phone' => $phone, 'source' => $source, 'created_at' => now(), 'updated_at' => now()]);
}

/** Normalise and price order lines. When $trustPrices is false (website), prices come from the catalogue. */
function build_lines(array $lines, bool $trustPrices): array
{
    $out = [];
    foreach ($lines as $l) {
        $pid = (int)($l['product_id'] ?? 0);
        $p = $pid ? product($pid) : null;
        $qty = round((float)($l['qty'] ?? 0), 3);
        if ($qty <= 0) continue;
        if (!$p && !empty($l['parts'])) { // coffee recipe / blend line
            $parts = is_array($l['parts']) ? $l['parts'] : (json_decode((string)$l['parts'], true) ?: []);
            try { $parts = recipe_parts($parts); } catch (Throwable $e) { if (!$trustPrices) continue; }
            $kg = $trustPrices ? (int)($l['price'] ?? 0) : recipe_kg_price($parts, (array)($l['extras'] ?? []));
            if ($kg <= 0) $kg = recipe_kg_price($parts);
            $gross = (int)round($kg * $qty);
            $disc = $trustPrices ? min($gross, max(0, (int)($l['discount'] ?? 0))) : 0;
            $out[] = ['product_id' => null, 'recipe_id' => (int)($l['recipe_id'] ?? 0) ?: null, 'name' => mb_substr((string)($l['name'] ?? 'خلطة'), 0, 80), 'unit' => 'kg', 'qty' => $qty,
                'price' => $kg, 'discount' => $disc, 'total' => $gross - $disc, 'note' => mb_substr((string)($l['note'] ?? ''), 0, 200),
                'parts' => json_encode(array_map(fn($x) => ['id' => (int)$x['id'], 'pct' => (float)$x['pct']], $parts))];
            continue;
        }
        if (!$p && !$trustPrices) continue;
        $unit = $p['unit'] ?? ($l['unit'] ?? 'pc');
        if ($trustPrices) {
            $price = (int)($l['price'] ?? ($p ? unit_price($p) : 0));
            $disc = max(0, (int)($l['discount'] ?? 0));
            $gross = (int)round($price * $qty);
        } else {
            [$price, $gross, $disc] = price_line($p, $qty);
        }
        $out[] = ['product_id' => $p ? (int)$p['id'] : null, 'name' => $p ? $p['name_ar'] : mb_substr((string)($l['name'] ?? 'صنف'), 0, 80),
            'unit' => $unit, 'qty' => $qty, 'price' => $price, 'discount' => min($disc, $gross), 'total' => $gross - min($disc, $gross), 'note' => mb_substr((string)($l['note'] ?? ''), 0, 160), 'recipe_id' => null, 'parts' => null];
    }
    return $out;
}

function next_online_code(): string
{
    $n = (int)qv("SELECT COUNT(*) FROM orders WHERE source='online' AND created_at>=?", [today()]) + 1;
    return 'W' . date('md') . '-' . str_pad((string)$n, 3, '0', STR_PAD_LEFT);
}

/**
 * Save a POS order synced from a device (idempotent on uuid).
 * Rule from the client: an order with no items is never "open": it is stored as void.
 */
function save_pos_order(array $o, array $u): array
{
    $uuid = preg_replace('/[^a-f0-9\-]/', '', strtolower((string)($o['uuid'] ?? '')));
    if (strlen($uuid) < 20) throw new RuntimeException('uuid');
    if ($ex = q1('SELECT id, code, status FROM orders WHERE uuid=?', [$uuid])) return $ex + ['dup' => true];

    $lines = build_lines($o['lines'] ?? [], true);
    $status = ($o['status'] ?? 'paid') === 'void' || !$lines ? 'void' : 'paid';
    $subtotal = array_sum(array_column($lines, 'total'));
    $discount = min($subtotal, max(0, (int)($o['discount'] ?? 0)));
    $ptsWanted = max(0, (int)($o['points'] ?? 0));
    $ptsValue = min($subtotal - $discount, max(0, (int)($o['points_value'] ?? 0)));
    $total = $subtotal - $discount - $ptsValue;
    $fulfil = in_array($o['fulfil'] ?? '', ['counter', 'delivery', 'pickup'], true) ? $o['fulfil'] : 'counter';
    $partner = partner((int)($o['partner_id'] ?? 0));
    if ($partner && $partner['kind'] === 'delivery') $partner = null; // delivery-only companies don't bring orders
    $channel = $partner ? 'partner' : (array_key_exists($o['channel'] ?? '', KJ_CHANNELS) && ($o['channel'] ?? '') !== 'partner' ? $o['channel'] : 'store');
    $pays = [];
    foreach (($o['payments'] ?? []) as $p) {
        $m = (string)($p['method'] ?? 'cash');
        $a = (int)($p['amount'] ?? 0);
        $ok = isset(setting('pay_methods', [])[$m]) || ($m === 'partner' && $partner) || ($m === 'cod' && $fulfil === 'delivery') || ($m === 'credit_note' && trim((string)($p['ref'] ?? '')) !== '');
        if ($a > 0 && $ok) $pays[] = ['method' => $m, 'amount' => $a, 'ref' => mb_substr((string)($p['ref'] ?? ''), 0, 60)];
    }
    $cod = array_sum(array_map(fn($p) => $p['method'] === 'cod' ? $p['amount'] : 0, $pays));
    $paid = array_sum(array_column($pays, 'amount'));
    if ($status === 'paid' && $paid < $total) throw new RuntimeException('المدفوع أقل من الإجمالي في ' . ($o['code'] ?? ''));

    $shiftId = null;
    if (!empty($o['shift_uuid'])) $shiftId = (int)qv('SELECT id FROM shifts WHERE uuid=?', [$o['shift_uuid']]) ?: null;
    $at = preg_match('/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/', (string)($o['created_at'] ?? '')) ? $o['created_at'] : now();

    $pdo = db();
    $pdo->beginTransaction();
    try {
        $cid = (int)($o['customer']['id'] ?? 0) ?: null;
        if ($cid && !q1('SELECT id FROM customers WHERE id=?', [$cid])) $cid = null;
        $cid = $cid ?: upsert_customer($o['customer']['name'] ?? null, $o['customer']['phone'] ?? null);
        $whPos = (int)($o['wh'] ?? 0) ?: wh_for('pos');
        $oid = insert('orders', [
            'uuid' => $uuid, 'code' => mb_substr((string)($o['code'] ?? 'POS'), 0, 30), 'source' => 'pos', 'status' => $status,
            'customer_id' => $cid, 'customer_name' => $o['customer']['name'] ?? null, 'customer_phone' => $o['customer']['phone'] ?? null,
            'cashier_id' => $u['id'], 'shift_id' => $shiftId, 'device' => mb_substr((string)($o['device'] ?? ''), 0, 20), 'branch_id' => (int)($u['branch_id'] ?? 1) ?: 1,
            'subtotal' => $subtotal, 'discount' => $discount, 'total' => $status === 'paid' ? $total : 0, 'paid' => $status === 'paid' ? $paid : 0,
            'change_due' => $status === 'paid' ? max(0, $paid - $total) : 0, 'note' => mb_substr((string)($o['note'] ?? ''), 0, 300),
            'pay_method' => $pays ? (count($pays) > 1 ? 'split' : $pays[0]['method']) : null, 'wh_id' => $whPos,
            'channel' => $channel, 'partner_id' => $partner ? (int)$partner['id'] : null, 'ext_ref' => mb_substr(trim((string)($o['ext_ref'] ?? '')), 0, 40) ?: null,
            'dlv_status' => $fulfil === 'delivery' && $status === 'paid' ? 'new' : null, 'cod' => $status === 'paid' ? $cod : 0,
            'fulfil' => $fulfil, 'address' => mb_substr((string)($o['address'] ?? ''), 0, 300) ?: null,
            'address_id' => (int)($o['address_id'] ?? 0) ?: null, 'promos' => !empty($o['promos']) ? json_encode(array_slice((array)$o['promos'], 0, 10), JSON_UNESCAPED_UNICODE) : null, 'void_reason' => $status === 'void' ? ($o['void_reason'] ?? ($lines ? 'إلغاء من الكاشير' : 'طلب بدون أصناف')) : null,
            'created_at' => $at, 'paid_at' => $status === 'paid' ? $at : null, 'updated_at' => now(),
        ]);
        $cost = 0;
        foreach ($lines as $l) {
            $lc = 0;
            if ($status === 'paid') $lc = line_stock_out($l, ['ref_type' => 'order', 'ref_id' => $oid, 'user_id' => $u['id'], 'at' => $at, 'wh' => $whPos]);
            $cost += $lc;
            insert('order_lines', $l + ['order_id' => $oid, 'cost' => $lc]);
        }
        if ($status === 'paid') {
            $change = max(0, $paid - $total);
            foreach ($pays as $p) {
                $amt = $p['amount'];
                if ($p['method'] === 'cash' && $change > 0) { $d = min($change, $amt); $amt -= $d; $change -= $d; } // store net cash kept
                insert('payments', ['order_id' => $oid, 'method' => $p['method'], 'amount' => $amt, 'ref' => $p['ref'], 'shift_id' => $shiftId, 'at' => $at]);
                if ($p['method'] === 'credit_note') { // store credit from an earlier return
                    $cn = q1('SELECT * FROM credit_notes WHERE code=?', [strtoupper($p['ref'])]);
                    if (!$cn) throw new RuntimeException('إشعار المرتجع ' . $p['ref'] . ' مش موجود');
                    if ((int)$cn['left_amount'] < $amt) audit('credit_note.over', 'order', $oid, ['code' => $cn['code'], 'left' => (int)$cn['left_amount'], 'used' => $amt]);
                    q('UPDATE credit_notes SET left_amount=MAX(0,left_amount-?) WHERE id=?', [$amt, $cn['id']]);
                }
            }
            q('UPDATE orders SET cost=? WHERE id=?', [$cost, $oid]);
            if ($cid && $ptsWanted > 0) {
                [$used, $val] = loyalty_redeem($cid, $ptsWanted, $subtotal - $discount, $oid);
                if ($val !== $ptsValue) { // balance changed while offline: keep the sale, book the difference as discount
                    $discount += max(0, $ptsValue - $val);
                }
                q('UPDATE orders SET points_used=?, points_value=?, discount=? WHERE id=?', [$used, $val, $discount, $oid]);
            }
            if ($cid) loyalty_order_paid($cid, $oid, $total, 'pos');
            foreach (($o['lines'] ?? []) as $l) {
                if (!empty($l['label'])) q("UPDATE scale_labels SET status='sold', order_id=?, used_at=? WHERE code=? AND status='printed'", [$oid, $at, (string)$l['label']]);
                if (!empty($l['weigh'])) q("UPDATE scale_weighs SET status='sold', order_id=? WHERE id=?", [$oid, (int)$l['weigh']]);
            }
            if (!empty($o['offer_id'])) q('UPDATE offers SET uses=uses+1 WHERE id=?', [(int)$o['offer_id']]);
            if (!empty($o['offer_id']) || !empty($o['coupon'])) q('UPDATE orders SET offer_id=?, coupon=? WHERE id=?', [(int)($o['offer_id'] ?? 0) ?: null, mb_substr((string)($o['coupon'] ?? ''), 0, 30) ?: null, $oid]);
            journal_order($oid);
            journal_partner_commission($oid);
            if ($fulfil === 'delivery') {
                dlv_log($oid, 'new', ['note' => 'من الكاشير']);
                // The app brings its own driver: the order goes straight to it.
                if ($partner && $partner['kind'] === 'orders_delivery') dlv_assign($oid, null, (int)$partner['id'], null);
            }
        }
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }
    if (!empty($o['approvals'])) approvals_mark_used((array)$o['approvals'], (string)($o['code'] ?? ''));
    if ($status === 'void') audit('order.void', 'order', $oid, ['code' => $o['code'] ?? '', 'reason' => $o['void_reason'] ?? '']);
    return ['id' => $oid, 'code' => $o['code'] ?? '', 'status' => $status];
}

function customer_earn(int $cid, int $total, int $orderId = 0, string $channel = 'pos'): void
{
    loyalty_order_paid($cid, $orderId, $total, $channel);
}

/** Full refund of a paid order: negative refund document, stock back to a fresh lot, cash out of the current shift. */
function refund_order(int $orderId, string $reason, string $method, ?int $shiftId): array
{
    $o = q1('SELECT * FROM orders WHERE id=?', [$orderId]);
    if (!$o || $o['status'] !== 'paid') throw new RuntimeException('الفاتورة مش مدفوعة أو اترجعت قبل كده');
    if ((float)qv('SELECT COALESCE(SUM(returned_qty),0) FROM order_lines WHERE order_id=?', [$orderId]) > 0) throw new RuntimeException('الفاتورة دي اترجع منها جزء. كمّل المرتجع من شاشة الكاشير (مرتجع جزئي)');
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $rid = insert('orders', [
            'uuid' => uuid4(), 'code' => 'RF-' . $o['code'], 'source' => $o['source'], 'status' => 'refund', 'customer_id' => $o['customer_id'],
            'customer_name' => $o['customer_name'], 'customer_phone' => $o['customer_phone'], 'cashier_id' => user()['id'], 'shift_id' => $shiftId,
            'subtotal' => -(int)$o['subtotal'], 'discount' => -(int)$o['discount'], 'delivery_fee' => -(int)$o['delivery_fee'], 'total' => -(int)$o['total'],
            'paid' => -(int)$o['total'], 'cost' => -(int)$o['cost'], 'pay_method' => $method, 'void_reason' => $reason, 'refund_of' => $orderId, 'branch_id' => (int)($o['branch_id'] ?? 1),
            'created_at' => now(), 'paid_at' => now(), 'updated_at' => now(),
        ]);
        foreach (qall('SELECT * FROM order_lines WHERE order_id=?', [$orderId]) as $l) {
            insert('order_lines', ['order_id' => $rid, 'product_id' => $l['product_id'], 'name' => $l['name'], 'unit' => $l['unit'], 'qty' => -(float)$l['qty'],
                'price' => $l['price'], 'discount' => -(int)$l['discount'], 'total' => -(int)$l['total'], 'cost' => -(int)$l['cost'], 'recipe_id' => $l['recipe_id'], 'parts' => $l['parts']]);
            if ((float)$l['qty'] > 0) {
                foreach (line_parts($l) as [$pid, $qq]) {
                    $pp = product($pid);
                    if ($pp && (int)$pp['track']) stock_in($pid, $qq, (int)$pp['cost'], 'refund', ['ref_type' => 'order', 'ref_id' => $rid, 'note' => 'مرتجع ' . $o['code'], 'wh' => (int)($o['wh_id'] ?: wh_for($o['source'] === 'online' ? 'online' : 'pos')), 'keep_avg' => true]);
                }
            }
        }
        insert('payments', ['order_id' => $rid, 'method' => $method, 'amount' => -(int)$o['total'], 'ref' => 'refund', 'shift_id' => $shiftId, 'at' => now()]);
        q("UPDATE orders SET status='refunded', updated_at=? WHERE id=?", [now(), $orderId]);
        q('UPDATE order_lines SET returned_qty=qty WHERE order_id=?', [$orderId]);
        journal_order($rid);
        if ($o['customer_id']) {
            $cid = (int)$o['customer_id'];
            if ((int)$o['points_earned']) loyalty_add($cid, -(int)$o['points_earned'], 'refund', $rid, 'إلغاء نقاط ' . $o['code']);
            if ((int)$o['points_used']) loyalty_add($cid, (int)$o['points_used'], 'refund', $rid, 'رجوع نقاط مستخدمة ' . $o['code']);
            q('UPDATE customers SET total_spent=MAX(0,total_spent-?), orders_count=MAX(0,orders_count-1) WHERE id=?', [(int)$o['total'], $cid]);
        }
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }
    audit('order.refund', 'order', $orderId, ['reason' => $reason, 'refund_id' => $rid]);
    return ['refund_id' => $rid];
}

/** Cash the drawer should hold for a shift right now. */
function shift_expected(int $shiftId): int
{
    $s = q1('SELECT * FROM shifts WHERE id=?', [$shiftId]);
    if (!$s) return 0;
    $cash = (int)qv("SELECT COALESCE(SUM(amount),0) FROM payments WHERE shift_id=? AND method='cash'", [$shiftId]);
    $in = (int)qv("SELECT COALESCE(SUM(amount),0) FROM cash_moves WHERE shift_id=? AND type='in'", [$shiftId]);
    $out = (int)qv("SELECT COALESCE(SUM(amount),0) FROM cash_moves WHERE shift_id=? AND type IN ('out','expense','drop')", [$shiftId]);
    return (int)$s['opening_cash'] + $cash + $in - $out;
}

function shift_summary(int $shiftId): array
{
    $s = q1('SELECT s.*, u.name user_name FROM shifts s LEFT JOIN users u ON u.id=s.user_id WHERE s.id=?', [$shiftId]);
    if (!$s) return [];
    $by = [];
    foreach (qall('SELECT method, SUM(amount) a, COUNT(DISTINCT order_id) n FROM payments WHERE shift_id=? GROUP BY method', [$shiftId]) as $r) $by[$r['method']] = ['amount' => (int)$r['a'], 'count' => (int)$r['n']];
    return $s + [
        'by_method' => $by,
        'sales_count' => (int)qv("SELECT COUNT(*) FROM orders WHERE shift_id=? AND status IN ('paid','refunded')", [$shiftId]),
        'sales_total' => (int)qv("SELECT COALESCE(SUM(total),0) FROM orders WHERE shift_id=? AND status IN ('paid','refunded')", [$shiftId]),
        'refunds_total' => (int)qv("SELECT COALESCE(SUM(total),0) FROM orders WHERE shift_id=? AND status='refund'", [$shiftId]),
        'void_count' => (int)qv("SELECT COUNT(*) FROM orders WHERE shift_id=? AND status='void'", [$shiftId]),
        'discounts' => (int)qv("SELECT COALESCE(SUM(discount),0)+COALESCE((SELECT SUM(l.discount) FROM order_lines l JOIN orders o2 ON o2.id=l.order_id WHERE o2.shift_id=? AND o2.status IN ('paid','refunded')),0) FROM orders WHERE shift_id=? AND status IN ('paid','refunded')", [$shiftId, $shiftId]),
        'cash_in' => (int)qv("SELECT COALESCE(SUM(amount),0) FROM cash_moves WHERE shift_id=? AND type='in'", [$shiftId]),
        'cash_out' => (int)qv("SELECT COALESCE(SUM(amount),0) FROM cash_moves WHERE shift_id=? AND type='out'", [$shiftId]),
        'expenses' => (int)qv("SELECT COALESCE(SUM(amount),0) FROM cash_moves WHERE shift_id=? AND type='expense'", [$shiftId]),
        'nosale' => (int)qv("SELECT COUNT(*) FROM cash_moves WHERE shift_id=? AND type='nosale'", [$shiftId]),
        'drops' => (int)qv("SELECT COALESCE(SUM(amount),0) FROM cash_moves WHERE shift_id=? AND type='drop'", [$shiftId]),
        'refunds_cash' => -(int)qv("SELECT COALESCE(SUM(p.amount),0) FROM payments p JOIN orders o ON o.id=p.order_id WHERE p.shift_id=? AND o.status='refund' AND p.method='cash'", [$shiftId]),
        'approvals' => (int)qv("SELECT COUNT(*) FROM approvals a JOIN shifts s2 ON s2.id=? WHERE a.status='approved' AND a.created_at>=s2.opened_at AND (s2.closed_at IS NULL OR a.created_at<=s2.closed_at) AND a.device=s2.device", [$shiftId]),
        'expected_now' => shift_expected($shiftId),
    ];
}

/** Website order completion: when the counter hands over / delivers and takes payment. */
function complete_online_order(int $orderId, string $method, ?int $shiftId): void
{
    $o = q1('SELECT * FROM orders WHERE id=?', [$orderId]);
    if (!$o || $o['source'] !== 'online' || in_array($o['status'], ['paid', 'cancelled', 'refunded'], true)) throw new RuntimeException('الطلب مش متاح للتسليم');
    $pdo = db();
    $own = !$pdo->inTransaction(); // also called from inside a delivery update
    if ($own) $pdo->beginTransaction();
    try {
        // Claim the order under the write lock: two cashiers/drivers pressing «تم التسليم» at once can't take stock or post payment twice.
        if (q("UPDATE orders SET updated_at=? WHERE id=? AND status NOT IN ('paid','cancelled','refunded')", [now(), $orderId])->rowCount() !== 1) throw new RuntimeException('الطلب اتسلم أو اتلغى خلاص');
        $cost = 0;
        foreach (qall('SELECT * FROM order_lines WHERE order_id=?', [$orderId]) as $l) {
            $lc = line_stock_out($l, ['ref_type' => 'order', 'ref_id' => $orderId, 'wh' => (int)($o['wh_id'] ?: wh_for('online'))]);
            q('UPDATE order_lines SET cost=? WHERE id=?', [$lc, $l['id']]);
            $cost += $lc;
        }
        insert('payments', ['order_id' => $orderId, 'method' => $method, 'amount' => (int)$o['total'], 'ref' => $o['pay_proof'] ? 'إيصال مرفوع' : '', 'shift_id' => $shiftId, 'at' => now()]);
        q("UPDATE orders SET status='paid', paid=total, cost=?, pay_method=?, shift_id=COALESCE(shift_id,?), cashier_id=?, paid_at=?, updated_at=? WHERE id=?",
            [$cost, $method, $shiftId, user()['id'] ?? null, now(), now(), $orderId]);
        if ($o['customer_id']) loyalty_order_paid((int)$o['customer_id'], $orderId, (int)$o['total'] - (int)$o['delivery_fee'], 'online');
        if ($o['offer_id']) q('UPDATE offers SET uses=uses+1 WHERE id=?', [(int)$o['offer_id']]);
        journal_order($orderId);
        if ($own) $pdo->commit();
    } catch (Throwable $e) {
        if ($own) $pdo->rollBack();
        throw $e;
    }
    audit('online.complete', 'order', $orderId, ['method' => $method]);
}

/** Catalogue for POS and website. */
function catalogue(bool $forPos): array
{
    $av = availability($forPos ? 'pos' : 'online');
    $stock = stock_map(wh_for($forPos ? 'pos' : 'online'));
    $showQty = $forPos || setting('stock_show_qty', false);
    $cats = qall('SELECT * FROM categories WHERE active=1 AND ' . ($forPos ? 'pos=1' : 'online=1') . ' ORDER BY sort, id');
    $prods = qall('SELECT * FROM products WHERE active=1 AND ' . ($forPos ? 'pos=1' : 'online=1') . " AND kind<>'raw' ORDER BY sort, id");
    $out = [];
    foreach ($prods as $p) {
        $a = $av[(int)$p['id']] ?? ['qty' => null, 'out' => false, 'block' => false, 'hide' => false, 'low' => false];
        if (!$forPos && $a['hide']) continue;
        $out[] = [
            'id' => (int)$p['id'], 'cat' => (int)$p['cat_id'], 'name' => $p['name_ar'], 'name_en' => $p['name_en'], 'desc' => $p['desc_ar'], 'desc_en' => $p['desc_en'],
            'unit' => $p['unit'], 'price' => (int)$p['price'], 'barcode' => (string)$p['barcode'], 'plu' => (string)$p['plu'], 'origin' => $p['origin'], 'roast' => $p['roast'],
            'image' => $p['image'], 'presets' => json_decode($p['presets'] ?: '[]', true) ?: [], 'featured' => (int)$p['featured'],
            'stock' => $stock[(int)$p['id']] ?? 0, 'track' => (int)$p['track'], 'kit' => (json_decode($p['components'] ?: '[]', true) ?: []) ? 1 : 0,
            'sale' => sale_active($p) ? (int)$p['sale_price'] : 0, 'sale_to' => sale_active($p) ? (string)$p['sale_to'] : '',
            'tiers' => json_decode($p['tiers'] ?: '[]', true) ?: [], 'options' => json_decode($p['options'] ?: '[]', true) ?: [],
            'badge' => (string)$p['badge'], 'hint' => (string)$p['note_hint'],
            'avail' => $showQty ? $a['qty'] : null, 'out' => $a['out'] ? 1 : 0, 'block' => $a['block'] ? 1 : 0, 'low' => $a['low'] ? 1 : 0,
            'video' => (string)$p['video'], 'blend' => (int)$p['blendable'],
        ];
        if (!$forPos) unset($out[array_key_last($out)]['stock']);
    }
    $rc = recipe_cfg();
    return ['offers' => offers_public($forPos ? 'pos' : 'online'),
        'recipes' => array_map('recipe_public', qall('SELECT * FROM recipes WHERE customer_id IS NULL AND public=1 AND active=1 ORDER BY id')),
        'recipe_cfg' => ['enabled' => (bool)$rc['enabled'], 'builder' => (bool)$rc['online_builder'], 'roasts' => $rc['roasts'], 'grinds' => $rc['grinds'], 'extras' => $rc['extras'],
            'sizes' => $rc['sizes'], 'min_pct' => (float)$rc['min_pct'], 'max_parts' => (int)$rc['max_parts'], 'fee' => (int)round((float)$rc['fee_per_kg'] * 100)],
        'loyalty' => (function () { $l = loyalty_cfg(); return ['enabled' => (bool)$l['enabled'], 'earn' => (float)$l['earn_per_egp'], 'value' => (int)$l['point_value'], 'min' => (int)$l['min_redeem'],
            'max_pct' => (float)$l['max_redeem_pct'], 'tiers' => $l['tiers'], 'signup' => (int)$l['signup_bonus'], 'referral' => (int)$l['referral_bonus'], 'birthday' => (int)$l['birthday_bonus']]; })(),
        'videos' => $forPos ? [] : videos_public(),
        'stock_mode' => (string)setting($forPos ? 'stock_pos' : 'stock_online', $forPos ? 'warn' : 'soldout'),
        'categories' => array_map(fn($c) => ['id' => (int)$c['id'], 'name' => $c['name_ar'], 'name_en' => $c['name_en'], 'line' => $c['line']], $cats), 'products' => $out];
}
