<?php
/** Tasty Bites — the public actions shared by the site, the table QR page and the pre-order page. */
require_once __DIR__ . '/core.php';

function t2(array $pair, string $lang): string { return $pair[$lang === 'en' ? 1 : 0] ?? $pair[0]; }

/** Create an online / table / pre-order order. Returns ['ok'=>true,'order'=>...] or ['ok'=>false,'msg'=>...]. */
function create_order(array $in): array {
    $lang = ($in['lang'] ?? 'ar') === 'en' ? 'en' : 'ar';
    $s = settings();
    $table = null; $res = null; $acc = acc_current();
    if ($acc) { if (empty($in['phone'])) $in['phone'] = $acc['phone']; if (empty($in['name'])) $in['name'] = $acc['name']; if (empty($in['email'])) $in['email'] = $acc['email'] ?? ''; }
    if (!empty($in['tableCode'])) {
        $table = table_by_code((string)$in['tableCode']);
        if (!$table) return ['ok' => false, 'msg' => t2(['كود الترابيزة غير صحيح، امسح الـ QR تاني', 'Invalid table code, please scan the QR again'], $lang)];
        if (empty($s['tableOrdering'])) return ['ok' => false, 'msg' => t2(['الطلب من الترابيزة متوقف حاليًا، اطلب من الويتر', 'Table ordering is paused, please ask your waiter'], $lang)];
        $in['branch'] = $table['branch']; $in['type'] = 'dinein';
    } elseif (!empty($in['resKey'])) {
        foreach (zz_load('reservations') as $r) if (hash_equals((string)$r['track'], preg_replace('/[^a-f0-9]/', '', (string)$in['resKey']))) $res = $r;
        if (!$res || in_array($res['status'], ['cancelled', 'noshow', 'done'], true)) return ['ok' => false, 'msg' => t2(['الحجز غير متاح للطلب المسبق', 'This booking cannot take a pre-order'], $lang)];
        $in['branch'] = $res['branch']; $in['type'] = 'preorder';
        if (empty($in['phone'])) $in['phone'] = $res['phone'];
        if (empty($in['name'])) $in['name'] = $res['name'];
        if (empty($in['email'])) $in['email'] = $res['email'] ?? '';
    } else {
        if (empty($s['ordersEnabled'])) return ['ok' => false, 'msg' => t2(['الطلب أونلاين متوقف مؤقتًا', 'Online ordering is paused'], $lang)];
        if (!in_array($in['type'] ?? '', ['delivery', 'pickup'], true)) return ['ok' => false, 'msg' => t2(['اختار توصيل أو استلام', 'Choose delivery or pickup'], $lang)];
    }
    $b = branch((string)($in['branch'] ?? ''));
    if (!$b || empty($b['active'])) return ['ok' => false, 'msg' => t2(['اختار الفرع', 'Choose a branch'], $lang)];
    if (!$table && !$res) {
        if (empty($b['online'])) return ['ok' => false, 'msg' => t2(['الفرع ده مش بيستقبل طلبات أونلاين حاليًا', 'This branch is not taking online orders right now'], $lang)];
        if ($in['type'] === 'delivery' && empty($b['delivery'])) return ['ok' => false, 'msg' => t2(['الفرع ده مش بيوصّل، اختار استلام أو فرع تاني', 'This branch does not deliver, choose pickup or another branch'], $lang)];
        if ($in['type'] === 'pickup' && empty($b['pickup'])) return ['ok' => false, 'msg' => t2(['الاستلام مش متاح في الفرع ده', 'Pickup is not available here'], $lang)];
        // live opening hours: closed now → only a scheduled time inside opening hours is accepted
        $whenIn = clean($in['when'] ?? '', 5);
        if ($whenIn !== '') {
            $at = next_at($whenIn, (int)($b['prepMin'] ?? 35));
            if (!$at || !branch_open($b, $at)) return ['ok' => false, 'msg' => t2(['الميعاد ده خارج مواعيد الفرع (' . $b['open'] . ' – ' . $b['close'] . ')', 'That time is outside branch hours (' . $b['open'] . ' – ' . $b['close'] . ')'], $lang)];
            $in['whenAt'] = date('c', $at);
        } elseif (!branch_open($b)) return ['ok' => false, 'closed' => true, 'msg' => t2(['الفرع مقفول دلوقتي، بيفتح الساعة ' . $b['open'] . '. تقدر تحدد ميعاد للطلب.', 'The branch is closed now and opens at ' . $b['open'] . '. You can schedule your order.'], $lang)];
        if ($in['type'] === 'delivery' && !empty($b['zones'])) {
            $zz = null; foreach ($b['zones'] as $z) if ($z['id'] === (string)($in['zone'] ?? '')) $zz = $z;
            if (!$zz) return ['ok' => false, 'msg' => t2(['اختار منطقة التوصيل', 'Choose your delivery area'], $lang)];
            $b['minOrder'] = (float)$zz['min'];
        }
    }
    $name = clean($in['name'] ?? '', 80); $phone = norm_phone((string)($in['phone'] ?? '')); $email = clean($in['email'] ?? '', 120);
    if ($email !== '' && !valid_email($email)) return ['ok' => false, 'msg' => t2(['الإيميل غير صحيح', 'Invalid email'], $lang)];
    if (!$table) {
        if ($name === '' || strlen($phone) < 8) return ['ok' => false, 'msg' => t2(['الاسم ورقم الموبايل مطلوبين', 'Name and mobile are required'], $lang)];
    } elseif ($phone !== '' && strlen($phone) < 8) $phone = '';
    $address = clean($in['address'] ?? '', 300);
    if (($in['type'] ?? '') === 'delivery' && mb_strlen($address) < 6) return ['ok' => false, 'msg' => t2(['اكتب عنوان التوصيل بالتفصيل', 'Please enter the full delivery address'], $lang)];

    $in['phone'] = $phone;
    $P = price_cart($in);
    if (!$P['lines']) return ['ok' => false, 'msg' => t2(['السلة فاضية', 'Your cart is empty'], $lang)];
    if ($P['unavailable']) return ['ok' => false, 'msg' => t2(['أصناف غير متاحة الآن في الفرع: ', 'Not available now at this branch: '], $lang) . implode('، ', $P['unavailable'])];
    if (!empty($in['coupon']) && !$P['coupon']) return ['ok' => false, 'msg' => t2($P['couponMsg']['msg'] ?? ['الكود غير صحيح', 'Invalid code'], $lang)];
    if ($P['type'] === 'delivery' && (float)($b['minOrder'] ?? 0) > 0 && $P['subtotal'] < (float)$b['minOrder']) return ['ok' => false, 'msg' => t2(['أقل طلب للتوصيل ', 'Minimum delivery order '], $lang) . money($b['minOrder'])];
    if (!empty($in['gift']) && !$P['gift']) return ['ok' => false, 'msg' => t2(['كارت الهدية غير صالح أو رصيده خلص', 'This gift card is not valid or has no balance'], $lang)];
    // payment method + transfer receipt
    $pay = cfg('payments'); $method = (string)($in['payment'] ?? 'cash');
    $allowed = array_keys(array_filter(['cash' => !empty($pay['cash']), 'card' => !empty($pay['cardOnDelivery']), 'instapay' => !empty($pay['instapay']['enabled']), 'vodafone' => !empty($pay['vodafone']['enabled']), 'online' => false]));
    if ($table || $res) $allowed = array_unique(array_merge($allowed, ['cash', 'card']));
    if (!in_array($method, $allowed, true)) $method = in_array('cash', $allowed, true) ? 'cash' : ($allowed[0] ?? 'cash');
    $receipt = receipt_ok((string)($in['receipt'] ?? ''));
    if (in_array($method, ['instapay', 'vodafone'], true) && $P['due'] > 0 && !$receipt && !empty($pay['receiptRequired']) && !$table)
        return ['ok' => false, 'msg' => t2(['ارفع صورة التحويل عشان نأكد الطلب', 'Upload the transfer screenshot so we can confirm your order'], $lang)];

    $when = clean($in['when'] ?? '', 20);              // '' = as soon as possible, else HH:MM today or 'arrival'
    if ($res && $when === '') $when = 'arrival';
    $guests = max(0, min(60, (int)($in['guests'] ?? ($res['guests'] ?? 0))));
    $prep = (int)($b['prepMin'] ?? 35) + (int)($b['extraPrep'] ?? 0);
    $eta = $P['type'] === 'delivery' ? ($prep + (int)($P['zone']['eta'] ?? 25)) : $prep;
    if (!empty($in['whenAt'])) $when = date('H:i', strtotime($in['whenAt']));
    $order = [
        'id' => zz_id('o'), 'no' => next_order_no(), 'at' => now_iso(), 'lang' => $lang,
        'branch' => $b['id'], 'type' => $P['type'], 'channel' => $table ? 'table' : ($res ? 'preorder' : 'web'),
        'table' => $table['name'] ?? ($res['table'] ?? ''), 'tableId' => $table['id'] ?? '', 'resId' => $res['id'] ?? '',
        'name' => $name !== '' ? $name : ($table ? t2(['ترابيزة ', 'Table '], $lang) . $table['name'] : ''), 'phone' => $phone, 'email' => $email,
        'address' => $address, 'area' => $P['zone'] ? $P['zone']['nameAr'] : clean($in['area'] ?? '', 80), 'zone' => $P['zone']['id'] ?? '', 'notes' => clean($in['notes'] ?? '', 400),
        'allergy' => clean($in['allergy'] ?? '', 200), 'guests' => $guests, 'acc' => $acc['id'] ?? '',
        'when' => $when, 'whenAt' => $in['whenAt'] ?? '', 'payment' => $method, 'receipt' => $receipt, 'payStatus' => $receipt ? 'review' : (in_array($method, ['instapay', 'vodafone'], true) ? 'awaiting' : 'cod'),
        'gift' => $P['gift'], 'giftUsed' => $P['giftUsed'], 'due' => $P['due'],
        'items' => $P['lines'], 'subtotal' => $P['subtotal'], 'discounts' => $P['discounts'], 'discount' => $P['discount'], 'coupon' => $P['coupon'], 'pointsUsed' => $P['pointsUsed'],
        'net' => $P['net'], 'service' => $P['service'], 'vat' => $P['vat'], 'delivery' => $P['delivery'], 'total' => $P['total'],
        'status' => 'new', 'history' => [['s' => 'new', 'at' => now_iso(), 'by' => 'customer']], 'eta' => $eta, 'track' => bin2hex(random_bytes(10)), 'seen' => false,
    ];
    if ($order['gift']) {
        $okG = zz_tx('giftcards', function (&$d) use ($order) {
            foreach ($d as &$g) if ($g['code'] === $order['gift'] && $g['status'] === 'active' && (float)$g['balance'] >= $order['giftUsed']) {
                $g['balance'] = round((float)$g['balance'] - $order['giftUsed'], 2); $g['uses'][] = ['order' => $order['no'], 'amount' => $order['giftUsed'], 'at' => now_iso()]; return true;
            }
            return false;
        });
        if (!$okG) return ['ok' => false, 'msg' => t2(['رصيد كارت الهدية اتغير، جرّب تاني', 'Gift card balance changed, please try again'], $lang)];
    }
    zz_tx('orders', function (&$d) use ($order) { array_unshift($d, $order); if (count($d) > 8000) $d = array_slice($d, 0, 8000); });
    if ($order['coupon']) zz_tx('coupons', function (&$d) use ($order) { foreach ($d as &$c) if ($c['code'] === $order['coupon']) $c['uses'] = (int)($c['uses'] ?? 0) + 1; });
    if ($order['pointsUsed']) points_add($phone, -$order['pointsUsed'], 'redeem #' . $order['no']);
    if ($res) zz_tx('reservations', function (&$d) use ($res, $order) { foreach ($d as &$r) if ($r['id'] === $res['id']) $r['orderId'] = $order['id']; });
    if ($phone !== '') {
        [$cust, $isNew] = touch_customer($phone, $name, $email, $lang, $b['id']);
        if ($isNew && loyalty_cfg()['enabled']) notify('welcome', ['name' => $name], ['phone' => $phone, 'email' => $email, 'lang' => $lang, 'name' => $name], ['order' => $order['id']]);
        notify('order_received', order_vars($order), ['phone' => $phone, 'email' => $email, 'lang' => $lang, 'name' => $name], ['order' => $order['id']]);
    }
    $v = order_vars($order + ['lang' => 'ar']);
    staff_alert('طلب جديد #' . $order['no'] . ' · ' . $v['branch'] . ' · ' . money($order['total']),
        "طلب جديد #{$order['no']}\nالفرع: {$v['branch']}\nالنوع: {$v['type']}" . ($order['allergy'] ? "\n⚠️ حساسية: {$order['allergy']}" : '') . ($order['when'] && $order['when'] !== 'arrival' ? "\nالميعاد: {$order['when']}" : '') . ($order['table'] ? "\nترابيزة: {$order['table']}" : '') . "\nالعميل: {$order['name']} {$order['phone']}\n{$order['address']}\n\n{$v['items']}\n\nالإجمالي: " . money($order['total']) . ($order['notes'] ? "\nملاحظات: {$order['notes']}" : ''), $b);
    return ['ok' => true, 'order' => $order];
}

