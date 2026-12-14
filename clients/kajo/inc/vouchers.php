<?php
// Receipt / payment vouchers, bank accounts and bank movements, party statements, editing posted entries (reverse + repost, kept in the log).
declare(strict_types=1);

const KJ_PARTY_TYPES = ['customer' => 'عميل', 'supplier' => 'مورد', 'employee' => 'موظف', 'partner' => 'شركة طلبات / توصيل', 'other' => 'جهة أخرى'];
const KJ_PAY_WAYS = ['cash' => 'نقدي', 'cheque' => 'شيك', 'transfer' => 'تحويل بنكي', 'instapay' => 'InstaPay', 'wallet' => 'محفظة', 'card' => 'فيزا'];

function voucher_cfg(): array
{
    return array_merge(['rv_prefix' => 'RV-', 'pv_prefix' => 'PV-', 'digits' => 5, 'cash_acc' => '1110', 'paper' => 'a4', 'words' => true, 'need_attach_over' => 0, 'sign_lines' => true],
        setting('voucher_cfg', []) ?: []);
}

/** Default counter account for a party type and voucher kind. */
function party_default_account(string $type, string $kind, int $partyId = 0): int
{
    return match ($type) {
        'supplier' => acc_id('2100'),
        'employee' => acc_id($kind === 'payment' ? '1300' : '1300'),
        'customer' => acc_id($kind === 'receipt' ? '1400' : '2400'),
        'partner' => $partyId && function_exists('partner_account') ? partner_account($partyId) : acc_id('1450'),
        default => acc_id($kind === 'receipt' ? '4950' : '6900'),
    };
}
function party_name(string $type, int $id, string $fallback = ''): string
{
    if (!$id) return $fallback;
    return (string)(match ($type) {
        'customer' => qv("SELECT COALESCE(NULLIF(name,''), phone) FROM customers WHERE id=?", [$id]),
        'supplier' => qv('SELECT name FROM suppliers WHERE id=?', [$id]),
        'employee' => qv('SELECT name FROM employees WHERE id=?', [$id]),
        'partner' => qv('SELECT name FROM delivery_partners WHERE id=?', [$id]),
        default => $fallback,
    } ?: $fallback);
}
function parties(string $type): array
{
    return match ($type) {
        'customer' => qall("SELECT id, COALESCE(NULLIF(name,''),'') || CASE WHEN phone IS NOT NULL THEN ' · ' || phone ELSE '' END name FROM customers ORDER BY name LIMIT 2000"),
        'supplier' => qall('SELECT id, name FROM suppliers ORDER BY name'),
        'employee' => qall('SELECT id, name FROM employees WHERE active=1 ORDER BY name'),
        'partner' => qall('SELECT id, name FROM delivery_partners ORDER BY name'),
        default => [],
    };
}

/* ---------------- vouchers ---------------- */

function voucher_code(string $kind, int $no): string
{
    $c = voucher_cfg();
    return ($kind === 'receipt' ? $c['rv_prefix'] : $c['pv_prefix']) . str_pad((string)$no, max(1, (int)$c['digits']), '0', STR_PAD_LEFT);
}

