<?php
// Rongta RTLabel .scr builder (format "BL" v2, 56 mm wide = 448 dots at 8 dots/mm).
// Layout found by reading Rongta's own sample labels: 10-byte header ("BL",2,2,6,0, width, height),
// then one 16-byte record per scale field (visible 255/0, x, y, size, 4 more words kept from the template),
// then the 1-bit background picture from byte 516 (row-major, MSB first, 1 = printed dot), then a 1024-byte tail copied from the template.
declare(strict_types=1);

const KJ_LBL_W = 448;
const KJ_LBL_BMP = 516;

/** Fields the scale fills itself. Key = record index (= RTLabel component number - 1). */
function kj_label_fields(): array
{
    return [
        1 => ['اسم الصنف', 'كولومبي سوبريمو'], 3 => ['الوزن', '0.500kg'], 2 => ['سعر الكيلو', '980.00'], 4 => ['السعر الإجمالي', '490.00'],
        6 => ['تاريخ التعبئة', '13-12-26'], 5 => ['تاريخ الانتهاء', '12-01-27'], 0 => ['الباركود', ''], 14 => ['كود الصنف', '00101'], 9 => ['رقم PLU', '101'],
        27 => ['الوزن الصافي', '0.500kg'], 19 => ['الوزن القائم', '0.520kg'], 18 => ['وزن العبوة (الفارغ)', '0.020kg'], 13 => ['سعر الكيلو قبل الخصم', '1,050.00'],
        12 => ['الإجمالي قبل الخصم', '525.00'], 17 => ['تاريخ البيع', '13-12-26'], 25 => ['تاريخ الصنع', '13-12-26'], 28 => ['تاريخ الإنتاج', '13-12-26'],
        24 => ['مدة الصلاحية', '30'], 23 => ['ساعة التعبئة', '14:05'], 22 => ['ساعة الانتهاء', '14:05'], 26 => ['رقم الموظف', '01'],
        7 => ['رسالة 1', 'MSG 1'], 8 => ['رسالة 2', 'MSG 2'], 15 => ['كود QR', ''],
    ];
}

/** Label heights RTLabel offers at 56 mm width, with the label-type index the scale uses (A0, A1, B0, B1). */
function kj_label_kinds(): array { return [30 => 0, 50 => 1, 40 => 2, 60 => 3]; }

function kj_label_template(): string { return (string)file_get_contents(KJ_ROOT . '/assets/scale-bridge/label-template.scr'); }

/** Field records exactly as the template has them, for defaults in the editor. */
function kj_label_template_fields(): array
{
    $t = kj_label_template(); $out = [];
    for ($i = 0; $i < 31; $i++) {
        $r = unpack('v8', substr($t, 10 + $i * 16, 16));
        $out[$i] = ['on' => $r[1] ? 1 : 0, 'x' => $r[2], 'y' => $r[3], 'size' => $r[4]];
    }
    return $out;
}

/** Build the .scr: $fields[i] = [on, x, y, size]; $bmp = packed 1-bit rows (56 bytes each). */
function kj_label_build(int $hmm, array $fields, string $bmp): string
{
    $t = kj_label_template();
    $h = $hmm * 8;
    $head = substr($t, 0, KJ_LBL_BMP);
    $head = substr_replace($head, pack('vv', KJ_LBL_W, $h), 6, 4);
    foreach ($fields as $i => $f) {
        $i = (int)$i; if ($i < 0 || $i > 30) continue;
        $r = array_values(unpack('v8', substr($head, 10 + $i * 16, 16)));
        $r[0] = !empty($f['on']) ? 255 : 0;
        $r[1] = max(0, min(KJ_LBL_W - 1, (int)$f['x']));
        $r[2] = max(0, min($h - 1, (int)$f['y']));
        if ($i !== 0 && isset($f['size'])) $r[3] = max(0, min(255, (int)$f['size'])); // barcode keeps its own size words
        $head = substr_replace($head, pack('v8', ...$r), 10 + $i * 16, 16);
    }
    $need = KJ_LBL_W / 8 * $h;
    $bmp = str_pad(substr($bmp, 0, $need), $need, "\0");
    return $head . $bmp . substr($t, KJ_LBL_BMP + KJ_LBL_W / 8 * 320); // tail (1024 bytes) kept from the template
}

function kj_label_file(): string { return KJ_STORAGE . '/scale-label.scr'; }
