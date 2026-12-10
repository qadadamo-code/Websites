<?php
declare(strict_types=1);
require_once __DIR__ . '/_init.php';
require_perm('offers.manage');

$kinds = ['pct' => 'خصم نسبة %', 'amount' => 'خصم مبلغ ثابت', 'free_delivery' => 'توصيل مجاني (للموقع)'];
$scopes = ['all' => 'كل الأصناف', 'cat' => 'فئة معينة', 'product' => 'صنف معين'];

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $act = post('act');
    $id = (int)post('id');
    if ($act === 'save') {
        $d = fn($k) => preg_match('/^\d{4}-\d\d-\d\d$/', (string)post($k)) ? post($k) : null;
        $scope = array_key_exists(post('scope'), $scopes) ? post('scope') : 'all';
        $row = [
            'name_ar' => trim((string)post('name_ar')), 'name_en' => trim((string)post('name_en')), 'kind' => array_key_exists(post('kind'), $kinds) ? post('kind') : 'pct',
            'value' => (float)post('value'), 'scope' => $scope, 'target_id' => $scope === 'cat' ? (int)post('cat_id') : ($scope === 'product' ? (int)post('product_id') : null),
            'min_total' => to_cents(post('min_total')), 'code' => strtoupper(preg_replace('/[^A-Za-z0-9_-]/', '', (string)post('code'))) ?: null,
            'starts' => $d('starts'), 'ends' => $d('ends'), 'pos' => post('pos') ? 1 : 0, 'online' => post('online') ? 1 : 0, 'active' => post('active') ? 1 : 0,
            'max_uses' => max(0, (int)post('max_uses')), 'show_banner' => post('show_banner') ? 1 : 0,
        ];
        if ($row['name_ar'] === '') { flash('اكتب اسم العرض', 'err'); redirect('offers.php?id=' . $id); }
        if ($row['kind'] === 'pct' && ($row['value'] <= 0 || $row['value'] > 90)) { flash('النسبة لازم بين 1 و 90', 'err'); redirect('offers.php?id=' . $id); }
        if ($row['code'] && qv('SELECT id FROM offers WHERE code=? AND id<>?', [$row['code'], $id])) { flash('الكود ده مستخدم في عرض تاني', 'err'); redirect('offers.php?id=' . $id); }
        if ($id) update('offers', $id, $row); else { $row['created_at'] = now(); $id = insert('offers', $row); }
        audit('offer.save', 'offer', $id, $row);
        flash('اتحفظ العرض');
        redirect('offers.php');
    }
    if ($act === 'toggle') { q('UPDATE offers SET active=1-active WHERE id=?', [$id]); redirect('offers.php'); }
    if ($act === 'delete') { q('DELETE FROM offers WHERE id=?', [$id]); audit('offer.delete', 'offer', $id); flash('اتمسح العرض'); redirect('offers.php'); }
}

$cats = array_column(qall("SELECT id, name_ar FROM categories WHERE line<>'raw' ORDER BY sort"), 'name_ar', 'id');
$prods = array_column(qall("SELECT id, name_ar FROM products WHERE kind<>'raw' AND active=1 ORDER BY sort"), 'name_ar', 'id');

if (isset($_GET['id'])) {
    $id = (int)$_GET['id'];
    $o = $id ? q1('SELECT * FROM offers WHERE id=?', [$id]) : ['id' => 0, 'name_ar' => '', 'name_en' => '', 'kind' => 'pct', 'value' => 10, 'scope' => 'all', 'target_id' => null, 'min_total' => 0, 'code' => '', 'starts' => today(), 'ends' => '', 'pos' => 1, 'online' => 1, 'active' => 1, 'max_uses' => 0, 'show_banner' => 1];
    layout_head($id ? 'تعديل عرض' : 'عرض جديد', 'offers.php'); ?>
    <form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="save"><input type="hidden" name="id" value="<?= (int)$o['id'] ?>">
      <div class="row"><div><label>اسم العرض (بيظهر للزبون)</label><input name="name_ar" required value="<?= e($o['name_ar']) ?>" placeholder="خصم 15% على الكاچو"></div><div><label>بالإنجليزي</label><input name="name_en" dir="ltr" value="<?= e($o['name_en']) ?>"></div></div>
      <div class="row">
        <div><label>نوع العرض</label><select name="kind"><?= sel($kinds, $o['kind']) ?></select></div>
        <div><label>القيمة (نسبة % أو مبلغ ج.م)</label><input name="value" inputmode="decimal" value="<?= e($o['value']) ?>"></div>
        <div><label>على</label><select name="scope" id="scope"><?= sel($scopes, $o['scope']) ?></select></div>
        <div data-s="cat"><label>الفئة</label><select name="cat_id"><?= sel($cats, $o['target_id']) ?></select></div>
        <div data-s="product"><label>الصنف</label><select name="product_id"><?= sel($prods, $o['target_id']) ?></select></div>
      </div>
      <div class="row">
        <div><label>حد أدنى للطلب (ج.م)</label><input name="min_total" inputmode="decimal" value="<?= e((int)$o['min_total'] / 100) ?>"></div>
        <div><label>كوبون (اختياري)</label><input name="code" dir="ltr" value="<?= e($o['code']) ?>" placeholder="فاضي = يتطبق تلقائي"></div>
        <div><label>من</label><input type="date" name="starts" value="<?= e($o['starts']) ?>"></div>
        <div><label>لحد</label><input type="date" name="ends" value="<?= e($o['ends']) ?>"></div>
        <div><label>أقصى عدد استخدام</label><input name="max_uses" inputmode="numeric" value="<?= (int)$o['max_uses'] ?>"><div class="help">0 = مفتوح</div></div>
      </div>
      <div class="row">
        <label class="chk"><input type="checkbox" name="pos" value="1"<?= $o['pos'] ? ' checked' : '' ?>> على الكاشير</label>
        <label class="chk"><input type="checkbox" name="online" value="1"<?= $o['online'] ? ' checked' : '' ?>> على الموقع</label>
        <label class="chk"><input type="checkbox" name="show_banner" value="1"<?= $o['show_banner'] ? ' checked' : '' ?>> يظهر كبانر في الموقع</label>
        <label class="chk"><input type="checkbox" name="active" value="1"<?= $o['active'] ? ' checked' : '' ?>> مفعّل</label>
      </div>
      <div class="bar-actions"><button class="btn primary">حفظ</button><a class="btn" href="offers.php">رجوع</a></div>
    </form>
    <script>(function(){var s=document.getElementById('scope');function f(){document.querySelectorAll('[data-s]').forEach(function(d){d.style.display=d.dataset.s===s.value?'':'none'})}s.onchange=f;f()})()</script>
    <?php layout_foot(); exit;
}

