<?php
/**
 * Tasty Bites v3: live-storage migration, defaults, opening hours, receipt uploads, customer accounts + referrals,
 * reviews, gift cards, booking deposits / capacity / waitlist, drivers, boot cache.
 * Loaded by core.php. Everything here works on the same JSON storage as v2.
 */
declare(strict_types=1);

const V3_DEFAULTS = [
    'payments' => [
        'cash' => true, 'cardOnDelivery' => true,
        'instapay' => ['enabled' => true, 'handle' => 'tastybites@instapay', 'name' => 'Tasty Bites', 'link' => ''],
        'vodafone' => ['enabled' => true, 'number' => '01000000000', 'name' => 'Tasty Bites'],
        'online' => ['enabled' => false, 'provider' => '', 'publicKey' => '', 'secretKey' => '', 'mode' => 'test'],
        'receiptRequired' => true,
    ],
    'deposit' => ['enabled' => true, 'mode' => 'per_guest', 'amount' => 100, 'minGuests' => 1, 'holdMinutes' => 120],
    'booking' => ['slotMinutes' => 30, 'slotCapacity' => 60, 'waitlist' => true, 'events' => [
        ['id' => 'cake', 'nameAr' => 'تورتة عيد ميلاد', 'nameEn' => 'Birthday cake', 'price' => 0],
        ['id' => 'decor', 'nameAr' => 'ديكور وبالونات', 'nameEn' => 'Decoration & balloons', 'price' => 0],
        ['id' => 'flowers', 'nameAr' => 'بوكيه ورد على الترابيزة', 'nameEn' => 'Flowers on the table', 'price' => 0],
        ['id' => 'private', 'nameAr' => 'ركن خاص للمناسبة', 'nameEn' => 'Private corner', 'price' => 0],
    ]],
    'referral' => ['enabled' => true, 'pct' => 10, 'days' => 30, 'referrerPoints' => 100],
    'reviews' => ['enabled' => true, 'points' => 20],
    'giftcards' => ['enabled' => true, 'amounts' => [500, 1000, 2000, 3000], 'minCustom' => 200, 'days' => 365],
    'receipt' => [
        'width' => 80, 'fontSize' => 12, 'logo' => true, 'lang' => 'ar',
        'headerAr' => 'Tasty Bites', 'headerEn' => 'Tasty Bites',
        'welcomeAr' => 'أهلاً بيك في Tasty Bites 🤍', 'welcomeEn' => 'Welcome to Tasty Bites',
        'footerAr' => "شكرًا لزيارتك\nThe tasty side of life", 'footerEn' => "Thank you for your visit\nThe tasty side of life",
        'taxNo' => '', 'promoAr' => '', 'promoEn' => '',
        'show' => ['no' => true, 'date' => true, 'branch' => true, 'type' => true, 'table' => true, 'customer' => true, 'phone' => true, 'address' => true,
            'notes' => true, 'addons' => true, 'discounts' => true, 'service' => true, 'vat' => true, 'delivery' => true, 'payment' => true, 'cashier' => true, 'qr' => true],
    ],
    'notesChips' => [
        ['ar' => 'بدون بصل', 'en' => 'No onion'], ['ar' => 'بدون هالابينو', 'en' => 'No jalapeños'], ['ar' => 'بدون شطة', 'en' => 'No chilli'],
        ['ar' => 'بدون مخلل', 'en' => 'No pickles'], ['ar' => 'الصوص على جنب', 'en' => 'Sauce on the side'],
        ['ar' => 'سبايسي زيادة', 'en' => 'Extra spicy'], ['ar' => 'ملح خفيف', 'en' => 'Less salt'],
    ],
    'allergyAr' => 'عندك حساسية من أي أكل؟ بلّغنا في الملاحظات قبل ما تأكد الطلب، والمطبخ هيتعامل معاها بعناية.',
    'allergyEn' => 'Any food allergy? Tell us in the notes before you confirm and the kitchen will take care of it.',
    'upsellCats' => ['appetizers', 'drinks'],
    'tablePage' => ['kinds' => ['waiter', 'water', 'napkins', 'bill', 'clean', 'cutlery', 'other']],
];
const TIER_PERKS = [
    'silver' => [['ar' => 'نقطة على كل 10 جنيه', 'en' => '1 point per 10 EGP'], ['ar' => 'هدية في عيد ميلادك', 'en' => 'A birthday gift']],
    'gold' => [['ar' => 'خصم 5% دائم على كل طلب', 'en' => '5% off every order'], ['ar' => 'أولوية في الحجز', 'en' => 'Booking priority'], ['ar' => 'حلو مجاني في عيد ميلادك', 'en' => 'Free dessert on your birthday']],
    'black' => [['ar' => 'خصم 10% دائم على كل طلب', 'en' => '10% off every order'], ['ar' => 'ترابيزة مضمونة في الويك إند', 'en' => 'Guaranteed weekend table'], ['ar' => 'دعوة لتذوق الأطباق الجديدة', 'en' => 'Invites to new-menu tastings']],
];

