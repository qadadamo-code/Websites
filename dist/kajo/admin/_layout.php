<?php
// Back-office layout (RTL, Kajo & Bon brand, day/night).
declare(strict_types=1);

function nav_items(): array
{
    return [
        ['index.php', 'الرئيسية', null, 'M3 12l9-8 9 8M5 10v10h14V10'],
        ['../pos/', 'شاشة الكاشير', 'pos.sell', 'M3 5h18v11H3zM8 20h8M12 16v4'],
        ['online.php', 'طلبات الموقع', 'online.manage', 'M3 6h18l-2 9H5zM8 20a1 1 0 100-2 1 1 0 000 2zM17 20a1 1 0 100-2 1 1 0 000 2z'],
        ['orders.php', 'الفواتير', 'orders.view', 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6'],
        ['products.php', 'الأصناف والأسعار', 'products.edit', 'M4 7l8-4 8 4-8 4zM4 7v10l8 4 8-4V7'],
        ['stock.php', 'المخزون والدفعات', 'stock.manage', 'M3 7h18M5 7v13h14V7M9 11h6'],
        ['roast.php', 'التحميص والتعبئة', 'roast.manage', 'M12 3c4 3 4 15 0 18M12 3c-4 3-4 15 0 18M6 8c3 2 9 2 12 0'],
        ['offers.php', 'العروض والكوبونات', 'offers.manage', 'M20 12l-8 8-9-9V3h8zM7 7h.01'],
        ['../scale/', 'محطة الميزان', 'scale.use', 'M5 20h14l-2-11H7zM12 9V5M9 5h6'],
        ['labels.php', 'الطباعة والستيكرات', 'stock.manage', 'M4 4h16v10l-6 6H4zM14 20v-6h6'],
        ['reports.php', 'التقارير والأرباح', 'reports.view', 'M4 20V10M10 20V4M16 20v-7M22 20H2'],
        ['finance.php', 'المالية والحسابات', 'finance.view', 'M3 6h18v12H3zM3 10h18M7 15h4'],
        ['hr.php', 'الموظفين والرواتب', 'hr.manage', 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21c0-4 3-6 7-6s7 2 7 6M17 11h5M19.5 8.5v5'],
        ['shifts.php', 'الورديات والدرج', 'shifts.manage', 'M12 7v5l3 2M12 21a9 9 0 110-18 9 9 0 010 18z'],
        ['customers.php', 'العملاء والنقاط', 'customers.manage', 'M16 11a4 4 0 10-8 0 4 4 0 008 0zM4 21c1-4 5-6 8-6s7 2 8 6'],
        ['users.php', 'المستخدمين والصلاحيات', 'users.manage', 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z'],
        ['settings.php', 'الإعدادات', 'settings.manage', 'M12 15a3 3 0 100-6 3 3 0 000 6zM19 12l2-1-2-4-2 1-2-2V4h-4v2L9 8 7 7 5 11l2 1v0l-2 1 2 4 2-1 2 2v2h4v-2l2-2 2 1 2-4z'],
        ['audit.php', 'سجل الحركات', 'audit.view', 'M4 6h16M4 12h16M4 18h10'],
    ];
}

function layout_head(string $title, string $active = ''): void
{
    $u = user();
    $base = kj_base_path();
    ?><!doctype html>
<html lang="ar" dir="rtl" data-theme="light">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title><?= e($title) ?> · كاچو و بن</title>
<link rel="icon" href="<?= $base ?>assets/brand/favicon.svg">
<link rel="stylesheet" href="<?= $base ?>assets/fonts.css">
<link rel="stylesheet" href="<?= $base ?>admin/admin.css?v=<?= KJ_VERSION ?>">
<script>try{if(localStorage.kjTheme==='dark')document.documentElement.dataset.theme='dark'}catch(e){}</script>
</head>
<body>
<?php if ($u): ?>
<aside class="side">
  <a class="side-logo" href="<?= $base ?>admin/"><img src="<?= $base ?>assets/brand/logo-light.svg" alt="كاچو و بن"></a>
  <nav>
    <?php foreach (nav_items() as [$href, $label, $perm, $icon]):
        if ($perm && !can($perm)) continue; ?>
      <a href="<?= $href ?>" class="<?= $active === $href ? 'on' : '' ?>"><svg viewBox="0 0 24 24"><path d="<?= $icon ?>"/></svg><span><?= e($label) ?></span></a>
    <?php endforeach; ?>
  </nav>
  <div class="side-user">
    <b><?= e($u['name']) ?></b><small><?= e(KJ_ROLES[$u['role']][0] ?? $u['role']) ?></small>
    <div class="side-actions"><a href="account.php">حسابي</a><button type="button" class="theme-t" onclick="kjTheme()">نهاري/ليلي</button><a href="logout.php">خروج</a></div>
  </div>
</aside>
<?php endif; ?>
<main class="<?= $u ? 'main' : 'main solo' ?>">
<?php if ($u): ?><header class="top"><button class="menu-t" onclick="document.body.classList.toggle('nav-open')" aria-label="القائمة">☰</button><h1><?= e($title) ?></h1></header><?php endif; ?>
<?php
    if (!empty($_SESSION['flash'])) {
        foreach ($_SESSION['flash'] as [$type, $msg]) echo '<div class="flash ' . e($type) . '">' . e($msg) . '</div>';
        $_SESSION['flash'] = [];
    }
}

function layout_foot(): void
{ ?>
</main>
<script>
function kjTheme(){var d=document.documentElement;d.dataset.theme=d.dataset.theme==='dark'?'light':'dark';try{localStorage.kjTheme=d.dataset.theme}catch(e){}}
document.querySelectorAll('form[data-confirm]').forEach(function(f){f.addEventListener('submit',function(ev){if(!confirm(f.dataset.confirm))ev.preventDefault()})});
</script>
</body></html>
<?php }

function flash(string $msg, string $type = 'ok'): void { $_SESSION['flash'][] = [$type, $msg]; }
function redirect(string $to): never { header('Location: ' . $to); exit; }
function csrf_field(): string { return '<input type="hidden" name="_csrf" value="' . e(csrf_token()) . '">'; }
function post(string $k, $d = '') { return $_POST[$k] ?? $d; }
function sel(array $opts, $cur): string
{
    $h = '';
    foreach ($opts as $v => $l) $h .= '<option value="' . e($v) . '"' . ((string)$v === (string)$cur ? ' selected' : '') . '>' . e($l) . '</option>';
    return $h;
}
function badge(string $status): string
{
    $map = ['paid' => 'ok', 'void' => 'mute', 'refunded' => 'warn', 'refund' => 'warn', 'pending' => 'new', 'accepted' => 'info', 'ready' => 'ok', 'out' => 'info', 'cancelled' => 'mute'];
    return '<span class="badge ' . ($map[$status] ?? '') . '">' . e(KJ_ORDER_STATUS[$status] ?? $status) . '</span>';
}
function date_range(): array
{
    $from = preg_match('/^\d{4}-\d\d-\d\d$/', $_GET['from'] ?? '') ? $_GET['from'] : date('Y-m-d', strtotime('-6 days'));
    $to = preg_match('/^\d{4}-\d\d-\d\d$/', $_GET['to'] ?? '') ? $_GET['to'] : today();
    return [$from, $to, $from . ' 00:00:00', $to . ' 23:59:59'];
}
function range_form(string $from, string $to, string $extra = ''): string
{
    $q = fn($a, $b) => '?from=' . $a . '&to=' . $b;
    $t = today();
    return '<form class="range" method="get">' . $extra . '<label>من <input type="date" name="from" value="' . e($from) . '"></label><label>إلى <input type="date" name="to" value="' . e($to) . '"></label><button class="btn">عرض</button>
      <span class="quick"><a href="' . $q($t, $t) . '">النهارده</a><a href="' . $q(date('Y-m-d', strtotime('-1 day')), date('Y-m-d', strtotime('-1 day'))) . '">امبارح</a><a href="' . $q(date('Y-m-d', strtotime('-6 days')), $t) . '">7 أيام</a><a href="' . $q(date('Y-m-01'), $t) . '">الشهر ده</a></span></form>';
}
