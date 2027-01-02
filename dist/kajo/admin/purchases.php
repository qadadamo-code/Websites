<?php
// Purchase orders to suppliers: draft -> approved -> received (in one go or in parts).
// Receiving creates a normal goods receipt (receipts_in), new stock lots and the purchase journal.
declare(strict_types=1);
require_once __DIR__ . '/_init.php';
require_perm('stock.manage');

const PO_STATUS = ['draft' => ['مسودة', 'mute'], 'approved' => ['معتمد، بانتظار البضاعة', 'info'], 'partial' => ['استلام جزئي', 'warn'], 'received' => ['مستلم بالكامل', 'ok'], 'cancelled' => ['ملغي', 'mute']];

function po_recalc(int $id): void
{
    $t = (int)qv('SELECT COALESCE(SUM(ROUND(qty*unit_cost)),0) FROM po_lines WHERE po_id=?', [$id]);
    db()->prepare('UPDATE purchase_orders SET total=? WHERE id=?')->execute([$t, $id]);
}
function po_lines_from_post(): array
{
    $out = [];
    foreach ((array)($_POST['pid'] ?? []) as $i => $pid) {
        $qty = (float)($_POST['qty'][$i] ?? 0);
        if ((int)$pid && $qty > 0) $out[] = [(int)$pid, $qty, to_cents($_POST['cost'][$i] ?? 0)];
    }
    if (!$out) throw new RuntimeException('اكتب صنف واحد على الأقل بالكمية');
    return $out;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $act = post('act');
    $id = (int)post('id');
    try {
        if ($act === 'save') {
            $sup = trim((string)post('supplier'));
            if ($sup === '') throw new RuntimeException('اكتب اسم المورد');
            $sid = (int)qv('SELECT id FROM suppliers WHERE name=?', [$sup]) ?: insert('suppliers', ['name' => $sup, 'phone' => trim((string)post('phone')) ?: null, 'created_at' => now()]);
            $lines = po_lines_from_post();
            $exp = preg_match('/^\d{4}-\d\d-\d\d$/', (string)post('expected_on')) ? post('expected_on') : null;
            db()->beginTransaction();
            if ($id) {
                $po = q1('SELECT * FROM purchase_orders WHERE id=?', [$id]);
                if (!$po || $po['status'] !== 'draft') throw new RuntimeException('أمر الشراء ده اتعتمد، مينفعش يتعدل');
                update('purchase_orders', $id, ['supplier_id' => $sid, 'wh_id' => (int)post('wh') ?: wh_for('receive'), 'expected_on' => $exp, 'note' => trim((string)post('note'))]);
                db()->prepare('DELETE FROM po_lines WHERE po_id=?')->execute([$id]);
            } else {
                $id = insert('purchase_orders', ['code' => 'PO-tmp', 'supplier_id' => $sid, 'status' => 'draft', 'wh_id' => (int)post('wh') ?: wh_for('receive'), 'expected_on' => $exp, 'note' => trim((string)post('note')), 'user_id' => user()['id'], 'created_at' => now()]);
                update('purchase_orders', $id, ['code' => 'PO-' . str_pad((string)$id, 5, '0', STR_PAD_LEFT)]);
            }
            foreach ($lines as [$pid, $qty, $cost]) insert('po_lines', ['po_id' => $id, 'product_id' => $pid, 'qty' => $qty, 'unit_cost' => $cost]);
            po_recalc($id);
            db()->commit();
            audit('po.save', 'po', $id);
            if (post('approve')) {
                update('purchase_orders', $id, ['status' => 'approved', 'approved_by' => user()['id'], 'approved_at' => now()]);
                audit('po.approve', 'po', $id);
                flash('اتحفظ أمر الشراء واتعتمد');
            } else flash('اتحفظ أمر الشراء كمسودة');
            redirect('purchases.php?id=' . $id);
        }
        $po = $id ? q1('SELECT * FROM purchase_orders WHERE id=?', [$id]) : null;
        if (!$po) throw new RuntimeException('أمر الشراء مش موجود');
        if ($act === 'approve') {
            if ($po['status'] !== 'draft') throw new RuntimeException('الأمر مش مسودة');
            update('purchase_orders', $id, ['status' => 'approved', 'approved_by' => user()['id'], 'approved_at' => now()]);
            audit('po.approve', 'po', $id);
            flash('اتعتمد أمر الشراء ' . $po['code']);
        }
        if ($act === 'cancel') {
            if (!in_array($po['status'], ['draft', 'approved', 'partial'], true)) throw new RuntimeException('مينفعش يتلغي');
            update('purchase_orders', $id, ['status' => $po['status'] === 'partial' ? 'received' : 'cancelled']);
            audit('po.cancel', 'po', $id);
            flash($po['status'] === 'partial' ? 'اتقفل الأمر على اللي استلمته، والباقي اتلغى' : 'اتلغى أمر الشراء');
        }
        if ($act === 'receive') {
            if (!in_array($po['status'], ['approved', 'partial'], true)) throw new RuntimeException('لازم الأمر يكون معتمد الأول');
            $wh = (int)post('wh') ?: ((int)$po['wh_id'] ?: wh_for('receive'));
            $supName = (string)qv('SELECT name FROM suppliers WHERE id=?', [(int)$po['supplier_id']]);
            db()->beginTransaction();
            $rid = insert('receipts_in', ['supplier_id' => $po['supplier_id'], 'ref' => $po['code'] . (trim((string)post('ref')) !== '' ? ' · ' . trim((string)post('ref')) : ''), 'note' => trim((string)post('note')), 'user_id' => user()['id'], 'at' => now(), 'wh_id' => $wh]);
            $total = 0; $n = 0;
            foreach (qall('SELECT * FROM po_lines WHERE po_id=?', [$id]) as $l) {
                $got = (float)($_POST['got'][$l['id']] ?? 0);
                if ($got <= 0) continue;
                $cost = isset($_POST['cost'][$l['id']]) && $_POST['cost'][$l['id']] !== '' ? to_cents($_POST['cost'][$l['id']]) : (int)$l['unit_cost'];
                $exp = preg_match('/^\d{4}-\d\d-\d\d$/', $_POST['exp'][$l['id']] ?? '') ? $_POST['exp'][$l['id']] : null;
                stock_in((int)$l['product_id'], $got, $cost, 'purchase', ['wh' => $wh, 'ref_type' => 'receipt', 'ref_id' => $rid, 'expires_on' => $exp, 'note' => $po['code'] . ' · ' . $supName]);
                db()->prepare('UPDATE po_lines SET received=received+? WHERE id=?')->execute([$got, $l['id']]);
                $total += (int)round($cost * $got); $n++;
            }
            if (!$n) throw new RuntimeException('اكتب الكمية اللي وصلت لصنف واحد على الأقل');
            $paidAmt = post('paid') ? $total : min($total, to_cents(post('paid_amount')));
            update('receipts_in', $rid, ['total' => $total, 'paid' => $paidAmt, 'paid_from' => (int)post('paid_from') ?: null]);
            journal_purchase($rid, (int)post('paid_from'));
            $left = (int)qv('SELECT COUNT(*) FROM po_lines WHERE po_id=? AND received < qty - 0.0001', [$id]);
            update('purchase_orders', $id, ['status' => $left ? 'partial' : 'received']);
            db()->commit();
            audit('po.receive', 'po', $id, ['receipt' => $rid, 'total' => $total]);
            flash('اتسجل الاستلام (' . $n . ' أصناف بقيمة ' . money($total) . ')' . ($left ? '، وفاضل أصناف لسه موصلتش' : '، والأمر اكتمل'));
        }
        redirect('purchases.php?id=' . $id);
    } catch (Throwable $e) {
        if (db()->inTransaction()) db()->rollBack();
        flash($e->getMessage(), 'err');
        redirect('purchases.php' . ($id ? '?id=' . $id : (post('act') === 'save' ? '?new=1' : '')));
    }
}

