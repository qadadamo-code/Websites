<?php
declare(strict_types=1);
require_once __DIR__ . '/_init.php';
require_perm('stock.manage');
$tab = $_GET['tab'] ?? 'levels';
$whs = warehouses();
$whOpts = wh_opts();
$whSel = isset($_GET['wh']) && isset($whOpts[(int)$_GET['wh']]) ? (int)$_GET['wh'] : 0;

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $act = post('act');
    try {
        if ($act === 'receive') {
            $wh = (int)post('wh') ?: wh_for('receive');
            $sup = trim((string)post('supplier'));
            $sid = null;
            if ($sup !== '') $sid = (int)qv('SELECT id FROM suppliers WHERE name=?', [$sup]) ?: insert('suppliers', ['name' => $sup, 'created_at' => now()]);
            db()->beginTransaction();
            $rid = insert('receipts_in', ['supplier_id' => $sid, 'ref' => trim((string)post('ref')), 'note' => trim((string)post('note')), 'user_id' => user()['id'], 'at' => now(), 'wh_id' => $wh]);
            $total = 0; $n = 0;
            foreach ((array)($_POST['pid'] ?? []) as $i => $pid) {
                $qty = (float)($_POST['qty'][$i] ?? 0);
                if (!(int)$pid || $qty <= 0) continue;
                $cost = to_cents($_POST['cost'][$i] ?? 0);
                $exp = preg_match('/^\d{4}-\d\d-\d\d$/', $_POST['exp'][$i] ?? '') ? $_POST['exp'][$i] : null;
                stock_in((int)$pid, $qty, $cost, 'purchase', ['wh' => $wh, 'ref_type' => 'receipt', 'ref_id' => $rid, 'expires_on' => $exp, 'note' => $sup]);
                $total += (int)round($cost * $qty); $n++;
            }
            if (!$n) throw new RuntimeException('اكتب صنف واحد على الأقل بالكمية');
            $paidAmt = post('paid') ? $total : min($total, to_cents(post('paid_amount')));
            update('receipts_in', $rid, ['total' => $total, 'paid' => $paidAmt, 'paid_from' => (int)post('paid_from') ?: null]);
            journal_purchase($rid, (int)post('paid_from'));
            db()->commit();
            audit('stock.receive', 'receipt', $rid, ['total' => $total, 'supplier' => $sup, 'wh' => $wh]);
            flash("اتسجل الاستلام في " . wh_name($wh) . " ($n أصناف بقيمة " . money($total) . ')');
            redirect('stock.php?tab=moves');
        }
        if ($act === 'transfer') {
            $lines = [];
            foreach ((array)($_POST['pid'] ?? []) as $i => $pid) {
                $qty = (float)($_POST['qty'][$i] ?? 0);
                if ((int)$pid && $qty > 0) $lines[] = [(int)$pid, $qty];
            }
            db()->beginTransaction();
            $tid = transfer_create((int)post('from'), (int)post('to'), $lines, trim((string)post('note')), (bool)post('now'));
            db()->commit();
            flash(post('now') ? 'اتعمل التحويل واتسلّم' : 'اتعمل التحويل وفي الطريق، استلمه من المخزن اللي رايح له');
            redirect('stock.php?tab=transfers&id=' . $tid);
        }
        if ($act === 'transfer_receive') {
            $got = [];
            foreach ((array)($_POST['got'] ?? []) as $lid => $v) if ($v !== '' && is_numeric($v)) $got[(int)$lid] = (float)$v;
            db()->beginTransaction();
            transfer_receive((int)post('id'), $got);
            db()->commit();
            audit('stock.transfer.receive', 'transfer', (int)post('id'));
            flash('اتسلّم التحويل');
            redirect('stock.php?tab=transfers&id=' . (int)post('id'));
        }
        if ($act === 'transfer_cancel') {
            $t = q1('SELECT * FROM transfers WHERE id=?', [(int)post('id')]);
            if (!$t || $t['status'] !== 'sent') throw new RuntimeException('مينفعش تلغي تحويل مستلم');
            db()->beginTransaction();
            // return every lot to the source warehouse as it left
            foreach (qall('SELECT * FROM transfer_lines WHERE transfer_id=?', [$t['id']]) as $l)
                foreach (json_decode($l['lots'] ?: '[]', true) ?: [] as $src) {
                    $lot = insert('lots', ['product_id' => $l['product_id'], 'wh_id' => $t['from_wh'], 'code' => $src['code'], 'qty_in' => $src['qty'], 'qty_left' => $src['qty'], 'unit_cost' => (int)$src['unit_cost'], 'made_on' => $src['made_on'], 'expires_on' => $src['expires_on'], 'source' => 'transfer_in', 'note' => 'إلغاء ' . $t['code'], 'created_at' => now()]);
                    insert('stock_moves', ['product_id' => $l['product_id'], 'lot_id' => $lot, 'wh_id' => $t['from_wh'], 'qty' => $src['qty'], 'unit_cost' => (int)$src['unit_cost'], 'type' => 'transfer_in', 'ref_type' => 'transfer', 'ref_id' => $t['id'], 'note' => 'إلغاء ' . $t['code'], 'user_id' => user()['id'], 'at' => now()]);
                }
            q("UPDATE transfers SET status='cancelled' WHERE id=?", [$t['id']]);
            db()->commit();
            audit('stock.transfer.cancel', 'transfer', (int)$t['id']);
            flash('اتلغى التحويل والبضاعة رجعت مكانها');
            redirect('stock.php?tab=transfers');
        }
        if ($act === 'count_open') {
            $cid = count_open((int)post('wh'), (int)post('cat') ?: null, (bool)post('blind'), trim((string)post('note')));
            flash('اتفتح الجرد. اكتب الكميات الفعلية واحفظ، وبعدين رحّله');
            redirect('stock.php?tab=counts&id=' . $cid);
        }
        if ($act === 'count_save' || $act === 'count_post') {
            $cid = (int)post('id');
            $c = q1('SELECT * FROM counts WHERE id=?', [$cid]);
            if (!$c || $c['status'] !== 'open') throw new RuntimeException('الجرد ده مقفول');
            foreach ((array)($_POST['counted'] ?? []) as $lid => $v)
                q('UPDATE count_lines SET counted=? WHERE id=? AND count_id=?', [($v === '' || !is_numeric($v)) ? null : (float)$v, (int)$lid, $cid]);
            if ($act === 'count_post') {
                db()->beginTransaction();
                $v = count_post($cid);
                db()->commit();
                flash('اترحّل الجرد. قيمة الفرق: ' . money($v));
            } else flash('اتحفظت الكميات');
            redirect('stock.php?tab=counts&id=' . $cid);
        }
        if ($act === 'count_cancel') {
            q("UPDATE counts SET status='cancelled' WHERE id=? AND status='open'", [(int)post('id')]);
            flash('اتلغى الجرد');
            redirect('stock.php?tab=counts');
        }
        if ($act === 'waste') {
            $pid = (int)post('pid'); $qty = (float)post('qty'); $wh = (int)post('wh') ?: wh_for('pos');
            if (!$pid || $qty <= 0) throw new RuntimeException('اختار الصنف والكمية');
            db()->beginTransaction();
            $c = stock_out($pid, $qty, 'waste', ['wh' => $wh, 'note' => trim((string)post('reason'))]);
            journal_stock_adjust($c, 'هالك: ' . product($pid)['name_ar'] . ' · ' . trim((string)post('reason')));
            db()->commit();
            audit('stock.waste', 'product', $pid, ['qty' => $qty, 'cost' => $c, 'reason' => post('reason'), 'wh' => $wh]);
            flash('اتسجل الهالك بتكلفة ' . money($c));
            redirect('stock.php?tab=moves');
        }
        if ($act === 'wh_save') {
            $id = (int)post('id');
            $row = ['name' => trim((string)post('name')), 'code' => strtoupper(trim((string)post('code'))) ?: 'WH', 'kind' => in_array(post('kind'), ['store', 'warehouse', 'production', 'branch'], true) ? post('kind') : 'store',
                'address' => trim((string)post('address')), 'sells' => post('sells') ? 1 : 0, 'sort' => (int)post('sort'), 'active' => post('active') ? 1 : 0, 'note' => trim((string)post('note'))];
            if ($row['name'] === '') throw new RuntimeException('اكتب اسم المخزن');
            if ($id) {
                if (!$row['active'] && (float)qv('SELECT COALESCE(SUM(qty),0) FROM stock_moves WHERE wh_id=?', [$id]) > 0.0005) throw new RuntimeException('فيه بضاعة في المخزن ده. حوّلها الأول قبل ما تقفله');
                update('warehouses', $id, $row);
            } else $id = insert('warehouses', $row + ['created_at' => now()]);
            foreach (['pos', 'online', 'receive', 'roast'] as $k) if (isset($_POST['wh_' . $k]) && (int)$_POST['wh_' . $k]) set_setting('wh_' . $k, (int)$_POST['wh_' . $k]);
            audit('stock.warehouse', 'warehouse', $id, $row);
            flash('اتحفظ المخزن');
            redirect('stock.php?tab=wh');
        }
        if ($act === 'wh_roles') {
            foreach (['pos', 'online', 'receive', 'roast'] as $k) if ((int)post('wh_' . $k)) set_setting('wh_' . $k, (int)post('wh_' . $k));
            audit('stock.wh_roles', 'settings');
            flash('اتحفظ توزيع المخازن');
            redirect('stock.php?tab=wh');
        }
    } catch (Throwable $e) {
        if (db()->inTransaction()) db()->rollBack();
        flash($e->getMessage(), 'err');
        redirect('stock.php?tab=' . urlencode($tab) . (isset($_GET['id']) ? '&id=' . (int)$_GET['id'] : ''));
    }
}

