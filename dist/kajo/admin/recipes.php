<?php
declare(strict_types=1);
require_once __DIR__ . '/_init.php';
require_once __DIR__ . '/_recipe.php';
require_perm('customers.manage');
$tab = $_GET['tab'] ?? 'house';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $act = post('act');
    try {
        if ($act === 'save') {
            $id = (int)post('id');
            $cid = (int)post('customer_id') ?: null;
            $rid = recipe_save($cid, recipe_post(), $id, 'staff');
            if (!$cid) update('recipes', $rid, ['public' => post('r_public') ? 1 : 0]);
            audit('recipe.save', 'recipe', $rid);
            flash('اتحفظت الخلطة');
            redirect('recipes.php?tab=' . ($cid ? 'customers' : 'house'));
        }
        if ($act === 'toggle') {
            $r = q1('SELECT * FROM recipes WHERE id=?', [(int)post('id')]);
            if ($r) { update('recipes', (int)$r['id'], [post('f') === 'public' ? 'public' : 'active' => (int)!$r[post('f') === 'public' ? 'public' : 'active']]); audit('recipe.toggle', 'recipe', (int)$r['id']); }
            redirect('recipes.php?tab=' . ($r && $r['customer_id'] ? 'customers' : 'house'));
        }
        if ($act === 'cfg') {
            $lst = fn($k) => array_values(array_filter(array_map('trim', preg_split('/[,،\n]+/', (string)post($k)))));
            $extras = [];
            foreach ((array)($_POST['x_name'] ?? []) as $i => $n) if (trim((string)$n) !== '') $extras[] = ['name' => trim((string)$n), 'name_en' => trim((string)($_POST['x_en'][$i] ?? '')), 'price' => max(0, (float)($_POST['x_price'][$i] ?? 0))];
            $sizes = array_values(array_filter(array_map('intval', $lst('sizes')), fn($g) => $g >= 50 && $g <= 10000));
            set_setting('recipes', [
                'enabled' => (bool)post('enabled'), 'online_builder' => (bool)post('online_builder'), 'fee_per_kg' => max(0, (float)post('fee_per_kg')),
                'min_pct' => max(1, min(50, (float)post('min_pct'))), 'max_parts' => max(1, min(4, (int)post('max_parts'))),
                'roasts' => $lst('roasts') ?: ['وسط'], 'grinds' => $lst('grinds') ?: ['حبوب كاملة'], 'extras' => $extras, 'sizes' => $sizes ?: [250, 500, 1000],
            ]);
            audit('recipe.settings', 'settings');
            flash('اتحفظت إعدادات الخلطات');
            redirect('recipes.php?tab=cfg');
        }
    } catch (Throwable $e) {
        flash($e->getMessage(), 'err');
        redirect('recipes.php?tab=' . urlencode($tab) . (isset($_GET['edit']) ? '&edit=' . (int)$_GET['edit'] : ''));
    }
}

layout_head('وصفات وخلطات البن', 'recipes.php');
$cfg = recipe_cfg();
$tabs = ['house' => 'خلطات المحل', 'customers' => 'خلطات الزبائن', 'cfg' => 'الإعدادات'];
echo '<div class="tabs-h">';
foreach ($tabs as $k => $l) echo '<a href="?tab=' . $k . '" class="' . ($tab === $k ? 'on' : '') . '">' . $l . '</a>';
echo '</div>';
$nRec = (int)qv('SELECT COUNT(*) FROM recipes WHERE customer_id IS NOT NULL AND active=1');
$nCust = (int)qv('SELECT COUNT(DISTINCT customer_id) FROM recipes WHERE customer_id IS NOT NULL AND active=1');
$sold = (float)qv('SELECT COALESCE(SUM(l.qty),0) FROM order_lines l JOIN orders o ON o.id=l.order_id WHERE l.parts IS NOT NULL AND o.status="paid" AND o.created_at>=?', [date('Y-m-01')]);
echo '<div class="kpis"><div class="kpi"><small>خلطات الزبائن المحفوظة</small><b>' . $nRec . '</b><span>' . $nCust . ' زبون</span></div><div class="kpi olive"><small>خلطات اتباعت الشهر ده</small><b>' . e(qty_fmt($sold, 'kg')) . '</b></div><div class="kpi brown"><small>الخلطة على الموقع</small><b>' . ($cfg['enabled'] && $cfg['online_builder'] ? 'مفعّلة' : 'مقفولة') . '</b></div></div>';

