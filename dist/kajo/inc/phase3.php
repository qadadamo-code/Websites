<?php
// Phase 3: warehouses + stock operations, sell-by-availability, customer profiles/addresses, coffee recipes, loyalty, bundle promos, site videos.
declare(strict_types=1);

/* ============================ Warehouses ============================ */

function warehouses(bool $activeOnly = true): array
{
    static $c = [];
    $k = (int)$activeOnly;
    return $c[$k] ??= qall('SELECT * FROM warehouses' . ($activeOnly ? ' WHERE active=1' : '') . ' ORDER BY sort, id');
}
function wh_name(?int $id): string
{
    foreach (warehouses(false) as $w) if ((int)$w['id'] === (int)$id) return $w['name'];
    return '—';
}
function wh_opts(): array { $o = []; foreach (warehouses() as $w) $o[(int)$w['id']] = $w['name']; return $o; }
/** Warehouse a channel sells from: 'pos', 'online', 'receive' (purchases land here), 'roast' (production). */
function wh_for(string $what): int
{
    if ($what === 'pos' && !empty($GLOBALS['kj_wh_pos'])) foreach (warehouses() as $w) if ((int)$w['id'] === (int)$GLOBALS['kj_wh_pos']) return (int)$w['id'];
    $id = (int)setting('wh_' . $what, 1);
    foreach (warehouses() as $w) if ((int)$w['id'] === $id) return $id;
    return (int)(warehouses()[0]['id'] ?? 1);
}

/** Move stock between warehouses lot by lot (keeps lot code, roast date and expiry). Receive now or later (in transit). */
function transfer_create(int $from, int $to, array $lines, string $note, bool $receiveNow): int
{
    if ($from === $to) throw new RuntimeException('اختار مخزنين مختلفين');
    $uid = user()['id'] ?? null;
    $code = 'TR' . date('ymd') . '-' . ((int)qv('SELECT COUNT(*) FROM transfers WHERE at>=?', [today()]) + 1);
    $tid = insert('transfers', ['code' => $code, 'from_wh' => $from, 'to_wh' => $to, 'status' => 'sent', 'note' => $note, 'user_id' => $uid, 'at' => now()]);
    $value = 0; $n = 0;
    foreach ($lines as [$pid, $qty]) {
        $p = product((int)$pid);
        if (!$p || $qty <= 0 || !(int)$p['track']) continue;
        $left = $qty; $taken = []; $cost = 0;
        foreach (qall('SELECT * FROM lots WHERE product_id=? AND wh_id=? AND qty_left>0 ORDER BY COALESCE(expires_on,"9999"), id', [$pid, $from]) as $l) {
            if ($left <= 1e-7) break;
            $take = min($left, (float)$l['qty_left']);
            q('UPDATE lots SET qty_left=ROUND(qty_left-?,4) WHERE id=?', [$take, $l['id']]);
            insert('stock_moves', ['product_id' => $pid, 'lot_id' => $l['id'], 'wh_id' => $from, 'qty' => -$take, 'unit_cost' => (int)$l['unit_cost'], 'type' => 'transfer_out', 'ref_type' => 'transfer', 'ref_id' => $tid, 'note' => $code, 'user_id' => $uid, 'at' => now()]);
            $taken[] = ['code' => $l['code'], 'made_on' => $l['made_on'], 'expires_on' => $l['expires_on'], 'qty' => $take, 'unit_cost' => (int)$l['unit_cost']];
            $cost += (int)round($take * (int)$l['unit_cost']);
            $left -= $take;
        }
        if ($left > 1e-7) { // more than recorded: source goes negative, carried at average cost
            insert('stock_moves', ['product_id' => $pid, 'lot_id' => null, 'wh_id' => $from, 'qty' => -$left, 'unit_cost' => (int)$p['cost'], 'type' => 'transfer_out', 'ref_type' => 'transfer', 'ref_id' => $tid, 'note' => $code . ' (بدون دفعة)', 'user_id' => $uid, 'at' => now()]);
            $taken[] = ['code' => lot_code((int)$pid), 'made_on' => today(), 'expires_on' => null, 'qty' => $left, 'unit_cost' => (int)$p['cost']];
            $cost += (int)round($left * (int)$p['cost']);
        }
        insert('transfer_lines', ['transfer_id' => $tid, 'product_id' => $pid, 'qty' => $qty, 'unit_cost' => $qty > 0 ? (int)round($cost / $qty) : 0, 'lots' => json_encode($taken)]);
        $value += $cost; $n++;
    }
    if (!$n) throw new RuntimeException('اكتب صنف واحد على الأقل');
    q('UPDATE transfers SET value=? WHERE id=?', [$value, $tid]);
    if ($receiveNow) transfer_receive($tid, []);
    audit('stock.transfer', 'transfer', $tid, ['from' => $from, 'to' => $to, 'value' => $value]);
    return $tid;
}

