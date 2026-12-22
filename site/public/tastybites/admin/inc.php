<?php
/** Tasty Bites dashboard core: session, users, roles, CSRF. */
require_once dirname(__DIR__) . '/inc/actions.php';
if (session_status() === PHP_SESSION_NONE) {
    $https = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
    ini_set('session.use_strict_mode', '1');
    session_name($https ? '__Secure-tb_admin' : 'tb_admin');
    $path = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/')), '/') . '/';
    session_set_cookie_params(['lifetime' => 0, 'path' => $path, 'httponly' => true, 'samesite' => 'Lax', 'secure' => $https]);
    session_start();
    $now = time();
    if (!empty($_SESSION['uid']) && ($now - (int)($_SESSION['seen'] ?? $now) > 8 * 3600)) { $_SESSION = []; session_regenerate_id(true); }
    $_SESSION['seen'] = $now;
}
header('X-Robots-Tag: noindex, nofollow');
header('Cache-Control: no-store, private');
header('X-Frame-Options: DENY');

const ROLES = [
    'owner' => ['مدير عام', 'كل الصلاحيات في كل الفروع، بما فيها المستخدمين'],
    'manager' => ['مدير تشغيل', 'كل الفروع وكل الإعدادات ما عدا المستخدمين'],
    'branch' => ['مدير فرع', 'طلبات وحجوزات وترابيزات وعملاء فرعه، وتوفر الأصناف'],
    'staff' => ['كاشير / ويتر / مطبخ', 'الطلبات والحجوزات ونداءات الويتر في فرعه'],
];
const SECTIONS = [
    'owner' => ['dash', 'orders', 'res', 'tables', 'menu', 'branches', 'offers', 'loyalty', 'messages', 'reports', 'users', 'settings'],
    'manager' => ['dash', 'orders', 'res', 'tables', 'menu', 'branches', 'offers', 'loyalty', 'messages', 'reports', 'settings'],
    'branch' => ['dash', 'orders', 'res', 'tables', 'menu', 'loyalty', 'messages', 'reports'],
    'staff' => ['dash', 'orders', 'res', 'tables'],
];
function users_all(): array { return zz_load('users'); }
function me(): ?array {
    static $me = false; if ($me !== false) return $me; $me = null;
    $uid = $_SESSION['uid'] ?? ''; if ($uid === '') return null;
    foreach (users_all() as $u) if ($u['id'] === $uid && !empty($u['active'])) $me = $u;
    return $me;
}
/** Each user has their own permission checklist (v3); older users fall back to their role preset. */
function my_perms(): array { $u = me(); if (!$u) return []; $p = isset($u['perms']) && is_array($u['perms']) ? $u['perms'] : role_perms((string)$u['role']); if ($u['role'] === 'owner') $p = array_values(array_unique(array_merge($p, ['users']))); return array_values(array_intersect(array_keys(PERMS), $p)); }
function can(string $section): bool { return in_array($section, my_perms(), true); }
function can_any(string ...$s): bool { foreach ($s as $x) if (can($x)) return true; return false; }
function my_branch(): string { $u = me(); return in_array($u['role'] ?? '', ['branch', 'staff'], true) ? (string)($u['branch'] ?? '') : ''; }
function branch_ok(string $b): bool { $mb = my_branch(); return $mb === '' || $mb === $b; }
function csrf(): string { if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(16)); return $_SESSION['csrf']; }
function who(): string { $u = me(); return $u ? ($u['name'] . ' (' . $u['user'] . ')') : 'system'; }
