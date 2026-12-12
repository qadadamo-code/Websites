<?php
declare(strict_types=1);
require_once __DIR__ . '/_init.php';
require_once __DIR__ . '/_recipe.php';
require_perm('customers.manage');

$id = (int)($_GET['id'] ?? 0);
$tab = $_GET['tab'] ?? 'info';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $act = post('act');
    $cid = (int)post('id');
    $back = fn(string $t) => redirect('customers.php?id=' . $cid . '&tab=' . $t);
    try {
        if ($act === 'save') {
            $phone = norm_phone((string)post('phone'));
            if (!preg_match('/^\d{8,15}$/', $phone)) throw new RuntimeException('رقم الموبايل مش صحيح');
            if (($ex = q1('SELECT id FROM customers WHERE phone=?', [$phone])) && (int)$ex['id'] !== $cid) throw new RuntimeException('الرقم ده مسجل لعميل تاني');
            $row = ['name' => trim((string)post('name')) ?: null, 'phone' => $phone, 'email' => trim((string)post('email')) ?: null,
                'birthday' => preg_match('/^\d{4}-\d\d-\d\d$/', (string)post('birthday')) ? post('birthday') : null,
                'tags' => implode('،', array_filter(array_map('trim', preg_split('/[,،]/u', (string)post('tags'))))), 'note' => trim((string)post('note')),
                'marketing' => post('marketing') ? 1 : 0, 'blocked' => post('blocked') ? 1 : 0, 'updated_at' => now()];
            if ($cid) update('customers', $cid, $row); else $cid = insert('customers', $row + ['source' => 'admin', 'created_at' => now()]);
            audit('customer.save', 'customer', $cid);
            flash('اتحفظ العميل');
            $back('info');
        }
        if ($act === 'address') {
            address_save($cid, $_POST, (int)post('aid'));
            flash('اتحفظ العنوان');
            $back('addr');
        }
        if ($act === 'address_del') { q('DELETE FROM customer_addresses WHERE id=? AND customer_id=?', [(int)post('aid'), $cid]); flash('اتمسح العنوان'); $back('addr'); }
        if ($act === 'address_default') { address_default($cid, (int)post('aid')); $back('addr'); }
        if ($act === 'recipe') {
            recipe_save($cid, recipe_post(), (int)post('rid'), 'staff');
            audit('recipe.save', 'customer', $cid);
            flash('اتحفظت الخلطة');
            $back('recipes');
        }
        if ($act === 'recipe_del') { q('UPDATE recipes SET active=0 WHERE id=? AND customer_id=?', [(int)post('rid'), $cid]); flash('اتشالت الخلطة'); $back('recipes'); }
        if ($act === 'points') {
            $pts = (int)post('pts');
            if (!$pts) throw new RuntimeException('اكتب عدد النقاط (بالسالب للخصم)');
            if (trim((string)post('reason')) === '') throw new RuntimeException('اكتب السبب');
            loyalty_add($cid, $pts, 'adjust', null, trim((string)post('reason')));
            audit('loyalty.adjust', 'customer', $cid, ['points' => $pts, 'reason' => post('reason')]);
            flash('اتسجلت النقاط');
            $back('points');
        }
        if ($act === 'claim') {
            $code = (string)random_int(100000, 999999);
            q('UPDATE customers SET claim_code=? WHERE id=?', [$code, $cid]);
            audit('customer.claim_code', 'customer', $cid);
            flash('كود التفعيل: ' . $code . ' (ابعته للعميل عشان يفتح حسابه على الموقع بنفس الرقم)');
            $back('points');
        }
        if ($act === 'reset_pin') { q('UPDATE customers SET pin_hash=NULL WHERE id=?', [$cid]); audit('customer.reset_pin', 'customer', $cid); flash('اتلغى الرقم السري. العميل يقدر يسجل من جديد بكود تفعيل.'); $back('points'); }
    } catch (Throwable $e) {
        flash($e->getMessage(), 'err');
        $back($tab);
    }
}

