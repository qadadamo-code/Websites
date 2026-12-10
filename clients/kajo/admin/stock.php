<?php
declare(strict_types=1);
require_once __DIR__ . '/_init.php';
require_perm('stock.manage');
$tab = $_GET['tab'] ?? 'levels';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $act = post('act');
    try {
        if ($act === 'receive') {
            $sup = trim((string)post('supplier'));
            $sid = null;
            if ($sup !== '') $sid = (int)qv('SELECT id FROM suppliers WHERE name=?', [$sup]) ?: insert('suppliers', ['name' => $sup, 'created_at' => now()]);
            db()->beginTransaction();
            $rid = insert('receipts_in', ['supplier_id' => $sid, 'ref' => trim((string)post('ref')), 'note' => trim((string)post('note')), 'user_id' => user()['id'], 'at' => now()]);
            $total = 0; $n = 0;
            foreach ((array)($_POST['pid'] ?? []) as $i => $pid) {
                $qty = (float)($_POST['qty'][$i] ?? 0);
                if (!(int)$pid || $qty <= 0) continue;
                $cost = to_cents($_POST['cost'][$i] ?? 0);
                $exp = preg_match('/^\d{4}-\d\d-\d\d$/', $_POST['exp'][$i] ?? '') ? $_POST['exp'][$i] : null;
                stock_in((int)$pid, $qty, $cost, 'purchase', ['ref_type' => 'receipt', 'ref_id' => $rid, 'expires_on' => $exp, 'note' => $sup]);
                $total += (int)round($cost * $qty); $n++;
            }
            if (!$n) throw new RuntimeException('اكتب صنف واحد على الأقل بالكمية');
            $paidAmt = post('paid') ? $total : min($total, to_cents(post('paid_amount')));
            update('receipts_in', $rid, ['total' => $total, 'paid' => $paidAmt, 'paid_from' => (int)post('paid_from') ?: null]);
            journal_purchase($rid, (int)post('paid_from'));
            db()->commit();
            audit('stock.receive', 'receipt', $rid, ['total' => $total, 'supplier' => $sup]);
            flash("اتسجل الاستلام ($n أصناف بقيمة " . money($total) . ')');
            redirect('stock.php?tab=moves');
        }
        if ($act === 'count') {
            $n = 0;
            db()->beginTransaction();
            foreach ((array)($_POST['real'] ?? []) as $pid => $real) {
                if ($real === '' || !is_numeric($real)) continue;
                $have = stock_of((int)$pid);
                $diff = round((float)$real - $have, 3);
                if (abs($diff) < 0.0005) continue;
                if ($diff > 0) { stock_in((int)$pid, $diff, 0, 'adjust', ['note' => 'جرد: ' . post('note')]); $val = -(int)round($diff * (int)product((int)$pid)['cost']); }
                else $val = stock_out((int)$pid, -$diff, 'adjust', ['note' => 'جرد: ' . post('note')]);
                journal_stock_adjust($val, 'تسوية جرد: ' . product((int)$pid)['name_ar']);
                $n++;
            }
            db()->commit();
            audit('stock.count', 'stock', null, ['changed' => $n]);
            flash($n ? "اتسجل الجرد: $n أصناف اتعدلت" : 'مفيش فروقات');
            redirect('stock.php');
        }
        if ($act === 'waste') {
            $pid = (int)post('pid'); $qty = (float)post('qty');
            if (!$pid || $qty <= 0) throw new RuntimeException('اختار الصنف والكمية');
            db()->beginTransaction();
            $c = stock_out($pid, $qty, 'waste', ['note' => trim((string)post('reason'))]);
            journal_stock_adjust($c, 'هالك: ' . product($pid)['name_ar'] . ' · ' . trim((string)post('reason')));
            db()->commit();
            audit('stock.waste', 'product', $pid, ['qty' => $qty, 'cost' => $c, 'reason' => post('reason')]);
            flash('اتسجل الهالك بتكلفة ' . money($c));
            redirect('stock.php?tab=moves');
        }
    } catch (Throwable $e) {
        if (db()->inTransaction()) db()->rollBack();
        flash($e->getMessage(), 'err');
        redirect('stock.php?tab=' . $tab);
    }
}

$prods = qall("SELECT p.*, c.name_ar cat, c.line FROM products p LEFT JOIN categories c ON c.id=p.cat_id WHERE p.active=1 AND p.track=1 AND p.components IN ('[]','') ORDER BY c.sort, p.sort");
$stock = stock_map();
layout_head('المخزون والدفعات', 'stock.php');
$tabs = ['levels' => 'الأرصدة', 'lots' => 'الدفعات وتواريخها', 'receive' => 'استلام بضاعة', 'count' => 'جرد', 'waste' => 'هالك', 'moves' => 'حركة المخزون'];
echo '<div class="tabs-h">';
foreach ($tabs as $k => $l) echo '<a href="?tab=' . $k . '" class="' . ($tab === $k ? 'on' : '') . '">' . $l . '</a>';
echo '</div>';