function create_reservation(array $in): array {
    $lang = ($in['lang'] ?? 'ar') === 'en' ? 'en' : 'ar';
    if (empty(settings()['reservationsEnabled'])) return ['ok' => false, 'msg' => t2(['الحجز أونلاين متوقف مؤقتًا، كلمنا على الخط الساخن', 'Online booking is paused, please call us'], $lang)];
    $b = branch((string)($in['branch'] ?? ''));
    if (!$b || empty($b['active']) || empty($b['reservations'])) return ['ok' => false, 'msg' => t2(['اختار فرع متاح للحجز', 'Choose a branch that takes bookings'], $lang)];
    $name = clean($in['name'] ?? '', 80); $phone = norm_phone((string)($in['phone'] ?? '')); $email = clean($in['email'] ?? '', 120);
    if ($name === '' || strlen($phone) < 8) return ['ok' => false, 'msg' => t2(['الاسم ورقم الموبايل مطلوبين', 'Name and mobile are required'], $lang)];
    if ($email !== '' && !valid_email($email)) return ['ok' => false, 'msg' => t2(['الإيميل غير صحيح', 'Invalid email'], $lang)];
    $date = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)($in['date'] ?? '')) ? $in['date'] : '';
    $time = preg_match('/^\d{2}:\d{2}$/', (string)($in['time'] ?? '')) ? $in['time'] : '';
    if (!$date || !$time) return ['ok' => false, 'msg' => t2(['اختار اليوم والساعة', 'Choose a date and time'], $lang)];
    if (strtotime("$date $time") < time() - 600) return ['ok' => false, 'msg' => t2(['الميعاد ده فات، اختار ميعاد جاي', 'That time has passed, choose a later one'], $lang)];
    if ($date > date('Y-m-d', strtotime('+90 days'))) return ['ok' => false, 'msg' => t2(['الحجز متاح لحد 90 يوم قدام', 'Bookings open up to 90 days ahead'], $lang)];
    $guests = max(1, min(60, (int)($in['guests'] ?? 2)));
    if (!branch_open($b, strtotime("$date $time"))) return ['ok' => false, 'msg' => t2(['الفرع مقفول في الميعاد ده (' . $b['open'] . ' – ' . $b['close'] . ')', 'The branch is closed at that time (' . $b['open'] . ' – ' . $b['close'] . ')'], $lang)];
    $staff = !empty($in['_staff']);
    // capacity per time slot → alternatives or the waitlist
    $bk = cfg('booking'); $cap = (int)$bk['slotCapacity']; $wait = false;
    if (!$staff && $cap > 0 && slot_load($b['id'], $date, $time) + $guests > $cap) {
        if (!empty($in['waitlist']) && !empty($bk['waitlist'])) $wait = true;
        else {
            $alts = []; $t0 = strtotime("$date $time");
            foreach ([-30, 30, -60, 60, -90, 90, 120] as $off) { $t = $t0 + $off * 60; if ($t < time() + 1800 || date('Y-m-d', $t) !== $date || !branch_open($b, $t)) continue; if (slot_load($b['id'], $date, date('H:i', $t)) + $guests <= $cap) $alts[] = date('H:i', $t); if (count($alts) >= 4) break; }
            sort($alts);
            return ['ok' => false, 'full' => true, 'alts' => $alts, 'waitlist' => !empty($bk['waitlist']), 'msg' => t2(['الميعاد ده كامل. اختار ميعاد قريب أو سجّل في قائمة الانتظار.', 'That time is fully booked. Pick a nearby time or join the waitlist.'], $lang)];
        }
    }
    $events = []; foreach ((array)$bk['events'] as $ev) if (in_array($ev['id'], (array)($in['extras'] ?? []), true)) $events[] = ['id' => $ev['id'], 'nameAr' => $ev['nameAr'], 'nameEn' => $ev['nameEn']];
    $depAmt = ($wait || $staff) ? 0 : deposit_for($guests);
    $receipt = receipt_ok((string)($in['receipt'] ?? ''));
    $status = $wait ? 'waitlist' : ($depAmt > 0 ? 'awaiting_deposit' : (!empty(settings()['autoConfirm']) || $staff ? 'confirmed' : 'pending'));
    $acc = acc_current();
    $r = ['id' => zz_id('r'), 'code' => 'R' . strtoupper(zz_code(5)), 'at' => now_iso(), 'lang' => $lang, 'branch' => $b['id'], 'date' => $date, 'time' => $time, 'guests' => $guests,
        'name' => $name, 'phone' => $phone, 'email' => $email, 'occasion' => clean($in['occasion'] ?? '', 120), 'seating' => clean($in['seating'] ?? '', 40), 'notes' => clean($in['notes'] ?? '', 400),
        'extras' => $events, 'acc' => $acc['id'] ?? '',
        'deposit' => $depAmt > 0 ? ['amount' => $depAmt, 'status' => $receipt ? 'review' : 'awaiting', 'receipt' => $receipt, 'method' => in_array($in['method'] ?? '', ['instapay', 'vodafone'], true) ? $in['method'] : 'instapay'] : null,
        'status' => $status, 'table' => '', 'orderId' => '', 'track' => bin2hex(random_bytes(10)), 'seen' => false,
        'history' => [['s' => $status, 'at' => now_iso(), 'by' => $staff ? 'staff' : 'customer']]];
    zz_tx('reservations', function (&$d) use ($r) { array_unshift($d, $r); if (count($d) > 8000) $d = array_slice($d, 0, 8000); });
    [, $isNew] = touch_customer($phone, $name, $email, $lang, $b['id']);
    $to = ['phone' => $phone, 'email' => $email, 'lang' => $lang, 'name' => $name];
    if ($isNew && loyalty_cfg()['enabled']) notify('welcome', ['name' => $name], $to, ['res' => $r['id']]);
    notify(['waitlist' => 'res_waitlist', 'awaiting_deposit' => 'res_deposit', 'confirmed' => 'res_confirmed'][$status] ?? 'res_received', res_vars($r), $to, ['res' => $r['id']]);
    if (!$staff) staff_alert(($wait ? 'قائمة انتظار ' : 'حجز جديد ') . $r['code'] . ' · ' . $b['nameAr'] . " · {$date} {$time}", "حجز جديد {$r['code']}\nالفرع: {$b['nameAr']}\n{$date} الساعة {$time} · {$guests} أشخاص\n{$name} {$phone}\n{$r['occasion']}\n{$r['notes']}", $b);
    return ['ok' => true, 'res' => $r];
}

