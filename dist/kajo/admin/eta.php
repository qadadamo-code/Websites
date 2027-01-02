<?php
// ETA e-receipt: connection settings, EGS code per product, receipts queue and status.
declare(strict_types=1);
require_once __DIR__ . '/_init.php';
require_perm('settings.manage');

$stMap = ['queued' => ['مستني الإرسال', 'info'], 'submitted' => ['اتبعت، مستني المراجعة', 'info'], 'valid' => ['مقبول', 'ok'], 'invalid' => ['مرفوض بعد المراجعة', 'warn'], 'rejected' => ['مرفوض', 'warn'], 'error' => ['فشل الإرسال', 'warn']];

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $act = post('act');
    try {
        if ($act === 'cfg') {
            $c = eta_cfg();
            foreach (['client_id', 'pos_serial', 'pos_os', 'pos_model', 'rin', 'trade_name', 'branch_code', 'activity', 'governate', 'city', 'street', 'building', 'vat_sub', 'unit_kg', 'unit_pc', 'default_code', 'delivery_code'] as $k) $c[$k] = trim((string)post($k));
            foreach (['client_secret', 'psk'] as $k) if (trim((string)post($k)) !== '') $c[$k] = trim((string)post($k));
            $c['env'] = post('env') === 'prod' ? 'prod' : 'preprod';
            $c['item_type'] = post('item_type') === 'GS1' ? 'GS1' : 'EGS';
            $c['vat_on'] = !empty($_POST['vat_on']);
            $c['incl'] = !empty($_POST['incl']);
            $c['vat_rate'] = max(0, min(100, (float)post('vat_rate')));
            $c['start'] = preg_match('/^\d{4}-\d\d-\d\d$/', (string)post('start')) ? post('start') : date('Y-m-d');
            $c['on'] = !empty($_POST['on']);
            set_setting('eta_cfg', $c);
            audit('eta.cfg', 'settings');
            flash($c['on'] && !eta_ready() ? 'اتحفظ، بس لسه ناقص بيانات إلزامية فالإرسال مش هيشتغل' : 'اتحفظت إعدادات الفاتورة الإلكترونية');
        }
        if ($act === 'codes') {
            $st = db()->prepare('UPDATE products SET eta_code=? WHERE id=?');
            foreach ((array)($_POST['code'] ?? []) as $pid => $code) $st->execute([mb_substr(trim((string)$code), 0, 100), (int)$pid]);
            audit('eta.codes', 'products');
            flash('اتحفظت أكواد الأصناف');
        }
        if ($act === 'test') { eta_token(true); flash('الدخول لمنظومة الضرائب نجح، البيانات صح'); }
        if ($act === 'send') {
            $n = eta_queue_pending();
            [$s, $r, $m] = eta_submit();
            $v = ($s || $r) ? 0 : eta_refresh();
            flash(($n ? "اتجهز $n إيصال جديد. " : '') . $m . ($v ? " · اتحدثت حالة $v" : ''), $r || str_contains($m, 'فشل') ? 'err' : 'ok');
        }
        if ($act === 'refresh') flash('اتحدثت حالة ' . eta_refresh() . ' إيصال');
        if ($act === 'retry') { q("UPDATE eta_receipts SET status='queued' WHERE id=? AND status IN ('error','rejected','invalid')", [(int)post('id')]); flash('هيتبعت تاني مع الدفعة الجاية'); }
    } catch (Throwable $e) { flash($e->getMessage(), 'err'); }
    redirect('eta.php' . (post('act') === 'codes' ? '#codes' : ''));
}

