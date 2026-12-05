<?php
declare(strict_types=1);
require_once __DIR__ . '/_init.php';
$u = require_login();
if (!can('reports.view') && can('pos.sell') && !can('stock.manage')) redirect('../pos/');

$t0 = today() . ' 00:00:00';
$sales = q1("SELECT COUNT(*) n, COALESCE(SUM(total),0) s, COALESCE(SUM(cost),0) c FROM orders WHERE created_at>=? AND status IN ('paid','refunded','refund')", [$t0]);
$cnt = (int)qv("SELECT COUNT(*) FROM orders WHERE created_at>=? AND status IN ('paid','refunded')", [$t0]);
$yest = (int)qv("SELECT COALESCE(SUM(total),0) FROM orders WHERE created_at>=? AND created_at<? AND status IN ('paid','refunded','refund')", [date('Y-m-d 00:00:00', strtotime('-1 day')), $t0]);
$pending = (int)qv("SELECT COUNT(*) FROM orders WHERE source='online' AND status='pending'");
$voids = (int)qv("SELECT COUNT(*) FROM orders WHERE created_at>=? AND status='void'", [$t0]);
$stock = stock_map();
$low = [];
foreach (qall('SELECT p.*, c.line FROM products p LEFT JOIN categories c ON c.id=p.cat_id WHERE p.active=1 AND p.track=1 AND p.reorder>0 ORDER BY p.sort') as $p) {
    if (json_decode($p['components'] ?: '[]', true)) continue;
    $s = $stock[(int)$p['id']] ?? 0;
    if ($s <= (float)$p['reorder']) $low[] = $p + ['stock' => $s];
}
$top = qall("SELECT l.name, l.unit, SUM(l.qty) q, SUM(l.total) s FROM order_lines l JOIN orders o ON o.id=l.order_id WHERE o.created_at>=? AND o.status IN ('paid','refunded') GROUP BY l.product_id ORDER BY s DESC LIMIT 6", [$t0]);
$exp = qall("SELECT lt.*, p.name_ar, p.unit FROM lots lt JOIN products p ON p.id=lt.product_id WHERE lt.qty_left>0 AND lt.expires_on IS NOT NULL AND lt.expires_on<=? ORDER BY lt.expires_on LIMIT 8", [date('Y-m-d', strtotime('+10 days'))]);
$shifts = qall('SELECT s.*, u.name FROM shifts s JOIN users u ON u.id=s.user_id WHERE s.closed_at IS NULL ORDER BY s.id DESC');
$roastsToday = qall("SELECT r.*, a.name_ar a, b.name_ar b FROM roasts r JOIN products a ON a.id=r.in_product_id JOIN products b ON b.id=r.out_product_id WHERE r.at>=? ORDER BY r.id DESC LIMIT 5", [$t0]);

layout_head('صباح الخير، ' . $u['name'], 'index.php');
?>
<div class="bar-actions">
  <?php if (can('pos.sell')): ?><a class="btn honey" href="../pos/">افتح شاشة الكاشير</a><?php endif; ?>
  <?php if (can('roast.manage')): ?><a class="btn" href="roast.php">أمر تحميص جديد</a><?php endif; ?>
  <?php if (can('stock.manage')): ?><a class="btn" href="stock.php?tab=receive">استلام بضاعة</a><?php endif; ?>
  <?php if ($pending && can('online.manage')): ?><a class="btn primary" href="online.php"><?= $pending ?> طلب جديد من الموقع</a><?php endif; ?>
</div>
<?php if (can('reports.view')): $profit = (int)$sales['s'] - (int)$sales['c']; ?>
<div class="kpis">
  <div class="kpi"><small>مبيعات النهارده</small><b><?= money($sales['s']) ?></b><span>امبارح <?= money($yest) ?></span></div>
  <div class="kpi brown"><small>عدد الفواتير</small><b><?= $cnt ?></b><span>متوسط الفاتورة <?= money($cnt ? (int)$sales['s'] / $cnt : 0) ?></span></div>
  <div class="kpi olive"><small>مجمل الربح</small><b><?= money($profit) ?></b><span>هامش <?= $sales['s'] ? round($profit / (int)$sales['s'] * 100, 1) : 0 ?>%</span></div>
  <div class="kpi"><small>طلبات لاغية النهارده</small><b><?= $voids ?></b><span>بتتسجل باسم الكاشير</span></div>
