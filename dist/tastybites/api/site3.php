<?php
/** Tasty Bites v3 public API: cached boot, receipt uploads, customer accounts, reviews, gift cards, booking deposits, driver page. Included by site.php. */
/** @var string $a @var bool $post @var array $in @var string $lang */

function boot_payload(): array {
    $s = settings(); $l = loyalty_cfg();
    $coupons = [];
    foreach (zz_load('coupons') as $c) if (!empty($c['public']) && !empty($c['active']) && empty($c['phone']) && in_window($c['from'] ?? null, $c['to'] ?? null))
        $coupons[] = ['code' => $c['code'], 'type' => $c['type'], 'value' => (float)$c['value'], 'min' => (float)($c['min'] ?? 0), 'noteAr' => $c['noteAr'] ?? '', 'noteEn' => $c['noteEn'] ?? ''];
    $bk = cfg('booking'); $dep = cfg('deposit'); $gc = cfg('giftcards'); $rf = cfg('referral'); $rv = cfg('reviews');
    return ['ok' => true, 'v' => ZZ_VERSION,
        'config' => ['whatsapp' => $s['whatsapp'] ?? '', 'hotline' => $s['hotline'] ?? '', 'email' => $s['email'] ?? '', 'instagram' => $s['instagram'] ?? '', 'facebook' => $s['facebook'] ?? '',
            'orders' => !empty($s['ordersEnabled']), 'reservations' => !empty($s['reservationsEnabled']), 'charges' => charges(), 'recommend' => array_values((array)($s['recommendIds'] ?? [])),
            'announceAr' => $s['announceAr'] ?? '', 'announceEn' => $s['announceEn'] ?? '', 'pay' => pay_info(), 'notesChips' => cfg('notesChips'),
            'allergyAr' => cfg('allergyAr'), 'allergyEn' => cfg('allergyEn'), 'upsell' => cfg('upsellCats'),
            'deposit' => ['enabled' => !empty($dep['enabled']), 'mode' => $dep['mode'], 'amount' => (float)$dep['amount'], 'minGuests' => (int)$dep['minGuests']],
            'events' => array_values((array)$bk['events']), 'waitlist' => !empty($bk['waitlist']),
            'gift' => ['enabled' => !empty($gc['enabled']), 'amounts' => array_values((array)$gc['amounts']), 'min' => (float)$gc['minCustom']],
            'referral' => ['enabled' => !empty($rf['enabled']), 'pct' => (float)$rf['pct'], 'points' => (int)$rf['referrerPoints']],
            'reviewPoints' => !empty($rv['enabled']) ? (int)$rv['points'] : 0, 'tableOrdering' => !empty($s['tableOrdering'])],
        'loyalty' => ['enabled' => (bool)$l['enabled'], 'welcome' => $l['welcome'], 'points' => $l['points'], 'tiers' => array_map(fn($t) => $t + ['perks' => $t['perks'] ?? (TIER_PERKS[$t['id']] ?? [])], $l['tiers'])],
        'coupons' => $coupons, 'branches' => public_branches(), 'menu' => public_menu(), 'reviews' => public_reviews(18)];
}
function acc_orders(array $acc): array {
    $out = [];
    foreach (zz_load('orders') as $o) if (($o['acc'] ?? '') === $acc['id']) {
        $out[] = ['no' => $o['no'], 'at' => $o['at'], 'track' => $o['track'], 'status' => $o['status'], 'statusAr' => status_label($o['status'], $o['type'], 'ar'), 'statusEn' => status_label($o['status'], $o['type'], 'en'),
            'type' => $o['type'], 'branch' => $o['branch'], 'total' => $o['total'], 'reviewed' => !empty($o['reviewed']),
            'items' => array_map(fn($l) => ['id' => $l['id'], 'nameAr' => $l['nameAr'], 'nameEn' => $l['nameEn'], 'qty' => $l['qty'], 'v' => $l['v'] ?? 1, 'add' => array_column((array)($l['add'] ?? []), 'id'), 'ch' => $l['ch']['id'] ?? '', 'note' => $l['note'] ?? ''], $o['items'])];
        if (count($out) >= 30) break;
    }
    return $out;
}
function acc_res(array $acc): array {
    $out = [];
    foreach (zz_load('reservations') as $r) if (($r['acc'] ?? '') === $acc['id'] || ($r['phone'] === $acc['phone'] && $r['at'] >= $acc['created'])) {
        $out[] = ['code' => $r['code'], 'date' => $r['date'], 'time' => $r['time'], 'guests' => $r['guests'], 'status' => $r['status'], 'branch' => $r['branch'], 'track' => $r['track'], 'deposit' => $r['deposit'] ?? null];
        if (count($out) >= 20) break;
    }
    return $out;
}

