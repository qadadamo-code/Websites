<?php
// Website customer accounts: phone + PIN login, "remember me" token, profile shape for the site.
declare(strict_types=1);

const KJ_MEMBER_COOKIE = 'kajo_m';

function member(): ?array
{
    static $m = false;
    if ($m !== false) return $m;
    $m = null;
    $id = (int)($_SESSION['mid'] ?? 0);
    if (!$id && !empty($_COOKIE[KJ_MEMBER_COOKIE]) && is_string($_COOKIE[KJ_MEMBER_COOKIE])) {
        $raw = (string)qv('SELECT value FROM kv WHERE key=?', ['mtok:' . hash('sha256', $_COOKIE[KJ_MEMBER_COOKIE])]);
        $t = $raw ? json_decode($raw, true) : null;
        if ($t && (int)$t['exp'] > time()) { $id = (int)$t['c']; $_SESSION['mid'] = $id; }
    }
    if ($id) {
        $c = q1('SELECT * FROM customers WHERE id=? AND blocked=0 AND pin_hash IS NOT NULL', [$id]);
        if ($c) $m = $c; else unset($_SESSION['mid']);
    }
    return $m;
}

function member_login(int $cid, bool $remember): void
{
    if (session_status() === PHP_SESSION_ACTIVE) session_regenerate_id(true);
    $_SESSION['mid'] = $cid;
    if ($remember) {
        $tok = bin2hex(random_bytes(24));
        q('INSERT INTO kv(key,value) VALUES(?,?)', ['mtok:' . hash('sha256', $tok), json_encode(['c' => $cid, 'exp' => time() + 180 * 86400])]);
        setcookie(KJ_MEMBER_COOKIE, $tok, ['expires' => time() + 180 * 86400, 'path' => kj_base_path(), 'httponly' => true, 'samesite' => 'Lax',
            'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off']);
    }
}

function member_logout(): void
{
    if (!empty($_COOKIE[KJ_MEMBER_COOKIE]) && is_string($_COOKIE[KJ_MEMBER_COOKIE])) q('DELETE FROM kv WHERE key=?', ['mtok:' . hash('sha256', $_COOKIE[KJ_MEMBER_COOKIE])]);
    setcookie(KJ_MEMBER_COOKIE, '', ['expires' => time() - 3600, 'path' => kj_base_path()]);
    unset($_SESSION['mid']);
}

/** Everything the website shows in "My account". */
function member_public(array $c): array
{
    $cfg = loyalty_cfg();
    [$ti, $tier, $next] = tier_of($c);
    $spent = (int)$c['total_spent'];
    $orders = qall("SELECT id, code, status, total, created_at, track_key, source FROM orders WHERE customer_id=? AND status NOT IN ('void','refund') ORDER BY id DESC LIMIT 15", [$c['id']]);
    $lines = [];
    if ($orders) foreach (qall('SELECT order_id, product_id, recipe_id, name, unit, qty, note FROM order_lines WHERE order_id IN (' . implode(',', array_map(fn($o) => (int)$o['id'], $orders)) . ')') as $l) $lines[(int)$l['order_id']][] = $l;
    return [
        'id' => (int)$c['id'], 'name' => (string)$c['name'], 'phone' => $c['phone'], 'birthday' => (string)$c['birthday'], 'marketing' => (int)$c['marketing'],
        'points' => (int)$c['points'], 'points_value' => (int)$c['points'] * (int)$cfg['point_value'], 'spent' => $spent, 'orders_count' => (int)$c['orders_count'],
        'tier' => ['i' => $ti, 'name' => $tier['name'], 'name_en' => $tier['name_en'] ?? $tier['name'], 'mult' => (float)($tier['mult'] ?? 1)],
        'next' => $next ? ['name' => $next['name'], 'name_en' => $next['name_en'] ?? $next['name'], 'left' => max(0, (int)round((float)$next['min'] * 100) - $spent)] : null,
        'ref_code' => customer_ref_code((int)$c['id']),
        'addresses' => array_map(fn($a) => ['id' => (int)$a['id'], 'label' => $a['label'], 'area' => $a['area'], 'street' => $a['street'], 'building' => $a['building'], 'floor' => $a['floor'],
            'apt' => $a['apt'], 'landmark' => $a['landmark'], 'lat' => $a['lat'] !== null ? (float)$a['lat'] : null, 'lng' => $a['lng'] !== null ? (float)$a['lng'] : null,
            'phone2' => $a['phone2'], 'is_default' => (int)$a['is_default'], 'text' => $a['text'], 'map' => $a['map']], addresses_of((int)$c['id'])),
        'recipes' => array_map('recipe_public', qall('SELECT * FROM recipes WHERE customer_id=? AND active=1 ORDER BY COALESCE(last_at, created_at) DESC', [$c['id']])),
        'orders' => array_map(fn($o) => ['code' => $o['code'], 'status' => $o['status'], 'total' => (int)$o['total'], 'at' => $o['created_at'],
            'track' => $o['track_key'] ? $o['code'] . '.' . $o['track_key'] : null, 'lines' => array_map(fn($l) => ['id' => $l['product_id'] ? (int)$l['product_id'] : null,
                'r' => $l['recipe_id'] ? (int)$l['recipe_id'] : null, 'name' => $l['name'], 'unit' => $l['unit'], 'qty' => (float)$l['qty'], 'note' => (string)$l['note']], $lines[(int)$o['id']] ?? [])], $orders),
        'history' => array_map(fn($h) => ['points' => (int)$h['points'], 'type' => $h['type'], 'label' => KJ_LOYALTY_TYPES[$h['type']] ?? $h['type'], 'at' => $h['at'], 'note' => (string)$h['note']],
            qall('SELECT * FROM loyalty WHERE customer_id=? ORDER BY id DESC LIMIT 20', [$c['id']])),
    ];
}
