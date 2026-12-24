<?php
// Cashier controls (POS phase 1): permission limits per role, unified approvals (manager PIN on the device or remote from the phone),
// cash control (blind close review, shortage charged to the employee, cash drop), partial returns / exchange with restock-or-waste, credit notes.
declare(strict_types=1);

/** Operations that can need a manager: [label, permission that allows it without approval]. */
const KJ_APPROVAL_KINDS = [
    'discount' => ['خصم أكبر من الحد', 'pos.discount'],
    'price' => ['تغيير سعر صنف', 'pos.price'],
    'void' => ['إلغاء فاتورة فيها أصناف', 'pos.void'],
    'line_rm' => ['حذف صنف من الفاتورة', 'pos.void'],
    'refund' => ['مرتجع', 'pos.refund'],
    'refund_noreceipt' => ['مرتجع بدون فاتورة', 'pos.refund_noreceipt'],
    'nosale' => ['فتح الدرج بدون بيع', 'pos.nosale'],
    'cash_out' => ['سحب نقدية من الدرج', 'pos.drawer'],
    'expense' => ['مصروف من الدرج', 'pos.expense'],
    'advance' => ['سلفة موظف من الدرج', 'hr.manage'],
    'reprint' => ['إعادة طباعة فاتورة', 'pos.reprint'],
    'shift_diff' => ['عجز أو زيادة في تقفيل الوردية', 'shifts.manage'],
];

const KJ_DEFAULT_REASONS = [
    'discount' => ['عميل دائم', 'تعويض عن تأخير أو مشكلة', 'عرض خاص من الإدارة', 'كمية كبيرة'],
    'price' => ['السعر على الرف مختلف', 'صنف قرب انتهاء صلاحيته', 'تفاوض بموافقة المدير'],
    'void' => ['العميل غيّر رأيه', 'غلط في الإدخال', 'الصنف مش متوفر'],
    'line_rm' => ['غلط في الإدخال', 'العميل شال الصنف'],
    'refund' => ['عيب في المنتج', 'العميل غيّر رأيه', 'صنف غلط', 'جودة التحميص'],
    'refund_noreceipt' => ['العميل ضيّع الفاتورة', 'فاتورة من نظام قديم'],
    'nosale' => ['فكة لعميل', 'تصحيح فلوس الدرج', 'تسليم مبلغ للمدير'],
    'cash_out' => ['توريد للخزنة', 'سحب للمالك', 'دفع لمورد'],
    'expense' => ['مشتريات صغيرة', 'مواصلات', 'صيانة'],
    'advance' => ['سلفة على المرتب', 'ظرف طارئ'],
    'reprint' => ['العميل طلب نسخة', 'الطابعة ما طبعتش'],
    'shift_diff' => ['غلط في العد', 'فكة ناقصة', 'فاتورة اتسجلت غلط'],
];

function pos_ctl(): array
{
    return array_merge(['blind_close' => true, 'diff_tolerance' => 500, 'charge_shortage' => false, 'remote_timeout' => 180, 'line_rm_approval' => false,
        'drawer_max' => 0, 'refund_days' => 14], setting('pos_ctl', []) ?: []);
}
function role_limits(string $role): array
{
    $all = setting('role_limits', []) ?: [];
    $def = ['owner' => ['max_refund' => 0, 'max_price_drop' => 100], 'manager' => ['max_refund' => 0, 'max_price_drop' => 30], 'cashier' => ['max_refund' => 50000, 'max_price_drop' => 0],
        'accountant' => ['max_refund' => 0, 'max_price_drop' => 0]];
    return array_merge(['max_refund' => 0, 'max_price_drop' => 0], $def[$role] ?? [], $all[$role] ?? []);
}
function approval_reasons(): array
{
    $r = setting('approval_reasons', []) ?: [];
    $out = [];
    foreach (KJ_DEFAULT_REASONS as $k => $d) $out[$k] = !empty($r[$k]) ? array_values($r[$k]) : $d;
    return $out;
}

/** Can $u do $kind for this amount / percentage without asking anyone? */
function approval_needed(array $u, string $kind, int $amount = 0, float $pct = 0): bool
{
    $k = KJ_APPROVAL_KINDS[$kind] ?? null;
    if (!$k) return true;
    if (!can($k[1], $u)) return true;
    $lim = role_limits((string)$u['role']);
    if ($kind === 'refund' && (int)$lim['max_refund'] > 0 && $amount > (int)$lim['max_refund']) return true;
    if ($kind === 'price' && $pct > (float)$lim['max_price_drop'] && $u['role'] !== 'owner') return true;
    return false;
}

