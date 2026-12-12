<?php
declare(strict_types=1);
require_once __DIR__ . '/../inc/logic.php';
require_once __DIR__ . '/_layout.php';
$next = (string)($_GET['next'] ?? $_POST['next'] ?? '');
if (!preg_match('#^/[^/]#', $next) || str_contains($next, '//')) $next = '';
$err = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrf_check();
    $name = trim((string)post('username'));
    if (!rate_limit('login:' . ($_SERVER['REMOTE_ADDR'] ?? ''), 8, 600)) {
        $err = 'محاولات كتير، استنى 10 دقايق وجرّب تاني.';
    } else {
        $uu = q1('SELECT * FROM users WHERE username=? AND active=1', [$name]);
        if ($uu && password_verify((string)post('password'), $uu['pass_hash'])) {
            login_user($uu);
            $dest = $next ?: (can('pos.sell', $uu) && !can('reports.view', $uu) ? kj_base_path() . 'pos/' : kj_base_path() . 'admin/');
            if ((int)$uu['must_change']) $dest = kj_base_path() . 'admin/account.php?first=1&next=' . rawurlencode($dest);
            redirect($dest);
        }
        audit('login.fail', 'user', null, ['username' => $name]);
        $err = 'اسم المستخدم أو كلمة السر غلط.';
    }
}
layout_head('تسجيل الدخول');
?>
<div class="login"><div class="login-pane">
  <img class="login-logo" src="../assets/brand/logo.svg" alt="كاچو و بن">
  <form method="post" class="card">
    <?= csrf_field() ?><input type="hidden" name="next" value="<?= e($next) ?>">
    <h2>دخول النظام</h2>
    <?php if ($err): ?><div class="flash err"><?= e($err) ?></div><?php endif; ?>
    <label>اسم المستخدم<input name="username" autocomplete="username" required autofocus value="<?= e(post('username')) ?>"></label>
    <label>كلمة السر<input type="password" name="password" autocomplete="current-password" required></label>
    <button class="btn primary wide">دخول</button>
  </form>
  <p class="muted small">كاچو و بن · الكاشير والمخزون والحسابات</p>
</div><div class="login-art"><b>بن طازة.<br>محمّص النهارده.</b><span>كاچو · مكسرات · عسل</span></div></div>
<?php layout_foot();
