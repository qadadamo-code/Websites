<?php
// Finance & accounting: cash accounts, expenses, suppliers, transfers, journal, trial balance, P&L, balance sheet, chart of accounts.
declare(strict_types=1);
require_once __DIR__ . '/_init.php';
$u = require_perm('finance.view');
$manage = can('finance.manage');
$tab = $_GET['tab'] ?? 'overview';
$from = preg_match('/^\d{4}-\d{2}-\d{2}$/', $_GET['from'] ?? '') ? $_GET['from'] : date('Y-m-01');
$to = preg_match('/^\d{4}-\d{2}-\d{2}$/', $_GET['to'] ?? '') ? $_GET['to'] : today();
$cashAcc = cash_accounts();
$expAcc = expense_accounts();
$accName = fn(int $id) => (string)qv('SELECT code || \' · \' || name FROM accounts WHERE id=?', [$id]);

// Attachment download (stored outside the web root folder rules: storage/ is denied by .htaccess).
if (!empty($_GET['file'])) {
    $ex = q1('SELECT attachment FROM expenses WHERE id=?', [(int)$_GET['file']]);
    $path = $ex && $ex['attachment'] ? KJ_STORAGE . '/expenses/' . basename($ex['attachment']) : '';
    if (!$path || !is_file($path)) { http_response_code(404); exit; }
    header('Content-Type: ' . (mime_content_type($path) ?: 'application/octet-stream'));
    readfile($path);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!$manage) { flash('مش عندك صلاحية تعديل الحسابات', 'err'); redirect('finance.php?tab=' . urlencode($tab)); }
    $act = $_POST['act'] ?? '';
    try {
        db()->beginTransaction();
        switch ($act) {
            case 'expense': {
                $file = null;
                if (!empty($_FILES['file']['tmp_name']) && is_uploaded_file($_FILES['file']['tmp_name']) && $_FILES['file']['size'] <= 8 * 1024 * 1024) {
                    $ext = strtolower(pathinfo((string)$_FILES['file']['name'], PATHINFO_EXTENSION));
                    if (in_array($ext, ['jpg', 'jpeg', 'png', 'webp', 'pdf'], true)) {
                        @mkdir(KJ_STORAGE . '/expenses', 0775, true);
                        $file = date('Ymd-His') . '-' . bin2hex(random_bytes(4)) . '.' . $ext;
                        move_uploaded_file($_FILES['file']['tmp_name'], KJ_STORAGE . '/expenses/' . $file);
                    }
                }
                $sid = (int)($_POST['supplier_id'] ?? 0) ?: null;
                record_expense((int)$_POST['account_id'], to_cents($_POST['amount'] ?? 0), (int)$_POST['paid_from'], trim((string)($_POST['note'] ?? '')), $sid, null, ($_POST['at'] ?? today()) . ' ' . date('H:i:s'), $file);
                flash('اتسجل المصروف');
                break;
            }
            case 'pay_supplier': {
                $sid = (int)$_POST['supplier_id']; $amt = to_cents($_POST['amount'] ?? 0); $fromAcc = (int)$_POST['paid_from'];
                if ($amt <= 0 || !$sid) throw new RuntimeException('اختار المورد واكتب المبلغ');
                $sn = (string)qv('SELECT name FROM suppliers WHERE id=?', [$sid]);
                $pid = insert('supplier_payments', ['supplier_id' => $sid, 'amount' => $amt, 'paid_from' => $fromAcc, 'note' => trim((string)($_POST['note'] ?? '')), 'at' => now(), 'user_id' => $u['id']]);
                $jid = post_journal('سداد للمورد ' . $sn, [[acc_id('2100'), $amt, 0], [$fromAcc, 0, $amt]], 'supplier_payment', $pid);
                update('supplier_payments', $pid, ['journal_id' => $jid]);
                audit('supplier.pay', 'supplier', $sid, ['amount' => $amt]);
                flash('اتسجل السداد');
                break;
            }
            case 'supplier': {
                $name = trim((string)($_POST['name'] ?? ''));
                if ($name === '') throw new RuntimeException('اكتب اسم المورد');
                insert('suppliers', ['name' => $name, 'phone' => trim((string)($_POST['phone'] ?? '')), 'note' => trim((string)($_POST['note'] ?? '')), 'created_at' => now()]);
                flash('اتضاف المورد');
                break;
            }
            case 'transfer': {
                $a = (int)$_POST['from_acc']; $b = (int)$_POST['to_acc']; $amt = to_cents($_POST['amount'] ?? 0);
                if ($a === $b || $amt <= 0) throw new RuntimeException('اختار حسابين مختلفين واكتب المبلغ');
                post_journal('تحويل: ' . trim((string)($_POST['note'] ?? '')), [[$b, $amt, 0], [$a, 0, $amt]], 'transfer', null);
                audit('finance.transfer', 'account', $a, ['to' => $b, 'amount' => $amt]);
                flash('اتسجل التحويل');
                break;
            }
            case 'owner': { // capital in / owner drawings
                $amt = to_cents($_POST['amount'] ?? 0); $acc = (int)$_POST['cash_acc'];
                if ($amt <= 0) throw new RuntimeException('اكتب المبلغ');
                if (($_POST['kind'] ?? '') === 'in') post_journal('إضافة رأس مال: ' . trim((string)($_POST['note'] ?? '')), [[$acc, $amt, 0], [acc_id('3100'), 0, $amt]], 'owner', null);
                else post_journal('مسحوبات المالك: ' . trim((string)($_POST['note'] ?? '')), [[acc_id('3200'), $amt, 0], [$acc, 0, $amt]], 'owner', null);
                flash('اتسجلت الحركة');
                break;
            }
            case 'journal': {
                $lines = [];
                foreach (($_POST['acc'] ?? []) as $i => $acc) {
                    $d = to_cents($_POST['dr'][$i] ?? 0); $c = to_cents($_POST['cr'][$i] ?? 0);
                    if ((int)$acc && ($d || $c)) $lines[] = [(int)$acc, $d, $c, trim((string)($_POST['ln'][$i] ?? ''))];
                }
                if (count($lines) < 2) throw new RuntimeException('القيد محتاج سطرين على الأقل');
                post_journal(trim((string)($_POST['memo'] ?? 'قيد يدوي')) ?: 'قيد يدوي', $lines, 'manual', null, ($_POST['at'] ?? today()) . ' 12:00:00');
                flash('اتسجل القيد');
                break;
            }
            case 'account': {
                $code = preg_replace('/\D/', '', (string)($_POST['code'] ?? ''));
                $parent = q1('SELECT * FROM accounts WHERE code=?', [(string)($_POST['parent'] ?? '')]);
                if (strlen($code) < 4 || !$parent || qv('SELECT id FROM accounts WHERE code=?', [$code])) throw new RuntimeException('الكود لازم يكون جديد (4 أرقام) واختار الحساب الرئيسي');
                insert('accounts', ['code' => $code, 'name' => trim((string)$_POST['name']), 'type' => $parent['type'], 'parent_code' => $parent['code'], 'is_cash' => !empty($_POST['is_cash']) ? 1 : 0, 'system' => 0, 'active' => 1]);
                flash('اتضاف الحساب');
                break;
            }
        }
        db()->commit();
    } catch (Throwable $e) {
        if (db()->inTransaction()) db()->rollBack();
        flash($e->getMessage(), 'err');
    }
    redirect('finance.php?tab=' . urlencode($tab) . '&from=' . $from . '&to=' . $to);
}

