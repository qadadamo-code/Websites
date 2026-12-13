<?php
declare(strict_types=1);
require_once __DIR__ . '/_init.php';
require_perm('orders.view');

if ($_SERVER['REQUEST_METHOD'] === 'POST' && post('act') === 'refund') {
    require_perm('pos.refund');
    try {
        refund_order((int)post('id'), trim((string)post('reason')) ?: 'مرتجع من الإدارة', (string)post('method', 'cash'), null);
        flash('اتعمل المرتجع ورجعت الأصناف المخزون');
    } catch (Throwable $e) { flash($e->getMessage(), 'err'); }
    redirect('orders.php?id=' . (int)post('id'));
}

$pm = setting('pay_methods', []) + ['partner' => 'مدفوع عبر التطبيق', 'cod' => 'عند التسليم (مع المندوب)'];
if ($id = (int)($_GET['id'] ?? 0)) {
    $o = q1('SELECT o.*, u.name cashier FROM orders o LEFT JOIN users u ON u.id=o.cashier_id WHERE o.id=?', [$id]);
    if (!$o) redirect('orders.php');
    $lines = qall('SELECT * FROM order_lines WHERE order_id=?', [$id]);
    $pays = qall('SELECT * FROM payments WHERE order_id=?', [$id]);
    $refund = q1('SELECT id, code FROM orders WHERE refund_of=?', [$id]);
    layout_head('فاتورة ' . $o['code'], 'orders.php');
    ?>
    <div class="grid2">
      <div class="card"><h3>الأصناف</h3><table class="t"><tr><th>الصنف</th><th class="n">الكمية</th><th class="n">السعر</th><th class="n">خصم</th><th class="n">الإجمالي</th><?php if (can('reports.view')): ?><th class="n">التكلفة</th><?php endif; ?></tr>
      <?php foreach ($lines as $l): ?><tr><td><?= e($l['name']) ?></td><td class="n"><?= e(qty_fmt((float)$l['qty'], $l['unit'])) ?></td><td class="n"><?= money($l['price']) ?></td><td class="n"><?= $l['discount'] ? money($l['discount']) : '—' ?></td><td class="n"><b><?= money($l['total']) ?></b></td><?php if (can('reports.view')): ?><td class="n muted"><?= money($l['cost']) ?></td><?php endif; ?></tr><?php endforeach; ?>
      <tfoot><tr><td colspan="4">الإجمالي<?= $o['discount'] ? ' بعد خصم ' . money($o['discount']) : '' ?><?= $o['delivery_fee'] ? ' + توصيل ' . money($o['delivery_fee']) : '' ?></td><td class="n"><?= money($o['total']) ?></td><?php if (can('reports.view')): ?><td class="n muted"><?= money($o['cost']) ?></td><?php endif; ?></tr></tfoot></table></div>
      <div class="card"><h3>البيانات</h3><table class="t">
        <tr><td>الحالة</td><td><?= badge($o['status']) ?><?= $o['void_reason'] ? ' <span class="muted small">' . e($o['void_reason']) . '</span>' : '' ?></td></tr>
        <tr><td>المصدر</td><td><?= $o['source'] === 'online' ? 'الموقع' : 'الكاشير · جهاز ' . e($o['device']) ?></td></tr>
        <tr><td>الوقت</td><td><?= e($o['created_at']) ?></td></tr><tr><td>الكاشير</td><td><?= e($o['cashier']) ?></td></tr>
        <tr><td>العميل</td><td><?= e(trim(($o['customer_name'] ?? '') . ' ' . ($o['customer_phone'] ?? ''))) ?: '—' ?></td></tr>
        <?php if ($o['partner_id'] || ($o['channel'] && $o['channel'] !== 'store' && $o['channel'] !== 'site')): ?><tr><td>جاي من</td><td><?= e($o['partner_id'] ? (string)qv('SELECT name FROM delivery_partners WHERE id=?', [$o['partner_id']]) : (KJ_CHANNELS[$o['channel']] ?? $o['channel'])) ?><?= $o['ext_ref'] ? ' · رقم ' . e($o['ext_ref']) : '' ?><?= (int)$o['commission'] ? ' <span class="muted small">عمولة ' . money((int)$o['commission']) . '</span>' : '' ?></td></tr><?php endif; ?>
        <?php if ($o['address']): ?><tr><td>العنوان</td><td><?= e($o['address']) ?></td></tr><?php endif; ?>
        <?php if ($o['fulfil'] === 'delivery'): $ev = qall('SELECT e.*, m.name emp FROM delivery_events e LEFT JOIN employees m ON m.id=e.emp_id WHERE e.order_id=? ORDER BY e.id', [$o['id']]); ?><tr><td>التوصيل</td><td><?= e(KJ_DLV_STATUS[$o['dlv_status'] ?: 'new'] ?? '') ?><?= $o['driver_id'] ? ' · ' . e((string)qv('SELECT name FROM employees WHERE id=?', [$o['driver_id']])) : '' ?><?= $o['courier_id'] ? ' · ' . e((string)qv('SELECT name FROM delivery_partners WHERE id=?', [$o['courier_id']])) : '' ?>
          <?php foreach ($ev as $x) echo '<div class="small muted">' . e(substr($x['at'], 5, 11)) . ' · ' . e(KJ_DLV_STATUS[$x['status']] ?? $x['status']) . ($x['note'] ? ' · ' . e($x['note']) : '') . ($x['lat'] ? ' · <a target="_blank" href="' . e(map_link((float)$x['lat'], (float)$x['lng'])) . '">المكان</a>' : '') . '</div>'; ?></td></tr><?php endif; ?>
        <?php if ($o['note']): ?><tr><td>ملاحظة</td><td><?= e($o['note']) ?></td></tr><?php endif; ?>
        <tr><td>الدفع</td><td><?php foreach ($pays as $p) echo e($pm[$p['method']] ?? $p['method']) . ' ' . money($p['amount']) . ($p['ref'] ? ' <span class="muted small">(' . e($p['ref']) . ')</span>' : '') . '<br>'; ?><?= $o['change_due'] ? '<span class="muted small">الباقي للعميل ' . money($o['change_due']) . '</span>' : '' ?></td></tr>
        <?php if ($o['refund_of']): ?><tr><td>مرتجع من</td><td><a href="?id=<?= (int)$o['refund_of'] ?>">الفاتورة الأصلية</a></td></tr><?php endif; ?>
        <?php if ($refund): ?><tr><td>المرتجع</td><td><a href="?id=<?= (int)$refund['id'] ?>"><?= e($refund['code']) ?></a></td></tr><?php endif; ?>
      </table>
      <?php if ($o['status'] === 'paid' && can('pos.refund')): ?>
      <form method="post" data-confirm="متأكد من المرتجع؟ المبلغ كامل هيترد والأصناف ترجع المخزون." style="margin-top:16px"><?= csrf_field() ?><input type="hidden" name="act" value="refund"><input type="hidden" name="id" value="<?= $id ?>">
        <div class="row"><div><input name="reason" placeholder="سبب المرتجع" required></div><div><select name="method"><?= sel($pm, 'cash') ?></select></div></div><button class="btn danger" style="margin-top:10px">مرتجع كامل</button></form>
      <?php endif; ?></div>
    </div>
    <?php layout_foot(); exit;
}