</div>
<?php endif; ?>
<div class="grid2">
  <?php if (can('reports.view')): ?>
  <div class="card"><h3>الأكثر مبيعًا النهارده</h3>
    <?php if (!$top): ?><p class="muted">لسه مفيش مبيعات النهارده.</p><?php else: $max = max(array_column($top, 's')) ?: 1; ?>
    <div class="bars"><?php foreach ($top as $r): ?><div class="b"><span><?= e($r['name']) ?></span><i style="width:<?= max(3, (int)$r['s'] / $max * 100) ?>%"></i><span class="n"><?= money($r['s']) ?> · <?= e(qty_fmt((float)$r['q'], $r['unit'])) ?></span></div><?php endforeach; ?></div>
    <?php endif; ?>
  </div>
  <?php endif; ?>
  <div class="card"><h3>أصناف قربت تخلص</h3>
    <?php if (!$low): ?><p class="muted">كل الأصناف فوق حد الطلب.</p><?php else: ?>
    <table class="t"><tr><th>الصنف</th><th class="n">المتاح</th><th class="n">حد الطلب</th></tr>
    <?php foreach (array_slice($low, 0, 10) as $p): ?><tr><td><span class="line-dot line-<?= e($p['line']) ?>"></span><?= e($p['name_ar']) ?></td><td class="n <?= $p['stock'] <= 0 ? 'neg' : '' ?>"><?= e(qty_fmt((float)$p['stock'], $p['unit'])) ?></td><td class="n muted"><?= e(qty_fmt((float)$p['reorder'], $p['unit'])) ?></td></tr><?php endforeach; ?></table>
    <?php if (count($low) > 10): ?><p class="small muted">و<?= count($low) - 10 ?> أصناف تانية في <a href="stock.php">المخزون</a></p><?php endif; endif; ?>
  </div>
  <div class="card"><h3>دفعات قربت تنتهي (10 أيام)</h3>
    <?php if (!$exp): ?><p class="muted">مفيش دفعات قربت تنتهي.</p><?php else: ?>
    <table class="t"><tr><th>الصنف</th><th>الدفعة</th><th class="n">المتبقي</th><th class="n">تنتهي</th></tr>
    <?php foreach ($exp as $l): ?><tr><td><?= e($l['name_ar']) ?></td><td class="muted"><?= e($l['code']) ?></td><td class="n"><?= e(qty_fmt((float)$l['qty_left'], $l['unit'])) ?></td><td class="n <?= $l['expires_on'] < today() ? 'neg' : '' ?>"><?= e($l['expires_on']) ?></td></tr><?php endforeach; ?></table><?php endif; ?>
  </div>
  <div class="card"><h3>ورديات مفتوحة</h3>
    <?php if (!$shifts): ?><p class="muted">مفيش ورديات مفتوحة.</p><?php else: ?>
    <table class="t"><tr><th>الكاشير</th><th>من</th><th class="n">الكاش المفروض دلوقتي</th></tr>
    <?php foreach ($shifts as $s): ?><tr><td><?= e($s['name']) ?></td><td><?= e(substr($s['opened_at'], 0, 16)) ?></td><td class="n"><?= money(shift_expected((int)$s['id'])) ?></td></tr><?php endforeach; ?></table><?php endif; ?>
  </div>
  <?php if ($roastsToday): ?>
  <div class="card"><h3>تحميص النهارده</h3><table class="t"><tr><th>الكود</th><th>من</th><th>إلى</th><th class="n">الفاقد</th></tr>
  <?php foreach ($roastsToday as $r): ?><tr><td><?= e($r['code']) ?></td><td><?= e($r['a']) ?> <?= e(qty_fmt((float)$r['in_qty'], 'kg')) ?></td><td><?= e($r['b']) ?> <?= e(qty_fmt((float)$r['out_qty'], 'kg')) ?></td><td class="n"><?= e($r['loss_pct']) ?>%</td></tr><?php endforeach; ?></table></div>
  <?php endif; ?>
</div>
<?php layout_foot();
