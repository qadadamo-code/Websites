<?php
// Kajo & Bon «كاچو و بن» — core bootstrap: DB (SQLite via PDO), sessions, auth, permissions, audit, helpers.
declare(strict_types=1);

const KJ_VERSION = '3.5.3';
/** Live GPS tracking of drivers (map, customer sees the driver's spot). Off by owner's request: it only works while the driver's page stays open. */
const KJ_LIVE_TRACKING = false;
define('KJ_ROOT', dirname(__DIR__));
define('KJ_STORAGE', KJ_ROOT . '/storage');

date_default_timezone_set('Africa/Cairo');
mb_internal_encoding('UTF-8');

if (session_status() === PHP_SESSION_NONE && PHP_SAPI !== 'cli') {
    session_name('kajo_sid');
    session_set_cookie_params([
        'lifetime' => 60 * 60 * 14,
        'path' => kj_base_path(),
        'httponly' => true,
        'samesite' => 'Lax',
        'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
    ]);
    session_start();
}

/** URL path of the app root, e.g. "/kajo/". All links are relative to this so the app can move to its own domain. */
function kj_base_path(): string
{
    static $base = null;
    if ($base !== null) return $base;
    $script = str_replace('\\', '/', $_SERVER['SCRIPT_NAME'] ?? '/index.php');
    $file = str_replace('\\', '/', realpath($_SERVER['SCRIPT_FILENAME'] ?? __FILE__) ?: '');
    $root = str_replace('\\', '/', realpath(KJ_ROOT) ?: KJ_ROOT);
    $rel = ltrim(substr($file, strlen($root)), '/'); // e.g. admin/index.php
    $base = $rel !== '' && str_ends_with($script, $rel) ? substr($script, 0, -strlen($rel)) : '/';
    if ($base === '' || $base[-1] !== '/') $base .= '/';
    return $base;
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo) return $pdo;
    if (!is_dir(KJ_STORAGE)) @mkdir(KJ_STORAGE, 0775, true);
    $pdo = new PDO('sqlite:' . KJ_STORAGE . '/kajo.sqlite', null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
    $pdo->exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=8000;');
    require_once __DIR__ . '/schema.php';
    kj_migrate($pdo);
    return $pdo;
}

function q(string $sql, array $args = []): PDOStatement
{
    $st = db()->prepare($sql);
    $st->execute($args);
    return $st;
}
function q1(string $sql, array $args = []): ?array
{
    $r = q($sql, $args)->fetch();
    return $r === false ? null : $r;
}
function qv(string $sql, array $args = [])
{
    $r = q($sql, $args)->fetchColumn();
    return $r === false ? null : $r;
}
function qall(string $sql, array $args = []): array
{
    return q($sql, $args)->fetchAll();
}
function insert(string $table, array $row): int
{
    $cols = array_keys($row);
    q('INSERT INTO ' . $table . ' (' . implode(',', $cols) . ') VALUES (' . implode(',', array_fill(0, count($cols), '?')) . ')', array_values($row));
    return (int)db()->lastInsertId();
}
function update(string $table, int $id, array $row): void
{
    if (!$row) return;
    $set = implode(',', array_map(fn($c) => "$c=?", array_keys($row)));
    q("UPDATE $table SET $set WHERE id=?", [...array_values($row), $id]);
}

