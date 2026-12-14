<?php
// Receipt / payment vouchers, bank accounts + bank movements + reconciliation, party statements, voucher settings.
declare(strict_types=1);
require_once __DIR__ . '/_init.php';
$u = require_perm('finance.view');
$manage = can('finance.manage');
$tab = $_GET['tab'] ?? 'receipt';
$tabs = ['receipt' => 'سندات القبض', 'payment' => 'سندات الصرف', 'banks' => 'البنوك', 'statement' => 'كشف حساب عميل / مورد / موظف', 'settings' => 'إعدادات السندات'];
if (!isset($tabs[$tab])) $tab = 'receipt';
$from = preg_match('/^\d{4}-\d{2}-\d{2}$/', $_GET['from'] ?? '') ? $_GET['from'] : date('Y-m-01');
$to = preg_match('/^\d{4}-\d{2}-\d{2}$/', $_GET['to'] ?? '') ? $_GET['to'] : today();
$cfg = voucher_cfg();
$cashAcc = cash_accounts();
$ccs = cost_centers();
$brs = branches();

if (!empty($_GET['vfile'])) {
    $f = (string)qv('SELECT attachment FROM vouchers WHERE id=?', [(int)$_GET['vfile']]);
    $path = $f ? KJ_STORAGE . '/vouchers/' . basename($f) : '';
    if (!$path || !is_file($path)) { http_response_code(404); exit; }
    header('Content-Type: ' . (mime_content_type($path) ?: 'application/octet-stream'));
    readfile($path);
    exit;
}
$upload = function (): ?string {
    if (empty($_FILES['file']['tmp_name']) || !is_uploaded_file($_FILES['file']['tmp_name'])) return null;
    if ($_FILES['file']['size'] > 8 * 1024 * 1024) throw new RuntimeException('المرفق أكبر من 8 ميجا');
    $ext = strtolower(pathinfo((string)$_FILES['file']['name'], PATHINFO_EXTENSION));
    if (!in_array($ext, ['jpg', 'jpeg', 'png', 'webp', 'pdf'], true)) throw new RuntimeException('المرفق لازم يكون صورة أو PDF');
    @mkdir(KJ_STORAGE . '/vouchers', 0775, true);
    $file = date('Ymd-His') . '-' . bin2hex(random_bytes(4)) . '.' . $ext;
    move_uploaded_file($_FILES['file']['tmp_name'], KJ_STORAGE . '/vouchers/' . $file);
    return $file;
};