switch ($a) {
case 'boot':
    serve_cached_boot('boot_payload');

case 'upload':
    if (!$post) json_out(['ok' => false], 405);
    if (!rate_ok('upload', 20, 900)) json_out(['ok' => false, 'msg' => t2(['محاولات كتير، جرّب بعد شوية', 'Too many uploads, try again shortly'], $lang)], 429);
    [$tok, $err] = save_receipt($_FILES['file'] ?? []);
    if (!$tok) json_out(['ok' => false, 'msg' => t2(['size' => ['الملف أكبر من 6 ميجا', 'File is larger than 6 MB'], 'type' => ['ارفع صورة (JPG / PNG) أو PDF', 'Upload an image (JPG / PNG) or a PDF']][$err] ?? ['تعذّر رفع الملف، جرّب تاني', 'Upload failed, please try again'], $lang)], 422);
    json_out(['ok' => true, 'token' => $tok]);

/* ---------- accounts ---------- */
case 'acc.register':
    if (!$post || stripos((string)($_SERVER['CONTENT_TYPE'] ?? ''), 'application/json') === false) json_out(['ok' => false], 405);
    if (!rate_ok('acc_reg', 6, 3600)) json_out(['ok' => false, 'msg' => t2(['محاولات كتير، جرّب بعد ساعة', 'Too many attempts, try again later'], $lang)], 429);
    $r = acc_register($in); json_out($r, $r['ok'] ? 200 : 422);
case 'acc.login':
    if (!$post || stripos((string)($_SERVER['CONTENT_TYPE'] ?? ''), 'application/json') === false) json_out(['ok' => false], 405);
    if (!rate_ok('acc_login', 10, 900)) json_out(['ok' => false, 'msg' => t2(['محاولات كتير، استنى 15 دقيقة', 'Too many attempts, wait 15 minutes'], $lang)], 429);
    $x = acc_find((string)($in['login'] ?? ''));
    if (!$x || !password_verify((string)($in['pass'] ?? ''), $x['hash']) || !empty($x['blocked'])) json_out(['ok' => false, 'msg' => t2(['الرقم/الإيميل أو كلمة المرور غلط', 'Wrong mobile/email or password'], $lang)], 422);
    acc_session(); session_regenerate_id(true); $_SESSION['acc'] = $x['id'];
    json_out(['ok' => true, 'acc' => acc_public($x)]);
case 'acc.logout':
    acc_session(); $_SESSION = []; session_regenerate_id(true);
    json_out(['ok' => true]);
case 'acc.me':
    $x = acc_current(); header('Cache-Control: no-store, private');
    if (!$x) json_out(['ok' => true, 'acc' => null]);
    json_out(['ok' => true, 'acc' => acc_public($x), 'orders' => acc_orders($x), 'res' => acc_res($x)]);
case 'acc.save':
    if (!$post || stripos((string)($_SERVER['CONTENT_TYPE'] ?? ''), 'application/json') === false) json_out(['ok' => false], 405);
    $x = acc_current(); if (!$x) json_out(['ok' => false, 'msg' => t2(['سجّل دخول الأول', 'Please sign in'], $lang)], 401);
    $email = mb_strtolower(clean($in['email'] ?? ($x['email'] ?? ''), 120));
    if ($email !== '' && !valid_email($email)) json_out(['ok' => false, 'msg' => t2(['الإيميل غير صحيح', 'Invalid email'], $lang)], 422);
    $new = (string)($in['newPass'] ?? '');
    if ($new !== '' && (strlen($new) < 6 || !password_verify((string)($in['pass'] ?? ''), $x['hash']))) json_out(['ok' => false, 'msg' => t2(['كلمة المرور الحالية غلط أو الجديدة قصيرة', 'Current password is wrong or the new one is too short'], $lang)], 422);
    $saved = zz_tx('accounts', function (&$d) use ($x, $in, $email, $new) {
        foreach ($d as &$a) if ($a['id'] === $x['id']) {
            if (isset($in['name']) && clean($in['name'], 80) !== '') $a['name'] = clean($in['name'], 80);
            $a['email'] = $email;
            if (isset($in['birthday'])) $a['birthday'] = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)$in['birthday']) ? $in['birthday'] : '';
            if (isset($in['allergies'])) $a['allergies'] = clean($in['allergies'], 200);
            if (isset($in['addresses'])) $a['addresses'] = array_values(array_slice(array_filter(array_map(fn($ad) => ['label' => clean($ad['label'] ?? '', 30), 'text' => clean($ad['text'] ?? '', 300), 'zone' => clean($ad['zone'] ?? '', 20), 'branch' => clean($ad['branch'] ?? '', 20)], (array)$in['addresses']), fn($ad) => $ad['text'] !== ''), 0, 6));
            if ($new !== '') $a['hash'] = password_hash($new, PASSWORD_DEFAULT);
            return $a;
        }
        return null;
    });
    zz_tx('customers', function (&$all) use ($saved) { foreach ($all as &$c) if ($c['phone'] === $saved['phone']) { $c['allergies'] = $saved['allergies']; $c['birthday'] = $saved['birthday']; if ($saved['email']) $c['email'] = $saved['email']; $c['name'] = $saved['name']; } });
    json_out(['ok' => true, 'acc' => acc_public($saved)]);