$prods = qall("SELECT p.*, c.name_ar cat, c.line FROM products p LEFT JOIN categories c ON c.id=p.cat_id WHERE p.active=1 AND p.track=1 AND p.components IN ('[]','') ORDER BY c.sort, p.sort");
$grid = stock_grid();
$sum = fn(int $pid, int $wh = 0) => $wh ? ($grid[$pid][$wh] ?? 0) : array_sum($grid[$pid] ?? []);
layout_head('المخازن والمخزون', 'stock.php');
$openTr = (int)qv("SELECT COUNT(*) FROM transfers WHERE status='sent'");
$openCnt = (int)qv("SELECT COUNT(*) FROM counts WHERE status='open'");
$tabs = ['levels' => 'الأرصدة', 'lots' => 'الدفعات', 'receive' => 'استلام بضاعة', 'transfers' => 'تحويلات' . ($openTr ? " ($openTr)" : ''), 'counts' => 'جرد' . ($openCnt ? " ($openCnt)" : ''), 'waste' => 'هالك', 'moves' => 'الحركة', 'wh' => 'المخازن'];
echo '<div class="tabs-h">';
foreach ($tabs as $k => $l) echo '<a href="?tab=' . $k . '" class="' . ($tab === $k ? 'on' : '') . '">' . $l . '</a>';
echo '</div>';
$whFilter = function (string $tab) use ($whOpts, $whSel) {
    $h = '<div class="chips"><a href="?tab=' . $tab . '" class="' . (!$whSel ? 'on' : '') . '">كل المخازن</a>';
    foreach ($whOpts as $id => $n) $h .= '<a href="?tab=' . $tab . '&wh=' . $id . '" class="' . ($whSel === $id ? 'on' : '') . '">' . e($n) . '</a>';
    return $h . '</div>';
};
$opts = '';
foreach ($prods as $p) $opts .= '<option value="' . $p['id'] . '" data-cost="' . ((int)$p['cost'] / 100) . '">' . e($p['name_ar']) . ' (' . ($p['unit'] === 'kg' ? 'كجم' : 'قطعة') . ')</option>';