/** Receive a transfer. $received = [line_id => qty]; missing qty becomes "عجز تحويل" (waste) at cost. */
function transfer_receive(int $tid, array $received): void
{
    $t = q1('SELECT * FROM transfers WHERE id=?', [$tid]);
    if (!$t || $t['status'] !== 'sent') throw new RuntimeException('التحويل مستلم قبل كده');
    $uid = user()['id'] ?? null;
    $short = 0;
    foreach (qall('SELECT * FROM transfer_lines WHERE transfer_id=?', [$tid]) as $l) {
        $got = array_key_exists((int)$l['id'], $received) ? max(0.0, (float)$received[(int)$l['id']]) : (float)$l['qty'];
        $got = min($got, (float)$l['qty']);
        $left = $got;
        foreach (json_decode($l['lots'] ?: '[]', true) ?: [] as $src) {
            if ($left <= 1e-7) break;
            $q = min($left, (float)$src['qty']);
            $lot = insert('lots', ['product_id' => $l['product_id'], 'wh_id' => $t['to_wh'], 'code' => $src['code'], 'qty_in' => $q, 'qty_left' => $q, 'unit_cost' => (int)$src['unit_cost'],
                'made_on' => $src['made_on'], 'expires_on' => $src['expires_on'], 'source' => 'transfer_in', 'note' => $t['code'], 'created_at' => now()]);
            insert('stock_moves', ['product_id' => $l['product_id'], 'lot_id' => $lot, 'wh_id' => $t['to_wh'], 'qty' => $q, 'unit_cost' => (int)$src['unit_cost'], 'type' => 'transfer_in', 'ref_type' => 'transfer', 'ref_id' => $tid, 'note' => $t['code'], 'user_id' => $uid, 'at' => now()]);
            $left -= $q;
        }
        $miss = (float)$l['qty'] - $got;
        if ($miss > 1e-7) $short += (int)round($miss * (int)$l['unit_cost']);
        q('UPDATE transfer_lines SET received=? WHERE id=?', [$got, $l['id']]);
    }
    q("UPDATE transfers SET status='received', received_by=?, received_at=? WHERE id=?", [$uid, now(), $tid]);
    if ($short > 0) journal_stock_adjust($short, 'عجز تحويل ' . $t['code']);
}

/** Open a stock count for a warehouse (optionally one category). Expected qty is snapshotted now. */
function count_open(int $wh, ?int $cat, bool $blind, string $note): int
{
    $code = 'CNT' . date('ymd') . '-' . ((int)qv('SELECT COUNT(*) FROM counts WHERE created_at>=?', [today()]) + 1);
    $cid = insert('counts', ['code' => $code, 'wh_id' => $wh, 'cat_id' => $cat ?: null, 'blind' => $blind ? 1 : 0, 'note' => $note, 'user_id' => user()['id'] ?? null, 'created_at' => now()]);
    $stock = stock_map($wh);
    $sql = "SELECT id, cost FROM products WHERE active=1 AND track=1 AND components IN ('[]','')" . ($cat ? ' AND cat_id=' . (int)$cat : '');
    foreach (qall($sql) as $p) insert('count_lines', ['count_id' => $cid, 'product_id' => $p['id'], 'expected' => $stock[(int)$p['id']] ?? 0, 'unit_cost' => (int)$p['cost']]);
    audit('stock.count.open', 'count', $cid, ['wh' => $wh]);
    return $cid;
}

/** Post a count: every counted line with a difference becomes an adjustment in that warehouse. Returns value of the difference. */
function count_post(int $cid): int
{
    $c = q1('SELECT * FROM counts WHERE id=?', [$cid]);
    if (!$c || $c['status'] !== 'open') throw new RuntimeException('الجرد ده اترحّل قبل كده');
    $now = stock_map((int)$c['wh_id']);
    $total = 0;
    foreach (qall('SELECT * FROM count_lines WHERE count_id=? AND counted IS NOT NULL', [$cid]) as $l) {
        $pid = (int)$l['product_id'];
        // compare with stock NOW, so sales made while counting are not double counted
        $moved = ($now[$pid] ?? 0) - (float)$l['expected'];
        $diff = round((float)$l['counted'] + $moved - ($now[$pid] ?? 0), 3);
        if (abs($diff) < 0.0005) continue;
        if ($diff > 0) { stock_in($pid, $diff, 0, 'adjust', ['wh' => (int)$c['wh_id'], 'note' => $c['code'], 'ref_type' => 'count', 'ref_id' => $cid, 'keep_avg' => true]); $v = -(int)round($diff * (int)$l['unit_cost']); }
        else $v = stock_out($pid, -$diff, 'adjust', ['wh' => (int)$c['wh_id'], 'note' => $c['code'], 'ref_type' => 'count', 'ref_id' => $cid]);
        $total += $v;
    }
    if ($total !== 0) journal_stock_adjust($total, 'تسوية جرد ' . $c['code'] . ' · ' . wh_name((int)$c['wh_id']), $cid);
    q("UPDATE counts SET status='posted', value_diff=?, posted_by=?, posted_at=? WHERE id=?", [-$total, user()['id'] ?? null, now(), $cid]);
    audit('stock.count.post', 'count', $cid, ['value' => -$total]);
    return -$total;
}