/* ---------- reviews ---------- */
case 'reviews':
    json_out(['ok' => true] + public_reviews(40));
case 'review':
    if (!$post) json_out(['ok' => false], 405);
    if (!rate_ok('review', 6, 3600)) json_out(['ok' => false, 'msg' => t2(['شكرًا! استقبلنا تقييماتك، جرّب بعد شوية', 'Thanks! Please try again later'], $lang)], 429);
    if (!empty($in['website'])) json_out(['ok' => true]);
    $rv = cfg('reviews'); if (empty($rv['enabled'])) json_out(['ok' => false, 'msg' => '…'], 422);
    $kind = ($in['kind'] ?? '') === 'dish' ? 'dish' : 'place';
    $rating = (int)($in['rating'] ?? 0); if ($rating < 1 || $rating > 5) json_out(['ok' => false, 'msg' => t2(['اختار عدد النجوم', 'Choose a star rating'], $lang)], 422);
    $item = ''; if ($kind === 'dish') { foreach (zz_load('items') as $it) if ($it['id'] === (string)($in['item'] ?? '')) $item = $it['id']; if ($item === '') json_out(['ok' => false, 'msg' => t2(['اختار الطبق', 'Choose the dish'], $lang)], 422); }
    $acc = acc_current(); $order = null;
    if (!empty($in['k'])) $order = order_by_track((string)$in['k']);
    $name = clean($in['name'] ?? ($acc['name'] ?? ''), 60); if ($name === '') $name = t2(['ضيف Tasty Bites', 'Tasty Bites guest'], $lang);
    $phone = norm_phone((string)($in['phone'] ?? ($acc['phone'] ?? ($order['phone'] ?? ''))));
    $row = ['id' => zz_id('v'), 'at' => now_iso(), 'kind' => $kind, 'item' => $item, 'branch' => branch((string)($in['branch'] ?? ($order['branch'] ?? ''))) ? (string)($in['branch'] ?? $order['branch']) : '',
        'rating' => $rating, 'text' => clean($in['text'] ?? '', 600), 'name' => $name, 'phone' => strlen($phone) >= 10 ? $phone : '', 'order' => $order['id'] ?? '', 'acc' => $acc['id'] ?? '', 'lang' => $lang, 'status' => 'pending', 'seen' => false];
    zz_tx('reviews', function (&$d) use ($row) { array_unshift($d, $row); if (count($d) > 5000) $d = array_slice($d, 0, 5000); });
    if ($order) zz_tx('orders', function (&$d) use ($order) { foreach ($d as &$o) if ($o['id'] === $order['id']) $o['reviewed'] = true; });
    json_out(['ok' => true, 'points' => $row['phone'] ? (int)$rv['points'] : 0]);

