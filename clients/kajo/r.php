<?php
// Public e-receipt: opened from the QR on every printed receipt (r.php?u=<order uuid>). Read-only, no personal data beyond what is on the paper receipt.
declare(strict_types=1);
require_once __DIR__ . '/inc/logic.php';
header('X-Robots-Tag: noindex');
$uuid = preg_replace('/[^a-f0-9\-]/', '', strtolower((string)($_GET['u'] ?? '')));
$o = strlen($uuid) >= 20 ? q1('SELECT o.*, u.name AS cashier FROM orders o LEFT JOIN users u ON u.id=o.cashier_id WHERE o.uuid=?', [$uuid]) : null;
$lines = $o ? qall('SELECT * FROM order_lines WHERE order_id=? ORDER BY id', [$o['id']]) : [];
$pays = $o ? qall('SELECT method, SUM(amount) amount FROM payments WHERE order_id=? GROUP BY method', [$o['id']]) : [];
$pm = setting('pay_methods', []);
$base = kj_base_path();
$fmtQty = fn($q, $u) => $u === 'kg' ? ($q < 1 ? (int)round($q * 1000) . ' جم' : rtrim(rtrim(number_format((float)$q, 3), '0'), '.') . ' كجم') : (int)$q . ' قطعة';
?><!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title><?= $o ? 'فاتورة ' . e($o['code']) : 'فاتورة' ?> · كاچو و بن</title>
<link rel="icon" href="<?= $base ?>assets/brand/favicon.svg">
<link rel="stylesheet" href="<?= $base ?>assets/fonts.css">
<style>
:root{--brown:#2B1D16;--cream:#F4ECDD;--honey:#C8892E;--olive:#6E7B4F;--paper:#FBF8F2}
*{box-sizing:border-box}body{margin:0;background:var(--cream);color:var(--brown);font-family:'IBM Plex Sans Arabic',sans-serif;font-size:15px}
.w{max-width:460px;margin:0 auto;padding:22px 16px 40px}
.card{background:var(--paper);border-radius:22px;box-shadow:0 10px 30px rgba(43,29,22,.08);padding:24px 20px;position:relative;overflow:hidden}
.card::before{content:"";position:absolute;inset:0 0 auto;height:6px;background:linear-gradient(90deg,var(--brown),var(--honey),var(--olive))}
.logo{display:block;width:150px;margin:6px auto 4px}
.c{text-align:center}.muted{color:#7a6a5f;font-size:13px}
h1{font-family:Alexandria,'IBM Plex Sans Arabic';font-size:19px;margin:16px 0 4px;text-align:center}
.st{display:inline-block;padding:3px 12px;border-radius:99px;font-size:12.5px;background:#dfe6cf;color:#3f4a24}.st.void,.st.refunded,.st.refund{background:#f1d4cd;color:#7c2a1a}
table{width:100%;border-collapse:collapse;margin-top:14px}td{padding:9px 0;border-bottom:1px dashed #e4d8c4;vertical-align:top}td.r{text-align:left;white-space:nowrap;font-variant-numeric:tabular-nums}
.sm{font-size:12.5px;color:#7a6a5f}.tot td{font-weight:700;font-size:18px;border:0;padding-top:14px}.disc{color:var(--olive)}
.btns{display:flex;gap:10px;margin-top:18px}.btns a,.btns button{flex:1;height:46px;border-radius:14px;border:0;background:var(--brown);color:var(--cream);font:inherit;font-weight:600;display:grid;place-items:center;text-decoration:none;cursor:pointer}
.btns .alt{background:#efe4d1;color:var(--brown)}
@media print{body{background:#fff}.btns{display:none}.card{box-shadow:none}}
</style>
</head>
<body><div class="w"><div class="card">
<img class="logo" src="<?= $base ?>assets/brand/logo.svg" alt="كاچو و بن">
<div class="c muted"><?= e(setting('address_ar')) ?> · <span dir="ltr"><?= e(setting('phone')) ?></span></div>
<?php if (!$o): ?>
  <h1>الفاتورة مش موجودة</h1><p class="c muted">لو الفاتورة لسه معمولة، ممكن تكون لسه بتتزامن من جهاز الكاشير. جرّب كمان دقيقة.</p>
<?php else: ?>
  <h1>فاتورة <?= e($o['code']) ?></h1>
  <div class="c"><span class="st <?= e($o['status']) ?>"><?= e(KJ_ORDER_STATUS[$o['status']] ?? $o['status']) ?></span></div>
  <div class="c muted" style="margin-top:8px"><?= e(substr((string)($o['paid_at'] ?: $o['created_at']), 0, 16)) ?><?= $o['cashier'] ? ' · الكاشير ' . e($o['cashier']) : '' ?></div>
  <table>
  <?php foreach ($lines as $l): ?>
    <tr><td><?= e($l['name']) ?><div class="sm"><?= e($fmtQty((float)$l['qty'], $l['unit'])) ?> × <?= e(money((int)$l['price'])) ?><?= $l['note'] ? ' · ' . e($l['note']) : '' ?></div><?php if ((int)$l['discount']): ?><div class="sm disc">خصم <?= e(money((int)$l['discount'])) ?></div><?php endif; ?></td><td class="r"><?= e(money((int)$l['total'])) ?></td></tr>
  <?php endforeach; ?>
  <?php if ((int)$o['discount']): ?><tr><td class="disc">خصم الفاتورة</td><td class="r disc">-<?= e(money((int)$o['discount'])) ?></td></tr><?php endif; ?>
  <?php if ((int)$o['delivery_fee']): ?><tr><td>التوصيل</td><td class="r"><?= e(money((int)$o['delivery_fee'])) ?></td></tr><?php endif; ?>
  <tr class="tot"><td>الإجمالي</td><td class="r"><?= e(money((int)$o['total'])) ?></td></tr>
  <?php foreach ($pays as $p): ?><tr><td class="sm"><?= e($pm[$p['method']] ?? $p['method']) ?></td><td class="r sm"><?= e(money((int)$p['amount'])) ?></td></tr><?php endforeach; ?>
  </table>
  <?php if ($t = setting('tax_reg')): ?><p class="c muted">رقم التسجيل الضريبي: <?= e($t) ?></p><?php endif; ?>
  <p class="c" style="margin:16px 0 0"><?= e((string)setting('receipt_footer')) ?></p>
  <div class="btns"><button onclick="print()">حفظ PDF / طباعة</button><a class="alt" href="<?= $base ?>">اطلب تاني</a></div>
<?php endif; ?>
</div></div></body></html>