/* ============================ Availability ============================ */

/** Qty held by website orders that are accepted but not yet handed over (stock leaves only on completion). */
function reserved_map(): array
{
    if (!setting('stock_reserve', true)) return [];
    $m = [];
    foreach (qall("SELECT l.product_id, l.qty, l.parts FROM order_lines l JOIN orders o ON o.id=l.order_id WHERE o.source='online' AND o.status IN ('pending','accepted','ready','out')") as $l) {
        foreach (line_parts($l) as [$pid, $q]) $m[$pid] = ($m[$pid] ?? 0) + $q;
    }
    return $m;
}

/** [product_id => qty] a line really consumes: product, kit components or recipe parts. */
function line_parts(array $l): array
{
    $qty = (float)$l['qty'];
    if (!empty($l['parts'])) {
        $out = [];
        foreach (json_decode($l['parts'], true) ?: [] as $pt) $out[] = [(int)$pt['id'], $qty * (float)$pt['pct'] / 100];
        return $out;
    }
    if (empty($l['product_id'])) return [];
    $p = product((int)$l['product_id']);
    $comps = json_decode($p['components'] ?? '[]', true) ?: [];
    if ($comps) return array_map(fn($c) => [(int)$c['id'], (float)$c['qty'] * $qty], $comps);
    return [[(int)$l['product_id'], $qty]];
}

/**
 * Availability per product for a channel: ['qty' => float|null (null = unlimited), 'out' => bool, 'low' => bool, 'hide' => bool].
 * Product override `avail`: '' follow settings, 'always' (made to order, never runs out), 'hide' (hide when out), 'show' (show as sold out).
 */
function availability(string $channel): array
{
    $wh = wh_for($channel === 'pos' ? 'pos' : 'online');
    $stock = stock_map($wh);
    $res = $channel === 'online' ? reserved_map() : [];
    $mode = (string)setting($channel === 'pos' ? 'stock_pos' : 'stock_online', $channel === 'pos' ? 'warn' : 'soldout');
    $low = (float)setting('stock_low', 2);
    $prods = qall("SELECT id, track, components, avail, unit FROM products WHERE active=1 AND kind<>'raw'");
    $byId = [];
    foreach ($prods as $p) $byId[(int)$p['id']] = $p;
    $free = function (int $pid) use ($stock, $res, $byId): ?float {
        $p = $byId[$pid] ?? product($pid);
        if (!$p || !(int)$p['track'] || ($p['avail'] ?? '') === 'always') return null;
        return round(($stock[$pid] ?? 0) - ($res[$pid] ?? 0), 3);
    };
    $out = [];
    foreach ($prods as $p) {
        $pid = (int)$p['id'];
        $comps = json_decode($p['components'] ?: '[]', true) ?: [];
        if ($p['avail'] === 'always') $qty = null;
        elseif ($comps) {
            $qty = null;
            foreach ($comps as $c) {
                $f = $free((int)$c['id']);
                if ($f === null || (float)$c['qty'] <= 0) continue;
                $can = floor(max(0, $f) / (float)$c['qty'] + 1e-9);
                $qty = $qty === null ? $can : min($qty, $can);
            }
        } else $qty = $free($pid);
        $isOut = $qty !== null && $qty <= ($p['unit'] === 'kg' ? 0.05 : 0.0001);
        $hide = $isOut && ($p['avail'] === 'hide' || ($p['avail'] === '' && $mode === 'hide'));
        $block = $isOut && $mode !== 'allow' && $p['avail'] !== 'allow';
        $out[$pid] = ['qty' => $qty, 'out' => $isOut, 'block' => $block, 'hide' => $hide, 'low' => !$isOut && $qty !== null && $qty <= $low];
    }
    return $out;
}

/* ============================ Loyalty ============================ */

function loyalty_cfg(): array
{
    $d = ['enabled' => true, 'earn_per_egp' => (float)setting('points_per_egp', 0.1), 'point_value' => (int)setting('point_value', 10), 'min_redeem' => 100,
        'max_redeem_pct' => 30, 'expiry_days' => 365, 'signup_bonus' => 0, 'birthday_bonus' => 0, 'referral_bonus' => 0, 'channels' => ['pos' => true, 'online' => true],
        'tiers' => [['name' => 'عضو', 'name_en' => 'Member', 'min' => 0, 'mult' => 1]]];
    $c = (array)setting('loyalty', []) + $d;
    usort($c['tiers'], fn($a, $b) => (float)$a['min'] <=> (float)$b['min']);
    return $c;
}