if ($tab === 'levels') {
    $value = 0;
    foreach ($prods as $p) $value += max(0, $stock[(int)$p['id']] ?? 0) * (int)$p['cost'];
    echo '<div class="kpis"><div class="kpi"><small>قيمة المخزون بالتكلفة</small><b>' . money($value) . '</b></div><div class="kpi olive"><small>أصناف متابعة</small><b>' . count($prods) . '</b></div></div>';
    echo '<div class="card tbl-wrap"><table class="t"><tr><th>الصنف</th><th>الفئة</th><th class="n">المتاح</th><th class="n">حد الطلب</th><th class="n">التكلفة</th><th class="n">القيمة</th><th class="n">أقرب انتهاء</th></tr>';
    foreach ($prods as $p) {
        $s = $stock[(int)$p['id']] ?? 0;
        $ne = qv('SELECT MIN(expires_on) FROM lots WHERE product_id=? AND qty_left>0', [$p['id']]);
        echo '<tr><td><span class="line-dot line-' . e($p['line']) . '"></span>' . e($p['name_ar']) . ($p['kind'] === 'raw' ? ' <span class="badge">خامة</span>' : '') . '</td><td class="muted">' . e($p['cat']) . '</td>';
        echo '<td class="n ' . ($s <= (float)$p['reorder'] ? 'neg' : '') . '"><b>' . e(qty_fmt($s, $p['unit'])) . '</b></td><td class="n muted">' . e(qty_fmt((float)$p['reorder'], $p['unit'])) . '</td>';
        echo '<td class="n muted">' . money($p['cost']) . '</td><td class="n">' . money(max(0, $s) * (int)$p['cost']) . '</td><td class="n ' . ($ne && $ne < date('Y-m-d', strtotime('+10 days')) ? 'neg' : 'muted') . '">' . e($ne ?: '—') . '</td></tr>';
    }
    echo '</table></div>';
}

if ($tab === 'lots') {
    $lots = qall('SELECT l.*, p.name_ar, p.unit FROM lots l JOIN products p ON p.id=l.product_id WHERE l.qty_left>0 ORDER BY COALESCE(l.expires_on,"9999"), l.id');
    echo '<div class="card tbl-wrap"><p class="help">البيع بيسحب من الدفعة الأقدم انتهاءً الأول (FIFO). كود الدفعة مطبوع على ليبل الكيس.</p><table class="t"><tr><th>الدفعة</th><th>الصنف</th><th>المصدر</th><th class="n">دخل</th><th class="n">المتبقي</th><th class="n">تكلفة الوحدة</th><th class="n">تاريخ التحميص/التعبئة</th><th class="n">تنتهي</th><th></th></tr>';
    $src = KJ_MOVE_TYPES;
    foreach ($lots as $l) echo '<tr><td dir="ltr" style="text-align:start">' . e($l['code']) . '</td><td>' . e($l['name_ar']) . '</td><td class="muted">' . e($src[$l['source']] ?? $l['source']) . '</td><td class="n muted">' . e(qty_fmt((float)$l['qty_in'], $l['unit'])) . '</td><td class="n"><b>' . e(qty_fmt((float)$l['qty_left'], $l['unit'])) . '</b></td><td class="n">' . money($l['unit_cost']) . '</td><td class="n">' . e($l['made_on']) . '</td><td class="n ' . ($l['expires_on'] && $l['expires_on'] < today() ? 'neg' : '') . '">' . e($l['expires_on'] ?: '—') . '</td><td><a class="btn sm" href="labels.php?lot=' . $l['id'] . '">ليبل</a></td></tr>';
    echo '</table></div>';
}

$opts = '';
foreach ($prods as $p) $opts .= '<option value="' . $p['id'] . '" data-cost="' . ((int)$p['cost'] / 100) . '">' . e($p['name_ar']) . ' (' . ($p['unit'] === 'kg' ? 'كجم' : 'قطعة') . ')</option>';

