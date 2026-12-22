<?php
/** Tasty Bites dashboard: sign-in + the single-page control room. */
require __DIR__ . '/inc.php';
$err = '';
if (isset($_GET['logout'])) { $_SESSION = []; session_regenerate_id(true); header('Location: ./'); exit; }
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST' && isset($_POST['user'])) {
    if (!hash_equals(csrf(), (string)($_POST['csrf'] ?? ''))) $err = 'انتهت صلاحية الصفحة، جرّب تاني';
    elseif (!rate_ok('login', 8, 900)) $err = 'محاولات كتير، استنى 15 دقيقة';
    else {
        $name = strtolower(trim((string)$_POST['user'])); $ok = null;
        foreach (users_all() as $x) if ($x['user'] === $name && !empty($x['active']) && password_verify((string)($_POST['pass'] ?? ''), $x['hash'])) $ok = $x;
        if ($ok) { session_regenerate_id(true); $_SESSION['uid'] = $ok['id']; $_SESSION['csrf'] = bin2hex(random_bytes(16)); log_event($ok['name'] . ' (' . $ok['user'] . ')', 'تسجيل دخول'); header('Location: ./'); exit; }
        $err = 'اسم المستخدم أو كلمة المرور غلط';
    }
}
$u = me();
?><!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>لوحة تحكم Tasty Bites</title>
<meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="#0b1222">
<link rel="icon" href="../assets/img/logo-navy.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@300;400;500;600;700&family=Manrope:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="admin.css?v=<?= ZZ_VERSION ?>">
<script>try{var t=localStorage.getItem('zz-admin-theme');if(t)document.documentElement.dataset.theme=t;}catch(e){}</script>
</head>
<?php if (!$u): ?>
<body class="login">
  <form class="login-card" method="post" autocomplete="on">
    <img src="../assets/img/logo.svg" alt="Tasty Bites" width="74" height="80">
    <h1>لوحة تحكم Tasty Bites</h1>
    <p class="muted">الطلبات، الحجوزات، الترابيزات، المنيو، العروض والولاء… في مكان واحد</p>
    <?php if ($err): ?><div class="flash bad"><?= e($err) ?></div><?php endif; ?>
    <label>اسم المستخدم<input name="user" required autocomplete="username" dir="ltr" autofocus></label>
    <label>كلمة المرور<input name="pass" type="password" required autocomplete="current-password" dir="ltr"></label>
    <input type="hidden" name="csrf" value="<?= e(csrf()) ?>">
    <button class="b b-main" type="submit">دخول</button>
    <a class="muted" href="../">← الرجوع للموقع</a>
  </form>
</body>
<?php else: ?>
<body data-csrf="<?= e(csrf()) ?>">
  <aside class="side" id="side">
    <a class="side-brand" href="../" target="_blank" rel="noopener"><img src="../assets/img/logo.svg" alt="" width="40" height="44"><span>Tasty Bites<small>CONTROL ROOM</small></span></a>
    <nav class="side-nav" id="nav"></nav>
    <div class="side-foot">
      <div class="side-me"><b><?= e($u['name']) ?></b><small><?= e(ROLES[$u['role']][0] ?? '') ?></small></div>
      <button type="button" class="side-l" id="soundBtn">🔔 <span>الصوت شغال</span></button>
      <button type="button" class="side-l" id="themeBtn">🌓 <span>نهاري / ليلي</span></button>
      <a class="side-l" href="#password">🔑 <span>كلمة المرور</span></a>
      <a class="side-l" href="?logout=1">⎋ <span>خروج</span></a>
    </div>
  </aside>
  <div class="scrim" id="scrim"></div>
  <main class="main">
    <header class="top"><button class="burger" id="burger" type="button" aria-label="القائمة">☰</button><h1 id="title">الرئيسية</h1><div class="top-live" id="live"></div></header>
    <div id="view" class="view"><div class="loading">جاري التحميل…</div></div>
  </main>
  <div class="toasts" id="toasts"></div>
  <div class="modal" id="modal" hidden><div class="modal-card" role="dialog" aria-modal="true"><button class="modal-x" type="button" data-mclose>✕</button><div id="modalBody"></div></div></div>
  <script src="qrcode.js"></script>
  <script src="admin.js?v=<?= ZZ_VERSION ?>"></script>
  <script src="v3.js?v=<?= ZZ_VERSION ?>"></script>
</body>
<?php endif; ?>
</html>