function now(): string { return date('Y-m-d H:i:s'); }
function today(): string { return date('Y-m-d'); }
function e($s): string { return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8'); }

/** Money is stored as integer piastres (1 EGP = 100). */
function money(int|float|null $c, bool $cur = true): string
{
    $v = ((int)round((float)$c)) / 100;
    $s = number_format($v, fmod($v, 1.0) == 0.0 ? 0 : 2, '.', ',');
    return $cur ? $s . ' ج.م' : $s;
}
function to_cents($v): int { return (int)round(((float)str_replace(',', '', (string)$v)) * 100); }
function qty_fmt(float $q, string $unit): string
{
    if ($unit === 'kg') return abs($q) < 1 ? round($q * 1000) . ' جم' : rtrim(rtrim(number_format($q, 3, '.', ''), '0'), '.') . ' كجم';
    return rtrim(rtrim(number_format($q, 2, '.', ''), '0'), '.') . ' قطعة';
}

function setting(string $key, $default = null)
{
    static $cache = null;
    if ($cache === null) {
        $cache = [];
        foreach (qall('SELECT key, value FROM settings') as $r) $cache[$r['key']] = json_decode($r['value'], true);
    }
    return array_key_exists($key, $cache) ? $cache[$key] : $default;
}
function set_setting(string $key, $value): void
{
    q('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', [$key, json_encode($value, JSON_UNESCAPED_UNICODE)]);
}

/* ---------------- Auth & permissions ---------------- */

const KJ_PERMS = [
    'pos.sell'         => 'البيع على الكاشير',
    'pos.discount'     => 'خصم أكبر من الحد المسموح',
    'pos.refund'       => 'مرتجع وإلغاء فاتورة مدفوعة',
    'pos.drawer'       => 'فتح الدرج وإيداع/سحب نقدية',
    'pos.price'        => 'تغيير سعر صنف على الكاشير',
    'pos.void'         => 'إلغاء فاتورة فيها أصناف',
    'pos.refund_noreceipt' => 'مرتجع بدون فاتورة',
    'pos.nosale'       => 'فتح الدرج بدون بيع',
    'pos.expense'      => 'مصروف من الدرج',
    'pos.reprint'      => 'إعادة طباعة فاتورة',
    'pos.approve'      => 'الموافقة على عمليات الكاشير (على الجهاز أو من الموبايل)',
    'online.manage'    => 'إدارة طلبات الموقع',
    'products.edit'    => 'إضافة وتعديل الأصناف والأسعار',
    'offers.manage'    => 'العروض والكوبونات والأسعار المخفضة',
    'scale.use'        => 'محطة الميزان وطباعة الستيكرات',
    'stock.manage'     => 'المخزون: استلام وجرد وتسوية',
    'roast.manage'     => 'أوامر التحميص والتعبئة',
    'orders.view'      => 'عرض كل الفواتير',
    'reports.view'     => 'التقارير والأرباح',
    'shifts.manage'    => 'مراجعة وتقفيل كل الورديات',
    'customers.manage' => 'العملاء والنقاط',
    'users.manage'     => 'المستخدمين والصلاحيات',
    'settings.manage'  => 'إعدادات النظام',
    'audit.view'       => 'سجل الحركات',
    'finance.view'     => 'عرض الحسابات والقوائم المالية',
    'finance.manage'   => 'تسجيل المصروفات والموردين والقيود',
    'finance.approve'  => 'اعتماد القيود اليدوية وإقفال الفترات والسنة',
    'finance.setup'    => 'دليل الحسابات وربط الحسابات والفروع ومراكز التكلفة',
    'hr.manage'        => 'الموظفين والحضور والرواتب',
    'delivery.manage'  => 'التوصيل وشركات الطلبات والسائقين والتسويات',
];

const KJ_ROLES = [
    'owner'      => ['المالك', 'كل الصلاحيات'],
    'manager'    => ['مدير الفرع', 'الكاشير والمخزون والتقارير والمرتجعات'],
    'cashier'    => ['كاشير', 'البيع وطلبات الموقع ووردية نفسه'],
    'roaster'    => ['محمّص / مخزن', 'المخزون والتحميص والتعبئة والميزان'],
    'scale'      => ['عامل الميزان', 'محطة الميزان وطباعة الستيكرات فقط'],
    'accountant' => ['محاسب', 'التقارير والفواتير والورديات وسجل الحركات'],
];

const KJ_ROLE_PERMS = [
    'owner'      => ['*'],
    'manager'    => ['pos.sell', 'pos.discount', 'pos.refund', 'pos.drawer', 'pos.price', 'pos.void', 'pos.refund_noreceipt', 'pos.nosale', 'pos.expense', 'pos.reprint', 'pos.approve', 'online.manage', 'products.edit', 'offers.manage', 'scale.use', 'stock.manage', 'roast.manage', 'orders.view', 'reports.view', 'shifts.manage', 'customers.manage', 'audit.view', 'finance.view', 'finance.manage', 'hr.manage', 'delivery.manage'],
    'cashier'    => ['pos.sell', 'pos.drawer', 'pos.nosale', 'pos.expense', 'pos.reprint', 'online.manage', 'scale.use'],
    'roaster'    => ['stock.manage', 'roast.manage', 'scale.use'],
    'scale'      => ['scale.use'],
    'accountant' => ['orders.view', 'reports.view', 'shifts.manage', 'audit.view', 'finance.view', 'finance.manage', 'finance.setup', 'hr.manage'],
];

function user(): ?array
{
    static $u = false;
    if ($u !== false) return $u;
    $id = (int)($_SESSION['uid'] ?? 0);
    $u = $id ? q1('SELECT * FROM users WHERE id=? AND active=1', [$id]) : null;
    if ($u && (int)$u['session_ver'] !== (int)($_SESSION['sv'] ?? -1)) $u = null; // password changed / logged out elsewhere
    return $u;
}
function user_perms(?array $u = null): array
{
    $u = $u ?? user();
    if (!$u) return [];
    static $roleMap = null;
    if ($roleMap === null) { try { $roleMap = setting('role_perms', []) ?: []; } catch (Throwable) { $roleMap = []; } }
    $perms = $roleMap[$u['role']] ?? (KJ_ROLE_PERMS[$u['role']] ?? []);
    $extra = json_decode($u['perms'] ?? '[]', true) ?: [];
    $perms = array_values(array_unique([...$perms, ...$extra]));
    return in_array('*', $perms, true) ? array_keys(KJ_PERMS) : $perms;
}
/** A role's permissions: the owner's matrix (setting role_perms) or the defaults. */
function role_perm_list(string $role): array
{
    $m = setting('role_perms', []) ?: [];
    return $m[$role] ?? (KJ_ROLE_PERMS[$role] ?? []);
}
function can(string $perm, ?array $u = null): bool { return in_array($perm, user_perms($u), true); }

function login_user(array $u): void
{
    session_regenerate_id(true);
    $_SESSION['uid'] = (int)$u['id'];
    $_SESSION['sv'] = (int)$u['session_ver'];
    $_SESSION['csrf'] = bin2hex(random_bytes(16));
    q('UPDATE users SET last_login=? WHERE id=?', [now(), $u['id']]);
    audit('login', 'user', (int)$u['id']);
}

function csrf_token(): string
{
    if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(16));
    return $_SESSION['csrf'];
}
function csrf_check(): void
{
    $t = $_POST['_csrf'] ?? ($_SERVER['HTTP_X_CSRF'] ?? '');
    if (!is_string($t) || !hash_equals(csrf_token(), $t)) {
        if (kj_is_api()) json_out(['ok' => false, 'error' => 'انتهت الجلسة، حدّث الصفحة'], 419);
        http_response_code(419);
        exit('انتهت الجلسة، ارجع وحدّث الصفحة.');
    }
}

