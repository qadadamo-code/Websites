<?php
// Website customer account API: register/login with phone + PIN, profile, addresses + map location, saved coffee recipes, points.
declare(strict_types=1);
require_once __DIR__ . '/../inc/logic.php';
require_once __DIR__ . '/../inc/member.php';

$a = $_GET['a'] ?? '';
$post = $_SERVER['REQUEST_METHOD'] === 'POST';
if ($post && ($_SERVER['HTTP_X_KAJO'] ?? '') !== '1') json_out(['ok' => false, 'error' => 'bad request'], 400);
$in = $post ? (json_decode((string)file_get_contents('php://input'), true) ?: []) : [];
$ip = $_SERVER['REMOTE_ADDR'] ?? '';
$err = fn(string $msg, int $code = 422) => json_out(['ok' => false, 'error' => $msg], $code);

try {
    if ($a === 'register' && $post) {
        if (!rate_limit('reg:' . $ip, 8, 900)) $err('محاولات كتير، جرب بعد شوية', 429);
        $name = trim(mb_substr((string)($in['name'] ?? ''), 0, 60));
        $phone = norm_phone((string)($in['phone'] ?? ''));
        $pin = (string)($in['pin'] ?? '');
        if ($name === '') $err('اكتب اسمك');
        if (!valid_mobile($phone)) $err('اكتب رقم موبايل مصري صحيح: 11 رقم يبدأ بـ 010 أو 011 أو 012 أو 015');
        if (!preg_match('/^\d{4,6}$/', $pin)) $err('الرقم السري من 4 لـ 6 أرقام');
        if (preg_match('/^(\d)\1+$/', $pin) || in_array($pin, ['1234', '12345', '123456', '4321'], true)) $err('اختار رقم سري أصعب شوية');
        $c = q1('SELECT * FROM customers WHERE phone=?', [$phone]);
        if ($c && $c['pin_hash']) $err('الرقم ده عنده حساب. سجّل دخول', 409);
        if ($c && ((int)$c['orders_count'] > 0 || $c['claim_code'])) {
            // Existing in-store customer: prove it's you with the one-time activation code the cashier/admin gives you.
            // Receipt numbers are sequential (guessable), so they are NOT accepted as proof any more.
            $claim = preg_replace('/\D+/', '', norm_phone((string)($in['claim'] ?? '')));
            if ($claim !== '' && !rate_limit('claim:' . $phone, 5, 3600)) $err('محاولات كتير على الرقم ده، اطلب كود جديد من الكاشير بعد ساعة', 429);
            $ok = $claim !== '' && $c['claim_code'] && hash_equals((string)$c['claim_code'], $claim);
            if (!$ok) json_out(['ok' => false, 'error' => 'الرقم ده متسجل عندنا من المحل. اطلب كود التفعيل من الكاشير واكتبه هنا', 'need_claim' => true], 409);
        }
        $ref = strtoupper(trim((string)($in['ref'] ?? '')));
        $refBy = $ref !== '' ? (int)qv('SELECT id FROM customers WHERE ref_code=?', [$ref]) : 0;
        db()->beginTransaction();
        if (!$c) $cid = insert('customers', ['name' => $name, 'phone' => $phone, 'source' => 'online', 'created_at' => now(), 'updated_at' => now()]);
        else { $cid = (int)$c['id']; q('UPDATE customers SET name=COALESCE(NULLIF(name,\'\'),?) WHERE id=?', [$name, $cid]); }
        $bd = preg_match('/^\d{4}-\d\d-\d\d$/', (string)($in['birthday'] ?? '')) ? $in['birthday'] : null;
        q('UPDATE customers SET pin_hash=?, claim_code=NULL, birthday=COALESCE(?,birthday), referred_by=COALESCE(referred_by,?), updated_at=? WHERE id=?',
            [password_hash($pin, PASSWORD_DEFAULT), $bd, $refBy && $refBy !== $cid ? $refBy : null, now(), $cid]);
        $cfg = loyalty_cfg();
        if ($cfg['enabled'] && (int)$cfg['signup_bonus'] > 0 && !qv("SELECT id FROM loyalty WHERE customer_id=? AND type='signup'", [$cid])) loyalty_add($cid, (int)$cfg['signup_bonus'], 'signup', null, 'هدية فتح الحساب');
        db()->commit();
        audit('member.register', 'customer', $cid);
        member_login($cid, true);
        json_out(['ok' => true, 'me' => member_public(q1('SELECT * FROM customers WHERE id=?', [$cid]))]);
    }

    if ($a === 'login' && $post) {
        $phone = norm_phone((string)($in['phone'] ?? ''));
        if (!rate_limit('mlogin:' . $ip, 10, 900) || !rate_limit('mlogin:' . $phone, 6, 900)) $err('محاولات كتير، جرب بعد ربع ساعة', 429);
        $c = q1('SELECT * FROM customers WHERE phone=? AND blocked=0', [$phone]);
        if (!$c || !$c['pin_hash'] || !password_verify((string)($in['pin'] ?? ''), $c['pin_hash'])) $err('الرقم أو الرقم السري غلط', 401);
        member_login((int)$c['id'], !isset($in['remember']) || !empty($in['remember']));
        json_out(['ok' => true, 'me' => member_public($c)]);
    }

    if ($a === 'logout' && $post) { member_logout(); json_out(['ok' => true]); }

    $m = member();
    if ($a === 'me') json_out(['ok' => true, 'me' => $m ? member_public($m) : null]);
    if (!$m) $err('سجّل دخول الأول', 401);
    $cid = (int)$m['id'];
    $me = fn() => json_out(['ok' => true, 'me' => member_public(q1('SELECT * FROM customers WHERE id=?', [$cid]))]);

    if (!$post) $err('bad request', 400);
    switch ($a) {
        case 'profile':
            $name = trim(mb_substr((string)($in['name'] ?? ''), 0, 60));
            $bd = preg_match('/^\d{4}-\d\d-\d\d$/', (string)($in['birthday'] ?? '')) ? $in['birthday'] : null;
            q('UPDATE customers SET name=?, birthday=COALESCE(birthday,?), marketing=?, updated_at=? WHERE id=?', [$name ?: $m['name'], $bd, !empty($in['marketing']) ? 1 : 0, now(), $cid]);
            $me();
        case 'pin':
            if (!password_verify((string)($in['old'] ?? ''), $m['pin_hash'])) $err('الرقم السري الحالي غلط');
            if (!preg_match('/^\d{4,6}$/', (string)($in['new'] ?? ''))) $err('الرقم السري من 4 لـ 6 أرقام');
            q('UPDATE customers SET pin_hash=? WHERE id=?', [password_hash((string)$in['new'], PASSWORD_DEFAULT), $cid]);
            $me();
        case 'address':
            if (!(int)($in['id'] ?? 0) && (int)qv('SELECT COUNT(*) FROM customer_addresses WHERE customer_id=?', [$cid]) >= 10) $err('أقصى عدد 10 عناوين');
            address_save($cid, $in, (int)($in['id'] ?? 0));
            $me();
        case 'address_del':
            q('DELETE FROM customer_addresses WHERE id=? AND customer_id=?', [(int)($in['id'] ?? 0), $cid]);
            if (!qv('SELECT id FROM customer_addresses WHERE customer_id=? AND is_default=1', [$cid]) && ($first = (int)qv('SELECT id FROM customer_addresses WHERE customer_id=? ORDER BY id LIMIT 1', [$cid]))) address_default($cid, $first);
            $me();
        case 'address_default':
            if (q1('SELECT id FROM customer_addresses WHERE id=? AND customer_id=?', [(int)($in['id'] ?? 0), $cid])) address_default($cid, (int)$in['id']);
            $me();
        case 'recipe':
            recipe_save($cid, $in, (int)($in['id'] ?? 0), 'customer');
            $me();
        case 'recipe_del':
            q('UPDATE recipes SET active=0 WHERE id=? AND customer_id=?', [(int)($in['id'] ?? 0), $cid]);
            $me();
    }
    $err('unknown', 400);
} catch (Throwable $e) {
    if (db()->inTransaction()) db()->rollBack();
    json_out(['ok' => false, 'error' => ($e instanceof RuntimeException && !$e instanceof PDOException) ? $e->getMessage() : 'حصلت مشكلة، جرب تاني'], 422);
}