function cfg(string $k) {
    $s = settings();
    $d = V3_DEFAULTS[$k] ?? null;
    if (!array_key_exists($k, $s)) return $d;
    return is_array($d) && is_array($s[$k]) && array_keys($d) !== range(0, count($d) - 1) ? array_replace_recursive($d, $s[$k]) : $s[$k];
}

/* ================= migration (runs once per schema bump, never wipes orders/users) ================= */
function zz_v3_migrate(): void {
    $meta = zz_load('meta');
    if ((int)($meta['schema'] ?? 2) >= 3) return;
    $lock = fopen(ZZ_STORAGE . '/migrate.lock', 'c'); flock($lock, LOCK_EX);
    $meta = zz_load('meta');
    if ((int)($meta['schema'] ?? 2) < 3) {
        $v3 = json_decode((string)@file_get_contents(ZZ_ROOT . '/data/v3-menu.json'), true) ?: ['items' => [], 'branches' => []];
        $items = zz_load('items');
        foreach ($items as &$it) {
            $m = $v3['items'][$it['id']] ?? null; if (!$m) continue;
            foreach (['descAr', 'descEn', 'tags', 'addons', 'choice'] as $k) if (isset($m[$k]) && $m[$k] !== null) $it[$k] = $m[$k];
            if (!empty($m['image']) && (empty($it['image']) || strpos((string)$it['image'], 'assets/img/') === 0)) $it['image'] = $m['image'];
        }
        unset($it); zz_save('items', $items);
        $br = zz_load('branches');
        foreach ($br as &$b) { $m = $v3['branches'][$b['id']] ?? null; if ($m) foreach ($m as $k => $v) $b[$k] = $v; }
        unset($b); zz_save('branches', $br);
        $s = zz_load('settings');
        foreach (V3_DEFAULTS as $k => $v) if (!array_key_exists($k, $s)) $s[$k] = $v;
        $s['tableOrdering'] = false;
        if (!empty($s['loyalty']['tiers'])) foreach ($s['loyalty']['tiers'] as &$t) if (empty($t['perks'])) $t['perks'] = TIER_PERKS[$t['id']] ?? [];
        unset($t);
        zz_save('settings', $s);
        $tpl = zz_load('templates');
        foreach (v3_templates() as $k => $t) if (!isset($tpl[$k])) $tpl[$k] = $t;
        zz_save('templates', $tpl);
        foreach (['accounts', 'reviews', 'giftcards', 'drivers'] as $k) if (!is_file(ZZ_STORAGE . "/$k.json")) zz_save($k, []);
        $users = zz_load('users');
        foreach ($users as &$u) if (!isset($u['perms'])) $u['perms'] = role_perms((string)$u['role']);
        unset($u); zz_save('users', $users);
        $meta['schema'] = 3; zz_save('meta', $meta);
    }
    flock($lock, LOCK_UN); fclose($lock);
}
const PERMS = [
    'dash' => 'الرئيسية', 'orders' => 'الطلبات', 'kitchen' => 'شاشة المطبخ', 'res' => 'الحجوزات والعربون', 'tables' => 'الترابيزات ونداءات الخدمة',
    'menu' => 'المنيو والأسعار', 'soldout' => 'خلص النهارده (توفر الأصناف)', 'branches' => 'الفروع ومناطق التوصيل', 'offers' => 'العروض والكوبونات',
    'loyalty' => 'العملاء والولاء', 'members' => 'الأعضاء والإحالات', 'reviews' => 'التقييمات', 'gifts' => 'كروت الهدايا', 'campaigns' => 'الحملات',
    'drivers' => 'الدليفري', 'messages' => 'الرسائل', 'reports' => 'التقارير', 'payments' => 'الدفع والعربون', 'receipt' => 'تصميم الفاتورة',
    'discount' => 'عمل خصم يدوي على الطلب', 'users' => 'المستخدمين والصلاحيات', 'settings' => 'الإعدادات العامة',
];
function role_perms(string $role): array {
    $all = array_keys(PERMS);
    return [
        'owner' => $all,
        'manager' => array_values(array_diff($all, ['users'])),
        'branch' => ['dash', 'orders', 'kitchen', 'res', 'tables', 'soldout', 'loyalty', 'reviews', 'drivers', 'messages', 'reports', 'discount'],
        'staff' => ['dash', 'orders', 'kitchen', 'res', 'tables'],
    ][$role] ?? ['dash', 'orders'];
}
function v3_templates(): array {
    return [
        'res_deposit' => ['titleAr' => 'طلب العربون لتأكيد الحجز', 'channels' => ['email', 'whatsapp'], 'enabled' => true,
            'subjectAr' => 'Tasty Bites | خطوة أخيرة لتأكيد حجزك {code}', 'subjectEn' => 'Tasty Bites | One last step to confirm {code}',
            'bodyAr' => "أهلاً {name}،\nحجزك في فرع {branch} يوم {date} الساعة {time} لـ {guests} أشخاص محجوز مبدئيًا.\nلتأكيده حوّل عربون {deposit} (بيتخصم من الفاتورة) وارفع صورة التحويل من هنا:\n{manage}",
            'bodyEn' => "Hello {name},\nYour table at {branch} on {date} at {time} for {guests} is on hold.\nTo confirm, transfer a {deposit} deposit (deducted from your bill) and upload the receipt here:\n{manage}"],
        'res_deposit_rejected' => ['titleAr' => 'مشكلة في إيصال العربون', 'channels' => ['whatsapp', 'email'], 'enabled' => true,
            'subjectAr' => 'Tasty Bites | محتاجين نراجع إيصال العربون {code}', 'subjectEn' => 'Tasty Bites | We need to check your deposit {code}',
            'bodyAr' => "{name}، مقدرناش نأكد إيصال العربون لحجز {code}. ارفع صورة أوضح أو كلمنا على {branchPhone}:\n{manage}",
            'bodyEn' => "{name}, we could not verify the deposit receipt for booking {code}. Please upload a clearer one or call {branchPhone}:\n{manage}"],
        'res_waitlist' => ['titleAr' => 'قائمة الانتظار', 'channels' => ['whatsapp', 'email'], 'enabled' => true,
            'subjectAr' => 'Tasty Bites | إنت على قائمة الانتظار', 'subjectEn' => 'Tasty Bites | You are on the waitlist',
            'bodyAr' => "{name}، المواعيد يوم {date} الساعة {time} في {branch} كاملة حاليًا، وسجلناك في قائمة الانتظار. أول ما ترابيزة تفضى هنكلمك على طول.",
            'bodyEn' => "{name}, {branch} is fully booked on {date} at {time}. You are on the waitlist and we will message you as soon as a table frees up."],
        'gift_card' => ['titleAr' => 'كارت هدية للمستلم', 'channels' => ['whatsapp', 'email'], 'enabled' => true,
            'subjectAr' => '🎁 {from} بعتلك كارت هدية من Tasty Bites', 'subjectEn' => '🎁 {from} sent you a Tasty Bites gift card',
            'bodyAr' => "أهلاً {to} 🤍\n{from} بعتلك كارت هدية من Tasty Bites بقيمة {amount}.\n{message}\n\nالكود: {code}\nاستخدمه في الطلب أونلاين أو في أي فرع. صالح لحد {expires}.\n{site}",
            'bodyEn' => "Hello {to},\n{from} sent you a Tasty Bites gift card worth {amount}.\n{message}\n\nCode: {code}\nUse it online or at any branch. Valid until {expires}.\n{site}"],
        'review_thanks' => ['titleAr' => 'شكر على التقييم', 'channels' => ['whatsapp'], 'enabled' => true,
            'subjectAr' => 'Tasty Bites | شكرًا على تقييمك', 'subjectEn' => 'Tasty Bites | Thank you for your review',
            'bodyAr' => "شكرًا يا {name} على تقييمك 🤍 اتنشر على موقعنا وكسبت {points} نقطة.",
            'bodyEn' => "Thank you {name} for your review. It is now live and you earned {points} points."],
        'call_ack' => ['titleAr' => 'تأكيد نداء الترابيزة', 'channels' => [], 'enabled' => false, 'subjectAr' => '', 'subjectEn' => '', 'bodyAr' => '', 'bodyEn' => ''],
    ];
}