/** The manager who approves on the device: PIN alone, or username + password/PIN. */
function approver_by_credentials(array $in): ?array
{
    $name = trim((string)($in['mgr_user'] ?? ''));
    $pass = strtr((string)($in['mgr_pass'] ?? ($in['pin'] ?? '')), ['٠' => '0', '١' => '1', '٢' => '2', '٣' => '3', '٤' => '4', '٥' => '5', '٦' => '6', '٧' => '7', '٨' => '8', '٩' => '9']);
    if ($pass === '') return null;
    // Rate limit only failed tries (per device IP), and say so clearly instead of «الرقم غلط»
    if (!rate_check('mgrfail:' . ($_SERVER['REMOTE_ADDR'] ?? ''), 12, 300)) throw new RuntimeException('محاولات غلط كتير على الجهاز ده. استنى 5 دقايق أو ابعت الطلب لموبايل المدير');
    if ($name !== '') {
        $m = q1('SELECT * FROM users WHERE username=? AND active=1', [$name]);
        $ok = $m && (password_verify($pass, $m['pass_hash']) || ($m['pin_hash'] && password_verify($pass, $m['pin_hash'])));
        if (!$ok) rate_limit('mgrfail:' . ($_SERVER['REMOTE_ADDR'] ?? ''), 12, 300);
        return $ok ? $m : null;
    }
    if (!qv("SELECT COUNT(*) FROM users WHERE active=1 AND pin_hash IS NOT NULL"))
        throw new RuntimeException('مفيش مدير عامل رقم سري لسه. المدير يعمل رقمه السري من الإدارة ← حسابي (أو المستخدمين)، أو استخدم «اسم وكلمة سر»');
    // Two people can share a PIN: prefer the one who may approve, not the first match (often the cashier)
    $m = null;
    if (preg_match('/^\d{4,6}$/', $pass)) foreach (qall('SELECT * FROM users WHERE active=1 AND pin_hash IS NOT NULL ORDER BY id') as $x) {
        if (!password_verify($pass, $x['pin_hash'])) continue;
        if ($x['role'] === 'owner' || can('pos.approve', $x)) { $m = $x; break; }
        $m = $m ?? $x;
    }
    if (!$m) rate_limit('mgrfail:' . ($_SERVER['REMOTE_ADDR'] ?? ''), 12, 300);
    return $m;
}
function user_by_pin(string $pin): ?array
{
    if (!preg_match('/^\d{4,6}$/', $pin)) return null;
    foreach (qall('SELECT * FROM users WHERE active=1 AND pin_hash IS NOT NULL') as $m) if (password_verify($pin, $m['pin_hash'])) return $m;
    return null;
}

/** Create an approval request. $mode 'device' = decided now by $approver, 'remote' = waits for a manager's phone. */
function approval_create(array $u, string $kind, array $in, ?array $approver = null): array
{
    if (!isset(KJ_APPROVAL_KINDS[$kind])) throw new RuntimeException('نوع موافقة غلط');
    $reason = mb_substr(trim((string)($in['reason'] ?? '')), 0, 120);
    if ($reason === '') throw new RuntimeException('اختار السبب');
    $amount = (int)($in['amount'] ?? 0); $pct = (float)($in['pct'] ?? 0);
    $row = ['uuid' => uuid4(), 'kind' => $kind, 'amount' => $amount, 'pct' => $pct, 'reason' => $reason, 'note' => mb_substr(trim((string)($in['note'] ?? '')), 0, 200),
        'detail' => mb_substr(json_encode($in['detail'] ?? null, JSON_UNESCAPED_UNICODE), 0, 2000), 'requested_by' => (int)$u['id'], 'device' => mb_substr((string)($in['device'] ?? ''), 0, 20),
        'branch_id' => (int)($u['branch_id'] ?? 1), 'order_ref' => mb_substr((string)($in['order_ref'] ?? ''), 0, 40), 'status' => 'pending', 'mode' => $approver ? 'device' : 'remote', 'created_at' => now()];
    if ($approver) {
        if ((int)$approver['id'] === (int)$u['id'] && approval_needed($approver, $kind, $amount, $pct)) throw new RuntimeException('مش ممكن توافق لنفسك');
        if (approval_needed($approver, $kind, $amount, $pct)) throw new RuntimeException($approver['name'] . ' ما عندوش صلاحية للعملية دي بالمبلغ ده');
        if ($kind === 'discount' && $pct > (float)$approver['max_discount'] && $approver['role'] !== 'owner') throw new RuntimeException('الخصم أكبر من حد ' . $approver['name'] . ' (' . (float)$approver['max_discount'] . '%)');
        $row += ['approver_id' => (int)$approver['id'], 'decided_at' => now()];
        $row['status'] = 'approved';
    }
    $id = insert('approvals', $row);
    audit('approval.' . ($approver ? 'device' : 'request'), 'approval', $id, ['kind' => $kind, 'amount' => $amount, 'pct' => $pct]);
    return ['id' => $id, 'uuid' => $row['uuid'], 'status' => $row['status'], 'by' => $approver['name'] ?? null];
}

