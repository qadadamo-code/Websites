<?php
/**
 * Tasty Bites dashboard v3 actions: payment receipts, deposits, drivers, reviews, members/referrals, gift cards,
 * campaigns, customer profile, receipt designer, payment settings, quick branch controls, sold-out per branch,
 * kitchen screen. Included by api.php before its own switch; unknown actions fall through to it.
 * @var string $a @var bool $post @var array $in @var array $u
 */

function cust_to(array $r): array { return ['phone' => $r['phone'] ?? '', 'email' => $r['email'] ?? '', 'lang' => $r['lang'] ?? 'ar', 'name' => $r['name'] ?? '']; }
function p3_receipt_cfg(): array { return cfg('receipt'); }

switch ($a) {

/* ---------- live poll (extends v2 with deposits, reviews and gift cards waiting for staff) ---------- */
case 'poll':
    $orders = only_branch(zz_load('orders')); $calls = only_branch(zz_load('calls')); $res = only_branch(zz_load('reservations'));
    $newO = array_values(array_filter($orders, fn($o) => empty($o['seen']) && $o['status'] !== 'cancelled'));
    $openC = array_values(array_filter($calls, fn($c) => $c['status'] !== 'done' && strtotime($c['at']) > time() - 6 * 3600));
    $newR = array_values(array_filter($res, fn($r) => empty($r['seen'])));
    $pendingWA = count(array_filter(array_slice(zz_load('outbox'), 0, 400), fn($m) => $m['channel'] === 'whatsapp' && $m['status'] === 'pending'));
    $dep = count(array_filter($res, fn($r) => $r['status'] === 'awaiting_deposit' && ($r['deposit']['status'] ?? '') === 'review'));
    $pay = count(array_filter($orders, fn($o) => ($o['payStatus'] ?? '') === 'review' && $o['status'] !== 'cancelled'));
    $rev = can('reviews') ? count(array_filter(zz_load('reviews'), fn($r) => ($r['status'] ?? '') === 'pending')) : 0;
    $gif = can('gifts') ? count(array_filter(zz_load('giftcards'), fn($g) => $g['status'] === 'pending')) : 0;
    json_out(['ok' => true, 'now' => now_iso(),
        'orders' => array_map(fn($o) => ['id' => $o['id'], 'no' => $o['no'], 'branch' => $o['branch'], 'type' => $o['type'], 'table' => $o['table'] ?? '', 'total' => $o['total'], 'name' => $o['name'], 'at' => $o['at'], 'allergy' => $o['allergy'] ?? ''], array_slice($newO, 0, 20)),
        'calls' => array_map(fn($c) => ['id' => $c['id'], 'branch' => $c['branch'], 'table' => $c['table'], 'kind' => $c['kind'], 'status' => $c['status'], 'note' => $c['note'] ?? '', 'pay' => $c['pay'] ?? '', 'at' => $c['at'], 'seen' => !empty($c['seen'])], $openC),
        'res' => array_map(fn($r) => ['id' => $r['id'], 'code' => $r['code'], 'branch' => $r['branch'], 'name' => $r['name'], 'date' => $r['date'], 'time' => $r['time'], 'guests' => $r['guests'], 'status' => $r['status']], array_slice($newR, 0, 20)),
        'active' => count(array_filter($orders, fn($o) => !in_array($o['status'], ['done', 'cancelled'], true))), 'pendingWA' => $pendingWA,
        'badges' => ['deposits' => $dep, 'payments' => $pay, 'reviews' => $rev, 'gifts' => $gif]]);

/* ---------- uploaded receipts (deny-all folder, streamed to signed-in staff only) ---------- */
case 'receipt.file':
    if (!can_any('orders', 'res', 'gifts')) json_out(['ok' => false], 403);
    $tok = receipt_ok((string)($in['t'] ?? '')); if (!$tok) { http_response_code(404); exit; }
    $ext = pathinfo($tok, PATHINFO_EXTENSION);
    header('Content-Type: ' . (['jpg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp', 'heic' => 'image/heic', 'pdf' => 'application/pdf'][$ext] ?? 'application/octet-stream'));
    header('Content-Disposition: inline; filename="receipt.' . $ext . '"'); header('X-Content-Type-Options: nosniff');
    readfile(receipts_dir() . '/' . $tok); exit;

/* ---------- kitchen screen ---------- */
case 'kitchen':
    need('kitchen');
    $rows = array_values(array_filter(only_branch(zz_load('orders')), fn($o) => in_array($o['status'], ['new', 'confirmed', 'cooking', 'ready'], true) && (empty($o['whenAt']) || (int)$o['whenAt'] - time() < 3600)));
    usort($rows, fn($x, $y) => strcmp($x['at'], $y['at']));
    json_out(['ok' => true, 'now' => now_iso(), 'rows' => array_map(fn($o) => ['id' => $o['id'], 'no' => $o['no'], 'branch' => $o['branch'], 'type' => $o['type'], 'table' => $o['table'] ?? '', 'status' => $o['status'], 'at' => $o['at'],
        'eta' => (int)($o['eta'] ?? 0), 'when' => $o['when'] ?? '', 'notes' => $o['notes'] ?? '', 'allergy' => $o['allergy'] ?? '', 'name' => $o['name'],
        'items' => array_map(fn($l) => ['qty' => $l['qty'], 'nameAr' => $l['nameAr'], 'ch' => $l['ch']['nameAr'] ?? '', 'add' => array_column((array)($l['add'] ?? []), 'nameAr'), 'note' => $l['note'] ?? ''], $o['items'])], array_slice($rows, 0, 60))]);

/* ---------- order payment + driver ---------- */
case 'order.pay':
    need('orders');
    $id = (string)($in['id'] ?? ''); $ok = ($in['verdict'] ?? '') === 'verify'; $o = null;
    zz_tx('orders', function (&$d) use ($id, $ok, &$o) { foreach ($d as &$x) if ($x['id'] === $id && branch_ok($x['branch'])) {
        $x['payStatus'] = $ok ? 'verified' : 'rejected'; $x['paid'] = $ok; $x['history'][] = ['s' => $ok ? 'pay_ok' : 'pay_rejected', 'at' => now_iso(), 'by' => who()]; $o = $x; } });
    if (!$o) json_out(['ok' => false, 'msg' => 'الطلب غير موجود'], 404);
    log_event(who(), "دفع طلب #{$o['no']}: " . ($ok ? 'مؤكد' : 'مرفوض'));
    $msg = ($o['lang'] ?? 'ar') === 'en' ? ($ok ? "Tasty Bites: payment for order #{$o['no']} is confirmed. Thank you!" : "Tasty Bites: we could not verify the transfer for order #{$o['no']}. Please call us or send a clearer screenshot.")
        : ($ok ? "Tasty Bites: اتأكدنا من تحويل طلبك رقم {$o['no']} 🤍 شكرًا ليك" : "Tasty Bites: مقدرناش نأكد تحويل طلب رقم {$o['no']}. كلمنا أو ابعت صورة أوضح للتحويل.");
    json_out(['ok' => true, 'order' => $o, 'wa' => $o['phone'] ? wa_link($o['phone'], $msg) : '']);
case 'order.assign':
    need('orders');
    $id = (string)($in['id'] ?? ''); $drv = null; foreach (zz_load('drivers') as $x) if ($x['id'] === (string)($in['driverId'] ?? '')) $drv = $x;
    $o = null;
    zz_tx('orders', function (&$d) use ($id, $drv, &$o) { foreach ($d as &$x) if ($x['id'] === $id && branch_ok($x['branch'])) {
        $x['driverId'] = $drv['id'] ?? ''; $x['driver'] = $drv['name'] ?? ''; $x['driverPhone'] = $drv['phone'] ?? ''; $x['history'][] = ['s' => 'driver', 'at' => now_iso(), 'by' => who() . ($drv ? ' → ' . $drv['name'] : '')]; $o = $x; } });
    if (!$o) json_out(['ok' => false, 'msg' => 'الطلب غير موجود'], 404);
    $link = $drv ? site_url() . 'driver.php?k=' . $drv['token'] : '';
    $msg = $drv ? "طلب جديد #{$o['no']}\n{$o['name']} {$o['phone']}\n{$o['address']}\nالمطلوب تحصيله: " . money($o['due'] ?? $o['total']) . "\n{$link}" : '';
    json_out(['ok' => true, 'order' => $o, 'wa' => $drv && $drv['phone'] ? wa_link($drv['phone'], $msg) : '']);

/* ---------- booking deposit ---------- */
case 'res.deposit':
    need('res');
    $id = (string)($in['id'] ?? ''); $ok = ($in['verdict'] ?? '') === 'verify'; $r = null;
    zz_tx('reservations', function (&$d) use ($id, $ok, &$r) { foreach ($d as &$x) if ($x['id'] === $id && branch_ok($x['branch']) && !empty($x['deposit'])) {
        $x['deposit']['status'] = $ok ? 'verified' : 'rejected'; $x['deposit']['by'] = who(); $x['deposit']['checkedAt'] = now_iso(); $x['seen'] = true;
        if ($ok && in_array($x['status'], ['awaiting_deposit', 'pending', 'waitlist'], true)) { $x['status'] = 'confirmed'; $x['history'][] = ['s' => 'confirmed', 'at' => now_iso(), 'by' => who() . ' (عربون)']; }
        if (!$ok) $x['history'][] = ['s' => 'deposit_rejected', 'at' => now_iso(), 'by' => who()];
        $r = $x; } });
    if (!$r) json_out(['ok' => false, 'msg' => 'الحجز غير موجود'], 404);
    notify($ok ? 'res_confirmed' : 'res_deposit_rejected', res_vars($r), cust_to($r), ['res' => $id]);
    log_event(who(), "عربون حجز {$r['code']}: " . ($ok ? 'مؤكد' : 'مرفوض'));
    json_out(['ok' => true, 'res' => $r]);
case 'res.promote':
    need('res');
    $id = (string)($in['id'] ?? ''); $r = null; $dep = 0;
    zz_tx('reservations', function (&$d) use ($id, &$r, &$dep) { foreach ($d as &$x) if ($x['id'] === $id && branch_ok($x['branch']) && $x['status'] === 'waitlist') {
        $dep = deposit_for((int)$x['guests']);
        if ($dep > 0) { $x['status'] = 'awaiting_deposit'; $x['deposit'] = ['amount' => $dep, 'status' => 'awaiting', 'receipt' => '', 'method' => 'instapay']; } else $x['status'] = 'confirmed';
        $x['history'][] = ['s' => $x['status'], 'at' => now_iso(), 'by' => who() . ' (من الانتظار)']; $x['seen'] = true; $r = $x; } });
    if (!$r) json_out(['ok' => false, 'msg' => 'الحجز مش في قائمة الانتظار'], 404);
    notify($dep > 0 ? 'res_deposit' : 'res_confirmed', res_vars($r), cust_to($r), ['res' => $id]);
    json_out(['ok' => true, 'res' => $r]);

/* ---------- reviews moderation ---------- */
case 'reviews':
    need('reviews');
    $st = (string)($in['status'] ?? ''); $items = []; foreach (zz_load('items') as $it) $items[$it['id']] = $it['nameAr'];
    $rows = zz_load('reviews');
    if (my_branch() !== '') $rows = array_values(array_filter($rows, fn($r) => ($r['branch'] ?? '') === '' || $r['branch'] === my_branch()));
    if ($st) $rows = array_values(array_filter($rows, fn($r) => ($r['status'] ?? '') === $st));
    foreach ($rows as &$r) $r['itemName'] = $items[$r['item'] ?? ''] ?? '';
    $all = zz_load('reviews'); $ap = array_filter($all, fn($r) => ($r['status'] ?? '') === 'approved');
    json_out(['ok' => true, 'rows' => array_slice($rows, 0, 400), 'stats' => ['pending' => count(array_filter($all, fn($r) => ($r['status'] ?? '') === 'pending')), 'approved' => count($ap),
        'avg' => $ap ? round(array_sum(array_column($ap, 'rating')) / count($ap), 1) : 0], 'points' => (int)cfg('reviews')['points']]);
case 'review.update':
    need('reviews');
    $id = (string)($in['id'] ?? ''); $st = in_array($in['status'] ?? '', ['approved', 'rejected', 'pending'], true) ? $in['status'] : ''; $r = null; $award = false;
    zz_tx('reviews', function (&$d) use ($id, $st, $in, &$r, &$award) { foreach ($d as &$x) if ($x['id'] === $id) {
        if ($st) { if ($st === 'approved' && empty($x['rewarded']) && !empty($x['phone'])) { $award = true; $x['rewarded'] = now_iso(); } $x['status'] = $st; }
        if (isset($in['reply'])) $x['reply'] = clean($in['reply'], 400);
        $x['seen'] = true; $x['by'] = who(); $r = $x; } });
    if (!$r) json_out(['ok' => false, 'msg' => 'التقييم غير موجود'], 404);
    $pts = (int)cfg('reviews')['points'];
    if ($award && $pts > 0) { touch_customer($r['phone'], $r['name'], '', $r['lang'] ?? 'ar'); points_add($r['phone'], $pts, 'review'); notify('review_thanks', ['name' => $r['name'], 'points' => (string)$pts], cust_to($r), ['review' => $id]); }
    zz_cache_bust('reviews');
    json_out(['ok' => true, 'row' => $r]);
case 'review.delete':
    need('reviews'); $id = (string)($in['id'] ?? '');
    zz_tx('reviews', function (&$d) use ($id) { $d = array_values(array_filter($d, fn($x) => $x['id'] !== $id)); });
    zz_cache_bust('reviews');
    json_out(['ok' => true]);

/* ---------- members (customer accounts) + referrals ---------- */
case 'members':
    need('members');
    $q = mb_strtolower(trim((string)($in['q'] ?? ''))); $acc = zz_load('accounts'); $byId = array_column($acc, 'name', 'id');
    $rows = [];
    foreach ($acc as $x) {
        if ($q !== '' && mb_strpos(mb_strtolower($x['name'] . ' ' . $x['phone'] . ' ' . ($x['email'] ?? '') . ' ' . $x['ref']), $q) === false) continue;
        $c = customer($x['phone']); $t = $c ? customer_tier($c) : null;
        $rows[] = ['id' => $x['id'], 'name' => $x['name'], 'phone' => $x['phone'], 'email' => $x['email'] ?? '', 'ref' => $x['ref'], 'referredBy' => $byId[$x['referredBy'] ?? ''] ?? '', 'referredCount' => (int)($x['referredCount'] ?? 0),
            'created' => $x['created'], 'orders' => (int)($c['orders'] ?? 0), 'spent' => (float)($c['spent'] ?? 0), 'points' => (int)($c['points'] ?? 0), 'tier' => $t['nameAr'] ?? '', 'birthday' => $x['birthday'] ?? '', 'allergies' => $x['allergies'] ?? '', 'blocked' => !empty($x['blocked'])];
    }
    usort($rows, fn($x, $y) => strcmp($y['created'], $x['created']));
    json_out(['ok' => true, 'rows' => array_slice($rows, 0, 500), 'count' => count($acc), 'referrals' => array_sum(array_column($rows, 'referredCount')), 'cfg' => cfg('referral')]);
case 'member.block':
    need('members'); $id = (string)($in['id'] ?? ''); $b = boolv($in['blocked'] ?? true);
    zz_tx('accounts', function (&$d) use ($id, $b) { foreach ($d as &$x) if ($x['id'] === $id) $x['blocked'] = $b; });
    json_out(['ok' => true]);

/* ---------- gift cards ---------- */
case 'gifts':
    need('gifts');
    json_out(['ok' => true, 'rows' => array_slice(zz_load('giftcards'), 0, 400), 'cfg' => cfg('giftcards')]);
case 'gift.update':
    need('gifts');
    $id = (string)($in['id'] ?? ''); $do = (string)($in['do'] ?? ''); $g = null; $activated = false;
    zz_tx('giftcards', function (&$d) use ($id, $do, &$g, &$activated) { foreach ($d as &$x) if ($x['id'] === $id) {
        if ($do === 'activate' && $x['status'] === 'pending') { $x['status'] = 'active'; $x['expires'] = date('Y-m-d', strtotime('+' . (int)cfg('giftcards')['days'] . ' days')); $x['activatedBy'] = who(); $activated = true; }
        if ($do === 'cancel') $x['status'] = 'cancelled';
        if ($do === 'reactivate' && $x['status'] === 'cancelled') $x['status'] = 'active';
        $x['seen'] = true; $g = $x; } });
    if (!$g) json_out(['ok' => false, 'msg' => 'الكارت غير موجود'], 404);
    $wa = '';
    if ($activated) {
        notify('gift_card', ['to' => $g['toName'], 'from' => $g['fromName'], 'amount' => money($g['amount']), 'message' => $g['message'], 'code' => $g['code'], 'expires' => $g['expires']], ['phone' => $g['toPhone'], 'email' => '', 'lang' => $g['lang'] ?? 'ar', 'name' => $g['toName']], ['gift' => $id]);
        $wa = wa_link($g['phone'], ($g['lang'] ?? 'ar') === 'en' ? "Tasty Bites: your gift card {$g['code']} for {$g['toName']} is active. We have sent it to them." : "Tasty Bites: كارت الهدية {$g['code']} لـ {$g['toName']} اتفعّل وبعتناه له 🤍");
    }
    log_event(who(), "كارت هدية {$g['code']}: {$do}");
    json_out(['ok' => true, 'row' => $g, 'wa' => $wa]);
case 'gift.create':
    need('gifts');
    $amt = num($in['amount'] ?? 0, 50, 100000); $toName = clean($in['toName'] ?? '', 60); $toPhone = norm_phone((string)($in['toPhone'] ?? ''));
    if ($toName === '' || strlen($toPhone) < 10) json_out(['ok' => false, 'msg' => 'اكتب اسم ورقم المستلم'], 422);
    $g = ['id' => zz_id('g'), 'code' => 'GC-' . strtoupper(zz_code(4)) . '-' . strtoupper(zz_code(4)), 'amount' => $amt, 'balance' => $amt, 'status' => 'active', 'at' => now_iso(),
        'fromName' => clean($in['fromName'] ?? 'Tasty Bites', 60), 'phone' => '', 'email' => '', 'toName' => $toName, 'toPhone' => $toPhone, 'message' => clean($in['message'] ?? '', 300),
        'method' => 'staff', 'receipt' => '', 'lang' => ($in['lang'] ?? 'ar') === 'en' ? 'en' : 'ar', 'expires' => date('Y-m-d', strtotime('+' . (int)cfg('giftcards')['days'] . ' days')), 'uses' => [], 'seen' => true, 'activatedBy' => who()];
    zz_tx('giftcards', function (&$d) use ($g) { array_unshift($d, $g); });
    notify('gift_card', ['to' => $g['toName'], 'from' => $g['fromName'], 'amount' => money($g['amount']), 'message' => $g['message'], 'code' => $g['code'], 'expires' => $g['expires']], ['phone' => $toPhone, 'email' => '', 'lang' => $g['lang'], 'name' => $toName], ['gift' => $g['id']]);
    log_event(who(), "كارت هدية يدوي {$g['code']}");
    json_out(['ok' => true, 'row' => $g]);

/* ---------- drivers ---------- */
case 'drivers':
    need('drivers');
    $rows = only_branch(zz_load('drivers')); $act = [];
    foreach (zz_load('orders') as $o) if (!empty($o['driverId']) && !in_array($o['status'], ['done', 'cancelled'], true)) $act[$o['driverId']] = ($act[$o['driverId']] ?? 0) + 1;
    $today = []; foreach (zz_load('orders') as $o) if (!empty($o['driverId']) && $o['status'] === 'done' && substr($o['at'], 0, 10) === today()) $today[$o['driverId']] = ($today[$o['driverId']] ?? 0) + 1;
    foreach ($rows as &$r) { $r['active'] = !empty($r['active']); $r['open'] = $act[$r['id']] ?? 0; $r['today'] = $today[$r['id']] ?? 0; $r['link'] = site_url() . 'driver.php?k=' . $r['token']; }
    json_out(['ok' => true, 'rows' => $rows]);
case 'driver.save':
    need('drivers');
    $row = (array)($in['row'] ?? []); $name = clean($row['name'] ?? '', 60); $phone = norm_phone((string)($row['phone'] ?? '')); $b = (string)($row['branch'] ?? my_branch());
    if ($name === '' || strlen($phone) < 10) json_out(['ok' => false, 'msg' => 'اكتب اسم ورقم الطيار'], 422);
    if ($b !== '' && (!branch($b) || !branch_ok($b))) json_out(['ok' => false, 'msg' => 'فرع غير مسموح'], 403);
    $saved = zz_tx('drivers', function (&$d) use ($row, $name, $phone, $b) {
        foreach ($d as &$x) if ($x['id'] === ($row['id'] ?? '') && branch_ok((string)($x['branch'] ?? ''))) { $x['name'] = $name; $x['phone'] = $phone; $x['branch'] = $b; $x['active'] = boolv($row['active'] ?? true); if (!empty($row['regen'])) $x['token'] = bin2hex(random_bytes(8)); return $x; }
        $x = ['id' => zz_id('d'), 'name' => $name, 'phone' => $phone, 'branch' => $b, 'active' => true, 'token' => bin2hex(random_bytes(8)), 'created' => now_iso()]; $d[] = $x; return $x;
    });
    json_out(['ok' => true, 'row' => $saved]);
case 'driver.delete':
    need('drivers'); $id = (string)($in['id'] ?? '');
    zz_tx('drivers', function (&$d) use ($id) { $d = array_values(array_filter($d, fn($x) => $x['id'] !== $id || !branch_ok((string)($x['branch'] ?? '')))); });
    json_out(['ok' => true]);

/* ---------- campaigns (segment → outbox / email, optional personal coupon) ---------- */
case 'campaign.preview':
case 'campaign.send':
    need('campaigns');
    $seg = (string)($in['segment'] ?? 'all'); $days = (int)num($in['days'] ?? 30, 1, 3650); $tier = (string)($in['tier'] ?? ''); $br = (string)($in['branch'] ?? '');
    $list = [];
    foreach (zz_load('customers') as $c) {
        if (strlen((string)$c['phone']) < 10 || !empty($c['optout'])) continue;
        if ($br !== '' && ($c['branch'] ?? '') !== $br) continue;
        if (my_branch() !== '' && ($c['branch'] ?? '') !== my_branch()) continue;
        if ($seg === 'inactive' && strtotime((string)($c['last'] ?? $c['first'] ?? 'now')) > time() - $days * 86400) continue;
        if ($seg === 'birthday' && substr((string)($c['birthday'] ?? ''), 5, 2) !== date('m')) continue;
        if ($seg === 'tier') { $t = customer_tier($c); if (($t['id'] ?? '') !== $tier) continue; }
        if ($seg === 'new' && strtotime((string)($c['first'] ?? '')) < time() - $days * 86400) continue;
        if ($seg === 'vip' && (float)($c['spent'] ?? 0) < num($in['minSpent'] ?? 3000)) continue;
        $list[] = $c;
    }
    if ($a === 'campaign.preview') json_out(['ok' => true, 'count' => count($list), 'sample' => array_map(fn($c) => ['name' => $c['name'], 'phone' => $c['phone']], array_slice($list, 0, 8))]);
    $msgAr = trim((string)($in['msgAr'] ?? '')); $msgEn = trim((string)($in['msgEn'] ?? '')) ?: $msgAr;
    if ($msgAr === '') json_out(['ok' => false, 'msg' => 'اكتب نص الرسالة'], 422);
    if (count($list) > 3000) $list = array_slice($list, 0, 3000);
    $cp = (array)($in['coupon'] ?? []); $useCp = !empty($cp['value']); $id = zz_id('k'); $n = 0; $rows = [];
    foreach ($list as $c) {
        $code = $useCp ? issue_reward($c['phone'], ($cp['type'] ?? 'percent') === 'fixed' ? 'fixed' : 'percent', num($cp['value'], 1, 100000), (int)num($cp['days'] ?? 14, 1, 365), num($cp['min'] ?? 0), 'عرض خاص من Tasty Bites', 'A Tasty Bites special offer', 'ZZ') : '';
        $lang = ($c['lang'] ?? 'ar') === 'en' ? 'en' : 'ar';
        $body = fill_tpl(mb_substr(strip_tags($lang === 'en' ? $msgEn : $msgAr), 0, 1000), ['name' => $c['name'], 'code' => $code, 'site' => site_url()]);
        $st = 'pending'; $err = '';
        if (!empty(settings()['wa']['enabled']) && !empty(settings()['wa']['url'])) { [$okw, $err] = send_wa_api($c['phone'], $body); $st = $okw ? 'sent' : 'pending'; }
        $rows[] = ['id' => zz_id('m'), 'at' => now_iso(), 'tpl' => 'campaign', 'channel' => 'whatsapp', 'to' => $c['phone'], 'status' => $st, 'err' => $err, 'subject' => clean($in['title'] ?? 'حملة', 80), 'body' => $body, 'name' => $c['name'], 'wa' => wa_link($c['phone'], $body), 'ref' => ['campaign' => $id]];
        if (!empty($in['email']) && valid_email((string)($c['email'] ?? '')) && !empty(settings()['mail']['enabled'])) send_mail($c['email'], clean($in['title'] ?? 'Tasty Bites', 80), $body, $lang);
        $n++;
    }
    zz_tx('outbox', function (&$d) use ($rows) { $d = array_slice(array_merge(array_reverse($rows), $d), 0, 6000); });
    zz_tx('campaigns', function (&$d) use ($id, $in, $seg, $n, $useCp) { array_unshift($d, ['id' => $id, 'at' => now_iso(), 'by' => who(), 'title' => clean($in['title'] ?? '', 80), 'segment' => $seg, 'count' => $n, 'coupon' => $useCp]); $d = array_slice($d, 0, 200); });
    log_event(who(), "حملة لـ {$n} عميل");
    json_out(['ok' => true, 'count' => $n]);
case 'campaigns':
    need('campaigns'); json_out(['ok' => true, 'rows' => zz_load('campaigns'), 'tiers' => loyalty_cfg()['tiers']]);

/* ---------- customer profile ---------- */
case 'customer.history':
    need('loyalty');
    $p = norm_phone((string)($in['phone'] ?? '')); $c = customer($p); if (!$c) json_out(['ok' => false, 'msg' => 'العميل غير موجود'], 404);
    $orders = array_values(array_filter(zz_load('orders'), fn($o) => $o['phone'] === $p)); $res = array_values(array_filter(zz_load('reservations'), fn($r) => $r['phone'] === $p));
    $fav = []; foreach ($orders as $o) foreach ($o['items'] as $l) $fav[$l['nameAr']] = ($fav[$l['nameAr']] ?? 0) + $l['qty']; arsort($fav);
    $acc = null; foreach (zz_load('accounts') as $x) if ($x['phone'] === $p) $acc = array_diff_key($x, ['hash' => 1]);
    json_out(['ok' => true, 'customer' => $c + ['tier' => customer_tier($c)['nameAr'] ?? ''], 'account' => $acc, 'rewards' => customer_rewards($p), 'fav' => array_slice($fav, 0, 6, true),
        'orders' => array_map(fn($o) => ['id' => $o['id'], 'no' => $o['no'], 'at' => $o['at'], 'total' => $o['total'], 'status' => $o['status'], 'type' => $o['type'], 'branch' => $o['branch']], array_slice($orders, 0, 40)),
        'res' => array_map(fn($r) => ['code' => $r['code'], 'date' => $r['date'], 'time' => $r['time'], 'guests' => $r['guests'], 'status' => $r['status']], array_slice($res, 0, 20))]);
case 'customer.save':
    need('loyalty');
    $p = norm_phone((string)($in['phone'] ?? ''));
    $ok = zz_tx('customers', function (&$all) use ($p, $in) { foreach ($all as &$c) if ($c['phone'] === $p) {
        foreach (['allergies' => 200, 'staffNotes' => 400, 'name' => 80] as $k => $m) if (isset($in[$k])) $c[$k] = clean($in[$k], $m);
        if (isset($in['birthday'])) $c['birthday'] = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)$in['birthday']) ? $in['birthday'] : '';
        if (isset($in['optout'])) $c['optout'] = boolv($in['optout']);
        if (isset($in['vip'])) $c['vip'] = boolv($in['vip']);
        return true; } return false; });
    if (!$ok) json_out(['ok' => false, 'msg' => 'العميل غير موجود'], 404);
    json_out(['ok' => true]);

