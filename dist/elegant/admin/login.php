<?php
require __DIR__ . '/inc.php';

/**
 * First-run key. While no admin account exists, a random key is written once into storage (never served to the web).
 * The owner reads it in the hosting file manager and types it below, so a visitor who finds this page first cannot
 * create the account. The file is removed as soon as the account exists.
 */
function setup_key_file(): string { return EB_STORAGE . '/setup-key.php'; }
function setup_key(): string {
    $f = setup_key_file();
    if (!is_file($f) && ($h = @fopen($f, 'x'))) {
        $abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; $k = '';
        for ($i = 0; $i < 16; $i++) $k .= ($i && $i % 4 === 0 ? '-' : '') . $abc[random_int(0, 31)];
        fwrite($h, "<?php http_response_code(404); exit; ?>\nSetup key:\n$k\n"); fclose($h);
    }
    $lines = preg_split('/\R/', trim((string)@file_get_contents($f)));
    return strtoupper(preg_replace('/[^A-Za-z0-9]/', '', (string)end($lines)));
}

$setup = !admin_exists();
$setupKey = $setup ? setup_key() : '';
$err = '';
// brute-force guard: 6 failed attempts per IP per 15 minutes
$rlFile = EB_STORAGE . '/rl_login_' . md5($_SERVER['REMOTE_ADDR'] ?? 'x') . '.json';
$fails = array_filter(json_decode((string)@file_get_contents($rlFile), true) ?: [], fn($t) => $t > time() - 900);

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST' && csrf_ok()) {
    $user = trim((string)($_POST['user'] ?? ''));
    $pass = (string)($_POST['pass'] ?? '');
    if ($setup) {
        $given = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', (string)($_POST['key'] ?? '')));
        if (count($fails) >= 6) $err = 'محاولات كتير. استنى ربع ساعة وحاول تاني.';
        elseif (strlen($setupKey) !== 16) $err = 'ملف مفتاح الإعداد ما اتعملش. اتأكد إن فولدر storage يقبل الكتابة وافتح الصفحة تاني.';
        elseif (!hash_equals($setupKey, $given)) {
            $fails[] = time(); @file_put_contents($rlFile, json_encode(array_values($fails)));
            $err = 'مفتاح الإعداد غير صحيح';
        }
        elseif (mb_strlen($user) < 3) $err = 'اسم المستخدم 3 حروف على الأقل';
        elseif (strlen($pass) < 8) $err = 'كلمة المرور 8 حروف على الأقل';
        elseif ($pass !== ($_POST['pass2'] ?? '')) $err = 'كلمتا المرور غير متطابقتين';
        else {
            file_put_contents(admin_file(), json_encode(['user' => $user, 'hash' => password_hash($pass, PASSWORD_DEFAULT), 'created' => date('c')]));
            @unlink(setup_key_file()); @unlink($rlFile);
            session_regenerate_id(true);
            $_SESSION['eb_admin'] = $user; $_SESSION['eb_admin_ip'] = $_SERVER['REMOTE_ADDR'] ?? '';
            flash('تم إنشاء حساب الإدارة. أهلاً بيك!');
            back('index.php');
        }
    } elseif (count($fails) >= 6) {
        $err = 'محاولات كتير. استنى ربع ساعة وحاول تاني.';
    } else {
        $a = json_decode((string)file_get_contents(admin_file()), true);
        if (hash_equals($a['user'], $user) && password_verify($pass, $a['hash'])) {
            @unlink($rlFile);
            session_regenerate_id(true);
            $_SESSION['eb_admin'] = $user; $_SESSION['eb_admin_ip'] = $_SERVER['REMOTE_ADDR'] ?? '';
            back('index.php');
        }
        $fails[] = time(); @file_put_contents($rlFile, json_encode(array_values($fails)));
        $err = 'بيانات الدخول غير صحيحة';
    }
}
if (!$setup && is_admin()) back('index.php');
?><!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>دخول · لوحة إليجانس</title><link rel="stylesheet" href="admin.css?v=<?= EB_VERSION ?>"><link rel="icon" href="../assets/img/brand/favicon.svg"></head>
<body class="auth">
<form class="auth__card" method="post">
  <img src="../assets/img/brand/logo-gold.png" alt="Elegance Boutique">
  <h1><?= $setup ? 'إنشاء حساب الإدارة' : 'تسجيل الدخول' ?></h1>
  <?php if ($setup): ?><p class="muted">أول مرة؟ اختار اسم مستخدم وكلمة مرور قوية. الحساب ده هو اللي هيدير المتجر.</p><?php endif; ?>
  <input type="hidden" name="csrf" value="<?= e(csrf()) ?>">
  <?php if ($setup): ?><label>مفتاح الإعداد<input name="key" required autocomplete="off" autocapitalize="characters" dir="ltr" placeholder="XXXX-XXXX-XXXX-XXXX" value="<?= e($_POST['key'] ?? '') ?>"><small>افتح ملف <bdi dir="ltr">storage/setup-key.php</bdi> من مدير الملفات في الاستضافة وانسخ المفتاح اللي في آخر سطر.</small></label><?php endif; ?>
  <label>اسم المستخدم<input name="user" required autocomplete="username" value="<?= e($_POST['user'] ?? '') ?>"></label>
  <label>كلمة المرور<input name="pass" type="password" required autocomplete="<?= $setup ? 'new-password' : 'current-password' ?>"></label>
  <?php if ($setup): ?><label>تأكيد كلمة المرور<input name="pass2" type="password" required autocomplete="new-password"></label><?php endif; ?>
  <?php if ($err): ?><p class="err"><?= e($err) ?></p><?php endif; ?>
  <button class="btn btn--gold"><?= $setup ? 'إنشاء الحساب' : 'دخول' ?></button>
</form>
</body></html>
