<?php
declare(strict_types=1);
require_once __DIR__ . '/_init.php';
require_perm('online.manage');
if (($pid = (int)($_GET['proof'] ?? 0))) {
    $o = q1("SELECT pay_proof FROM orders WHERE id=? AND source='online'", [$pid]);
    $file = $o && $o['pay_proof'] ? KJ_STORAGE . '/proofs/' . basename($o['pay_proof']) : '';
    if (!$file || !is_file($file)) { http_response_code(404); exit('مش موجود'); }
    header('Content-Type: ' . (mime_content_type($file) ?: 'application/octet-stream'));
    header('Cache-Control: private, max-age=600');
    readfile($file);
    exit;
}
$pm = setting('pay_methods', []);
$st = $_GET['st'] ?? 'active';
$where = $st === 'active' ? "status IN ('pending','accepted','ready','out')" : ($st === 'all' ? '1=1' : 'status=' . db()->quote($st));
$rows = qall("SELECT * FROM orders WHERE source='online' AND $where ORDER BY id DESC LIMIT 200");
layout_head('طلبات الموقع', 'online.php');
?>
<div class="tabs-h"><?php foreach (['active' => 'الشغالة', 'paid' => 'اتسلمت', 'cancelled' => 'ملغية', 'all' => 'الكل'] as $k => $l) echo '<a href="?st=' . $k . '" class="' . ($st === $k ? 'on' : '') . '">' . $l . '</a>'; ?></div>
<p class="help">التحكم في الطلبات (قبول، جاهز، تسليم) بيكون من شاشة الكاشير ← «طلبات الموقع»، عشان الدفع يتسجل على الوردية. هنا للمتابعة ومراجعة إيصالات التحويل.</p>
<?php if (!$rows): ?><div class="card empty"><p class="muted">مفيش طلبات هنا.</p></div><?php endif; ?>
<?php foreach ($rows as $o): $lines = qall('SELECT * FROM order_lines WHERE order_id=?', [$o['id']]); ?>
<div class="card"><div class="bar-actions" style="margin:0 0 10px"><h3 style="margin:0"><a href="orders.php?id=<?= $o['id'] ?>"><?= e($o['code']) ?></a></h3><?= badge($o['status']) ?><span class="grow"></span><b><?= money($o['total']) ?></b></div>
  <div class="grid2"><div><table class="t"><?php foreach ($lines as $l) echo '<tr><td>' . e($l['name']) . '</td><td class="n">' . e(qty_fmt((float)$l['qty'], $l['unit'])) . '</td><td class="n">' . money($l['total']) . '</td></tr>'; ?>
    <?php if ($o['delivery_fee']): ?><tr><td>توصيل</td><td></td><td class="n"><?= money($o['delivery_fee']) ?></td></tr><?php endif; ?></table></div>
  <div class="small"><b><?= e($o['customer_name']) ?></b> · <a dir="ltr" href="https://wa.me/2<?= e(ltrim((string)$o['customer_phone'], '0')) ?>" target="_blank"><?= e($o['customer_phone']) ?></a><br>
    <?= $o['fulfil'] === 'delivery' ? 'توصيل: ' . e($o['address']) : 'استلام من المحل' ?><br>الدفع: <?= e($pm[$o['pay_method']] ?? $o['pay_method']) ?><br><?= $o['note'] ? 'ملاحظة: ' . e($o['note']) . '<br>' : '' ?><span class="muted"><?= e($o['created_at']) ?></span>
    <?php if ($o['pay_proof']): ?><div style="margin-top:10px"><a href="?proof=<?= $o['id'] ?>" target="_blank"><img class="proof" src="?proof=<?= $o['id'] ?>" alt="إيصال التحويل" style="max-height:220px"></a></div><?php endif; ?></div></div></div>
<?php endforeach; ?>
<script>setTimeout(function(){location.reload()},30000)</script>
<?php layout_foot();
