<?php
// Double-entry accounting: every money event posts a balanced journal entry automatically.
declare(strict_types=1);

const KJ_ACC_TYPES = ['asset' => 'أصول', 'liability' => 'خصوم', 'equity' => 'حقوق ملكية', 'income' => 'إيرادات', 'expense' => 'مصروفات'];

function acc_id(string $code): int
{
    static $cache = [];
    $real = function_exists('acc_resolve') && kj_has_acct() ? acc_resolve($code) : $code;
    if (!isset($cache[$real])) $cache[$real] = (int)qv('SELECT id FROM accounts WHERE code=?', [$real]) ?: (int)qv('SELECT id FROM accounts WHERE code=?', [$code]);
    return $cache[$real];
}

/** True once migration 9 (accounting phase 1) ran. */
function kj_has_acct(): bool
{
    static $v = null;
    return $v ??= (bool)qv("SELECT 1 FROM sqlite_master WHERE type='table' AND name='fiscal_periods'");
}

function kj_has_vouchers(): bool
{
    static $v = null;
    return $v ??= (bool)qv("SELECT 1 FROM sqlite_master WHERE type='table' AND name='vouchers'");
}

function pay_account(string $method): int
{
    $map = setting('pay_accounts', []) ?: [];
    return acc_id((string)($map[$method] ?? '1100'));
}

function cash_accounts(): array { return qall('SELECT id, code, name FROM accounts WHERE is_cash=1 AND active=1 ORDER BY code'); }
function expense_accounts(): array { return qall("SELECT id, code, name FROM accounts WHERE type='expense' AND active=1 AND parent_code IS NOT NULL AND postable=1 AND code NOT IN ('5100') ORDER BY code"); }

/**
 * Post a balanced entry. $lines = [[account_id, debit, credit, note?, cc_id?, branch_id?], ...] (amounts in piastres).
 * Zero lines are dropped; an unbalanced entry throws. $opt: kind, branch, attachment, approved_by, reversal_of, force.
 * A date in a closed month: automatic entries move to today (noted), manual ones are refused.
 */
function post_journal(string $memo, array $lines, ?string $refType = null, ?int $refId = null, ?string $at = null, array $opt = []): ?int
{
    $lines = array_values(array_filter($lines, fn($l) => (int)$l[0] > 0 && ((int)$l[1] !== 0 || (int)$l[2] !== 0)));
    // normalise negatives to the opposite side
    foreach ($lines as &$l) {
        if ($l[1] < 0) { $l[2] += -$l[1]; $l[1] = 0; }
        if ($l[2] < 0) { $l[1] += -$l[2]; $l[2] = 0; }
    }
    unset($l);
    if (!$lines) return null;
    $dr = array_sum(array_column($lines, 1));
    $cr = array_sum(array_column($lines, 2));
    if ($dr !== $cr) throw new RuntimeException("قيد غير متزن ($memo): مدين $dr دائن $cr");
    $at = $at ?: now();
    $row = ['at' => $at, 'ref_type' => $refType, 'ref_id' => $refId, 'memo' => mb_substr($memo, 0, 200), 'user_id' => user()['id'] ?? null, 'created_at' => now()];
    $acct = kj_has_acct();
    if ($acct) {
        $kind = (string)($opt['kind'] ?? 'auto');
        if (empty($opt['force']) && period_closed($at)) {
            if (!empty($opt['strict']) || ($kind !== 'auto' && $kind !== 'reversal')) throw new RuntimeException('شهر ' . substr($at, 0, 7) . ' مقفل. افتحه الأول من «الفترات والإقفال» أو اختار تاريخ تاني');
            $row['memo'] = mb_substr($memo . ' (تاريخه ' . substr($at, 0, 10) . ' في فترة مقفلة)', 0, 200);
            $row['at'] = now();
        }
        $branch = (int)($opt['branch'] ?? 0) ?: (acc_ctx()['branch'] ?: user_branch());
        $row += ['kind' => $kind, 'branch_id' => $branch, 'attachment' => $opt['attachment'] ?? null, 'approved_by' => $opt['approved_by'] ?? null, 'reversal_of' => $opt['reversal_of'] ?? null];
        if (!empty($opt['party']) && !empty($opt['party'][0]) && kj_has_vouchers()) $row += ['party_type' => (string)$opt['party'][0], 'party_id' => (int)($opt['party'][1] ?? 0) ?: null, 'party_name' => mb_substr((string)($opt['party'][2] ?? ''), 0, 120) ?: null];
    }
    $jid = insert('journal', $row);
    foreach ($lines as $l) {
        $lr = ['journal_id' => $jid, 'account_id' => (int)$l[0], 'debit' => (int)$l[1], 'credit' => (int)$l[2], 'note' => $l[3] ?? null];
        if ($acct) $lr += ['cc_id' => !empty($l[4]) ? (int)$l[4] : null, 'branch_id' => !empty($l[5]) ? (int)$l[5] : $row['branch_id']];
        insert('journal_lines', $lr);
    }
    return $jid;
}