if ($tab === 'house') {
    $ed = isset($_GET['edit']) ? q1('SELECT * FROM recipes WHERE id=? AND customer_id IS NULL', [(int)$_GET['edit']]) : null;
    $list = qall('SELECT * FROM recipes WHERE customer_id IS NULL ORDER BY active DESC, public DESC, times DESC, id');
    echo '<div class="card tbl-wrap"><h3>خلطات المحل</h3><p class="help">الخلطات العامة بتظهر للزبون على الموقع والكاشير يقدر يضيفها بضغطة. السعر بيتحسب لوحده من أسعار الأنواع ونسبها.</p><table class="t"><tr><th>الخلطة</th><th>المكونات</th><th class="n">سعر الكيلو</th><th class="n">اتباعت</th><th>على الموقع</th><th></th></tr>';
    foreach ($list as $r) {
        $pub = recipe_public($r);
        echo '<tr' . ($r['active'] ? '' : ' style="opacity:.5"') . '><td><b>' . e($r['name']) . '</b>' . ($r['note'] ? '<div class="muted small">' . e($r['note']) . '</div>' : '') . '</td><td class="small">' . e(recipe_desc($pub)) . '</td><td class="n">' . money($pub['kg_price']) . '</td><td class="n">' . (int)$r['times'] . '</td>';
        echo '<td><form method="post">' . csrf_field() . '<input type="hidden" name="act" value="toggle"><input type="hidden" name="f" value="public"><input type="hidden" name="id" value="' . $r['id'] . '"><button class="btn sm">' . ($r['public'] ? 'ظاهرة' : 'مخفية') . '</button></form></td>';
        echo '<td class="actions"><a class="btn sm" href="?tab=house&edit=' . $r['id'] . '#f">تعديل</a><form method="post">' . csrf_field() . '<input type="hidden" name="act" value="toggle"><input type="hidden" name="f" value="active"><input type="hidden" name="id" value="' . $r['id'] . '"><button class="btn sm">' . ($r['active'] ? 'إيقاف' : 'تفعيل') . '</button></form></td></tr>';
    }
    if (!$list) echo '<tr><td colspan="6" class="muted">لسه مفيش خلطات.</td></tr>';
    echo '</table></div>';
    echo '<form method="post" class="card" id="f">' . csrf_field() . '<input type="hidden" name="act" value="save"><input type="hidden" name="id" value="' . (int)($ed['id'] ?? 0) . '"><h3>' . ($ed ? 'تعديل ' . e($ed['name']) : 'خلطة جديدة للمحل') . '</h3>' . recipe_form($ed ?: []);
    echo '<label class="chk" style="margin-top:14px"><input type="checkbox" name="r_public" value="1"' . (!$ed || $ed['public'] ? ' checked' : '') . '> تظهر للزبائن على الموقع</label><div class="bar-actions" style="margin-top:14px"><button class="btn primary">حفظ الخلطة</button>' . ($ed ? '<a class="btn" href="?tab=house">جديدة</a>' : '') . '</div></form>';
}