function kj_is_api(): bool { return str_contains($_SERVER['SCRIPT_NAME'] ?? '', '/api/'); }

function require_login(): array
{
    $u = user();
    if ($u) return $u;
    if (kj_is_api()) json_out(['ok' => false, 'error' => 'login', 'login' => true], 401);
    header('Location: ' . kj_base_path() . 'admin/login.php?next=' . rawurlencode($_SERVER['REQUEST_URI'] ?? ''));
    exit;
}
function require_perm(string $perm): array
{
    $u = require_login();
    if (!can($perm, $u)) {
        if (kj_is_api()) json_out(['ok' => false, 'error' => 'مش عندك صلاحية لهالعملية'], 403);
        http_response_code(403);
        require_once __DIR__ . '/../admin/_layout.php';
        layout_head('ممنوع');
        echo '<div class="card empty"><h2>مش عندك صلاحية لهالصفحة</h2><p>اطلب من المالك يضيفلك الصلاحية: ' . e(KJ_PERMS[$perm] ?? $perm) . '</p></div>';
        layout_foot();
        exit;
    }
    return $u;
}

function audit(string $action, string $entity = '', ?int $entityId = null, $data = null): void
{
    try {
        insert('audit', [
            'user_id' => (int)($_SESSION['uid'] ?? 0) ?: null,
            'action' => $action,
            'entity' => $entity,
            'entity_id' => $entityId,
            'data' => $data === null ? null : json_encode($data, JSON_UNESCAPED_UNICODE),
            'ip' => $_SERVER['REMOTE_ADDR'] ?? '',
            'at' => now(),
        ]);
    } catch (Throwable $e) { /* never break the flow on audit */ }
}

/* ---------------- JSON helpers ---------------- */

function json_out(array $data, int $code = 200): never
{
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}
function json_in(): array
{
    $raw = file_get_contents('php://input') ?: '';
    $d = json_decode($raw, true);
    return is_array($d) ? $d : [];
}

function rate_limit(string $key, int $max, int $seconds): bool
{
    $k = 'rl:' . $key;
    $row = q1('SELECT value FROM kv WHERE key=?', [$k]);
    $now = time();
    $hits = array_values(array_filter($row ? (json_decode($row['value'], true) ?: []) : [], fn($t) => $t > $now - $seconds));
    if (count($hits) >= $max) return false;
    $hits[] = $now;
    q('INSERT INTO kv(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', [$k, json_encode($hits)]);
    return true;
}

/** Read-only check of a rate_limit() bucket: true while fewer than $max hits in the window (records nothing). */
function rate_check(string $key, int $max, int $seconds): bool
{
    $row = q1('SELECT value FROM kv WHERE key=?', ['rl:' . $key]);
    $now = time();
    return count(array_filter($row ? (json_decode($row['value'], true) ?: []) : [], fn($t) => $t > $now - $seconds)) < $max;
}

function uuid4(): string
{
    $d = random_bytes(16);
    $d[6] = chr((ord($d[6]) & 0x0f) | 0x40);
    $d[8] = chr((ord($d[8]) & 0x3f) | 0x80);
    return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($d), 4));
}