if (($_GET['export'] ?? '') === '1') {
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="kajo-customers-' . today() . '.csv"');
    echo "\xEF\xBB\xBF";
    $f = fopen('php://output', 'w');
    fputcsv($f, ['الاسم', 'الموبايل', 'عيد الميلاد', 'الطلبات', 'إجمالي الشراء', 'النقاط', 'المستوى', 'آخر طلب', 'حساب على الموقع', 'العنوان', 'تصنيفات']);
    foreach (qall('SELECT * FROM customers ORDER BY total_spent DESC') as $c) {
        $a = q1('SELECT * FROM customer_addresses WHERE customer_id=? ORDER BY is_default DESC LIMIT 1', [$c['id']]);
        fputcsv($f, [$c['name'], $c['phone'], $c['birthday'], $c['orders_count'], (int)$c['total_spent'] / 100, $c['points'], tier_of($c)[1]['name'], $c['last_order_at'], $c['pin_hash'] ? 'نعم' : 'لا', $a ? address_text($a) : '', $c['tags']]);
    }
    exit;
}

if (isset($_GET['id'])) {
    $c = $id ? q1('SELECT * FROM customers WHERE id=?', [$id]) : null;
    if ($id && !$c) redirect('customers.php');
    $c = $c ?: ['id' => 0, 'name' => '', 'phone' => '', 'email' => '', 'birthday' => '', 'tags' => '', 'note' => '', 'marketing' => 1, 'blocked' => 0, 'points' => 0, 'total_spent' => 0, 'orders_count' => 0, 'pin_hash' => null, 'last_order_at' => null, 'created_at' => now()];
    layout_head($id ? ($c['name'] ?: $c['phone']) : 'عميل جديد', 'customers.php');
    if ($id) {
        [, $tier, $next] = tier_of($c);
        $pv = (int)loyalty_cfg()['point_value'];
        echo '<div class="kpis"><div class="kpi"><small>إجمالي الشراء</small><b>' . money($c['total_spent']) . '</b><span>' . (int)$c['orders_count'] . ' طلب · آخر طلب ' . e($c['last_order_at'] ? substr($c['last_order_at'], 0, 10) : '—') . '</span></div>'
            . '<div class="kpi olive"><small>النقاط</small><b>' . number_format((int)$c['points']) . '</b><span>تساوي ' . money((int)$c['points'] * $pv) . '</span></div>'
            . '<div class="kpi brown"><small>المستوى</small><b>' . e($tier['name']) . '</b><span>' . ($next ? 'باقي ' . money(max(0, (int)round($next['min'] * 100) - (int)$c['total_spent'])) . ' لـ ' . e($next['name']) : 'أعلى مستوى') . '</span></div>'
            . '<div class="kpi"><small>حساب الموقع</small><b>' . ($c['pin_hash'] ? 'مفعّل' : 'مش مفعّل') . '</b><span>عميل من ' . e(substr($c['created_at'], 0, 10)) . '</span></div></div>';
        $tabs = ['info' => 'البيانات', 'addr' => 'العناوين واللوكيشن', 'recipes' => 'وصفات البن', 'points' => 'النقاط', 'orders' => 'الطلبات'];
        echo '<nav class="tabs-nav">';
        foreach ($tabs as $k => $l) echo '<a href="?id=' . $id . '&tab=' . $k . '" class="' . ($tab === $k ? 'on' : '') . '">' . $l . '</a>';
        echo '<a href="https://wa.me/2' . e(ltrim($c['phone'], '0')) . '" target="_blank" rel="noopener">واتساب</a></nav>';
    }
    if (!$id || $tab === 'info'): ?>
      <form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="save"><input type="hidden" name="id" value="<?= (int)$c['id'] ?>">
        <div class="row"><div><label>الاسم</label><input name="name" value="<?= e($c['name']) ?>"></div><div><label>الموبايل</label><input name="phone" dir="ltr" required value="<?= e($c['phone']) ?>"></div>
          <div><label>عيد الميلاد</label><input type="date" name="birthday" value="<?= e($c['birthday']) ?>"></div><div><label>الإيميل</label><input name="email" dir="ltr" value="<?= e($c['email'] ?? '') ?>"></div></div>
        <label>تصنيفات (مفصولة بفاصلة)</label><input name="tags" value="<?= e($c['tags']) ?>" placeholder="جملة، مطعم، VIP">
        <label>ملاحظات</label><textarea name="note"><?= e($c['note']) ?></textarea>
        <div class="row"><label class="chk"><input type="checkbox" name="marketing" value="1"<?= $c['marketing'] ? ' checked' : '' ?>> موافق على رسائل العروض</label>
          <label class="chk"><input type="checkbox" name="blocked" value="1"<?= $c['blocked'] ? ' checked' : '' ?>> موقوف (ما يقدرش يطلب من الموقع)</label></div>
        <div class="bar-actions" style="margin-top:14px"><button class="btn primary">حفظ</button><a class="btn" href="customers.php">رجوع</a></div></form>
    <?php elseif ($tab === 'addr'):
        $addrs = addresses_of($id);
        $ed = (int)($_GET['aid'] ?? 0) ? q1('SELECT * FROM customer_addresses WHERE id=? AND customer_id=?', [(int)$_GET['aid'], $id]) : null;
        $ed = $ed ?: ['id' => 0, 'label' => 'البيت', 'area' => '', 'street' => '', 'building' => '', 'floor' => '', 'apt' => '', 'landmark' => '', 'lat' => null, 'lng' => null, 'phone2' => '', 'note' => '']; ?>
      <div class="grid2"><div class="card"><h3>العناوين</h3>
        <?php foreach ($addrs as $a): ?><div class="addr<?= $a['is_default'] ? ' def' : '' ?>"><b><?= e($a['label']) ?></b><?= $a['is_default'] ? ' <span class="badge ok">الأساسي</span>' : '' ?><p><?= e($a['text']) ?></p>
          <div class="bar-actions"><a class="btn sm" href="?id=<?= $id ?>&tab=addr&aid=<?= $a['id'] ?>">تعديل</a><?php if ($a['map']): ?><a class="btn sm" href="<?= e($a['map']) ?>" target="_blank" rel="noopener">الخريطة</a><?php endif; ?>
          <?php if (!$a['is_default']): ?><form method="post"><?= csrf_field() ?><input type="hidden" name="act" value="address_default"><input type="hidden" name="id" value="<?= $id ?>"><input type="hidden" name="aid" value="<?= $a['id'] ?>"><button class="btn sm">خليه الأساسي</button></form><?php endif; ?>
          <form method="post" data-confirm="تمسح العنوان؟"><?= csrf_field() ?><input type="hidden" name="act" value="address_del"><input type="hidden" name="id" value="<?= $id ?>"><input type="hidden" name="aid" value="<?= $a['id'] ?>"><button class="btn sm">حذف</button></form></div></div>
        <?php endforeach; if (!$addrs) echo '<p class="muted">مفيش عناوين لسه.</p>'; ?></div>
        <form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="address"><input type="hidden" name="id" value="<?= $id ?>"><input type="hidden" name="aid" value="<?= (int)$ed['id'] ?>">
          <h3><?= $ed['id'] ? 'تعديل العنوان' : 'عنوان جديد' ?></h3>
          <div class="row"><div><label>اسم العنوان</label><input name="label" value="<?= e($ed['label']) ?>" placeholder="البيت / الشغل"></div><div><label>المنطقة</label><input name="area" value="<?= e($ed['area']) ?>"></div></div>
          <label>الشارع</label><input name="street" value="<?= e($ed['street']) ?>">
          <div class="row"><div><label>العمارة</label><input name="building" value="<?= e($ed['building']) ?>"></div><div><label>الدور</label><input name="floor" value="<?= e($ed['floor']) ?>"></div><div><label>الشقة</label><input name="apt" value="<?= e($ed['apt']) ?>"></div></div>
          <label>علامة مميزة</label><input name="landmark" value="<?= e($ed['landmark']) ?>">
          <div class="row"><div><label>خط العرض (Lat)</label><input name="lat" dir="ltr" value="<?= e($ed['lat']) ?>" id="lat"></div><div><label>خط الطول (Lng)</label><input name="lng" dir="ltr" value="<?= e($ed['lng']) ?>" id="lng"></div></div>
          <label>أو الصق رابط جوجل ماب</label><input id="gmap" dir="ltr" placeholder="https://maps.google.com/?q=30.04,31.23">
          <div class="map-box" id="mapBox"></div>
          <div class="row"><div><label>موبايل تاني للتوصيل</label><input name="phone2" dir="ltr" value="<?= e($ed['phone2']) ?>"></div><div><label>ملاحظة للمندوب</label><input name="note" value="<?= e($ed['note']) ?>"></div></div>
          <label class="chk"><input type="checkbox" name="is_default" value="1"> العنوان الأساسي</label>
          <div class="bar-actions" style="margin-top:14px"><button class="btn primary">حفظ العنوان</button><?php if ($ed['id']): ?><a class="btn" href="?id=<?= $id ?>&tab=addr">عنوان جديد</a><?php endif; ?></div>
        </form></div>
      <script>(function(){var la=document.getElementById('lat'),ln=document.getElementById('lng'),g=document.getElementById('gmap'),box=document.getElementById('mapBox');
      function show(){var a=parseFloat(la.value),b=parseFloat(ln.value);if(!a||!b){box.innerHTML='';return}var d=.004;box.innerHTML='<iframe loading="lazy" src="https://www.openstreetmap.org/export/embed.html?bbox='+(b-d)+','+(a-d)+','+(b+d)+','+(a+d)+'&layer=mapnik&marker='+a+','+b+'"></iframe>'}
      g.addEventListener('input',function(){var m=g.value.match(/(-?\d{1,2}\.\d+)[,\s/]+(-?\d{1,3}\.\d+)/)||g.value.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);if(m){la.value=m[1];ln.value=m[2];show()}});la.onchange=ln.onchange=show;show()})()</script>
    <?php elseif ($tab === 'recipes'):
        $recs = qall('SELECT * FROM recipes WHERE customer_id=? AND active=1 ORDER BY times DESC, id DESC', [$id]);
        $ed = (int)($_GET['rid'] ?? 0) ? q1('SELECT * FROM recipes WHERE id=? AND customer_id=?', [(int)$_GET['rid'], $id]) : []; ?>
      <div class="grid2"><div class="card"><h3>خلطات العميل</h3><p class="help">الوصفة بتظهر للكاشير أول ما يختار العميل، وللعميل في حسابه على الموقع. البيع بيسحب من مخزون كل نوع بن حسب نسبته.</p>
        <?php foreach ($recs as $r): $pub = recipe_public($r); ?><div class="addr"><b><?= e($r['name']) ?></b> <span class="badge"><?= money($pub['kg_price']) ?>/كجم</span> <span class="muted small">اتطلبت <?= (int)$r['times'] ?> مرة</span>
          <p><?= e(recipe_desc($pub)) ?></p><?php if ($r['note']): ?><p class="muted small"><?= e($r['note']) ?></p><?php endif; ?>
          <div class="bar-actions"><a class="btn sm" href="?id=<?= $id ?>&tab=recipes&rid=<?= $r['id'] ?>">تعديل</a><form method="post" data-confirm="تشيل الخلطة؟"><?= csrf_field() ?><input type="hidden" name="act" value="recipe_del"><input type="hidden" name="id" value="<?= $id ?>"><input type="hidden" name="rid" value="<?= $r['id'] ?>"><button class="btn sm">حذف</button></form></div></div>
        <?php endforeach; if (!$recs) echo '<p class="muted">مفيش خلطات محفوظة.</p>'; ?></div>
        <form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="recipe"><input type="hidden" name="id" value="<?= $id ?>"><input type="hidden" name="rid" value="<?= (int)($ed['id'] ?? 0) ?>">
          <h3><?= $ed ? 'تعديل الخلطة' : 'خلطة جديدة' ?></h3><?= recipe_form($ed) ?>
          <div class="bar-actions" style="margin-top:14px"><button class="btn primary">حفظ الخلطة</button></div></form></div>
    <?php elseif ($tab === 'points'):
        $hist = qall('SELECT l.*, u.name uname, o.code FROM loyalty l LEFT JOIN users u ON u.id=l.user_id LEFT JOIN orders o ON o.id=l.order_id WHERE l.customer_id=? ORDER BY l.id DESC LIMIT 200', [$id]); ?>
      <div class="grid2"><div class="card tbl-wrap"><h3>حركة النقاط</h3><table class="t"><tr><th>التاريخ</th><th>النوع</th><th class="n">النقاط</th><th>الفاتورة</th><th>ملاحظة</th><th>بواسطة</th></tr>
        <?php foreach ($hist as $h) echo '<tr><td class="muted small">' . e(substr($h['at'], 0, 16)) . '</td><td>' . e(KJ_LOYALTY_TYPES[$h['type']] ?? $h['type']) . '</td><td class="n ' . ((int)$h['points'] < 0 ? 'neg' : 'pos') . '" dir="ltr">' . ((int)$h['points'] > 0 ? '+' : '') . (int)$h['points'] . '</td><td>' . e($h['code'] ?? '') . '</td><td class="small muted">' . e($h['note']) . '</td><td class="small muted">' . e($h['uname'] ?? '') . '</td></tr>';
        if (!$hist) echo '<tr><td colspan="6" class="muted">مفيش حركة.</td></tr>'; ?></table></div>
        <div><form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="points"><input type="hidden" name="id" value="<?= $id ?>"><h3>إضافة أو خصم نقاط</h3>
          <div class="row"><div><label>النقاط (بالسالب للخصم)</label><input name="pts" inputmode="numeric" dir="ltr" placeholder="50 أو -50"></div><div><label>السبب</label><input name="reason" placeholder="تعويض / هدية"></div></div>
          <div class="bar-actions" style="margin-top:12px"><button class="btn primary">تسجيل</button></div></form>
          <div class="card"><h3>حساب الموقع</h3><p class="help">لو العميل عنده فواتير من المحل وعايز يفتح حساب على الموقع بنفس الرقم، اديله كود تفعيل أو يكتب رقم أي فاتورة قديمة.</p>
          <div class="bar-actions"><form method="post"><?= csrf_field() ?><input type="hidden" name="act" value="claim"><input type="hidden" name="id" value="<?= $id ?>"><button class="btn">كود تفعيل جديد</button></form>
          <?php if ($c['pin_hash']): ?><form method="post" data-confirm="تلغي الرقم السري بتاع العميل؟"><?= csrf_field() ?><input type="hidden" name="act" value="reset_pin"><input type="hidden" name="id" value="<?= $id ?>"><button class="btn">نسي الرقم السري</button></form><?php endif; ?></div></div></div></div>
    <?php else:
        $orders = qall('SELECT * FROM orders WHERE customer_id=? ORDER BY id DESC LIMIT 100', [$id]);
        $fav = qall("SELECT l.name, l.unit, SUM(l.qty) q, COUNT(*) n FROM order_lines l JOIN orders o ON o.id=l.order_id WHERE o.customer_id=? AND o.status IN ('paid','refunded') GROUP BY COALESCE(l.product_id, 'r' || l.recipe_id) ORDER BY n DESC LIMIT 8", [$id]); ?>
      <div class="grid2"><div class="card"><h3>بيشتري إيه أكتر</h3><table class="t"><?php foreach ($fav as $f) echo '<tr><td>' . e($f['name']) . '</td><td class="n">' . (int)$f['n'] . ' مرة</td><td class="n">' . e(qty_fmt((float)$f['q'], $f['unit'])) . '</td></tr>'; if (!$fav) echo '<tr><td class="muted">لسه</td></tr>'; ?></table></div>
        <div class="card tbl-wrap"><h3>الطلبات</h3><table class="t"><?php foreach ($orders as $o) echo '<tr><td><a href="orders.php?id=' . $o['id'] . '">' . e($o['code']) . '</a></td><td class="small muted">' . e(substr($o['created_at'], 0, 10)) . '</td><td>' . badge($o['status']) . '</td><td class="n">' . money($o['total']) . '</td><td class="n small">' . ((int)$o['points_earned'] ? '+' . (int)$o['points_earned'] : '') . ((int)$o['points_used'] ? ' −' . (int)$o['points_used'] : '') . '</td></tr>'; if (!$orders) echo '<tr><td class="muted">مفيش طلبات</td></tr>'; ?></table></div></div>
    <?php endif;
    layout_foot();
    exit;
}

