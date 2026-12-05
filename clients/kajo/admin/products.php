<?php
declare(strict_types=1);
require_once __DIR__ . '/_init.php';
require_perm('products.edit');

$tab = $_GET['tab'] ?? 'list';
$lines = ['coffee' => 'بن (شريط بني)', 'nuts' => 'كاچو ومكسرات (شريط زيتوني)', 'honey' => 'عسل (شريط عسلي)', 'gifts' => 'هدايا', 'raw' => 'خامات (مش للبيع)'];

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $act = post('act');
    if ($act === 'cat_save') {
        $id = (int)post('id');
        $row = ['name_ar' => trim((string)post('name_ar')), 'name_en' => trim((string)post('name_en')), 'line' => array_key_exists(post('line'), $lines) ? post('line') : 'coffee',
            'sort' => (int)post('sort'), 'pos' => post('pos') ? 1 : 0, 'online' => post('online') ? 1 : 0, 'active' => post('active', '1') ? 1 : 0];
        if ($row['name_ar'] === '') { flash('اكتب اسم الفئة', 'err'); redirect('products.php?tab=cats'); }
        if ($id) update('categories', $id, $row); else $id = insert('categories', $row);
        audit('category.save', 'category', $id, $row);
        flash('اتحفظت الفئة');
        redirect('products.php?tab=cats');
    }
    if ($act === 'save') {
        $id = (int)post('id');
        $unit = post('unit') === 'pc' ? 'pc' : 'kg';
        $presets = array_values(array_filter(array_map('intval', preg_split('/[\s,،]+/', (string)post('presets'))), fn($g) => $g > 0));
        $comps = [];
        foreach ((array)($_POST['comp_id'] ?? []) as $i => $cid) {
            $cq = (float)($_POST['comp_qty'][$i] ?? 0);
            if ((int)$cid && $cq > 0) $comps[] = ['id' => (int)$cid, 'qty' => $cq];
        }
        $row = [
            'cat_id' => (int)post('cat_id') ?: null, 'kind' => post('kind') === 'raw' ? 'raw' : 'product',
            'name_ar' => trim((string)post('name_ar')), 'name_en' => trim((string)post('name_en')), 'desc_ar' => trim((string)post('desc_ar')), 'desc_en' => trim((string)post('desc_en')),
            'sku' => trim((string)post('sku')) ?: null, 'barcode' => preg_replace('/\s+/', '', (string)post('barcode')) ?: null, 'plu' => preg_replace('/\D/', '', (string)post('plu')) ?: null,
            'unit' => $unit, 'price' => to_cents(post('price')), 'cost' => to_cents(post('cost')), 'origin' => trim((string)post('origin')), 'roast' => trim((string)post('roast')),
            'presets' => json_encode($unit === 'kg' ? ($presets ?: [100, 250, 500, 1000]) : []), 'components' => json_encode($comps),
            'track' => post('track') ? 1 : 0, 'reorder' => (float)post('reorder'), 'shelf_days' => (int)post('shelf_days'),
            'pos' => post('pos') ? 1 : 0, 'online' => post('online') ? 1 : 0, 'featured' => post('featured') ? 1 : 0, 'sort' => (int)post('sort'), 'active' => post('active') ? 1 : 0, 'updated_at' => now(),
        ];
        if ($row['plu'] !== null) $row['plu'] = str_pad(substr($row['plu'], -5), 5, '0', STR_PAD_LEFT);
        if ($row['name_ar'] === '') { flash('اكتب اسم الصنف', 'err'); redirect('products.php?tab=edit&id=' . $id); }
        foreach (['barcode' => 'الباركود', 'plu' => 'كود الميزان (PLU)'] as $f => $lbl) {
            if ($row[$f] && qv("SELECT id FROM products WHERE $f=? AND id<>?", [$row[$f], $id])) { flash("$lbl ده مستخدم لصنف تاني", 'err'); redirect('products.php?tab=edit&id=' . $id); }
        }
        if (!empty($_FILES['image']['tmp_name']) && is_uploaded_file($_FILES['image']['tmp_name'])) {
            $info = @getimagesize($_FILES['image']['tmp_name']);
            $ext = [IMAGETYPE_JPEG => 'jpg', IMAGETYPE_PNG => 'png', IMAGETYPE_WEBP => 'webp'][$info[2] ?? 0] ?? null;
            if ($ext && $_FILES['image']['size'] < 4 * 1024 * 1024) {
                $dir = KJ_ROOT . '/uploads/products';
                if (!is_dir($dir)) @mkdir($dir, 0775, true);
                $name = 'p' . ($id ?: 'n') . '-' . bin2hex(random_bytes(4)) . '.' . $ext;
                if (move_uploaded_file($_FILES['image']['tmp_name'], "$dir/$name")) $row['image'] = 'uploads/products/' . $name;
            } else flash('الصورة لازم JPG أو PNG أو WEBP وأقل من 4 ميجا', 'warn');
        }
        $old = $id ? product($id) : null;
        if ($id) update('products', $id, $row); else { $row['created_at'] = now(); $id = insert('products', $row); }
        audit($old ? 'product.update' : 'product.create', 'product', $id, $old && $old['price'] != $row['price'] ? ['price_from' => $old['price'], 'price_to' => $row['price']] : null);
        $open = (float)post('opening_qty');
        if (!$old && $open > 0) stock_in($id, $open, $row['cost'], 'opening', ['note' => 'رصيد أول المدة']);
        flash('اتحفظ الصنف');
        redirect('products.php' . ($row['cat_id'] ? '?cat=' . $row['cat_id'] : ''));
    }
}

