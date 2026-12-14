<?php
declare(strict_types=1);
require_once __DIR__ . '/_init.php';
$me = require_perm('users.manage');
if ($_SERVER['REQUEST_METHOD'] === 'POST' && post('act') === 'matrix') { // role x permission matrix (owner stays all)
    $m = [];
    foreach (KJ_ROLES as $r => $_) if ($r !== 'owner') $m[$r] = array_values(array_intersect(array_keys(KJ_PERMS), (array)($_POST['m'][$r] ?? [])));
    set_setting('role_perms', $m);
    $lim = [];
    foreach (KJ_ROLES as $r => $_) $lim[$r] = ['max_refund' => to_cents((string)($_POST['lim'][$r]['max_refund'] ?? '0')), 'max_price_drop' => max(0, min(100, (float)($_POST['lim'][$r]['max_price_drop'] ?? 0)))];
    set_setting('role_limits', $lim);
    audit('roles.matrix', 'settings', 0);
    flash('اتحفظت صلاحيات الأدوار والحدود');
    redirect('users.php?tab=matrix');
}
if ($_SERVER['REQUEST_METHOD'] === 'POST' && post('act') === 'ctl') { // cashier controls + reason lists
    set_setting('pos_ctl', ['blind_close' => (bool)post('blind_close'), 'diff_tolerance' => to_cents((string)post('diff_tolerance', '5')), 'remote_timeout' => max(30, min(1800, (int)post('remote_timeout', 180))),
        'line_rm_approval' => (bool)post('line_rm_approval'), 'refund_days' => max(0, min(365, (int)post('refund_days', 14)))]);
    $rs = [];
    foreach (KJ_DEFAULT_REASONS as $k => $_) { $lst = array_values(array_filter(array_map('trim', preg_split('/\r?\n/', (string)($_POST['reasons'][$k] ?? ''))))); if ($lst) $rs[$k] = array_slice($lst, 0, 15); }
    set_setting('approval_reasons', $rs);
    audit('pos.ctl', 'settings', 0);
    flash('اتحفظت ضوابط الكاشير');
    redirect('users.php?tab=ctl');
}
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $id = (int)post('id');
    $role = array_key_exists(post('role'), KJ_ROLES) ? post('role') : 'cashier';
    $extra = array_values(array_intersect(array_keys(KJ_PERMS), (array)($_POST['perms'] ?? [])));
    $row = ['name' => trim((string)post('name')), 'username' => strtolower(trim((string)post('username'))), 'role' => $role, 'perms' => json_encode($extra),
        'phone' => trim((string)post('phone')), 'max_discount' => max(0, min(100, (float)post('max_discount'))), 'active' => post('active') ? 1 : 0];
    if ($row['name'] === '' || !preg_match('/^[a-z0-9_.]{3,30}$/', $row['username'])) { flash('اكتب الاسم واسم مستخدم إنجليزي (3 حروف على الأقل)', 'err'); redirect('users.php?id=' . $id); }
    if (qv('SELECT id FROM users WHERE username=? AND id<>?', [$row['username'], $id])) { flash('اسم المستخدم ده موجود', 'err'); redirect('users.php?id=' . $id); }
    if ($id === (int)$me['id']) { $row['role'] = $me['role']; $row['active'] = 1; } // you can't lock yourself out
    $pw = (string)post('password');
    if ($pw !== '') {
        if (mb_strlen($pw) < 8) { flash('كلمة السر 8 حروف على الأقل', 'err'); redirect('users.php?id=' . $id); }
        $row['pass_hash'] = password_hash($pw, PASSWORD_DEFAULT);
        $row['must_change'] = $id === (int)$me['id'] ? 0 : 1;
    }
    $pin = trim((string)post('pin'));
    if ($pin !== '') {
        if (!preg_match('/^\d{4,6}$/', $pin)) { flash('الـ PIN من 4 لـ 6 أرقام', 'err'); redirect('users.php?id=' . $id); }
        foreach (qall('SELECT id, pin_hash FROM users WHERE pin_hash IS NOT NULL AND id<>?', [$id]) as $o) if (password_verify($pin, $o['pin_hash'])) { flash('الـ PIN ده مستخدم لحد تاني، اختار رقم مختلف (الـ PIN لوحده بيعرّف الشخص على الكاشير)', 'err'); redirect('users.php?id=' . $id); }
        $row['pin_hash'] = password_hash($pin, PASSWORD_DEFAULT);
    }
    if ($id) {
        update('users', $id, $row);
        if ($pw !== '' || !$row['active']) q('UPDATE users SET session_ver=session_ver+1 WHERE id=?', [$id]);
        if ($id === (int)$me['id'] && $pw !== '') $_SESSION['sv'] = (int)qv('SELECT session_ver FROM users WHERE id=?', [$id]);
    } else {
        if ($pw === '') { flash('اكتب كلمة سر للمستخدم الجديد', 'err'); redirect('users.php?id=0'); }
        $row['created_at'] = now();
        $id = insert('users', $row);
    }
    audit('user.save', 'user', $id, ['role' => $row['role'], 'active' => $row['active']]);
    flash('اتحفظ المستخدم');
    redirect('users.php');
}
if (isset($_GET['id'])) {
    $id = (int)$_GET['id'];
    $u = $id ? q1('SELECT * FROM users WHERE id=?', [$id]) : ['id' => 0, 'name' => '', 'username' => '', 'role' => 'cashier', 'perms' => '[]', 'phone' => '', 'max_discount' => setting('max_discount_default', 5), 'active' => 1];
    if (!$u) redirect('users.php');
    $extra = json_decode($u['perms'] ?: '[]', true) ?: [];
    layout_head($id ? 'تعديل ' . $u['name'] : 'مستخدم جديد', 'users.php');
    ?>
    <form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="id" value="<?= (int)$u['id'] ?>">
      <div class="row"><div><label>الاسم</label><input name="name" required value="<?= e($u['name']) ?>"></div><div><label>اسم المستخدم (إنجليزي)</label><input name="username" dir="ltr" required value="<?= e($u['username']) ?>"></div><div><label>الموبايل</label><input name="phone" dir="ltr" value="<?= e($u['phone']) ?>"></div></div>
      <div class="row"><div><label>الدور</label><select name="role"><?php foreach (KJ_ROLES as $k => [$l, $d]) echo '<option value="' . $k . '"' . ($u['role'] === $k ? ' selected' : '') . '>' . e("$l · $d") . '</option>'; ?></select></div>
        <div><label>أقصى خصم من غير موافقة (%)</label><input name="max_discount" inputmode="decimal" value="<?= e($u['max_discount']) ?>"></div></div>
      <div class="row"><div><label><?= $id ? 'كلمة سر جديدة (سيبها فاضية لو مش هتغيرها)' : 'كلمة السر' ?></label><input name="password" type="password" minlength="8" autocomplete="new-password"></div><div><label>PIN للكاشير (تبديل المستخدم وفك القفل والموافقات، 4-6 أرقام)</label><input name="pin" inputmode="numeric" autocomplete="off"></div></div>
      <h3 style="margin-top:20px">صلاحيات إضافية فوق الدور</h3><div class="perm-grid">
      <?php $base = role_perm_list($u['role']); foreach (KJ_PERMS as $k => $l): $in = in_array('*', $base, true) || in_array($k, $base, true); ?>
        <label class="chk"><input type="checkbox" name="perms[]" value="<?= $k ?>"<?= in_array($k, $extra, true) || $in ? ' checked' : '' ?><?= $in ? ' disabled' : '' ?>> <?= e($l) ?><?= $in ? ' <span class="muted small">(من الدور)</span>' : '' ?></label>
      <?php endforeach; ?></div>
      <label class="chk" style="margin-top:14px"><input type="checkbox" name="active" value="1"<?= $u['active'] ? ' checked' : '' ?>> الحساب مفعّل</label>
      <div class="bar-actions" style="margin-top:16px"><button class="btn primary">حفظ</button><a class="btn" href="users.php">رجوع</a></div>
    </form>
    <?php layout_foot(); exit;
}
$tab = in_array($_GET['tab'] ?? '', ['users', 'matrix', 'ctl'], true) ? $_GET['tab'] : 'users';
layout_head('المستخدمين والصلاحيات', 'users.php');
echo '<div class="tabs-nav">';
foreach (['users' => 'المستخدمين', 'matrix' => 'مصفوفة الصلاحيات والحدود', 'ctl' => 'ضوابط الكاشير والأسباب'] as $k => $l) echo '<a href="?tab=' . $k . '" class="' . ($tab === $k ? 'on' : '') . '">' . $l . '</a>';
echo '</div>';
if ($tab === 'matrix') {
    $groups = ['pos.' => 'الكاشير', 'online.' => 'الكاشير', 'scale.' => 'الكاشير', 'products.' => 'الأصناف والمخزون', 'offers.' => 'الأصناف والمخزون', 'stock.' => 'الأصناف والمخزون', 'roast.' => 'الأصناف والمخزون',
        'orders.' => 'التقارير والورديات', 'reports.' => 'التقارير والورديات', 'shifts.' => 'التقارير والورديات', 'audit.' => 'التقارير والورديات', 'customers.' => 'العملاء والتوصيل', 'delivery.' => 'العملاء والتوصيل',
        'finance.' => 'الحسابات والموظفين', 'hr.' => 'الحسابات والموظفين', 'users.' => 'الإدارة', 'settings.' => 'الإدارة'];
    $gOf = function ($p) use ($groups) { foreach ($groups as $pre => $g) if (str_starts_with($p, $pre)) return $g; return 'أخرى'; };
    $byG = [];
    foreach (KJ_PERMS as $k => $l) $byG[$gOf($k)][$k] = $l;
    echo '<form method="post" class="card tbl-wrap">' . csrf_field() . '<input type="hidden" name="act" value="matrix"><p class="muted">علّم الصلاحية لكل دور. المالك عنده كل حاجة دايماً. الصلاحيات الإضافية لشخص معيّن من صفحة تعديل المستخدم.</p><table class="t matrix"><tr><th>الصلاحية</th>';
    foreach (KJ_ROLES as $r => [$l]) echo '<th class="c">' . e($l) . '</th>';
    echo '</tr>';
    foreach ($byG as $g => $ps) {
        echo '<tr class="grp"><td colspan="' . (count(KJ_ROLES) + 1) . '">' . e($g) . '</td></tr>';
        foreach ($ps as $k => $l) {
            echo '<tr><td>' . e($l) . ' <span class="muted small" dir="ltr">' . e($k) . '</span></td>';
            foreach (KJ_ROLES as $r => $_) {
                $has = $r === 'owner' || in_array($k, role_perm_list($r), true);
                echo '<td class="c"><input type="checkbox" name="m[' . $r . '][]" value="' . $k . '"' . ($has ? ' checked' : '') . ($r === 'owner' ? ' disabled' : '') . '></td>';
            }
            echo '</tr>';
        }
    }
    echo '<tr class="grp"><td colspan="' . (count(KJ_ROLES) + 1) . '">الحدود (صفر = بدون حد)</td></tr><tr><td>أقصى مرتجع من غير موافقة (ج.م)</td>';
    foreach (KJ_ROLES as $r => $_) echo '<td class="c"><input name="lim[' . $r . '][max_refund]" inputmode="decimal" style="width:90px" value="' . e(number_format(role_limits($r)['max_refund'] / 100, 2, '.', '')) . '"></td>';
    echo '</tr><tr><td>أقصى تخفيض لسعر صنف من غير موافقة (%)</td>';
    foreach (KJ_ROLES as $r => $_) echo '<td class="c"><input name="lim[' . $r . '][max_price_drop]" inputmode="decimal" style="width:70px" value="' . e(role_limits($r)['max_price_drop']) . '"></td>';
    echo '</tr><tr><td>أقصى خصم من غير موافقة</td><td colspan="' . count(KJ_ROLES) . '" class="muted small">لكل شخص في صفحة تعديل المستخدم («أقصى خصم من غير موافقة»)</td></tr>';
    echo '</table><div class="bar-actions" style="margin-top:14px"><button class="btn primary">حفظ المصفوفة والحدود</button></div></form>';
    layout_foot(); exit;
}
if ($tab === 'ctl') {
    $c = pos_ctl(); $rs = approval_reasons();
    echo '<form method="post" class="card">' . csrf_field() . '<input type="hidden" name="act" value="ctl"><h3>ضوابط الدرج والمرتجعات</h3><div class="row">'
        . '<div><label class="chk"><input type="checkbox" name="blind_close" value="1"' . ($c['blind_close'] ? ' checked' : '') . '> جرد أعمى: الكاشير ما يشوفش المفروض ولا الفرق عند التقفيل</label></div>'
        . '<div><label class="chk"><input type="checkbox" name="line_rm_approval" value="1"' . ($c['line_rm_approval'] ? ' checked' : '') . '> حذف صنف من الفاتورة محتاج موافقة</label></div></div><div class="row">'
        . '<div><label>الفرق المسموح في التقفيل قبل ما يروح للمراجعة (ج.م)</label><input name="diff_tolerance" inputmode="decimal" value="' . e(number_format($c['diff_tolerance'] / 100, 2, '.', '')) . '"></div>'
        . '<div><label>مدة انتظار موافقة الموبايل (ثانية)</label><input name="remote_timeout" inputmode="numeric" value="' . (int)$c['remote_timeout'] . '"></div>'
        . '<div><label>المرتجع مسموح خلال (يوم، بعدها محتاج موافقة؛ صفر = بدون حد)</label><input name="refund_days" inputmode="numeric" value="' . (int)$c['refund_days'] . '"></div></div>'
        . '<h3 style="margin-top:20px">قوائم الأسباب</h3><p class="muted">سبب في كل سطر. الكاشير بيختار منها، وفي آخرها «سبب تاني» يكتبه بإيده.</p><div class="grid2">';
    foreach (KJ_APPROVAL_KINDS as $k => [$l]) echo '<div><label>' . e($l) . '</label><textarea name="reasons[' . $k . ']" rows="4">' . e(implode("\n", $rs[$k])) . '</textarea></div>';
    echo '</div><div class="bar-actions" style="margin-top:14px"><button class="btn primary">حفظ</button></div></form>';
    layout_foot(); exit;
}
$rows = qall('SELECT * FROM users ORDER BY active DESC, id');
echo '<div class="bar-actions"><span class="grow"></span><a class="btn primary" href="?id=0">+ مستخدم جديد</a></div><div class="card tbl-wrap"><table class="t"><tr><th>الاسم</th><th>المستخدم</th><th>الدور</th><th class="n">أقصى خصم</th><th>آخر دخول</th><th>الحالة</th><th></th></tr>';
foreach ($rows as $u) echo '<tr><td><b>' . e($u['name']) . '</b></td><td dir="ltr" style="text-align:start">' . e($u['username']) . '</td><td>' . e(KJ_ROLES[$u['role']][0] ?? $u['role']) . '</td><td class="n">' . e($u['max_discount']) . '%</td><td class="small muted">' . e($u['last_login'] ?: '—') . '</td><td>' . ($u['active'] ? '<span class="badge ok">مفعّل</span>' : '<span class="badge mute">موقوف</span>') . ($u['must_change'] ? ' <span class="badge warn">لازم يغيّر كلمة السر</span>' : '') . '</td><td><a class="btn sm" href="?id=' . $u['id'] . '">تعديل</a></td></tr>';
echo '</table></div><div class="card"><h3>الأدوار</h3><table class="t">';
foreach (KJ_ROLES as $k => [$l, $d]) echo '<tr><td><b>' . e($l) . '</b></td><td>' . e($d) . '</td><td class="small muted">' . e(implode('، ', array_map(fn($p) => KJ_PERMS[$p] ?? 'كل الصلاحيات', $k === 'owner' ? ['*'] : role_perm_list($k)))) . '</td></tr>';
echo '</table></div>';
layout_foot();