/** Validate input into a voucher row (without numbering / posting). */
function voucher_row(array $in, string $kind): array
{
    $amount = to_cents($in['amount'] ?? 0);
    if ($amount <= 0) throw new RuntimeException('اكتب المبلغ');
    $cash = (int)($in['cash_account_id'] ?? 0);
    if (!q1('SELECT id FROM accounts WHERE id=? AND is_cash=1 AND active=1', [$cash])) throw new RuntimeException('اختار الخزنة أو البنك');
    $ptype = array_key_exists($in['party_type'] ?? '', KJ_PARTY_TYPES) ? $in['party_type'] : 'other';
    $pid = $ptype === 'other' ? 0 : (int)($in['party_id'] ?? 0);
    $pname = trim((string)($in['party_name'] ?? ''));
    if ($ptype !== 'other' && !$pid) throw new RuntimeException('اختار ' . KJ_PARTY_TYPES[$ptype]);
    if ($ptype === 'other' && $pname === '') throw new RuntimeException('اكتب اسم الجهة');
    $counter = (int)($in['counter_account_id'] ?? 0) ?: party_default_account($ptype, $kind, $pid);
    $ca = q1('SELECT * FROM accounts WHERE id=? AND active=1', [$counter]);
    if (!$ca || !(int)$ca['postable']) throw new RuntimeException('الحساب المقابل لازم يكون حساب فرعي (مش رئيسي)');
    if ($counter === $cash) throw new RuntimeException('الحساب المقابل ما ينفعش يكون نفس الخزنة');
    $at = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)($in['at'] ?? '')) ? $in['at'] : today();
    $way = array_key_exists($in['method'] ?? '', KJ_PAY_WAYS) ? $in['method'] : 'cash';
    $row = ['kind' => $kind, 'at' => $at . ' ' . date('H:i:s'), 'party_type' => $ptype, 'party_id' => $pid ?: null, 'party_name' => $ptype === 'other' ? mb_substr($pname, 0, 120) : party_name($ptype, $pid, $pname),
        'amount' => $amount, 'cash_account_id' => $cash, 'counter_account_id' => $counter, 'method' => $way,
        'cheque_no' => $way === 'cheque' ? mb_substr(trim((string)($in['cheque_no'] ?? '')), 0, 40) : null,
        'cheque_date' => $way === 'cheque' && preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)($in['cheque_date'] ?? '')) ? $in['cheque_date'] : null,
        'cheque_bank' => $way === 'cheque' ? mb_substr(trim((string)($in['cheque_bank'] ?? '')), 0, 60) : null,
        'ref' => mb_substr(trim((string)($in['ref'] ?? '')), 0, 60), 'cc_id' => (int)($in['cc_id'] ?? 0) ?: null, 'branch_id' => (int)($in['branch_id'] ?? 0) ?: user_branch(),
        'memo' => mb_substr(trim((string)($in['memo'] ?? '')), 0, 300)];
    if ($way === 'cheque' && !$row['cheque_no']) throw new RuntimeException('اكتب رقم الشيك');
    return $row;
}

function voucher_post(array $v): int
{
    $lbl = $v['kind'] === 'receipt' ? 'سند قبض ' : 'سند صرف ';
    $memo = $lbl . $v['code'] . ' · ' . $v['party_name'] . ($v['memo'] ? ' · ' . $v['memo'] : '') . ($v['method'] === 'cheque' ? ' · شيك ' . $v['cheque_no'] : '');
    $a = (int)$v['amount'];
    $lines = $v['kind'] === 'receipt'
        ? [[(int)$v['cash_account_id'], $a, 0, null, null], [(int)$v['counter_account_id'], 0, $a, null, $v['cc_id'] ? (int)$v['cc_id'] : null]]
        : [[(int)$v['counter_account_id'], $a, 0, null, $v['cc_id'] ? (int)$v['cc_id'] : null], [(int)$v['cash_account_id'], 0, $a, null, null]];
    return (int)post_journal($memo, $lines, 'voucher', (int)$v['id'], $v['at'], ['kind' => 'voucher', 'branch' => (int)$v['branch_id'], 'attachment' => $v['attachment'] ?? null,
        'approved_by' => $v['approved_by'] ?? null, 'strict' => true, 'party' => [$v['party_type'], (int)$v['party_id'], $v['party_name']]]);
}