/* ---------- receipt designer ---------- */
case 'receipt.cfg':
    if (!can_any('orders', 'receipt')) json_out(['ok' => false], 403);
    $b = []; foreach (branches() as $x) $b[$x['id']] = ['nameAr' => $x['nameAr'], 'nameEn' => $x['nameEn'], 'phone' => $x['phone'] ?? '', 'addrAr' => $x['addrAr'] ?? ''];
    json_out(['ok' => true, 'cfg' => p3_receipt_cfg(), 'branches' => $b, 'brand' => settings()['brand'] ?? 'Tasty Bites', 'hotline' => settings()['hotline'] ?? '', 'site' => site_url()]);
case 'receipt.save':
    need('receipt');
    $r = (array)($in['cfg'] ?? []); $d = V3_DEFAULTS['receipt'];
    $cfg = ['width' => in_array((int)($r['width'] ?? 80), [58, 80], true) ? (int)$r['width'] : 80, 'fontSize' => (int)num($r['fontSize'] ?? 12, 9, 18), 'logo' => boolv($r['logo'] ?? true), 'lang' => in_array($r['lang'] ?? 'ar', ['ar', 'en', 'both'], true) ? $r['lang'] : 'ar'];
    foreach (['headerAr', 'headerEn', 'welcomeAr', 'welcomeEn', 'footerAr', 'footerEn', 'taxNo', 'promoAr', 'promoEn'] as $k) $cfg[$k] = mb_substr(trim(strip_tags((string)($r[$k] ?? ''))), 0, 300);
    $cfg['show'] = []; foreach (array_keys($d['show']) as $k) $cfg['show'][$k] = boolv($r['show'][$k] ?? false);
    $s = zz_load('settings'); $s['receipt'] = $cfg; zz_save('settings', $s);
    log_event(who(), 'تصميم الفاتورة');
    json_out(['ok' => true, 'cfg' => $cfg]);

