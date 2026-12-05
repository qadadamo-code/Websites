<?php
declare(strict_types=1);
require_once __DIR__ . '/_init.php';
require_perm('reports.view');
[$from, $to, $f, $t] = date_range();
$tab = $_GET['tab'] ?? 'summary';
$S = "o.status IN ('paid','refunded','refund')"; // net sales incl. refund documents
$days = max(1, (int)round((strtotime($to) - strtotime($from)) / 86400) + 1);

if (($_GET['csv'] ?? '') === 'items') {
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="kajo-items-' . $from . '-' . $to . '.csv"');
    echo "\xEF\xBB\xBF" . "الصنف,الكمية,المبيعات,التكلفة,الربح\n";
    foreach (qall("SELECT l.name, l.unit, SUM(l.qty) q, SUM(l.total) s, SUM(l.cost) c FROM order_lines l JOIN orders o ON o.id=l.order_id WHERE o.created_at BETWEEN ? AND ? AND $S GROUP BY l.product_id, l.name ORDER BY s DESC", [$f, $t]) as $r)
        echo '"' . str_replace('"', '""', $r['name']) . '",' . round((float)$r['q'], 3) . ($r['unit'] === 'kg' ? ' kg' : '') . ',' . ((int)$r['s'] / 100) . ',' . ((int)$r['c'] / 100) . ',' . (((int)$r['s'] - (int)$r['c']) / 100) . "\n";
    exit;
}

layout_head('التقارير والأرباح', 'reports.php');
$tabs = ['summary' => 'الملخص', 'items' => 'المبيعات بالصنف', 'slow' => 'الراكد واللي ما بيبعش', 'time' => 'بالساعة واليوم', 'staff' => 'بالكاشير', 'pay' => 'طرق الدفع', 'stockv' => 'تقييم المخزون'];
echo '<div class="tabs-h">';
foreach ($tabs as $k => $l) echo '<a href="?tab=' . $k . '&from=' . $from . '&to=' . $to . '" class="' . ($tab === $k ? 'on' : '') . '">' . $l . '</a>';
echo '</div>';
if ($tab !== 'stockv') echo range_form($from, $to, '<input type="hidden" name="tab" value="' . e($tab) . '">');