$cats = qall('SELECT * FROM categories ORDER BY sort, id');
$catOpts = ['' => '—'] + array_column($cats, 'name_ar', 'id');

if ($tab === 'edit') {
    $id = (int)($_GET['id'] ?? 0);
    $p = $id ? product($id) : ['id' => 0, 'cat_id' => $_GET['cat'] ?? '', 'kind' => 'product', 'name_ar' => '', 'name_en' => '', 'desc_ar' => '', 'desc_en' => '', 'sku' => '', 'barcode' => '', 'plu' => '', 'unit' => 'kg',
        'price' => 0, 'cost' => 0, 'origin' => '', 'roast' => '', 'presets' => '[100,250,500,1000]', 'components' => '[]', 'track' => 1, 'reorder' => 5, 'shelf_days' => 30, 'pos' => 1, 'online' => 1, 'featured' => 0, 'sort' => 0, 'active' => 1, 'image' => ''];
    if (!$p) redirect('products.php');
    $comps = json_decode($p['components'] ?: '[]', true) ?: [];
    $allP = qall("SELECT id, name_ar, unit FROM products WHERE active=1 AND id<>? ORDER BY sort", [$id]);
    layout_head($id ? 'تعديل: ' . $p['name_ar'] : 'صنف جديد', 'products.php');
    ?>
    <form method="post" enctype="multipart/form-data" class="card">
      <?= csrf_field() ?><input type="hidden" name="act" value="save"><input type="hidden" name="id" value="<?= (int)$p['id'] ?>">
      <div class="row">
        <div><label>الاسم بالعربي</label><input name="name_ar" required value="<?= e($p['name_ar']) ?>"></div>
        <div><label>الاسم بالإنجليزي</label><input name="name_en" dir="ltr" value="<?= e($p['name_en']) ?>"></div>
        <div><label>الفئة</label><select name="cat_id"><?= sel($catOpts, $p['cat_id']) ?></select></div>
      </div>
      <div class="row">
        <div><label>طريقة البيع</label><select name="unit"><?= sel(['kg' => 'بالوزن (السعر للكيلو)', 'pc' => 'بالقطعة'], $p['unit']) ?></select></div>
        <div><label>سعر البيع (ج.م)</label><input name="price" inputmode="decimal" value="<?= e((int)$p['price'] / 100) ?>"></div>
        <div><label>التكلفة (ج.م) <span class="help">بتتحدث لوحدها مع الاستلام والتحميص</span></label><input name="cost" inputmode="decimal" value="<?= e((int)$p['cost'] / 100) ?>"></div>
        <div><label>النوع</label><select name="kind"><?= sel(['product' => 'صنف للبيع', 'raw' => 'خامة (بن أخضر، كاچو خام، علب…)'], $p['kind']) ?></select></div>
      </div>
      <div class="row">
        <div><label>باركود (للأصناف بالقطعة)</label><input name="barcode" dir="ltr" value="<?= e($p['barcode']) ?>"></div>
        <div><label>كود الميزان PLU (5 أرقام)</label><input name="plu" dir="ltr" inputmode="numeric" value="<?= e($p['plu']) ?>"><div class="help">الميزان بيطبع ليبل فيه الكود ده + الوزن، والكاشير بيقراه لوحده.</div></div>
        <div><label>SKU</label><input name="sku" dir="ltr" value="<?= e($p['sku']) ?>"></div>
      </div>
      <div class="row">
        <div><label>المصدر</label><input name="origin" value="<?= e($p['origin']) ?>" placeholder="البرازيل"></div>
        <div><label>درجة التحميص</label><input name="roast" value="<?= e($p['roast']) ?>" placeholder="وسط"></div>
        <div><label>أوزان سريعة (جرام)</label><input name="presets" dir="ltr" value="<?= e(implode(', ', json_decode($p['presets'] ?: '[]', true) ?: [])) ?>"></div>
        <div><label>الصلاحية (يوم من التحميص/التعبئة)</label><input name="shelf_days" inputmode="numeric" value="<?= (int)$p['shelf_days'] ?>"></div>
      </div>
      <div class="row">
        <div><label>الوصف بالعربي (للموقع)</label><textarea name="desc_ar"><?= e($p['desc_ar']) ?></textarea></div>
        <div><label>الوصف بالإنجليزي</label><textarea name="desc_en" dir="ltr"><?= e($p['desc_en']) ?></textarea></div>
      </div>
      <div class="row">
        <div><label>حد إعادة الطلب (<?= $p['unit'] === 'kg' ? 'كجم' : 'قطعة' ?>)</label><input name="reorder" inputmode="decimal" value="<?= e($p['reorder']) ?>"></div>
        <div><label>الترتيب</label><input name="sort" inputmode="numeric" value="<?= (int)$p['sort'] ?>"></div>
        <div><label>صورة (للموقع)</label><input type="file" name="image" accept="image/jpeg,image/png,image/webp"><?php if ($p['image']): ?><div class="help">الحالية: <a href="../<?= e($p['image']) ?>" target="_blank">عرض</a></div><?php endif; ?></div>
        <?php if (!$p['id']): ?><div><label>رصيد أول المدة</label><input name="opening_qty" inputmode="decimal" placeholder="0"></div><?php endif; ?>
      </div>
      <h3 style="margin-top:22px">علبة / باكدچ مكوّن من أصناف (اختياري)</h3>
      <p class="help">لو الصنف ده علبة هدايا مثلًا، اختار مكوناتها. البيع هيخصم المكونات من المخزون بدل العلبة.</p>
      <div id="comps">
        <?php foreach (array_merge($comps, [['id' => 0, 'qty' => '']]) as $c): ?>
        <div class="row comp"><div><select name="comp_id[]"><option value="">—</option><?php foreach ($allP as $ap): ?><option value="<?= $ap['id'] ?>"<?= (int)$c['id'] === (int)$ap['id'] ? ' selected' : '' ?>><?= e($ap['name_ar']) ?> (<?= $ap['unit'] === 'kg' ? 'كجم' : 'قطعة' ?>)</option><?php endforeach; ?></select></div><div><input name="comp_qty[]" inputmode="decimal" placeholder="الكمية (0.25 = ربع كيلو)" value="<?= e($c['qty']) ?>"></div></div>
        <?php endforeach; ?>
      </div>
      <button type="button" class="btn sm" onclick="var r=document.querySelector('#comps .comp:last-child').cloneNode(true);r.querySelectorAll('select,input').forEach(function(x){x.value=''});document.getElementById('comps').appendChild(r)">+ مكوّن</button>
      <div class="row" style="margin-top:18px">
        <label class="chk"><input type="checkbox" name="track" value="1"<?= $p['track'] ? ' checked' : '' ?>> متابعة المخزون</label>
        <label class="chk"><input type="checkbox" name="pos" value="1"<?= $p['pos'] ? ' checked' : '' ?>> يظهر على الكاشير</label>
        <label class="chk"><input type="checkbox" name="online" value="1"<?= $p['online'] ? ' checked' : '' ?>> يظهر على الموقع</label>
        <label class="chk"><input type="checkbox" name="featured" value="1"<?= $p['featured'] ? ' checked' : '' ?>> مميز على الموقع</label>
        <label class="chk"><input type="checkbox" name="active" value="1"<?= $p['active'] ? ' checked' : '' ?>> مفعّل</label>
      </div>
      <div class="bar-actions" style="margin-top:20px"><button class="btn primary">حفظ</button><a class="btn" href="products.php">رجوع</a></div>
    </form>
    <?php layout_foot(); exit;
}