/* ---------- payments, deposit, booking, referral, reviews, gift cards, notes ---------- */
case 'payments.get':
    need('payments');
    $p = cfg('payments'); $p['online']['secretKey'] = ''; $p['online']['hasSecret'] = !empty(cfg('payments')['online']['secretKey']);
    json_out(['ok' => true, 'payments' => $p, 'deposit' => cfg('deposit'), 'booking' => cfg('booking'), 'referral' => cfg('referral'), 'reviews' => cfg('reviews'), 'giftcards' => cfg('giftcards'),
        'notesChips' => cfg('notesChips'), 'allergyAr' => cfg('allergyAr'), 'allergyEn' => cfg('allergyEn')]);
case 'payments.save':
    need('payments');
    $s = zz_load('settings'); $r = $in;
    if (isset($r['payments'])) { $p = (array)$r['payments']; $old = cfg('payments');
        $s['payments'] = ['cash' => boolv($p['cash'] ?? true), 'cardOnDelivery' => boolv($p['cardOnDelivery'] ?? true), 'receiptRequired' => boolv($p['receiptRequired'] ?? true),
            'instapay' => ['enabled' => boolv($p['instapay']['enabled'] ?? false), 'handle' => clean($p['instapay']['handle'] ?? '', 80), 'name' => clean($p['instapay']['name'] ?? '', 60), 'link' => preg_match('~^https://~', (string)($p['instapay']['link'] ?? '')) ? clean($p['instapay']['link'], 300) : ''],
            'vodafone' => ['enabled' => boolv($p['vodafone']['enabled'] ?? false), 'number' => norm_phone((string)($p['vodafone']['number'] ?? '')), 'name' => clean($p['vodafone']['name'] ?? '', 60)],
            'online' => ['enabled' => boolv($p['online']['enabled'] ?? false), 'provider' => clean($p['online']['provider'] ?? '', 30), 'publicKey' => clean($p['online']['publicKey'] ?? '', 200),
                'secretKey' => (string)($p['online']['secretKey'] ?? '') !== '' ? mb_substr((string)$p['online']['secretKey'], 0, 300) : ($old['online']['secretKey'] ?? ''), 'mode' => ($p['online']['mode'] ?? '') === 'live' ? 'live' : 'test']]; }
    if (isset($r['deposit'])) { $x = (array)$r['deposit']; $s['deposit'] = ['enabled' => boolv($x['enabled'] ?? true), 'mode' => ($x['mode'] ?? '') === 'fixed' ? 'fixed' : 'per_guest', 'amount' => num($x['amount'] ?? 100, 0, 100000), 'minGuests' => (int)num($x['minGuests'] ?? 1, 1, 60), 'holdMinutes' => (int)num($x['holdMinutes'] ?? 120, 10, 2880)]; }
    if (isset($r['booking'])) { $x = (array)$r['booking']; $s['booking'] = ['slotMinutes' => (int)num($x['slotMinutes'] ?? 30, 15, 240), 'slotCapacity' => (int)num($x['slotCapacity'] ?? 60, 0, 2000), 'waitlist' => boolv($x['waitlist'] ?? true),
        'events' => array_values(array_map(fn($e) => ['id' => preg_replace('/[^a-z0-9]/', '', strtolower((string)($e['id'] ?? ''))) ?: 'e' . zz_code(3), 'nameAr' => clean($e['nameAr'] ?? '', 60), 'nameEn' => clean($e['nameEn'] ?? '', 60), 'price' => num($e['price'] ?? 0)], array_filter(array_slice((array)($x['events'] ?? []), 0, 10), fn($e) => clean($e['nameAr'] ?? '', 60) !== '')))]; }
    if (isset($r['referral'])) { $x = (array)$r['referral']; $s['referral'] = ['enabled' => boolv($x['enabled'] ?? true), 'pct' => num($x['pct'] ?? 10, 0, 50), 'days' => (int)num($x['days'] ?? 30, 1, 365), 'referrerPoints' => (int)num($x['referrerPoints'] ?? 100, 0, 100000)]; }
    if (isset($r['reviews'])) { $x = (array)$r['reviews']; $s['reviews'] = ['enabled' => boolv($x['enabled'] ?? true), 'points' => (int)num($x['points'] ?? 20, 0, 10000)]; }
    if (isset($r['giftcards'])) { $x = (array)$r['giftcards']; $s['giftcards'] = ['enabled' => boolv($x['enabled'] ?? true), 'amounts' => array_values(array_slice(array_filter(array_map(fn($v) => (float)$v, (array)($x['amounts'] ?? [])), fn($v) => $v > 0), 0, 6)), 'minCustom' => num($x['minCustom'] ?? 200, 0, 100000), 'days' => (int)num($x['days'] ?? 365, 7, 1825)]; }
    if (isset($r['notesChips'])) $s['notesChips'] = array_values(array_slice(array_filter(array_map(fn($c) => ['ar' => clean($c['ar'] ?? '', 40), 'en' => clean($c['en'] ?? ($c['ar'] ?? ''), 40)], (array)$r['notesChips']), fn($c) => $c['ar'] !== ''), 0, 14));
    foreach (['allergyAr', 'allergyEn'] as $k) if (isset($r[$k])) $s[$k] = clean($r[$k], 400);
    zz_save('settings', $s);
    log_event(who(), 'إعدادات الدفع والعربون');
    json_out(['ok' => true]);

