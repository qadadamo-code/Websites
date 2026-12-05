<?php
declare(strict_types=1);
require_once __DIR__ . '/_init.php';
$u = require_login();
$first = !empty($_GET['first']) || (int)$u['must_change'];
$next = (string)($_GET['next'] ?? '');
if (!preg_match('#^/[^/]#', $next) || str_contains($next, '//')) $next = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $cur = (string)post('current'); $new = (string)post('new'); $rep = (string)post('repeat');
    if (!password_verify($cur, $u['pass_hash'])) flash('كلمة السر الحالية غلط', 'err');
    elseif (mb_strlen($new) < 8) flash('كلمة السر الجديدة لازم 8 حروف على الأقل', 'err');
    elseif ($new !== $rep) flash('التأكيد مش مطابق', 'err');
    else {
        q('UPDATE users SET pass_hash=?, must_change=0, session_ver=session_ver+1 WHERE id=?', [password_hash($new, PASSWORD_DEFAULT), $u['id']]);
        $_SESSION['sv'] = (int)$u['session_ver'] + 1;
        $pin = trim((string)post('pin'));
        if ($pin !== '' && preg_match('/^\d{4,6}$/', $pin)) q('UPDATE users SET pin_hash=? WHERE id=?', [password_hash($pin, PASSWORD_DEFAULT), $u['id']]);
        audit('password.change', 'user', (int)$u['id']);
        flash('اتغيرت كلمة السر');
        redirect($next ?: 'index.php');
    }
    redirect('account.php' . ($first ? '?first=1' : '') . ($next ? '&next=' . rawurlencode($next) : ''));
}
layout_head('حسابي');
?>
<div class="card narrow">
  <?php if ($first): ?><div class="flash warn">أول دخول: غيّر كلمة السر اللي استلمتها قبل ما تكمل.</div><?php endif; ?>
  <form method="post">
    <?= csrf_field() ?>
    <label>كلمة السر الحالية<input type="password" name="current" required></label>
    <label>كلمة السر الجديدة (8 حروف على الأقل)<input type="password" name="new" minlength="8" required></label>
    <label>تأكيد كلمة السر<input type="password" name="repeat" minlength="8" required></label>
    <?php if (can('pos.refund') || can('pos.discount')): ?>
    <label>PIN للموافقات السريعة على الكاشير (4-6 أرقام، اختياري)<input name="pin" inputmode="numeric" pattern="\d{4,6}"></label>
    <?php endif; ?>
    <button class="btn primary">حفظ</button>
  </form>
</div>
<?php layout_foot();