if ($tab === 'cats') {
    layout_head('الفئات', 'products.php');
    echo '<div class="tabs-h"><a href="products.php">الأصناف</a><a class="on" href="?tab=cats">الفئات</a></div>';
    echo '<div class="card"><p class="help">الكاشير بيعرض كل الفئات مرة وحدة من غير سكرول. خليها قليلة وواضحة.</p><div class="tbl-wrap"><table class="t"><tr><th>الفئة</th><th>English</th><th>الخط</th><th class="n">ترتيب</th><th>كاشير</th><th>موقع</th><th>مفعلة</th><th></th></tr>';
    foreach (array_merge($cats, [['id' => 0, 'name_ar' => '', 'name_en' => '', 'line' => 'coffee', 'sort' => count($cats) + 1, 'pos' => 1, 'online' => 1, 'active' => 1]]) as $c) {
        echo '<tr><form method="post">' . csrf_field() . '<input type="hidden" name="act" value="cat_save"><input type="hidden" name="id" value="' . (int)$c['id'] . '">';
        echo '<td><input name="name_ar" value="' . e($c['name_ar']) . '" placeholder="' . ($c['id'] ? '' : 'فئة جديدة') . '"></td><td><input name="name_en" dir="ltr" value="' . e($c['name_en']) . '"></td><td><select name="line">' . sel($lines, $c['line']) . '</select></td>';
        echo '<td><input name="sort" style="width:70px" value="' . (int)$c['sort'] . '"></td>';
        foreach (['pos', 'online', 'active'] as $f) echo '<td><input type="checkbox" name="' . $f . '" value="1"' . ($c[$f] ? ' checked' : '') . '></td>';
        echo '<td><button class="btn sm primary">' . ($c['id'] ? 'حفظ' : 'إضافة') . '</button></td></form></tr>';
    }
    echo '</table></div></div>';
    layout_foot();
    exit;
}

