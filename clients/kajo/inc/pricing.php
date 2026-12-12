<?php
// Pricing engine shared by the POS (mirrored in pos.js), the scale station and the website (mirrored in site.js).
// Sale price (date window) -> quantity tiers (% off a line by qty) -> cart offers (best auto offer or coupon, free delivery).
declare(strict_types=1);

function sale_active(array $p, ?string $day = null): bool
{
    $day = $day ?: today();
    return (int)($p['sale_price'] ?? 0) > 0 && (int)$p['sale_price'] < (int)$p['price']
        && (empty($p['sale_from']) || $p['sale_from'] <= $day) && (empty($p['sale_to']) || $p['sale_to'] >= $day);
}

function unit_price(array $p): int { return sale_active($p) ? (int)$p['sale_price'] : (int)$p['price']; }

function tier_pct(array $p, float $qty): float
{
    $best = 0.0;
    foreach (json_decode($p['tiers'] ?? '[]', true) ?: [] as $t) {
        if ($qty + 1e-9 >= (float)($t['min'] ?? 0) && (float)($t['pct'] ?? 0) > $best) $best = (float)$t['pct'];
    }
    return min(90.0, $best);
}

/** Price one line: [unit, gross, discount, total]. */
function price_line(array $p, float $qty): array
{
    $unit = unit_price($p);
    $gross = (int)round($unit * $qty);
    $disc = (int)round($gross * tier_pct($p, $qty) / 100);
    return [$unit, $gross, $disc, $gross - $disc];
}

function offers_active(string $channel): array
{
    $day = today();
    $col = $channel === 'pos' ? 'pos' : 'online';
    return qall("SELECT * FROM offers WHERE active=1 AND $col=1 AND (starts IS NULL OR starts='' OR starts<=?) AND (ends IS NULL OR ends='' OR ends>=?)
        AND (max_uses=0 OR uses<max_uses) ORDER BY id", [$day, $day]);
}

/**
 * Cart-level offer. $lines = priced lines (product_id,total). Returns ['offer'=>row|null,'discount'=>int,'free_delivery'=>bool,'coupon_error'=>?string].
 * The best automatic offer applies, a valid coupon replaces it when it gives more.
 */
function apply_offers(array $lines, string $channel, string $coupon = '', int $promoDisc = 0, bool $member = false): array
{
    $coupon = strtoupper(trim($coupon));
    $sub = array_sum(array_column($lines, 'total')) - $promoDisc;
    $best = ['offer' => null, 'discount' => 0, 'free_delivery' => false, 'coupon_error' => null];
    $couponFound = false;
    foreach (offers_active($channel) as $o) {
        if (in_array($o['kind'], ['bundle', 'bxgy', 'mix'], true)) continue;
        if ((int)($o['members_only'] ?? 0) && !$member) continue;
        $isCoupon = (string)$o['code'] !== '';
        if ($isCoupon && strtoupper($o['code']) !== $coupon) continue;
        if ($isCoupon) $couponFound = true;
        if ($sub < (int)$o['min_total']) { if ($isCoupon) $best['coupon_error'] = 'الكود محتاج طلب بحد أدنى ' . money((int)$o['min_total']); continue; }
        if ($o['kind'] === 'free_delivery') { $best['free_delivery'] = true; continue; }
        $base = 0;
        foreach ($lines as $l) {
            if ($o['scope'] === 'all') $base += $l['total'] - (int)round($promoDisc * ($l['total'] / max(1, $sub + $promoDisc)));
            elseif ($o['scope'] === 'product' && (int)$l['product_id'] === (int)$o['target_id']) $base += $l['total'];
            elseif ($o['scope'] === 'cat' && $l['product_id'] && (int)qv('SELECT cat_id FROM products WHERE id=?', [$l['product_id']]) === (int)$o['target_id']) $base += $l['total'];
        }
        if ($base <= 0) continue;
        $d = $o['kind'] === 'amount' ? min($base, (int)round((float)$o['value'] * 100)) : (int)round($base * min(100, (float)$o['value']) / 100);
        if ($d > $best['discount']) { $best['offer'] = $o; $best['discount'] = $d; }
    }
    if ($coupon !== '' && !$couponFound && !$best['coupon_error']) $best['coupon_error'] = 'الكود مش صحيح أو انتهى';
    return $best;
}

/** Public shape of offers for the website / POS (no internal counters). */
function offers_public(string $channel): array
{
    return array_map(fn($o) => [
        'id' => (int)$o['id'], 'name' => $o['name_ar'], 'name_en' => $o['name_en'], 'kind' => $o['kind'], 'value' => (float)$o['value'],
        'scope' => $o['scope'], 'target' => (int)$o['target_id'], 'min' => (int)$o['min_total'], 'coupon' => (string)$o['code'] !== '', 'banner' => (int)$o['show_banner'],
        'code' => $channel === 'pos' ? (string)$o['code'] : null,
        'rules' => json_decode($o['rules'] ?? '{}', true) ?: new stdClass(), 'desc' => (string)($o['desc_ar'] ?? ''), 'desc_en' => (string)($o['desc_en'] ?? ''),
        'image' => (string)($o['image'] ?? ''), 'members' => (int)($o['members_only'] ?? 0), 'ends' => (string)($o['ends'] ?? ''),
    ], offers_active($channel));
}

/* ---------------- EAN-13 ---------------- */
function ean13_check(string $d12): string
{
    $s = 0;
    for ($i = 0; $i < 12; $i++) $s += (int)$d12[$i] * ($i % 2 ? 3 : 1);
    return $d12 . ((10 - $s % 10) % 10);
}

function ean13_svg(string $code, int $h = 46, bool $text = true): string
{
    if (!preg_match('/^\d{13}$/', $code)) return '';
    $L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
    $G = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111'];
    $R = ['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100'];
    $P = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
    $bits = '101';
    $par = $P[(int)$code[0]];
    for ($i = 1; $i <= 6; $i++) $bits .= $par[$i - 1] === 'L' ? $L[(int)$code[$i]] : $G[(int)$code[$i]];
    $bits .= '01010';
    for ($i = 7; $i <= 12; $i++) $bits .= $R[(int)$code[$i]];
    $bits .= '101';
    $w = strlen($bits) + 18;
    $th = $text ? $h + 11 : $h;
    $svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' . $w . ' ' . $th . '" preserveAspectRatio="none" class="ean">';
    $svg .= '<rect width="100%" height="100%" fill="#fff"/>';
    for ($i = 0, $n = strlen($bits); $i < $n; $i++) {
        if ($bits[$i] !== '1') continue;
        $guard = $i < 3 || ($i >= 45 && $i < 50) || $i >= 92;
        $svg .= '<rect x="' . ($i + 9) . '" y="0" width="1" height="' . ($guard && $text ? $h + 5 : $h) . '" fill="#000"/>';
    }
    if ($text) {
        $svg .= '<text x="3" y="' . ($h + 10) . '" font-size="10" font-family="monospace">' . $code[0] . '</text>';
        $svg .= '<text x="' . (9 + 24) . '" y="' . ($h + 10) . '" font-size="10" font-family="monospace" text-anchor="middle">' . substr($code, 1, 6) . '</text>';
        $svg .= '<text x="' . (9 + 70) . '" y="' . ($h + 10) . '" font-size="10" font-family="monospace" text-anchor="middle">' . substr($code, 7, 6) . '</text>';
    }
    return $svg . '</svg>';
}