/** Create a voucher: posted now, or pending when over the approval limit and the user can't approve. */
function voucher_create(array $in, string $kind, ?string $file = null): array
{
    $row = voucher_row($in, $kind);
    $cfg = voucher_cfg();
    if ((int)$cfg['need_attach_over'] > 0 && $row['amount'] > (int)$cfg['need_attach_over'] && !$file) throw new RuntimeException('السند فوق ' . money((int)$cfg['need_attach_over']) . ' لازم له مرفق (صورة إيصال أو فاتورة)');
    if (period_closed($row['at'])) throw new RuntimeException('شهر ' . substr($row['at'], 0, 7) . ' مقفل');
    $no = (int)qv('SELECT COALESCE(MAX(no),0) FROM vouchers WHERE kind=?', [$kind]) + 1;
    $limit = (int)acct_cfg()['approve_over'];
    $pending = $limit > 0 && $row['amount'] > $limit && !can('finance.approve');
    $row += ['no' => $no, 'code' => voucher_code($kind, $no), 'attachment' => $file, 'status' => $pending ? 'pending' : 'posted', 'version' => 1,
        'user_id' => user()['id'] ?? null, 'approved_by' => $pending ? null : (user()['id'] ?? null), 'created_at' => now(), 'updated_at' => now()];
    $id = insert('vouchers', $row);
    $row['id'] = $id;
    if (!$pending) update('vouchers', $id, ['journal_id' => voucher_post($row)]);
    audit('voucher.' . $kind, 'voucher', $id, ['amount' => $row['amount'], 'status' => $row['status']]);
    return ['id' => $id, 'code' => $row['code'], 'status' => $row['status']];
}

function voucher_approve(int $id, bool $ok, string $reason = ''): void
{
    if (!can('finance.approve')) throw new RuntimeException('الاعتماد محتاج صلاحية «اعتماد القيود»');
    $v = q1("SELECT * FROM vouchers WHERE id=? AND status='pending'", [$id]);
    if (!$v) throw new RuntimeException('السند مش منتظر اعتماد');
    if (!$ok) { update('vouchers', $id, ['status' => 'rejected', 'cancel_reason' => mb_substr($reason, 0, 200), 'updated_at' => now()]); audit('voucher.reject', 'voucher', $id); return; }
    $v['approved_by'] = user()['id'];
    update('vouchers', $id, ['status' => 'posted', 'approved_by' => $v['approved_by'], 'journal_id' => voucher_post($v), 'updated_at' => now()]);
    audit('voucher.approve', 'voucher', $id);
}

/** Edit a posted voucher: its entry is reversed and a corrected one posted; the number stays, the version goes up. */
function voucher_edit(int $id, array $in, ?string $file = null): void
{
    $v = q1('SELECT * FROM vouchers WHERE id=?', [$id]);
    if (!$v || !in_array($v['status'], ['posted', 'pending'], true)) throw new RuntimeException('السند ده ملغي أو مرفوض');
    $row = voucher_row($in, $v['kind']);
    if (period_closed($row['at'])) throw new RuntimeException('شهر ' . substr($row['at'], 0, 7) . ' مقفل');
    $old = array_intersect_key($v, $row);
    if ($v['journal_id']) reverse_journal((int)$v['journal_id'], 'تعديل السند ' . $v['code']);
    $row += ['version' => (int)$v['version'] + 1, 'updated_at' => now(), 'attachment' => $file ?: $v['attachment']];
    update('vouchers', $id, $row);
    if ($v['status'] === 'posted') {
        $nv = q1('SELECT * FROM vouchers WHERE id=?', [$id]);
        update('vouchers', $id, ['journal_id' => voucher_post($nv)]);
    }
    insert('voucher_history', ['voucher_id' => $id, 'version' => (int)$v['version'], 'data' => json_encode($old, JSON_UNESCAPED_UNICODE), 'user_id' => user()['id'] ?? null, 'at' => now()]);
    audit('voucher.edit', 'voucher', $id, ['version' => $row['version']]);
}

