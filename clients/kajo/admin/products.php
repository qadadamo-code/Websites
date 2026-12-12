<?php
declare(strict_types=1);
require_once __DIR__ . '/_init.php';
require_perm('products.edit');

$tab = $_GET['tab'] ?? 'list';
$lines = ['coffee' => 'بن (شريط بني)', 'nuts' => 'كاچو ومكسرات (شريط زيتوني)', 'honey' => 'عسل (شريط عسلي)', 'gifts' => 'هدايا', 'raw' => 'خامات (مش للبيع)'];

// Export products for an external label scale (Rongta RLS etc.): one row per active product that has a PLU.
if (($_GET['export'] ?? '') === 'scale') {
    $pf = (array)(setting('scale_prefixes') ?: ['21']); $flag = in_array('21', $pf, true) ? '21' : (string)($pf[0] ?? '21');
    $fmt = setting('scale_mode') === 'price' ? 'FF CCCCC PPPPP C (EAN-13, price in EGP)' : 'FF CCCCC WWWWW C (EAN-13, weight in grams)';
    $rows = qall("SELECT p.*, c.name_ar cat FROM products p LEFT JOIN categories c ON c.id=p.cat_id WHERE p.kind<>'raw' AND p.active=1 AND p.plu IS NOT NULL AND p.plu<>'' ORDER BY p.plu");
    audit('product.scale_export', 'product', null, ['count' => count($rows)]);
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="kajo-scale-plu-' . date('Ymd') . '.csv"');
    $o = fopen('php://output', 'w'); fwrite($o, "\xEF\xBB\xBF");
    fputcsv($o, ['PLU No', 'Item Code', 'Name (AR)', 'Name (EN)', 'Unit Price (EGP)', 'Price Unit', 'Weigh Type', 'Shelf Life (days)', 'Barcode Flag', 'Barcode Format', 'Category']);
    foreach ($rows as $r) {
        $pr = (int)$r['sale_price'] > 0 && (int)$r['sale_price'] < (int)$r['price'] ? (int)$r['sale_price'] : (int)$r['price'];
        $kg = $r['unit'] === 'kg';
        fputcsv($o, [(int)$r['plu'], str_pad((string)$r['plu'], 5, '0', STR_PAD_LEFT), $r['name_ar'], $r['name_en'], number_format($pr / 100, 2, '.', ''),
            $kg ? 'per kg' : 'per piece', $kg ? 'Weight' : 'Count', (int)$r['shelf_days'], $flag, $fmt, $r['cat']]);
    }
    fclose($o); exit;
}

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
    if ($act === 'quick') {
        $id = (int)post('id'); $p = product($id);
        if ($p) {
            $np = to_cents(post('price')); $ns = to_cents(post('sale_price'));
            update('products', $id, ['price' => $np, 'sale_price' => $ns < $np ? $ns : 0, 'updated_at' => now()]);
            audit('product.price', 'product', $id, ['from' => $p['price'], 'to' => $np, 'sale' => $ns]);
            flash('اتعدل سعر ' . $p['name_ar']);
        }
        redirect('products.php' . (post('cat') ? '?cat=' . (int)post('cat') : ''));
    }
    if ($act === 'bulk') {
        $pct = (float)post('pct'); $cat = (int)post('cat_id');
        if ($pct == 0 || abs($pct) > 80) { flash('اكتب نسبة بين -80 و 80', 'err'); redirect('products.php'); }
        $rows = qall("SELECT id, price FROM products WHERE kind<>'raw'" . ($cat ? ' AND cat_id=' . $cat : ''));
        foreach ($rows as $r) {
            $np = (int)(round((int)$r['price'] * (1 + $pct / 100) / 500) * 500); // round to nearest 5 EGP
            update('products', (int)$r['id'], ['price' => $np, 'updated_at' => now()]);
        }
        audit('product.bulk_price', 'category', $cat ?: null, ['pct' => $pct, 'count' => count($rows)]);
        flash('اتعدلت أسعار ' . count($rows) . ' صنف بنسبة ' . $pct . '% (مقرّبة لأقرب 5 ج.م)');
        redirect('products.php' . ($cat ? '?cat=' . $cat : ''));
    }
    if ($act === 'duplicate') {
        $p = product((int)post('id'));
        if ($p) {
            unset($p['id']);
            $p['name_ar'] .= ' (نسخة)'; $p['barcode'] = null; $p['plu'] = null; $p['created_at'] = $p['updated_at'] = now(); $p['active'] = 0;
            $nid = insert('products', $p);
            audit('product.duplicate', 'product', $nid);
            flash('اتعملت نسخة (متوقفة لحد ما تعدلها وتفعلها)');
            redirect('products.php?tab=edit&id=' . $nid);
        }
        redirect('products.php');
    }
    if ($act === 'delete') {
        $id = (int)post('id'); $p = product($id);
        if ($p) {
            $used = qv('SELECT 1 FROM order_lines WHERE product_id=? LIMIT 1', [$id]) || qv("SELECT 1 FROM stock_moves WHERE product_id=? AND type<>'opening' LIMIT 1", [$id]);
            if ($used) { update('products', $id, ['active' => 0, 'pos' => 0, 'online' => 0, 'updated_at' => now()]); flash('الصنف له حركات، فاتقفل وأتخفى بدل ما يتمسح (عشان التقارير)'); }
            else { q('DELETE FROM stock_moves WHERE product_id=?', [$id]); q('DELETE FROM lots WHERE product_id=?', [$id]); q('DELETE FROM products WHERE id=?', [$id]); flash('اتمسح الصنف'); }
            audit('product.delete', 'product', $id, ['name' => $p['name_ar'], 'soft' => (bool)$used]);
        }
        redirect('products.php');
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
            'sale_price' => to_cents(post('sale_price')), 'sale_from' => preg_match('/^\d{4}-\d\d-\d\d$/', (string)post('sale_from')) ? post('sale_from') : null,
            'sale_to' => preg_match('/^\d{4}-\d\d-\d\d$/', (string)post('sale_to')) ? post('sale_to') : null,
            'badge' => mb_substr(trim((string)post('badge')), 0, 20), 'note_hint' => mb_substr(trim((string)post('note_hint')), 0, 80),
            'avail' => in_array(post('avail'), ['', 'always', 'hide', 'show', 'allow'], true) ? post('avail') : '', 'blendable' => post('blendable') ? 1 : 0,
            'video' => preg_match('~^(https://|uploads/)[^\s"<>]{3,300}$~', trim((string)post('video'))) ? trim((string)post('video')) : '',
        ];
        $tiers = [];
        foreach ((array)($_POST['tier_min'] ?? []) as $i => $tm) {
            $tp = (float)($_POST['tier_pct'][$i] ?? 0);
            if ((float)$tm > 0 && $tp > 0) $tiers[] = ['min' => (float)$tm, 'pct' => min(90, $tp)];
        }
        usort($tiers, fn($a, $b) => $a['min'] <=> $b['min']);
        $row['tiers'] = json_encode($tiers);
        $opts = [];
        foreach ((array)($_POST['opt_name'] ?? []) as $i => $on) {
            $ch = array_values(array_filter(array_map('trim', preg_split('/[,،\n]+/', (string)($_POST['opt_choices'][$i] ?? '')))));
            if (trim((string)$on) !== '' && $ch) $opts[] = ['name' => trim((string)$on), 'choices' => $ch];
        }
        $row['options'] = json_encode($opts, JSON_UNESCAPED_UNICODE);
        if ($row['sale_price'] >= $row['price']) $row['sale_price'] = 0;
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
        'price' => 0, 'cost' => 0, 'origin' => '', 'roast' => '', 'presets' => '[100,250,500,1000]', 'components' => '[]', 'track' => 1, 'reorder' => 5, 'shelf_days' => 30, 'pos' => 1, 'online' => 1, 'featured' => 0, 'sort' => 0, 'active' => 1, 'image' => '', 'sale_price' => 0, 'sale_from' => '', 'sale_to' => '', 'tiers' => '[]', 'options' => '[]', 'badge' => '', 'note_hint' => '', 'avail' => '', 'video' => '', 'blendable' => 0];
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
      <h3 style="margin-top:22px">التوفر والفيديو والخلطات</h3>
      <div class="row">
        <div><label>لما الكمية تخلص</label><select name="avail"><?= sel(['' => 'حسب إعداد المحل العام', 'show' => 'يفضل ظاهر ويتكتب «خلصان»', 'hide' => 'يختفي من الموقع والكاشير', 'allow' => 'يتباع عادي حتى لو الرصيد صفر', 'always' => 'متاح دايمًا (مايتابعش المخزون)'], $p['avail'] ?? '') ?></select><div class="help">الإعداد العام في <a href="settings.php#stock">الإعدادات ← التوفر</a>.</div></div>
        <div><label>فيديو قصير للصنف (رابط mp4 أو من صفحة الفيديو)</label><input name="video" dir="ltr" value="<?= e($p['video'] ?? '') ?>" placeholder="uploads/media/....mp4"></div>
        <div><label class="chk" style="margin-top:38px"><input type="checkbox" name="blendable" value="1"<?= !empty($p['blendable']) ? ' checked' : '' ?>> يدخل في خلطات البن (وصفات الزبائن)</label></div>
      </div>
      <h3 style="margin-top:22px">العروض والسعر المخفض</h3>
      <div class="row">
        <div><label>السعر بعد الخصم (ج.م) <span class="help">فاضي = مفيش عرض</span></label><input name="sale_price" inputmode="decimal" value="<?= (int)$p['sale_price'] ? e((int)$p['sale_price'] / 100) : '' ?>"></div>
        <div><label>العرض من</label><input type="date" name="sale_from" value="<?= e($p['sale_from'] ?? '') ?>"></div>
        <div><label>العرض لحد</label><input type="date" name="sale_to" value="<?= e($p['sale_to'] ?? '') ?>"></div>
        <div><label>شارة على الصنف</label><input name="badge" maxlength="20" placeholder="عرض / جديد / الأكثر طلبًا" value="<?= e($p['badge']) ?>"></div>
      </div>
      <h3 style="margin-top:18px">خصم الكميات</h3>
      <p class="help">مثال: من 2 <?= $p['unit'] === 'kg' ? 'كيلو' : 'قطعة' ?> خصم 5%، ومن 5 خصم 10%. بيتطبق لوحده على الكاشير والميزان والموقع.</p>
      <?php $tiers = json_decode($p['tiers'] ?: '[]', true) ?: []; foreach (array_merge($tiers, [['min' => '', 'pct' => ''], ['min' => '', 'pct' => '']]) as $t): ?>
      <div class="row"><div><input name="tier_min[]" inputmode="decimal" placeholder="من كمية (<?= $p['unit'] === 'kg' ? 'كجم' : 'قطعة' ?>)" value="<?= e($t['min']) ?>"></div><div><input name="tier_pct[]" inputmode="decimal" placeholder="نسبة الخصم %" value="<?= e($t['pct']) ?>"></div></div>
      <?php endforeach; ?>
      <h3 style="margin-top:18px">اختيارات وملاحظات للزبون</h3>
      <p class="help">مثلًا «الطحن»: حبوب كاملة، إسبريسو، تركي. بتظهر للزبون على الموقع وللكاشير، وتتطبع على الفاتورة والستيكر.</p>
      <?php $opts = json_decode($p['options'] ?: '[]', true) ?: []; foreach (array_merge($opts, [['name' => '', 'choices' => []]]) as $o): ?>
      <div class="row"><div style="flex:.6"><input name="opt_name[]" placeholder="اسم الاختيار (الطحن)" value="<?= e($o['name']) ?>"></div><div><input name="opt_choices[]" placeholder="الاختيارات مفصولة بفاصلة" value="<?= e(implode('، ', $o['choices'])) ?>"></div></div>
      <?php endforeach; ?>
      <div class="row"><div><label>تلميح خانة الملاحظات</label><input name="note_hint" maxlength="80" placeholder="مثلًا: تغليف هدية، طحن متوسط" value="<?= e($p['note_hint']) ?>"></div></div>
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
    <?php if ($p['id']): ?>
    <div class="bar-actions">
      <form method="post"><?= csrf_field() ?><input type="hidden" name="act" value="duplicate"><input type="hidden" name="id" value="<?= (int)$p['id'] ?>"><button class="btn">نسخ الصنف</button></form>
      <form method="post" onsubmit="return confirm('متأكد؟ لو الصنف له مبيعات هيتقفل ويتخفى بس.')"><?= csrf_field() ?><input type="hidden" name="act" value="delete"><input type="hidden" name="id" value="<?= (int)$p['id'] ?>"><button class="btn danger">حذف الصنف</button></form>
    </div>
    <?php endif; ?>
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
  <a class="btn" href="?export=scale" title="ملف الأصناف بأكواد PLU وأسعارها لبرنامج الميزان (Rongta وغيره)">تصدير للميزان</a>
  <a class="btn primary" href="?tab=edit<?= $catF ? '&cat=' . $catF : '' ?>">+ صنف جديد</a>