/** Sale (POS or website) after payment: cash/bank Dr, sales + delivery Cr, COGS Dr, inventory Cr. Refund documents have negative totals and reverse it.
 *  Sales and COGS are split by cost center (product line of each item); accounts follow the mapping for the order's branch and channel; VAT split when enabled. */
function journal_order(int $orderId): void
{
    $o = q1('SELECT * FROM orders WHERE id=?', [$orderId]);
    if (!$o || !in_array($o['status'], ['paid', 'refund'], true)) return;
    if (qv("SELECT id FROM journal WHERE ref_type='order' AND ref_id=?", [$orderId])) return;
    $acct = kj_has_acct();
    if ($acct) acc_ctx(['branch' => (int)($o['branch_id'] ?? 1), 'channel' => $o['channel'] ?? ($o['source'] ?? null)]);
    try {
        $lines = [];
        foreach (qall('SELECT method, SUM(amount) a FROM payments WHERE order_id=? GROUP BY method', [$orderId]) as $p) $lines[] = [function_exists('order_pay_account') ? order_pay_account($p['method'], $o) : pay_account($p['method']), (int)$p['a'], 0];
        $paid = array_sum(array_column($lines, 1));
        $fee = (int)$o['delivery_fee'];
        $net = (int)$o['total'] - $fee;
        $refund = $o['status'] === 'refund';
        $vat = 0;
        if ($acct) {
            $cfg = acct_cfg();
            if (!empty($cfg['vat_on']) && (float)$cfg['vat_rate'] > 0) {
                $r = (float)$cfg['vat_rate'] / 100;
                $vat = !empty($cfg['prices_incl_vat']) ? (int)round($net - $net / (1 + $r)) : 0; // prices entered without VAT: nothing to split here
                if ($vat) $lines[] = [acc_id('2310'), 0, $vat, 'ضريبة القيمة المضافة'];
            }
        }
        $sales = $net - $vat;
        $split = $acct ? order_cc_split($orderId, $sales) : [[null, $sales]];
        foreach ($split as [$cc, $v]) $lines[] = $refund ? [acc_id('4900'), -$v, 0, null, $cc] : [acc_id('4100'), 0, $v, null, $cc];
        $lines[] = [acc_id('4200'), 0, $fee];
        if ($paid !== (int)$o['total']) $lines[] = [acc_id('6850'), (int)$o['total'] - $paid, 0, 'فرق تقريب'];
        $cost = (int)$o['cost'];
        foreach (($acct ? order_cc_split($orderId, $cost, 'cost') : [[null, $cost]]) as [$cc, $v]) $lines[] = [acc_id('5100'), $v, 0, null, $cc];
        $lines[] = [acc_id('1200'), 0, $cost];
        post_journal(($refund ? 'مرتجع ' : 'مبيعات ') . $o['code'], $lines, 'order', $orderId, $o['paid_at'] ?: $o['created_at'], ['branch' => (int)($o['branch_id'] ?? 1)]);
    } finally {
        if ($acct) acc_ctx([]);
    }
}

function journal_purchase(int $receiptId, int $paidFromAcc = 0): void
{
    $r = q1('SELECT * FROM receipts_in WHERE id=?', [$receiptId]);
    if (!$r || !(int)$r['total']) return;
    $paid = min((int)$r['total'], (int)$r['paid']);
    post_journal('استلام بضاعة #' . $receiptId . ($r['ref'] ? ' · ' . $r['ref'] : ''), [
        [acc_id('1200'), (int)$r['total'], 0],
        [$paidFromAcc ?: acc_id('1110'), 0, $paid],
        [acc_id('2100'), 0, (int)$r['total'] - $paid],
    ], 'receipt', $receiptId, $r['at']);
}