function voucher_cancel(int $id, string $reason): void
{
    $v = q1('SELECT * FROM vouchers WHERE id=?', [$id]);
    if (!$v || !in_array($v['status'], ['posted', 'pending'], true)) throw new RuntimeException('السند اتلغى قبل كده');
    if ($reason === '') throw new RuntimeException('اكتب سبب الإلغاء');
    if ($v['journal_id']) reverse_journal((int)$v['journal_id'], 'إلغاء السند ' . $v['code'] . ': ' . $reason);
    update('vouchers', $id, ['status' => 'cancelled', 'cancel_reason' => mb_substr($reason, 0, 200), 'updated_at' => now()]);
    audit('voucher.cancel', 'voucher', $id, ['reason' => $reason]);
}

/* ---------------- banks ---------------- */

function bank_accounts(bool $all = false): array
{
    return qall('SELECT b.*, a.code, a.name acc_name FROM bank_accounts b JOIN accounts a ON a.id=b.account_id' . ($all ? '' : ' WHERE b.active=1') . ' ORDER BY a.code');
}
function bank_save(array $in, int $id = 0): int
{
    $name = trim((string)($in['name'] ?? ''));
    if ($name === '') throw new RuntimeException('اكتب اسم الحساب البنكي');
    $row = ['name' => mb_substr($name, 0, 80), 'bank' => mb_substr(trim((string)($in['bank'] ?? '')), 0, 80), 'branch' => mb_substr(trim((string)($in['branch'] ?? '')), 0, 80),
        'number' => mb_substr(trim((string)($in['number'] ?? '')), 0, 40), 'iban' => mb_substr(strtoupper(str_replace(' ', '', (string)($in['iban'] ?? ''))), 0, 40),
        'currency' => preg_match('/^[A-Z]{3}$/', (string)($in['currency'] ?? '')) ? $in['currency'] : 'EGP', 'note' => mb_substr(trim((string)($in['note'] ?? '')), 0, 200), 'active' => empty($in['inactive']) ? 1 : 0];
    if ($id) {
        $b = q1('SELECT * FROM bank_accounts WHERE id=?', [$id]);
        if (!$b) throw new RuntimeException('الحساب مش موجود');
        update('bank_accounts', $id, $row);
        q('UPDATE accounts SET name=?, currency=?, active=? WHERE id=?', [$row['name'] . ($row['bank'] ? ' · ' . $row['bank'] : ''), $row['currency'], $row['active'], $b['account_id']]);
        audit('bank.edit', 'bank', $id);
        return $id;
    }
    $code = 1121;
    while (qv('SELECT id FROM accounts WHERE code=?', [(string)$code]) && $code < 1129) $code++;
    if (qv('SELECT id FROM accounts WHERE code=?', [(string)$code])) { $code = 112001; while (qv('SELECT id FROM accounts WHERE code=?', [(string)$code])) $code++; }
    $aid = insert('accounts', ['code' => (string)$code, 'name' => $row['name'] . ($row['bank'] ? ' · ' . $row['bank'] : ''), 'name_en' => 'Bank: ' . $row['name'], 'type' => 'asset', 'parent_code' => '1000',
        'is_cash' => 1, 'system' => 0, 'nature' => 'dr', 'currency' => $row['currency'], 'postable' => 1, 'active' => $row['active']]);
    $id = insert('bank_accounts', $row + ['account_id' => $aid, 'created_at' => now()]);
    $open = to_cents($in['opening'] ?? 0);
    if ($open > 0) post_journal('رصيد افتتاحي ' . $row['name'], [[$aid, $open, 0], [acc_id('3100'), 0, $open]], 'bank', $id, null, ['kind' => 'opening', 'strict' => true]);
    audit('bank.add', 'bank', $id);
    return $id;
}