if ($tab === 'levels') {
    $value = 0; $low = 0; $out = 0;
    foreach ($prods as $p) {
        $s = $sum((int)$p['id'], $whSel);
        $value += max(0, $s) * (int)$p['cost'];
        if ($s <= 0) $out++; elseif ($s <= (float)$p['reorder']) $low++;
    }
    echo '<div class="kpis"><div class="kpi"><small>قيمة المخزون بالتكلفة</small><b>' . money($value) . '</b><span>' . ($whSel ? e($whOpts[$whSel]) : 'كل المخازن') . '</span></div><div class="kpi olive"><small>أصناف متابعة</small><b>' . count($prods) . '</b></div><div class="kpi"><small>تحت حد الطلب</small><b>' . $low . '</b></div><div class="kpi brown"><small>خلصانة</small><b>' . $out . '</b></div></div>';
    echo $whFilter('levels');
    echo '<div class="card tbl-wrap"><table class="t"><tr><th>الصنف</th>';
    if (!$whSel) foreach ($whOpts as $n) echo '<th class="n">' . e($n) . '</th>';
    echo '<th class="n">' . ($whSel ? 'المتاح' : 'الإجمالي') . '</th><th class="n">حد الطلب</th><th class="n">القيمة</th><th class="n">أقرب انتهاء</th><th></th></tr>';
    foreach ($prods as $p) {
        $pid = (int)$p['id'];
        $s = $sum($pid, $whSel);
        $ne = qv('SELECT MIN(expires_on) FROM lots WHERE product_id=? AND qty_left>0' . ($whSel ? ' AND wh_id=' . $whSel : ''), [$pid]);
        $st = $s <= 0 ? '<span class="badge err">خلصان</span>' : ($s <= (float)$p['reorder'] ? '<span class="badge warn">قليل</span>' : '');
        echo '<tr><td><span class="line-dot line-' . e($p['line']) . '"></span>' . e($p['name_ar']) . ($p['avail'] ? ' <span class="badge info">' . e(['always' => 'متاح دايمًا', 'hide' => 'مخفي', 'show' => 'ظاهر', 'allow' => 'بيع بالسالب'][$p['avail']] ?? '') . '</span>' : '') . '</td>';
        if (!$whSel) foreach ($whOpts as $wid => $n) { $v = $grid[$pid][$wid] ?? 0; echo '<td class="n ' . ($v < 0 ? 'neg' : 'muted') . '">' . (abs($v) < 0.0005 ? '—' : e(qty_fmt($v, $p['unit']))) . '</td>'; }
        echo '<td class="n ' . ($s <= (float)$p['reorder'] ? 'neg' : '') . '"><b>' . e(qty_fmt($s, $p['unit'])) . '</b></td><td class="n muted">' . e(qty_fmt((float)$p['reorder'], $p['unit'])) . '</td>';
        echo '<td class="n">' . money(max(0, $s) * (int)$p['cost']) . '</td><td class="n ' . ($ne && $ne < date('Y-m-d', strtotime('+10 days')) ? 'neg' : 'muted') . '">' . e($ne ?: '—') . '</td><td>' . $st . '</td></tr>';
    }
    echo '</table></div>';
}

