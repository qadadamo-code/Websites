<?php
// HR: employees, attendance (PIN clock on the POS), advances, monthly payroll and payslips. Every payment posts to the journal.
declare(strict_types=1);
require_once __DIR__ . '/_init.php';
$u = require_perm('hr.manage');
$tab = $_GET['tab'] ?? 'emps';
$month = preg_match('/^\d{4}-\d{2}$/', $_GET['m'] ?? '') ? $_GET['m'] : date('Y-m');
$cashAcc = cash_accounts();
const KJ_PAY_TYPES = ['monthly' => 'شهري', 'daily' => 'يومية', 'hourly' => 'بالساعة'];

/** Payroll figures for one employee and month (not saved). */
function payroll_calc(array $e, string $month): array
{
    $f = $month . '-01 00:00:00'; $t = date('Y-m-t', strtotime($month . '-01')) . ' 23:59:59';
    $days = (float)qv('SELECT COUNT(DISTINCT substr(in_at,1,10)) FROM attendance WHERE employee_id=? AND in_at BETWEEN ? AND ?', [$e['id'], $f, $t]);
    $hours = round((float)qv('SELECT COALESCE(SUM(minutes),0) FROM attendance WHERE employee_id=? AND in_at BETWEEN ? AND ?', [$e['id'], $f, $t]) / 60, 2);
    $base = match ($e['pay_type']) { 'daily' => (int)round($e['salary'] * $days), 'hourly' => (int)round($e['salary'] * $hours), default => (int)$e['salary'] };
    $adv = (int)qv('SELECT COALESCE(SUM(amount),0) FROM advances WHERE employee_id=? AND payroll_id IS NULL AND at<=?', [$e['id'], $t]);
    $dl = function_exists('driver_month') && (int)($e['is_driver'] ?? 0) ? driver_month((int)$e['id'], $month) : ['n' => 0, 'fee' => 0];
    return ['days' => $days, 'hours' => $hours, 'base' => $base, 'advances' => $adv, 'delivery' => $dl['fee'], 'deliveries' => $dl['n']];
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $act = $_POST['act'] ?? '';
    try {
        db()->beginTransaction();
        switch ($act) {
            case 'emp': {
                $id = (int)($_POST['id'] ?? 0);
                $row = ['name' => trim((string)$_POST['name']), 'phone' => trim((string)($_POST['phone'] ?? '')), 'job' => trim((string)($_POST['job'] ?? '')),
                    'national_id' => trim((string)($_POST['national_id'] ?? '')), 'salary' => to_cents($_POST['salary'] ?? 0),
                    'pay_type' => array_key_exists($_POST['pay_type'] ?? '', KJ_PAY_TYPES) ? $_POST['pay_type'] : 'monthly', 'work_hours' => (float)($_POST['work_hours'] ?? 8),
                    'hire_date' => ($_POST['hire_date'] ?? '') ?: null, 'user_id' => (int)($_POST['user_id'] ?? 0) ?: null, 'active' => !empty($_POST['active']) ? 1 : 0, 'note' => trim((string)($_POST['note'] ?? '')),
                    'is_driver' => !empty($_POST['is_driver']) ? 1 : 0, 'vehicle' => trim((string)($_POST['vehicle'] ?? '')), 'plate' => trim((string)($_POST['plate'] ?? '')),
                    'license_no' => trim((string)($_POST['license_no'] ?? '')), 'license_exp' => ($_POST['license_exp'] ?? '') ?: null, 'driver_fee' => to_cents($_POST['driver_fee'] ?? 0)];
                if ($row['name'] === '') throw new RuntimeException('اكتب اسم الموظف');
                $pin = preg_replace('/\D/', '', (string)($_POST['pin'] ?? ''));
                if ($pin !== '') {
                    if (strlen($pin) < 4) throw new RuntimeException('الرقم السري للبصمة 4 أرقام على الأقل');
                    foreach (qall('SELECT id, clock_pin FROM employees WHERE clock_pin IS NOT NULL AND id<>?', [$id]) as $o) if (password_verify($pin, $o['clock_pin'])) throw new RuntimeException('الرقم السري ده مستخدم لموظف تاني');
                    $row['clock_pin'] = password_hash($pin, PASSWORD_DEFAULT);
                }
                if ($id) { update('employees', $id, $row); audit('hr.emp.edit', 'employee', $id); }
                else { $id = insert('employees', $row + ['created_at' => now()]); audit('hr.emp.add', 'employee', $id); }
                flash('اتحفظ الموظف');
                break;
            }
            case 'att': {
                $eid = (int)$_POST['employee_id']; $in = str_replace('T', ' ', (string)$_POST['in_at']) . ':00'; $out = $_POST['out_at'] ? str_replace('T', ' ', (string)$_POST['out_at']) . ':00' : null;
                if (!$eid || strlen($in) < 16) throw new RuntimeException('اختار الموظف ووقت الحضور');
                $min = $out ? max(0, (int)round((strtotime($out) - strtotime($in)) / 60)) : null;
                insert('attendance', ['employee_id' => $eid, 'in_at' => $in, 'out_at' => $out, 'minutes' => $min, 'source' => 'manual', 'note' => trim((string)($_POST['note'] ?? '')) ?: 'إدخال يدوي بواسطة ' . $u['name']]);
                audit('hr.att.manual', 'employee', $eid);
                flash('اتسجل الحضور');
                break;
            }
            case 'att_del': {
                q('DELETE FROM attendance WHERE id=?', [(int)$_POST['id']]);
                audit('hr.att.delete', 'attendance', (int)$_POST['id']);
                flash('اتمسح');
                break;
            }
            case 'advance': {
                $eid = (int)$_POST['employee_id']; $amt = to_cents($_POST['amount'] ?? 0); $from = (int)$_POST['paid_from'];
                if (!$eid || $amt <= 0) throw new RuntimeException('اختار الموظف واكتب المبلغ');
                $name = (string)qv('SELECT name FROM employees WHERE id=?', [$eid]);
                $aid = insert('advances', ['employee_id' => $eid, 'amount' => $amt, 'at' => now(), 'note' => trim((string)($_POST['note'] ?? '')), 'paid_from' => $from, 'user_id' => $u['id']]);
                $jid = post_journal('سلفة للموظف ' . $name, [[acc_id('1300'), $amt, 0], [$from, 0, $amt]], 'advance', $aid);
                update('advances', $aid, ['journal_id' => $jid]);
                audit('hr.advance', 'employee', $eid, ['amount' => $amt]);
                flash('اتسجلت السلفة وهتتخصم من المرتب');
                break;
            }
            case 'payroll_gen': {
                foreach (qall('SELECT * FROM employees WHERE active=1') as $e) {
                    $ex = q1('SELECT * FROM payroll WHERE month=? AND employee_id=?', [$month, $e['id']]);
                    if ($ex && (int)$ex['paid']) continue;
                    $c = payroll_calc($e, $month);
                    $bonus = (int)($ex['bonus'] ?? 0); $ded = (int)($ex['deductions'] ?? 0);
                    $row = ['base' => $c['base'], 'days' => $c['days'], 'hours' => $c['hours'], 'advances' => $c['advances'], 'delivery' => $c['delivery'], 'deliveries' => $c['deliveries'], 'bonus' => $bonus, 'deductions' => $ded, 'net' => $c['base'] + $c['delivery'] + $bonus - $ded - $c['advances']];
                    if ($ex) update('payroll', (int)$ex['id'], $row); else insert('payroll', $row + ['month' => $month, 'employee_id' => $e['id']]);
                }
                flash('اتحسبت رواتب ' . $month);
                break;
            }
            case 'payroll_edit': {
                $p = q1('SELECT * FROM payroll WHERE id=?', [(int)$_POST['id']]);
                if (!$p || (int)$p['paid']) throw new RuntimeException('المرتب ده اتصرف خلاص');
                $bonus = to_cents($_POST['bonus'] ?? 0); $ded = to_cents($_POST['deductions'] ?? 0);
                update('payroll', (int)$p['id'], ['bonus' => $bonus, 'deductions' => $ded, 'note' => trim((string)($_POST['note'] ?? '')), 'net' => (int)$p['base'] + (int)$p['delivery'] + $bonus - $ded - (int)$p['advances']]);
                flash('اتعدل');
                break;
            }
            case 'payroll_pay': {
                $p = q1('SELECT r.*, e.name FROM payroll r JOIN employees e ON e.id=r.employee_id WHERE r.id=?', [(int)$_POST['id']]);
                if (!$p || (int)$p['paid']) throw new RuntimeException('المرتب ده اتصرف خلاص');
                $from = (int)$_POST['paid_from'];
                $gross = (int)$p['base'] + (int)$p['delivery'] + (int)$p['bonus'] - (int)$p['deductions'];
                $lines = [[acc_id('6200'), $gross, 0, 'مرتب ' . $p['month']]];
                if ((int)$p['advances']) $lines[] = [acc_id('1300'), 0, (int)$p['advances'], 'خصم سلف'];
                if ((int)$p['net'] > 0) $lines[] = [$from, 0, (int)$p['net'], 'صافي المرتب'];
                elseif ((int)$p['net'] < 0) $lines[] = [acc_id('1300'), -(int)$p['net'], 0, 'سلف مرحلة للشهر الجاي'];
                $jid = post_journal('مرتب ' . $p['name'] . ' عن ' . $p['month'], $lines, 'payroll', (int)$p['id']);
                q('UPDATE advances SET payroll_id=? WHERE employee_id=? AND payroll_id IS NULL AND at<=?', [$p['id'], $p['employee_id'], date('Y-m-t', strtotime($p['month'] . '-01')) . ' 23:59:59']);
                if ((int)$p['net'] < 0) insert('advances', ['employee_id' => $p['employee_id'], 'amount' => -(int)$p['net'], 'at' => now(), 'note' => 'باقي سلف من ' . $p['month'], 'user_id' => $u['id']]);
                update('payroll', (int)$p['id'], ['paid' => 1, 'paid_at' => now(), 'paid_from' => $from, 'journal_id' => $jid]);
                audit('hr.payroll.pay', 'employee', (int)$p['employee_id'], ['net' => (int)$p['net'], 'month' => $p['month']]);
                flash('اتصرف مرتب ' . $p['name']);
                break;
            }
        }
        db()->commit();
    } catch (Throwable $e) {
        if (db()->inTransaction()) db()->rollBack();
        flash($e->getMessage(), 'err');
    }
    redirect('hr.php?tab=' . urlencode($tab) . '&m=' . $month);
}