if ($tab === 'summary') {
    $k = q1("SELECT COUNT(CASE WHEN o.status<>'refund' THEN 1 END) n, COALESCE(SUM(o.total),0) s, COALESCE(SUM(o.cost),0) c, COALESCE(SUM(CASE WHEN o.status='refund' THEN o.total END),0) rf, COALESCE(SUM(CASE WHEN o.status<>'refund' THEN o.discount END),0) d FROM orders o WHERE o.created_at BETWEEN ? AND ? AND $S", [$f, $t]);
    $ld = (int)qv("SELECT COALESCE(SUM(l.discount),0) FROM order_lines l JOIN orders o ON o.id=l.order_id WHERE o.created_at BETWEEN ? AND ? AND o.status IN ('paid','refunded')", [$f, $t]);
    $voids = (int)qv("SELECT COUNT(*) FROM orders o WHERE o.created_at BETWEEN ? AND ? AND o.status='void'", [$f, $t]);
    $online = q1("SELECT COUNT(*) n, COALESCE(SUM(total),0) s FROM orders o WHERE o.created_at BETWEEN ? AND ? AND o.source='online' AND o.status IN ('paid','refunded')", [$f, $t]);
    $waste = (int)qv("SELECT COALESCE(SUM(-qty*unit_cost),0) FROM stock_moves WHERE type='waste' AND at BETWEEN ? AND ?", [$f, $t]);
    $adj = (int)qv("SELECT COALESCE(SUM(qty*unit_cost),0) FROM stock_moves WHERE type='adjust' AND at BETWEEN ? AND ?", [$f, $t]);
    $cashOut = (int)qv("SELECT COALESCE(SUM(amount),0) FROM cash_moves WHERE type='out' AND at BETWEEN ? AND ?", [$f, $t]);
    $gp = (int)$k['s'] - (int)$k['c'];
    $net = $gp - $waste + min(0, $adj) - $cashOut;
    ?>
    <div class="kpis">
      <div class="kpi"><small>صافي المبيعات</small><b><?= money($k['s']) ?></b><span><?= (int)$k['n'] ?> فاتورة · متوسط <?= money($k['n'] ? (int)$k['s'] / (int)$k['n'] : 0) ?></span></div>
      <div class="kpi brown"><small>تكلفة البضاعة المباعة</small><b><?= money($k['c']) ?></b><span>شاملة فاقد التحميص</span></div>
      <div class="kpi olive"><small>مجمل الربح</small><b><?= money($gp) ?></b><span>هامش <?= $k['s'] ? round($gp / (int)$k['s'] * 100, 1) : 0 ?>%</span></div>
      <div class="kpi"><small>متوسط المبيعات اليومي</small><b><?= money((int)$k['s'] / $days) ?></b><span>على <?= $days ?> يوم</span></div>
    </div>
    <div class="grid2">
      <div class="card"><h3>من المبيعات للربح</h3><table class="t">
        <tr><td>صافي المبيعات</td><td class="n"><?= money($k['s']) ?></td></tr>
        <tr><td class="muted">منها مرتجعات</td><td class="n neg"><?= money($k['rf']) ?></td></tr>
        <tr><td class="muted">خصومات اتعملت (فاتورة + أصناف)</td><td class="n"><?= money((int)$k['d'] + $ld) ?></td></tr>
        <tr><td>تكلفة البضاعة</td><td class="n neg">-<?= money($k['c']) ?></td></tr>
        <tr><td><b>مجمل الربح</b></td><td class="n"><b><?= money($gp) ?></b></td></tr>
        <tr><td>هالك (بالتكلفة)</td><td class="n neg">-<?= money($waste) ?></td></tr>
        <tr><td>فروقات الجرد</td><td class="n <?= $adj < 0 ? 'neg' : '' ?>"><?= money($adj) ?></td></tr>
        <tr><td>مصروفات من الدرج</td><td class="n neg">-<?= money($cashOut) ?></td></tr>
        <tfoot><tr><td>صافي تقريبي</td><td class="n"><?= money($net) ?></td></tr></tfoot></table>
        <p class="help">الإيجار والمرتبات والمصروفات الثابتة هتدخل في موديول المالية (المرحلة 2).</p></div>
      <div class="card"><h3>مؤشرات</h3><table class="t">
        <tr><td>طلبات الموقع</td><td class="n"><?= (int)$online['n'] ?> · <?= money($online['s']) ?></td></tr>
        <tr><td>طلبات لاغية</td><td class="n"><?= $voids ?></td></tr>
        <tr><td>عملاء جدد</td><td class="n"><?= (int)qv('SELECT COUNT(*) FROM customers WHERE created_at BETWEEN ? AND ?', [$f, $t]) ?></td></tr>
        <tr><td>كيلوهات اتحمصت</td><td class="n"><?= e(qty_fmt((float)qv("SELECT COALESCE(SUM(out_qty),0) FROM roasts WHERE kind='roast' AND at BETWEEN ? AND ?", [$f, $t]), 'kg')) ?></td></tr>
        <tr><td>متوسط فاقد التحميص</td><td class="n"><?= e((string)(qv("SELECT ROUND(AVG(loss_pct),1) FROM roasts WHERE kind='roast' AND at BETWEEN ? AND ?", [$f, $t]) ?? '—')) ?>%</td></tr>
      </table></div>
    </div>
    <?php
    $byLine = qall("SELECT COALESCE(c.line,'other') line, SUM(l.total) s, SUM(l.cost) c FROM order_lines l JOIN orders o ON o.id=l.order_id LEFT JOIN products p ON p.id=l.product_id LEFT JOIN categories c ON c.id=p.cat_id WHERE o.created_at BETWEEN ? AND ? AND $S GROUP BY line ORDER BY s DESC", [$f, $t]);
    $ln = ['coffee' => 'البن', 'nuts' => 'الكاچو والمكسرات', 'honey' => 'العسل', 'gifts' => 'الهدايا', 'other' => 'أخرى'];
    if ($byLine) { $mx = max(array_map(fn($r) => (int)$r['s'], $byLine)) ?: 1;
        echo '<div class="card"><h3>المبيعات حسب خط المنتجات</h3><div class="bars">';
        foreach ($byLine as $r) echo '<div class="b"><span><span class="line-dot line-' . e($r['line']) . '"></span>' . e($ln[$r['line']] ?? $r['line']) . '</span><i style="width:' . max(2, (int)$r['s'] / $mx * 100) . '%"></i><span class="n">' . money($r['s']) . ' · ربح ' . ((int)$r['s'] ? round(((int)$r['s'] - (int)$r['c']) / (int)$r['s'] * 100) : 0) . '%</span></div>';
        echo '</div></div>'; }
}