$accounts = qall('SELECT * FROM accounts WHERE active=1 ORDER BY code');
$byCode = [];
foreach ($accounts as $a) $byCode[$a['code']] = $a;
$balAll = account_balances(null, $to);
$balRange = account_balances($from, $to);
$bal = fn(array $a, array $b) => ($b[(int)$a['id']]['d'] ?? 0) - ($b[(int)$a['id']]['c'] ?? 0); // debit-positive
$sumType = function (string $type, array $b) use ($accounts, $bal) { $s = 0; foreach ($accounts as $a) if ($a['type'] === $type && $a['parent_code']) $s += $bal($a, $b); return $s; };
$income = -$sumType('income', $balRange);
$expense = $sumType('expense', $balRange);

layout_head('المالية والحسابات', 'finance.php');
$tabs = ['overview' => 'نظرة عامة', 'expenses' => 'المصروفات', 'suppliers' => 'الموردين', 'cash' => 'الخزنة والتحويلات', 'pl' => 'الأرباح والخسائر', 'bs' => 'الميزانية', 'trial' => 'ميزان المراجعة', 'journal' => 'القيود', 'accounts' => 'دليل الحسابات'];
?>
<div class="tabs-nav"><?php foreach ($tabs as $k => $l) echo '<a href="?tab=' . $k . '&from=' . $from . '&to=' . $to . '" class="' . ($tab === $k ? 'on' : '') . '">' . $l . '</a>'; ?></div>
<?php if (in_array($tab, ['overview', 'expenses', 'pl', 'trial', 'journal'], true)): ?>
<form class="card row" style="align-items:flex-end"><input type="hidden" name="tab" value="<?= e($tab) ?>">
  <div><label>من</label><input type="date" name="from" value="<?= e($from) ?>"></div><div><label>إلى</label><input type="date" name="to" value="<?= e($to) ?>"></div>
  <div><button class="btn">عرض</button></div>
  <div class="small muted">اختصارات: <a href="?tab=<?= e($tab) ?>&from=<?= today() ?>&to=<?= today() ?>">النهارده</a> · <a href="?tab=<?= e($tab) ?>&from=<?= date('Y-m-01') ?>&to=<?= today() ?>">الشهر ده</a> · <a href="?tab=<?= e($tab) ?>&from=<?= date('Y-01-01') ?>&to=<?= today() ?>">السنة</a></div>
