<?php
declare(strict_types=1);
require_once __DIR__ . '/_init.php';
require_perm('shifts.manage');
$pm = setting('pay_methods', []);
if ($id = (int)($_GET['id'] ?? 0)) {
    $z = shift_summary($id);
    if (!$z) redirect('shifts.php');
    $moves = qall('SELECT c.*, u.name FROM cash_moves c LEFT JOIN users u ON u.id=c.user_id WHERE shift_id=? ORDER BY id', [$id]);
    layout_head('وردية ' . $z['user_name'] . ' · ' . substr($z['opened_at'], 0, 10), 'shifts.php');
    ?>
    <div class="grid2"><div class="card"><h3>الملخص</h3><table class="t">
      <tr><td>من</td><td class="n"><?= e($z['opened_at']) ?></td></tr><tr><td>إلى</td><td class="n"><?= e($z['closed_at'] ?: 'لسه مفتوحة') ?></td></tr>
      <tr><td>المبيعات</td><td class="n"><b><?= money($z['sales_total']) ?></b> (<?= $z['sales_count'] ?> فاتورة)</td></tr>
      <tr><td>المرتجعات</td><td class="n"><?= money($z['refunds_total']) ?></td></tr><tr><td>الخصومات</td><td class="n"><?= money($z['discounts']) ?></td></tr><tr><td>طلبات لاغية</td><td class="n"><?= $z['void_count'] ?></td></tr>
      <?php foreach ($z['by_method'] as $m => $v): ?><tr><td><?= e($pm[$m] ?? $m) ?></td><td class="n"><?= money($v['amount']) ?></td></tr><?php endforeach; ?>
    </table></div><div class="card"><h3>الدرج</h3><table class="t">
      <tr><td>نقدية البداية</td><td class="n"><?= money($z['opening_cash']) ?></td></tr><tr><td>إيداع</td><td class="n"><?= money($z['cash_in']) ?></td></tr><tr><td>سحب ومصروفات</td><td class="n"><?= money($z['cash_out']) ?></td></tr>
      <tr><td><b>المفروض</b></td><td class="n"><b><?= money($z['closed_at'] ? $z['expected_cash'] : $z['expected_now']) ?></b></td></tr>
      <?php if ($z['closed_at']): ?><tr><td><b>الفعلي</b></td><td class="n"><b><?= money($z['counted_cash']) ?></b></td></tr><tr><td><b>الفرق</b></td><td class="n <?= $z['diff'] < 0 ? 'neg' : 'pos' ?>"><b><?= money($z['diff']) ?></b></td></tr><?php endif; ?>
      <?php if ($z['note']): ?><tr><td>ملاحظة</td><td><?= e($z['note']) ?></td></tr><?php endif; ?></table>
      <?php if ($moves): ?><h3 style="margin-top:16px">حركات الدرج</h3><table class="t"><?php foreach ($moves as $m) echo '<tr><td class="small muted">' . e(substr($m['at'], 11, 5)) . '</td><td>' . ($m['type'] === 'in' ? 'إيداع' : 'سحب') . '</td><td>' . e($m['reason']) . '</td><td class="n">' . money($m['amount']) . '</td></tr>'; ?></table><?php endif; ?>
    </div></div>
    <a class="btn" href="orders.php?from=<?= substr($z['opened_at'], 0, 10) ?>&to=<?= substr($z['closed_at'] ?: now(), 0, 10) ?>">فواتير الفترة</a> <button class="btn" onclick="print()">طباعة</button>
    <?php layout_foot(); exit;
}
[$from, $to, $f, $t] = date_range();
$rows = qall('SELECT s.*, u.name FROM shifts s JOIN users u ON u.id=s.user_id WHERE s.opened_at BETWEEN ? AND ? OR s.closed_at IS NULL ORDER BY s.id DESC', [$f, $t]);
layout_head('الورديات والدرج', 'shifts.php');
echo range_form($from, $to);
echo '<div class="card tbl-wrap"><table class="t"><tr><th>الكاشير</th><th>الجهاز</th><th>من</th><th>إلى</th><th class="n">البداية</th><th class="n">المفروض</th><th class="n">الفعلي</th><th class="n">الفرق</th><th></th></tr>';
foreach ($rows as $s) echo '<tr><td>' . e($s['name']) . '</td><td class="muted">' . e($s['device']) . '</td><td class="small">' . e(substr($s['opened_at'], 0, 16)) . '</td><td class="small">' . ($s['closed_at'] ? e(substr($s['closed_at'], 0, 16)) : '<span class="badge new">مفتوحة</span>') . '</td><td class="n">' . money($s['opening_cash']) . '</td><td class="n">' . money($s['closed_at'] ? $s['expected_cash'] : shift_expected((int)$s['id'])) . '</td><td class="n">' . ($s['closed_at'] ? money($s['counted_cash']) : '—') . '</td><td class="n ' . ((int)$s['diff'] < 0 ? 'neg' : 'pos') . '">' . ($s['closed_at'] ? money($s['diff']) : '—') . '</td><td><a class="btn sm" href="?id=' . $s['id'] . '">تفاصيل</a></td></tr>';
echo '</table></div>';
layout_foot();