function approval_decide(int $id, array $m, bool $ok, string $note = ''): array
{
    $a = q1('SELECT * FROM approvals WHERE id=?', [$id]);
    if (!$a || $a['status'] !== 'pending') throw new RuntimeException('الطلب ده اتقرر أو اتلغى');
    if ($a['kind'] !== 'shift_diff' && !can('pos.approve', $m) && $m['role'] !== 'owner') throw new RuntimeException('مش عندك صلاحية الموافقة على عمليات الكاشير');
    if ($ok && approval_needed($m, $a['kind'], (int)$a['amount'], (float)$a['pct'])) throw new RuntimeException('مش عندك صلاحية للعملية دي بالمبلغ ده');
    if ($ok && $a['kind'] === 'discount' && (float)$a['pct'] > (float)$m['max_discount'] && $m['role'] !== 'owner') throw new RuntimeException('الخصم أكبر من حدك (' . (float)$m['max_discount'] . '%)');
    if ((int)$a['requested_by'] === (int)$m['id'] && $m['role'] !== 'owner') throw new RuntimeException('مش ممكن توافق على طلبك');
    update('approvals', $id, ['status' => $ok ? 'approved' : 'rejected', 'approver_id' => $m['id'], 'decided_at' => now(), 'decision_note' => mb_substr($note, 0, 200)]);
    audit($ok ? 'approval.approve' : 'approval.reject', 'approval', $id, ['kind' => $a['kind']]);
    if ($ok && $a['kind'] === 'shift_diff' && $a['order_ref'] !== '') q('UPDATE shifts SET reviewed_by=?, reviewed_at=? WHERE uuid=?', [$m['id'], now(), $a['order_ref']]);
    return q1('SELECT * FROM approvals WHERE id=?', [$id]);
}

/** An approved request for $kind, not used yet: mark it used by $ref. */
function approval_use(?int $id, string $kind, string $ref = ''): ?array
{
    if (!$id) return null;
    $a = q1("SELECT * FROM approvals WHERE id=? AND kind=? AND status='approved'", [$id, $kind]);
    if (!$a || $a['used_at']) return null;
    update('approvals', $id, ['used_at' => now(), 'order_ref' => $a['order_ref'] ?: mb_substr($ref, 0, 40)]);
    return $a;
}

/** Mark approvals an offline order carried as used (any kind). */
/** A manager approval from the till that is still good for this move (approved, same kind, same cashier, not used, amount covered). */
function approval_ok(?int $id, string $kind, int $userId, int $amount): bool
{
    if (!$id) return false;
    $a = q1("SELECT * FROM approvals WHERE id=? AND kind=? AND requested_by=? AND status='approved' AND used_at IS NULL", [$id, $kind, $userId]);
    return $a && (int)$a['amount'] >= $amount;
}

function approvals_mark_used(array $ids, string $ref): void
{
    foreach (array_slice($ids, 0, 20) as $id) q("UPDATE approvals SET used_at=COALESCE(used_at,?), order_ref=CASE WHEN order_ref IS NULL OR order_ref='' THEN ? ELSE order_ref END WHERE id=? AND status='approved'", [now(), mb_substr($ref, 0, 40), (int)$id]);
}

/* ---------------- returns, exchange, credit notes ---------------- */