</form>
<?php endif; ?>

<?php if ($tab === 'overview'):
    $sales = -(($balRange[acc_id('4100')]['d'] ?? 0) - ($balRange[acc_id('4100')]['c'] ?? 0));
    $cogs = ($balRange[acc_id('5100')]['d'] ?? 0) - ($balRange[acc_id('5100')]['c'] ?? 0);
    $opex = qall("SELECT a.name, SUM(l.debit-l.credit) v FROM journal_lines l JOIN journal j ON j.id=l.journal_id JOIN accounts a ON a.id=l.account_id WHERE a.type='expense' AND a.code NOT IN ('5100') AND j.at BETWEEN ? AND ? GROUP BY a.id HAVING v<>0 ORDER BY v DESC", [$from . ' 00:00:00', $to . ' 23:59:59']);
    $owed = (int)qv('SELECT COALESCE(SUM(total-paid),0) FROM receipts_in') - (int)qv('SELECT COALESCE(SUM(amount),0) FROM supplier_payments');
?>
<div class="kpis">
  <div class="kpi"><small>صافي المبيعات</small><b><?= money($income) ?></b><span>من <?= e($from) ?> إلى <?= e($to) ?></span></div>
  <div class="kpi olive"><small>مجمل الربح</small><b><?= money($sales - $cogs) ?></b><span>المبيعات ناقص تكلفة البضاعة</span></div>
  <div class="kpi brown"><small>صافي الربح</small><b class="<?= $income - $expense < 0 ? 'neg' : '' ?>"><?= money($income - $expense) ?></b><span>بعد كل المصروفات</span></div>
  <div class="kpi"><small>مستحق للموردين</small><b><?= money($owed) ?></b><span><a href="?tab=suppliers">التفاصيل</a></span></div>
</div>
<div class="grid2">
  <div class="card"><h3>الفلوس فين دلوقتي</h3><table class="t"><?php $tc = 0; foreach ($cashAcc as $a): $v = ($balAll[(int)$a['id']]['d'] ?? 0) - ($balAll[(int)$a['id']]['c'] ?? 0); $tc += $v; ?><tr><td><?= e($a['name']) ?></td><td class="n"><?= money($v) ?></td></tr><?php endforeach; ?><tr class="total"><td>الإجمالي</td><td class="n"><?= money($tc) ?></td></tr></table>
    <p class="help">«نقدية الدرج» = اللي المفروض في درج الكاشير. لما تنقل الفلوس للخزنة أو البنك سجّلها من «الخزنة والتحويلات».</p></div>
  <div class="card"><h3>المصروفات في الفترة</h3><table class="t"><?php foreach ($opex as $r): ?><tr><td><?= e($r['name']) ?></td><td class="n"><?= money((int)$r['v']) ?></td></tr><?php endforeach; ?><?php if (!$opex): ?><tr><td class="muted">مفيش مصروفات</td></tr><?php endif; ?></table></div>
</div>

<?php elseif ($tab === 'expenses'):
    $rows = qall('SELECT e.*, a.name acc, c.name src, s.name sup, us.name uname FROM expenses e JOIN accounts a ON a.id=e.account_id LEFT JOIN accounts c ON c.id=e.paid_from LEFT JOIN suppliers s ON s.id=e.supplier_id LEFT JOIN users us ON us.id=e.user_id WHERE e.at BETWEEN ? AND ? ORDER BY e.at DESC LIMIT 500', [$from . ' 00:00:00', $to . ' 23:59:59']);
    $sups = qall('SELECT id, name FROM suppliers ORDER BY name');