/** deposit (cash → bank), withdraw (bank → cash), transfer (bank → bank), fee (bank charges), income (interest / other). */
function bank_move(string $type, array $in): int
{
    $amt = to_cents($in['amount'] ?? 0);
    if ($amt <= 0) throw new RuntimeException('اكتب المبلغ');
    $bank = (int)($in['bank_acc'] ?? 0);
    if (!q1('SELECT id FROM bank_accounts WHERE account_id=?', [$bank])) throw new RuntimeException('اختار الحساب البنكي');
    $other = (int)($in['other_acc'] ?? 0);
    $note = trim((string)($in['note'] ?? ''));
    $at = (preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)($in['at'] ?? '')) ? $in['at'] : today()) . ' ' . date('H:i:s');
    $nm = fn($id) => (string)qv('SELECT name FROM accounts WHERE id=?', [$id]);
    [$memo, $lines] = match ($type) {
        'deposit' => ['إيداع في ' . $nm($bank) . ' من ' . $nm($other), [[$bank, $amt, 0], [$other, 0, $amt]]],
        'withdraw' => ['سحب من ' . $nm($bank) . ' إلى ' . $nm($other), [[$other, $amt, 0], [$bank, 0, $amt]]],
        'transfer' => ['تحويل من ' . $nm($bank) . ' إلى ' . $nm($other), [[$other, $amt, 0], [$bank, 0, $amt]]],
        'fee' => ['مصاريف بنكية ' . $nm($bank), [[acc_id('6800'), $amt, 0], [$bank, 0, $amt]]],
        'income' => ['فوائد / إيرادات بنكية ' . $nm($bank), [[$bank, $amt, 0], [acc_id('4950'), 0, $amt]]],
        default => throw new RuntimeException('نوع حركة غلط'),
    };
    if (in_array($type, ['deposit', 'withdraw', 'transfer'], true)) {
        if (!q1('SELECT id FROM accounts WHERE id=? AND is_cash=1', [$other]) || $other === $bank) throw new RuntimeException('اختار الخزنة أو الحساب التاني');
    }
    $ref = mb_substr(trim((string)($in['ref'] ?? '')), 0, 60);
    $jid = (int)post_journal($memo . ($ref ? ' · مرجع ' . $ref : '') . ($note ? ' · ' . $note : ''), $lines, 'bank', null, $at, ['kind' => 'bank', 'strict' => true]);
    audit('bank.' . $type, 'journal', $jid, ['amount' => $amt]);
    return $jid;
}

/* ---------------- party statements ---------------- */

/** Tag automatic entries with their party (supplier payments, purchases, advances, payroll, delivery settlements, shortages). Cheap; idempotent. */
function journal_party_sync(): void
{
    $pdo = db();
    $pdo->exec("UPDATE journal SET party_type='supplier', party_id=(SELECT supplier_id FROM supplier_payments s WHERE s.id=journal.ref_id) WHERE party_type IS NULL AND ref_type='supplier_payment'");
    $pdo->exec("UPDATE journal SET party_type='supplier', party_id=(SELECT supplier_id FROM receipts_in r WHERE r.id=journal.ref_id) WHERE party_type IS NULL AND ref_type='receipt' AND (SELECT supplier_id FROM receipts_in r WHERE r.id=journal.ref_id) IS NOT NULL");
    $pdo->exec("UPDATE journal SET party_type='supplier', party_id=(SELECT supplier_id FROM expenses e WHERE e.id=journal.ref_id) WHERE party_type IS NULL AND ref_type='expense' AND (SELECT supplier_id FROM expenses e WHERE e.id=journal.ref_id) IS NOT NULL");
    $pdo->exec("UPDATE journal SET party_type='employee', party_id=(SELECT employee_id FROM advances a WHERE a.id=journal.ref_id) WHERE party_type IS NULL AND ref_type='advance'");
    $pdo->exec("UPDATE journal SET party_type='employee', party_id=(SELECT employee_id FROM payroll p WHERE p.id=journal.ref_id) WHERE party_type IS NULL AND ref_type='payroll'");
    $pdo->exec("UPDATE journal SET party_type='employee', party_id=(SELECT e.id FROM shifts s JOIN employees e ON e.user_id=s.user_id WHERE s.id=journal.ref_id LIMIT 1) WHERE party_type IS NULL AND ref_type='shortage'");
    $pdo->exec("UPDATE journal SET party_type=CASE (SELECT kind FROM delivery_settlements d WHERE d.id=journal.ref_id) WHEN 'partner' THEN 'partner' ELSE 'employee' END, party_id=(SELECT ref_id FROM delivery_settlements d WHERE d.id=journal.ref_id) WHERE party_type IS NULL AND ref_type='settlement'");
    $pdo->exec("UPDATE journal SET party_type='partner', party_id=(SELECT partner_id FROM orders o WHERE o.id=journal.ref_id) WHERE party_type IS NULL AND ref_type='commission'");
    $pdo->exec("UPDATE journal SET party_type=(SELECT party_type FROM journal j2 WHERE j2.id=journal.reversal_of), party_id=(SELECT party_id FROM journal j2 WHERE j2.id=journal.reversal_of), party_name=(SELECT party_name FROM journal j2 WHERE j2.id=journal.reversal_of) WHERE party_type IS NULL AND reversal_of IS NOT NULL");
}