if (isset($_GET['json']) && ($r = q1('SELECT * FROM eta_receipts WHERE id=?', [(int)$_GET['json']]))) {
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(json_decode($r['json'], true), JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

$c = eta_cfg();
$counts = [];
foreach (qall('SELECT status, COUNT(*) n FROM eta_receipts GROUP BY status') as $r) $counts[$r['status']] = (int)$r['n'];
$startAt = preg_match('/^\d{4}-\d\d-\d\d$/', (string)$c['start']) ? $c['start'] : date('Y-m-d');
$waiting = (int)qv("SELECT COUNT(*) FROM orders WHERE status='paid' AND refund_of IS NULL AND total>0 AND COALESCE(paid_at, created_at)>=? AND id NOT IN (SELECT order_id FROM eta_receipts)", [$startAt . ' 00:00:00']);
$refunds = (int)qv("SELECT COUNT(*) FROM orders WHERE refund_of IS NOT NULL AND created_at>=?", [$startAt . ' 00:00:00']);
$noCode = (int)qv("SELECT COUNT(*) FROM products WHERE active=1 AND eta_code=''");
$list = qall('SELECT r.*, o.code ocode, o.total FROM eta_receipts r LEFT JOIN orders o ON o.id=r.order_id ORDER BY r.id DESC LIMIT 60');
layout_head('الفاتورة الإلكترونية', 'eta.php');
?>
<div class="card">
  <div class="bar-actions"><h2 class="grow" style="margin:0">الإيصال الإلكتروني (مصلحة الضرائب) <span class="badge <?= eta_ready() ? 'ok' : 'mute' ?>"><?= eta_ready() ? 'شغال' . ($c['env'] === 'prod' ? '' : ' · بيئة التجربة') : 'مش متفعل' ?></span></h2>
    <form method="post" style="display:inline"><?= csrf_field() ?><input type="hidden" name="act" value="test"><button class="btn sm">اختبار الدخول</button></form>
    <form method="post" style="display:inline"><?= csrf_field() ?><input type="hidden" name="act" value="send"><button class="btn sm primary">جهّز وابعت دلوقتي</button></form>
    <form method="post" style="display:inline"><?= csrf_field() ?><input type="hidden" name="act" value="refresh"><button class="btn sm">تحديث الحالة</button></form></div>
  <p class="help">كل فاتورة بيع مدفوعة بتتحول لإيصال إلكتروني (نوع s، إصدار 1.2) مربوط بالإيصال اللي قبله من نفس الجهاز، وبتتبعت تلقائي كل 5 دقايق وقت شغل الكاشير. محتاج تسجيل المحل كـ B2C على بوابة الضرائب، وتعريف جهاز الكاشير (POS) هناك عشان تاخد Client ID وSecret والرقم التسلسلي والـ Pre-shared key، وكود EGS لكل صنف.
  ابدأ ببيئة التجربة (Pre-production) لحد ما الإيصالات تطلع «مقبول»، بعدها حوّل للإنتاج.</p>
  <div class="row small" style="gap:18px">
    <div>فواتير مستنية تتجهز: <b><?= $waiting ?></b></div>
    <?php foreach ($stMap as $k => [$l, $cl]) if (!empty($counts[$k])) echo '<div>' . e($l) . ': <b>' . $counts[$k] . '</b></div>'; ?>
    <?php if ($noCode): ?><div><span class="badge warn"><?= $noCode ?> صنف من غير كود EGS</span></div><?php endif; ?>
    <?php if ($refunds): ?><div class="muted">المرتجعات (<?= $refunds ?>) لسه بتتسجل يدوي على البوابة</div><?php endif; ?>
  </div>
</div>

<form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="cfg">
  <h3>بيانات الربط</h3>
  <div class="grid2">
    <div><label>التشغيل</label><label class="chk"><input type="checkbox" name="on" value="1"<?= $c['on'] ? ' checked' : '' ?>> ابعت الإيصالات تلقائي</label></div>
    <div><label>البيئة</label><select name="env"><?= sel(['preprod' => 'تجربة (Pre-production)', 'prod' => 'إنتاج (حقيقي)'], $c['env']) ?></select></div>
    <div><label>Client ID</label><input name="client_id" dir="ltr" value="<?= e($c['client_id']) ?>"></div>
    <div><label>Client Secret <?= $c['client_secret'] !== '' ? '(محفوظ)' : '' ?></label><input name="client_secret" type="password" dir="ltr" autocomplete="off" placeholder="<?= $c['client_secret'] !== '' ? '••••••••' : '' ?>"></div>
    <div><label>الرقم التسلسلي لجهاز الكاشير (POS Serial)</label><input name="pos_serial" dir="ltr" value="<?= e($c['pos_serial']) ?>"></div>
    <div><label>Pre-shared key <?= $c['psk'] !== '' ? '(محفوظ)' : '' ?></label><input name="psk" type="password" dir="ltr" autocomplete="off" placeholder="<?= $c['psk'] !== '' ? '••••••••' : '' ?>"></div>
    <div><label>نظام تشغيل الجهاز (POS OS version)</label><input name="pos_os" dir="ltr" value="<?= e($c['pos_os']) ?>"></div>
    <div><label>موديل الجهاز (اختياري)</label><input name="pos_model" dir="ltr" value="<?= e($c['pos_model']) ?>"></div>
    <div><label>رقم التسجيل الضريبي (RIN)</label><input name="rin" dir="ltr" value="<?= e($c['rin']) ?>"></div>
    <div><label>الاسم التجاري</label><input name="trade_name" dir="auto" value="<?= e($c['trade_name']) ?>"></div>
    <div><label>كود الفرع (زي البوابة، الرئيسي غالبًا 0)</label><input name="branch_code" dir="ltr" value="<?= e($c['branch_code']) ?>"></div>
    <div><label>كود النشاط</label><input name="activity" dir="ltr" value="<?= e($c['activity']) ?>" placeholder="مثال 4721"></div>
    <div><label>المحافظة</label><input name="governate" dir="auto" value="<?= e($c['governate']) ?>"></div>
    <div><label>المدينة / المنطقة</label><input name="city" dir="auto" value="<?= e($c['city']) ?>"></div>
    <div><label>الشارع</label><input name="street" dir="auto" value="<?= e($c['street']) ?>"></div>
    <div><label>رقم المبنى</label><input name="building" dir="auto" value="<?= e($c['building']) ?>"></div>
    <div><label>ضريبة القيمة المضافة</label><label class="chk"><input type="checkbox" name="vat_on" value="1"<?= $c['vat_on'] ? ' checked' : '' ?>> الأصناف عليها ضريبة</label><label class="chk"><input type="checkbox" name="incl" value="1"<?= $c['incl'] ? ' checked' : '' ?>> الأسعار شاملة الضريبة</label></div>
    <div><label>النسبة % / الكود الفرعي</label><div class="row"><input name="vat_rate" inputmode="decimal" value="<?= e((string)$c['vat_rate']) ?>" style="max-width:90px"><input name="vat_sub" dir="ltr" value="<?= e($c['vat_sub']) ?>" style="max-width:110px"></div></div>
    <div><label>نوع كود الأصناف</label><select name="item_type"><?= sel(['EGS' => 'EGS (كود داخلي مسجل على البوابة)', 'GS1' => 'GS1'], $c['item_type']) ?></select></div>
    <div><label>كود الوحدة: كيلو / قطعة</label><div class="row"><input name="unit_kg" dir="ltr" value="<?= e($c['unit_kg']) ?>" style="max-width:90px"><input name="unit_pc" dir="ltr" value="<?= e($c['unit_pc']) ?>" style="max-width:90px"></div></div>
    <div><label>كود EGS افتراضي (للأصناف اللي ملهاش كود)</label><input name="default_code" dir="ltr" value="<?= e($c['default_code']) ?>" placeholder="EG-RIN-xxxx"></div>
    <div><label>كود EGS لرسوم التوصيل</label><input name="delivery_code" dir="ltr" value="<?= e($c['delivery_code']) ?>"></div>
    <div><label>ابدأ من فواتير يوم</label><input type="date" name="start" value="<?= e($startAt) ?>"></div>
  </div>
  <div class="bar-actions" style="margin-top:14px"><button class="btn primary">حفظ</button></div>
</form>

<form method="post" class="card" id="codes"><?= csrf_field() ?><input type="hidden" name="act" value="codes">
  <h3>أكواد الأصناف على منظومة الضرائب</h3>
  <p class="help">كل صنف لازم يكون له كود EGS متسجل ومتوافق عليه في بوابة الضرائب (مثال EG-<?= e($c['rin'] ?: 'RIN') ?>-COF01).</p>
  <table class="t"><tr><th>الصنف</th><th>كود EGS</th></tr>
  <?php foreach (qall('SELECT id, name_ar, eta_code FROM products WHERE active=1 ORDER BY name_ar') as $p): ?>
    <tr><td><?= e($p['name_ar']) ?></td><td><input name="code[<?= $p['id'] ?>]" dir="ltr" value="<?= e($p['eta_code']) ?>" style="max-width:260px"></td></tr>
  <?php endforeach; ?></table>
  <div class="bar-actions" style="margin-top:14px"><button class="btn primary">حفظ الأكواد</button></div>
</form>

<div class="card"><h3>آخر الإيصالات</h3>
  <?php if (!$list): ?><p class="muted">لسه مفيش إيصالات اتجهزت.</p><?php else: ?>
  <table class="t"><tr><th>الفاتورة</th><th>رقم الإيصال</th><th class="n">القيمة</th><th>الحالة</th><th>UUID</th><th></th></tr>
  <?php foreach ($list as $r): [$l, $cl] = $stMap[$r['status']] ?? [$r['status'], '']; ?>
    <tr><td><a href="orders.php?id=<?= (int)$r['order_id'] ?>"><?= e($r['ocode'] ?? '') ?></a></td><td dir="ltr"><?= e($r['receipt_number']) ?></td><td class="n"><?= money((int)$r['total']) ?></td>
      <td><span class="badge <?= $cl ?>" title="<?= e((string)$r['error']) ?>"><?= e($l) ?></span><?= $r['error'] ? '<div class="muted small" style="max-width:340px;overflow-wrap:anywhere">' . e(mb_substr((string)$r['error'], 0, 180)) . '</div>' : '' ?></td>
      <td dir="ltr" class="small muted"><?= e(substr($r['uuid'], 0, 16)) ?>…</td>
      <td><a class="btn sm" target="_blank" href="?json=<?= $r['id'] ?>">JSON</a><?php if (in_array($r['status'], ['error', 'rejected', 'invalid'], true)): ?> <form method="post" style="display:inline"><?= csrf_field() ?><input type="hidden" name="act" value="retry"><input type="hidden" name="id" value="<?= $r['id'] ?>"><button class="btn sm">إعادة</button></form><?php endif; ?></td></tr>
  <?php endforeach; ?></table><?php endif; ?>
</div>
<?php layout_foot();