function credit_note_issue(int $amount, ?int $customerId, int $refundId, string $note = ''): array
{
    do { $code = 'CN' . random_int(100000, 999999); } while (qv('SELECT id FROM credit_notes WHERE code=?', [$code]));
    $id = insert('credit_notes', ['code' => $code, 'customer_id' => $customerId, 'amount' => $amount, 'left_amount' => $amount, 'refund_id' => $refundId, 'note' => $note,
        'expires_on' => date('Y-m-d', strtotime('+90 days')), 'created_at' => now()]);
    return ['id' => $id, 'code' => $code, 'amount' => $amount];
}
function credit_note_check(string $code): ?array
{
    $c = q1('SELECT * FROM credit_notes WHERE code=?', [strtoupper(trim($code))]);
    if (!$c || (int)$c['left_amount'] <= 0 || ($c['expires_on'] && $c['expires_on'] < today())) return null;
    return $c;
}

/**
 * Return some or all lines of a paid order ($o) or, without a receipt, free items.
 * $items = [['line_id'=>..|'pid'=>..,'qty'=>..,'price'=>.. (no receipt), 'action'=>'restock'|'waste'], ...]
 * $method: a pay method, 'same' (original method) or 'credit_note' (exchange / store credit).
 */
function return_items(?array $o, array $items, string $method, string $reason, ?int $shiftId, ?int $approvalId = null): array
{
    $pdo = db();
    $own = !$pdo->inTransaction();
    if ($own) $pdo->beginTransaction();
    try {
        $out = []; $total = 0; $cost = 0; $waste = 0;
        $wh = $o ? (int)($o['wh_id'] ?: wh_for($o['source'] === 'online' ? 'online' : 'pos')) : wh_for('pos');
        $ratio = 1.0; // order discount spread over lines
        if ($o && !in_array($o['status'], ['paid'], true)) throw new RuntimeException('الفاتورة مش مدفوعة أو اترجعت بالكامل');
        if ($o) { $sub = (int)$o['subtotal']; $ratio = $sub > 0 ? ((int)$o['total'] - (int)$o['delivery_fee']) / $sub : 1.0; }
        foreach ($items as $it) {
            $qty = round((float)($it['qty'] ?? 0), 3);
            if ($qty <= 0) continue;
            $act = ($it['action'] ?? 'restock') === 'waste' ? 'waste' : 'restock';
            if ($o) {
                $l = q1('SELECT * FROM order_lines WHERE id=? AND order_id=?', [(int)($it['line_id'] ?? 0), $o['id']]);
                if (!$l) throw new RuntimeException('سطر مش موجود في الفاتورة');
                $left = (float)$l['qty'] - (float)$l['returned_qty'];
                if ($qty > $left + 0.0001) throw new RuntimeException('الكمية المرتجعة من ' . $l['name'] . ' أكبر من الباقي (' . qty_fmt($left, $l['unit']) . ')');
                $share = $qty / (float)$l['qty'];
                $lt = (int)round((int)$l['total'] * $share * $ratio);
                $lc = (int)round((int)$l['cost'] * $share);
                q('UPDATE order_lines SET returned_qty=returned_qty+? WHERE id=?', [$qty, $l['id']]);
                $out[] = ['product_id' => $l['product_id'], 'name' => $l['name'], 'unit' => $l['unit'], 'qty' => -$qty, 'price' => (int)$l['price'], 'discount' => 0, 'total' => -$lt, 'cost' => -$lc,
                    'recipe_id' => $l['recipe_id'], 'parts' => $l['parts'], 'note' => $act === 'waste' ? 'تالف' : 'رجع المخزون', '_act' => $act, '_line' => $l, '_qty' => $qty];
            } else {
                $p = product((int)($it['pid'] ?? 0));
                if (!$p) throw new RuntimeException('صنف مش موجود');
                $price = (int)($it['price'] ?? $p['price']);
                $lt = (int)round($price * $qty);
                $lc = (int)round((int)$p['cost'] * $qty);
                $out[] = ['product_id' => (int)$p['id'], 'name' => $p['name_ar'], 'unit' => $p['unit'], 'qty' => -$qty, 'price' => $price, 'discount' => 0, 'total' => -$lt, 'cost' => -$lc,
                    'recipe_id' => null, 'parts' => null, 'note' => $act === 'waste' ? 'تالف' : 'رجع المخزون', '_act' => $act, '_line' => ['product_id' => (int)$p['id'], 'qty' => $qty, 'parts' => null], '_qty' => $qty];
            }
            $total += $lt; $cost += $lc;
            if ($act === 'waste') $waste += $lc;
        }
        if (!$out) throw new RuntimeException('اختار الأصناف والكميات المرتجعة');
        if ($method === 'same') $method = $o ? (string)($o['pay_method'] && $o['pay_method'] !== 'split' ? $o['pay_method'] : 'cash') : 'cash';
        $code = ($o ? 'RF-' . $o['code'] : 'RN-' . date('ymdHis'));
        if ($o && qv('SELECT id FROM orders WHERE code=?', [$code])) $code .= '-' . ((int)qv('SELECT COUNT(*) FROM orders WHERE refund_of=?', [$o['id']]) + 1);
        $rid = insert('orders', [
            'uuid' => uuid4(), 'code' => $code, 'source' => $o['source'] ?? 'pos', 'status' => 'refund', 'customer_id' => $o['customer_id'] ?? null,
            'customer_name' => $o['customer_name'] ?? null, 'customer_phone' => $o['customer_phone'] ?? null, 'cashier_id' => user()['id'], 'shift_id' => $shiftId,
            'subtotal' => -$total, 'discount' => 0, 'delivery_fee' => 0, 'total' => -$total, 'paid' => -$total, 'cost' => -$cost, 'pay_method' => $method,
            'void_reason' => $reason, 'refund_of' => $o['id'] ?? null, 'branch_id' => (int)($o['branch_id'] ?? (user()['branch_id'] ?? 1)), 'wh_id' => $wh,
            'channel' => $o['channel'] ?? 'store', 'created_at' => now(), 'paid_at' => now(), 'updated_at' => now(),
        ]);
        foreach ($out as $l) {
            $act = $l['_act']; $src = $l['_line']; $q = $l['_qty'];
            unset($l['_act'], $l['_line'], $l['_qty']);
            insert('order_lines', $l + ['order_id' => $rid]);
            if ($act === 'restock') {
                $parts = $src['parts'] ? line_parts(['product_id' => $src['product_id'], 'qty' => $q, 'parts' => $src['parts']]) : [[(int)$src['product_id'], $q]];
                foreach ($parts as [$pid, $qq]) { $pp = product((int)$pid); if ($pp && (int)$pp['track']) stock_in((int)$pid, $qq, (int)$pp['cost'], 'refund', ['ref_type' => 'order', 'ref_id' => $rid, 'note' => 'مرتجع ' . $code, 'wh' => $wh, 'keep_avg' => true]); }
            }
        }
        $cn = null;
        if ($method === 'credit_note') $cn = credit_note_issue($total, $o['customer_id'] ?? null, $rid, 'مرتجع ' . $code);
        insert('payments', ['order_id' => $rid, 'method' => $method, 'amount' => -$total, 'ref' => $cn['code'] ?? 'refund', 'shift_id' => $shiftId, 'at' => now()]);
        if ($o) {
            $all = (float)qv('SELECT COALESCE(SUM(qty-returned_qty),0) FROM order_lines WHERE order_id=?', [$o['id']]);
            q('UPDATE orders SET status=?, updated_at=? WHERE id=?', [$all <= 0.0001 ? 'refunded' : 'paid', now(), $o['id']]);
            if ($o['customer_id'] && $all <= 0.0001) {
                $cid = (int)$o['customer_id'];
                if ((int)$o['points_earned']) loyalty_add($cid, -(int)$o['points_earned'], 'refund', $rid, 'إلغاء نقاط ' . $o['code']);
                if ((int)$o['points_used']) loyalty_add($cid, (int)$o['points_used'], 'refund', $rid, 'رجوع نقاط مستخدمة ' . $o['code']);
            }
            if ($o['customer_id']) q('UPDATE customers SET total_spent=MAX(0,total_spent-?) WHERE id=?', [$total, (int)$o['customer_id']]);
        }
        journal_order($rid);
        if ($waste > 0) post_journal('تالف من مرتجع ' . $code, [[acc_id('5200'), $waste, 0], [acc_id('1200'), 0, $waste]], 'stock', $rid);
        if ($approvalId) approval_use($approvalId, $o ? 'refund' : 'refund_noreceipt', $code);
        audit('order.return', 'order', $rid, ['of' => $o['id'] ?? null, 'total' => $total, 'method' => $method]);
        if ($own) $pdo->commit();
        return ['ok' => true, 'id' => $rid, 'code' => $code, 'total' => $total, 'method' => $method, 'credit_note' => $cn,
            'lines' => array_map(fn($l) => ['name' => $l['name'], 'unit' => $l['unit'], 'qty' => -$l['qty'], 'total' => -$l['total'], 'note' => $l['note']], $out)];
    } catch (Throwable $e) {
        if ($own && $pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
}

/** Charge a shift shortage to the employee: moves it from cash over/short to an advance that payroll deducts. */
function charge_shortage(int $shiftId): void
{
    $s = q1('SELECT * FROM shifts WHERE id=?', [$shiftId]);
    if (!$s || !$s['closed_at'] || (int)$s['diff'] >= 0) throw new RuntimeException('الوردية دي ما فيهاش عجز');
    if ($s['charged_at']) throw new RuntimeException('العجز اتحمّل قبل كده');
    $emp = q1('SELECT * FROM employees WHERE user_id=? AND active=1', [$s['user_id']]);
    if (!$emp) throw new RuntimeException('الكاشير مش مربوط بموظف في «الموظفين والرواتب». اربطه الأول');
    $amt = -(int)$s['diff'];
    $jid = post_journal('تحميل عجز وردية #' . $shiftId . ' على ' . $emp['name'], [[acc_id('1300'), $amt, 0], [acc_id('6850'), 0, $amt]], 'shortage', $shiftId);
    insert('advances', ['employee_id' => $emp['id'], 'amount' => $amt, 'at' => now(), 'note' => 'عجز وردية #' . $shiftId, 'journal_id' => $jid, 'user_id' => user()['id'] ?? null]);
    q('UPDATE shifts SET charged_at=? WHERE id=?', [now(), $shiftId]);
    audit('shift.charge', 'shift', $shiftId, ['amount' => $amt, 'employee' => $emp['id']]);
}

function kj_posctl_schema(PDO $pdo): void
{
    $pdo->exec(<<<SQL
    CREATE TABLE approvals (
        id INTEGER PRIMARY KEY, uuid TEXT UNIQUE NOT NULL, kind TEXT NOT NULL, amount INTEGER NOT NULL DEFAULT 0, pct REAL NOT NULL DEFAULT 0, reason TEXT NOT NULL, note TEXT,
        detail TEXT, requested_by INTEGER NOT NULL, device TEXT, branch_id INTEGER NOT NULL DEFAULT 1, order_ref TEXT, status TEXT NOT NULL DEFAULT 'pending', mode TEXT NOT NULL DEFAULT 'device',
        approver_id INTEGER, decided_at TEXT, decision_note TEXT, used_at TEXT, created_at TEXT NOT NULL
    );
    CREATE INDEX approvals_st ON approvals(status, created_at);
    CREATE TABLE credit_notes (
        id INTEGER PRIMARY KEY, code TEXT UNIQUE NOT NULL, customer_id INTEGER, amount INTEGER NOT NULL, left_amount INTEGER NOT NULL, refund_id INTEGER, note TEXT,
        expires_on TEXT, created_at TEXT NOT NULL
    );
    ALTER TABLE order_lines ADD COLUMN returned_qty REAL NOT NULL DEFAULT 0;
    ALTER TABLE shifts ADD COLUMN reviewed_by INTEGER;
    ALTER TABLE shifts ADD COLUMN reviewed_at TEXT;
    ALTER TABLE shifts ADD COLUMN charged_at TEXT;
    ALTER TABLE cash_moves ADD COLUMN approval_id INTEGER;
    SQL);
    $pdo->exec("INSERT OR IGNORE INTO accounts(code,name,name_en,type,parent_code,is_cash,system,nature,postable) VALUES('2400','إشعارات دائنة للعملاء (رصيد مرتجعات)','Customer credit notes','liability','2000',0,1,'cr',1)");
    // previously fully refunded orders: mark their lines as returned
    $pdo->exec("UPDATE order_lines SET returned_qty=qty WHERE order_id IN (SELECT id FROM orders WHERE status='refunded')");
    $pa = json_decode((string)$pdo->query("SELECT value FROM settings WHERE key='pay_accounts'")->fetchColumn(), true) ?: [];
    $pa['credit_note'] = '2400';
    $pdo->prepare("INSERT OR REPLACE INTO settings(key,value) VALUES('pay_accounts',?)")->execute([json_encode($pa)]);
}