/** Accounts that carry a party's balance. */
function party_control_accounts(string $type, int $id): array
{
    $c = match ($type) {
        'supplier' => ['2100'], 'employee' => ['1300', '2200', '1160'], 'customer' => ['1400', '2400'], default => [],
    };
    $ids = array_map('acc_id', $c);
    if ($type === 'partner' && $id && function_exists('partner_account')) $ids[] = partner_account($id);
    return $ids;
}

/** Statement lines: opening balance before $from, then each movement with a running balance (debit - credit on the party's accounts). */
function party_statement(string $type, int $id, string $name, string $from, string $to): array
{
    journal_party_sync();
    $ctl = party_control_accounts($type, $id);
    $w = $type === 'other' ? 'j.party_type=\'other\' AND j.party_name=?' : 'j.party_type=? AND j.party_id=?';
    $wa = $type === 'other' ? [$name] : [$type, $id];
    // control-account lines + the counter line of vouchers / manual entries tagged with the party
    $acc = $ctl ? 'l.account_id IN (' . implode(',', array_map('intval', $ctl)) . ')' : '0';
    $sel = "SELECT j.id jid, j.at, j.memo, j.ref_type, j.ref_id, j.kind, SUM(l.debit) d, SUM(l.credit) c FROM journal j JOIN journal_lines l ON l.journal_id=j.id
        JOIN accounts a ON a.id=l.account_id WHERE $w AND ($acc OR (j.ref_type IN ('voucher','manual','reversal') AND a.is_cash=0))";
    $open = q1("SELECT COALESCE(SUM(d),0) d, COALESCE(SUM(c),0) c FROM ($sel AND j.at<? GROUP BY j.id)", [...$wa, $from . ' 00:00:00']);
    $rows = qall("$sel AND j.at BETWEEN ? AND ? GROUP BY j.id ORDER BY j.at, j.id", [...$wa, $from . ' 00:00:00', $to . ' 23:59:59']);
    $bal = (int)$open['d'] - (int)$open['c'];
    $ob = $bal;
    foreach ($rows as &$r) { $bal += (int)$r['d'] - (int)$r['c']; $r['bal'] = $bal; }
    return ['opening' => $ob, 'rows' => $rows, 'closing' => $bal, 'debit' => array_sum(array_column($rows, 'd')), 'credit' => array_sum(array_column($rows, 'c'))];
}

/* ---------------- editing posted entries ---------------- */