?>
<?php if ($manage): ?>
<form method="post" enctype="multipart/form-data" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="expense"><h3>تسجيل مصروف</h3>
  <div class="row">
    <div><label>البند</label><select name="account_id"><?php foreach ($expAcc as $a) echo '<option value="' . $a['id'] . '">' . e($a['name']) . '</option>'; ?></select></div>
    <div><label>المبلغ (ج.م)</label><input name="amount" inputmode="decimal" required></div>
    <div><label>اتدفع من</label><select name="paid_from"><?php foreach ($cashAcc as $a) echo '<option value="' . $a['id'] . '"' . ($a['code'] === '1110' ? ' selected' : '') . '>' . e($a['name']) . '</option>'; ?></select></div>
    <div><label>التاريخ</label><input type="date" name="at" value="<?= today() ?>"></div>
  </div>
  <div class="row" style="margin-top:10px">
    <div><label>المورد (اختياري)</label><select name="supplier_id"><option value="">—</option><?php foreach ($sups as $s) echo '<option value="' . $s['id'] . '">' . e($s['name']) . '</option>'; ?></select></div>
    <div style="flex:2"><label>التفاصيل</label><input name="note" placeholder="مثال: فاتورة كهرباء نوفمبر"></div>
    <div><label>صورة الفاتورة</label><input type="file" name="file" accept="image/*,application/pdf"></div>
  </div>
  <div class="bar-actions" style="margin-top:14px"><button class="btn primary">حفظ المصروف</button></div>
</form>
<?php endif; ?>
<div class="card"><h3>المصروفات (<?= money(array_sum(array_column($rows, 'amount'))) ?>)</h3><table class="t"><tr><th>التاريخ</th><th>البند</th><th>التفاصيل</th><th>من</th><th>بواسطة</th><th>المبلغ</th><th></th></tr>
<?php foreach ($rows as $r): ?><tr><td class="small"><?= e(substr($r['at'], 0, 16)) ?></td><td><?= e($r['acc']) ?></td><td class="small"><?= e((string)$r['note']) ?><?= $r['sup'] ? ' · ' . e($r['sup']) : '' ?><?= $r['shift_id'] ? ' <span class="badge info">درج الكاشير</span>' : '' ?></td><td class="small"><?= e((string)$r['src']) ?></td><td class="small"><?= e((string)$r['uname']) ?></td><td class="n"><?= money((int)$r['amount']) ?></td><td><?= $r['attachment'] ? '<a target="_blank" href="?file=' . $r['id'] . '">الفاتورة</a>' : '' ?></td></tr><?php endforeach; ?>
<?php if (!$rows): ?><tr><td colspan="7" class="muted">مفيش مصروفات في الفترة دي</td></tr><?php endif; ?></table></div>

<?php elseif ($tab === 'suppliers'):
    $sups = qall('SELECT * FROM suppliers ORDER BY name');
    $sid = (int)($_GET['sid'] ?? 0);
?>
<div class="grid2">
<div class="card"><h3>أرصدة الموردين</h3><table class="t"><tr><th>المورد</th><th>التليفون</th><th>المستحق له</th><th></th></tr>
<?php foreach ($sups as $s): $b = supplier_balance((int)$s['id']); ?><tr><td><b><?= e($s['name']) ?></b></td><td dir="ltr" class="small"><?= e((string)$s['phone']) ?></td><td class="n <?= $b > 0 ? 'neg' : '' ?>"><?= money($b) ?></td><td><a class="btn sm" href="?tab=suppliers&sid=<?= $s['id'] ?>">كشف حساب</a></td></tr><?php endforeach; ?>
<?php if (!$sups): ?><tr><td colspan="4" class="muted">مفيش موردين. ضيفهم من هنا أو من «المخزون ← استلام بضاعة».</td></tr><?php endif; ?></table></div>
<?php if ($manage): ?><div>
<form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="pay_supplier"><h3>سداد لمورد</h3>
  <label>المورد</label><select name="supplier_id"><?php foreach ($sups as $s) echo '<option value="' . $s['id'] . '"' . ($s['id'] == $sid ? ' selected' : '') . '>' . e($s['name']) . ' (' . money(supplier_balance((int)$s['id'])) . ')</option>'; ?></select>
  <label>المبلغ (ج.م)</label><input name="amount" inputmode="decimal" required>
  <label>اتدفع من</label><select name="paid_from"><?php foreach ($cashAcc as $a) echo '<option value="' . $a['id'] . '"' . ($a['code'] === '1110' ? ' selected' : '') . '>' . e($a['name']) . '</option>'; ?></select>
  <label>ملاحظة</label><input name="note"><div class="bar-actions" style="margin-top:14px"><button class="btn primary">تسجيل السداد</button></div></form>
