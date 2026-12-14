<?php
// Finance & accounting: cash accounts, expenses, suppliers, transfers, journal, trial balance, P&L, balance sheet, chart of accounts.
declare(strict_types=1);
require_once __DIR__ . '/_init.php';
$u = require_perm('finance.view');
$manage = can('finance.manage');
$tab = $_GET['tab'] ?? 'overview';
if ($tab === 'accounts') redirect('accounting.php?tab=chart');
$from = preg_match('/^\d{4}-\d{2}-\d{2}$/', $_GET['from'] ?? '') ? $_GET['from'] : date('Y-m-01');
$to = preg_match('/^\d{4}-\d{2}-\d{2}$/', $_GET['to'] ?? '') ? $_GET['to'] : today();
$cashAcc = cash_accounts();
$expAcc = expense_accounts();
$accName = fn(int $id) => (string)qv('SELECT code || \' · \' || name FROM accounts WHERE id=?', [$id]);
$fBr = (int)($_GET['br'] ?? 0);
$fCc = (int)($_GET['cc'] ?? 0);
$brs = branches();
$ccs = cost_centers();
if ($_SERVER['REQUEST_METHOD'] === 'GET' && $manage) run_recurring();
if (!empty($_GET['jfile']) || !empty($_GET['dfile'])) {
    $f = !empty($_GET['jfile']) ? (string)qv('SELECT attachment FROM journal WHERE id=?', [(int)$_GET['jfile']]) : (string)qv('SELECT attachment FROM journal_drafts WHERE id=?', [(int)$_GET['dfile']]);
    $path = $f ? KJ_STORAGE . '/journal/' . basename($f) : '';
    if (!$path || !is_file($path)) { http_response_code(404); exit; }
    header('Content-Type: ' . (mime_content_type($path) ?: 'application/octet-stream'));
    readfile($path);
    exit;
}
$upload = function (string $dir): ?string {
    if (empty($_FILES['file']['tmp_name']) || !is_uploaded_file($_FILES['file']['tmp_name']) || $_FILES['file']['size'] > 8 * 1024 * 1024) return null;
    $ext = strtolower(pathinfo((string)$_FILES['file']['name'], PATHINFO_EXTENSION));
    if (!in_array($ext, ['jpg', 'jpeg', 'png', 'webp', 'pdf', 'xlsx', 'xls', 'docx'], true)) throw new RuntimeException('نوع المرفق مش مدعوم (صور، PDF، إكسل، وورد)');
    @mkdir(KJ_STORAGE . '/' . $dir, 0775, true);
    $file = date('Ymd-His') . '-' . bin2hex(random_bytes(4)) . '.' . $ext;
    move_uploaded_file($_FILES['file']['tmp_name'], KJ_STORAGE . '/' . $dir . '/' . $file);
    return $file;
};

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
                record_expense((int)$_POST['account_id'], to_cents($_POST['amount'] ?? 0), (int)$_POST['paid_from'], trim((string)($_POST['note'] ?? '')), $sid, null, ($_POST['at'] ?? today()) . ' ' . date('H:i:s'), $file, (int)($_POST['cc_id'] ?? 0) ?: null);
                flash('اتسجل المصروف');
                break;
            }
            case 'pay_supplier': {
                $sid = (int)$_POST['supplier_id']; $amt = to_cents($_POST['amount'] ?? 0); $fromAcc = (int)$_POST['paid_from'];
                if ($amt <= 0 || !$sid) throw new RuntimeException('اختار المورد واكتب المبلغ');
                $sn = (string)qv('SELECT name FROM suppliers WHERE id=?', [$sid]);
                $pid = insert('supplier_payments', ['supplier_id' => $sid, 'amount' => $amt, 'paid_from' => $fromAcc, 'note' => trim((string)($_POST['note'] ?? '')), 'at' => now(), 'user_id' => $u['id']]);
                $jid = post_journal('سداد للمورد ' . $sn, [[acc_id('2100'), $amt, 0], [$fromAcc, 0, $amt]], 'supplier_payment', $pid, null, ['strict' => true]);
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
                post_journal('تحويل: ' . trim((string)($_POST['note'] ?? '')), [[$b, $amt, 0], [$a, 0, $amt]], 'transfer', null, null, ['strict' => true]);
                audit('finance.transfer', 'account', $a, ['to' => $b, 'amount' => $amt]);
                flash('اتسجل التحويل');
                break;
            }
            case 'owner': { // capital in / owner drawings
                $amt = to_cents($_POST['amount'] ?? 0); $acc = (int)$_POST['cash_acc'];
                if ($amt <= 0) throw new RuntimeException('اكتب المبلغ');
                if (($_POST['kind'] ?? '') === 'in') post_journal('إضافة رأس مال: ' . trim((string)($_POST['note'] ?? '')), [[$acc, $amt, 0], [acc_id('3100'), 0, $amt]], 'owner', null, null, ['strict' => true]);
                else post_journal('مسحوبات المالك: ' . trim((string)($_POST['note'] ?? '')), [[acc_id('3200'), $amt, 0], [$acc, 0, $amt]], 'owner', null, null, ['strict' => true]);
                flash('اتسجلت الحركة');
                break;
            }
            case 'journal': {
                $lines = journal_lines_from_post($_POST);
                $kind = array_key_exists($_POST['kind'] ?? '', ['manual' => 1, 'opening' => 1, 'adjust' => 1, 'depreciation' => 1]) ? $_POST['kind'] : 'manual';
                $at = (preg_match('/^\d{4}-\d{2}-\d{2}$/', $_POST['at'] ?? '') ? $_POST['at'] : today()) . ' 12:00:00';
                if (period_closed($at)) throw new RuntimeException('شهر ' . substr($at, 0, 7) . ' مقفل. اختار تاريخ تاني أو افتح الشهر');
                $memo = trim((string)($_POST['memo'] ?? '')) ?: 'قيد يدوي';
                [$st, $id] = submit_manual_journal($memo, $lines, $at, $kind, (int)($_POST['branch'] ?? 0) ?: user_branch(), $upload('journal'));
                flash($st === 'posted' ? 'اتسجل القيد #' . $id : 'القيد اتحفظ ومستني اعتماد المدير المالي');
                break;
            }
            case 'journal_edit': {
                $lines = journal_lines_from_post($_POST);
                $at = (preg_match('/^\d{4}-\d{2}-\d{2}$/', $_POST['at'] ?? '') ? $_POST['at'] : today()) . ' 12:00:00';
                $memo = trim((string)($_POST['memo'] ?? '')) ?: 'قيد يدوي';
                $memo = preg_replace('/ \(تعديل للقيد #\d+\)$/u', '', $memo);
                $nj = journal_edit((int)$_POST['id'], $memo, $lines, $at, (int)($_POST['branch'] ?? 0) ?: user_branch(), $upload('journal'));
                flash('اتعدل القيد: القديم اتعكس واتسجل الجديد #' . $nj);
                db()->commit();
                redirect('finance.php?tab=journal&jid=' . $nj);
            }
            case 'expense_edit':
                expense_edit((int)$_POST['id'], $_POST);
                flash('اتعدل المصروف وقيده');
                break;
            case 'approve': case 'reject': {
                if (!can('finance.approve')) throw new RuntimeException('الاعتماد محتاج صلاحية «اعتماد القيود»');
                decide_draft((int)$_POST['id'], $act === 'approve', trim((string)($_POST['reason'] ?? '')));
                flash($act === 'approve' ? 'اتعتمد القيد واترحّل' : 'اترفض القيد');
                break;
            }
            case 'reverse': {
                if (!can('finance.approve')) throw new RuntimeException('عكس القيود محتاج صلاحية «اعتماد القيود»');
                $reason = trim((string)($_POST['reason'] ?? ''));
                if ($reason === '') throw new RuntimeException('اكتب سبب العكس');
                $new = reverse_journal((int)$_POST['id'], $reason, ($_POST['at'] ?? '') && preg_match('/^\d{4}-\d{2}-\d{2}$/', $_POST['at']) ? $_POST['at'] . ' 12:00:00' : null);
                flash('اتعمل قيد عكسي #' . $new);
                break;
            }
            case 'recurring': {
                $lines = journal_lines_from_post($_POST);
                $name = trim((string)($_POST['name'] ?? ''));
                $next = preg_match('/^\d{4}-\d{2}-\d{2}$/', $_POST['next_date'] ?? '') ? $_POST['next_date'] : today();
                if ($name === '') throw new RuntimeException('اكتب اسم للقيد المتكرر');
                if (!can('finance.approve') && array_sum(array_column($lines, 1)) > (int)acct_cfg()['approve_over']) throw new RuntimeException('القيد المتكرر بالمبلغ ده محتاج حد عنده صلاحية الاعتماد');
                insert('recurring_journals', ['name' => $name, 'memo' => trim((string)($_POST['memo'] ?? '')) ?: $name, 'lines' => json_encode($lines),
                    'every' => in_array($_POST['every'] ?? '', ['week', 'month', 'quarter', 'year'], true) ? $_POST['every'] : 'month', 'next_date' => $next,
                    'ends' => preg_match('/^\d{4}-\d{2}-\d{2}$/', $_POST['ends'] ?? '') ? $_POST['ends'] : null, 'branch_id' => (int)($_POST['branch'] ?? 0) ?: user_branch(),
                    'user_id' => $u['id'], 'created_at' => now()]);
                audit('recurring.add', 'recurring', null, ['name' => $name]);
                flash('اتضاف القيد المتكرر. هيتسجل لوحده في ميعاده');
                break;
            }
            case 'recurring_toggle': {
                q('UPDATE recurring_journals SET active = 1 - active WHERE id=?', [(int)$_POST['id']]);
                flash('اتحفظ');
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
$balRange = account_balances_f($from, $to, 0, 0, true);
$bal = fn(array $a, array $b) => ($b[(int)$a['id']]['d'] ?? 0) - ($b[(int)$a['id']]['c'] ?? 0); // debit-positive
$sumType = function (string $type, array $b) use ($accounts, $bal) { $s = 0; foreach ($accounts as $a) if ($a['type'] === $type && $a['postable']) $s += $bal($a, $b); return $s; };
$income = -$sumType('income', $balRange);
$expense = $sumType('expense', $balRange);

layout_head('المالية والحسابات', 'finance.php');
$pending = (int)qv("SELECT COUNT(*) FROM journal_drafts WHERE status='pending'");
$tabs = ['overview' => 'نظرة عامة', 'expenses' => 'المصروفات', 'suppliers' => 'الموردين', 'cash' => 'الخزنة والتحويلات', 'journal' => 'القيود' . ($pending ? ' (' . $pending . ' للاعتماد)' : ''), 'recurring' => 'قيود متكررة',
    'ledger' => 'كشف حساب', 'pl' => 'الأرباح والخسائر', 'bs' => 'الميزانية', 'cashflow' => 'التدفقات النقدية', 'trial' => 'ميزان المراجعة'];
$qs = fn(array $x = []) => '?' . http_build_query(array_merge(['tab' => $tab, 'from' => $from, 'to' => $to, 'br' => $fBr ?: null, 'cc' => $fCc ?: null], $x));
?>
<div class="tabs-nav"><?php foreach ($tabs as $k => $l) echo '<a href="?tab=' . $k . '&from=' . $from . '&to=' . $to . '" class="' . ($tab === $k ? 'on' : '') . '">' . e($l) . '</a>'; ?><a href="vouchers.php">السندات والبنوك وكشوف الحساب ←</a><?php if (can('finance.setup')): ?><a href="accounting.php">دليل الحسابات والإعداد ←</a><?php endif; ?></div>
<?php if (in_array($tab, ['overview', 'expenses', 'pl', 'trial', 'journal', 'ledger', 'cashflow', 'bs'], true)): ?>
<form class="card row" style="align-items:flex-end"><input type="hidden" name="tab" value="<?= e($tab) ?>"><?php if ($tab === 'ledger'): ?><input type="hidden" name="acc" value="<?= (int)($_GET['acc'] ?? 0) ?>"><?php endif; ?>
  <?php if ($tab !== 'bs'): ?><div><label>من</label><input type="date" name="from" value="<?= e($from) ?>"></div><?php else: ?><input type="hidden" name="from" value="<?= e($from) ?>"><?php endif; ?><div><label><?= $tab === 'bs' ? 'حتى تاريخ' : 'إلى' ?></label><input type="date" name="to" value="<?= e($to) ?>"></div>
  <?php if (in_array($tab, ['pl', 'trial', 'ledger', 'bs', 'cashflow', 'journal'], true)): ?>
  <div><label>الفرع</label><select name="br"><option value="">كل الفروع</option><?php foreach ($brs as $b) echo '<option value="' . $b['id'] . '"' . ($fBr === (int)$b['id'] ? ' selected' : '') . '>' . e($b['name']) . '</option>'; ?></select></div>
  <?php if (in_array($tab, ['pl', 'trial', 'ledger'], true)): ?><div><label>مركز التكلفة</label><select name="cc"><option value="">الكل</option><?php foreach ($ccs as $c) echo '<option value="' . $c['id'] . '"' . ($fCc === (int)$c['id'] ? ' selected' : '') . '>' . e($c['name']) . '</option>'; ?></select></div><?php endif; ?>
  <?php endif; ?>
  <div><button class="btn">عرض</button></div>
  <div class="small muted">اختصارات: <a href="<?= e($qs(['from' => today(), 'to' => today()])) ?>">النهارده</a> · <a href="<?= e($qs(['from' => date('Y-m-01'), 'to' => today()])) ?>">الشهر ده</a> · <a href="<?= e($qs(['from' => fiscal_year_of(today())[1], 'to' => today()])) ?>">السنة المالية</a></div>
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
    <div><label>مركز التكلفة</label><select name="cc_id"><option value="">—</option><?php foreach ($ccs as $c) echo '<option value="' . $c['id'] . '">' . e($c['name']) . '</option>'; ?></select></div>
    <div><label>صورة الفاتورة</label><input type="file" name="file" accept="image/*,application/pdf"></div>
  </div>
  <div class="bar-actions" style="margin-top:14px"><button class="btn primary">حفظ المصروف</button></div>
</form>
<?php endif; ?>
<div class="card"><h3>المصروفات (<?= money(array_sum(array_column($rows, 'amount'))) ?>)</h3><table class="t"><tr><th>التاريخ</th><th>البند</th><th>التفاصيل</th><th>من</th><th>بواسطة</th><th>المبلغ</th><th></th></tr>
<?php foreach ($rows as $r): ?><tr><td class="small"><?= e(substr($r['at'], 0, 16)) ?></td><td><?= e($r['acc']) ?></td><td class="small"><?= e((string)$r['note']) ?><?= $r['sup'] ? ' · ' . e($r['sup']) : '' ?><?= $r['shift_id'] ? ' <span class="badge info">درج الكاشير</span>' : '' ?></td><td class="small"><?= e((string)$r['src']) ?></td><td class="small"><?= e((string)$r['uname']) ?></td><td class="n"><?= money((int)$r['amount']) ?></td><td class="small"><?= $r['attachment'] ? '<a target="_blank" href="?file=' . $r['id'] . '">الفاتورة</a>' : '' ?><?php if ($manage && !$r['shift_id']): ?><details><summary>تعديل</summary><form method="post"><?= csrf_field() ?><input type="hidden" name="act" value="expense_edit"><input type="hidden" name="id" value="<?= (int)$r['id'] ?>">
  <select name="account_id"><?php foreach ($expAcc as $a) echo '<option value="' . $a['id'] . '"' . ((int)$a['id'] === (int)$r['account_id'] ? ' selected' : '') . '>' . e($a['name']) . '</option>'; ?></select><input name="amount" inputmode="decimal" value="<?= e(money((int)$r['amount'], false)) ?>" required><select name="paid_from"><?php foreach ($cashAcc as $a) echo '<option value="' . $a['id'] . '"' . ((int)$a['id'] === (int)$r['paid_from'] ? ' selected' : '') . '>' . e($a['name']) . '</option>'; ?></select><input type="date" name="at" value="<?= e(substr($r['at'], 0, 10)) ?>"><input name="note" value="<?= e((string)$r['note']) ?>" dir="auto"><select name="cc_id"><option value="">—</option><?php foreach ($ccs as $c) echo '<option value="' . $c['id'] . '">' . e($c['name']) . '</option>'; ?></select><button class="btn sm">حفظ التعديل</button></form></details><?php endif; ?></td></tr><?php endforeach; ?>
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
    $tree = account_tree();
    $days = (int)round((strtotime($to) - strtotime($from)) / 86400) + 1;
    $pFrom = date('Y-m-d', strtotime($from . " -$days days")); $pTo = date('Y-m-d', strtotime($from . ' -1 day'));
    $cur = tree_rollup($tree, account_balances_f($from, $to, $fBr, $fCc, true));
    $prev = tree_rollup($tree, account_balances_f($pFrom, $pTo, $fBr, $fCc, true));
    $rows = function (callable $pick, int $sign) use ($tree, $cur, $prev) {
        $o = [];
        foreach ($tree as $a) if ($a['depth'] > 0 && $pick($a) && (($cur[$a['code']] ?? 0) || ($prev[$a['code']] ?? 0))) $o[] = [$a, $sign * ($cur[$a['code']] ?? 0), $sign * ($prev[$a['code']] ?? 0)];
        return $o;
    };
    $isCost = fn($a) => $a['type'] === 'expense' && $a['root'] === '5000';
    $inc = $rows(fn($a) => $a['type'] === 'income', -1); $cost = $rows($isCost, 1); $op = $rows(fn($a) => $a['type'] === 'expense' && !$isCost($a), 1);
    $sumRoots = fn(array $r, int $i) => array_sum(array_map(fn($x) => $x[0]['depth'] === 0 ? $x[$i] : 0, $r));
    $ti = $sumRoots($inc, 1); $tc = $sumRoots($cost, 1); $to_ = $sumRoots($op, 1);
    $pi = $sumRoots($inc, 2); $pc = $sumRoots($cost, 2); $po = $sumRoots($op, 2);
    $line = fn($a, $v, $pv) => '<tr' . ($a['postable'] ? '' : ' class="sub"') . '><td style="padding-inline-start:' . (8 + $a['depth'] * 18) . 'px">' . e($a['name']) . '</td><td class="n">' . money($v) . '</td><td class="n muted">' . money($pv) . '</td></tr>';
    $scope = ($fBr ? ' · ' . e((string)qv('SELECT name FROM branches WHERE id=?', [$fBr])) : '') . ($fCc ? ' · ' . e((string)qv('SELECT name FROM cost_centers WHERE id=?', [$fCc])) : ''); ?>
<div class="card"><div class="bar-actions" style="margin:0"><h3 style="margin:0">قائمة الدخل · <?= e($from) ?> → <?= e($to) ?><?= $scope ?></h3><span class="grow"></span><button class="btn sm" onclick="print()">طباعة</button></div>
<table class="t"><tr><th></th><th>الفترة</th><th>الفترة السابقة <span class="small">(<?= e($pFrom) ?> → <?= e($pTo) ?>)</span></th></tr>
  <tr class="sub"><td colspan="3"><b>الإيرادات</b></td></tr><?php foreach ($inc as [$a, $v, $pv]) echo $line($a, $v, $pv); ?>
  <tr class="total"><td>صافي الإيرادات</td><td class="n"><?= money($ti) ?></td><td class="n"><?= money($pi) ?></td></tr>
  <tr class="sub"><td colspan="3"><b>تكلفة المبيعات</b></td></tr><?php foreach ($cost as [$a, $v, $pv]) echo $line($a, $v, $pv); ?>
  <tr class="total"><td>مجمل الربح <span class="small muted"><?= $ti ? round(($ti - $tc) * 100 / $ti, 1) . '%' : '' ?></span></td><td class="n"><?= money($ti - $tc) ?></td><td class="n"><?= money($pi - $pc) ?></td></tr>
  <tr class="sub"><td colspan="3"><b>المصروفات التشغيلية</b></td></tr><?php foreach ($op as [$a, $v, $pv]) echo $line($a, $v, $pv); ?>
  <tr class="total"><td>إجمالي المصروفات</td><td class="n"><?= money($to_) ?></td><td class="n"><?= money($po) ?></td></tr>
  <tr class="total"><td>صافي الربح <span class="small muted"><?= $ti ? round(($ti - $tc - $to_) * 100 / $ti, 1) . '%' : '' ?></span></td><td class="n <?= $ti - $tc - $to_ < 0 ? 'neg' : 'pos' ?>"><?= money($ti - $tc - $to_) ?></td><td class="n"><?= money($pi - $pc - $po) ?></td></tr>
</table><?php if ($fCc): ?><p class="help">مع مركز تكلفة: المبيعات والتكلفة بتتقسم لوحدها حسب قسم الصنف، والمصروفات بتظهر بس لو اتسجلت على المركز ده.</p><?php endif; ?></div>
<?php if (!$fCc && $ccs):
    $byCc = qall("SELECT l.cc_id, a.type, a.code, SUM(l.debit-l.credit) v FROM journal_lines l JOIN journal j ON j.id=l.journal_id JOIN accounts a ON a.id=l.account_id WHERE j.at BETWEEN ? AND ? AND j.kind<>'closing' AND a.type IN ('income','expense') AND l.cc_id IS NOT NULL" . ($fBr ? ' AND l.branch_id=' . $fBr : '') . " GROUP BY l.cc_id, a.type, a.code", [$from . ' 00:00:00', $to . ' 23:59:59']);
    $cogs = acc_id('5100'); $cogsCode = (string)qv('SELECT code FROM accounts WHERE id=?', [$cogs]);
    $agg = [];
    foreach ($byCc as $r) { $k = (int)$r['cc_id']; $agg[$k] ??= ['s' => 0, 'c' => 0, 'x' => 0]; if ($r['type'] === 'income') $agg[$k]['s'] -= (int)$r['v']; elseif ($r['code'] === $cogsCode) $agg[$k]['c'] += (int)$r['v']; else $agg[$k]['x'] += (int)$r['v']; } ?>
<div class="card"><h3>الربحية حسب مركز التكلفة</h3><table class="t"><tr><th>المركز</th><th>المبيعات</th><th>التكلفة</th><th>مجمل الربح</th><th>الهامش</th><th>مصروفات مباشرة</th><th>الصافي</th></tr>
<?php foreach ($ccs as $c): $x = $agg[(int)$c['id']] ?? null; if (!$x) continue; ?><tr><td><a href="<?= e($qs(['cc' => $c['id']])) ?>"><?= e($c['name']) ?></a></td><td class="n"><?= money($x['s']) ?></td><td class="n"><?= money($x['c']) ?></td><td class="n"><?= money($x['s'] - $x['c']) ?></td><td class="n"><?= $x['s'] ? round(($x['s'] - $x['c']) * 100 / $x['s'], 1) . '%' : '' ?></td><td class="n"><?= money($x['x']) ?></td><td class="n"><?= money($x['s'] - $x['c'] - $x['x']) ?></td></tr><?php endforeach; ?>
<?php if (!$agg): ?><tr><td colspan="7" class="muted">مفيش حركات على مراكز تكلفة في الفترة دي</td></tr><?php endif; ?></table></div>
<?php endif; ?>

<?php elseif ($tab === 'bs'):
    $tree = account_tree();
    $r = tree_rollup($tree, account_balances_f(null, $to, $fBr));
    $sect = function (string $type, int $sign) use ($tree, $r) { $o = []; foreach ($tree as $a) if ($a['type'] === $type && ($r[$a['code']] ?? 0)) $o[] = [$a, $sign * $r[$a['code']]]; return $o; };
    $as = $sect('asset', 1); $li = $sect('liability', -1); $eq = $sect('equity', -1);
    $root = fn(array $x) => array_sum(array_map(fn($y) => $y[0]['depth'] === 0 ? $y[1] : 0, $x));
    $profit = 0; foreach ($tree as $a) if ($a['depth'] === 0 && in_array($a['type'], ['income', 'expense'], true)) $profit -= $r[$a['code']] ?? 0;
    $ta = $root($as); $tl = $root($li); $te = $root($eq) + $profit;
    $line = fn($a, $v) => '<tr' . ($a['postable'] ? '' : ' class="sub"') . '><td style="padding-inline-start:' . (8 + $a['depth'] * 18) . 'px">' . e($a['name']) . '</td><td class="n">' . money($v) . '</td></tr>'; ?>
<div class="card"><div class="bar-actions" style="margin:0"><h3 style="margin:0">المركز المالي (الميزانية) حتى <?= e($to) ?><?= $fBr ? ' · ' . e((string)qv('SELECT name FROM branches WHERE id=?', [$fBr])) : '' ?></h3><span class="grow"></span><button class="btn sm" onclick="print()">طباعة</button></div>
<div class="grid2"><table class="t"><tr class="sub"><td colspan="2"><b>الأصول</b></td></tr><?php foreach ($as as [$a, $v]) echo $line($a, $v); ?><tr class="total"><td>إجمالي الأصول</td><td class="n"><?= money($ta) ?></td></tr></table>
<table class="t"><tr class="sub"><td colspan="2"><b>الخصوم</b></td></tr><?php foreach ($li as [$a, $v]) echo $line($a, $v); ?><tr class="total"><td>إجمالي الخصوم</td><td class="n"><?= money($tl) ?></td></tr>
  <tr class="sub"><td colspan="2"><b>حقوق الملكية</b></td></tr><?php foreach ($eq as [$a, $v]) echo $line($a, $v); ?>
  <tr><td>أرباح السنة الجارية (غير مقفلة)</td><td class="n"><?= money($profit) ?></td></tr><tr class="total"><td>الخصوم + حقوق الملكية</td><td class="n"><?= money($tl + $te) ?></td></tr></table></div>
<p class="help"><?= abs($ta - $tl - $te) < 1 ? '✓ الميزانية متوازنة' : 'تنبيه: في فرق ' . money($ta - $tl - $te) . ($fBr ? '. ده طبيعي لما تفلتر بفرع لو في تحويلات بين الفروع' : ' راجع القيود اليدوية') ?></p></div>

<?php elseif ($tab === 'cashflow'):
    $cashIds = array_map('intval', array_column(cash_accounts(), 'id'));
    $in = implode(',', $cashIds ?: [0]);
    $wb = $fBr ? ' AND l.branch_id=' . $fBr : '';
    $open = (int)qv("SELECT COALESCE(SUM(l.debit-l.credit),0) FROM journal_lines l JOIN journal j ON j.id=l.journal_id WHERE l.account_id IN ($in) AND j.at<?$wb", [$from . ' 00:00:00']);
    $close = (int)qv("SELECT COALESCE(SUM(l.debit-l.credit),0) FROM journal_lines l JOIN journal j ON j.id=l.journal_id WHERE l.account_id IN ($in) AND j.at<=?$wb", [$to . ' 23:59:59']);
    $skip = [acc_id('5100'), acc_id('1200')];
    $tree = account_tree(); $info = []; foreach ($tree as $a) $info[(int)$a['id']] = $a;
    $fixed = function (array $a) use ($info) { $c = $a; $codes = array_column($info, null, 'code'); while ($c) { if ($c['code'] === '1500') return true; $c = $c['parent_code'] ? ($codes[$c['parent_code']] ?? null) : null; } return false; };
    $flows = ['op' => [], 'inv' => [], 'fin' => []];
    $rows = qall("SELECT l.journal_id, l.account_id, l.debit, l.credit, j.ref_type FROM journal_lines l JOIN journal j ON j.id=l.journal_id WHERE j.at BETWEEN ? AND ?$wb AND j.kind<>'closing' AND l.journal_id IN (SELECT journal_id FROM journal_lines WHERE account_id IN ($in)) AND l.account_id NOT IN ($in)", [$from . ' 00:00:00', $to . ' 23:59:59']);
    foreach ($rows as $l) {
        $aid = (int)$l['account_id'];
        if ($l['ref_type'] === 'order' && in_array($aid, $skip, true)) continue;
        $a = $info[$aid] ?? null; if (!$a) continue;
        $sec = $a['type'] === 'equity' ? 'fin' : ($a['type'] === 'asset' && $fixed($a) ? 'inv' : 'op');
        $flows[$sec][$aid] = ($flows[$sec][$aid] ?? 0) + (int)$l['credit'] - (int)$l['debit'];
    }
    $names = ['op' => 'الأنشطة التشغيلية', 'inv' => 'الأنشطة الاستثمارية', 'fin' => 'الأنشطة التمويلية']; ?>
<div class="card"><div class="bar-actions" style="margin:0"><h3 style="margin:0">قائمة التدفقات النقدية · <?= e($from) ?> → <?= e($to) ?></h3><span class="grow"></span><button class="btn sm" onclick="print()">طباعة</button></div>
<table class="t"><tr class="total"><td>النقدية أول الفترة</td><td class="n"><?= money($open) ?></td></tr>
<?php $net = 0; foreach ($flows as $k => $f): arsort($f); $t = array_sum($f); $net += $t; ?>
  <tr class="sub"><td colspan="2"><b><?= $names[$k] ?></b></td></tr>
  <?php foreach ($f as $aid => $v): if (!$v) continue; ?><tr><td style="padding-inline-start:26px"><?= $v > 0 ? 'مقبوضات: ' : 'مدفوعات: ' ?><?= e($info[$aid]['name']) ?></td><td class="n <?= $v < 0 ? 'neg' : '' ?>"><?= money($v) ?></td></tr><?php endforeach; ?>
  <tr class="total"><td>صافي <?= $names[$k] ?></td><td class="n"><?= money($t) ?></td></tr>
<?php endforeach; ?>
  <tr class="total"><td>صافي التغير في النقدية</td><td class="n"><?= money($net) ?></td></tr>
  <tr class="total"><td>النقدية آخر الفترة</td><td class="n"><?= money($close) ?> <?= $open + $net === $close ? '<span class="small muted">✓</span>' : '' ?></td></tr></table>
<p class="help">الطريقة المباشرة: كل حركة دخلت أو خرجت من حسابات النقدية (الدرج، الخزنة، البنك، المحافظ) مصنفة حسب الحساب المقابل. الأصول الثابتة استثمار، ورأس المال والمسحوبات تمويل.</p></div>

<?php elseif ($tab === 'trial'):
    $tree = account_tree();
    $op = tree_rollup($tree, account_balances_f(null, date('Y-m-d', strtotime($from . ' -1 day')), $fBr, $fCc));
    $mv = account_balances_f($from, $to, $fBr, $fCc);
    $mvD = []; $mvC = [];
    $parent = []; foreach ($tree as $a) $parent[$a['code']] = (string)$a['parent_code'];
    foreach ($tree as $a) { $d = $mv[(int)$a['id']]['d'] ?? 0; $c = $mv[(int)$a['id']]['c'] ?? 0; if (!$d && !$c) continue; $k = $a['code']; while ($k !== '' && array_key_exists($k, $parent)) { $mvD[$k] = ($mvD[$k] ?? 0) + $d; $mvC[$k] = ($mvC[$k] ?? 0) + $c; $k = $parent[$k]; } }
    $lvl = max(1, min(6, (int)($_GET['lvl'] ?? 6))); ?>
<div class="card"><div class="bar-actions" style="margin:0"><h3 style="margin:0">ميزان المراجعة · <?= e($from) ?> → <?= e($to) ?></h3><span class="grow"></span>
  <span class="small">المستوى: <?php for ($i = 1; $i <= 4; $i++) echo '<a href="' . e($qs(['lvl' => $i])) . '"' . ($lvl === $i ? ' style="font-weight:700"' : '') . '>' . $i . '</a> · '; ?><a href="<?= e($qs(['lvl' => 6])) ?>">الكل</a></span><button class="btn sm" onclick="print()">طباعة</button></div>
<table class="t"><tr><th>الكود</th><th>الحساب</th><th>رصيد أول المدة</th><th>مدين الفترة</th><th>دائن الفترة</th><th>رصيد آخر المدة</th></tr>
<?php $T = [0, 0, 0, 0]; foreach ($tree as $a): if ($a['depth'] >= $lvl) continue; $o = $op[$a['code']] ?? 0; $d = $mvD[$a['code']] ?? 0; $c = $mvC[$a['code']] ?? 0; if (!$o && !$d && !$c) continue;
    if ($a['depth'] === 0) { $T[0] += $o; $T[1] += $d; $T[2] += $c; $T[3] += $o + $d - $c; } ?>
<tr<?= $a['postable'] ? '' : ' class="sub"' ?>><td dir="ltr" class="small"><?= e($a['code']) ?></td><td style="padding-inline-start:<?= 8 + $a['depth'] * 18 ?>px"><?= $a['postable'] ? '<a href="?tab=ledger&acc=' . $a['id'] . '&from=' . $from . '&to=' . $to . '">' . e($a['name']) . '</a>' : e($a['name']) ?></td>
<td class="n"><?= money($o, false) ?></td><td class="n"><?= money($d, false) ?></td><td class="n"><?= money($c, false) ?></td><td class="n"><?= money($o + $d - $c, false) ?></td></tr><?php endforeach; ?>
<tr class="total"><td></td><td>الإجمالي</td><td class="n"><?= $T[0] === 0 ? '✓' : money($T[0], false) ?></td><td class="n"><?= money($T[1], false) ?></td><td class="n"><?= money($T[2], false) ?></td><td class="n"><?= $T[1] === $T[2] && $T[3] === 0 ? '✓ متوازن' : money($T[3], false) ?></td></tr></table>
<p class="help">الأرصدة مدين بالموجب ودائن بالسالب. اضغط على أي حساب فرعي عشان تفتح كشف حسابه.</p></div>

<?php elseif ($tab === 'ledger'):
    $post = postable_accounts();
    $acc = (int)($_GET['acc'] ?? 0) ?: (int)($post[0]['id'] ?? 0);
    $A = q1('SELECT * FROM accounts WHERE id=?', [$acc]);
    $w = ''; $args = [$acc];
    if ($fBr) { $w .= ' AND l.branch_id=?'; $args[] = $fBr; }
    if ($fCc) { $w .= ' AND l.cc_id=?'; $args[] = $fCc; }
    $openB = (int)qv("SELECT COALESCE(SUM(l.debit-l.credit),0) FROM journal_lines l JOIN journal j ON j.id=l.journal_id WHERE l.account_id=?$w AND j.at<?", [...$args, $from . ' 00:00:00']);
    $mv = qall("SELECT l.*, j.at, j.memo, j.kind, j.ref_type, j.ref_id, c.name ccn, b.name brn FROM journal_lines l JOIN journal j ON j.id=l.journal_id LEFT JOIN cost_centers c ON c.id=l.cc_id LEFT JOIN branches b ON b.id=l.branch_id WHERE l.account_id=?$w AND j.at BETWEEN ? AND ? ORDER BY j.at, l.id LIMIT 3000", [...$args, $from . ' 00:00:00', $to . ' 23:59:59']);
    $sgn = ($A['nature'] ?? 'dr') === 'cr' ? -1 : 1; ?>
<div class="card"><div class="bar-actions" style="margin:0"><h3 style="margin:0">كشف حساب</h3>
  <form style="display:flex;gap:8px;margin:0"><input type="hidden" name="tab" value="ledger"><input type="hidden" name="from" value="<?= e($from) ?>"><input type="hidden" name="to" value="<?= e($to) ?>"><input type="hidden" name="br" value="<?= $fBr ?: '' ?>"><input type="hidden" name="cc" value="<?= $fCc ?: '' ?>">
  <select name="acc" onchange="this.form.submit()"><?php foreach ($post as $a) echo '<option value="' . $a['id'] . '"' . ((int)$a['id'] === $acc ? ' selected' : '') . '>' . e($a['code'] . ' · ' . $a['name']) . '</option>'; ?></select></form>
  <span class="grow"></span><button class="btn sm" onclick="print()">طباعة</button></div>
<?php if ($A): ?><p class="small muted"><?= e($A['code'] . ' · ' . $A['name']) ?> · طبيعته <?= KJ_NATURE[$A['nature']] ?? '' ?> · <?= e($from) ?> → <?= e($to) ?></p>
<table class="t"><tr><th>التاريخ</th><th>القيد</th><th>البيان</th><th>مركز / فرع</th><th>مدين</th><th>دائن</th><th>الرصيد</th></tr>
<tr class="sub"><td colspan="6">رصيد أول المدة</td><td class="n"><?= money($sgn * $openB) ?></td></tr>
<?php $run = $openB; $sd = $sc = 0; foreach ($mv as $l): $run += (int)$l['debit'] - (int)$l['credit']; $sd += (int)$l['debit']; $sc += (int)$l['credit']; ?>
<tr><td class="small"><?= e(substr($l['at'], 0, 10)) ?></td><td><a href="?tab=journal&jid=<?= (int)$l['journal_id'] ?>&from=<?= substr($l['at'], 0, 10) ?>&to=<?= substr($l['at'], 0, 10) ?>">#<?= (int)$l['journal_id'] ?></a></td><td class="small"><?= e((string)$l['memo']) ?><?= $l['note'] ? ' · ' . e($l['note']) : '' ?></td><td class="small muted"><?= e(trim(($l['ccn'] ?? '') . ' ' . (count($brs) > 1 ? ($l['brn'] ?? '') : ''))) ?></td>
<td class="n"><?= $l['debit'] ? money((int)$l['debit'], false) : '' ?></td><td class="n"><?= $l['credit'] ? money((int)$l['credit'], false) : '' ?></td><td class="n"><?= money($sgn * $run, false) ?></td></tr><?php endforeach; ?>
<tr class="total"><td colspan="4">إجمالي الفترة</td><td class="n"><?= money($sd, false) ?></td><td class="n"><?= money($sc, false) ?></td><td class="n"><?= money($sgn * $run) ?></td></tr></table><?php endif; ?></div>

<?php elseif ($tab === 'journal' || $tab === 'recurring'):
    $post = postable_accounts();
    $accOpts = '<option value="">—</option>'; foreach ($post as $a) $accOpts .= '<option value="' . $a['id'] . '">' . e($a['code'] . ' · ' . $a['name']) . '</option>';
    $ccOpts = '<option value="">—</option>'; foreach ($ccs as $c) $ccOpts .= '<option value="' . $c['id'] . '">' . e($c['name']) . '</option>';
    $brOpts = ''; foreach ($brs as $b) $brOpts .= '<option value="' . $b['id'] . '"' . ((int)$b['id'] === user_branch() ? ' selected' : '') . '>' . e($b['name']) . '</option>';
    $editor = function () use ($accOpts, $ccOpts) { ob_start(); ?>
  <table class="t" id="jt"><tr><th style="width:34%">الحساب</th><th>مدين</th><th>دائن</th><th>مركز التكلفة</th><th>ملاحظة</th></tr>
  <?php for ($i = 0; $i < 4; $i++): ?><tr><td><select name="acc[]"><?= $accOpts ?></select></td><td><input name="dr[]" inputmode="decimal"></td><td><input name="cr[]" inputmode="decimal"></td><td><select name="cc[]"><?= $ccOpts ?></select></td><td><input name="ln[]"></td></tr><?php endfor; ?></table>
  <div class="bar-actions" style="margin-top:8px"><button type="button" class="btn sm" onclick="var t=document.getElementById('jt'),r=t.rows[1].cloneNode(true);r.querySelectorAll('input').forEach(function(i){i.value=''});r.querySelectorAll('select').forEach(function(s){s.selectedIndex=0});t.tBodies[0].appendChild(r)">+ سطر</button><span id="jbal" class="small muted"></span></div>
<script>document.getElementById('jt').addEventListener('input',function(){var d=0,c=0;document.querySelectorAll('[name="dr[]"]').forEach(function(i){d+=+i.value||0});document.querySelectorAll('[name="cr[]"]').forEach(function(i){c+=+i.value||0});document.getElementById('jbal').textContent='مدين '+d.toFixed(2)+' · دائن '+c.toFixed(2)+(Math.abs(d-c)<.001?' ✓ متوازن':' · الفرق '+(d-c).toFixed(2))})</script>
<?php return ob_get_clean(); };
    $approver = can('finance.approve');
?>
<?php if ($tab === 'recurring'):
    $recs = qall('SELECT r.*, us.name uname FROM recurring_journals r LEFT JOIN users us ON us.id=r.user_id ORDER BY r.active DESC, r.next_date');
    $every = ['week' => 'كل أسبوع', 'month' => 'كل شهر', 'quarter' => 'كل 3 شهور', 'year' => 'كل سنة']; ?>
<div class="card"><h3>القيود المتكررة</h3><table class="t"><tr><th>الاسم</th><th>التكرار</th><th>الجاي</th><th>المبلغ</th><th>اتسجل</th><th></th></tr>
<?php foreach ($recs as $r): $ls = json_decode($r['lines'], true) ?: []; ?><tr class="<?= $r['active'] ? '' : 'muted' ?>"><td><b><?= e($r['name']) ?></b><div class="small muted"><?= e(implode(' · ', array_map(fn($l) => $accName((int)$l[0]) . ($l[1] ? ' مدين' : ' دائن'), $ls))) ?></div></td><td class="small"><?= $every[$r['every']] ?? $r['every'] ?><?= $r['ends'] ? '<div class="muted">لحد ' . e($r['ends']) . '</div>' : '' ?></td><td class="small"><?= $r['active'] ? e($r['next_date']) : 'موقوف' ?></td><td class="n"><?= money(array_sum(array_column($ls, 1))) ?></td><td class="small"><?= (int)$r['runs'] ?> مرة<?= $r['last_journal'] ? ' · <a href="?tab=journal&jid=' . (int)$r['last_journal'] . '&from=2000-01-01&to=' . today() . '">آخر قيد</a>' : '' ?></td>
<td><?php if ($manage): ?><form method="post"><?= csrf_field() ?><input type="hidden" name="act" value="recurring_toggle"><input type="hidden" name="id" value="<?= $r['id'] ?>"><button class="btn sm"><?= $r['active'] ? 'إيقاف' : 'تشغيل' ?></button></form><?php endif; ?></td></tr><?php endforeach; ?>
<?php if (!$recs): ?><tr><td colspan="6" class="muted">مفيش قيود متكررة. أمثلة: الإيجار الشهري، إهلاك المحمصة، اشتراك الإنترنت.</td></tr><?php endif; ?></table></div>
<?php if ($manage): ?><form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="recurring"><h3>قيد متكرر جديد</h3>
  <div class="row"><div style="flex:2"><label>الاسم</label><input name="name" required placeholder="إيجار المحل"></div><div><label>التكرار</label><select name="every"><?= sel($every, 'month') ?></select></div><div><label>أول مرة</label><input type="date" name="next_date" value="<?= date('Y-m-01', strtotime('+1 month')) ?>"></div><div><label>لحد (اختياري)</label><input type="date" name="ends"></div><?php if (count($brs) > 1): ?><div><label>الفرع</label><select name="branch"><?= $brOpts ?></select></div><?php endif; ?></div>
  <label>البيان</label><input name="memo" placeholder="إيجار شهر">
  <?= $editor() ?>
  <div class="bar-actions" style="margin-top:12px"><span class="grow"></span><button class="btn primary">حفظ</button></div>
  <p class="help">بيتسجل لوحده في ميعاده، ولو السيستم ما اتفتحش كام يوم بيعوّض اللي فات. لو الشهر مقفل بيتخطاه.</p></form><?php endif; ?>

<?php else:
    $jid = (int)($_GET['jid'] ?? 0);
    $kind = (string)($_GET['kind'] ?? '');
    $w = 'j.at BETWEEN ? AND ?'; $args = [$from . ' 00:00:00', $to . ' 23:59:59'];
    if ($jid) { $w = 'j.id=?'; $args = [$jid]; }
    if ($kind !== '' && !$jid) { $w .= ' AND j.kind=?'; $args[] = $kind; }
    if ($fBr && !$jid) { $w .= ' AND j.branch_id=?'; $args[] = $fBr; }
    $js = qall("SELECT j.*, us.name uname, ap.name apname FROM journal j LEFT JOIN users us ON us.id=j.user_id LEFT JOIN users ap ON ap.id=j.approved_by WHERE $w ORDER BY j.at DESC, j.id DESC LIMIT 300", $args);
    $ids = array_column($js, 'id');
    $jl = [];
    if ($ids) foreach (qall('SELECT l.*, a.code, a.name, c.name ccn FROM journal_lines l JOIN accounts a ON a.id=l.account_id LEFT JOIN cost_centers c ON c.id=l.cc_id WHERE l.journal_id IN (' . implode(',', array_map('intval', $ids)) . ') ORDER BY l.id') as $l) $jl[(int)$l['journal_id']][] = $l;
    $drafts = qall("SELECT d.*, us.name uname FROM journal_drafts d LEFT JOIN users us ON us.id=d.user_id WHERE d.status='pending' ORDER BY d.id");
    $refAr = ['order' => 'فاتورة بيع', 'refund' => 'مرتجع', 'receipt' => 'توريد', 'expense' => 'مصروف', 'cash_move' => 'حركة درج', 'shift' => 'فرق وردية', 'stock' => 'مخزون', 'supplier_payment' => 'سداد مورد', 'transfer' => 'تحويل', 'owner' => 'المالك', 'manual' => 'يدوي', 'opening' => 'افتتاحي', 'payroll' => 'رواتب', 'advance' => 'سلفة', 'commission' => 'عمولة تطبيق', 'courier' => 'أجر توصيل', 'courier_cod' => 'تحصيل توصيل', 'settlement' => 'تسوية', 'recurring' => 'متكرر', 'reversal' => 'عكسي', 'voucher' => 'سند', 'bank' => 'بنك']; ?>
<?php if ($drafts): ?>
<div class="card"><h3>قيود مستنية اعتماد (<?= count($drafts) ?>)</h3><table class="t">
<?php foreach ($drafts as $d): $ls = json_decode($d['lines'], true) ?: []; ?>
<tr class="sub"><td class="small"><?= e(substr($d['at'], 0, 10)) ?></td><td><b><?= e($d['memo']) ?></b> <span class="badge new"><?= e(KJ_JKINDS[$d['kind']] ?? $d['kind']) ?></span> <span class="small muted">من <?= e((string)$d['uname']) ?></span><?= $d['attachment'] ? ' · <a target="_blank" href="?dfile=' . $d['id'] . '">المرفق</a>' : '' ?></td><td class="n"><?= money((int)$d['total']) ?></td>
<td><?php if ($approver): ?><form method="post" style="display:flex;gap:6px"><?= csrf_field() ?><input type="hidden" name="id" value="<?= $d['id'] ?>"><button class="btn sm primary" name="act" value="approve">اعتماد</button><input name="reason" placeholder="سبب الرفض" style="width:120px"><button class="btn sm" name="act" value="reject">رفض</button></form><?php else: ?><span class="small muted">مستني المدير المالي</span><?php endif; ?></td></tr>
<?php foreach ($ls as $l): ?><tr><td></td><td class="small"><?= $l[2] ? '&nbsp;&nbsp;&nbsp;&nbsp;' : '' ?><?= e($accName((int)$l[0])) ?><?= !empty($l[3]) ? ' · ' . e($l[3]) : '' ?></td><td class="n small"><?= $l[1] ? money((int)$l[1], false) : money((int)$l[2], false) ?></td><td></td></tr><?php endforeach; ?>
<?php endforeach; ?></table></div>
<?php endif; ?>
<?php $je = $manage && !empty($_GET['jedit']) ? q1("SELECT * FROM journal WHERE id=? AND reversed_by IS NULL AND kind IN ('manual','opening','adjust','depreciation')", [(int)$_GET['jedit']]) : null;
if ($je): $jel = qall('SELECT * FROM journal_lines WHERE journal_id=? ORDER BY id', [(int)$je['id']]); ?>
<form method="post" enctype="multipart/form-data" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="journal_edit"><input type="hidden" name="id" value="<?= (int)$je['id'] ?>"><h3>تعديل القيد #<?= (int)$je['id'] ?></h3>
  <div class="row"><div style="flex:3"><label>البيان</label><input name="memo" required value="<?= e(preg_replace('/ \(تعديل للقيد #\d+\)$/u', '', (string)$je['memo'])) ?>" dir="auto"></div><div><label>التاريخ</label><input type="date" name="at" value="<?= e(substr($je['at'], 0, 10)) ?>"></div><?php if (count($brs) > 1): ?><div><label>الفرع</label><select name="branch"><?php foreach ($brs as $b) echo '<option value="' . $b['id'] . '"' . ((int)$b['id'] === (int)$je['branch_id'] ? ' selected' : '') . '>' . e($b['name']) . '</option>'; ?></select></div><?php endif; ?></div>
  <table class="t" id="jte"><tr><th style="width:34%">الحساب</th><th>مدين</th><th>دائن</th><th>مركز التكلفة</th><th>ملاحظة</th></tr>
  <?php foreach (array_merge($jel, [[], []]) as $l): ?><tr><td><select name="acc[]"><option value="">—</option><?php foreach ($post as $a) echo '<option value="' . $a['id'] . '"' . ((int)$a['id'] === (int)($l['account_id'] ?? 0) ? ' selected' : '') . '>' . e($a['code'] . ' · ' . $a['name']) . '</option>'; ?></select></td><td><input name="dr[]" inputmode="decimal" value="<?= !empty($l['debit']) ? e(money((int)$l['debit'], false)) : '' ?>"></td><td><input name="cr[]" inputmode="decimal" value="<?= !empty($l['credit']) ? e(money((int)$l['credit'], false)) : '' ?>"></td><td><select name="cc[]"><option value="">—</option><?php foreach ($ccs as $c) echo '<option value="' . $c['id'] . '"' . ((int)$c['id'] === (int)($l['cc_id'] ?? 0) ? ' selected' : '') . '>' . e($c['name']) . '</option>'; ?></select></td><td><input name="ln[]" value="<?= e((string)($l['note'] ?? '')) ?>"></td></tr><?php endforeach; ?></table>
  <div class="row" style="margin-top:10px"><div><label>مرفق جديد (اختياري)</label><input type="file" name="file"></div></div>
  <div class="bar-actions" style="margin-top:12px"><span class="small muted">القيد القديم بيتعكس (ويفضل ظاهر) والجديد بيتسجل مربوط بيه</span><span class="grow"></span><a class="btn" href="?tab=journal">إلغاء</a><button class="btn primary">حفظ التعديل</button></div></form>
<?php endif; ?>
<?php if ($manage): ?>
<form method="post" enctype="multipart/form-data" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="journal"><details<?= !$js ? ' open' : '' ?>><summary><b>قيد يدوي جديد</b> <span class="small muted">(تسويات، إهلاك، أرصدة افتتاحية، تصحيح)</span></summary>
  <div class="row" style="margin-top:12px"><div style="flex:3"><label>البيان</label><input name="memo" required></div><div><label>النوع</label><select name="kind"><?= sel(['manual' => 'عادي', 'opening' => 'أرصدة افتتاحية', 'adjust' => 'تسوية', 'depreciation' => 'إهلاك'], 'manual') ?></select></div><div><label>التاريخ</label><input type="date" name="at" value="<?= today() ?>"></div><?php if (count($brs) > 1): ?><div><label>الفرع</label><select name="branch"><?= $brOpts ?></select></div><?php endif; ?></div>
  <?= $editor() ?>
  <div class="row" style="margin-top:10px"><div><label>مرفق (صورة، PDF، إكسل)</label><input type="file" name="file"></div></div>
  <div class="bar-actions" style="margin-top:12px"><span class="small muted"><?= $approver ? 'بيترحّل على طول (عندك صلاحية الاعتماد)' : ((int)acct_cfg()['approve_over'] ? 'لحد ' . money((int)acct_cfg()['approve_over']) . ' بيترحّل على طول، وأكبر من كده بيستنى اعتماد' : 'هيستنى اعتماد المدير المالي') ?></span><span class="grow"></span><button class="btn primary">حفظ القيد</button></div></details></form>
<?php endif; ?>
<div class="card"><div class="bar-actions" style="margin:0"><h3 style="margin:0"><?= $jid ? 'القيد #' . $jid : 'القيود (' . count($js) . ')' ?></h3><span class="grow"></span>
  <span class="small"><?php foreach (['' => 'الكل', 'auto' => 'تلقائي', 'manual' => 'يدوي', 'opening' => 'افتتاحي', 'adjust' => 'تسوية', 'depreciation' => 'إهلاك', 'recurring' => 'متكرر', 'reversal' => 'عكسي', 'closing' => 'إقفال'] as $k => $l) echo '<a href="' . e($qs(['kind' => $k ?: null, 'jid' => null])) . '"' . ($kind === $k ? ' style="font-weight:700"' : '') . '>' . $l . '</a> · '; ?></span></div>
<table class="t"><?php foreach ($js as $j): $rev = (bool)$j['reversed_by']; ?>
  <tr class="sub"><td class="small"><?= e(substr($j['at'], 0, 16)) ?><div class="muted">#<?= (int)$j['id'] ?></div></td><td colspan="2"><b class="<?= $rev ? 'jv-rev' : '' ?>"><?= e((string)$j['memo']) ?></b> <span class="badge info"><?= e($j['kind'] !== 'auto' ? (KJ_JKINDS[$j['kind']] ?? $j['kind']) : ($refAr[$j['ref_type']] ?? (string)$j['ref_type'])) ?></span><?= $rev ? ' <span class="badge mute">اتعكس بالقيد <a href="?tab=journal&jid=' . (int)$j['reversed_by'] . '">#' . (int)$j['reversed_by'] . '</a></span>' : '' ?><?= $j['reversal_of'] ? ' <span class="small">عكس <a href="?tab=journal&jid=' . (int)$j['reversal_of'] . '">#' . (int)$j['reversal_of'] . '</a></span>' : '' ?><?= $j['ref_type'] === 'order' && $j['ref_id'] ? ' <a href="orders.php?id=' . (int)$j['ref_id'] . '">فتح الفاتورة</a>' : '' ?><?= $j['ref_type'] === 'voucher' && $j['ref_id'] ? ' <a target="_blank" href="vouchers.php?print=' . (int)$j['ref_id'] . '">فتح السند</a>' : '' ?><?= !empty($j['edited_from']) ? ' <span class="small">تعديل للقيد <a href="?tab=journal&jid=' . (int)$j['edited_from'] . '">#' . (int)$j['edited_from'] . '</a></span>' : '' ?><?= $j['attachment'] ? ' · <a target="_blank" href="?jfile=' . (int)$j['id'] . '">المرفق</a>' : '' ?></td>
  <td class="small muted"><?= e((string)$j['uname']) ?><?= $j['apname'] && $j['kind'] !== 'auto' ? '<div>اعتمده ' . e($j['apname']) . '</div>' : '' ?><?php if ($approver && !$rev && !in_array($j['kind'], ['reversal', 'closing'], true)): ?>
    <?php if ($manage && in_array($j['kind'], ['manual', 'opening', 'adjust', 'depreciation'], true)): ?><a class="small" href="?tab=journal&jedit=<?= (int)$j['id'] ?>">تعديل القيد</a><?php endif; ?>
    <details><summary>عكس القيد</summary><form method="post"><?= csrf_field() ?><input type="hidden" name="act" value="reverse"><input type="hidden" name="id" value="<?= (int)$j['id'] ?>"><input name="reason" placeholder="السبب" required><input type="date" name="at" value="<?= today() ?>"><button class="btn sm">عكس</button></form></details><?php endif; ?></td></tr>
  <?php foreach ($jl[(int)$j['id']] ?? [] as $l): ?><tr><td></td><td class="small"><?= $l['credit'] ? '&nbsp;&nbsp;&nbsp;&nbsp;' : '' ?><a href="?tab=ledger&acc=<?= (int)$l['account_id'] ?>"><?= e($l['code'] . ' · ' . $l['name']) ?></a><?= $l['note'] ? ' · ' . e($l['note']) : '' ?><?= $l['ccn'] ? ' <span class="small muted">[' . e($l['ccn']) . ']</span>' : '' ?></td><td class="n small"><?= $l['debit'] ? money((int)$l['debit'], false) : '' ?></td><td class="n small"><?= $l['credit'] ? money((int)$l['credit'], false) : '' ?></td></tr><?php endforeach; ?>
<?php endforeach; ?><?php if (!$js): ?><tr><td class="muted">مفيش قيود</td></tr><?php endif; ?></table>
<p class="help">القيود ما بتتمسحش. لو في غلط، اعكس القيد (بيتعمل قيد بنفس السطور بالعكس) وسجّل الصح.</p></div>
<?php endif; ?>
<?php endif; ?>
<?php layout_foot();