if ($tab === 'lots') {
    echo $whFilter('lots');
    $lots = qall('SELECT l.*, p.name_ar, p.unit FROM lots l JOIN products p ON p.id=l.product_id WHERE l.qty_left>0' . ($whSel ? ' AND l.wh_id=' . $whSel : '') . ' ORDER BY COALESCE(l.expires_on,"9999"), l.id');
    echo '<div class="card tbl-wrap"><p class="help">البيع بيسحب من الدفعة الأقدم انتهاءً في المخزن اللي بيبيع (FIFO). كود الدفعة مطبوع على ليبل الكيس، والتحويل بيحافظ عليه.</p><table class="t"><tr><th>الدفعة</th><th>الصنف</th><th>المخزن</th><th>المصدر</th><th class="n">دخل</th><th class="n">المتبقي</th><th class="n">تكلفة الوحدة</th><th class="n">التحميص/التعبئة</th><th class="n">تنتهي</th><th></th></tr>';
    foreach ($lots as $l) echo '<tr><td dir="ltr" style="text-align:start">' . e($l['code']) . '</td><td>' . e($l['name_ar']) . '</td><td class="muted">' . e(wh_name((int)$l['wh_id'])) . '</td><td class="muted">' . e(KJ_MOVE_TYPES[$l['source']] ?? $l['source']) . '</td><td class="n muted">' . e(qty_fmt((float)$l['qty_in'], $l['unit'])) . '</td><td class="n"><b>' . e(qty_fmt((float)$l['qty_left'], $l['unit'])) . '</b></td><td class="n">' . money($l['unit_cost']) . '</td><td class="n">' . e($l['made_on']) . '</td><td class="n ' . ($l['expires_on'] && $l['expires_on'] < today() ? 'neg' : '') . '">' . e($l['expires_on'] ?: '—') . '</td><td><a class="btn sm" href="labels.php?lot=' . $l['id'] . '">ليبل</a></td></tr>';
    if (!$lots) echo '<tr><td colspan="10" class="muted">مفيش دفعات.</td></tr>';
    echo '</table></div>';
}

if ($tab === 'receive') {
    $sups = qall('SELECT name FROM suppliers ORDER BY name');
    ?>
    <form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="receive">
      <div class="row"><div><label>استلام في مخزن</label><select name="wh"><?= sel($whOpts, wh_for('receive')) ?></select></div><div><label>المورد</label><input name="supplier" list="sups"><datalist id="sups"><?php foreach ($sups as $s) echo '<option value="' . e($s['name']) . '">'; ?></datalist></div><div><label>رقم فاتورة المورد</label><input name="ref"></div><div><label>ملاحظة</label><input name="note"></div></div>
      <table class="t" style="margin-top:14px"><tr><th>الصنف</th><th>الكمية</th><th>سعر الوحدة (ج.م)</th><th>تاريخ الانتهاء (اختياري)</th></tr>
      <?php for ($i = 0; $i < 8; $i++): ?><tr><td><select name="pid[]" onchange="var o=this.selectedOptions[0];var c=this.closest('tr').querySelector('[name^=cost]');if(o&&!c.value)c.value=o.dataset.cost||''"><option value="">—</option><?= $opts ?></select></td><td><input name="qty[]" inputmode="decimal"></td><td><input name="cost[]" inputmode="decimal"></td><td><input type="date" name="exp[]"></td></tr><?php endfor; ?></table>
      <div class="row" style="margin-top:12px"><label class="chk"><input type="checkbox" name="paid" value="1" checked> اتدفع بالكامل للمورد</label>
        <div><label>أو المدفوع جزئيًا (ج.م)</label><input name="paid_amount" inputmode="decimal" placeholder="0 = آجل بالكامل"></div>
        <div><label>اتدفع من</label><select name="paid_from"><?php foreach (cash_accounts() as $ca): ?><option value="<?= $ca['id'] ?>"<?= $ca['code'] === '1110' ? ' selected' : '' ?>><?= e($ca['name']) ?></option><?php endforeach; ?></select></div></div>
      <p class="help">اللي متدفعش بيتسجل على حساب المورد في <a href="finance.php?tab=suppliers">المالية ← الموردين</a>. التكلفة المتوسطة بتتحدث لوحدها، وكل استلام بيعمل دفعة جديدة في المخزن اللي اخترته.</p>
      <div class="bar-actions" style="margin-top:16px"><button class="btn primary">تسجيل الاستلام</button></div>
    </form>
    <?php
}