$rows = qall('SELECT * FROM offers ORDER BY active DESC, id DESC');
$sales = qall("SELECT id, name_ar, price, sale_price, sale_from, sale_to FROM products WHERE sale_price>0 ORDER BY name_ar");
$tiers = qall("SELECT id, name_ar, unit, tiers FROM products WHERE tiers<>'[]' AND tiers<>'' ORDER BY name_ar");
layout_head('العروض والكوبونات', 'offers.php'); ?>
<div class="bar-actions"><a class="btn primary" href="?id=0">+ عرض أو كوبون جديد</a></div>
<div class="card tbl-wrap"><h3>عروض الطلب والكوبونات</h3>
<table class="t"><tr><th>العرض</th><th>النوع</th><th>على</th><th class="n">حد أدنى</th><th>كوبون</th><th>المدة</th><th>القنوات</th><th class="n">استخدام</th><th></th></tr>
<?php foreach ($rows as $o): $live = $o['active'] && (!$o['ends'] || $o['ends'] >= today()) && (!$o['starts'] || $o['starts'] <= today()); ?>
<tr style="<?= $o['active'] ? '' : 'opacity:.5' ?>"><td><b><?= e($o['name_ar']) ?></b> <?= $live ? '<span class="badge ok">شغال</span>' : '<span class="badge mute">متوقف</span>' ?></td>
<td><?= e($kinds[$o['kind']] ?? $o['kind']) ?><?= $o['kind'] === 'pct' ? ' ' . (float)$o['value'] . '%' : ($o['kind'] === 'amount' ? ' ' . money((int)round($o['value'] * 100)) : '') ?></td>
<td class="muted"><?= e($o['scope'] === 'all' ? 'الكل' : ($o['scope'] === 'cat' ? ($cats[$o['target_id']] ?? '—') : ($prods[$o['target_id']] ?? '—'))) ?></td>
<td class="n"><?= (int)$o['min_total'] ? money($o['min_total']) : '—' ?></td><td dir="ltr"><?= e($o['code'] ?: 'تلقائي') ?></td>
<td class="muted small"><?= e(($o['starts'] ?: '…') . ' ← ' . ($o['ends'] ?: 'مفتوح')) ?></td><td class="small"><?= $o['pos'] ? 'كاشير ' : '' ?><?= $o['online'] ? 'موقع' : '' ?></td>
<td class="n"><?= (int)$o['uses'] ?><?= (int)$o['max_uses'] ? '/' . (int)$o['max_uses'] : '' ?></td>
<td class="actions"><a class="btn sm" href="?id=<?= $o['id'] ?>">تعديل</a>
<form method="post"><?= csrf_field() ?><input type="hidden" name="act" value="toggle"><input type="hidden" name="id" value="<?= $o['id'] ?>"><button class="btn sm"><?= $o['active'] ? 'إيقاف' : 'تشغيل' ?></button></form>
<form method="post" data-confirm="تمسح العرض؟"><?= csrf_field() ?><input type="hidden" name="act" value="delete"><input type="hidden" name="id" value="<?= $o['id'] ?>"><button class="btn sm">حذف</button></form></td></tr>
<?php endforeach; if (!$rows): ?><tr><td colspan="9" class="muted">مفيش عروض لسه.</td></tr><?php endif; ?>
</table></div>
<div class="grid2">
<div class="card"><h3>أصناف عليها سعر مخفض</h3><p class="help">بتتظبط من صفحة الصنف أو من خانة «عرض» في جدول الأصناف.</p>
<table class="t"><?php foreach ($sales as $s): ?><tr><td><a href="products.php?tab=edit&id=<?= $s['id'] ?>"><?= e($s['name_ar']) ?></a></td><td class="n"><s class="muted"><?= money($s['price']) ?></s> <b><?= money($s['sale_price']) ?></b></td><td class="muted small"><?= e($s['sale_to'] ? 'لحد ' . $s['sale_to'] : 'مفتوح') ?></td></tr><?php endforeach; if (!$sales): ?><tr><td class="muted">مفيش</td></tr><?php endif; ?></table></div>
<div class="card"><h3>خصم الكميات</h3>
<table class="t"><?php foreach ($tiers as $t): ?><tr><td><a href="products.php?tab=edit&id=<?= $t['id'] ?>"><?= e($t['name_ar']) ?></a></td><td class="small"><?php foreach (json_decode($t['tiers'], true) ?: [] as $x) echo 'من ' . (float)$x['min'] . ($t['unit'] === 'kg' ? ' كجم' : ' قطعة') . ': ' . (float)$x['pct'] . '%<br>'; ?></td></tr><?php endforeach; if (!$tiers): ?><tr><td class="muted">مفيش</td></tr><?php endif; ?></table></div>
</div>
<?php layout_foot();