/* ---------- printable voucher (standalone page) ---------- */
if (!empty($_GET['print'])) {
    $v = q1('SELECT v.*, c.name cash_name, a.code acc_code, a.name acc_name, us.name uname, ap.name apname FROM vouchers v JOIN accounts c ON c.id=v.cash_account_id JOIN accounts a ON a.id=v.counter_account_id LEFT JOIN users us ON us.id=v.user_id LEFT JOIN users ap ON ap.id=v.approved_by WHERE v.id=?', [(int)$_GET['print']]);
    if (!$v) { http_response_code(404); exit('السند مش موجود'); }
    $rv = $v['kind'] === 'receipt';
    $narrow = ($_GET['paper'] ?? $cfg['paper']) === '80';
    $base = kj_base_path(); ?>
<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title><?= e($v['code']) ?></title><link rel="stylesheet" href="<?= $base ?>assets/fonts.css">
<style>
*{box-sizing:border-box}body{font-family:'IBM Plex Sans Arabic',sans-serif;color:#2B1D16;margin:0;background:#eee}
.pg{background:#fff;margin:20px auto;padding:<?= $narrow ? '10px' : '36px 42px' ?>;width:<?= $narrow ? '80mm' : '210mm' ?>;min-height:<?= $narrow ? '0' : '148mm' ?>}
h1{font-family:Alexandria,sans-serif;font-size:<?= $narrow ? '17px' : '26px' ?>;margin:0}
.hd{display:flex;<?= $narrow ? 'flex-direction:column;align-items:center;text-align:center;gap:6px' : 'justify-content:space-between;align-items:center' ?>;border-bottom:2px solid #2B1D16;padding-bottom:12px;margin-bottom:14px}
.hd img{height:<?= $narrow ? '40px' : '56px' ?>}.no{font-size:<?= $narrow ? '14px' : '18px' ?>;font-weight:700;direction:ltr}
.amt{display:inline-block;border:2px solid #2B1D16;border-radius:8px;padding:6px 16px;font-size:<?= $narrow ? '18px' : '24px' ?>;font-weight:700;margin:6px 0}
table{width:100%;border-collapse:collapse;font-size:<?= $narrow ? '12px' : '15px' ?>}td{padding:7px 4px;border-bottom:1px dotted #bbb;vertical-align:top}td:first-child{width:<?= $narrow ? '38%' : '24%' ?>;color:#6b5a4e}
.words{background:#F4ECDD;padding:8px 12px;border-radius:6px;margin:10px 0;font-size:<?= $narrow ? '12px' : '15px' ?>}
.sig{display:flex;gap:14px;margin-top:<?= $narrow ? '26px' : '60px' ?>;font-size:12px;text-align:center}.sig div{flex:1;border-top:1px solid #2B1D16;padding-top:6px}
.st{color:#a33;font-weight:700;font-size:20px;text-align:center;border:2px solid #a33;padding:4px;margin:8px 0}
.small{font-size:11px;color:#7a6a5e;margin-top:14px}
.bar{text-align:center;margin:12px}.bar a,.bar button{font:inherit;margin:0 4px}
@media print{body{background:#fff}.pg{margin:0;width:auto}.bar{display:none}@page{size:<?= $narrow ? '80mm auto' : 'A5 landscape' ?>;margin:<?= $narrow ? '2mm' : '8mm' ?>}}
</style></head><body>
<div class="bar"><button onclick="print()">طباعة</button> <a href="?print=<?= (int)$v['id'] ?>&paper=a4">A4/A5</a> · <a href="?print=<?= (int)$v['id'] ?>&paper=80">ورق كاشير 80mm</a> · <a href="vouchers.php?tab=<?= e($v['kind']) ?>">رجوع</a></div>
<div class="pg">
  <div class="hd"><img src="<?= $base ?>assets/brand/logo.svg" alt=""><div style="text-align:center"><h1><?= $rv ? 'سند قبض' : 'سند صرف' ?></h1><div class="small" style="margin:2px 0 0"><?= e((string)setting('store_name_ar', 'كاچو و بن')) ?></div></div><div><div class="no"><?= e($v['code']) ?></div><div class="small" style="margin:0">التاريخ: <span dir="ltr"><?= e(substr($v['at'], 0, 10)) ?></span></div></div></div>
  <?php if ($v['status'] !== 'posted'): ?><div class="st"><?= ['pending' => 'مستني اعتماد', 'cancelled' => 'ملغي', 'rejected' => 'مرفوض'][$v['status']] ?? e($v['status']) ?></div><?php endif; ?>
  <div style="text-align:center"><span class="amt"><?= money((int)$v['amount']) ?></span></div>
  <?php if (!empty($cfg['words'])): ?><div class="words"><?= e(money_words((int)$v['amount'])) ?></div><?php endif; ?>
  <table>
    <tr><td><?= $rv ? 'استلمنا من' : 'صرفنا إلى' ?></td><td><b><?= e((string)$v['party_name']) ?></b> <span style="color:#7a6a5e">(<?= e(KJ_PARTY_TYPES[$v['party_type']] ?? '') ?>)</span></td></tr>
    <tr><td>وذلك عن</td><td><?= e((string)$v['memo']) ?: '—' ?></td></tr>
    <tr><td>طريقة <?= $rv ? 'القبض' : 'الصرف' ?></td><td><?= e(KJ_PAY_WAYS[$v['method']] ?? $v['method']) ?><?= $v['method'] === 'cheque' ? ' رقم ' . e((string)$v['cheque_no']) . ($v['cheque_bank'] ? ' · ' . e($v['cheque_bank']) : '') . ($v['cheque_date'] ? ' · استحقاق ' . e($v['cheque_date']) : '') : '' ?></td></tr>
    <tr><td><?= $rv ? 'دخلت' : 'خرجت من' ?></td><td><?= e($v['cash_name']) ?></td></tr>
    <tr><td>الحساب</td><td><?= e($v['acc_code'] . ' · ' . $v['acc_name']) ?></td></tr>
    <?php if ($v['ref']): ?><tr><td>مرجع</td><td><?= e($v['ref']) ?></td></tr><?php endif; ?>
  </table>
  <?php if (!empty($cfg['sign_lines'])): ?><div class="sig"><div>المحاسب<br><?= e((string)$v['uname']) ?></div><div>المدير / المعتمد<br><?= e((string)$v['apname']) ?></div><div><?= $rv ? 'المسلِّم' : 'المستلِم' ?></div></div><?php endif; ?>
  <div class="small">طُبع <?= date('Y-m-d H:i') ?><?= (int)$v['version'] > 1 ? ' · نسخة معدّلة رقم ' . (int)$v['version'] : '' ?></div>
</div></body></html>
<?php exit; }

/* ---------- actions ---------- */
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $act = $_POST['act'] ?? '';
    $back = 'vouchers.php?tab=' . urlencode($tab) . '&from=' . $from . '&to=' . $to . (!empty($_GET['bank']) ? '&bank=' . (int)$_GET['bank'] : '');
    if ($act === 'cfg' ? !can('finance.setup') : !$manage) { flash('مش عندك صلاحية', 'err'); redirect($back); }
    try {
        db()->beginTransaction();
        switch ($act) {
            case 'voucher': {
                $kind = ($_POST['kind'] ?? '') === 'payment' ? 'payment' : 'receipt';
                $id = (int)($_POST['id'] ?? 0);
                if ($id) { voucher_edit($id, $_POST, $upload()); flash('اتعدل السند (القيد القديم اتعكس واتسجل الجديد)'); $nid = $id; }
                else { $r = voucher_create($_POST, $kind, $upload()); $nid = $r['id']; flash($r['status'] === 'posted' ? 'اتسجل السند ' . $r['code'] : 'السند ' . $r['code'] . ' اتحفظ ومستني اعتماد'); }
                db()->commit();
                redirect(!empty($_POST['and_print']) ? 'vouchers.php?print=' . $nid : $back);
            }
            case 'v_approve': case 'v_reject':
                voucher_approve((int)$_POST['id'], $act === 'v_approve', trim((string)($_POST['reason'] ?? '')));
                flash($act === 'v_approve' ? 'اتعتمد السند' : 'اترفض السند');
                break;
            case 'v_cancel':
                voucher_cancel((int)$_POST['id'], trim((string)($_POST['reason'] ?? '')));
                flash('اتلغى السند وقيده اتعكس');
                break;
            case 'bank':
                bank_save($_POST, (int)($_POST['id'] ?? 0));
                flash('اتحفظ الحساب البنكي');
                break;
            case 'bank_move':
                bank_move((string)($_POST['type'] ?? ''), $_POST);
                flash('اتسجلت الحركة البنكية');
                break;
            case 'clear': {
                $ids = array_map('intval', (array)($_POST['line'] ?? []));
                $on = array_map('intval', (array)($_POST['on'] ?? []));
                foreach ($ids as $lid) q('UPDATE journal_lines SET cleared_at=? WHERE id=?', [in_array($lid, $on, true) ? (qv('SELECT cleared_at FROM journal_lines WHERE id=?', [$lid]) ?: now()) : null, $lid]);
                audit('bank.reconcile', 'account', (int)($_GET['bank'] ?? 0), ['lines' => count($on)]);
                flash('اتحفظت المطابقة');
                break;
            }
            case 'cfg': {
                $n = ['rv_prefix' => mb_substr(trim((string)$_POST['rv_prefix']), 0, 8) ?: 'RV-', 'pv_prefix' => mb_substr(trim((string)$_POST['pv_prefix']), 0, 8) ?: 'PV-',
                    'digits' => max(1, min(8, (int)$_POST['digits'])), 'cash_acc' => (string)qv('SELECT code FROM accounts WHERE id=? AND is_cash=1', [(int)$_POST['cash_acc']]) ?: '1110',
                    'paper' => ($_POST['paper'] ?? '') === '80' ? '80' : 'a4', 'words' => !empty($_POST['words']), 'sign_lines' => !empty($_POST['sign_lines']), 'need_attach_over' => to_cents($_POST['need_attach_over'] ?? 0)];
                set_setting('voucher_cfg', $n);
                audit('settings.vouchers', 'setting', null);
                flash('اتحفظت الإعدادات');
                break;
            }
        }
        db()->commit();
    } catch (Throwable $e) {
        if (db()->inTransaction()) db()->rollBack();
        flash($e->getMessage(), 'err');
    }
    redirect($back);
}

layout_head('السندات والبنوك', 'vouchers.php');
$qs = fn(array $o = []) => '?' . http_build_query(array_filter(array_merge($_GET, $o), fn($v) => $v !== null && $v !== ''));
$post = postable_accounts();
$cashIds = array_flip(array_column($cashAcc, 'id'));
$accOpts = function (int $cur = 0) use ($post, $cashIds): string { $h = ''; foreach ($post as $a) if (!isset($cashIds[(int)$a['id']])) $h .= '<option value="' . $a['id'] . '"' . ((int)$a['id'] === $cur ? ' selected' : '') . '>' . e($a['code'] . ' · ' . $a['name']) . '</option>'; return $h; };
$cashOpts = function (int $cur = 0) use ($cashAcc, $cfg): string { $h = ''; foreach ($cashAcc as $a) $h .= '<option value="' . $a['id'] . '"' . (($cur ? (int)$a['id'] === $cur : $a['code'] === $cfg['cash_acc']) ? ' selected' : '') . '>' . e($a['name']) . '</option>'; return $h; };
$pl = []; foreach (array_keys(KJ_PARTY_TYPES) as $t) $pl[$t] = array_map(fn($r) => [(int)$r['id'], (string)$r['name']], parties($t));
$defAcc = []; foreach (['receipt', 'payment'] as $k) foreach (array_keys(KJ_PARTY_TYPES) as $t) $defAcc[$k][$t] = $t === 'partner' ? 0 : party_default_account($t, $k);
$stBadge = ['posted' => '<span class="badge ok">مرحّل</span>', 'pending' => '<span class="badge warn">مستني اعتماد</span>', 'cancelled' => '<span class="badge mute">ملغي</span>', 'rejected' => '<span class="badge err">مرفوض</span>'];
?>
<div class="tabs-nav"><?php foreach ($tabs as $k => $l) echo '<a href="?tab=' . $k . '&from=' . $from . '&to=' . $to . '" class="' . ($tab === $k ? 'on' : '') . '">' . e($l) . '</a>'; ?><a href="finance.php">المالية والقيود ←</a></div>

<?php if ($tab === 'receipt' || $tab === 'payment'):
    $kind = $tab; $rv = $kind === 'receipt';
    $ed = !empty($_GET['edit']) ? q1("SELECT * FROM vouchers WHERE id=? AND kind=? AND status IN ('posted','pending')", [(int)$_GET['edit'], $kind]) : null;
    $fParty = (string)($_GET['pt'] ?? ''); $fStatus = (string)($_GET['st'] ?? ''); $fQ = trim((string)($_GET['q'] ?? ''));
    $w = 'v.kind=? AND v.at BETWEEN ? AND ?'; $args = [$kind, $from . ' 00:00:00', $to . ' 23:59:59'];
    if (isset(KJ_PARTY_TYPES[$fParty])) { $w .= ' AND v.party_type=?'; $args[] = $fParty; }
    if ($fStatus !== '') { $w .= ' AND v.status=?'; $args[] = $fStatus; }
    if ($fQ !== '') { $w .= ' AND (v.code LIKE ? OR v.party_name LIKE ? OR v.memo LIKE ? OR v.cheque_no LIKE ? OR v.ref LIKE ?)'; array_push($args, ...array_fill(0, 5, '%' . $fQ . '%')); }
    $rows = qall("SELECT v.*, c.name cash_name, a.name acc_name, us.name uname FROM vouchers v JOIN accounts c ON c.id=v.cash_account_id JOIN accounts a ON a.id=v.counter_account_id LEFT JOIN users us ON us.id=v.user_id WHERE $w ORDER BY v.at DESC, v.id DESC LIMIT 500", $args);
    $sum = array_sum(array_map(fn($r) => $r['status'] === 'posted' ? (int)$r['amount'] : 0, $rows));
    $pending = (int)qv("SELECT COUNT(*) FROM vouchers WHERE kind=? AND status='pending'", [$kind]);
    $f = $ed ?: ['party_type' => $rv ? 'customer' : 'supplier', 'party_id' => 0, 'party_name' => '', 'amount' => 0, 'cash_account_id' => 0, 'counter_account_id' => 0, 'method' => 'cash', 'cheque_no' => '', 'cheque_date' => '', 'cheque_bank' => '', 'ref' => '', 'cc_id' => 0, 'branch_id' => user_branch(), 'memo' => '', 'at' => today()];
?>
<?php if ($manage): ?>
<form method="post" enctype="multipart/form-data" class="card" id="vform"><?= csrf_field() ?><input type="hidden" name="act" value="voucher"><input type="hidden" name="kind" value="<?= $kind ?>"><?php if ($ed): ?><input type="hidden" name="id" value="<?= (int)$ed['id'] ?>"><?php endif; ?>
  <details<?= $ed || !$rows ? ' open' : '' ?>><summary><b><?= $ed ? 'تعديل السند ' . e($ed['code']) : ($rv ? 'سند قبض جديد' : 'سند صرف جديد') ?></b> <span class="small muted"><?= $rv ? '(فلوس داخلة: من عميل، شركة توصيل، رد سلفة، إيراد تاني)' : '(فلوس خارجة: لمورد، موظف، شركة توصيل، أي جهة)' ?></span></summary>
  <div class="row" style="margin-top:12px">
    <div><label><?= $rv ? 'استلمنا من' : 'صرفنا إلى' ?></label><select name="party_type" id="pt"><?= sel(KJ_PARTY_TYPES, $f['party_type']) ?></select></div>
    <div style="flex:2" id="pidWrap"><label>الاسم</label><select name="party_id" id="pid"></select></div>
    <div style="flex:2;display:none" id="pnameWrap"><label>اسم الجهة</label><input name="party_name" id="pname" value="<?= e($f['party_type'] === 'other' ? (string)$f['party_name'] : '') ?>" dir="auto"></div>
    <div><label>المبلغ (ج.م)</label><input name="amount" inputmode="decimal" required value="<?= $f['amount'] ? e(money((int)$f['amount'], false)) : '' ?>"></div>
    <div><label>التاريخ</label><input type="date" name="at" value="<?= e(substr((string)$f['at'], 0, 10)) ?>"></div>
  </div>
  <div class="row" style="margin-top:10px">
    <div><label><?= $rv ? 'دخلت في' : 'خرجت من' ?></label><select name="cash_account_id"><?= $cashOpts((int)$f['cash_account_id']) ?></select></div>
    <div><label>الطريقة</label><select name="method" id="way"><?= sel(KJ_PAY_WAYS, $f['method']) ?></select></div>
    <div class="chq"><label>رقم الشيك</label><input name="cheque_no" value="<?= e((string)$f['cheque_no']) ?>"></div>
    <div class="chq"><label>تاريخ الاستحقاق</label><input type="date" name="cheque_date" value="<?= e((string)$f['cheque_date']) ?>"></div>
    <div class="chq"><label>بنك الشيك</label><input name="cheque_bank" value="<?= e((string)$f['cheque_bank']) ?>"></div>
  </div>
  <div class="row" style="margin-top:10px">
    <div style="flex:2"><label>الحساب المقابل <span class="small muted">(بيتحدد لوحده حسب النوع، وتقدر تغيره)</span></label><select name="counter_account_id" id="cacc"><option value="">تلقائي</option><?= $accOpts((int)$f['counter_account_id']) ?></select></div>
    <div><label>مركز التكلفة</label><select name="cc_id"><option value="">—</option><?php foreach ($ccs as $c) echo '<option value="' . $c['id'] . '"' . ((int)$c['id'] === (int)$f['cc_id'] ? ' selected' : '') . '>' . e($c['name']) . '</option>'; ?></select></div>
    <?php if (count($brs) > 1): ?><div><label>الفرع</label><select name="branch_id"><?php foreach ($brs as $b) echo '<option value="' . $b['id'] . '"' . ((int)$b['id'] === (int)$f['branch_id'] ? ' selected' : '') . '>' . e($b['name']) . '</option>'; ?></select></div><?php endif; ?>
    <div><label>مرجع (فاتورة / تحويل)</label><input name="ref" value="<?= e((string)$f['ref']) ?>" dir="auto"></div>
  </div>
  <div class="row" style="margin-top:10px">
    <div style="flex:3"><label>وذلك عن (البيان)</label><input name="memo" value="<?= e((string)$f['memo']) ?>" dir="auto" placeholder="<?= $rv ? 'مثال: تحصيل فاتورة طلبية جملة' : 'مثال: دفعة من حساب توريد بن نوفمبر' ?>"></div>
    <div><label>مرفق (صورة / PDF)<?= (int)$cfg['need_attach_over'] ? ' <span class="small muted">لازم فوق ' . money((int)$cfg['need_attach_over']) . '</span>' : '' ?></label><input type="file" name="file" accept="image/*,application/pdf"></div>
  </div>
  <div class="bar-actions" style="margin-top:14px"><span class="small muted"><?= can('finance.approve') ? 'بيترحّل على طول' : ((int)acct_cfg()['approve_over'] ? 'لحد ' . money((int)acct_cfg()['approve_over']) . ' بيترحّل على طول، وأكبر من كده بيستنى اعتماد' : 'بيترحّل على طول') ?><?= $ed ? ' · التعديل بيعكس القيد القديم ويسجل الجديد، والنسخة القديمة بتتحفظ' : '' ?></span><span class="grow"></span>
    <?php if ($ed): ?><a class="btn" href="?tab=<?= $kind ?>">إلغاء التعديل</a><?php endif; ?>
    <button class="btn" name="and_print" value="1">حفظ وطباعة</button><button class="btn primary">حفظ</button></div>
  </details>
</form>
<script>
(function(){
  var P=<?= json_encode($pl, JSON_UNESCAPED_UNICODE) ?>, D=<?= json_encode($defAcc[$kind]) ?>, cur=<?= (int)$f['party_id'] ?>;
  var pt=document.getElementById('pt'),pid=document.getElementById('pid'),way=document.getElementById('way'),cacc=document.getElementById('cacc');
  function fill(first){var t=pt.value,l=P[t]||[];pid.innerHTML=l.length?'':'<option value="">— مفيش، ضيفه الأول —</option>';l.forEach(function(r){var o=document.createElement('option');o.value=r[0];o.textContent=r[1];if(r[0]===cur)o.selected=true;pid.appendChild(o)});
    document.getElementById('pidWrap').style.display=t==='other'?'none':'';document.getElementById('pnameWrap').style.display=t==='other'?'':'none';
    if(!first){cacc.value=D[t]?String(D[t]):''}}
  function chq(){document.querySelectorAll('#vform .chq').forEach(function(e){e.style.display=way.value==='cheque'?'':'none'})}
  pt.addEventListener('change',function(){cur=0;fill(false)});way.addEventListener('change',chq);fill(true);chq();
})();
</script>
<?php endif; ?>
<div class="card"><div class="bar-actions" style="margin:0"><h3 style="margin:0"><?= $rv ? 'سندات القبض' : 'سندات الصرف' ?> (<?= count($rows) ?>) · <?= money($sum) ?></h3><?= $pending ? ' <a class="badge warn" href="' . e($qs(['st' => 'pending'])) . '">' . $pending . ' مستني اعتماد</a>' : '' ?><span class="grow"></span></div>
<form class="row" style="align-items:flex-end;margin:10px 0"><input type="hidden" name="tab" value="<?= $kind ?>">
  <div><label>من</label><input type="date" name="from" value="<?= e($from) ?>"></div><div><label>إلى</label><input type="date" name="to" value="<?= e($to) ?>"></div>
  <div><label>النوع</label><select name="pt"><option value="">الكل</option><?= sel(KJ_PARTY_TYPES, $fParty) ?></select></div>
  <div><label>الحالة</label><select name="st"><option value="">الكل</option><?= sel(['posted' => 'مرحّل', 'pending' => 'مستني اعتماد', 'cancelled' => 'ملغي', 'rejected' => 'مرفوض'], $fStatus) ?></select></div>
  <div style="flex:2"><label>بحث (رقم، اسم، شيك، بيان)</label><input name="q" value="<?= e($fQ) ?>" dir="auto"></div><div><button class="btn">عرض</button></div></form>
<table class="t"><tr><th>الرقم</th><th>التاريخ</th><th><?= $rv ? 'من' : 'إلى' ?></th><th>البيان</th><th><?= $rv ? 'دخلت في' : 'من' ?></th><th>المبلغ</th><th>الحالة</th><th></th></tr>
<?php foreach ($rows as $r): ?><tr class="<?= in_array($r['status'], ['cancelled', 'rejected'], true) ? 'muted' : '' ?>">
  <td><b dir="ltr"><?= e($r['code']) ?></b><?= (int)$r['version'] > 1 ? '<div class="small muted">معدّل ×' . ((int)$r['version'] - 1) . '</div>' : '' ?></td><td class="small"><?= e(substr($r['at'], 0, 10)) ?></td>
  <td><?= e((string)$r['party_name']) ?><div class="small muted"><?= e(KJ_PARTY_TYPES[$r['party_type']] ?? '') ?> · <?= e($r['acc_name']) ?></div></td>
  <td class="small"><?= e((string)$r['memo']) ?><?= $r['method'] !== 'cash' ? ' <span class="badge info">' . e(KJ_PAY_WAYS[$r['method']] ?? $r['method']) . ($r['cheque_no'] ? ' ' . e($r['cheque_no']) : '') . '</span>' : '' ?><?= $r['ref'] ? '<div class="muted">مرجع ' . e($r['ref']) . '</div>' : '' ?><?= $r['cancel_reason'] ? '<div class="muted">السبب: ' . e($r['cancel_reason']) . '</div>' : '' ?></td>
  <td class="small"><?= e($r['cash_name']) ?><div class="muted"><?= e((string)$r['uname']) ?></div></td><td class="n"><?= money((int)$r['amount']) ?></td><td><?= $stBadge[$r['status']] ?? e($r['status']) ?></td>
  <td class="small" style="white-space:nowrap"><a href="?print=<?= (int)$r['id'] ?>" target="_blank">طباعة</a><?= $r['attachment'] ? ' · <a target="_blank" href="?vfile=' . (int)$r['id'] . '">المرفق</a>' : '' ?><?= $r['journal_id'] ? ' · <a href="finance.php?tab=journal&jid=' . (int)$r['journal_id'] . '">القيد</a>' : '' ?>
  <?php if ($manage && in_array($r['status'], ['posted', 'pending'], true)): ?> · <a href="?tab=<?= $kind ?>&edit=<?= (int)$r['id'] ?>">تعديل</a>
    <?php if ($r['status'] === 'pending' && can('finance.approve')): ?><form method="post" style="display:flex;gap:4px;margin-top:4px"><?= csrf_field() ?><input type="hidden" name="id" value="<?= (int)$r['id'] ?>"><button class="btn sm primary" name="act" value="v_approve">اعتماد</button><input name="reason" placeholder="سبب الرفض" style="width:90px"><button class="btn sm" name="act" value="v_reject">رفض</button></form><?php endif; ?>
    <details><summary>إلغاء</summary><form method="post" data-confirm="إلغاء السند <?= e($r['code']) ?>؟ قيده هيتعكس"><?= csrf_field() ?><input type="hidden" name="act" value="v_cancel"><input type="hidden" name="id" value="<?= (int)$r['id'] ?>"><input name="reason" placeholder="السبب" required><button class="btn sm">إلغاء السند</button></form></details>
  <?php endif; ?></td></tr><?php endforeach; ?>
<?php if (!$rows): ?><tr><td colspan="8" class="muted">مفيش سندات في الفترة دي</td></tr><?php endif; ?></table>
<p class="help">السند ما بيتمسحش. التعديل بيعكس قيده القديم ويسجل الجديد بنفس الرقم، والإلغاء بيعكس القيد ويسيب السند ظاهر بعلامة «ملغي». كل ده بيبان في «سجل الحركات».</p></div>

<?php elseif ($tab === 'banks'):
    $banks = bank_accounts(true);
    $bal = []; foreach (qall('SELECT account_id, SUM(debit-credit) b, SUM(CASE WHEN cleared_at IS NOT NULL THEN debit-credit ELSE 0 END) cb FROM journal_lines GROUP BY account_id') as $r) $bal[(int)$r['account_id']] = [(int)$r['b'], (int)$r['cb']];
    $sel = (int)($_GET['bank'] ?? 0) ?: (int)($banks[0]['account_id'] ?? 0);
    $bk = null; foreach ($banks as $b) if ((int)$b['account_id'] === $sel) $bk = $b;
    $types = ['deposit' => 'إيداع (من خزنة للبنك)', 'withdraw' => 'سحب (من البنك لخزنة)', 'transfer' => 'تحويل لحساب بنكي تاني / محفظة', 'fee' => 'مصاريف وعمولات بنكية', 'income' => 'فوائد / إيراد بنكي']; ?>
<div class="card"><h3>الحسابات البنكية</h3><table class="t"><tr><th>الحساب</th><th>البنك / الفرع</th><th>رقم الحساب / IBAN</th><th>العملة</th><th>الرصيد في الدفاتر</th><th>المطابق مع البنك</th><th></th></tr>
<?php foreach ($banks as $b): [$bb, $cb] = $bal[(int)$b['account_id']] ?? [0, 0]; ?><tr class="<?= $b['active'] ? '' : 'muted' ?>"><td><a href="?tab=banks&bank=<?= (int)$b['account_id'] ?>&from=<?= $from ?>&to=<?= $to ?>"><b><?= e($b['name']) ?></b></a><div class="small muted"><?= e($b['code']) ?></div></td><td class="small"><?= e(trim($b['bank'] . ' · ' . $b['branch'], ' ·')) ?></td><td class="small" dir="ltr"><?= e((string)$b['number']) ?><?= $b['iban'] ? '<div>' . e($b['iban']) . '</div>' : '' ?></td><td class="small"><?= e($b['currency']) ?></td><td class="n"><?= money($bb) ?></td><td class="n small"><?= money($cb) ?></td>
<td><?php if ($manage): ?><details><summary>تعديل</summary><form method="post"><?= csrf_field() ?><input type="hidden" name="act" value="bank"><input type="hidden" name="id" value="<?= (int)$b['id'] ?>">
  <input name="name" value="<?= e($b['name']) ?>" placeholder="الاسم" required><input name="bank" value="<?= e((string)$b['bank']) ?>" placeholder="البنك"><input name="branch" value="<?= e((string)$b['branch']) ?>" placeholder="الفرع"><input name="number" value="<?= e((string)$b['number']) ?>" placeholder="رقم الحساب" dir="ltr"><input name="iban" value="<?= e((string)$b['iban']) ?>" placeholder="IBAN" dir="ltr"><input name="currency" value="<?= e($b['currency']) ?>" maxlength="3" dir="ltr"><input name="note" value="<?= e((string)$b['note']) ?>" placeholder="ملاحظة">
  <label class="small"><input type="checkbox" name="inactive" value="1"<?= $b['active'] ? '' : ' checked' ?>> موقوف</label> <button class="btn sm">حفظ</button></form></details><?php endif; ?></td></tr><?php endforeach; ?>
</table></div>
<?php if ($manage): ?><div class="grid2">
<form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="bank_move"><h3>حركة بنكية</h3>
  <div class="row"><div style="flex:2"><label>النوع</label><select name="type" id="btype"><?= sel($types, 'deposit') ?></select></div><div><label>الحساب البنكي</label><select name="bank_acc"><?php foreach ($banks as $b) if ($b['active']) echo '<option value="' . $b['account_id'] . '"' . ((int)$b['account_id'] === $sel ? ' selected' : '') . '>' . e($b['name']) . '</option>'; ?></select></div></div>
  <div class="row" style="margin-top:8px"><div id="botherW"><label id="bother">الخزنة / الحساب التاني</label><select name="other_acc"><?php foreach ($cashAcc as $a) echo '<option value="' . $a['id'] . '"' . ($a['code'] === '1110' ? ' selected' : '') . '>' . e($a['name']) . '</option>'; ?></select></div><div><label>المبلغ</label><input name="amount" inputmode="decimal" required></div><div><label>التاريخ</label><input type="date" name="at" value="<?= today() ?>"></div></div>
  <div class="row" style="margin-top:8px"><div><label>مرجع البنك</label><input name="ref" dir="ltr"></div><div style="flex:2"><label>ملاحظة</label><input name="note" dir="auto"></div></div>
  <div class="bar-actions" style="margin-top:12px"><span class="grow"></span><button class="btn primary">تسجيل</button></div>
  <script>(function(){var t=document.getElementById('btype');function f(){document.getElementById('botherW').style.display=(t.value==='fee'||t.value==='income')?'none':''}t.addEventListener('change',f);f()})()</script>
  <p class="help">فلوس من عميل أو لمورد على البنك؟ اعملها «سند قبض» أو «سند صرف» واختار البنك في «دخلت في / خرجت من».</p></form>
<form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="bank"><h3>حساب بنكي جديد</h3>
  <div class="row"><div style="flex:2"><label>الاسم</label><input name="name" required placeholder="البنك الأهلي جاري" dir="auto"></div><div><label>البنك</label><input name="bank" dir="auto"></div><div><label>الفرع</label><input name="branch" dir="auto"></div></div>
  <div class="row" style="margin-top:8px"><div><label>رقم الحساب</label><input name="number" dir="ltr"></div><div style="flex:2"><label>IBAN</label><input name="iban" dir="ltr"></div><div><label>العملة</label><input name="currency" value="EGP" maxlength="3" dir="ltr"></div></div>
  <div class="row" style="margin-top:8px"><div><label>رصيد افتتاحي (اختياري)</label><input name="opening" inputmode="decimal"></div><div style="flex:2"><label>ملاحظة</label><input name="note" dir="auto"></div></div>
  <div class="bar-actions" style="margin-top:12px"><span class="grow"></span><button class="btn primary">إضافة</button></div>
  <p class="help">كل حساب بنكي بيبقى له حساب فرعي في الدليل تحت الأصول، ويظهر في كل مكان فيه «الخزنة / البنك».</p></form>
</div><?php endif; ?>
<?php if ($bk):
    $open = (int)qv('SELECT COALESCE(SUM(l.debit-l.credit),0) FROM journal_lines l JOIN journal j ON j.id=l.journal_id WHERE l.account_id=? AND j.at<?', [$sel, $from . ' 00:00:00']);
    $ls = qall('SELECT l.*, j.at, j.memo, j.id jid FROM journal_lines l JOIN journal j ON j.id=l.journal_id WHERE l.account_id=? AND j.at BETWEEN ? AND ? ORDER BY j.at, l.id', [$sel, $from . ' 00:00:00', $to . ' 23:59:59']);
    $stmtBal = isset($_GET['sb']) && $_GET['sb'] !== '' ? to_cents($_GET['sb']) : null;
    [$bb, $cb] = $bal[$sel] ?? [0, 0]; ?>
<form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="clear">
<div class="bar-actions" style="margin:0"><h3 style="margin:0">كشف ومطابقة: <?= e($bk['name']) ?></h3><span class="grow"></span><button type="button" class="btn sm" onclick="print()">طباعة</button></div>
<div class="row no-print" style="align-items:flex-end;margin:10px 0"><div><label>من</label><input type="date" id="bf" value="<?= e($from) ?>"></div><div><label>إلى</label><input type="date" id="bt" value="<?= e($to) ?>"></div><div><label>رصيد كشف البنك</label><input id="sb" inputmode="decimal" value="<?= $stmtBal !== null ? e(money($stmtBal, false)) : '' ?>"></div>
  <div><button type="button" class="btn" onclick="location='?tab=banks&bank=<?= $sel ?>&from='+bf.value+'&to='+bt.value+'&sb='+encodeURIComponent(sb.value)">عرض</button></div></div>
<?php if ($stmtBal !== null): $d = $stmtBal - $cb; ?><p><span class="badge <?= $d === 0 ? 'ok' : 'warn' ?>"><?= $d === 0 ? 'مطابق ✓ رصيد البنك = الحركات المعلَّمة' : 'فرق ' . money($d) . ' بين كشف البنك والحركات المعلَّمة' ?></span> <span class="small muted">علّم الحركات اللي ظهرت في كشف البنك واحفظ</span></p><?php endif; ?>
<table class="t"><tr><th>✓</th><th>التاريخ</th><th>البيان</th><th>داخل</th><th>خارج</th><th>الرصيد</th></tr>
<tr class="sub"><td></td><td colspan="4">رصيد أول المدة</td><td class="n"><?= money($open) ?></td></tr>
<?php $run = $open; foreach ($ls as $l): $run += (int)$l['debit'] - (int)$l['credit']; ?><tr><td><input type="hidden" name="line[]" value="<?= (int)$l['id'] ?>"><input type="checkbox" name="on[]" value="<?= (int)$l['id'] ?>"<?= $l['cleared_at'] ? ' checked' : '' ?><?= $manage ? '' : ' disabled' ?>></td><td class="small"><?= e(substr($l['at'], 0, 10)) ?></td><td class="small"><a href="finance.php?tab=journal&jid=<?= (int)$l['jid'] ?>"><?= e((string)$l['memo']) ?></a></td><td class="n"><?= $l['debit'] ? money((int)$l['debit'], false) : '' ?></td><td class="n"><?= $l['credit'] ? money((int)$l['credit'], false) : '' ?></td><td class="n"><?= money($run) ?></td></tr><?php endforeach; ?>
<?php if (!$ls): ?><tr><td colspan="6" class="muted">مفيش حركات في الفترة دي</td></tr><?php endif; ?>
<tr class="total"><td></td><td colspan="4">الرصيد في الدفاتر · المطابق <?= money($cb) ?></td><td class="n"><?= money($bb) ?></td></tr></table>
<?php if ($manage && $ls): ?><div class="bar-actions" style="margin-top:10px"><span class="grow"></span><button class="btn primary">حفظ المطابقة</button></div><?php endif; ?></form>
<?php endif; ?>

<?php elseif ($tab === 'statement'):
    $pt = isset(KJ_PARTY_TYPES[$_GET['pt'] ?? '']) ? $_GET['pt'] : 'supplier';
    $pid = (int)($_GET['pid'] ?? 0); $pn = trim((string)($_GET['pn'] ?? ''));
    $others = qall("SELECT DISTINCT party_name FROM vouchers WHERE party_type='other' AND party_name IS NOT NULL ORDER BY party_name"); ?>
<form class="card row" style="align-items:flex-end" id="sf"><input type="hidden" name="tab" value="statement">
  <div><label>النوع</label><select name="pt" id="spt"><?= sel(KJ_PARTY_TYPES, $pt) ?></select></div>
  <div style="flex:2" id="spw"><label>الاسم</label><select name="pid" id="spid"></select></div>
  <div style="flex:2;display:none" id="snw"><label>اسم الجهة</label><input name="pn" list="onames" value="<?= e($pn) ?>" dir="auto"><datalist id="onames"><?php foreach ($others as $o) echo '<option value="' . e($o['party_name']) . '">'; ?></datalist></div>
  <div><label>من</label><input type="date" name="from" value="<?= e($from) ?>"></div><div><label>إلى</label><input type="date" name="to" value="<?= e($to) ?>"></div><div><button class="btn primary">عرض الكشف</button></div></form>
<script>(function(){var P=<?= json_encode($pl, JSON_UNESCAPED_UNICODE) ?>,cur=<?= $pid ?>,t=document.getElementById('spt'),s=document.getElementById('spid');
function f(){s.innerHTML='';(P[t.value]||[]).forEach(function(r){var o=document.createElement('option');o.value=r[0];o.textContent=r[1];if(r[0]===cur)o.selected=true;s.appendChild(o)});document.getElementById('spw').style.display=t.value==='other'?'none':'';document.getElementById('snw').style.display=t.value==='other'?'':'none'}
t.addEventListener('change',function(){cur=0;f()});f()})()</script>
<?php if (($pt !== 'other' && $pid) || ($pt === 'other' && $pn !== '')):
    $name = $pt === 'other' ? $pn : party_name($pt, $pid);
    $st = party_statement($pt, $pid, $pn, $from, $to);
    $lbl = fn(int $b) => $b === 0 ? 'مسدَّد' : ($b > 0 ? 'مدين (عليه لينا)' : 'دائن (ليه عندنا)');
    $refAr = ['voucher' => 'سند', 'receipt' => 'توريد', 'supplier_payment' => 'سداد', 'expense' => 'مصروف', 'advance' => 'سلفة', 'payroll' => 'راتب', 'shortage' => 'عجز وردية', 'settlement' => 'تسوية', 'commission' => 'عمولة', 'order' => 'فاتورة', 'manual' => 'قيد يدوي', 'reversal' => 'عكس قيد']; ?>
<div class="card"><div class="bar-actions" style="margin:0"><h3 style="margin:0">كشف حساب <?= e(KJ_PARTY_TYPES[$pt]) ?>: <?= e($name) ?> · <?= e($from) ?> → <?= e($to) ?></h3><span class="grow"></span><button class="btn sm" onclick="print()">طباعة</button></div>
<h3 class="print-only" style="display:none">كشف حساب <?= e(KJ_PARTY_TYPES[$pt]) ?>: <?= e($name) ?> · <?= e($from) ?> → <?= e($to) ?></h3>
<div class="grid3" style="margin:12px 0"><div class="card"><div class="small muted">أول المدة</div><b><?= money(abs($st['opening'])) ?></b> <span class="small"><?= $lbl($st['opening']) ?></span></div><div class="card"><div class="small muted">مدين / دائن الفترة</div><b><?= money($st['debit']) ?> / <?= money($st['credit']) ?></b></div><div class="card"><div class="small muted">الرصيد آخر المدة</div><b><?= money(abs($st['closing'])) ?></b> <span class="small"><?= $lbl($st['closing']) ?></span></div></div>
<table class="t"><tr><th>التاريخ</th><th>النوع</th><th>البيان</th><th>مدين</th><th>دائن</th><th>الرصيد</th></tr>
<tr class="sub"><td colspan="5">رصيد أول المدة</td><td class="n"><?= money($st['opening']) ?></td></tr>
<?php foreach ($st['rows'] as $r): ?><tr><td class="small"><?= e(substr($r['at'], 0, 10)) ?></td><td class="small"><?= e($refAr[$r['ref_type']] ?? (string)$r['ref_type']) ?></td><td class="small"><a href="finance.php?tab=journal&jid=<?= (int)$r['jid'] ?>"><?= e((string)$r['memo']) ?></a></td><td class="n"><?= (int)$r['d'] ? money((int)$r['d'], false) : '' ?></td><td class="n"><?= (int)$r['c'] ? money((int)$r['c'], false) : '' ?></td><td class="n"><?= money((int)$r['bal']) ?></td></tr><?php endforeach; ?>
<?php if (!$st['rows']): ?><tr><td colspan="6" class="muted">مفيش حركات في الفترة دي</td></tr><?php endif; ?>
<tr class="total"><td colspan="3">الإجمالي · <?= $lbl($st['closing']) ?></td><td class="n"><?= money($st['debit'], false) ?></td><td class="n"><?= money($st['credit'], false) ?></td><td class="n"><?= money($st['closing']) ?></td></tr></table>
<p class="help">الكشف بيجمع كل اللي يخص الجهة: سندات القبض والصرف، التوريدات والسدادات للمورد، السلف والرواتب والعجز للموظف، العمولات والتسويات لشركات التوصيل، والقيود اليدوية المربوطة بيها. الرصيد الموجب = عليه لينا، والسالب = ليه عندنا.</p></div>
<?php endif; ?>

<?php elseif ($tab === 'settings'): $setup = can('finance.setup'); ?>
<form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="cfg"><h3>إعدادات السندات</h3>
  <div class="row"><div><label>بادئة سند القبض</label><input name="rv_prefix" value="<?= e($cfg['rv_prefix']) ?>" dir="ltr"></div><div><label>بادئة سند الصرف</label><input name="pv_prefix" value="<?= e($cfg['pv_prefix']) ?>" dir="ltr"></div><div><label>عدد الأرقام</label><input type="number" name="digits" min="1" max="8" value="<?= (int)$cfg['digits'] ?>"></div>
    <div><label>الخزنة الافتراضية</label><select name="cash_acc"><?php foreach ($cashAcc as $a) echo '<option value="' . $a['id'] . '"' . ($a['code'] === $cfg['cash_acc'] ? ' selected' : '') . '>' . e($a['name']) . '</option>'; ?></select></div></div>
  <div class="row" style="margin-top:10px"><div><label>ورق الطباعة</label><select name="paper"><?= sel(['a4' => 'A4 / A5', '80' => 'ورق كاشير 80mm'], $cfg['paper']) ?></select></div><div><label>مرفق إجباري فوق مبلغ (0 = مش إجباري)</label><input name="need_attach_over" inputmode="decimal" value="<?= e(money((int)$cfg['need_attach_over'], false)) ?>"></div></div>
  <div class="row" style="margin-top:10px"><label><input type="checkbox" name="words" value="1"<?= !empty($cfg['words']) ? ' checked' : '' ?>> المبلغ بالحروف على السند</label><label><input type="checkbox" name="sign_lines" value="1"<?= !empty($cfg['sign_lines']) ? ' checked' : '' ?>> خانات التوقيع</label></div>
  <div class="bar-actions" style="margin-top:14px"><span class="small muted">حد الاعتماد للسندات هو نفس حد اعتماد القيود في «إعداد الحسابات» (<?= (int)acct_cfg()['approve_over'] ? money((int)acct_cfg()['approve_over']) : 'مش مفعّل' ?>)</span><span class="grow"></span><?php if ($setup): ?><button class="btn primary">حفظ</button><?php else: ?><span class="small muted">التعديل محتاج صلاحية «إعداد الحسابات»</span><?php endif; ?></div></form>
<?php endif; ?>
<?php layout_foot();