if ($tab === 'transfers') {
    $id = (int)($_GET['id'] ?? 0);
    if ($id && ($t = q1('SELECT t.*, u.name uname, r.name rname FROM transfers t LEFT JOIN users u ON u.id=t.user_id LEFT JOIN users r ON r.id=t.received_by WHERE t.id=?', [$id]))) {
        $lines = qall('SELECT l.*, p.name_ar, p.unit FROM transfer_lines l JOIN products p ON p.id=l.product_id WHERE l.transfer_id=?', [$id]);
        $stMap = ['sent' => ['في الطريق', 'warn'], 'received' => ['مستلم', 'ok'], 'cancelled' => ['ملغي', 'mute']];
        echo '<div class="card"><div class="bar-actions"><h2 class="grow" style="margin:0">تحويل ' . e($t['code']) . ' <span class="badge ' . $stMap[$t['status']][1] . '">' . $stMap[$t['status']][0] . '</span></h2><a class="btn sm" href="?tab=transfers">كل التحويلات</a><button class="btn sm" onclick="print()">طباعة إذن التحويل</button></div>';
        echo '<p><b>من:</b> ' . e(wh_name((int)$t['from_wh'])) . ' &nbsp; <b>إلى:</b> ' . e(wh_name((int)$t['to_wh'])) . ' &nbsp; <span class="muted">' . e(substr($t['at'], 0, 16)) . ' · ' . e($t['uname']) . ($t['received_at'] ? ' · استلم ' . e($t['rname']) . ' ' . e(substr($t['received_at'], 0, 16)) : '') . '</span></p>';
        if ($t['note']) echo '<p class="muted">' . e($t['note']) . '</p>';
        $recv = $t['status'] === 'sent';
        if ($recv) echo '<form method="post">' . csrf_field() . '<input type="hidden" name="act" value="transfer_receive"><input type="hidden" name="id" value="' . $id . '">';
        echo '<table class="t"><tr><th>الصنف</th><th>الدفعات</th><th class="n">المبعوت</th><th class="n">' . ($recv ? 'المستلم فعلاً' : 'المستلم') . '</th><th class="n">القيمة</th></tr>';
        foreach ($lines as $l) {
            $codes = implode('، ', array_map(fn($x) => $x['code'], json_decode($l['lots'] ?: '[]', true) ?: []));
            echo '<tr><td>' . e($l['name_ar']) . '</td><td class="muted small" dir="ltr" style="text-align:start">' . e($codes) . '</td><td class="n">' . e(qty_fmt((float)$l['qty'], $l['unit'])) . '</td><td class="n">' . ($recv ? '<input name="got[' . $l['id'] . ']" value="' . e((string)(float)$l['qty']) . '" inputmode="decimal" style="width:110px;height:38px">' : e(qty_fmt((float)$l['received'], $l['unit'])) . ((float)$l['received'] < (float)$l['qty'] - 1e-6 ? ' <span class="badge err">عجز</span>' : '')) . '</td><td class="n">' . money((int)round((float)$l['qty'] * (int)$l['unit_cost'])) . '</td></tr>';
        }
        echo '<tfoot><tr><td colspan="4">الإجمالي</td><td class="n">' . money($t['value']) . '</td></tr></tfoot></table>';
        if ($recv) echo '<p class="help">لو وصل أقل من المبعوت اكتب الكمية الفعلية، والفرق بيتسجل «عجز تحويل» على حساب تسويات المخزون.</p><div class="bar-actions" style="margin-top:14px"><button class="btn primary">تأكيد الاستلام في ' . e(wh_name((int)$t['to_wh'])) . '</button></div></form><form method="post" data-confirm="إلغاء التحويل ورجوع البضاعة؟">' . csrf_field() . '<input type="hidden" name="act" value="transfer_cancel"><input type="hidden" name="id" value="' . $id . '"><button class="btn sm danger">إلغاء التحويل</button></form>';
        echo '</div>';
    } else {
        ?>
        <form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="transfer"><h3>تحويل جديد بين المخازن</h3>
          <div class="row"><div><label>من</label><select name="from"><?= sel($whOpts, wh_for('receive')) ?></select></div><div><label>إلى</label><select name="to"><?= sel($whOpts, wh_for('pos')) ?></select></div><div><label>ملاحظة</label><input name="note" placeholder="تزويد رف البيع"></div></div>
          <table class="t" style="margin-top:14px"><tr><th>الصنف</th><th>الكمية</th><th class="n">المتاح في المصدر</th></tr>
          <?php for ($i = 0; $i < 6; $i++): ?><tr><td><select name="pid[]" class="tr-p"><option value="">—</option><?= $opts ?></select></td><td><input name="qty[]" inputmode="decimal"></td><td class="n muted tr-have">—</td></tr><?php endfor; ?></table>
          <label class="chk" style="margin-top:12px"><input type="checkbox" name="now" value="1" checked> استلام فوري (نفس المكان أو نفس الشخص)</label>
          <p class="help">لو شلت العلامة، التحويل بيفضل «في الطريق» لحد ما المخزن التاني يأكد الاستلام ويكتب الكمية اللي وصلت فعلاً.</p>
          <div class="bar-actions" style="margin-top:14px"><button class="btn primary">تنفيذ التحويل</button></div>
        </form>
        <script>
        (function(){var G=<?= json_encode($grid) ?>,f=document.querySelector('[name=from]');function up(){document.querySelectorAll('.tr-p').forEach(function(s){var td=s.closest('tr').querySelector('.tr-have');var v=s.value&&G[s.value]?G[s.value][f.value]:null;td.textContent=s.value?(v!=null?(+v).toFixed(3).replace(/\.?0+$/,''):'0'):'—'})}f.onchange=up;document.querySelectorAll('.tr-p').forEach(function(s){s.onchange=up})})();
        </script>
        <?php
        $list = qall('SELECT t.*, u.name uname FROM transfers t LEFT JOIN users u ON u.id=t.user_id ORDER BY t.status="sent" DESC, t.id DESC LIMIT 100');
        echo '<div class="card tbl-wrap"><h3>التحويلات</h3><table class="t"><tr><th>الكود</th><th>من</th><th>إلى</th><th>الحالة</th><th class="n">القيمة</th><th>بواسطة</th><th>الوقت</th></tr>';
        foreach ($list as $t) echo '<tr><td><a href="?tab=transfers&id=' . $t['id'] . '">' . e($t['code']) . '</a></td><td>' . e(wh_name((int)$t['from_wh'])) . '</td><td>' . e(wh_name((int)$t['to_wh'])) . '</td><td>' . ['sent' => '<span class="badge warn">في الطريق</span>', 'received' => '<span class="badge ok">مستلم</span>', 'cancelled' => '<span class="badge mute">ملغي</span>'][$t['status']] . '</td><td class="n">' . money($t['value']) . '</td><td class="muted">' . e($t['uname']) . '</td><td class="muted small">' . e(substr($t['at'], 0, 16)) . '</td></tr>';
        if (!$list) echo '<tr><td colspan="7" class="muted">لسه مفيش تحويلات.</td></tr>';
        echo '</table></div>';
    }
}