[$from, $to, $f, $t] = date_range();
$st = $_GET['st'] ?? '';
$src = $_GET['src'] ?? '';
$q = trim((string)($_GET['q'] ?? ''));
$where = 'o.created_at BETWEEN ? AND ?';
$args = [$f, $t];
if ($st !== '') { $where .= ' AND o.status=?'; $args[] = $st; }
if ($src !== '') { $where .= ' AND o.source=?'; $args[] = $src; }
if ($q !== '') { $where .= ' AND (o.code LIKE ? OR o.customer_phone LIKE ?)'; array_push($args, "%$q%", "%$q%"); }
$rows = qall("SELECT o.*, u.name cashier FROM orders o LEFT JOIN users u ON u.id=o.cashier_id WHERE $where ORDER BY o.id DESC LIMIT 800", $args);
layout_head('الفواتير', 'orders.php');
echo range_form($from, $to, '<label>الحالة<select name="st">' . sel(['' => 'الكل'] + KJ_ORDER_STATUS, $st) . '</select></label><label>المصدر<select name="src">' . sel(['' => 'الكل', 'pos' => 'الكاشير', 'online' => 'الموقع'], $src) . '</select></label><label>بحث<input name="q" value="' . e($q) . '" placeholder="رقم أو موبايل"></label>');
$sum = array_sum(array_map(fn($r) => in_array($r['status'], ['paid', 'refunded', 'refund'], true) ? (int)$r['total'] : 0, $rows));
?>
<div class="card tbl-wrap"><table class="t"><tr><th>رقم</th><th>الوقت</th><th>المصدر</th><th>الكاشير</th><th>العميل</th><th>الدفع</th><th>الحالة</th><th class="n">الإجمالي</th></tr>
<?php foreach ($rows as $r): ?><tr><td><a href="?id=<?= $r['id'] ?>"><b><?= e($r['code']) ?></b></a></td><td class="muted small"><?= e(substr($r['created_at'], 0, 16)) ?></td><td><?= $r['source'] === 'online' ? 'الموقع' : 'كاشير' ?></td><td><?= e($r['cashier']) ?></td><td class="small"><?= e(trim(($r['customer_name'] ?? '') . ' ' . ($r['customer_phone'] ?? ''))) ?></td><td class="small"><?= e($r['pay_method'] === 'split' ? 'مقسّم' : ($pm[$r['pay_method']] ?? '')) ?></td><td><?= badge($r['status']) ?></td><td class="n"><?= money($r['total']) ?></td></tr><?php endforeach; ?>
<tfoot><tr><td colspan="7"><?= count($rows) ?> فاتورة · صافي المبيعات</td><td class="n"><?= money($sum) ?></td></tr></tfoot></table></div>
<?php layout_foot();
