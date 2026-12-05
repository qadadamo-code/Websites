<?php
declare(strict_types=1);
require_once __DIR__ . '/_init.php';
$me = require_perm('users.manage');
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
    if ($pin !== '') { if (!preg_match('/^\d{4,6}$/', $pin)) { flash('الـ PIN من 4 لـ 6 أرقام', 'err'); redirect('users.php?id=' . $id); } $row['pin_hash'] = password_hash($pin, PASSWORD_DEFAULT); }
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
      <div class="row"><div><label><?= $id ? 'كلمة سر جديدة (سيبها فاضية لو مش هتغيرها)' : 'كلمة السر' ?></label><input name="password" type="password" minlength="8" autocomplete="new-password"></div><div><label>PIN للموافقات (اختياري، 4-6 أرقام)</label><input name="pin" inputmode="numeric" autocomplete="off"></div></div>
      <h3 style="margin-top:20px">صلاحيات إضافية فوق الدور</h3><div class="perm-grid">
      <?php $base = KJ_ROLE_PERMS[$u['role']] ?? []; foreach (KJ_PERMS as $k => $l): $in = in_array('*', $base, true) || in_array($k, $base, true); ?>
        <label class="chk"><input type="checkbox" name="perms[]" value="<?= $k ?>"<?= in_array($k, $extra, true) || $in ? ' checked' : '' ?><?= $in ? ' disabled' : '' ?>> <?= e($l) ?><?= $in ? ' <span class="muted small">(من الدور)</span>' : '' ?></label>
      <?php endforeach; ?></div>
      <label class="chk" style="margin-top:14px"><input type="checkbox" name="active" value="1"<?= $u['active'] ? ' checked' : '' ?>> الحساب مفعّل</label>
      <div class="bar-actions" style="margin-top:16px"><button class="btn primary">حفظ</button><a class="btn" href="users.php">رجوع</a></div>
    </form>
    <?php layout_foot(); exit;
}
$rows = qall('SELECT * FROM users ORDER BY active DESC, id');
layout_head('المستخدمين والصلاحيات', 'users.php');
echo '<div class="bar-actions"><span class="grow"></span><a class="btn primary" href="?id=0">+ مستخدم جديد</a></div><div class="card tbl-wrap"><table class="t"><tr><th>الاسم</th><th>المستخدم</th><th>الدور</th><th class="n">أقصى خصم</th><th>آخر دخول</th><th>الحالة</th><th></th></tr>';
foreach ($rows as $u) echo '<tr><td><b>' . e($u['name']) . '</b></td><td dir="ltr" style="text-align:start">' . e($u['username']) . '</td><td>' . e(KJ_ROLES[$u['role']][0] ?? $u['role']) . '</td><td class="n">' . e($u['max_discount']) . '%</td><td class="small muted">' . e($u['last_login'] ?: '—') . '</td><td>' . ($u['active'] ? '<span class="badge ok">مفعّل</span>' : '<span class="badge mute">موقوف</span>') . ($u['must_change'] ? ' <span class="badge warn">لازم يغيّر كلمة السر</span>' : '') . '</td><td><a class="btn sm" href="?id=' . $u['id'] . '">تعديل</a></td></tr>';
echo '</table></div><div class="card"><h3>الأدوار</h3><table class="t">';
foreach (KJ_ROLES as $k => [$l, $d]) echo '<tr><td><b>' . e($l) . '</b></td><td>' . e($d) . '</td><td class="small muted">' . e(implode('، ', array_map(fn($p) => KJ_PERMS[$p] ?? 'كل الصلاحيات', KJ_ROLE_PERMS[$k]))) . '</td></tr>';
echo '</table></div>';
layout_foot();