if ($tab === 'receive') {
    $sups = qall('SELECT name FROM suppliers ORDER BY name');
    ?>
    <form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="receive">
      <div class="row"><div><label>المورد</label><input name="supplier" list="sups"><datalist id="sups"><?php foreach ($sups as $s) echo '<option value="' . e($s['name']) . '">'; ?></datalist></div><div><label>رقم فاتورة المورد</label><input name="ref"></div><div><label>ملاحظة</label><input name="note"></div></div>
      <table class="t" style="margin-top:14px" id="rl"><tr><th>الصنف</th><th>الكمية</th><th>سعر الوحدة (ج.م)</th><th>تاريخ الانتهاء (اختياري)</th></tr>
      <?php for ($i = 0; $i < 6; $i++): ?><tr><td><select name="pid[]" onchange="var o=this.selectedOptions[0];var c=this.closest('tr').querySelector('[name^=cost]');if(o&&!c.value)c.value=o.dataset.cost||''"><option value="">—</option><?= $opts ?></select></td><td><input name="qty[]" inputmode="decimal"></td><td><input name="cost[]" inputmode="decimal"></td><td><input type="date" name="exp[]"></td></tr><?php endfor; ?></table>
      <div class="row" style="margin-top:12px"><label class="chk"><input type="checkbox" name="paid" value="1" checked> اتدفع بالكامل للمورد</label>
        <div><label>أو المدفوع جزئيًا (ج.م)</label><input name="paid_amount" inputmode="decimal" placeholder="0 = آجل بالكامل"></div>
        <div><label>اتدفع من</label><select name="paid_from"><?php foreach (cash_accounts() as $ca): ?><option value="<?= $ca['id'] ?>"<?= $ca['code'] === '1110' ? ' selected' : '' ?>><?= e($ca['name']) ?></option><?php endforeach; ?></select></div></div>
        <p class="help">اللي متدفعش بيتسجل على حساب المورد في <a href="finance.php?tab=suppliers">المالية ← الموردين</a>.</p>
      <div class="bar-actions" style="margin-top:16px"><button class="btn primary">تسجيل الاستلام</button></div>
      <p class="help">التكلفة المتوسطة للصنف بتتحدث لوحدها، وكل استلام بيعمل دفعة جديدة.</p>
    </form>
    <?php
}

if ($tab === 'count') {
    echo '<form method="post" class="card">' . csrf_field() . '<input type="hidden" name="act" value="count"><p class="help">اكتب الرصيد الفعلي للأصناف اللي عدّيتها بس، والباقي سيبه فاضي. الفرق بيتسجل حركة «تسوية جرد» باسمك.</p>';
    echo '<table class="t"><tr><th>الصنف</th><th class="n">الرصيد في النظام</th><th>الرصيد الفعلي</th></tr>';
    foreach ($prods as $p) echo '<tr><td>' . e($p['name_ar']) . '</td><td class="n">' . e(qty_fmt($stock[(int)$p['id']] ?? 0, $p['unit'])) . '</td><td><input name="real[' . $p['id'] . ']" inputmode="decimal" placeholder="' . ($p['unit'] === 'kg' ? 'كجم' : 'قطعة') . '"></td></tr>';
    echo '</table><label>ملاحظة</label><input name="note" placeholder="جرد آخر الشهر"><div class="bar-actions" style="margin-top:16px"><button class="btn primary">حفظ الجرد</button></div></form>';
}

if ($tab === 'waste') {
    echo '<form method="post" class="card narrow">' . csrf_field() . '<input type="hidden" name="act" value="waste"><label>الصنف</label><select name="pid" required><option value="">—</option>' . $opts . '</select><label>الكمية</label><input name="qty" inputmode="decimal" required><label>السبب</label><input name="reason" required placeholder="عينات تذوق / كيس مقطوع / رطوبة"><div class="bar-actions" style="margin-top:16px"><button class="btn primary">تسجيل الهالك</button></div></form>';
}

if ($tab === 'moves') {
    [$from, $to, $f, $t] = date_range();
    echo range_form($from, $to, '<input type="hidden" name="tab" value="moves">');
    $mv = qall('SELECT m.*, p.name_ar, p.unit, u.name uname, l.code lot FROM stock_moves m JOIN products p ON p.id=m.product_id LEFT JOIN users u ON u.id=m.user_id LEFT JOIN lots l ON l.id=m.lot_id WHERE m.at BETWEEN ? AND ? ORDER BY m.id DESC LIMIT 500', [$f, $t]);
    echo '<div class="card tbl-wrap"><table class="t"><tr><th>الوقت</th><th>الصنف</th><th>النوع</th><th class="n">الكمية</th><th>الدفعة</th><th class="n">تكلفة</th><th>بواسطة</th><th>ملاحظة</th></tr>';
    foreach ($mv as $m) echo '<tr><td class="muted small">' . e(substr($m['at'], 0, 16)) . '</td><td>' . e($m['name_ar']) . '</td><td>' . e(KJ_MOVE_TYPES[$m['type']] ?? $m['type']) . '</td><td class="n ' . ((float)$m['qty'] < 0 ? 'neg' : 'pos') . '" dir="ltr">' . ((float)$m['qty'] > 0 ? '+' : '') . e(qty_fmt((float)$m['qty'], $m['unit'])) . '</td><td class="muted small" dir="ltr">' . e($m['lot']) . '</td><td class="n muted">' . money(abs((float)$m['qty']) * (int)$m['unit_cost']) . '</td><td class="muted">' . e($m['uname']) . '</td><td class="muted small">' . e($m['note']) . '</td></tr>';
    echo '</table></div>';
}
layout_foot();