/** Customer-safe view of an order (track page). */
function order_public(array $o): array {
    $lang = $o['lang'] ?? 'ar'; $b = branch((string)$o['branch']);
    $flow = status_flow($o['type']);
    $steps = array_map(function ($s) use ($o) {
        $at = ''; foreach ($o['history'] ?? [] as $h) if ($h['s'] === $s) $at = $h['at'];
        return ['s' => $s, 'ar' => status_label($s, $o['type'], 'ar'), 'en' => status_label($s, $o['type'], 'en'), 'at' => $at];
    }, $flow);
    return ['no' => $o['no'], 'at' => $o['at'], 'type' => $o['type'], 'typeAr' => ORDER_TYPES[$o['type']][0], 'typeEn' => ORDER_TYPES[$o['type']][1],
        'status' => $o['status'], 'statusAr' => status_label($o['status'], $o['type'], 'ar'), 'statusEn' => status_label($o['status'], $o['type'], 'en'), 'steps' => $steps,
        'branch' => $b ? ['nameAr' => $b['nameAr'], 'nameEn' => $b['nameEn'], 'phone' => $b['phone'] ?? '', 'map' => $b['map'] ?? ''] : null,
        'table' => $o['table'] ?? '', 'name' => $o['name'], 'items' => $o['items'], 'subtotal' => $o['subtotal'], 'discounts' => $o['discounts'] ?? [], 'service' => $o['service'], 'vat' => $o['vat'],
        'delivery' => $o['delivery'], 'total' => $o['total'], 'eta' => (int)($o['eta'] ?? 0), 'when' => $o['when'] ?? '', 'driver' => $o['driver'] ?? '', 'driverPhone' => $o['driverPhone'] ?? '',
        'staffNote' => $o['staffNote'] ?? '', 'lang' => $lang, 'payment' => $o['payment'] ?? 'cash', 'payStatus' => $o['payStatus'] ?? '', 'giftUsed' => (float)($o['giftUsed'] ?? 0),
        'due' => (float)($o['due'] ?? $o['total']), 'allergy' => $o['allergy'] ?? '', 'notes' => $o['notes'] ?? '', 'reviewed' => !empty($o['reviewed']), 'whenAt' => $o['whenAt'] ?? ''];
}