/** Tier for a customer by total spent (EGP thresholds). Returns [index, tier, next|null]. */
function tier_of(array $c): array
{
    $cfg = loyalty_cfg();
    $spent = (int)($c['total_spent'] ?? 0) / 100;
    $idx = 0;
    foreach ($cfg['tiers'] as $i => $t) if ($spent + 1e-9 >= (float)$t['min']) $idx = $i;
    return [$idx, $cfg['tiers'][$idx] ?? ['name' => '', 'mult' => 1], $cfg['tiers'][$idx + 1] ?? null];
}

function loyalty_add(int $cid, int $pts, string $type, ?int $orderId = null, string $note = ''): void
{
    if ($pts === 0) return;
    insert('loyalty', ['customer_id' => $cid, 'points' => $pts, 'type' => $type, 'order_id' => $orderId, 'note' => mb_substr($note, 0, 160), 'user_id' => user()['id'] ?? null, 'at' => now()]);
    q('UPDATE customers SET points=MAX(0,points+?), updated_at=? WHERE id=?', [$pts, now(), $cid]);
}

/** Points earned for a paid amount (piastres), with the customer's tier multiplier. */
function points_for(array $c, int $amount, string $channel): int
{
    $cfg = loyalty_cfg();
    if (!$cfg['enabled'] || empty($cfg['channels'][$channel === 'pos' ? 'pos' : 'online'])) return 0;
    [, $tier] = tier_of($c);
    return (int)floor(($amount / 100) * (float)$cfg['earn_per_egp'] * (float)($tier['mult'] ?? 1));
}

/** Max points usable on an order of $payable piastres. */
function redeem_cap(array $c, int $payable): int
{
    $cfg = loyalty_cfg();
    if (!$cfg['enabled'] || (int)$c['points'] < (int)$cfg['min_redeem']) return 0;
    $byPct = (int)floor($payable * (float)$cfg['max_redeem_pct'] / 100 / max(1, (int)$cfg['point_value']));
    return max(0, min((int)$c['points'], $byPct));
}

/** Customer earns on a paid order + referral reward on their first paid order. */
function loyalty_order_paid(int $cid, int $orderId, int $total, string $channel): int
{
    $c = q1('SELECT * FROM customers WHERE id=?', [$cid]);
    if (!$c) return 0;
    $pts = points_for($c, $total, $channel);
    q('UPDATE customers SET total_spent=total_spent+?, orders_count=orders_count+1, last_order_at=?, updated_at=? WHERE id=?', [$total, now(), now(), $cid]);
    if ($pts > 0) loyalty_add($cid, $pts, 'earn', $orderId, 'شراء');
    q('UPDATE orders SET points_earned=? WHERE id=?', [$pts, $orderId]);
    $cfg = loyalty_cfg();
    if ((int)$c['referred_by'] && !(int)$c['ref_rewarded'] && (int)$cfg['referral_bonus'] > 0) {
        loyalty_add($cid, (int)$cfg['referral_bonus'], 'referral', $orderId, 'هدية الدعوة');
        loyalty_add((int)$c['referred_by'], (int)$cfg['referral_bonus'], 'referral', $orderId, 'دعوة ' . ($c['name'] ?: $c['phone']));
        q('UPDATE customers SET ref_rewarded=1 WHERE id=?', [$cid]);
    }
    return $pts;
}

/** Spend points on an order (validated against balance). Returns [points, value]. */
function loyalty_redeem(int $cid, int $points, int $payable, int $orderId): array
{
    $c = q1('SELECT * FROM customers WHERE id=?', [$cid]);
    if (!$c || $points <= 0) return [0, 0];
    $points = min($points, redeem_cap($c, $payable));
    if ($points <= 0) return [0, 0];
    $value = $points * (int)loyalty_cfg()['point_value'];
    loyalty_add($cid, -$points, 'redeem', $orderId, 'استبدال على فاتورة');
    return [$points, $value];
}

/** Once a day: expire inactive balances and give birthday points. */
function loyalty_daily(): void
{
    if (qv("SELECT value FROM kv WHERE key='loyalty_day'") === today()) return;
    q("INSERT INTO kv(key,value) VALUES('loyalty_day',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", [today()]);
    $cfg = loyalty_cfg();
    if (!$cfg['enabled']) return;
    if ((int)$cfg['expiry_days'] > 0) {
        $cut = date('Y-m-d H:i:s', strtotime('-' . (int)$cfg['expiry_days'] . ' days'));
        foreach (qall('SELECT id, points FROM customers WHERE points>0 AND COALESCE(last_order_at, created_at)<?', [$cut]) as $c) loyalty_add((int)$c['id'], -(int)$c['points'], 'expire', null, 'انتهاء النقاط لعدم الشراء');
    }
    if ((int)$cfg['birthday_bonus'] > 0) {
        $md = date('m-d');
        foreach (qall("SELECT id FROM customers WHERE birthday IS NOT NULL AND substr(birthday,6,5)=?", [$md]) as $c) {
            if (!qv("SELECT id FROM loyalty WHERE customer_id=? AND type='birthday' AND at>=?", [$c['id'], date('Y-01-01')])) loyalty_add((int)$c['id'], (int)$cfg['birthday_bonus'], 'birthday', null, 'هدية عيد الميلاد');
        }
    }
}