/* ---------- quick branch controls + sold out per branch ---------- */
case 'branch.quick':
    if (!can_any('branches', 'soldout')) json_out(['ok' => false, 'msg' => 'العملية دي مش ضمن صلاحياتك'], 403);
    $id = (string)($in['id'] ?? ''); if (!branch_ok($id)) json_out(['ok' => false], 403);
    $b = zz_tx('branches', function (&$d) use ($id, $in) { foreach ($d as &$x) if ($x['id'] === $id) {
        if (isset($in['online'])) $x['online'] = boolv($in['online']);
        if (isset($in['busy'])) $x['busy'] = boolv($in['busy']);
        if (isset($in['extraPrep'])) $x['extraPrep'] = (int)num($in['extraPrep'], 0, 120);
        return $x; } return null; });
    if (!$b) json_out(['ok' => false, 'msg' => 'الفرع غير موجود'], 404);
    log_event(who(), "تحكم سريع: {$b['nameAr']}");
    json_out(['ok' => true, 'row' => ['id' => $b['id'], 'online' => !empty($b['online']), 'busy' => !empty($b['busy']), 'extraPrep' => (int)($b['extraPrep'] ?? 0)]]);
case 'soldout.list':
    need('soldout');
    $cats = []; foreach (zz_load('categories') as $c) $cats[$c['id']] = $c['nameAr'];
    json_out(['ok' => true, 'branch' => my_branch(), 'branches' => array_values(array_map(fn($b) => ['id' => $b['id'], 'nameAr' => $b['nameAr'], 'online' => !empty($b['online']), 'busy' => !empty($b['busy']), 'extraPrep' => (int)($b['extraPrep'] ?? 0)], array_filter(branches(), fn($b) => branch_ok($b['id']) && !empty($b['active'])))),
        'rows' => array_map(fn($it) => ['id' => $it['id'], 'nameAr' => $it['nameAr'], 'cat' => $cats[$it['cat']] ?? '', 'available' => !empty($it['available']), 'offAt' => array_values((array)($it['offAt'] ?? [])), 'image' => $it['image'] ?? ''], array_values(array_filter(zz_load('items'), fn($it) => !empty($it['visible']))))]);
case 'item.soldout':
    need('soldout');
    $id = (string)($in['id'] ?? ''); $b = (string)($in['branch'] ?? ''); $off = boolv($in['off'] ?? true);
    if ($b === '' ? my_branch() !== '' : (!branch($b) || !branch_ok($b))) json_out(['ok' => false, 'msg' => 'فرع غير مسموح'], 403);
    $it = zz_tx('items', function (&$d) use ($id, $b, $off) { foreach ($d as &$x) if ($x['id'] === $id) {
        if ($b === '') $x['available'] = !$off;
        else { $o = array_values(array_diff((array)($x['offAt'] ?? []), [$b])); if ($off) $o[] = $b; $x['offAt'] = $o; }
        return $x; } return null; });
    if (!$it) json_out(['ok' => false, 'msg' => 'الصنف غير موجود'], 404);
    json_out(['ok' => true, 'available' => !empty($it['available']), 'offAt' => array_values((array)($it['offAt'] ?? []))]);
}
