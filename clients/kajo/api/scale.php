<?php
// Scale station API: weigh -> price (sale + quantity tiers) -> register a sticker -> the POS scans it.
declare(strict_types=1);
require_once __DIR__ . '/../inc/logic.php';

$u = require_login();
if (!can('scale.use', $u)) json_out(['ok' => false, 'error' => 'مش عندك صلاحية الميزان'], 403);
if ($_SERVER['REQUEST_METHOD'] === 'POST') csrf_check();
$a = $_GET['a'] ?? '';

function label_out(array $l): array
{
    $p = product((int)$l['product_id']);
    $made = substr($l['printed_at'], 0, 10);
    return [
        'id' => (int)$l['id'], 'code' => $l['code'], 'svg' => ean13_svg($l['code'], 44), 'pid' => (int)$l['product_id'], 'name' => $p['name_ar'] ?? '', 'name_en' => $p['name_en'] ?? '',
        'unit' => $p['unit'] ?? 'kg', 'qty' => (float)$l['qty'], 'unit_price' => (int)$l['unit_price'], 'discount' => (int)$l['discount'], 'total' => (int)$l['total'],
        'note' => (string)$l['note'], 'printed_at' => $l['printed_at'], 'status' => $l['status'], 'made' => $made,
        'expires' => (int)($p['shelf_days'] ?? 0) > 0 ? date('Y-m-d', strtotime($made . ' +' . (int)$p['shelf_days'] . ' days')) : '',
        'origin' => (string)($p['origin'] ?? ''), 'roast' => (string)($p['roast'] ?? ''),
    ];
}

try {
    switch ($a) {
        case 'boot':
            json_out(['ok' => true, 'csrf' => csrf_token(), 'user' => ['name' => $u['name']], 'catalogue' => catalogue(true),
                'settings' => ['name' => setting('store_name_ar'), 'mode' => setting('scale_label_mode', 'serial'), 'size' => setting('scale_label_size', '58x40'), 'prefixes' => setting('scale_prefixes', ['20', '21'])],
                'recent' => array_map('label_out', qall('SELECT * FROM scale_labels ORDER BY id DESC LIMIT 30'))]);

        case 'label': {
            $in = json_in();
            $p = product((int)($in['product_id'] ?? 0));
            if (!$p || !(int)$p['active'] || $p['kind'] === 'raw') throw new RuntimeException('اختار صنف');
            $qty = round((float)($in['qty'] ?? 0), 3);
            if ($qty <= 0 || ($p['unit'] === 'kg' && $qty > 99.999)) throw new RuntimeException('الوزن غير صحيح');
            if ($p['unit'] === 'pc') $qty = max(1, round($qty));
            [$unit, $gross, $disc, $total] = price_line($p, $qty);
            $note = mb_substr(trim(implode(' · ', array_filter([(string)($in['options'] ?? ''), (string)($in['note'] ?? '')]))), 0, 120);
            $copies = max(1, min(20, (int)($in['copies'] ?? 1)));
            $mode = setting('scale_label_mode', 'serial');
            $out = [];
            for ($i = 0; $i < $copies; $i++) {
                $id = insert('scale_labels', ['code' => 'tmp-' . uuid4(), 'product_id' => (int)$p['id'], 'qty' => $qty, 'unit_price' => $unit, 'discount' => $disc, 'total' => $total,
                    'note' => $note, 'user_id' => $u['id'], 'device' => mb_substr((string)($in['device'] ?? ''), 0, 20), 'printed_at' => now()]);
                if ($mode === 'weight' && $p['plu'] && $p['unit'] === 'kg') $code = ean13_check('21' . str_pad($p['plu'], 5, '0', STR_PAD_LEFT) . str_pad((string)(int)round($qty * 1000), 5, '0', STR_PAD_LEFT));
                elseif ($mode === 'price' && $p['plu']) $code = ean13_check('22' . str_pad($p['plu'], 5, '0', STR_PAD_LEFT) . str_pad((string)min(99999, (int)round($total / 100)), 5, '0', STR_PAD_LEFT));
                else $code = ean13_check('29' . str_pad((string)$id, 10, '0', STR_PAD_LEFT));
                if ($mode !== 'serial' && qv('SELECT id FROM scale_labels WHERE code=?', [$code])) $code = ean13_check('29' . str_pad((string)$id, 10, '0', STR_PAD_LEFT));
                q('UPDATE scale_labels SET code=? WHERE id=?', [$code, $id]);
                $out[] = label_out(q1('SELECT * FROM scale_labels WHERE id=?', [$id]));
            }
            audit('scale.label', 'product', (int)$p['id'], ['qty' => $qty, 'total' => $total, 'copies' => $copies]);
            json_out(['ok' => true, 'labels' => $out]);
        }

        case 'void': {
            $in = json_in();
            $l = q1('SELECT * FROM scale_labels WHERE id=?', [(int)($in['id'] ?? 0)]);
            if (!$l || $l['status'] !== 'printed') throw new RuntimeException('الستيكر اتباع أو اتلغى قبل كده');
            q("UPDATE scale_labels SET status='void' WHERE id=?", [$l['id']]);
            audit('scale.void', 'scale_label', (int)$l['id']);
            json_out(['ok' => true]);
        }

        case 'recent':
            json_out(['ok' => true, 'recent' => array_map('label_out', qall('SELECT * FROM scale_labels ORDER BY id DESC LIMIT 30'))]);
    }
    json_out(['ok' => false, 'error' => 'unknown'], 400);
} catch (Throwable $e) {
    json_out(['ok' => false, 'error' => $e->getMessage()], 422);
}