if ($tab === 'customers') {
    $q = trim((string)($_GET['q'] ?? ''));
    $args = [];
    $w = 'r.customer_id IS NOT NULL';
    if ($q !== '') { $w .= ' AND (c.name LIKE ? OR c.phone LIKE ? OR r.name LIKE ?)'; $args = ["%$q%", '%' . norm_phone($q) . '%', "%$q%"]; }
    $list = qall("SELECT r.*, c.name cname, c.phone FROM recipes r JOIN customers c ON c.id=r.customer_id WHERE $w ORDER BY r.active DESC, r.last_at DESC, r.id DESC LIMIT 300", $args);
    echo '<form class="bar-actions" method="get"><input type="hidden" name="tab" value="customers"><input name="q" value="' . e($q) . '" placeholder="اسم الزبون أو الموبايل أو اسم الخلطة" style="max-width:380px"><button class="btn">بحث</button></form>';
    echo '<div class="card tbl-wrap"><table class="t"><tr><th>الزبون</th><th>الخلطة</th><th>المكونات</th><th class="n">الكمية المعتادة</th><th class="n">سعر الكيلو</th><th class="n">اتطلبت</th><th>آخر مرة</th><th>اتعملت من</th><th></th></tr>';
    foreach ($list as $r) {
        $pub = recipe_public($r);
        echo '<tr' . ($r['active'] ? '' : ' style="opacity:.5"') . '><td><a href="customers.php?id=' . $r['customer_id'] . '&tab=recipes">' . e($r['cname'] ?: '—') . '</a><div class="muted small" dir="ltr" style="text-align:start">' . e($r['phone']) . '</div></td><td><b>' . e($r['name']) . '</b></td><td class="small">' . e(recipe_desc($pub)) . '</td><td class="n">' . e(qty_fmt($r['default_g'] / 1000, 'kg')) . '</td><td class="n">' . money($pub['kg_price']) . '</td><td class="n">' . (int)$r['times'] . '</td><td class="muted small">' . e(substr((string)$r['last_at'], 0, 10) ?: '—') . '</td><td class="muted small">' . ($r['created_by'] === 'customer' ? 'الزبون (الموقع)' : 'الموظف') . '</td>';
        echo '<td><form method="post">' . csrf_field() . '<input type="hidden" name="act" value="toggle"><input type="hidden" name="f" value="active"><input type="hidden" name="id" value="' . $r['id'] . '"><button class="btn sm">' . ($r['active'] ? 'إيقاف' : 'تفعيل') . '</button></form></td></tr>';
    }
    if (!$list) echo '<tr><td colspan="9" class="muted">مفيش خلطات زبائن لسه. الكاشير يقدر يحفظ خلطة للزبون من شاشة البيع، والزبون يحفظها من حسابه على الموقع.</td></tr>';
    echo '</table></div>';
}

if ($tab === 'cfg') {
    $x = $cfg['extras'];
    ?>
    <form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="cfg"><h3>إعدادات الخلطات</h3>
      <div class="row"><label class="chk"><input type="checkbox" name="enabled" value="1"<?= $cfg['enabled'] ? ' checked' : '' ?>> الخلطات شغّالة (كاشير وموقع)</label><label class="chk"><input type="checkbox" name="online_builder" value="1"<?= $cfg['online_builder'] ? ' checked' : '' ?>> الزبون يعمل خلطته بنفسه على الموقع</label></div>
      <div class="grid2">
        <div><label>رسوم تحضير الخلطة لكل كيلو (ج.م)</label><input name="fee_per_kg" inputmode="decimal" value="<?= e($cfg['fee_per_kg']) ?>"></div>
        <div><label>أقل نسبة لأي نوع (%)</label><input name="min_pct" inputmode="decimal" value="<?= e($cfg['min_pct']) ?>"></div>
        <div><label>أقصى عدد أنواع في الخلطة (1 إلى 4)</label><input name="max_parts" inputmode="numeric" value="<?= (int)$cfg['max_parts'] ?>"></div>
        <div><label>الأحجام المتاحة بالجرام (مفصولة بفاصلة)</label><input name="sizes" dir="ltr" value="<?= e(implode(', ', $cfg['sizes'])) ?>"></div>
        <div><label>درجات التحميص</label><input name="roasts" value="<?= e(implode('، ', $cfg['roasts'])) ?>"></div>
        <div><label>أنواع الطحن</label><input name="grinds" value="<?= e(implode('، ', $cfg['grinds'])) ?>"></div>
      </div>
      <h3 style="margin-top:20px">الإضافات (حبهان، تحويجة…)</h3>
      <table class="t"><tr><th>الاسم</th><th>بالإنجليزي</th><th>زيادة لكل كيلو (ج.م)</th></tr>
      <?php for ($i = 0; $i < max(6, count($x) + 2); $i++): ?><tr><td><input name="x_name[]" value="<?= e($x[$i]['name'] ?? '') ?>"></td><td><input name="x_en[]" dir="ltr" value="<?= e($x[$i]['name_en'] ?? '') ?>"></td><td><input name="x_price[]" inputmode="decimal" value="<?= e($x[$i]['price'] ?? '') ?>"></td></tr><?php endfor; ?>
      </table>
      <p class="help">الأنواع اللي تدخل في الخلطات بتتحدد من صفحة الصنف («يدخل في خلطات البن»). المخزون بيتخصم من كل نوع حسب نسبته.</p>
      <div class="bar-actions" style="margin-top:14px"><button class="btn primary">حفظ</button></div>
    </form>
    <?php
}
layout_foot();