/* ================= boot cache (the menu/branches/config JSON) ================= */
function zz_cache_bust(string $name): void {
    if (in_array($name, ['items', 'categories', 'branches', 'settings', 'coupons', 'reviews'], true)) @unlink(ZZ_STORAGE . '/cache-boot.json');
}
/** Serve the cached boot JSON with an ETag so phones revalidate in a few bytes. Built on demand by $build. */
function serve_cached_boot(callable $build): void {
    $f = ZZ_STORAGE . '/cache-boot.json';
    $json = is_file($f) && time() - (int)filemtime($f) < 600 ? (string)file_get_contents($f) : '';
    if ($json === '') { $json = json_encode($build(), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES); $tmp = $f . '.' . bin2hex(random_bytes(3)); @file_put_contents($tmp, $json); @rename($tmp, $f); }
    $etag = '"' . substr(md5($json), 0, 16) . '"';
    header('Cache-Control: public, max-age=20, stale-while-revalidate=300');
    header('ETag: ' . $etag);
    if (trim((string)($_SERVER['HTTP_IF_NONE_MATCH'] ?? '')) === $etag) { http_response_code(304); exit; }
    header('Content-Type: application/json; charset=utf-8');
    if (!headers_sent() && extension_loaded('zlib') && !ini_get('zlib.output_compression') && strpos((string)($_SERVER['HTTP_ACCEPT_ENCODING'] ?? ''), 'gzip') !== false) {
        header('Content-Encoding: gzip'); header('Vary: Accept-Encoding'); echo gzencode($json, 6); exit;
    }
    echo $json; exit;
}

