<?php
declare(strict_types=1);
require_once __DIR__ . '/_init.php';
require_perm('customers.manage');
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $id = (int)post('id');
    update('customers', $id, ['name' => trim((string)post('name')) ?: null, 'address' => trim((string)post('address')), 'note' => trim((string)post('note')), 'points' => max(0, (int)post('points'))]);
    audit('customer.update', 'customer', $id);
    flash('اتحفظ');
    redirect('customers.php?id=' . $id);
}
if ($id = (int)($_GET['id'] ?? 0)) {
    $c = q1('SELECT * FROM customers WHERE id=?', [$id]);
    if (!$c) redirect('customers.php');
    $orders = qall('SELECT * FROM orders WHERE customer_id=? ORDER BY id DESC LIMIT 100', [$id]);
    $fav = qall("SELECT l.name, l.unit, SUM(l.qty) q, COUNT(*) n FROM order_lines l JOIN orders o ON o.id=l.order_id WHERE o.customer_id=? AND o.status IN ('paid','refunded') GROUP BY l.product_id ORDER BY n DESC LIMIT 5", [$id]);
    layout_head($c['name'] ?: $c['phone'], 'customers.php');
    ?>
    <div class="grid2"><form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="id" value="<?= $id ?>">
      <div class="kpis"><div class="kpi"><small>إجمالي الشراء</small><b><?= money($c['total_spent']) ?></b></div><div class="kpi olive"><small>النقاط</small><b><?= (int)$c['points'] ?></b><span>= <?= money((int)$c['points'] * (int)setting('point_value', 10)) ?></span></div></div>
      <label>الموبايل</label><input value="<?= e($c['phone']) ?>" disabled dir="ltr"><label>الاسم</label><input name="name" value="<?= e($c['name']) ?>"><label>العنوان</label><input name="address" value="<?= e($c['address']) ?>">
      <label>النقاط</label><input name="points" inputmode="numeric" value="<?= (int)$c['points'] ?>"><label>ملاحظات</label><textarea name="note"><?= e($c['note']) ?></textarea>
      <div class="bar-actions" style="margin-top:14px"><button class="btn primary">حفظ</button><a class="btn" href="https://wa.me/2<?= e(ltrim($c['phone'], '0')) ?>" target="_blank">واتساب</a></div></form>
      <div class="card"><h3>بيشتري إيه أكتر</h3><table class="t"><?php foreach ($fav as $f) echo '<tr><td>' . e($f['name']) . '</td><td class="n">' . (int)$f['n'] . ' مرة</td><td class="n">' . e(qty_fmt((float)$f['q'], $f['unit'])) . '</td></tr>'; ?></table>
      <h3 style="margin-top:16px">الطلبات</h3><table class="t"><?php foreach ($orders as $o) echo '<tr><td><a href="orders.php?id=' . $o['id'] . '">' . e($o['code']) . '</a></td><td class="small muted">' . e(substr($o['created_at'], 0, 10)) . '</td><td>' . badge($o['status']) . '</td><td class="n">' . money($o['total']) . '</td></tr>'; ?></table></div></div>
    <?php layout_foot(); exit;
}
$q = trim((string)($_GET['q'] ?? ''));
$sort = ($_GET['sort'] ?? '') === 'recent' ? 'id DESC' : 'total_spent DESC';
$rows = $q !== '' ? qall("SELECT * FROM customers WHERE phone LIKE ? OR name LIKE ? ORDER BY $sort LIMIT 300", ["%$q%", "%$q%"]) : qall("SELECT * FROM customers ORDER BY $sort LIMIT 300");
layout_head('العملاء والنقاط', 'customers.php');
?>
<form class="bar-actions" method="get"><input name="q" class="grow" placeholder="ابحث بالموبايل أو الاسم" value="<?= e($q) ?>"><select name="sort" onchange="this.form.submit()" style="width:auto"><?= sel(['' => 'الأكثر شراءً', 'recent' => 'الأحدث'], $_GET['sort'] ?? '') ?></select><button class="btn">بحث</button></form>
<div class="card tbl-wrap"><table class="t"><tr><th>العميل</th><th>الموبايل</th><th class="n">الطلبات</th><th class="n">إجمالي الشراء</th><th class="n">النقاط</th><th class="n">من</th></tr>
<?php foreach ($rows as $c) echo '<tr><td><a href="?id=' . $c['id'] . '"><b>' . e($c['name'] ?: '—') . '</b></a></td><td dir="ltr" style="text-align:start">' . e($c['phone']) . '</td><td class="n">' . (int)$c['orders_count'] . '</td><td class="n">' . money($c['total_spent']) . '</td><td class="n">' . (int)$c['points'] . '</td><td class="n small muted">' . e(substr($c['created_at'], 0, 10)) . '</td></tr>'; ?>
</table></div>
<?php layout_foot();