/* ---------- gift cards ---------- */
case 'gift.buy':
    if (!$post) json_out(['ok' => false], 405);
    if (!rate_ok('gift', 6, 3600)) json_out(['ok' => false, 'msg' => '…'], 429);
    $gc = cfg('giftcards'); if (empty($gc['enabled'])) json_out(['ok' => false, 'msg' => t2(['كروت الهدايا متوقفة حاليًا', 'Gift cards are paused'], $lang)], 422);
    $amt = (float)($in['amount'] ?? 0); if ($amt < (float)$gc['minCustom'] || $amt > 50000) json_out(['ok' => false, 'msg' => t2(['أقل قيمة ' . (int)$gc['minCustom'] . ' جنيه', 'Minimum ' . (int)$gc['minCustom'] . ' EGP'], $lang)], 422);
    $from = clean($in['fromName'] ?? '', 60); $phone = norm_phone((string)($in['phone'] ?? '')); $toName = clean($in['toName'] ?? '', 60); $toPhone = norm_phone((string)($in['toPhone'] ?? ''));
    if ($from === '' || strlen($phone) < 10 || $toName === '' || strlen($toPhone) < 10) json_out(['ok' => false, 'msg' => t2(['اكتب اسمك ورقمك واسم ورقم اللي هتهاديه', 'Enter your name and mobile, and the recipient\'s'], $lang)], 422);
    $receipt = receipt_ok((string)($in['receipt'] ?? '')); if (!$receipt) json_out(['ok' => false, 'msg' => t2(['ارفع صورة التحويل', 'Upload the transfer screenshot'], $lang)], 422);
    $g = ['id' => zz_id('g'), 'code' => 'GC-' . strtoupper(zz_code(4)) . '-' . strtoupper(zz_code(4)), 'amount' => $amt, 'balance' => $amt, 'status' => 'pending', 'at' => now_iso(),
        'fromName' => $from, 'phone' => $phone, 'email' => clean($in['email'] ?? '', 120), 'toName' => $toName, 'toPhone' => $toPhone, 'message' => clean($in['message'] ?? '', 300),
        'method' => in_array($in['method'] ?? '', ['instapay', 'vodafone'], true) ? $in['method'] : 'instapay', 'receipt' => $receipt, 'lang' => $lang, 'expires' => '', 'uses' => [], 'seen' => false];
    zz_tx('giftcards', function (&$d) use ($g) { array_unshift($d, $g); });
    staff_alert('كارت هدية جديد ' . money($amt), "كارت هدية جديد بقيمة " . money($amt) . "\nمن: {$from} {$phone}\nإلى: {$toName} {$toPhone}\nراجع إيصال التحويل وفعّل الكارت من لوحة التحكم.", null);
    json_out(['ok' => true]);
case 'gift.check':
    if (!rate_ok('giftchk', 20, 600)) json_out(['ok' => false, 'msg' => '…'], 429);
    $g = gift_find((string)($in['code'] ?? ''));
    if (!gift_usable($g)) json_out(['ok' => false, 'msg' => t2(['الكارت غير صالح أو رصيده خلص', 'Not valid or no balance left'], $lang)], 404);
    json_out(['ok' => true, 'balance' => (float)$g['balance'], 'expires' => $g['expires']]);