// Payslip print
if (!empty($_GET['slip'])) {
    $p = q1('SELECT r.*, e.name, e.job, e.pay_type, e.salary FROM payroll r JOIN employees e ON e.id=r.employee_id WHERE r.id=?', [(int)$_GET['slip']]);
    if (!$p) redirect('hr.php?tab=payroll');
    ?><!doctype html><html dir="rtl"><head><meta charset="utf-8"><title>قسيمة مرتب</title><link rel="stylesheet" href="../assets/fonts.css">
    <style>@page{size:A5;margin:12mm}body{font-family:'IBM Plex Sans Arabic',sans-serif;color:#2B1D16;max-width:130mm;margin:0 auto}.h{display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #2B1D16;padding-bottom:4mm}.h img{height:14mm}
    h2{font-family:Alexandria,'IBM Plex Sans Arabic';margin:5mm 0 2mm}table{width:100%;border-collapse:collapse}td{padding:2.2mm 0;border-bottom:1px dashed #d8c9b0}td:last-child{text-align:left}.t td{font-weight:700;font-size:1.15em;border:0}.s{display:flex;justify-content:space-between;margin-top:14mm}</style></head>
    <body onload="setTimeout(function(){print()},300)"><div class="h"><img src="../assets/brand/logo.svg" alt=""><div><b>قسيمة مرتب</b><br><?= e($p['month']) ?></div></div>
    <h2><?= e($p['name']) ?></h2><div><?= e((string)$p['job']) ?> · <?= e(KJ_PAY_TYPES[$p['pay_type']] ?? '') ?></div>
    <table><tr><td>أيام الحضور</td><td><?= (float)$p['days'] ?> يوم · <?= (float)$p['hours'] ?> ساعة</td></tr><tr><td>الأساسي</td><td><?= money((int)$p['base']) ?></td></tr>
    <?php if ((int)$p['delivery']): ?><tr><td>عمولة توصيل (<?= (int)$p['deliveries'] ?> توصيلة)</td><td><?= money((int)$p['delivery']) ?></td></tr><?php endif; ?>
    <tr><td>مكافآت / إضافي</td><td><?= money((int)$p['bonus']) ?></td></tr><tr><td>خصومات</td><td>-<?= money((int)$p['deductions']) ?></td></tr><tr><td>سلف</td><td>-<?= money((int)$p['advances']) ?></td></tr>
    <tr class="t"><td>الصافي</td><td><?= money((int)$p['net']) ?></td></tr></table><?= $p['note'] ? '<p>' . e($p['note']) . '</p>' : '' ?>
    <p><?= (int)$p['paid'] ? 'اتصرف ' . e(substr((string)$p['paid_at'], 0, 16)) : 'لم يصرف بعد' ?></p><div class="s"><span>توقيع الموظف ____________</span><span>توقيع الإدارة ____________</span></div></body></html><?php
    exit;
}

$emps = qall('SELECT * FROM employees ORDER BY active DESC, name');
$active = array_filter($emps, fn($e) => (int)$e['active']);
layout_head('الموظفين والرواتب', 'hr.php');
$tabs = ['emps' => 'الموظفين', 'att' => 'الحضور والانصراف', 'adv' => 'السلف', 'payroll' => 'الرواتب'];
?>
<div class="tabs-nav"><?php foreach ($tabs as $k => $l) echo '<a href="?tab=' . $k . '&m=' . $month . '" class="' . ($tab === $k ? 'on' : '') . '">' . $l . '</a>'; ?></div>

<?php if ($tab === 'emps'):
    $edit = isset($_GET['id']) ? (q1('SELECT * FROM employees WHERE id=?', [(int)$_GET['id']]) ?: []) : null;
    $users = qall('SELECT id, name FROM users WHERE active=1 ORDER BY name');
    $here = []; foreach (qall('SELECT employee_id, in_at FROM attendance WHERE out_at IS NULL AND in_at>=?', [today() . ' 00:00:00']) as $a) $here[(int)$a['employee_id']] = $a['in_at']; ?>
<?php if ($edit !== null): ?>
<form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="emp"><input type="hidden" name="id" value="<?= (int)($edit['id'] ?? 0) ?>">
  <h3><?= $edit ? 'تعديل ' . e($edit['name']) : 'موظف جديد' ?></h3>
  <div class="row"><div><label>الاسم</label><input name="name" required value="<?= e($edit['name'] ?? '') ?>"></div><div><label>الوظيفة</label><input name="job" value="<?= e($edit['job'] ?? '') ?>" placeholder="كاشير / محمّص / تعبئة"></div><div><label>الموبايل</label><input name="phone" inputmode="tel" value="<?= e($edit['phone'] ?? '') ?>"></div></div>
  <div class="row" style="margin-top:10px"><div><label>نوع الأجر</label><select name="pay_type"><?= sel(KJ_PAY_TYPES, $edit['pay_type'] ?? 'monthly') ?></select></div><div><label>الأجر (ج.م) حسب النوع</label><input name="salary" inputmode="decimal" value="<?= isset($edit['salary']) ? (int)$edit['salary'] / 100 : '' ?>"></div>
    <div><label>ساعات العمل اليومية</label><input name="work_hours" inputmode="decimal" value="<?= e((string)($edit['work_hours'] ?? 8)) ?>"></div><div><label>تاريخ التعيين</label><input type="date" name="hire_date" value="<?= e((string)($edit['hire_date'] ?? '')) ?>"></div></div>
  <div class="row" style="margin-top:10px"><div><label>الرقم القومي</label><input name="national_id" inputmode="numeric" value="<?= e($edit['national_id'] ?? '') ?>"></div>
    <div><label>رقم سري للبصمة على الكاشير <?= !empty($edit['clock_pin']) ? '(متسجل، اكتب جديد للتغيير)' : '' ?></label><input name="pin" inputmode="numeric" autocomplete="off" placeholder="4 أرقام أو أكتر"></div>
    <div><label>مربوط بحساب مستخدم</label><select name="user_id"><option value="">—</option><?php foreach ($users as $us) echo '<option value="' . $us['id'] . '"' . (($edit['user_id'] ?? 0) == $us['id'] ? ' selected' : '') . '>' . e($us['name']) . '</option>'; ?></select></div></div>
  <div class="card" style="background:var(--soft);margin:14px 0 0;padding:14px"><label class="chk" style="margin:0"><input type="checkbox" name="is_driver" value="1" id="isDrv"<?= !empty($edit['is_driver']) || (!$edit && !empty($_GET['driver'])) ? ' checked' : '' ?>> <b>سائق توصيل</b> <span class="small muted">بيظهر في «التوصيل» وياخد لينك موبايل لمتابعة طلباته ومكانه</span></label>
    <div class="row" style="margin-top:10px"><div><label>المركبة</label><input name="vehicle" value="<?= e((string)($edit['vehicle'] ?? '')) ?>" placeholder="موتوسيكل / عربية / عجلة"></div><div><label>رقم اللوحة</label><input name="plate" value="<?= e((string)($edit['plate'] ?? '')) ?>"></div>
      <div><label>رقم الرخصة</label><input name="license_no" value="<?= e((string)($edit['license_no'] ?? '')) ?>"></div><div><label>الرخصة تنتهي</label><input type="date" name="license_exp" value="<?= e((string)($edit['license_exp'] ?? '')) ?>"></div>
      <div><label>عمولة على كل توصيلة (ج.م)</label><input name="driver_fee" inputmode="decimal" value="<?= isset($edit['driver_fee']) ? (int)$edit['driver_fee'] / 100 : '' ?>" placeholder="فاضي = حسب المنطقة"></div></div>
    <p class="help" style="margin:6px 0 0">عمولة التوصيلات بتتجمع وتنزل في مرتب الشهر لوحدها. الكاش اللي بيحصّله بيتسجل عهدة عليه لحد ما يورّده.</p></div>
  <label>ملاحظات</label><input name="note" value="<?= e($edit['note'] ?? '') ?>">
  <label class="chk"><input type="checkbox" name="active" value="1"<?= ($edit['active'] ?? 1) ? ' checked' : '' ?>> على رأس العمل</label>
  <div class="bar-actions" style="margin-top:14px"><a class="btn" href="hr.php">رجوع</a><button class="btn primary">حفظ</button></div></form>
<?php else: ?>
<div class="bar-actions"><a class="btn primary" href="?tab=emps&id=0">+ موظف جديد</a></div>
<div class="card"><table class="t"><tr><th>الاسم</th><th>الوظيفة</th><th>الأجر</th><th>البصمة</th><th>النهارده</th><th>سلف مفتوحة</th><th></th></tr>
<?php foreach ($emps as $e): $adv = (int)qv('SELECT COALESCE(SUM(amount),0) FROM advances WHERE employee_id=? AND payroll_id IS NULL', [$e['id']]); ?>
<tr style="<?= (int)$e['active'] ? '' : 'opacity:.5' ?>"><td><b><?= e($e['name']) ?></b><?= (int)($e['is_driver'] ?? 0) ? ' <span class="badge info">سائق</span>' : '' ?><div class="small muted" dir="ltr" style="text-align:right"><?= e((string)$e['phone']) ?></div></td><td><?= e((string)$e['job']) ?></td><td><?= money((int)$e['salary']) ?> <span class="small muted"><?= e(KJ_PAY_TYPES[$e['pay_type']] ?? '') ?></span></td>
  <td><?= $e['clock_pin'] ? '<span class="badge ok">متسجلة</span>' : '<span class="badge mute">لأ</span>' ?></td><td><?= isset($here[(int)$e['id']]) ? '<span class="badge ok">حاضر من ' . e(substr($here[(int)$e['id']], 11, 5)) . '</span>' : '<span class="small muted">—</span>' ?></td>
  <td class="n"><?= $adv ? money($adv) : '' ?></td><td><a class="btn sm" href="?tab=emps&id=<?= $e['id'] ?>">تعديل</a></td></tr><?php endforeach; ?>
<?php if (!$emps): ?><tr><td colspan="7" class="muted">مفيش موظفين لسه</td></tr><?php endif; ?></table>
<p class="help">كل موظف ليه رقم سري يبصم بيه حضور وانصراف من شاشة الكاشير (القائمة ← بصمة حضور وانصراف). الرواتب بتتحسب من الحضور تلقائياً لليومية وبالساعة.</p></div>
<?php endif; ?>

<?php elseif ($tab === 'att'):
    $f = $month . '-01 00:00:00'; $t = date('Y-m-t', strtotime($month . '-01')) . ' 23:59:59';
    $eid = (int)($_GET['e'] ?? 0);
    $rows = qall('SELECT a.*, e.name, e.work_hours FROM attendance a JOIN employees e ON e.id=a.employee_id WHERE a.in_at BETWEEN ? AND ?' . ($eid ? ' AND a.employee_id=' . $eid : '') . ' ORDER BY a.in_at DESC LIMIT 600', [$f, $t]);
    $sum = qall('SELECT e.name, COUNT(DISTINCT substr(a.in_at,1,10)) d, COALESCE(SUM(a.minutes),0) m FROM employees e LEFT JOIN attendance a ON a.employee_id=e.id AND a.in_at BETWEEN ? AND ? WHERE e.active=1 GROUP BY e.id ORDER BY e.name', [$f, $t]); ?>
<form class="card row" style="align-items:flex-end"><input type="hidden" name="tab" value="att"><div><label>الشهر</label><input type="month" name="m" value="<?= e($month) ?>"></div>
  <div><label>الموظف</label><select name="e"><option value="0">الكل</option><?php foreach ($emps as $e) echo '<option value="' . $e['id'] . '"' . ($eid == $e['id'] ? ' selected' : '') . '>' . e($e['name']) . '</option>'; ?></select></div><div><button class="btn">عرض</button></div></form>
<div class="grid2">
<div class="card"><h3>ملخص الشهر</h3><table class="t"><tr><th>الموظف</th><th>أيام</th><th>ساعات</th></tr><?php foreach ($sum as $s): ?><tr><td><?= e($s['name']) ?></td><td class="n"><?= (int)$s['d'] ?></td><td class="n"><?= round((int)$s['m'] / 60, 1) ?></td></tr><?php endforeach; ?></table></div>
<form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="att"><h3>إدخال يدوي</h3><p class="help">لو موظف نسي يبصم. الإدخال اليدوي بيتسجل باسمك.</p>
  <label>الموظف</label><select name="employee_id"><?php foreach ($active as $e) echo '<option value="' . $e['id'] . '">' . e($e['name']) . '</option>'; ?></select>
  <div class="row"><div><label>الحضور</label><input type="datetime-local" name="in_at" required></div><div><label>الانصراف</label><input type="datetime-local" name="out_at"></div></div><label>ملاحظة</label><input name="note">
  <div class="bar-actions" style="margin-top:14px"><button class="btn primary">حفظ</button></div></form>
</div>
<div class="card"><table class="t"><tr><th>الموظف</th><th>اليوم</th><th>حضور</th><th>انصراف</th><th>المدة</th><th>المصدر</th><th></th></tr>
<?php foreach ($rows as $r): $late = $r['minutes'] !== null && $r['minutes'] < $r['work_hours'] * 60 - 30; ?><tr><td><?= e($r['name']) ?></td><td class="small"><?= e(substr($r['in_at'], 0, 10)) ?></td><td><?= e(substr($r['in_at'], 11, 5)) ?></td><td><?= $r['out_at'] ? e(substr($r['out_at'], 11, 5)) : '<span class="badge new">لسه موجود</span>' ?></td>
  <td class="<?= $late ? 'neg' : '' ?>"><?= $r['minutes'] !== null ? floor($r['minutes'] / 60) . ' س ' . ($r['minutes'] % 60) . ' د' : '' ?></td><td class="small"><?= $r['source'] === 'manual' ? 'يدوي' : 'بصمة' ?><?= $r['note'] ? ' · ' . e($r['note']) : '' ?></td>
  <td><form method="post" onsubmit="return confirm('مسح التسجيل؟')"><?= csrf_field() ?><input type="hidden" name="act" value="att_del"><input type="hidden" name="id" value="<?= $r['id'] ?>"><button class="btn sm">مسح</button></form></td></tr><?php endforeach; ?>
<?php if (!$rows): ?><tr><td colspan="7" class="muted">مفيش تسجيلات</td></tr><?php endif; ?></table></div>

<?php elseif ($tab === 'adv'):
    $rows = qall('SELECT a.*, e.name, c.name src FROM advances a JOIN employees e ON e.id=a.employee_id LEFT JOIN accounts c ON c.id=a.paid_from ORDER BY a.at DESC LIMIT 300'); ?>
<div class="grid2">
<form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="advance"><h3>سلفة جديدة</h3>
  <label>الموظف</label><select name="employee_id"><?php foreach ($active as $e) echo '<option value="' . $e['id'] . '">' . e($e['name']) . '</option>'; ?></select>
  <div class="row"><div><label>المبلغ (ج.م)</label><input name="amount" inputmode="decimal" required></div><div><label>اتدفعت من</label><select name="paid_from"><?php foreach ($cashAcc as $a) echo '<option value="' . $a['id'] . '"' . ($a['code'] === '1110' ? ' selected' : '') . '>' . e($a['name']) . '</option>'; ?></select></div></div>
  <label>ملاحظة</label><input name="note"><div class="bar-actions" style="margin-top:14px"><button class="btn primary">تسجيل السلفة</button></div></form>
<div class="card"><h3>السلف</h3><table class="t"><tr><th>التاريخ</th><th>الموظف</th><th>المبلغ</th><th>الحالة</th></tr>
<?php foreach ($rows as $r): ?><tr><td class="small"><?= e(substr($r['at'], 0, 10)) ?></td><td><?= e($r['name']) ?><?= $r['note'] ? '<div class="small muted">' . e($r['note']) . '</div>' : '' ?></td><td class="n"><?= money((int)$r['amount']) ?></td><td><?= $r['payroll_id'] ? '<span class="badge ok">اتخصمت</span>' : '<span class="badge warn">هتتخصم من المرتب</span>' ?></td></tr><?php endforeach; ?>
<?php if (!$rows): ?><tr><td colspan="4" class="muted">مفيش سلف</td></tr><?php endif; ?></table></div>
</div>

<?php elseif ($tab === 'payroll'):
    $rows = qall('SELECT r.*, e.name, e.pay_type FROM payroll r JOIN employees e ON e.id=r.employee_id WHERE r.month=? ORDER BY e.name', [$month]); ?>
<form class="card row" style="align-items:flex-end"><input type="hidden" name="tab" value="payroll"><div><label>الشهر</label><input type="month" name="m" value="<?= e($month) ?>"></div><div><button class="btn">عرض</button></div></form>
<form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="payroll_gen"><div class="bar-actions" style="margin:0"><div><b>رواتب <?= e($month) ?></b><div class="help" style="margin:0">احسب الرواتب من الحضور والسلف. تقدر تعيد الحساب أي وقت قبل الصرف، والمكافآت والخصومات بتفضل زي ما هي.</div></div><span class="grow"></span><button class="btn primary"><?= $rows ? 'إعادة الحساب' : 'احسب الرواتب' ?></button></div></form>
<?php if ($rows): ?>
<div class="card"><table class="t"><tr><th>الموظف</th><th>حضور</th><th>الأساسي</th><th>توصيل</th><th>مكافأة</th><th>خصم</th><th>سلف</th><th>الصافي</th><th></th></tr>
<?php foreach ($rows as $r): ?><tr>
  <td><b><?= e($r['name']) ?></b><div class="small muted"><?= e(KJ_PAY_TYPES[$r['pay_type']] ?? '') ?></div></td><td class="small"><?= (float)$r['days'] ?> يوم<br><?= (float)$r['hours'] ?> س</td><td class="n"><?= money((int)$r['base']) ?></td><td class="n"><?= (int)$r['delivery'] ? money((int)$r['delivery']) . '<div class="small muted">' . (int)$r['deliveries'] . ' توصيلة</div>' : '' ?></td>
  <?php if ((int)$r['paid']): ?>
  <td class="n"><?= money((int)$r['bonus']) ?></td><td class="n"><?= money((int)$r['deductions']) ?></td><td class="n"><?= money((int)$r['advances']) ?></td><td class="n"><b><?= money((int)$r['net']) ?></b></td>
  <td><span class="badge ok">اتصرف</span> <a class="btn sm" target="_blank" href="?slip=<?= $r['id'] ?>">القسيمة</a></td>
  <?php else: ?>
  <td colspan="2"><form method="post" class="qp" style="display:flex;gap:6px"><?= csrf_field() ?><input type="hidden" name="act" value="payroll_edit"><input type="hidden" name="id" value="<?= $r['id'] ?>"><input name="bonus" inputmode="decimal" value="<?= (int)$r['bonus'] / 100 ?>" style="width:80px" title="مكافأة"><input name="deductions" inputmode="decimal" value="<?= (int)$r['deductions'] / 100 ?>" style="width:80px" title="خصم"><button class="btn sm">حفظ</button></form></td>
  <td class="n"><?= money((int)$r['advances']) ?></td><td class="n"><b><?= money((int)$r['net']) ?></b></td>
  <td><form method="post" style="display:flex;gap:6px" onsubmit="return confirm('صرف المرتب وتسجيله في الحسابات؟')"><?= csrf_field() ?><input type="hidden" name="act" value="payroll_pay"><input type="hidden" name="id" value="<?= $r['id'] ?>"><select name="paid_from" style="width:auto"><?php foreach ($cashAcc as $a) echo '<option value="' . $a['id'] . '"' . ($a['code'] === '1110' ? ' selected' : '') . '>' . e($a['name']) . '</option>'; ?></select><button class="btn sm primary">صرف</button></form>
    <a class="btn sm" target="_blank" href="?slip=<?= $r['id'] ?>">قسيمة</a></td>
  <?php endif; ?></tr><?php endforeach; ?>
<tr class="total"><td colspan="7">الإجمالي</td><td class="n"><?= money(array_sum(array_column($rows, 'net'))) ?></td><td></td></tr></table></div>
<?php endif; ?>
<?php endif; ?>
<?php layout_foot();