const KJ_LOYALTY_TYPES = ['earn' => 'شراء', 'redeem' => 'استبدال', 'adjust' => 'تعديل يدوي', 'expire' => 'انتهاء', 'birthday' => 'عيد ميلاد', 'signup' => 'هدية التسجيل', 'referral' => 'دعوة صديق', 'refund' => 'مرتجع', 'opening' => 'رصيد سابق'];

/* ============================ Customers ============================ */

function norm_phone(?string $p): string
{
    $p = strtr((string)$p, ['٠' => '0', '١' => '1', '٢' => '2', '٣' => '3', '٤' => '4', '٥' => '5', '٦' => '6', '٧' => '7', '٨' => '8', '٩' => '9',
        '۰' => '0', '۱' => '1', '۲' => '2', '۳' => '3', '۴' => '4', '۵' => '5', '۶' => '6', '۷' => '7', '۸' => '8', '۹' => '9']);
    $p = preg_replace('/\D+/', '', $p);
    if (str_starts_with($p, '0020')) $p = substr($p, 4);
    if (str_starts_with($p, '20') && strlen($p) === 12) $p = '0' . substr($p, 2);
    return $p;
}

/**
 * Egyptian mobile number check for the public website/order app (after norm_phone): 010/011/012/015 + 8 digits.
 * Rejects obviously fake numbers (the 8 subscriber digits all the same, e.g. 01000000000 / 01111111111).
 * Format only: it does not prove the visitor owns the number (accounts need the cashier's activation code).
 */
function valid_mobile(string $p): bool
{
    if (!preg_match('/^01[0125](\d{8})$/', $p, $m)) return false;
    return !preg_match('/^(\d)\1{7}$/', $m[1]);
}

/** Store pickup is offered online only once a real branch address is saved in Settings (not empty, not the «يتحدد» placeholder). */
function kj_pickup_ready(): bool
{
    $a = trim((string)setting('address_ar', ''));
    return $a !== '' && !str_contains($a, 'يتحدد') && !str_contains(mb_strtolower((string)setting('address_en', '')), 'to be confirmed');
}

function customer_ref_code(int $cid): string
{
    $code = (string)qv('SELECT ref_code FROM customers WHERE id=?', [$cid]);
    if ($code) return $code;
    do { $code = 'KB' . strtoupper(substr(bin2hex(random_bytes(3)), 0, 5)); } while (qv('SELECT id FROM customers WHERE ref_code=?', [$code]));
    q('UPDATE customers SET ref_code=? WHERE id=?', [$code, $cid]);
    return $code;
}

function address_text(array $a): string
{
    $parts = array_filter([$a['area'] ?? '', $a['street'] ?? '', ($a['building'] ?? '') !== '' ? 'عمارة ' . $a['building'] : '', ($a['floor'] ?? '') !== '' ? 'دور ' . $a['floor'] : '',
        ($a['apt'] ?? '') !== '' ? 'شقة ' . $a['apt'] : '', ($a['landmark'] ?? '') !== '' ? 'علامة: ' . $a['landmark'] : ''], fn($x) => trim((string)$x) !== '');
    return implode('، ', $parts);
}
function map_link(?float $lat, ?float $lng): string { return $lat && $lng ? 'https://maps.google.com/?q=' . $lat . ',' . $lng : ''; }

/** Save (insert or update) an address that belongs to $cid. Returns id. */
function address_save(int $cid, array $in, int $id = 0): int
{
    $row = [];
    foreach (['label' => 30, 'area' => 80, 'street' => 120, 'building' => 30, 'floor' => 20, 'apt' => 20, 'landmark' => 120, 'phone2' => 20, 'note' => 200] as $k => $len) $row[$k] = trim(mb_substr((string)($in[$k] ?? ''), 0, $len));
    if ($row['label'] === '') $row['label'] = 'العنوان';
    $lat = isset($in['lat']) && is_numeric($in['lat']) ? (float)$in['lat'] : null;
    $lng = isset($in['lng']) && is_numeric($in['lng']) ? (float)$in['lng'] : null;
    if ($lat !== null && ($lat < -90 || $lat > 90)) $lat = null;
    if ($lng !== null && ($lng < -180 || $lng > 180)) $lng = null;
    $row['lat'] = $lat; $row['lng'] = $lng;
    if ($row['street'] === '' && $row['area'] === '' && $lat === null) throw new RuntimeException('اكتب العنوان أو حدد الموقع على الخريطة');
    $row['updated_at'] = now();
    if ($id) {
        if (!q1('SELECT id FROM customer_addresses WHERE id=? AND customer_id=?', [$id, $cid])) throw new RuntimeException('العنوان مش موجود');
        update('customer_addresses', $id, $row);
    } else {
        $first = !(int)qv('SELECT COUNT(*) FROM customer_addresses WHERE customer_id=?', [$cid]);
        $id = insert('customer_addresses', $row + ['customer_id' => $cid, 'is_default' => $first ? 1 : 0, 'created_at' => now()]);
    }
    if (!empty($in['is_default'])) address_default($cid, $id);
    return $id;
}
function address_default(int $cid, int $id): void
{
    q('UPDATE customer_addresses SET is_default=CASE WHEN id=? THEN 1 ELSE 0 END WHERE customer_id=?', [$id, $cid]);
}
function addresses_of(int $cid): array
{
    return array_map(fn($a) => $a + ['text' => address_text($a), 'map' => map_link($a['lat'] !== null ? (float)$a['lat'] : null, $a['lng'] !== null ? (float)$a['lng'] : null)],
        qall('SELECT * FROM customer_addresses WHERE customer_id=? ORDER BY is_default DESC, id DESC', [$cid]));
}