/* ================= opening hours ================= */
function hm(string $t): int { return preg_match('/^(\d{1,2}):(\d{2})$/', $t, $m) ? ((int)$m[1] * 60 + (int)$m[2]) % 1440 : -1; }
/** Is the branch open at $ts (handles hours that cross midnight, e.g. 08:00 → 04:00). */
function branch_open(array $b, ?int $ts = null): bool {
    $o = hm((string)($b['open'] ?? '')); $c = hm((string)($b['close'] ?? ''));
    if ($o < 0 || $c < 0 || $o === $c) return true;
    $ts = $ts ?? time(); $m = (int)date('G', $ts) * 60 + (int)date('i', $ts);
    return $c > $o ? ($m >= $o && $m < $c) : ($m >= $o || $m < $c);
}
/** Next timestamp (within 24h) for an HH:MM, at least $minAhead minutes from now. */
function next_at(string $hhmm, int $minAhead = 0): ?int {
    $m = hm($hhmm); if ($m < 0) return null;
    $t = strtotime(date('Y-m-d') . ' ' . sprintf('%02d:%02d', intdiv($m, 60), $m % 60));
    if ($t < time() + $minAhead * 60 - 60) $t += 86400;
    return $t;
}

/* ================= receipt uploads (payment screenshots, PDFs) ================= */
function receipts_dir(): string {
    $d = ZZ_UPLOADS . '/receipts';
    if (!is_dir($d)) @mkdir($d, 0755, true);
    if (!is_file($d . '/.htaccess')) @file_put_contents($d . '/.htaccess', "Require all denied\nDeny from all\n");
    return $d;
}
/** Save an uploaded receipt; returns [token, error]. Images (jpg/png/webp/heic) or PDF, max 6 MB. */
function save_receipt(array $f): array {
    if (($f['error'] ?? 1) !== UPLOAD_ERR_OK) return ['', 'upload'];
    if ((int)$f['size'] > 6 * 1024 * 1024) return ['', 'size'];
    $mime = function_exists('finfo_open') ? (string)finfo_file(finfo_open(FILEINFO_MIME_TYPE), $f['tmp_name']) : (string)(@getimagesize($f['tmp_name'])['mime'] ?? '');
    $ext = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'image/heic' => 'heic', 'image/heif' => 'heic', 'application/pdf' => 'pdf'][$mime] ?? '';
    if ($ext === '') return ['', 'type'];
    if ($ext !== 'pdf' && $ext !== 'heic' && !@getimagesize($f['tmp_name'])) return ['', 'type'];
    $tok = date('ymd') . '-' . bin2hex(random_bytes(12)) . '.' . $ext;
    if (!move_uploaded_file($f['tmp_name'], receipts_dir() . '/' . $tok)) return ['', 'save'];
    return [$tok, ''];
}
function receipt_ok(string $tok): string {
    $tok = basename($tok);
    return preg_match('/^\d{6}-[a-f0-9]{24}\.(jpg|png|webp|heic|pdf)$/', $tok) && is_file(receipts_dir() . '/' . $tok) ? $tok : '';
}

