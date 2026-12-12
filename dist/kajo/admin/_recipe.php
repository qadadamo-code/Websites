<?php
// Shared recipe (coffee blend) form for customers.php and recipes.php.
declare(strict_types=1);

function blendable_products(): array
{
    return qall("SELECT id, name_ar, price, sale_price, sale_from, sale_to FROM products WHERE active=1 AND blendable=1 AND unit='kg' ORDER BY sort, id");
}

/** Render the recipe editor. $r = recipe row or []. Hidden inputs are added by the caller. */
function recipe_form(array $r): string
{
    $cfg = recipe_cfg();
    $parts = json_decode($r['parts'] ?? '[]', true) ?: [];
    $extras = json_decode($r['extras'] ?? '[]', true) ?: [];
    $prods = blendable_products();
    $opts = function ($cur) use ($prods) {
        $h = '<option value="">—</option>';
        foreach ($prods as $p) $h .= '<option value="' . $p['id'] . '" data-price="' . unit_price($p) . '"' . ((int)$cur === (int)$p['id'] ? ' selected' : '') . '>' . e($p['name_ar']) . ' · ' . e(money(unit_price($p))) . '/كجم</option>';
        return $h;
    };
    $h = '<div class="row"><div><label>اسم الخلطة</label><input name="r_name" required value="' . e($r['name'] ?? '') . '" placeholder="خلطة الأستاذ أحمد"></div>'
        . '<div style="max-width:200px"><label>الكمية المعتادة (جم)</label><select name="r_g">' . sel(array_combine($cfg['sizes'], array_map(fn($g) => $g >= 1000 ? ($g / 1000) . ' كجم' : $g . ' جم', $cfg['sizes'])), (string)($r['default_g'] ?? 250)) . '</select></div></div>';
    $h .= '<div class="blend" data-fee="' . (int)round((float)$cfg['fee_per_kg'] * 100) . '">';
    for ($i = 0; $i < max(4, (int)$cfg['max_parts']); $i++) {
        $pt = $parts[$i] ?? [];
        $h .= '<div class="row blend-row"><div><label>نوع البن ' . ($i + 1) . '</label><select name="r_pid[]">' . $opts($pt['id'] ?? '') . '</select></div>'
            . '<div style="max-width:160px"><label>النسبة %</label><input name="r_pct[]" inputmode="decimal" value="' . e($pt['pct'] ?? '') . '"></div></div>';
    }
    $h .= '<div class="blend-sum"><span>المجموع: <b data-sum>0</b>%</span><span>سعر الكيلو: <b data-kg>—</b></span></div></div>';
    $h .= '<div class="row"><div><label>درجة التحميص</label><select name="r_roast">' . sel(['' => '—'] + array_combine($cfg['roasts'], $cfg['roasts']), $r['roast'] ?? '') . '</select></div>'
        . '<div><label>الطحن</label><select name="r_grind">' . sel(['' => '—'] + array_combine($cfg['grinds'], $cfg['grinds']), $r['grind'] ?? '') . '</select></div></div>';
    if ($cfg['extras']) {
        $h .= '<label>إضافات</label><div class="row">';
        foreach ($cfg['extras'] as $x) $h .= '<label class="chk"><input type="checkbox" name="r_extras[]" value="' . e($x['name']) . '"' . (in_array($x['name'], $extras, true) ? ' checked' : '') . '> ' . e($x['name']) . ((float)($x['price'] ?? 0) ? ' (+' . e(money((int)round($x['price'] * 100))) . '/كجم)' : '') . '</label>';
        $h .= '</div>';
    }
    $h .= '<label>ملاحظات التحضير</label><input name="r_note" value="' . e($r['note'] ?? '') . '" placeholder="مثلا: تحويجة خفيفة، كيس محكم">';
    $h .= <<<'JS'
<script>(function(){var b=document.querySelector('.blend');if(!b)return;function f(){var s=0,kg=0;b.querySelectorAll('.blend-row').forEach(function(r){var o=r.querySelector('select').selectedOptions[0],p=parseFloat(r.querySelector('input').value)||0;if(o&&o.value){s+=p;kg+=(+o.dataset.price||0)*p/100}});
b.querySelector('[data-sum]').textContent=Math.round(s*10)/10;b.querySelector('[data-sum]').style.color=Math.abs(s-100)<.5?'':'#a63d2a';b.querySelector('[data-kg]').textContent=kg?Math.round((kg+(+b.dataset.fee||0))/100).toLocaleString('en')+' ج.م':'—'}
b.addEventListener('input',f);b.addEventListener('change',f);f()})()</script>
JS;
    return $h;
}

/** Read the recipe form into recipe_save() input. */
function recipe_post(): array
{
    $parts = [];
    foreach ((array)($_POST['r_pid'] ?? []) as $i => $pid) if ((int)$pid) $parts[] = ['id' => (int)$pid, 'pct' => (float)($_POST['r_pct'][$i] ?? 0)];
    return ['name' => post('r_name'), 'parts' => $parts, 'roast' => post('r_roast'), 'grind' => post('r_grind'), 'extras' => (array)($_POST['r_extras'] ?? []),
        'g' => (int)post('r_g'), 'note' => post('r_note'), 'public' => post('r_public') ? 1 : 0];
}