if ($tab === 'items') {
    $rows = qall("SELECT l.product_id, l.name, l.unit, SUM(l.qty) q, SUM(l.total) s, SUM(l.cost) c, COUNT(DISTINCT o.id) n FROM order_lines l JOIN orders o ON o.id=l.order_id WHERE o.created_at BETWEEN ? AND ? AND $S GROUP BY l.product_id, l.name ORDER BY s DESC", [$f, $t]);
    $tot = array_sum(array_map(fn($r) => (int)$r['s'], $rows)) ?: 1;
    echo '<div class="bar-actions"><span class="grow"></span><a class="btn sm" href="?csv=items&from=' . $from . '&to=' . $to . '">تصدير Excel (CSV)</a><button class="btn sm" onclick="print()">طباعة</button></div>';
    echo '<div class="card tbl-wrap"><table class="t"><tr><th>#</th><th>الصنف</th><th class="n">الكمية المباعة</th><th class="n">عدد الفواتير</th><th class="n">المبيعات</th><th class="n">% من المبيعات</th><th class="n">التكلفة</th><th class="n">الربح</th><th class="n">الهامش</th></tr>';
    $i = 0; $sc = 0;
    foreach ($rows as $r) { $p = (int)$r['s'] - (int)$r['c']; $sc += (int)$r['c'];
        echo '<tr><td class="muted">' . (++$i) . '</td><td>' . e($r['name']) . '</td><td class="n">' . e(qty_fmt((float)$r['q'], $r['unit'])) . '</td><td class="n">' . (int)$r['n'] . '</td><td class="n"><b>' . money($r['s']) . '</b></td><td class="n muted">' . round((int)$r['s'] / $tot * 100, 1) . '%</td><td class="n muted">' . money($r['c']) . '</td><td class="n">' . money($p) . '</td><td class="n">' . ((int)$r['s'] ? round($p / (int)$r['s'] * 100) : 0) . '%</td></tr>'; }
    echo '<tfoot><tr><td></td><td>الإجمالي</td><td></td><td></td><td class="n">' . money($tot === 1 ? 0 : $tot) . '</td><td></td><td class="n">' . money($sc) . '</td><td class="n">' . money(($tot === 1 ? 0 : $tot) - $sc) . '</td><td></td></tr></tfoot></table></div>';
}