<form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="supplier"><h3>مورد جديد</h3>
  <div class="row"><div><label>الاسم</label><input name="name" required></div><div><label>التليفون</label><input name="phone" inputmode="tel"></div></div><label>ملاحظة</label><input name="note">
  <div class="bar-actions" style="margin-top:14px"><button class="btn">إضافة</button></div></form>
</div><?php endif; ?>
</div>
<?php if ($sid && ($s = q1('SELECT * FROM suppliers WHERE id=?', [$sid]))):
    $mov = array_merge(
        array_map(fn($r) => ['at' => $r['at'], 'd' => 'فاتورة توريد ' . ($r['ref'] ?: '#' . $r['id']), 'in' => (int)$r['total'], 'out' => (int)$r['paid']], qall('SELECT * FROM receipts_in WHERE supplier_id=?', [$sid])),
        array_map(fn($r) => ['at' => $r['at'], 'd' => 'سداد' . ($r['note'] ? ' · ' . $r['note'] : ''), 'in' => 0, 'out' => (int)$r['amount']], qall('SELECT * FROM supplier_payments WHERE supplier_id=?', [$sid])));
    usort($mov, fn($a, $b) => strcmp($a['at'], $b['at']));
    $run = 0; ?>
<div class="card"><div class="bar-actions" style="margin:0"><h3 style="margin:0">كشف حساب: <?= e($s['name']) ?></h3><span class="grow"></span><button class="btn sm" onclick="print()">طباعة</button></div>
<table class="t"><tr><th>التاريخ</th><th>البيان</th><th>عليه (توريد)</th><th>مدفوع</th><th>الرصيد</th></tr>
<?php foreach ($mov as $m): $run += $m['in'] - $m['out']; ?><tr><td class="small"><?= e(substr($m['at'], 0, 10)) ?></td><td><?= e($m['d']) ?></td><td class="n"><?= $m['in'] ? money($m['in']) : '' ?></td><td class="n"><?= $m['out'] ? money($m['out']) : '' ?></td><td class="n"><?= money($run) ?></td></tr><?php endforeach; ?></table></div>
<?php endif; ?>

<?php elseif ($tab === 'cash'): ?>
<div class="grid2">
<div class="card"><h3>أرصدة النقدية والحسابات</h3><table class="t"><?php foreach ($cashAcc as $a): $v = ($balAll[(int)$a['id']]['d'] ?? 0) - ($balAll[(int)$a['id']]['c'] ?? 0); ?><tr><td><?= e($a['name']) ?></td><td class="n"><?= money($v) ?></td></tr><?php endforeach; ?></table>
  <p class="help">المبيعات بالكاش بتدخل «نقدية الدرج»، والفيزا وInstaPay وفودافون كاش كل واحدة في حسابها. آخر اليوم حوّل الكاش من الدرج للخزنة أو البنك.</p></div>
<?php if ($manage): ?><div>
<form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="transfer"><h3>تحويل بين الحسابات</h3>
  <div class="row"><div><label>من</label><select name="from_acc"><?php foreach ($cashAcc as $a) echo '<option value="' . $a['id'] . '">' . e($a['name']) . '</option>'; ?></select></div>
  <div><label>إلى</label><select name="to_acc"><?php foreach ($cashAcc as $a) echo '<option value="' . $a['id'] . '"' . ($a['code'] === '1110' ? ' selected' : '') . '>' . e($a['name']) . '</option>'; ?></select></div></div>
  <div class="row"><div><label>المبلغ (ج.م)</label><input name="amount" inputmode="decimal" required></div><div><label>ملاحظة</label><input name="note" placeholder="توريد كاش الوردية للخزنة"></div></div>
  <div class="bar-actions" style="margin-top:14px"><button class="btn primary">تحويل</button></div></form>