$q = trim((string)($_GET['q'] ?? ''));
$f = $_GET['f'] ?? '';
$sort = ['recent' => 'id DESC', 'points' => 'points DESC', 'last' => 'COALESCE(last_order_at,"") DESC'][$_GET['sort'] ?? ''] ?? 'total_spent DESC';
$where = ['1=1']; $args = [];
if ($q !== '') { $where[] = '(phone LIKE ? OR name LIKE ? OR tags LIKE ?)'; array_push($args, '%' . preg_replace('/\D+/', '', $q) . '%', "%$q%", "%$q%"); if (preg_replace('/\D+/', '', $q) === '') $args[0] = '%__none__%'; }
if ($f === 'members') $where[] = 'pin_hash IS NOT NULL';
if ($f === 'points') $where[] = 'points>0';
if ($f === 'sleep') { $where[] = 'COALESCE(last_order_at, created_at) < ?'; $args[] = date('Y-m-d', strtotime('-45 days')); }
if ($f === 'bday') { $where[] = "substr(birthday,6,2)=?"; $args[] = date('m'); }
if ($f === 'recipes') $where[] = 'id IN (SELECT customer_id FROM recipes WHERE active=1 AND customer_id IS NOT NULL)';
$rows = qall('SELECT * FROM customers WHERE ' . implode(' AND ', $where) . " ORDER BY $sort LIMIT 400", $args);
$pv = (int)loyalty_cfg()['point_value'];
$k = q1('SELECT COUNT(*) n, SUM(pin_hash IS NOT NULL) m, COALESCE(SUM(points),0) p, SUM(COALESCE(last_order_at,"")>=?) a FROM customers', [date('Y-m-d', strtotime('-30 days'))]);
layout_head('العملاء والنقاط', 'customers.php');
?>
<div class="kpis"><div class="kpi"><small>العملاء</small><b><?= number_format((int)$k['n']) ?></b><span><?= (int)$k['a'] ?> اشتروا آخر 30 يوم</span></div>
  <div class="kpi olive"><small>عندهم حساب على الموقع</small><b><?= number_format((int)$k['m']) ?></b></div>
  <div class="kpi brown"><small>نقاط مستحقة للعملاء</small><b><?= number_format((int)$k['p']) ?></b><span>قيمتها <?= money((int)$k['p'] * $pv) ?></span></div></div>