if ($tab === 'counts') {
    $id = (int)($_GET['id'] ?? 0);
    if ($id && ($c = q1('SELECT * FROM counts WHERE id=?', [$id]))) {
        $lines = qall('SELECT l.*, p.name_ar, p.unit, p.barcode, p.plu FROM count_lines l JOIN products p ON p.id=l.product_id LEFT JOIN categories c ON c.id=p.cat_id WHERE l.count_id=? ORDER BY c.sort, p.sort', [$id]);
        $open = $c['status'] === 'open';
        $blind = (int)$c['blind'] && $open;
        $done = 0; foreach ($lines as $l) if ($l['counted'] !== null) $done++;
        echo '<div class="card"><div class="bar-actions"><h2 class="grow" style="margin:0">جرد ' . e($c['code']) . ' · ' . e(wh_name((int)$c['wh_id'])) . ' <span class="badge ' . ($open ? 'warn' : ($c['status'] === 'posted' ? 'ok' : 'mute')) . '">' . ($open ? 'مفتوح' : ($c['status'] === 'posted' ? 'مترحّل' : 'ملغي')) . '</span></h2><a class="btn sm" href="?tab=counts">كل الجرد</a><button class="btn sm" onclick="print()">طباعة كشف الجرد</button></div>';
        echo '<p class="muted">اتعدّ ' . $done . ' من ' . count($lines) . ($blind ? ' · جرد أعمى: الرصيد المتوقع مخفي عن اللي بيعد' : '') . ($c['status'] === 'posted' ? ' · قيمة الفرق ' . money($c['value_diff']) : '') . '</p>';
        if ($open) echo '<input id="cnt-q" placeholder="امسح الباركود أو دوّر على الصنف" style="margin-bottom:12px"><form method="post">' . csrf_field() . '<input type="hidden" name="id" value="' . $id . '">';
        echo '<table class="t" id="cnt"><tr><th>الصنف</th>' . ($blind ? '' : '<th class="n">المتوقع</th>') . '<th class="n">الفعلي</th>' . ($blind ? '' : '<th class="n">الفرق</th><th class="n">القيمة</th>') . '</tr>';
        foreach ($lines as $l) {
            $diff = $l['counted'] !== null ? (float)$l['counted'] - (float)$l['expected'] : null;
            echo '<tr data-k="' . e(mb_strtolower($l['name_ar'] . ' ' . $l['barcode'] . ' ' . $l['plu'])) . '"><td>' . e($l['name_ar']) . '</td>' . ($blind ? '' : '<td class="n muted">' . e(qty_fmt((float)$l['expected'], $l['unit'])) . '</td>');
            echo '<td class="n">' . ($open ? '<input name="counted[' . $l['id'] . ']" value="' . e($l['counted'] === null ? '' : (string)(float)$l['counted']) . '" inputmode="decimal" placeholder="' . ($l['unit'] === 'kg' ? 'كجم' : 'قطعة') . '" style="width:110px;height:38px">' : e($l['counted'] === null ? '—' : qty_fmt((float)$l['counted'], $l['unit']))) . '</td>';
            if (!$blind) echo '<td class="n ' . ($diff !== null && abs($diff) > 0.0005 ? ($diff < 0 ? 'neg' : 'pos') : 'muted') . '" dir="ltr">' . ($diff === null ? '—' : ($diff > 0 ? '+' : '') . e(qty_fmt($diff, $l['unit']))) . '</td><td class="n">' . ($diff === null ? '' : money((int)round($diff * (int)$l['unit_cost']))) . '</td>';
            echo '</tr>';
        }
        echo '</table>';
        if ($open) echo '<p class="help">سيب الخانة فاضية للأصناف اللي معدّتهاش (مش هتتغير). البيع اللي بيحصل وانت بتعد بيتحسب صح عند الترحيل.</p><div class="bar-actions" style="margin-top:14px"><button class="btn" name="act" value="count_save">حفظ ومكمّل بعدين</button><button class="btn primary" name="act" value="count_post" onclick="return confirm(\'ترحيل الجرد وتسوية الفروقات؟\')">ترحيل وتسوية الفروقات</button></div></form><form method="post" data-confirm="إلغاء الجرد ده؟">' . csrf_field() . '<input type="hidden" name="act" value="count_cancel"><input type="hidden" name="id" value="' . $id . '"><button class="btn sm danger">إلغاء الجرد</button></form>';
        echo '</div>';
        if ($open) echo '<script>(function(){var q=document.getElementById("cnt-q");q.oninput=function(){var v=q.value.trim().toLowerCase();document.querySelectorAll("#cnt tr[data-k]").forEach(function(r){r.hidden=v&&r.dataset.k.indexOf(v)<0})};q.onkeydown=function(e){if(e.key==="Enter"){e.preventDefault();var r=[].find.call(document.querySelectorAll("#cnt tr[data-k]"),function(r){return !r.hidden});if(r){var i=r.querySelector("input");i.focus();i.select()}}}})()</script>';
    } else {
        $cats = qall('SELECT id, name_ar FROM categories ORDER BY sort');
        $co = ['' => 'كل الأصناف']; foreach ($cats as $ct) $co[$ct['id']] = $ct['name_ar'];
        echo '<form method="post" class="card">' . csrf_field() . '<input type="hidden" name="act" value="count_open"><h3>جرد جديد</h3><div class="row"><div><label>المخزن</label><select name="wh">' . sel($whOpts, wh_for('pos')) . '</select></div><div><label>الفئة</label><select name="cat">' . sel($co, '') . '</select></div><div><label>ملاحظة</label><input name="note" placeholder="جرد آخر الشهر"></div></div><label class="chk" style="margin-top:12px"><input type="checkbox" name="blind" value="1"> جرد أعمى (اللي بيعد مايشوفش الرصيد المتوقع)</label><div class="bar-actions" style="margin-top:14px"><button class="btn primary">فتح الجرد</button></div></form>';
        $list = qall('SELECT c.*, u.name uname FROM counts c LEFT JOIN users u ON u.id=c.user_id ORDER BY c.status="open" DESC, c.id DESC LIMIT 100');
        echo '<div class="card tbl-wrap"><h3>الجرد</h3><table class="t"><tr><th>الكود</th><th>المخزن</th><th>الحالة</th><th class="n">قيمة الفرق</th><th>فتحه</th><th>الوقت</th></tr>';
        foreach ($list as $c) echo '<tr><td><a href="?tab=counts&id=' . $c['id'] . '">' . e($c['code']) . '</a></td><td>' . e(wh_name((int)$c['wh_id'])) . '</td><td>' . ['open' => '<span class="badge warn">مفتوح</span>', 'posted' => '<span class="badge ok">مترحّل</span>', 'cancelled' => '<span class="badge mute">ملغي</span>'][$c['status']] . '</td><td class="n ' . ((int)$c['value_diff'] < 0 ? 'neg' : '') . '">' . ($c['status'] === 'posted' ? money($c['value_diff']) : '—') . '</td><td class="muted">' . e($c['uname']) . '</td><td class="muted small">' . e(substr($c['created_at'], 0, 16)) . '</td></tr>';
        if (!$list) echo '<tr><td colspan="6" class="muted">لسه مفيش جرد.</td></tr>';
        echo '</table></div>';
    }
}