<form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="owner"><h3>رأس المال ومسحوبات المالك</h3>
  <div class="row"><div><label>الحركة</label><select name="kind"><option value="in">إضافة رأس مال</option><option value="out">مسحوبات المالك</option></select></div>
  <div><label>الحساب</label><select name="cash_acc"><?php foreach ($cashAcc as $a) echo '<option value="' . $a['id'] . '"' . ($a['code'] === '1110' ? ' selected' : '') . '>' . e($a['name']) . '</option>'; ?></select></div></div>
  <div class="row"><div><label>المبلغ (ج.م)</label><input name="amount" inputmode="decimal" required></div><div><label>ملاحظة</label><input name="note"></div></div>
  <div class="bar-actions" style="margin-top:14px"><button class="btn">تسجيل</button></div></form>
</div><?php endif; ?>
</div>

<?php elseif ($tab === 'pl'):
    $sec = function (string $type, int $sign) use ($accounts, $balRange, $bal) { $o = []; foreach ($accounts as $a) if ($a['type'] === $type && $a['parent_code']) { $v = $sign * $bal($a, $balRange); if ($v) $o[] = [$a, $v]; } return $o; };
    $inc = $sec('income', -1); $cost = array_filter($sec('expense', 1), fn($x) => $x[0]['parent_code'] === '5000'); $op = array_filter($sec('expense', 1), fn($x) => $x[0]['parent_code'] === '6000');
    $ti = array_sum(array_column($inc, 1)); $tcst = array_sum(array_column($cost, 1)); $top = array_sum(array_column($op, 1)); ?>
<div class="card"><div class="bar-actions" style="margin:0"><h3 style="margin:0">قائمة الأرباح والخسائر · <?= e($from) ?> → <?= e($to) ?></h3><span class="grow"></span><button class="btn sm" onclick="print()">طباعة</button></div>
<table class="t">
  <tr class="sub"><td colspan="2"><b>الإيرادات</b></td></tr><?php foreach ($inc as [$a, $v]): ?><tr><td><?= e($a['name']) ?></td><td class="n"><?= money($v) ?></td></tr><?php endforeach; ?>
  <tr class="total"><td>صافي الإيرادات</td><td class="n"><?= money($ti) ?></td></tr>
  <tr class="sub"><td colspan="2"><b>تكلفة المبيعات</b></td></tr><?php foreach ($cost as [$a, $v]): ?><tr><td><?= e($a['name']) ?></td><td class="n"><?= money($v) ?></td></tr><?php endforeach; ?>
  <tr class="total"><td>مجمل الربح</td><td class="n"><?= money($ti - $tcst) ?> <span class="small muted"><?= $ti ? round(($ti - $tcst) * 100 / $ti, 1) . '%' : '' ?></span></td></tr>
  <tr class="sub"><td colspan="2"><b>المصروفات التشغيلية</b></td></tr><?php foreach ($op as [$a, $v]): ?><tr><td><?= e($a['name']) ?></td><td class="n"><?= money($v) ?></td></tr><?php endforeach; ?>
  <tr class="total"><td>إجمالي المصروفات</td><td class="n"><?= money($top) ?></td></tr>
  <tr class="total"><td>صافي الربح</td><td class="n <?= $ti - $tcst - $top < 0 ? 'neg' : 'pos' ?>"><?= money($ti - $tcst - $top) ?></td></tr>
</table></div>

<?php elseif ($tab === 'bs'):
    $sec = function (string $type, int $sign) use ($accounts, $balAll, $bal) { $o = []; foreach ($accounts as $a) if ($a['type'] === $type && $a['parent_code']) { $v = $sign * $bal($a, $balAll); if ($v) $o[] = [$a, $v]; } return $o; };
    $as = $sec('asset', 1); $li = $sec('liability', -1); $eq = $sec('equity', -1);
    $profit = -$sumType('income', $balAll) - $sumType('expense', $balAll);
    $ta = array_sum(array_column($as, 1)); $tl = array_sum(array_column($li, 1)); $te = array_sum(array_column($eq, 1)) + $profit; ?>