/* ---------- booking deposit ---------- */
case 'res.deposit':
    if (!$post) json_out(['ok' => false], 405);
    if (!rate_ok('resdep', 10, 900)) json_out(['ok' => false, 'msg' => '…'], 429);
    $k = preg_replace('/[^a-f0-9]/', '', (string)($in['k'] ?? '')); $tok = receipt_ok((string)($in['receipt'] ?? '')); $done = null;
    if (!$tok) json_out(['ok' => false, 'msg' => t2(['ارفع صورة التحويل', 'Upload the transfer screenshot'], $lang)], 422);
    zz_tx('reservations', function (&$d) use ($k, $tok, $in, &$done) {
        foreach ($d as &$r) if ($k !== '' && hash_equals((string)$r['track'], $k) && $r['status'] === 'awaiting_deposit' && !empty($r['deposit'])) {
            $r['deposit']['receipt'] = $tok; $r['deposit']['status'] = 'review'; $r['deposit']['at'] = now_iso(); $r['seen'] = false;
            if (in_array($in['method'] ?? '', ['instapay', 'vodafone'], true)) $r['deposit']['method'] = $in['method'];
            $r['history'][] = ['s' => 'deposit_sent', 'at' => now_iso(), 'by' => 'customer']; $done = $r;
        }
    });
    if (!$done) json_out(['ok' => false, 'msg' => t2(['الحجز ده مش مستني عربون', 'This booking is not waiting for a deposit'], $lang)], 422);
    staff_alert('إيصال عربون ' . $done['code'], "وصل إيصال عربون لحجز {$done['code']} ({$done['name']} {$done['phone']}) بقيمة " . money($done['deposit']['amount']) . ". راجعه وأكّد الحجز من لوحة التحكم.", branch($done['branch']));
    json_out(['ok' => true]);

/* ---------- driver page ---------- */
case 'drv':
case 'drv.status':
    $k = preg_replace('/[^a-z0-9]/', '', strtolower((string)($in['k'] ?? ''))); $drv = null;
    foreach (zz_load('drivers') as $x) if ($k !== '' && !empty($x['active']) && hash_equals((string)$x['token'], $k)) $drv = $x;
    if (!$drv) json_out(['ok' => false, 'msg' => t2(['الرابط غير صالح', 'Invalid link'], $lang)], 404);
    if ($a === 'drv.status') {
        if (!$post) json_out(['ok' => false], 405);
        $s = in_array($in['status'] ?? '', ['out', 'arriving', 'done'], true) ? $in['status'] : '';
        if (!$s) json_out(['ok' => false], 422);
        $o = order_set_status((string)($in['id'] ?? ''), $s, 'driver: ' . $drv['name'], fn($o) => ($o['driverId'] ?? '') === $drv['id'] && !in_array($o['status'], ['done', 'cancelled'], true));
        if (!$o) json_out(['ok' => false, 'msg' => 'الطلب غير متاح'], 404);
        json_out(['ok' => true]);
    }
    $rows = [];
    foreach (zz_load('orders') as $o) if (($o['driverId'] ?? '') === $drv['id'] && (!in_array($o['status'], ['done', 'cancelled'], true) || strtotime($o['at']) > time() - 6 * 3600)) {
        $b = branch($o['branch']);
        $rows[] = ['id' => $o['id'], 'no' => $o['no'], 'status' => $o['status'], 'name' => $o['name'], 'phone' => $o['phone'], 'address' => $o['address'], 'area' => $o['area'] ?? '', 'notes' => $o['notes'] ?? '',
            'due' => (float)($o['due'] ?? $o['total']), 'payment' => $o['payment'] ?? 'cash', 'paid' => !empty($o['paid']) || ($o['payStatus'] ?? '') === 'verified', 'at' => $o['at'], 'branch' => $b['nameAr'] ?? '',
            'items' => array_map(fn($l) => $l['qty'] . '× ' . $l['nameAr'], $o['items'])];
        if (count($rows) >= 30) break;
    }
    header('Cache-Control: no-store');
    json_out(['ok' => true, 'driver' => ['name' => $drv['name']], 'rows' => $rows]);
}