</div>
<details class="card"><summary><b>تعديل أسعار جماعي</b> <span class="muted small">(زيادة أو تخفيض بنسبة لفئة كاملة)</span></summary>
  <form method="post" class="row" style="margin-top:12px" onsubmit="return confirm('هتتغير أسعار كل أصناف الفئة. متأكد؟')"><?= csrf_field() ?><input type="hidden" name="act" value="bulk">
    <div><label>الفئة</label><select name="cat_id"><?= sel([0 => 'كل الأصناف'] + array_column($cats, 'name_ar', 'id'), $catF) ?></select></div>
    <div><label>النسبة % (سالب = تخفيض)</label><input name="pct" inputmode="decimal" placeholder="10 أو -5"></div>
    <div style="align-self:end"><button class="btn primary">تطبيق</button></div></form>
</details>
<div class="card tbl-wrap"><table class="t">
  <tr><th>الصنف</th><th>الفئة</th><th>البيع</th><th class="n">السعر</th><th class="n">التكلفة</th><th class="n">الهامش</th><th class="n">المخزون</th><th>باركود / PLU</th><th></th></tr>
  <?php foreach ($rows as $p): $s = $stock[(int)$p['id']] ?? 0; $m = (int)$p['price'] ? round(((int)$p['price'] - (int)$p['cost']) / (int)$p['price'] * 100) : null; ?>
  <tr style="<?= $p['active'] ? '' : 'opacity:.5' ?>">
    <td><?php if ($p['image']): ?><img class="thumb" src="../<?= e($p['image']) ?>" alt=""><?php endif; ?><span class="line-dot line-<?= e($p['line'] ?? 'raw') ?>"></span><b><?= e($p['name_ar']) ?></b><?= sale_active($p) ? ' <span class="badge ok">عرض ' . money($p['sale_price']) . '</span>' : '' ?><?= (json_decode($p['tiers'] ?: '[]', true)) ? ' <span class="badge info">خصم كميات</span>' : '' ?><?= $p['kind'] === 'raw' ? ' <span class="badge">خامة</span>' : '' ?><?= (json_decode($p['components'] ?: '[]', true)) ? ' <span class="badge info">علبة</span>' : '' ?><?= !$p['online'] && $p['kind'] !== 'raw' ? ' <span class="badge mute">مش على الموقع</span>' : '' ?></td>
    <td class="muted"><?= e($p['cat']) ?></td><td><?= $p['unit'] === 'kg' ? 'بالوزن' : 'بالقطعة' ?></td>
    <td class="n"><?php if ($p['kind'] === 'raw'): ?>—<?php else: ?><form method="post" class="qp"><?= csrf_field() ?><input type="hidden" name="act" value="quick"><input type="hidden" name="id" value="<?= (int)$p['id'] ?>"><input type="hidden" name="cat" value="<?= $catF ?>"><input name="price" title="السعر" value="<?= e((int)$p['price'] / 100) ?>"><input name="sale_price" title="سعر العرض" placeholder="عرض" value="<?= (int)$p['sale_price'] ? e((int)$p['sale_price'] / 100) : '' ?>"><button class="btn sm">✓</button></form><?php endif; ?></td>
    <td class="n muted"><?= money($p['cost']) ?></td><td class="n"><?= $m === null || $p['kind'] === 'raw' ? '—' : $m . '%' ?></td>
    <td class="n <?= $p['track'] && $s <= (float)$p['reorder'] ? 'neg' : '' ?>"><?= $p['track'] ? e(qty_fmt($s, $p['unit'])) : '—' ?></td>
    <td class="muted small" dir="ltr"><?= e($p['barcode'] ?: ($p['plu'] ? 'PLU ' . $p['plu'] : '')) ?></td>
    <td><a class="btn sm" href="?tab=edit&id=<?= $p['id'] ?>">تعديل</a></td>
  </tr>
  <?php endforeach; ?>
</table></div>
<?php layout_foot();