if ($tab === 'slow') {
    $sold = [];
    foreach (qall("SELECT l.product_id, SUM(l.qty) q, SUM(l.total) s, MAX(o.created_at) last FROM order_lines l JOIN orders o ON o.id=l.order_id WHERE o.created_at BETWEEN ? AND ? AND o.status IN ('paid','refunded') GROUP BY l.product_id", [$f, $t]) as $r) $sold[(int)$r['product_id']] = $r;
    $lastEver = [];
    foreach (qall("SELECT l.product_id, MAX(o.created_at) last FROM order_lines l JOIN orders o ON o.id=l.order_id WHERE o.status IN ('paid','refunded') GROUP BY l.product_id") as $r) $lastEver[(int)$r['product_id']] = $r['last'];
    $stock = stock_map();
    $prods = qall("SELECT p.*, c.line FROM products p LEFT JOIN categories c ON c.id=p.cat_id WHERE p.active=1 AND p.kind<>'raw' ORDER BY p.sort");
    $none = []; $slow = [];
    foreach ($prods as $p) {
        $s = $sold[(int)$p['id']] ?? null;
        $st = $stock[(int)$p['id']] ?? 0;
        $row = $p + ['q' => $s ? (float)$s['q'] : 0, 'sales' => $s ? (int)$s['s'] : 0, 'stock' => $st, 'last' => $lastEver[(int)$p['id']] ?? null];
        $row['cover'] = $row['q'] > 0 ? $st / ($row['q'] / $days) : null; // days of stock at current pace
        if (!$s) $none[] = $row; else $slow[] = $row;
    }
    usort($slow, fn($a, $b) => $a['sales'] <=> $b['sales']);
    echo '<div class="grid2"><div class="card"><h3>ما اتباعش خالص في الفترة (' . count($none) . ')</h3>';
    if (!$none) echo '<p class="muted">كل الأصناف اتباع منها.</p>'; else {
        echo '<table class="t"><tr><th>الصنف</th><th class="n">المخزون</th><th class="n">قيمته</th><th class="n">آخر بيع</th></tr>';
        foreach ($none as $r) echo '<tr><td><span class="line-dot line-' . e($r['line']) . '"></span>' . e($r['name_ar']) . '</td><td class="n">' . e(qty_fmt((float)$r['stock'], $r['unit'])) . '</td><td class="n">' . money(max(0, $r['stock']) * (int)$r['cost']) . '</td><td class="n muted small">' . e($r['last'] ? substr($r['last'], 0, 10) : 'ولا مرة') . '</td></tr>';
        echo '</table>'; }
    echo '</div><div class="card"><h3>الأبطأ بيعًا</h3><p class="help">«يكفي» = المخزون الحالي يكفي كام يوم بنفس سرعة البيع دي.</p><table class="t"><tr><th>الصنف</th><th class="n">اتباع</th><th class="n">المبيعات</th><th class="n">المخزون</th><th class="n">يكفي</th></tr>';
    foreach (array_slice($slow, 0, 15) as $r) echo '<tr><td>' . e($r['name_ar']) . '</td><td class="n">' . e(qty_fmt($r['q'], $r['unit'])) . '</td><td class="n">' . money($r['sales']) . '</td><td class="n">' . e(qty_fmt((float)$r['stock'], $r['unit'])) . '</td><td class="n ' . ($r['cover'] !== null && $r['cover'] > 60 ? 'neg' : '') . '">' . ($r['cover'] === null ? '—' : round($r['cover']) . ' يوم') . '</td></tr>';
    echo '</table></div></div>';
}

if ($tab === 'time') {
    $h = array_fill(0, 24, 0);
    foreach (qall("SELECT CAST(strftime('%H', o.created_at) AS INTEGER) hh, SUM(o.total) s FROM orders o WHERE o.created_at BETWEEN ? AND ? AND $S GROUP BY hh", [$f, $t]) as $r) $h[(int)$r['hh']] = (int)$r['s'];
    $mx = max($h) ?: 1;
    echo '<div class="card"><h3>المبيعات حسب الساعة</h3><div class="hours">';
    foreach ($h as $i => $v) echo '<div style="height:' . max(1, $v / $mx * 100) . '%" title="' . e(money($v)) . '"><span>' . $i . '</span></div>';
    echo '</div><div style="height:24px"></div></div>';
    $d = qall("SELECT DATE(o.created_at) d, COUNT(CASE WHEN o.status<>'refund' THEN 1 END) n, SUM(o.total) s, SUM(o.cost) c FROM orders o WHERE o.created_at BETWEEN ? AND ? AND $S GROUP BY d ORDER BY d DESC", [$f, $t]);
    $wd = ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];
    echo '<div class="card tbl-wrap"><h3>يوم بيوم</h3><table class="t"><tr><th>اليوم</th><th class="n">الفواتير</th><th class="n">المبيعات</th><th class="n">الربح</th><th class="n">متوسط الفاتورة</th></tr>';
    foreach ($d as $r) echo '<tr><td>' . e($wd[(int)date('w', strtotime($r['d']))] . ' ' . $r['d']) . '</td><td class="n">' . (int)$r['n'] . '</td><td class="n">' . money($r['s']) . '</td><td class="n">' . money((int)$r['s'] - (int)$r['c']) . '</td><td class="n">' . money($r['n'] ? (int)$r['s'] / (int)$r['n'] : 0) . '</td></tr>';
    echo '</table></div>';
}