/* ================= customer accounts ================= */
function acc_session(): void {
    if (session_status() !== PHP_SESSION_NONE) return;
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    ini_set('session.use_strict_mode', '1');
    session_name($https ? '__Secure-tb_c' : 'tb_c');
    $path = rtrim(preg_replace('#/(api|admin)$#', '', str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/'))), '/') . '/';
    session_set_cookie_params(['lifetime' => 60 * 60 * 24 * 60, 'path' => $path, 'httponly' => true, 'samesite' => 'Lax', 'secure' => $https]);
    session_start();
}
function acc_current(): ?array {
    if (session_status() === PHP_SESSION_NONE && !isset($_COOKIE['tb_c']) && !isset($_COOKIE['__Secure-tb_c'])) return null;
    acc_session();
    $id = (string)($_SESSION['acc'] ?? ''); if ($id === '') return null;
    foreach (zz_load('accounts') as $a) if ($a['id'] === $id && empty($a['blocked'])) return $a;
    return null;
}
function acc_find(string $login): ?array {
    $login = trim(mb_strtolower($login)); $p = norm_phone($login);
    foreach (zz_load('accounts') as $a) if (($p !== '' && strlen($p) >= 10 && $a['phone'] === $p) || ($login !== '' && mb_strtolower((string)($a['email'] ?? '')) === $login)) return $a;
    return null;
}
function acc_by_ref(string $code): ?array { $code = strtoupper(trim($code)); if ($code === '') return null; foreach (zz_load('accounts') as $a) if (($a['ref'] ?? '') === $code) return $a; return null; }
function acc_public(array $a): array {
    $L = loyalty_summary($a['phone']); $cfg = loyalty_cfg(); $c = customer($a['phone']);
    $tiers = $cfg['tiers']; usort($tiers, fn($x, $y) => (int)$x['minOrders'] <=> (int)$y['minOrders']);
    $next = null; foreach ($tiers as $t) if ((int)($c['orders'] ?? 0) < (int)$t['minOrders']) { $next = ['nameAr' => $t['nameAr'], 'nameEn' => $t['nameEn'], 'need' => (int)$t['minOrders'] - (int)($c['orders'] ?? 0), 'minOrders' => (int)$t['minOrders']]; break; }
    $curTier = $L['tier'] ? array_values(array_filter($tiers, fn($t) => $t['id'] === $L['tier']['id']))[0] ?? null : null;
    return ['id' => $a['id'], 'name' => $a['name'], 'phone' => $a['phone'], 'email' => $a['email'] ?? '', 'ref' => $a['ref'], 'birthday' => $a['birthday'] ?? '', 'allergies' => $a['allergies'] ?? '',
        'addresses' => array_values((array)($a['addresses'] ?? [])), 'since' => $a['created'], 'referred' => (int)($a['referredCount'] ?? 0),
        'loyalty' => $L + ['spent' => (float)($c['spent'] ?? 0), 'next' => $next, 'perks' => $curTier['perks'] ?? (TIER_PERKS[$L['tier']['id'] ?? 'silver'] ?? TIER_PERKS['silver'])],
        'history' => array_slice((array)($c['history'] ?? []), 0, 12)];
}
function acc_register(array $in): array {
    $lang = ($in['lang'] ?? 'ar') === 'en' ? 'en' : 'ar';
    $name = clean($in['name'] ?? '', 80); $phone = norm_phone((string)($in['phone'] ?? '')); $email = mb_strtolower(clean($in['email'] ?? '', 120)); $pass = (string)($in['pass'] ?? '');
    if ($name === '' || strlen($phone) < 10) return ['ok' => false, 'msg' => t2(['اكتب اسمك ورقم موبايل صحيح', 'Enter your name and a valid mobile'], $lang)];
    if ($email !== '' && !valid_email($email)) return ['ok' => false, 'msg' => t2(['الإيميل غير صحيح', 'Invalid email'], $lang)];
    if (strlen($pass) < 6) return ['ok' => false, 'msg' => t2(['كلمة المرور 6 حروف أو أرقام على الأقل', 'Password must be at least 6 characters'], $lang)];
    $ref = acc_by_ref((string)($in['ref'] ?? ''));
    if (!empty($in['ref']) && !$ref) return ['ok' => false, 'msg' => t2(['كود الدعوة غير صحيح', 'Invalid referral code'], $lang)];
    $acc = zz_tx('accounts', function (&$d) use ($name, $phone, $email, $pass, $ref) {
        foreach ($d as $a) if ($a['phone'] === $phone || ($email !== '' && mb_strtolower((string)($a['email'] ?? '')) === $email)) return null;
        do { $code = 'Z' . strtoupper(zz_code(6)); $dup = false; foreach ($d as $a) if ($a['ref'] === $code) $dup = true; } while ($dup);
        $a = ['id' => zz_id('a'), 'name' => $name, 'phone' => $phone, 'email' => $email, 'hash' => password_hash($pass, PASSWORD_DEFAULT), 'ref' => $code,
            'referredBy' => $ref['id'] ?? '', 'referredCount' => 0, 'created' => now_iso(), 'addresses' => [], 'allergies' => '', 'birthday' => ''];
        $d[] = $a; return $a;
    });
    if (!$acc) return ['ok' => false, 'msg' => t2(['الرقم أو الإيميل ده عليه حساب، سجّل دخول', 'This mobile or email already has an account, please sign in'], $lang)];
    touch_customer($phone, $name, $email, $lang);
    $gift = '';
    $r = cfg('referral');
    if ($ref && !empty($r['enabled'])) {
        $cu = customer($phone);
        if (!$cu || (int)($cu['orders'] ?? 0) === 0) {
            $gift = issue_reward($phone, 'percent', (float)$r['pct'], (int)$r['days'], 0, 'هدية دعوة: خصم على أول طلب', 'Referral gift: off your first order', 'REF');
            zz_tx('accounts', function (&$d) use ($ref) { foreach ($d as &$a) if ($a['id'] === $ref['id']) $a['referredCount'] = (int)($a['referredCount'] ?? 0) + 1; });
        }
    }
    acc_session(); session_regenerate_id(true); $_SESSION['acc'] = $acc['id'];
    return ['ok' => true, 'acc' => acc_public($acc), 'gift' => $gift];
}

/* ================= reviews ================= */
/** Approved dish ratings: [itemId => [avg, count]]. */
function dish_ratings(): array {
    $out = [];
    foreach (zz_load('reviews') as $r) if (($r['status'] ?? '') === 'approved' && ($r['kind'] ?? '') === 'dish' && !empty($r['item'])) { $out[$r['item']][0] = ($out[$r['item']][0] ?? 0) + (int)$r['rating']; $out[$r['item']][1] = ($out[$r['item']][1] ?? 0) + 1; }
    foreach ($out as $k => $v) $out[$k] = [round($v[0] / $v[1], 1), $v[1]];
    return $out;
}
function public_reviews(int $n = 24): array {
    $rows = []; $sum = 0; $cnt = 0;
    foreach (zz_load('reviews') as $r) if (($r['status'] ?? '') === 'approved') {
        if (($r['kind'] ?? '') === 'place') { $sum += (int)$r['rating']; $cnt++; }
        if (count($rows) < $n) $rows[] = ['kind' => $r['kind'], 'item' => $r['item'] ?? '', 'branch' => $r['branch'] ?? '', 'rating' => (int)$r['rating'], 'text' => $r['text'], 'name' => $r['name'], 'at' => substr($r['at'], 0, 10), 'verified' => !empty($r['order']), 'reply' => $r['reply'] ?? ''];
    }
    return ['rows' => $rows, 'avg' => $cnt ? round($sum / $cnt, 1) : 0, 'count' => $cnt];
}

/* ================= gift cards ================= */
function gift_find(string $code): ?array { $code = strtoupper(trim($code)); foreach (zz_load('giftcards') as $g) if ($g['code'] === $code) return $g; return null; }
function gift_usable(?array $g): bool { return $g && $g['status'] === 'active' && (float)$g['balance'] > 0 && (empty($g['expires']) || $g['expires'] >= today()); }

/* ================= bookings: capacity, deposit ================= */
function slot_load(string $branch, string $date, string $time, string $skipId = ''): int {
    $bk = cfg('booking'); $win = max(15, (int)$bk['slotMinutes']); $t = strtotime("$date $time"); $sum = 0;
    foreach (zz_load('reservations') as $r) {
        if ($r['branch'] !== $branch || $r['date'] !== $date || $r['id'] === $skipId) continue;
        if (!in_array($r['status'], ['pending', 'confirmed', 'seated', 'awaiting_deposit'], true)) continue;
        if (abs(strtotime($r['date'] . ' ' . $r['time']) - $t) < $win * 60) $sum += (int)$r['guests'];
    }
    return $sum;
}
function deposit_for(int $guests): float {
    $d = cfg('deposit'); if (empty($d['enabled']) || $guests < (int)$d['minGuests']) return 0;
    return $d['mode'] === 'fixed' ? (float)$d['amount'] : (float)$d['amount'] * $guests;
}
function pay_info(): array {
    $p = cfg('payments');
    return ['instapay' => !empty($p['instapay']['enabled']) ? ['handle' => $p['instapay']['handle'], 'name' => $p['instapay']['name'], 'link' => $p['instapay']['link'] ?? ''] : null,
        'vodafone' => !empty($p['vodafone']['enabled']) ? ['number' => $p['vodafone']['number'], 'name' => $p['vodafone']['name']] : null,
        'cash' => !empty($p['cash']), 'cardOnDelivery' => !empty($p['cardOnDelivery']), 'online' => !empty($p['online']['enabled']) && !empty($p['online']['publicKey'])];
}

/* ================= shared order status change (dashboard + driver page) ================= */
function order_set_status(string $id, string $s, string $by, ?callable $guard = null): ?array {
    if (!isset(STATUS[$s])) return null;
    $before = null; $after = null;
    zz_tx('orders', function (&$d) use ($id, $s, $by, $guard, &$before, &$after) {
        foreach ($d as &$o) if ($o['id'] === $id && (!$guard || $guard($o))) {
            $before = $o; $o['status'] = $s; $o['seen'] = true; $o['history'][] = ['s' => $s, 'at' => now_iso(), 'by' => $by];
            if ($s === 'done' && empty($o['completedAt'])) $o['completedAt'] = now_iso();
            $after = $o;
        }
    });
    if (!$after) return null;
    if ($s === 'done' && empty($before['completedAt'])) order_completed($after);
    elseif ($s !== $before['status'] && $after['phone'] !== '' && in_array($s, (array)(settings()['notifyStatuses'] ?? ['confirmed', 'cooking', 'ready', 'out', 'arriving', 'cancelled']), true))
        notify('order_status', order_vars($after), ['phone' => $after['phone'], 'email' => $after['email'] ?? '', 'lang' => $after['lang'] ?? 'ar', 'name' => $after['name']], ['order' => $id]);
    return $after;
}
/** Referral reward for the inviter, once, when the invited customer's first order is completed. */
function referral_on_first_order(string $phone): void {
    $r = cfg('referral'); if (empty($r['enabled']) || (int)$r['referrerPoints'] <= 0) return;
    $acc = null; foreach (zz_load('accounts') as $a) if ($a['phone'] === norm_phone($phone)) $acc = $a;
    if (!$acc || empty($acc['referredBy']) || !empty($acc['refPaid'])) return;
    $inv = null; foreach (zz_load('accounts') as $a) if ($a['id'] === $acc['referredBy']) $inv = $a;
    zz_tx('accounts', function (&$d) use ($acc) { foreach ($d as &$a) if ($a['id'] === $acc['id']) $a['refPaid'] = now_iso(); });
    if (!$inv) return;
    points_add($inv['phone'], (int)$r['referrerPoints'], 'referral: ' . $acc['name']);
}
