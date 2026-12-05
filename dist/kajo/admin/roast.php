<?php
declare(strict_types=1);
require_once __DIR__ . '/_init.php';
require_perm('roast.manage');
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    try {
        $r = do_roast((int)post('in_id'), (float)post('in_qty'), (int)post('out_id'), (float)post('out_qty'), trim((string)post('level')), trim((string)post('note')), post('kind') === 'pack' ? 'pack' : 'roast');
        flash('اتسجل ' . $r['code'] . ' · الفاقد ' . $r['loss_pct'] . '% · تكلفة الكيلو بعد التحميص ' . money($r['unit_cost']));
        redirect('roast.php?done=' . $r['id']);
    } catch (Throwable $e) {
        flash($e->getMessage(), 'err');
        redirect('roast.php');
    }
}
$all = qall("SELECT p.id, p.name_ar, p.kind, p.unit FROM products p WHERE p.active=1 AND p.unit='kg' AND p.components IN ('[]','') ORDER BY p.kind DESC, p.sort");
$stock = stock_map();
$opt = function (bool $raw) use ($all, $stock) {
    $h = '<option value="">—</option>';
    foreach ($all as $p) if (($p['kind'] === 'raw') === $raw) $h .= '<option value="' . $p['id'] . '">' . e($p['name_ar']) . ' · متاح ' . e(qty_fmt($stock[(int)$p['id']] ?? 0, 'kg')) . '</option>';
    return $h;
};
$done = (int)($_GET['done'] ?? 0);
$list = qall('SELECT r.*, a.name_ar a, b.name_ar b, u.name uname FROM roasts r JOIN products a ON a.id=r.in_product_id JOIN products b ON b.id=r.out_product_id LEFT JOIN users u ON u.id=r.user_id ORDER BY r.id DESC LIMIT 60');
$avg = qall("SELECT a.name_ar, ROUND(AVG(r.loss_pct),1) l, COUNT(*) n FROM roasts r JOIN products a ON a.id=r.in_product_id WHERE r.kind='roast' GROUP BY r.in_product_id");
layout_head('التحميص والتعبئة', 'roast.php');
?>
<div class="grid2">
  <form method="post" class="card"><?= csrf_field() ?>
    <h3>أمر تحميص جديد</h3>
    <p class="help">وزّن البن الأخضر قبل التحميص، ووزّن الناتج بعد ما يبرد. النظام بيحسب الفاقد وتكلفة الكيلو الحقيقية، وبيعمل دفعة بتاريخ النهارده.</p>
    <div class="row"><div><label>النوع</label><select name="kind"><option value="roast">تحميص (خام ← محمص)</option><option value="pack">تعبئة / تحويل (صنف ← صنف)</option></select></div><div><label>درجة التحميص</label><select name="level"><option>فاتح</option><option selected>وسط</option><option>غامق</option><option value="">—</option></select></div></div>
    <div class="row"><div><label>الخامة الداخلة</label><select name="in_id" required><?= $opt(true) ?><optgroup label="أصناف"><?= str_replace('<option value="">—</option>', '', $opt(false)) ?></optgroup></select></div><div><label>الوزن قبل (كجم)</label><input name="in_qty" id="iq" inputmode="decimal" required></div></div>
    <div class="row"><div><label>الناتج</label><select name="out_id" required><?= $opt(false) ?></select></div><div><label>الوزن بعد (كجم)</label><input name="out_qty" id="oq" inputmode="decimal" required></div></div>
    <p class="help" id="lp"></p>
    <label>ملاحظة</label><input name="note" placeholder="ماكينة 1 · 12 دقيقة">
    <div class="bar-actions" style="margin-top:16px"><button class="btn primary">تسجيل</button></div>
  </form>
  <div class="card"><h3>متوسط الفاقد لكل خامة</h3>
    <?php if (!$avg): ?><p class="muted">لسه مفيش تحميص متسجل. المعتاد في البن من 15% لـ 20%.</p><?php else: ?>
    <table class="t"><tr><th>الخامة</th><th class="n">متوسط الفاقد</th><th class="n">عدد الدفعات</th></tr><?php foreach ($avg as $a) echo '<tr><td>' . e($a['name_ar']) . '</td><td class="n">' . e($a['l']) . '%</td><td class="n">' . (int)$a['n'] . '</td></tr>'; ?></table><?php endif; ?>
    <?php if ($done): ?><a class="btn honey wide" href="labels.php?roast=<?= $done ?>">اطبع ليبلات الدفعة دي</a><?php endif; ?>
  </div>
</div>
<div class="card tbl-wrap"><h3>آخر الدفعات</h3><table class="t"><tr><th>الكود</th><th>الوقت</th><th>من</th><th>إلى</th><th class="n">الفاقد</th><th class="n">تكلفة الكيلو</th><th>الدرجة</th><th>بواسطة</th><th></th></tr>
<?php foreach ($list as $r): ?><tr><td dir="ltr" style="text-align:start"><?= e($r['code']) ?></td><td class="muted small"><?= e(substr($r['at'], 0, 16)) ?></td><td><?= e($r['a']) ?> · <?= e(qty_fmt((float)$r['in_qty'], 'kg')) ?></td><td><?= e($r['b']) ?> · <?= e(qty_fmt((float)$r['out_qty'], 'kg')) ?></td><td class="n"><?= e($r['loss_pct']) ?>%</td><td class="n"><?= money($r['unit_cost']) ?></td><td><?= e($r['level']) ?></td><td class="muted"><?= e($r['uname']) ?></td><td><a class="btn sm" href="labels.php?roast=<?= $r['id'] ?>">ليبلات</a></td></tr><?php endforeach; ?>
</table></div>
<script>
function lp(){var a=parseFloat(document.getElementById('iq').value),b=parseFloat(document.getElementById('oq').value);document.getElementById('lp').textContent=a>0&&b>0?('الفاقد: '+((1-b/a)*100).toFixed(1)+'%'):''}
document.getElementById('iq').oninput=lp;document.getElementById('oq').oninput=lp;
</script>
<?php layout_foot();