/* ============================ Coffee recipes ============================ */

function recipe_cfg(): array
{
    return (array)setting('recipes', []) + ['enabled' => true, 'fee_per_kg' => 0, 'min_pct' => 10, 'max_parts' => 4, 'online_builder' => true,
        'roasts' => ['فاتح', 'وسط', 'غامق'], 'grinds' => ['حبوب كاملة'], 'extras' => [], 'sizes' => [250, 500, 1000]];
}

/** Validate and normalise recipe parts [{id, pct}] (sum 100, blendable products). */
function recipe_parts(array $parts): array
{
    $cfg = recipe_cfg();
    $out = []; $sum = 0;
    foreach (array_slice($parts, 0, 8) as $pt) {
        $pid = (int)($pt['id'] ?? 0); $pct = round((float)($pt['pct'] ?? 0), 1);
        if (!$pid || $pct <= 0) continue;
        $p = product($pid);
        if (!$p || !(int)$p['active'] || !(int)$p['blendable'] || $p['unit'] !== 'kg') throw new RuntimeException('صنف مش متاح للخلطات');
        if ($pct < (float)$cfg['min_pct']) throw new RuntimeException('أقل نسبة في الخلطة ' . $cfg['min_pct'] . '%');
        $out[] = ['id' => $pid, 'pct' => $pct, 'name' => $p['name_ar'], 'name_en' => $p['name_en']];
        $sum += $pct;
    }
    if (!$out) throw new RuntimeException('اختار نوع بن واحد على الأقل');
    if (count($out) > (int)$cfg['max_parts']) throw new RuntimeException('أقصى عدد أنواع في الخلطة ' . $cfg['max_parts']);
    if (abs($sum - 100) > 0.5) throw new RuntimeException('مجموع النسب لازم يبقى 100%');
    return $out;
}

/** Price per kg (piastres): weighted unit prices + fee per kg + priced extras. */
function recipe_kg_price(array $parts, array $extras = []): int
{
    $cfg = recipe_cfg();
    $v = 0.0;
    foreach ($parts as $pt) { $p = product((int)$pt['id']); if ($p) $v += unit_price($p) * (float)$pt['pct'] / 100; }
    $v += (float)$cfg['fee_per_kg'] * 100;
    foreach ($cfg['extras'] as $x) if (in_array($x['name'], $extras, true)) $v += (float)($x['price'] ?? 0) * 100;
    return (int)round($v);
}

function recipe_public(array $r): array
{
    $parts = json_decode($r['parts'] ?: '[]', true) ?: [];
    $named = [];
    foreach ($parts as $pt) { $p = product((int)$pt['id']); if ($p) $named[] = ['id' => (int)$pt['id'], 'pct' => (float)$pt['pct'], 'name' => $p['name_ar'], 'name_en' => $p['name_en']]; }
    $extras = json_decode($r['extras'] ?: '[]', true) ?: [];
    return ['id' => (int)$r['id'], 'name' => $r['name'], 'parts' => $named, 'roast' => (string)$r['roast'], 'grind' => (string)$r['grind'], 'extras' => $extras,
        'g' => (int)$r['default_g'], 'note' => (string)$r['note'], 'public' => (int)$r['public'], 'times' => (int)$r['times'], 'kg_price' => recipe_kg_price($parts, $extras),
        'mine' => $r['customer_id'] ? 1 : 0, 'image' => (string)$r['image']];
}

function recipe_desc(array $r): string
{
    $parts = array_map(fn($p) => $p['name'] . ' ' . rtrim(rtrim(number_format((float)$p['pct'], 1, '.', ''), '0'), '.') . '%', $r['parts']);
    return implode(' + ', $parts) . ($r['roast'] ? ' · تحميص ' . $r['roast'] : '') . ($r['grind'] ? ' · ' . $r['grind'] : '') . ($r['extras'] ? ' · ' . implode('، ', $r['extras']) : '');
}