<form class="bar-actions" method="get"><input name="q" class="grow" placeholder="ابحث بالموبايل أو الاسم أو التصنيف" value="<?= e($q) ?>">
  <select name="f" style="width:auto" onchange="this.form.submit()"><?= sel(['' => 'كل العملاء', 'members' => 'عندهم حساب', 'points' => 'عندهم نقاط', 'recipes' => 'عندهم خلطات', 'bday' => 'عيد ميلادهم الشهر ده', 'sleep' => 'ما اشتروش من 45 يوم'], $f) ?></select>
  <select name="sort" onchange="this.form.submit()" style="width:auto"><?= sel(['' => 'الأكثر شراءً', 'recent' => 'الأحدث', 'last' => 'آخر طلب', 'points' => 'الأكثر نقاط'], $_GET['sort'] ?? '') ?></select>
  <button class="btn">بحث</button><a class="btn primary" href="?id=0">+ عميل</a><a class="btn" href="?export=1">تصدير Excel</a></form>
<div class="card tbl-wrap"><table class="t"><tr><th>العميل</th><th>الموبايل</th><th>المستوى</th><th class="n">الطلبات</th><th class="n">إجمالي الشراء</th><th class="n">النقاط</th><th class="n">آخر طلب</th></tr>
<?php foreach ($rows as $c) echo '<tr><td><a href="?id=' . $c['id'] . '"><b>' . e($c['name'] ?: '—') . '</b></a>' . ($c['pin_hash'] ? ' <span class="badge ok">حساب</span>' : '') . ($c['tags'] ? ' <span class="muted small">' . e($c['tags']) . '</span>' : '') . '</td><td dir="ltr" style="text-align:start">' . e($c['phone']) . '</td><td>' . e(tier_of($c)[1]['name']) . '</td><td class="n">' . (int)$c['orders_count'] . '</td><td class="n">' . money($c['total_spent']) . '</td><td class="n">' . (int)$c['points'] . '</td><td class="n small muted">' . e($c['last_order_at'] ? substr($c['last_order_at'], 0, 10) : '—') . '</td></tr>';
if (!$rows) echo '<tr><td colspan="7" class="muted">مفيش نتائج.</td></tr>'; ?>
</table></div>
<?php layout_foot();