if ($tab === 'waste') {
    echo '<form method="post" class="card narrow">' . csrf_field() . '<input type="hidden" name="act" value="waste"><label>المخزن</label><select name="wh">' . sel($whOpts, wh_for('pos')) . '</select><label>الصنف</label><select name="pid" required><option value="">—</option>' . $opts . '</select><label>الكمية</label><input name="qty" inputmode="decimal" required><label>السبب</label><input name="reason" required placeholder="عينات تذوق / كيس مقطوع / رطوبة"><div class="bar-actions" style="margin-top:16px"><button class="btn primary">تسجيل الهالك</button></div></form>';
}

if ($tab === 'moves') {
    [$from, $to, $f, $t] = date_range();
    echo range_form($from, $to, '<input type="hidden" name="tab" value="moves"><label>المخزن <select name="wh" style="height:42px;width:auto"><option value="">الكل</option>' . sel($whOpts, $whSel ?: '') . '</select></label>');
    $mv = qall('SELECT m.*, p.name_ar, p.unit, u.name uname, l.code lot FROM stock_moves m JOIN products p ON p.id=m.product_id LEFT JOIN users u ON u.id=m.user_id LEFT JOIN lots l ON l.id=m.lot_id WHERE m.at BETWEEN ? AND ?' . ($whSel ? ' AND m.wh_id=' . $whSel : '') . ' ORDER BY m.id DESC LIMIT 500', [$f, $t]);
    echo '<div class="card tbl-wrap"><table class="t"><tr><th>الوقت</th><th>الصنف</th><th>المخزن</th><th>النوع</th><th class="n">الكمية</th><th>الدفعة</th><th class="n">تكلفة</th><th>بواسطة</th><th>ملاحظة</th></tr>';
    foreach ($mv as $m) echo '<tr><td class="muted small">' . e(substr($m['at'], 0, 16)) . '</td><td>' . e($m['name_ar']) . '</td><td class="muted small">' . e(wh_name((int)$m['wh_id'])) . '</td><td>' . e(KJ_MOVE_TYPES[$m['type']] ?? $m['type']) . '</td><td class="n ' . ((float)$m['qty'] < 0 ? 'neg' : 'pos') . '" dir="ltr">' . ((float)$m['qty'] > 0 ? '+' : '') . e(qty_fmt((float)$m['qty'], $m['unit'])) . '</td><td class="muted small" dir="ltr">' . e($m['lot']) . '</td><td class="n muted">' . money(abs((float)$m['qty']) * (int)$m['unit_cost']) . '</td><td class="muted">' . e($m['uname']) . '</td><td class="muted small">' . e($m['note']) . '</td></tr>';
    if (!$mv) echo '<tr><td colspan="9" class="muted">مفيش حركة في الفترة دي.</td></tr>';
    echo '</table></div>';
}