/** Edit a manual journal: the old one is reversed (kept in the log) and the corrected one posted, linked to it. */
function journal_edit(int $jid, string $memo, array $lines, string $at, int $branch, ?string $file): int
{
    $j = q1('SELECT * FROM journal WHERE id=?', [$jid]);
    if (!$j || $j['reversed_by'] || !in_array($j['kind'], ['manual', 'opening', 'adjust', 'depreciation'], true)) throw new RuntimeException('القيد ده مش قيد يدوي أو اتعكس قبل كده. القيود التلقائية بتتعدل من مصدرها (الفاتورة، المصروف، السند)');
    if (period_closed($at) || period_closed($j['at'])) throw new RuntimeException('الشهر مقفل. افتحه الأول من «الفترات والإقفال»');
    if (!can('finance.approve') && array_sum(array_column($lines, 1)) > (int)acct_cfg()['approve_over'] && (int)acct_cfg()['approve_over'] > 0) throw new RuntimeException('تعديل قيد بالمبلغ ده محتاج صلاحية الاعتماد');
    reverse_journal($jid, 'تعديل');
    $new = (int)post_journal($memo . ' (تعديل للقيد #' . $jid . ')', $lines, 'manual', null, $at, ['kind' => $j['kind'], 'branch' => $branch, 'attachment' => $file ?: $j['attachment'], 'approved_by' => user()['id'] ?? null,
        'party' => $j['party_type'] ? [$j['party_type'], (int)$j['party_id'], (string)$j['party_name']] : null]);
    q('UPDATE journal SET edited_from=? WHERE id=?', [$jid, $new]);
    audit('journal.edit', 'journal', $jid, ['new' => $new]);
    return $new;
}

/** Edit an expense: amount, item, paid-from, date, note, cost center. */
function expense_edit(int $eid, array $in): void
{
    $e = q1('SELECT * FROM expenses WHERE id=?', [$eid]);
    if (!$e) throw new RuntimeException('المصروف مش موجود');
    if ($e['shift_id']) throw new RuntimeException('مصروف من درج الكاشير بيتعدل من الوردية مش من هنا');
    $amt = to_cents($in['amount'] ?? 0);
    $acc = (int)($in['account_id'] ?? 0); $from = (int)($in['paid_from'] ?? 0);
    if ($amt <= 0 || !q1("SELECT id FROM accounts WHERE id=? AND type='expense' AND postable=1", [$acc]) || !q1('SELECT id FROM accounts WHERE id=? AND is_cash=1', [$from])) throw new RuntimeException('راجع المبلغ والبند والخزنة');
    $at = (preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)($in['at'] ?? '')) ? $in['at'] : substr($e['at'], 0, 10)) . ' ' . substr($e['at'], 11, 8);
    if (period_closed($at) || period_closed($e['at'])) throw new RuntimeException('الشهر مقفل');
    if ($e['journal_id'] && !qv('SELECT reversed_by FROM journal WHERE id=?', [$e['journal_id']])) reverse_journal((int)$e['journal_id'], 'تعديل المصروف #' . $eid);
    $note = trim((string)($in['note'] ?? ''));
    $an = (string)qv('SELECT name FROM accounts WHERE id=?', [$acc]);
    $cc = (int)($in['cc_id'] ?? 0) ?: null;
    $jid = post_journal('مصروف: ' . $an . ($note ? ' · ' . $note : '') . ' (معدّل)', [[$acc, $amt, 0, null, $cc], [$from, 0, $amt]], 'expense', $eid, $at, ['strict' => true]);
    update('expenses', $eid, ['amount' => $amt, 'account_id' => $acc, 'paid_from' => $from, 'note' => $note, 'at' => $at, 'journal_id' => $jid]);
    audit('expense.edit', 'expense', $eid, ['from' => (int)$e['amount'], 'to' => $amt]);
}

/* ---------------- amount in words (Arabic, Egyptian pounds) ---------------- */