$prods = qall("SELECT id, name_ar, unit, cost FROM products WHERE active=1 AND track=1 ORDER BY name_ar");
$opts = function ($cur = 0) use ($prods) {
    $h = '';
    foreach ($prods as $p) $h .= '<option value="' . $p['id'] . '" data-cost="' . ((int)$p['cost'] / 100) . '"' . ((int)$cur === (int)$p['id'] ? ' selected' : '') . '>' . e($p['name_ar']) . ' (' . ($p['unit'] === 'kg' ? 'كجم' : 'قطعة') . ')</option>';
    return $h;
};
$whOpts = wh_opts();
$id = (int)($_GET['id'] ?? 0);
$po = $id ? q1('SELECT o.*, s.name sname, s.phone sphone, u.name uname, a.name aname FROM purchase_orders o LEFT JOIN suppliers s ON s.id=o.supplier_id LEFT JOIN users u ON u.id=o.user_id LEFT JOIN users a ON a.id=o.approved_by WHERE o.id=?', [$id]) : null;
$edit = isset($_GET['new']) || ($po && $po['status'] === 'draft' && isset($_GET['edit']));

if (isset($_GET['print']) && $po) {
    $lines = qall('SELECT l.*, p.name_ar, p.unit FROM po_lines l JOIN products p ON p.id=l.product_id WHERE l.po_id=?', [$id]);
    $shop = setting('shop_name', 'كاچو و بن');
    ?><!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title><?= e($po['code']) ?></title>
<style>body{font-family:"IBM Plex Sans Arabic",Tahoma,sans-serif;margin:32px;color:#2B1D16}h1{margin:0 0 4px}table{width:100%;border-collapse:collapse;margin-top:18px}td,th{border:1px solid #d9cfbf;padding:8px;text-align:start}th{background:#F4ECDD}.n{text-align:end}.muted{color:#7a6a5c}@media print{button{display:none}}</style></head>
<body><button onclick="print()">طباعة</button><h1>أمر شراء <?= e($po['code']) ?></h1>
<p class="muted"><?= e(is_string($shop) ? $shop : 'كاچو و بن') ?> · <?= e(substr($po['created_at'], 0, 10)) ?><?= $po['expected_on'] ? ' · التوريد المطلوب: ' . e($po['expected_on']) : '' ?></p>
<p><b>المورد:</b> <?= e($po['sname'] ?? '') ?> <?= $po['sphone'] ? '· <span dir="ltr">' . e($po['sphone']) . '</span>' : '' ?><br><b>التسليم في:</b> <?= e(wh_name((int)$po['wh_id'])) ?></p>
<table><tr><th>الصنف</th><th class="n">الكمية</th><th class="n">سعر الوحدة</th><th class="n">الإجمالي</th></tr>
<?php foreach ($lines as $l) echo '<tr><td>' . e($l['name_ar']) . '</td><td class="n">' . e(qty_fmt((float)$l['qty'], $l['unit'])) . '</td><td class="n">' . money($l['unit_cost']) . '</td><td class="n">' . money((int)round($l['qty'] * $l['unit_cost'])) . '</td></tr>'; ?>
<tr><th colspan="3">الإجمالي</th><th class="n"><?= money($po['total']) ?></th></tr></table>
<?php if ($po['note']) echo '<p>' . e($po['note']) . '</p>'; ?></body></html><?php
    exit;
}

layout_head('أوامر الشراء', 'purchases.php');
$sups = qall('SELECT name FROM suppliers ORDER BY name');

if ($edit) {
    $lines = $po ? qall('SELECT * FROM po_lines WHERE po_id=?', [$id]) : [];
    $rows = max(8, count($lines) + 2);
    ?>
    <form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="save"><input type="hidden" name="id" value="<?= $po ? $id : 0 ?>">
      <div class="bar-actions"><h2 class="grow" style="margin:0"><?= $po ? 'تعديل ' . e($po['code']) : 'أمر شراء جديد' ?></h2><a class="btn sm" href="purchases.php">رجوع</a></div>
      <div class="row">
        <div><label>المورد</label><input name="supplier" list="sups" required dir="auto" value="<?= e($po['sname'] ?? '') ?>"><datalist id="sups"><?php foreach ($sups as $s) echo '<option value="' . e($s['name']) . '">'; ?></datalist></div>
        <div><label>موبايل المورد (لو جديد)</label><input name="phone" dir="ltr" inputmode="tel"></div>
        <div><label>التسليم في مخزن</label><select name="wh"><?= sel($whOpts, $po['wh_id'] ?? wh_for('receive')) ?></select></div>
        <div><label>تاريخ التوريد المطلوب</label><input type="date" name="expected_on" value="<?= e($po['expected_on'] ?? '') ?>"></div>
      </div>
      <table class="t" style="margin-top:14px"><tr><th>الصنف</th><th>الكمية</th><th>سعر الوحدة المتفق عليه (ج.م)</th></tr>
      <?php for ($i = 0; $i < $rows; $i++): $l = $lines[$i] ?? null; ?><tr>
        <td><select name="pid[]" onchange="var o=this.selectedOptions[0];var c=this.closest('tr').querySelector('[name^=cost]');if(o&&!c.value)c.value=o.dataset.cost||''"><option value="">—</option><?= $opts($l['product_id'] ?? 0) ?></select></td>
        <td><input name="qty[]" inputmode="decimal" value="<?= $l ? e((string)(float)$l['qty']) : '' ?>"></td>
        <td><input name="cost[]" inputmode="decimal" value="<?= $l ? e((string)((int)$l['unit_cost'] / 100)) : '' ?>"></td></tr><?php endfor; ?>
      </table>
      <div style="margin-top:12px"><label>ملاحظة للمورد</label><input name="note" dir="auto" value="<?= e($po['note'] ?? '') ?>" placeholder="مثلاً: تحميص متوسط، تعبئة 1 كجم"></div>
      <p class="help">أمر الشراء مش بيحرك المخزون ولا الحسابات. البضاعة بتدخل المخزن وبتتسجل على حساب المورد لما تستلمها من صفحة الأمر.</p>
      <div class="bar-actions" style="margin-top:16px"><button class="btn">حفظ كمسودة</button><button class="btn primary" name="approve" value="1">حفظ واعتماد</button></div>
    </form>
    <?php
} elseif ($po) {
    $lines = qall('SELECT l.*, p.name_ar, p.unit FROM po_lines l JOIN products p ON p.id=l.product_id WHERE l.po_id=?', [$id]);
    [$stL, $stC] = PO_STATUS[$po['status']] ?? [$po['status'], ''];
    $recv = in_array($po['status'], ['approved', 'partial'], true);
    $receipts = qall("SELECT id, ref, total, paid, at FROM receipts_in WHERE ref LIKE ? ORDER BY id", [$po['code'] . '%']);
    ?>
    <div class="card">
      <div class="bar-actions"><h2 class="grow" style="margin:0"><?= e($po['code']) ?> <span class="badge <?= $stC ?>"><?= e($stL) ?></span></h2>
        <a class="btn sm" href="purchases.php">كل الأوامر</a>
        <a class="btn sm" target="_blank" href="?id=<?= $id ?>&print=1">طباعة / PDF</a>
        <?php if ($po['sphone']): $wa = preg_replace('/\D/', '', $po['sphone']); if (str_starts_with($wa, '0')) $wa = '2' . $wa;
          $msg = "أمر شراء {$po['code']} من كاچو و بن:\n"; foreach ($lines as $l) $msg .= '- ' . $l['name_ar'] . ': ' . qty_fmt((float)$l['qty'], $l['unit']) . "\n"; if ($po['expected_on']) $msg .= 'التوريد المطلوب: ' . $po['expected_on']; ?>
          <a class="btn sm" target="_blank" rel="noopener" href="https://wa.me/<?= e($wa) ?>?text=<?= rawurlencode($msg) ?>">ابعته للمورد واتساب</a>
        <?php endif; ?>
        <?php if ($po['status'] === 'draft'): ?><a class="btn sm" href="?id=<?= $id ?>&edit=1">تعديل</a>
          <form method="post" style="display:inline"><?= csrf_field() ?><input type="hidden" name="act" value="approve"><input type="hidden" name="id" value="<?= $id ?>"><button class="btn sm primary">اعتماد</button></form><?php endif; ?>
        <?php if (in_array($po['status'], ['draft', 'approved', 'partial'], true)): ?>
          <form method="post" style="display:inline" data-confirm="<?= $po['status'] === 'partial' ? 'تقفل الأمر على اللي استلمته وتلغي الباقي؟' : 'تلغي أمر الشراء؟' ?>"><?= csrf_field() ?><input type="hidden" name="act" value="cancel"><input type="hidden" name="id" value="<?= $id ?>"><button class="btn sm"><?= $po['status'] === 'partial' ? 'قفل على المستلم' : 'إلغاء' ?></button></form><?php endif; ?>
      </div>
      <p><b>المورد:</b> <?= e($po['sname'] ?? '—') ?> &nbsp; <b>التسليم في:</b> <?= e(wh_name((int)$po['wh_id'])) ?><?= $po['expected_on'] ? ' &nbsp; <b>التوريد المطلوب:</b> ' . e($po['expected_on']) : '' ?>
        <br><span class="muted"><?= e(substr($po['created_at'], 0, 16)) ?> · <?= e($po['uname'] ?? '') ?><?= $po['approved_at'] ? ' · اعتمده ' . e($po['aname'] ?? '') . ' ' . e(substr($po['approved_at'], 0, 16)) : '' ?></span></p>
      <?php if ($po['note']) echo '<p class="muted">' . e($po['note']) . '</p>'; ?>
      <?php if ($recv): ?><form method="post"><?= csrf_field() ?><input type="hidden" name="act" value="receive"><input type="hidden" name="id" value="<?= $id ?>"><?php endif; ?>
      <table class="t"><tr><th>الصنف</th><th class="n">المطلوب</th><th class="n">المستلم</th><th class="n">سعر الوحدة</th><th class="n">الإجمالي</th><?php if ($recv): ?><th>وصل دلوقتي</th><th>السعر الفعلي (اختياري)</th><th>الانتهاء</th><?php endif; ?></tr>
      <?php foreach ($lines as $l): $rest = max(0, (float)$l['qty'] - (float)$l['received']); ?>
        <tr><td><?= e($l['name_ar']) ?></td><td class="n"><?= e(qty_fmt((float)$l['qty'], $l['unit'])) ?></td><td class="n"><?= e(qty_fmt((float)$l['received'], $l['unit'])) ?></td><td class="n"><?= money($l['unit_cost']) ?></td><td class="n"><?= money((int)round($l['qty'] * $l['unit_cost'])) ?></td>
        <?php if ($recv): ?><td><input name="got[<?= $l['id'] ?>]" inputmode="decimal" value="<?= $rest > 0 ? e((string)round($rest, 3)) : '' ?>" style="max-width:110px"></td><td><input name="cost[<?= $l['id'] ?>]" inputmode="decimal" placeholder="<?= e((string)((int)$l['unit_cost'] / 100)) ?>" style="max-width:110px"></td><td><input type="date" name="exp[<?= $l['id'] ?>]"></td><?php endif; ?></tr>
      <?php endforeach; ?>
      <tfoot><tr><td colspan="4">إجمالي الأمر</td><td class="n"><?= money($po['total']) ?></td><?php if ($recv) echo '<td colspan="3"></td>'; ?></tr></tfoot></table>
      <?php if ($recv): ?>
        <h3 style="margin-top:18px">استلام البضاعة</h3>
        <div class="row"><div><label>استلام في مخزن</label><select name="wh"><?= sel($whOpts, $po['wh_id'] ?: wh_for('receive')) ?></select></div><div><label>رقم فاتورة المورد</label><input name="ref" dir="auto"></div><div><label>ملاحظة</label><input name="note" dir="auto"></div></div>
        <div class="row" style="margin-top:10px"><label class="chk"><input type="checkbox" name="paid" value="1"> اتدفع بالكامل للمورد</label>
          <div><label>أو المدفوع جزئيًا (ج.م)</label><input name="paid_amount" inputmode="decimal" placeholder="0 = آجل بالكامل"></div>
          <div><label>اتدفع من</label><select name="paid_from"><?php foreach (cash_accounts() as $ca): ?><option value="<?= $ca['id'] ?>"<?= $ca['code'] === '1110' ? ' selected' : '' ?>><?= e($ca['name']) ?></option><?php endforeach; ?></select></div></div>
        <p class="help">اكتب اللي وصل فعلاً. لو وصل جزء، الأمر بيفضل مفتوح للباقي. البضاعة بتدخل المخزن كدفعة جديدة، والتكلفة المتوسطة بتتحدث، واللي متدفعش بيتسجل على حساب المورد في <a href="finance.php?tab=suppliers">المالية ← الموردين</a>.</p>
        <div class="bar-actions" style="margin-top:12px"><button class="btn primary">تسجيل الاستلام</button></div>
      </form><?php endif; ?>
      <?php if ($receipts): ?><h3 style="margin-top:18px">الاستلامات على الأمر ده</h3><table class="t"><tr><th>#</th><th>التاريخ</th><th>المرجع</th><th class="n">القيمة</th><th class="n">المدفوع</th></tr>
        <?php foreach ($receipts as $r) echo '<tr><td>' . (int)$r['id'] . '</td><td>' . e(substr($r['at'], 0, 16)) . '</td><td>' . e($r['ref']) . '</td><td class="n">' . money($r['total']) . '</td><td class="n">' . money($r['paid']) . '</td></tr>'; ?></table><?php endif; ?>
    </div>
    <?php
} else {
    $f = $_GET['st'] ?? 'open'; if (!in_array($f, ['open', 'draft', 'approved', 'partial', 'received', 'cancelled', 'all'], true)) $f = 'open';
    $where = $f === 'all' ? '1=1' : ($f === 'open' ? "o.status IN ('draft','approved','partial')" : 'o.status=' . db()->quote((string)$f));
    $list = qall("SELECT o.*, s.name sname, (SELECT COALESCE(SUM(qty),0) FROM po_lines WHERE po_id=o.id) q, (SELECT COALESCE(SUM(received),0) FROM po_lines WHERE po_id=o.id) r FROM purchase_orders o LEFT JOIN suppliers s ON s.id=o.supplier_id WHERE $where ORDER BY o.id DESC LIMIT 200");
    $tabs = ['open' => 'المفتوحة', 'draft' => 'المسودات', 'approved' => 'بانتظار البضاعة', 'partial' => 'استلام جزئي', 'received' => 'المستلمة', 'all' => 'الكل'];
    ?>
    <div class="card">
      <div class="bar-actions"><h2 class="grow" style="margin:0">أوامر الشراء من الموردين</h2><a class="btn primary" href="?new=1">أمر شراء جديد</a></div>
      <div class="chips" style="margin:12px 0"><?php foreach ($tabs as $k => $t) echo '<a href="?st=' . $k . '" class="' . ($f === $k ? 'on' : '') . '">' . $t . '</a>'; ?></div>
      <?php if (!$list): ?><p class="muted">مفيش أوامر شراء هنا. اعمل أمر جديد، اعتمده، وابعته للمورد واتساب أو اطبعه، ولما البضاعة توصل سجل استلامها من صفحة الأمر.</p>
      <?php else: ?><table class="t"><tr><th>الأمر</th><th>المورد</th><th>الحالة</th><th>التوريد المطلوب</th><th class="n">المستلم</th><th class="n">الإجمالي</th></tr>
        <?php foreach ($list as $o): [$l, $c] = PO_STATUS[$o['status']] ?? [$o['status'], '']; $late = $o['expected_on'] && $o['expected_on'] < date('Y-m-d') && in_array($o['status'], ['approved', 'partial'], true); ?>
          <tr><td><a href="?id=<?= $o['id'] ?>"><b><?= e($o['code']) ?></b></a></td><td><?= e($o['sname'] ?? '—') ?></td><td><span class="badge <?= $c ?>"><?= e($l) ?></span></td><td><?= e($o['expected_on'] ?? '') ?><?= $late ? ' <span class="badge warn">متأخر</span>' : '' ?></td><td class="n"><?= (float)$o['q'] > 0 ? round(100 * (float)$o['r'] / (float)$o['q']) . '%' : '—' ?></td><td class="n"><?= money($o['total']) ?></td></tr>
        <?php endforeach; ?></table><?php endif; ?>
    </div>
    <?php
}
layout_foot();