/** Stock value changes outside sales: waste, count adjustments. $value>0 = loss. */
function journal_stock_adjust(int $value, string $memo, ?int $refId = null): void
{
    if (!$value) return;
    post_journal($memo, [[acc_id('5200'), $value, 0], [acc_id('1200'), 0, $value]], 'stock', $refId);
}

/** Drawer moves: in = from safe to drawer, out = drawer to safe (drop). Expenses from the drawer go through expenses. */
function journal_cash_move(string $type, int $amount, string $reason, int $moveId): void
{
    if ($amount <= 0 || !in_array($type, ['in', 'out', 'drop'], true)) return;
    $drawer = acc_id('1100'); $safe = acc_id('1110');
    post_journal(($type === 'in' ? 'إيداع في الدرج: ' : ($type === 'drop' ? 'توريد للخزنة: ' : 'سحب من الدرج: ')) . $reason,
        $type === 'in' ? [[$drawer, $amount, 0], [$safe, 0, $amount]] : [[$safe, $amount, 0], [$drawer, 0, $amount]], 'cash_move', $moveId);
}

function journal_shift_diff(int $shiftId, int $diff): void
{
    if (!$diff) return;
    $drawer = acc_id('1100'); $acc = acc_id('6850');
    post_journal(($diff < 0 ? 'عجز ' : 'زيادة ') . 'تقفيل وردية #' . $shiftId,
        $diff < 0 ? [[$acc, -$diff, 0], [$drawer, 0, -$diff]] : [[$drawer, $diff, 0], [$acc, 0, $diff]], 'shift', $shiftId);
}

function record_expense(int $accountId, int $amount, int $paidFrom, string $note, ?int $supplierId = null, ?int $shiftId = null, ?string $at = null, ?string $file = null, ?int $cc = null): int
{
    if ($amount <= 0) throw new RuntimeException('اكتب المبلغ');
    $acc = q1("SELECT * FROM accounts WHERE id=? AND type='expense'", [$accountId]);
    if (!$acc) throw new RuntimeException('اختار بند المصروف');
    $eid = insert('expenses', ['at' => $at ?: now(), 'account_id' => $accountId, 'amount' => $amount, 'paid_from' => $paidFrom, 'supplier_id' => $supplierId, 'shift_id' => $shiftId,
        'note' => $note, 'attachment' => $file, 'user_id' => user()['id'] ?? null, 'created_at' => now()]);
    $jid = post_journal('مصروف: ' . $acc['name'] . ($note ? ' · ' . $note : ''), [[$accountId, $amount, 0, null, $cc], [$paidFrom, 0, $amount]], 'expense', $eid, $at, ['strict' => !$shiftId]);
    update('expenses', $eid, ['journal_id' => $jid]);
    audit('expense.add', 'expense', $eid, ['amount' => $amount]);
    return $eid;
}

/** Balance per account up to a date (debit - credit), optionally from a date. */
function account_balances(?string $from = null, ?string $to = null): array
{
    if (kj_has_acct()) return account_balances_f($from, $to);
    $w = '1=1'; $a = [];
    if ($from) { $w .= ' AND j.at>=?'; $a[] = $from . ' 00:00:00'; }
    if ($to) { $w .= ' AND j.at<=?'; $a[] = $to . ' 23:59:59'; }
    $out = [];
    foreach (qall("SELECT l.account_id, SUM(l.debit) d, SUM(l.credit) c FROM journal_lines l JOIN journal j ON j.id=l.journal_id WHERE $w GROUP BY l.account_id", $a) as $r) $out[(int)$r['account_id']] = ['d' => (int)$r['d'], 'c' => (int)$r['c']];
    return $out;
}

function supplier_balance(int $sid): int
{
    $owed = (int)qv('SELECT COALESCE(SUM(total-paid),0) FROM receipts_in WHERE supplier_id=?', [$sid]);
    $paid = (int)qv('SELECT COALESCE(SUM(amount),0) FROM supplier_payments WHERE supplier_id=?', [$sid]);
    return $owed - $paid;
}