function ar_words(int $n): string
{
    if ($n === 0) return 'صفر';
    $ones = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
    $tens = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
    $hund = ['', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];
    $tri = function (int $x) use ($ones, $tens, $hund): string {
        $p = [];
        if ($x >= 100) { $p[] = $hund[intdiv($x, 100)]; $x %= 100; }
        if ($x >= 20) { $u = $x % 10; $p[] = ($u ? $ones[$u] . ' و' : '') . $tens[intdiv($x, 10)]; }
        elseif ($x > 0) $p[] = $ones[$x];
        return implode(' و', $p);
    };
    $scales = [[1000000000, 'مليار', 'ملياران', 'مليارات'], [1000000, 'مليون', 'مليونان', 'ملايين'], [1000, 'ألف', 'ألفان', 'آلاف']];
    $out = [];
    foreach ($scales as [$v, $one, $two, $many]) {
        if ($n >= $v) {
            $k = intdiv($n, $v); $n %= $v;
            $out[] = $k === 1 ? $one : ($k === 2 ? $two : ($k <= 10 ? $tri($k) . ' ' . $many : $tri($k) . ' ' . $one));
        }
    }
    if ($n) $out[] = $tri($n);
    return implode(' و', $out);
}
function money_words(int $cents): string
{
    $p = intdiv(abs($cents), 100); $c = abs($cents) % 100;
    return 'فقط ' . ar_words($p) . ' جنيه مصري' . ($c ? ' و' . ar_words($c) . ' قرش' : '') . ' لا غير';
}

/* ---------------- schema (migration 11) ---------------- */

function kj_vouchers_schema(PDO $pdo): void
{
    $pdo->exec(<<<SQL
    CREATE TABLE vouchers (
        id INTEGER PRIMARY KEY, kind TEXT NOT NULL, no INTEGER NOT NULL, code TEXT NOT NULL, at TEXT NOT NULL, party_type TEXT NOT NULL DEFAULT 'other', party_id INTEGER, party_name TEXT,
        amount INTEGER NOT NULL, cash_account_id INTEGER NOT NULL, counter_account_id INTEGER NOT NULL, method TEXT NOT NULL DEFAULT 'cash', cheque_no TEXT, cheque_date TEXT, cheque_bank TEXT,
        ref TEXT, cc_id INTEGER, branch_id INTEGER NOT NULL DEFAULT 1, memo TEXT, attachment TEXT, journal_id INTEGER, status TEXT NOT NULL DEFAULT 'posted', version INTEGER NOT NULL DEFAULT 1,
        cancel_reason TEXT, user_id INTEGER, approved_by INTEGER, created_at TEXT NOT NULL, updated_at TEXT, UNIQUE(kind, no)
    );
    CREATE INDEX vouchers_party ON vouchers(party_type, party_id);
    CREATE TABLE voucher_history (id INTEGER PRIMARY KEY, voucher_id INTEGER NOT NULL, version INTEGER NOT NULL, data TEXT, user_id INTEGER, at TEXT NOT NULL);
    CREATE TABLE bank_accounts (
        id INTEGER PRIMARY KEY, account_id INTEGER NOT NULL UNIQUE, name TEXT NOT NULL, bank TEXT, branch TEXT, number TEXT, iban TEXT, currency TEXT NOT NULL DEFAULT 'EGP',
        note TEXT, active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL
    );
    ALTER TABLE journal ADD COLUMN party_type TEXT;
    ALTER TABLE journal ADD COLUMN party_id INTEGER;
    ALTER TABLE journal ADD COLUMN party_name TEXT;
    ALTER TABLE journal ADD COLUMN edited_from INTEGER;
    ALTER TABLE journal_lines ADD COLUMN cleared_at TEXT;
    CREATE INDEX journal_party ON journal(party_type, party_id);
    SQL);
    $pdo->exec("INSERT OR IGNORE INTO accounts(code,name,name_en,type,parent_code,is_cash,system,nature,postable) VALUES('4950','إيرادات أخرى (فوائد بنكية وغيرها)','Other income','income','4000',0,1,'cr',1)");
    // the existing bank account (1120) becomes the first bank in the bank list
    $bid = $pdo->query("SELECT id FROM accounts WHERE code='1120'")->fetchColumn();
    if ($bid) $pdo->prepare("INSERT OR IGNORE INTO bank_accounts(account_id,name,currency,created_at) VALUES(?,?,?,?)")->execute([(int)$bid, 'البنك', 'EGP', date('Y-m-d H:i:s')]);
}