/** Save a recipe for a customer (or house blend when $cid null). */
function recipe_save(?int $cid, array $in, int $id = 0, string $by = 'staff'): int
{
    $cfg = recipe_cfg();
    $name = trim(mb_substr((string)($in['name'] ?? ''), 0, 60));
    if ($name === '') throw new RuntimeException('سمّي الخلطة');
    $parts = recipe_parts((array)($in['parts'] ?? []));
    $roast = in_array($in['roast'] ?? '', $cfg['roasts'], true) ? $in['roast'] : '';
    $grind = in_array($in['grind'] ?? '', $cfg['grinds'], true) ? $in['grind'] : '';
    $names = array_column($cfg['extras'], 'name');
    $extras = array_values(array_intersect((array)($in['extras'] ?? []), $names));
    $g = (int)($in['g'] ?? 250);
    $row = ['name' => $name, 'parts' => json_encode(array_map(fn($p) => ['id' => $p['id'], 'pct' => $p['pct']], $parts)), 'roast' => $roast, 'grind' => $grind,
        'extras' => json_encode($extras, JSON_UNESCAPED_UNICODE), 'default_g' => $g > 0 ? $g : 250, 'note' => trim(mb_substr((string)($in['note'] ?? ''), 0, 200)), 'updated_at' => now()];
    if ($by === 'staff' && $cid === null) $row['public'] = !empty($in['public']) ? 1 : 0;
    if ($id) {
        $ex = q1('SELECT * FROM recipes WHERE id=?', [$id]);
        if (!$ex || ($cid !== null && (int)$ex['customer_id'] !== $cid)) throw new RuntimeException('الخلطة مش موجودة');
        update('recipes', $id, $row);
        return $id;
    }
    if ($cid !== null && (int)qv('SELECT COUNT(*) FROM recipes WHERE customer_id=? AND active=1', [$cid]) >= 20) throw new RuntimeException('أقصى عدد 20 خلطة');
    return insert('recipes', $row + ['customer_id' => $cid, 'created_by' => $by, 'user_id' => user()['id'] ?? null, 'created_at' => now()]);
}

/** Build an order line for a recipe: $grams per bag × $n. */
function recipe_line(array $r, int $grams, int $n): array
{
    $pub = recipe_public($r);
    $qty = round($grams * $n / 1000, 3);
    $price = $pub['kg_price'];
    $total = (int)round($price * $qty);
    $note = trim($n . ' × ' . ($grams >= 1000 ? ($grams / 1000) . ' كجم' : $grams . ' جم') . ' · ' . recipe_desc($pub));
    return ['product_id' => null, 'recipe_id' => (int)$r['id'], 'name' => 'خلطة: ' . $r['name'], 'unit' => 'kg', 'qty' => $qty, 'price' => $price, 'discount' => 0, 'total' => $total,
        'note' => mb_substr($note, 0, 200), 'parts' => json_encode(array_map(fn($p) => ['id' => $p['id'], 'pct' => $p['pct']], $pub['parts']))];
}

/** Stock out for any line (product, kit or recipe). Returns cost. */
function line_stock_out(array $l, array $opt): int
{
    if (!empty($l['parts'])) {
        $cost = 0;
        foreach (json_decode($l['parts'], true) ?: [] as $pt) $cost += stock_out((int)$pt['id'], (float)$l['qty'] * (float)$pt['pct'] / 100, 'sale', $opt + ['note' => 'خلطة']);
        if (!empty($l['recipe_id'])) q('UPDATE recipes SET times=times+1, last_at=? WHERE id=?', [now(), (int)$l['recipe_id']]);
        return $cost;
    }
    return $l['product_id'] ? stock_out((int)$l['product_id'], (float)$l['qty'], 'sale', $opt) : 0;
}

/* ============================ Bundle promos ============================ */

const KJ_PROMO_KINDS = ['bundle' => 'باقة بسعر ثابت', 'bxgy' => 'اشتري واحصل على', 'mix' => 'اختار أي عدد بسعر'];

/** Does a rule selector ({pid} | {pids:[]} | {cat}) match a line? */
function promo_match(array $sel, array $l): bool
{
    if (!empty($sel['pid'])) return (int)$l['product_id'] === (int)$sel['pid'];
    if (!empty($sel['pids'])) return in_array((int)$l['product_id'], array_map('intval', $sel['pids']), true);
    if (!empty($sel['cat'])) return (int)($l['cat_id'] ?? 0) === (int)$sel['cat'];
    return false;
}

/**
 * Bundle / buy-X-get-Y / mix-and-match promos. Lines: [product_id, cat_id, qty, total]. Units used by one promo are not reused by the next.
 * Returns [['id','name','name_en','times','discount']].
 */