<div class="card"><div class="bar-actions" style="margin:0"><h3 style="margin:0">الميزانية العمومية حتى <?= e($to) ?></h3><span class="grow"></span><button class="btn sm" onclick="print()">طباعة</button></div>
<div class="grid2"><table class="t"><tr class="sub"><td colspan="2"><b>الأصول</b></td></tr><?php foreach ($as as [$a, $v]): ?><tr><td><?= e($a['name']) ?></td><td class="n"><?= money($v) ?></td></tr><?php endforeach; ?><tr class="total"><td>إجمالي الأصول</td><td class="n"><?= money($ta) ?></td></tr></table>
<table class="t"><tr class="sub"><td colspan="2"><b>الخصوم</b></td></tr><?php foreach ($li as [$a, $v]): ?><tr><td><?= e($a['name']) ?></td><td class="n"><?= money($v) ?></td></tr><?php endforeach; ?>
  <tr class="sub"><td colspan="2"><b>حقوق الملكية</b></td></tr><?php foreach ($eq as [$a, $v]): ?><tr><td><?= e($a['name']) ?></td><td class="n"><?= money($v) ?></td></tr><?php endforeach; ?>
  <tr><td>أرباح الفترة (غير مرحّلة)</td><td class="n"><?= money($profit) ?></td></tr><tr class="total"><td>الخصوم + حقوق الملكية</td><td class="n"><?= money($tl + $te) ?></td></tr></table></div>
<p class="help"><?= abs($ta - $tl - $te) < 1 ? '✓ الميزانية متوازنة' : 'تنبيه: في فرق ' . money($ta - $tl - $te) . ' راجع القيود اليدوية' ?></p></div>

<?php elseif ($tab === 'trial'): ?>
<div class="card"><h3>ميزان المراجعة · <?= e($from) ?> → <?= e($to) ?></h3><table class="t"><tr><th>الكود</th><th>الحساب</th><th>مدين</th><th>دائن</th><th>الرصيد</th></tr>
<?php $td = $tcr = 0; foreach ($accounts as $a): $d = $balRange[(int)$a['id']]['d'] ?? 0; $c = $balRange[(int)$a['id']]['c'] ?? 0; if (!$d && !$c) continue; $td += $d; $tcr += $c; ?>
<tr><td dir="ltr"><?= e($a['code']) ?></td><td><?= e($a['name']) ?></td><td class="n"><?= money($d, false) ?></td><td class="n"><?= money($c, false) ?></td><td class="n"><?= money($d - $c, false) ?></td></tr><?php endforeach; ?>
<tr class="total"><td></td><td>الإجمالي</td><td class="n"><?= money($td, false) ?></td><td class="n"><?= money($tcr, false) ?></td><td class="n"><?= $td === $tcr ? '✓' : money($td - $tcr, false) ?></td></tr></table></div>

<?php elseif ($tab === 'journal'):
    $js = qall('SELECT j.*, us.name uname FROM journal j LEFT JOIN users us ON us.id=j.user_id WHERE j.at BETWEEN ? AND ? ORDER BY j.at DESC, j.id DESC LIMIT 300', [$from . ' 00:00:00', $to . ' 23:59:59']);
    $ids = array_column($js, 'id');
    $jl = [];
    if ($ids) foreach (qall('SELECT l.*, a.code, a.name FROM journal_lines l JOIN accounts a ON a.id=l.account_id WHERE l.journal_id IN (' . implode(',', array_map('intval', $ids)) . ') ORDER BY l.id') as $l) $jl[(int)$l['journal_id']][] = $l;
    $leaf = array_filter($accounts, fn($a) => $a['parent_code']); ?>
<?php if ($manage): ?>
<form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="journal"><details><summary><b>قيد يدوي</b> <span class="small muted">(للمحاسب: تسويات، إهلاك، أرصدة افتتاحية)</span></summary>
  <div class="row" style="margin-top:12px"><div style="flex:3"><label>البيان</label><input name="memo" required></div><div><label>التاريخ</label><input type="date" name="at" value="<?= today() ?>"></div></div>
  <table class="t" id="jt"><tr><th>الحساب</th><th>مدين</th><th>دائن</th><th>ملاحظة</th></tr>
  <?php for ($i = 0; $i < 4; $i++): ?><tr><td><select name="acc[]"><option value="">—</option><?php foreach ($leaf as $a) echo '<option value="' . $a['id'] . '">' . e($a['code'] . ' · ' . $a['name']) . '</option>'; ?></select></td><td><input name="dr[]" inputmode="decimal"></td><td><input name="cr[]" inputmode="decimal"></td><td><input name="ln[]"></td></tr><?php endfor; ?></table>
  <div class="bar-actions" style="margin-top:12px"><span id="jbal" class="small muted"></span><span class="grow"></span><button class="btn primary">حفظ القيد</button></div></details></form>