if ($tab === 'staff') {
    $rows = qall("SELECT u.name, COUNT(CASE WHEN o.status IN ('paid','refunded') THEN 1 END) n, COALESCE(SUM(CASE WHEN o.status IN ('paid','refunded','refund') THEN o.total END),0) s,
        COUNT(CASE WHEN o.status='void' THEN 1 END) v, COUNT(CASE WHEN o.status='refund' THEN 1 END) r, COALESCE(SUM(CASE WHEN o.status IN ('paid','refunded') THEN o.discount END),0) d
        FROM orders o JOIN users u ON u.id=o.cashier_id WHERE o.created_at BETWEEN ? AND ? GROUP BY o.cashier_id ORDER BY s DESC", [$f, $t]);
    echo '<div class="card tbl-wrap"><table class="t"><tr><th>الكاشير</th><th class="n">الفواتير</th><th class="n">المبيعات</th><th class="n">متوسط الفاتورة</th><th class="n">خصومات</th><th class="n">لاغية</th><th class="n">مرتجعات</th></tr>';
    foreach ($rows as $r) echo '<tr><td>' . e($r['name']) . '</td><td class="n">' . (int)$r['n'] . '</td><td class="n"><b>' . money($r['s']) . '</b></td><td class="n">' . money($r['n'] ? (int)$r['s'] / (int)$r['n'] : 0) . '</td><td class="n">' . money($r['d']) . '</td><td class="n">' . (int)$r['v'] . '</td><td class="n">' . (int)$r['r'] . '</td></tr>';
    echo '</table></div>';
}

if ($tab === 'pay') {
    $pm = setting('pay_methods', []);
    $rows = qall('SELECT method, SUM(amount) s, COUNT(DISTINCT order_id) n FROM payments WHERE at BETWEEN ? AND ? GROUP BY method ORDER BY s DESC', [$f, $t]);
    $tot = array_sum(array_map(fn($r) => (int)$r['s'], $rows)) ?: 1;
    echo '<div class="card"><div class="bars">';
    foreach ($rows as $r) echo '<div class="b olive"><span>' . e($pm[$r['method']] ?? $r['method']) . '</span><i style="width:' . max(2, (int)$r['s'] / $tot * 100) . '%"></i><span class="n">' . money($r['s']) . ' · ' . (int)$r['n'] . '</span></div>';
    echo '</div></div>';
}

if ($tab === 'stockv') {
    $stock = stock_map();
    $rows = qall("SELECT p.*, c.name_ar cat, c.line FROM products p LEFT JOIN categories c ON c.id=p.cat_id WHERE p.active=1 AND p.track=1 AND p.components IN ('[]','') ORDER BY c.sort, p.sort");
    $tc = 0; $tr = 0;
    echo '<div class="card tbl-wrap"><table class="t"><tr><th>الصنف</th><th class="n">الرصيد</th><th class="n">بالتكلفة</th><th class="n">بسعر البيع</th></tr>';
    foreach ($rows as $p) { $s = max(0, $stock[(int)$p['id']] ?? 0); $c = $s * (int)$p['cost']; $r = $s * (int)$p['price']; $tc += $c; $tr += $r;
        echo '<tr><td><span class="line-dot line-' . e($p['line']) . '"></span>' . e($p['name_ar']) . '</td><td class="n">' . e(qty_fmt($s, $p['unit'])) . '</td><td class="n">' . money($c) . '</td><td class="n muted">' . ($p['kind'] === 'raw' ? '—' : money($r)) . '</td></tr>'; }
    echo '<tfoot><tr><td>الإجمالي</td><td></td><td class="n">' . money($tc) . '</td><td class="n">' . money($tr) . '</td></tr></tfoot></table></div>';
}
layout_foot();