function apply_promos(array $lines, array $offers): array
{
    $pool = [];
    foreach ($lines as $i => $l) {
        if (empty($l['product_id']) || (float)$l['qty'] <= 0) continue;
        $pool[] = ['i' => $i, 'product_id' => (int)$l['product_id'], 'cat_id' => (int)($l['cat_id'] ?? 0), 'left' => (float)$l['qty'], 'unit' => (float)$l['total'] / (float)$l['qty']];
    }
    $take = function (array $sel, float $qty, string $order, bool $dry) use (&$pool): ?float {
        $idx = [];
        foreach ($pool as $k => $c) if ($c['left'] > 1e-9 && promo_match($sel, $c)) $idx[] = $k;
        usort($idx, fn($a, $b) => $order === 'cheap' ? $pool[$a]['unit'] <=> $pool[$b]['unit'] : $pool[$b]['unit'] <=> $pool[$a]['unit']);
        $have = array_sum(array_map(fn($k) => $pool[$k]['left'], $idx));
        if ($have + 1e-9 < $qty) return null;
        $value = 0.0; $need = $qty;
        foreach ($idx as $k) {
            if ($need <= 1e-9) break;
            $t = min($need, $pool[$k]['left']);
            $value += $t * $pool[$k]['unit'];
            if (!$dry) $pool[$k]['left'] -= $t;
            $need -= $t;
        }
        return $value;
    };
    $res = [];
    foreach ($offers as $o) {
        if (!isset(KJ_PROMO_KINDS[$o['kind']])) continue;
        $r = is_array($o['rules']) ? $o['rules'] : (json_decode($o['rules'] ?: '{}', true) ?: []);
        $max = max(1, (int)($r['max'] ?? 50));
        $times = 0; $disc = 0.0;
        for ($n = 0; $n < $max; $n++) {
            if ($o['kind'] === 'bundle') {
                $items = $r['items'] ?? [];
                if (!$items) break;
                $ok = true;
                foreach ($items as $it) if ($take(['pid' => $it['pid']], (float)$it['qty'], 'cheap', true) === null) { $ok = false; break; }
                if (!$ok) break;
                $normal = 0.0;
                foreach ($items as $it) $normal += $take(['pid' => $it['pid']], (float)$it['qty'], 'cheap', false);
                $disc += max(0, $normal - (float)$o['value'] * 100);
            } elseif ($o['kind'] === 'bxgy') {
                $buy = $r['buy'] ?? []; $get = $r['get'] ?? [];
                $bq = (float)($buy['qty'] ?? 0); $gq = (float)($get['qty'] ?? 0);
                if ($bq <= 0 || $gq <= 0) break;
                // reserve the "get" units first from the cheapest, then the "buy" units must still exist
                $snapshot = $pool;
                $gv = $take($get, $gq, 'cheap', false);
                if ($gv === null || $take($buy, $bq, 'dear', false) === null) { $pool = $snapshot; break; }
                $disc += $gv * min(100, (float)$o['value']) / 100;
            } else { // mix
                $sel = $r['pool'] ?? []; $nq = (float)($r['qty'] ?? 0);
                if ($nq <= 0) break;
                $v = $take($sel, $nq, 'dear', false);
                if ($v === null) break;
                $disc += !empty($r['pct']) ? $v * min(100, (float)$o['value']) / 100 : max(0, $v - (float)$o['value'] * 100);
            }
            $times++;
        }
        if ($times && $disc > 0) $res[] = ['id' => (int)$o['id'], 'name' => $o['name_ar'], 'name_en' => $o['name_en'], 'times' => $times, 'discount' => (int)round($disc)];
    }
    return $res;
}

/**
 * Full cart pricing used by the website (server-side truth) and to validate: promos -> best cart offer/coupon -> free delivery.
 * $lines must already be priced (build_lines). $member: logged-in customer row or null.
 */
function price_cart(array $lines, string $channel, string $coupon, ?array $member): array
{
    $cats = [];
    foreach ($lines as &$l) {
        if ($l['product_id']) $l['cat_id'] = $cats[$l['product_id']] ??= (int)qv('SELECT cat_id FROM products WHERE id=?', [$l['product_id']]);
    }
    unset($l);
    $offers = array_values(array_filter(offers_active($channel), fn($o) => !(int)($o['members_only'] ?? 0) || $member));
    $promos = apply_promos($lines, array_filter($offers, fn($o) => isset(KJ_PROMO_KINDS[$o['kind']])));
    $promoDisc = array_sum(array_column($promos, 'discount'));
    $of = apply_offers($lines, $channel, $coupon, $promoDisc, (bool)$member);
    return ['promos' => $promos, 'promo_discount' => $promoDisc] + $of;
}

/* ============================ Videos ============================ */

function videos_public(): array
{
    return array_map(fn($v) => ['id' => (int)$v['id'], 'title' => $v['title_ar'], 'title_en' => $v['title_en'], 'src' => $v['src'], 'poster' => (string)$v['poster'],
        'place' => $v['place'], 'product' => $v['product_id'] ? (int)$v['product_id'] : null], qall('SELECT * FROM videos WHERE active=1 ORDER BY sort, id'));
}