$catF = (int)($_GET['cat'] ?? 0);
$qs = trim((string)($_GET['q'] ?? ''));
$where = '1=1';
$args = [];
if ($catF) { $where .= ' AND p.cat_id=?'; $args[] = $catF; }
if ($qs !== '') { $where .= ' AND (p.name_ar LIKE ? OR p.name_en LIKE ? OR p.barcode=? OR p.plu=?)'; array_push($args, "%$qs%", "%$qs%", $qs, $qs); }
$rows = qall("SELECT p.*, c.name_ar cat, c.line FROM products p LEFT JOIN categories c ON c.id=p.cat_id WHERE $where ORDER BY c.sort, p.sort, p.id", $args);
$stock = stock_map();
layout_head('الأصناف والأسعار', 'products.php');
?>
<div class="tabs-h"><a class="on" href="products.php">الأصناف</a><a href="?tab=cats">الفئات</a></div>
<div class="bar-actions">
  <form method="get" class="row grow" style="flex:3"><select name="cat" onchange="this.form.submit()"><?= sel([0 => 'كل الفئات'] + array_column($cats, 'name_ar', 'id'), $catF) ?></select><input name="q" placeholder="بحث بالاسم أو الباركود" value="<?= e($qs) ?>"></form>
  <a class="btn primary" href="?tab=edit<?= $catF ? '&cat=' . $catF : '' ?>">+ صنف جديد</a>
</div>
<div class="card tbl-wrap"><table class="t">
  <tr><th>الصنف</th><th>الفئة</th><th>البيع</th><th class="n">السعر</th><th class="n">التكلفة</th><th class="n">الهامش</th><th class="n">المخزون</th><th>باركود / PLU</th><th></th></tr>
  <?php foreach ($rows as $p): $s = $stock[(int)$p['id']] ?? 0; $m = (int)$p['price'] ? round(((int)$p['price'] - (int)$p['cost']) / (int)$p['price'] * 100) : null; ?>
  <tr style="<?= $p['active'] ? '' : 'opacity:.5' ?>">
    <td><span class="line-dot line-<?= e($p['line'] ?? 'raw') ?>"></span><b><?= e($p['name_ar']) ?></b><?= $p['kind'] === 'raw' ? ' <span class="badge">خامة</span>' : '' ?><?= (json_decode($p['components'] ?: '[]', true)) ? ' <span class="badge info">علبة</span>' : '' ?><?= !$p['online'] && $p['kind'] !== 'raw' ? ' <span class="badge mute">مش على الموقع</span>' : '' ?></td>
    <td class="muted"><?= e($p['cat']) ?></td><td><?= $p['unit'] === 'kg' ? 'بالوزن' : 'بالقطعة' ?></td>
    <td class="n"><?= $p['kind'] === 'raw' ? '—' : money($p['price']) . ($p['unit'] === 'kg' ? '<span class="muted small">/كجم</span>' : '') ?></td>
    <td class="n muted"><?= money($p['cost']) ?></td><td class="n"><?= $m === null || $p['kind'] === 'raw' ? '—' : $m . '%' ?></td>
    <td class="n <?= $p['track'] && $s <= (float)$p['reorder'] ? 'neg' : '' ?>"><?= $p['track'] ? e(qty_fmt($s, $p['unit'])) : '—' ?></td>
    <td class="muted small" dir="ltr"><?= e($p['barcode'] ?: ($p['plu'] ? 'PLU ' . $p['plu'] : '')) ?></td>
    <td><a class="btn sm" href="?tab=edit&id=<?= $p['id'] ?>">تعديل</a></td>
  </tr>
  <?php endforeach; ?>
</table></div>
<?php layout_foot();