<script>document.getElementById('jt').addEventListener('input',function(){var d=0,c=0;document.querySelectorAll('[name="dr[]"]').forEach(function(i){d+=+i.value||0});document.querySelectorAll('[name="cr[]"]').forEach(function(i){c+=+i.value||0});document.getElementById('jbal').textContent='مدين '+d+' · دائن '+c+(Math.abs(d-c)<.001?' ✓ متوازن':' · الفرق '+(d-c).toFixed(2))})</script>
<?php endif; ?>
<div class="card"><h3>القيود (<?= count($js) ?>)</h3>
<?php $refAr = ['order' => 'فاتورة بيع', 'refund' => 'مرتجع', 'purchase' => 'توريد', 'expense' => 'مصروف', 'cash' => 'حركة درج', 'shift' => 'فرق وردية', 'stock' => 'مخزون', 'supplier_payment' => 'سداد مورد', 'transfer' => 'تحويل', 'owner' => 'المالك', 'manual' => 'يدوي', 'opening' => 'افتتاحي', 'payroll' => 'رواتب', 'advance' => 'سلفة']; ?>
<table class="t"><?php foreach ($js as $j): ?>
  <tr class="sub"><td class="small"><?= e(substr($j['at'], 0, 16)) ?></td><td colspan="2"><b><?= e((string)$j['memo']) ?></b> <span class="badge info"><?= e($refAr[$j['ref_type']] ?? (string)$j['ref_type']) ?></span><?= $j['ref_type'] === 'order' && $j['ref_id'] ? ' <a href="orders.php?id=' . (int)$j['ref_id'] . '">فتح</a>' : '' ?></td><td class="small muted"><?= e((string)$j['uname']) ?></td></tr>
  <?php foreach ($jl[(int)$j['id']] ?? [] as $l): ?><tr><td></td><td class="small"><?= $l['credit'] ? '&nbsp;&nbsp;&nbsp;&nbsp;' : '' ?><?= e($l['code'] . ' · ' . $l['name']) ?><?= $l['note'] ? ' · ' . e($l['note']) : '' ?></td><td class="n small"><?= $l['debit'] ? money((int)$l['debit'], false) : '' ?></td><td class="n small"><?= $l['credit'] ? money((int)$l['credit'], false) : '' ?></td></tr><?php endforeach; ?>
<?php endforeach; ?><?php if (!$js): ?><tr><td class="muted">مفيش قيود في الفترة دي</td></tr><?php endif; ?></table></div>

<?php elseif ($tab === 'accounts'): ?>
<div class="grid2">
<div class="card"><h3>دليل الحسابات</h3><table class="t"><tr><th>الكود</th><th>الحساب</th><th>النوع</th><th>الرصيد</th></tr>
<?php foreach ($accounts as $a): $v = $bal($a, $balAll); ?><tr<?= $a['parent_code'] ? '' : ' class="sub"' ?>><td dir="ltr"><?= e($a['code']) ?></td><td><?= $a['parent_code'] ? '&nbsp;&nbsp;' : '<b>' ?><?= e($a['name']) ?><?= $a['parent_code'] ? '' : '</b>' ?><?= $a['is_cash'] ? ' <span class="badge ok">نقدية</span>' : '' ?></td><td class="small"><?= e(KJ_ACC_TYPES[$a['type']] ?? $a['type']) ?></td><td class="n"><?= $a['parent_code'] ? money(in_array($a['type'], ['asset', 'expense'], true) ? $v : -$v) : '' ?></td></tr><?php endforeach; ?></table></div>
<?php if ($manage): ?><form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="account"><h3>حساب جديد</h3>
  <label>تحت الحساب الرئيسي</label><select name="parent"><?php foreach ($accounts as $a) if (!$a['parent_code']) echo '<option value="' . $a['code'] . '">' . e($a['code'] . ' · ' . $a['name']) . '</option>'; ?></select>
  <div class="row"><div><label>الكود (4 أرقام)</label><input name="code" inputmode="numeric" required placeholder="6450"></div><div style="flex:2"><label>الاسم</label><input name="name" required placeholder="مثال: بنزين عربية التوصيل"></div></div>
  <label class="chk"><input type="checkbox" name="is_cash" value="1"> حساب نقدية (خزنة، بنك، محفظة)</label>
  <div class="bar-actions" style="margin-top:14px"><button class="btn primary">إضافة</button></div></form><?php endif; ?>
</div>
<?php endif; ?>
<?php layout_foot();