if ($tab === 'wh') {
    $all = warehouses(false);
    $kinds = ['store' => 'محل / رف بيع', 'warehouse' => 'مخزن', 'production' => 'تحميص وإنتاج', 'branch' => 'فرع'];
    echo '<form method="post" class="card">' . csrf_field() . '<input type="hidden" name="act" value="wh_roles"><h3>كل قناة بتسحب من أنهي مخزن؟</h3><div class="grid2">';
    foreach (['pos' => 'الكاشير بيبيع من', 'online' => 'طلبات الموقع بتتجهز من', 'receive' => 'استلام المشتريات في', 'roast' => 'التحميص والتعبئة في'] as $k => $l) echo '<div><label>' . $l . '</label><select name="wh_' . $k . '">' . sel($whOpts, wh_for($k)) . '</select></div>';
    echo '</div><p class="help">التوفر على الموقع والكاشير بيتحسب من المخزن المختار هنا. الكاشير يقدر يغيّر مخزنه من القائمة لو عندك أكتر من فرع.</p><div class="bar-actions" style="margin-top:14px"><button class="btn primary">حفظ</button></div></form>';
    echo '<div class="card tbl-wrap"><h3>المخازن</h3><table class="t"><tr><th>الاسم</th><th>الكود</th><th>النوع</th><th>بيبيع</th><th class="n">القيمة</th><th>الحالة</th><th></th></tr>';
    foreach ($all as $w) {
        $val = (int)qv('SELECT COALESCE(SUM(ROUND(qty_left*unit_cost)),0) FROM lots WHERE wh_id=? AND qty_left>0', [$w['id']]);
        echo '<tr><td><b>' . e($w['name']) . '</b>' . ($w['address'] ? '<div class="muted small">' . e($w['address']) . '</div>' : '') . '</td><td dir="ltr" style="text-align:start">' . e($w['code']) . '</td><td>' . e($kinds[$w['kind']] ?? $w['kind']) . '</td><td>' . ($w['sells'] ? 'أيوه' : '—') . '</td><td class="n">' . money($val) . '</td><td>' . ($w['active'] ? '<span class="badge ok">شغّال</span>' : '<span class="badge mute">مقفول</span>') . '</td><td><a class="btn sm" href="?tab=wh&edit=' . $w['id'] . '">تعديل</a></td></tr>';
    }
    echo '</table></div>';
    $ed = isset($_GET['edit']) ? (q1('SELECT * FROM warehouses WHERE id=?', [(int)$_GET['edit']]) ?: []) : [];
    echo '<form method="post" class="card">' . csrf_field() . '<input type="hidden" name="act" value="wh_save"><input type="hidden" name="id" value="' . (int)($ed['id'] ?? 0) . '"><h3>' . ($ed ? 'تعديل ' . e($ed['name']) : 'مخزن جديد') . '</h3><div class="grid2">';
    echo '<div><label>الاسم</label><input name="name" required value="' . e($ed['name'] ?? '') . '"></div><div><label>كود قصير</label><input name="code" dir="ltr" value="' . e($ed['code'] ?? '') . '" placeholder="BR2"></div>';
    echo '<div><label>النوع</label><select name="kind">' . sel($kinds, $ed['kind'] ?? 'warehouse') . '</select></div><div><label>الترتيب</label><input name="sort" inputmode="numeric" value="' . (int)($ed['sort'] ?? count($all) + 1) . '"></div>';
    echo '<div><label>العنوان</label><input name="address" value="' . e($ed['address'] ?? '') . '"></div><div><label>ملاحظة</label><input name="note" value="' . e($ed['note'] ?? '') . '"></div></div>';
    echo '<div class="row" style="margin-top:10px"><label class="chk"><input type="checkbox" name="sells" value="1"' . (($ed['sells'] ?? 1) ? ' checked' : '') . '> بيبيع للزبون</label><label class="chk"><input type="checkbox" name="active" value="1"' . (($ed['active'] ?? 1) ? ' checked' : '') . '> شغّال</label></div>';
    echo '<div class="bar-actions" style="margin-top:14px"><button class="btn primary">حفظ</button>' . ($ed ? '<a class="btn" href="?tab=wh">مخزن جديد</a>' : '') . '</div></form>';
}
layout_foot();
