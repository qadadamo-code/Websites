<?php
require dirname(__DIR__) . '/api/inc.php';
session_name('onairadm');
session_set_cookie_params(['httponly' => true, 'secure' => !empty($_SERVER['HTTPS']), 'samesite' => 'Strict']);
session_start();
header('X-Frame-Options: DENY');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');
if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(16));
function h($s) { return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8'); }
function rl_file() { return ONAIR_DIR . '/ratelimit.json'; }
function rl_get() { $f = rl_file(); $d = is_file($f) ? json_decode((string)file_get_contents($f), true) : []; return is_array($d) ? $d : []; }
function rl_put($d) { if (!is_dir(ONAIR_DIR)) { mkdir(ONAIR_DIR, 0750, true); file_put_contents(ONAIR_DIR . '/.htaccess', "Require all denied\nDeny from all\n"); } file_put_contents(rl_file(), json_encode($d), LOCK_EX); }

$msg = ''; $err = '';
$ip = substr(hash('sha256', $_SERVER['REMOTE_ADDR'] ?? ''), 0, 16);
if (isset($_GET['out'])) { $_SESSION = []; session_destroy(); header('Location: ./'); exit; }

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
    if (!hash_equals($_SESSION['csrf'], (string)($_POST['_t'] ?? ''))) { $err = 'انتهت صلاحية الصفحة، أعد المحاولة.'; }
    elseif (isset($_POST['pass'])) {
        $rl = rl_get(); $now = time();
        $rl[$ip] = array_values(array_filter($rl[$ip] ?? [], fn($t) => $t > $now - 900));
        if (count($rl[$ip]) >= 6) $err = 'محاولات كثيرة. انتظر 15 دقيقة.';
        elseif (password_verify((string)$_POST['pass'], ONAIR_HASH)) { session_regenerate_id(true); $_SESSION['ok'] = 1; $_SESSION['csrf'] = bin2hex(random_bytes(16)); header('Location: ./'); exit; }
        else { $rl[$ip][] = $now; rl_put($rl); usleep(random_int(300000, 700000)); $err = 'كلمة المرور غير صحيحة.'; }
    } elseif (!empty($_SESSION['ok'])) {
        $d = onair_get();
        foreach (['ticker_ar', 'ticker_en', 'offer_ar', 'offer_en', 'reward_ar', 'reward_en'] as $k) $d[$k] = mb_substr(trim((string)($_POST[$k] ?? '')), 0, 1500);
        $link = trim((string)($_POST['offer_link'] ?? ''));
        $d['offer_link'] = preg_match('#^https://#', $link) ? mb_substr($link, 0, 300) : '';
        $d['offer_on'] = !empty($_POST['offer_on']);
        $d['reward_at'] = max(1, min(11, (int)($_POST['reward_at'] ?? 6)));
        $d['era'] = in_array($_POST['era'] ?? '', ['now', '50s', '70s', '80s', '2000s', 'future'], true) ? $_POST['era'] : 'now';
        $secs = ['wall', 'cinema', 'live', 'tapes', 'mkTape', 'fm', 'crew', 'book'];
        $d['hide'] = array_values(array_intersect($secs, (array)($_POST['hide'] ?? [])));
        $px = preg_replace('/\D/', '', (string)($_POST['meta_pixel'] ?? ''));
        $d['meta_pixel'] = substr($px, 0, 20);
        $ga = strtoupper(trim((string)($_POST['ga_id'] ?? '')));
        $d['ga_id'] = preg_match('/^G-[A-Z0-9]{4,14}$/', $ga) ? $ga : '';
        $d['updated'] = gmdate('c');
        onair_put($d);
        $msg = 'تم الحفظ. يظهر التغيير على الموقع خلال دقيقة.';
    }
}
$in = !empty($_SESSION['ok']);
$d = onair_get();
$labels = ['wall' => 'غرفة التحكم', 'cinema' => 'السينما', 'live' => 'على الهواء الآن', 'tapes' => 'الكاسيتات', 'mkTape' => 'سجّل شريطك', 'fm' => 'بلانيت FM', 'crew' => 'خلف الكواليس', 'book' => 'حجز المكالمة'];
?><!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>لوحة تحكم Planet ON AIR</title>
<link rel="icon" href="../a/planet-mark-light.webp">
<style>
body{margin:0;font-family:system-ui,"Segoe UI",Tahoma,sans-serif;background:#0b1a2e;color:#e8f1ee}
.wrap{max-width:860px;margin:0 auto;padding:28px 18px 60px}
h1{font-size:24px;margin:0 0 4px}h1 em{color:#92C5B4;font-style:normal}
.top{display:flex;align-items:center;gap:14px;margin-bottom:22px}.top img{width:40px}.top a{margin-inline-start:auto;color:#92C5B4}
fieldset{border:1px solid rgba(146,197,180,.3);padding:16px 18px;margin:0 0 18px}legend{color:#92C5B4;font-weight:700;padding:0 6px}
label{display:block;font-size:13px;color:#a9bdc6;margin:10px 0 6px}
input[type=text],input[type=number],input[type=password],textarea,select{width:100%;box-sizing:border-box;background:#081626;border:1px solid #2a4056;color:#fff;padding:10px 12px;font:inherit;font-size:14px}
textarea{min-height:90px}
.row{display:grid;grid-template-columns:1fr 1fr;gap:14px}
.chk{display:inline-flex;align-items:center;gap:6px;margin:6px 14px 6px 0;color:#e8f1ee;font-size:14px}
button{background:#92C5B4;color:#0b1a2e;border:0;padding:12px 26px;font-weight:700;font-size:15px;cursor:pointer}
.msg{background:#143659;border:1px solid #92C5B4;padding:10px 14px;margin-bottom:16px}.err{background:#4a1820;border-color:#ff6f8e}
small.n{display:block;color:#7f95a1;font-size:12px;margin-top:4px}
.login{max-width:360px;margin:12vh auto;text-align:center}.login input{text-align:center;margin:14px 0}
@media(max-width:600px){.row{grid-template-columns:1fr}}
</style></head><body><div class="wrap">
<?php if (!$in): ?>
<form class="login" method="post"><img src="../a/planet-mark-light.webp" alt="" width="56"><h1>Planet <em>ON AIR</em></h1><p>لوحة التحكم</p>
<?php if ($err): ?><div class="msg err"><?= h($err) ?></div><?php endif; ?>
<input type="hidden" name="_t" value="<?= h($_SESSION['csrf']) ?>"><input type="password" name="pass" placeholder="كلمة المرور" autocomplete="current-password" required autofocus><button>دخول</button></form>
<?php else: ?>
<div class="top"><img src="../a/planet-mark-light.webp" alt=""><div><h1>لوحة تحكم <em>Planet ON AIR</em></h1><small class="n">آخر حفظ: <?= h($d['updated'] ?: 'لم يُحفظ بعد') ?></small></div><a href="?out=1">خروج</a></div>
<?php if ($msg): ?><div class="msg"><?= h($msg) ?></div><?php endif; ?><?php if ($err): ?><div class="msg err"><?= h($err) ?></div><?php endif; ?>
<form method="post"><input type="hidden" name="_t" value="<?= h($_SESSION['csrf']) ?>">
<fieldset><legend>شريط الأخبار العاجلة</legend>
<div class="row"><div><label>عربي (سطر لكل خبر)</label><textarea name="ticker_ar" dir="rtl"><?= h($d['ticker_ar']) ?></textarea></div>
<div><label>English (one line each)</label><textarea name="ticker_en" dir="ltr"><?= h($d['ticker_en']) ?></textarea></div></div>
<small class="n">اتركه فارغًا ليبقى الشريط الافتراضي (الخدمات).</small></fieldset>
<fieldset><legend>عرض خاص (شريط أعلى الموقع)</legend>
<label class="chk"><input type="checkbox" name="offer_on" value="1" <?= $d['offer_on'] ? 'checked' : '' ?>> إظهار العرض</label>
<div class="row"><div><label>نص العرض بالعربي</label><input type="text" name="offer_ar" dir="rtl" value="<?= h($d['offer_ar']) ?>"></div>
<div><label>Offer text (English)</label><input type="text" name="offer_en" dir="ltr" value="<?= h($d['offer_en']) ?>"></div></div>
<label>رابط الزر (https فقط، فارغ = واتساب)</label><input type="text" name="offer_link" dir="ltr" value="<?= h($d['offer_link']) ?>"></fieldset>
<fieldset><legend>مكافأة الأسرار</legend>
<label>عدد الأسرار المطلوب لفتح المكافأة (من 11)</label><input type="number" name="reward_at" min="1" max="11" value="<?= (int)$d['reward_at'] ?>">
<div class="row"><div><label>نص المكافأة بالعربي</label><input type="text" name="reward_ar" dir="rtl" value="<?= h($d['reward_ar']) ?>"></div>
<div><label>Reward text (English)</label><input type="text" name="reward_en" dir="ltr" value="<?= h($d['reward_en']) ?>"></div></div></fieldset>
<fieldset><legend>الأقسام والمظهر</legend>
<label>إخفاء أقسام</label><?php foreach ($labels as $k => $v): ?><label class="chk"><input type="checkbox" name="hide[]" value="<?= h($k) ?>" <?= in_array($k, $d['hide'], true) ? 'checked' : '' ?>> <?= h($v) ?></label><?php endforeach; ?>
<label>الحقبة الافتراضية للزائر الجديد</label><select name="era"><?php foreach (['now' => 'اليوم', '50s' => 'الخمسينيات', '70s' => 'السبعينيات', '80s' => 'الثمانينيات', '2000s' => 'التسعينيات والألفينات', 'future' => 'المستقبل'] as $k => $v): ?><option value="<?= $k ?>" <?= $d['era'] === $k ? 'selected' : '' ?>><?= $v ?></option><?php endforeach; ?></select></fieldset>
<fieldset><legend>القياس والإعلانات</legend>
<div class="row"><div><label>Meta Pixel ID</label><input type="text" name="meta_pixel" dir="ltr" value="<?= h($d['meta_pixel']) ?>"></div>
<div><label>Google Analytics (G-XXXX)</label><input type="text" name="ga_id" dir="ltr" value="<?= h($d['ga_id']) ?>"></div></div>
<small class="n">عند إضافة المعرّف يبدأ الموقع بإرسال الأحداث: فتح واتساب، طلب شريط، حجز مكالمة، الأسرار.</small></fieldset>
<button>حفظ</button></form>
<?php endif; ?></div></body></html>
