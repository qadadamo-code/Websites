<?php
// Delivery & ordering partners: dispatch board with live driver map, partner contracts, drivers, zones, settlements, history.
declare(strict_types=1);
require_once __DIR__ . '/_init.php';
$u = require_perm('delivery.manage');
$tab = $_GET['tab'] ?? 'board';
$cashAcc = cash_accounts();
$dlvBadge = ['new' => 'new', 'assigned' => 'info', 'picked' => 'warn', 'delivered' => 'ok', 'failed' => 'err', 'returned' => 'mute', 'cancelled' => 'mute'];
$dbadge = fn(?string $s) => '<span class="badge ' . ($dlvBadge[$s ?: 'new'] ?? '') . '">' . e(KJ_DLV_STATUS[$s ?: 'new'] ?? $s) . '</span>';

// Live data for the map (drivers + open orders), polled by the board.
if (isset($_GET['live'])) {
    $ds = [];
    foreach (drivers() as $d) {
        $busy = (int)qv("SELECT COUNT(*) FROM orders WHERE driver_id=? AND dlv_status IN ('assigned','picked')", [$d['id']]);
        $ds[] = ['id' => (int)$d['id'], 'name' => $d['name'], 'phone' => $d['phone'], 'on' => (int)$d['driver_on'], 'busy' => $busy,
            'lat' => $d['last_lat'] !== null ? (float)$d['last_lat'] : null, 'lng' => $d['last_lng'] !== null ? (float)$d['last_lng'] : null, 'seen' => $d['last_seen'],
            'fresh' => $d['last_seen'] && strtotime($d['last_seen']) > time() - 300];
    }
    $os = [];
    foreach (dlv_board() as $o) if ($o['lat'] && in_array($o['dlv_status'] ?: 'new', ['new', 'assigned', 'picked', 'failed'], true))
        $os[] = ['id' => (int)$o['id'], 'code' => $o['code'], 'lat' => (float)$o['lat'], 'lng' => (float)$o['lng'], 'st' => $o['dlv_status'] ?: 'new', 'driver' => $o['driver_name']];
    json_out(['ok' => true, 'drivers' => $ds, 'orders' => $os, 'at' => now()]);
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $act = $_POST['act'] ?? '';
    try {
        db()->beginTransaction();
        switch ($act) {
            case 'partner': $pid = partner_save($_POST, (int)($_POST['id'] ?? 0)); flash('اتحفظت الشركة وحسابها الجاري'); break;
            case 'zone': {
                $id = (int)($_POST['id'] ?? 0);
                $row = ['name' => trim((string)$_POST['name']), 'fee' => to_cents($_POST['fee'] ?? 0), 'driver_fee' => to_cents($_POST['driver_fee'] ?? 0), 'courier_fee' => to_cents($_POST['courier_fee'] ?? 0),
                    'min_order' => to_cents($_POST['min_order'] ?? 0), 'eta_min' => max(0, (int)($_POST['eta_min'] ?? 45)), 'sort' => (int)($_POST['sort'] ?? 0), 'active' => !empty($_POST['active']) ? 1 : 0];
                if ($row['name'] === '') throw new RuntimeException('اكتب اسم المنطقة');
                if ($id) update('delivery_zones', $id, $row); else $id = insert('delivery_zones', $row);
                audit('delivery.zone', 'zone', $id);
                flash('اتحفظت المنطقة');
                break;
            }
            case 'assign': {
                $who = (string)($_POST['who'] ?? '');
                dlv_assign((int)$_POST['id'], str_starts_with($who, 'd') ? (int)substr($who, 1) : null, str_starts_with($who, 'c') ? (int)substr($who, 1) : null, (int)($_POST['zone_id'] ?? 0) ?: null);
                flash('اتعيّن الطلب');
                break;
            }
            case 'status': dlv_set((int)$_POST['id'], (string)$_POST['st'], ['note' => trim((string)($_POST['note'] ?? '')) . ' · ' . $u['name']]); flash('اتحدثت حالة التوصيل'); break;
            case 'token': driver_token((int)$_POST['emp'], true); flash('اتعمل لينك جديد والقديم وقف'); break;
            case 'settle_p': settle_partner((int)$_POST['partner_id'], to_cents($_POST['amount'] ?? 0), ($_POST['dir'] ?? 'in') === 'out' ? 'out' : 'in', (int)$_POST['account_id'], trim((string)($_POST['note'] ?? ''))); flash('اتسجلت التسوية في الحسابات'); break;
            case 'settle_d': settle_driver((int)$_POST['emp'], to_cents($_POST['amount'] ?? 0), (int)$_POST['account_id'], trim((string)($_POST['note'] ?? ''))); flash('اتسجل التوريد في الحسابات'); break;
            case 'settings': {
                set_setting('delivery', ['show_driver' => !empty($_POST['show_driver']), 'show_driver_phone' => !empty($_POST['show_driver_phone']), 'ping_sec' => max(10, min(120, (int)($_POST['ping_sec'] ?? 20)))]);
                flash('اتحفظت الإعدادات');
                break;
            }
        }
        db()->commit();
    } catch (Throwable $e) {
        if (db()->inTransaction()) db()->rollBack();
        flash($e->getMessage(), 'err');
    }
    redirect('delivery.php?tab=' . urlencode($tab) . (isset($_POST['back']) ? '&' . preg_replace('/[^a-z0-9=&_-]/i', '', (string)$_POST['back']) : ''));
}

$partnersAll = partners(false);
$couriers = array_filter($partnersAll, fn($p) => $p['kind'] !== 'orders' && (int)$p['active']);
$drv = drivers();
$zs = zones();
$cfg = setting('delivery', []) ?: [];
layout_head('التوصيل وشركات الطلبات', 'delivery.php');
$tabs = ['board' => 'لوحة التوصيل', 'partners' => 'شركات الطلبات والتوصيل', 'drivers' => 'السائقين', 'zones' => 'مناطق التوصيل', 'settle' => 'التسويات', 'history' => 'السجل والتقارير'];
?>
<div class="tabs-nav"><?php foreach ($tabs as $k => $l) echo '<a href="?tab=' . $k . '" class="' . ($tab === $k ? 'on' : '') . '">' . $l . '</a>'; ?></div>

<?php if ($tab === 'board'):
    $rows = dlv_board();
    $open = array_filter($rows, fn($o) => in_array($o['dlv_status'] ?: 'new', ['new', 'assigned', 'picked', 'failed'], true));
    $done = array_filter($rows, fn($o) => !in_array($o['dlv_status'] ?: 'new', ['new', 'assigned', 'picked', 'failed'], true));
    $cnt = fn($s) => count(array_filter($rows, fn($o) => ($o['dlv_status'] ?: 'new') === $s)); ?>
<div class="kpis"><div class="kpi"><small>مستني مندوب</small><b><?= $cnt('new') ?></b></div><div class="kpi olive"><small>اتعيّن</small><b><?= $cnt('assigned') ?></b></div>
  <div class="kpi brown"><small>مع المندوب دلوقتي</small><b><?= $cnt('picked') ?></b></div><div class="kpi"><small>اتسلّم النهارده</small><b><?= $cnt('delivered') ?></b></div>
  <div class="kpi olive"><small>سائقين شغالين</small><b><?= count(array_filter($drv, fn($d) => (int)$d['driver_on'])) ?> / <?= count($drv) ?></b></div></div>
<?php if (!$drv && !$couriers): ?><div class="card"><b>لسه مفيش سائقين ولا شركات توصيل.</b><p class="help" style="margin:6px 0 0">سجّل السائق كموظف من «الموظفين والرواتب» وعلّم «سائق توصيل»، أو ضيف شركة توصيل من تبويب «شركات الطلبات والتوصيل». بعدها الطلبات اللي عليها توصيل (من الكاشير أو الموقع أو التطبيقات) بتتوزع من هنا.</p></div><?php endif; ?>
<div class="grid2" style="align-items:start">
<div>
<?php if (!$open): ?><div class="card empty"><p class="muted">مفيش طلبات توصيل مفتوحة دلوقتي.</p></div><?php endif; ?>
<?php foreach ($open as $o): $st = $o['dlv_status'] ?: 'new'; ?>
<div class="card dlv" id="o<?= $o['id'] ?>">
  <div class="bar-actions" style="margin:0 0 8px"><h3 style="margin:0"><a href="orders.php?id=<?= $o['id'] ?>"><?= e($o['code']) ?></a></h3><?= $dbadge($st) ?>
    <?php if ($o['partner_name']): ?><span class="badge info"><?= e($o['partner_name']) ?><?= $o['ext_ref'] ? ' · ' . e($o['ext_ref']) : '' ?></span><?php elseif ($o['channel'] && $o['channel'] !== 'store'): ?><span class="badge"><?= e(KJ_CHANNELS[$o['channel']] ?? $o['channel']) ?></span><?php endif; ?>
    <span class="grow"></span><b><?= money((int)$o['total']) ?></b></div>
  <div class="small"><b><?= e((string)$o['customer_name']) ?></b> <?php if ($o['customer_phone']): ?>· <a dir="ltr" href="tel:<?= e($o['customer_phone']) ?>"><?= e($o['customer_phone']) ?></a><?php endif; ?><br>
    <?= e((string)$o['address']) ?: '<span class="muted">مفيش عنوان مكتوب</span>' ?><?php if ($o['lat']): ?> · <a target="_blank" href="<?= e(map_link((float)$o['lat'], (float)$o['lng'])) ?>">الخريطة</a><?php endif; ?><br>
    <?php if ($o['status'] === 'paid'): ?>الدفع: <?= (int)$o['cod'] ? '<b>يحصّل ' . money((int)$o['cod']) . ' من العميل</b>' : 'مدفوع' ?><?php else: ?><b>يحصّل <?= money((int)$o['total']) ?> عند التسليم</b> <?= badge($o['status']) ?><?php endif; ?>
    <?php if ($o['driver_name'] || $o['courier_name']): ?><br>المندوب: <b><?= e($o['driver_name'] ?: $o['courier_name']) ?></b><?= $o['zone_name'] ? ' · ' . e($o['zone_name']) : '' ?><?php endif; ?></div>
  <form method="post" class="row" style="margin-top:10px;align-items:flex-end"><?= csrf_field() ?><input type="hidden" name="act" value="assign"><input type="hidden" name="id" value="<?= $o['id'] ?>">
    <div><label>المندوب</label><select name="who"><option value="">— بدون —</option>
      <?php if ($drv): ?><optgroup label="السائقين"><?php foreach ($drv as $d) echo '<option value="d' . $d['id'] . '"' . ((int)$o['driver_id'] === (int)$d['id'] ? ' selected' : '') . '>' . e($d['name']) . ((int)$d['driver_on'] ? ' · شغال' : '') . '</option>'; ?></optgroup><?php endif; ?>
      <?php if ($couriers): ?><optgroup label="شركات التوصيل"><?php foreach ($couriers as $c) echo '<option value="c' . $c['id'] . '"' . ((int)$o['courier_id'] === (int)$c['id'] ? ' selected' : '') . '>' . e($c['name']) . '</option>'; ?></optgroup><?php endif; ?></select></div>
    <?php if ($zs): ?><div><label>المنطقة</label><select name="zone_id"><option value="">—</option><?= sel(array_column($zs, 'name', 'id'), $o['zone_id']) ?></select></div><?php endif; ?>
    <div style="flex:0"><button class="btn sm primary"><?= $st === 'new' ? 'تعيين' : 'تغيير' ?></button></div></form>
  <div class="bar-actions" style="margin:10px 0 0">
    <?php foreach (['picked' => 'خرج مع المندوب', 'delivered' => 'اتسلّم للعميل', 'failed' => 'ماتسلمش', 'returned' => 'رجع المحل'] as $k => $l):
        if ($k === $st || ($k === 'picked' && $st === 'new') || ($k === 'returned' && $st !== 'failed') || ($k === 'delivered' && $st === 'new')) continue; ?>
    <form method="post" <?= $k === 'delivered' ? 'onsubmit="return confirm(\'تأكيد التسليم وتسجيل التحصيل؟\')"' : '' ?>><?= csrf_field() ?><input type="hidden" name="act" value="status"><input type="hidden" name="id" value="<?= $o['id'] ?>"><input type="hidden" name="st" value="<?= $k ?>"><button class="btn sm<?= $k === 'delivered' ? ' primary' : '' ?>"><?= $l ?></button></form>
    <?php endforeach; ?></div>
</div>
<?php endforeach; ?>
<?php if ($done): ?><div class="card"><h3>اتقفلت النهارده</h3><table class="t"><tr><th>الطلب</th><th>المندوب</th><th>الحالة</th><th>الوقت</th><th>المبلغ</th></tr>
<?php foreach ($done as $o): ?><tr><td><a href="orders.php?id=<?= $o['id'] ?>"><?= e($o['code']) ?></a></td><td><?= e((string)($o['driver_name'] ?: $o['courier_name'])) ?></td><td><?= $dbadge($o['dlv_status']) ?></td><td class="small"><?= e(substr((string)$o['delivered_at'], 11, 5)) ?></td><td class="n"><?= money((int)$o['total']) ?></td></tr><?php endforeach; ?></table></div><?php endif; ?>
</div>
<div class="card" style="position:sticky;top:12px"><div class="bar-actions" style="margin:0 0 8px"><h3 style="margin:0"><?= KJ_LIVE_TRACKING ? 'مكان السائقين' : 'السائقين' ?></h3><span class="grow"></span><span class="small muted" id="liveAt"></span></div>
<?php if (KJ_LIVE_TRACKING): ?>  <div id="map" style="height:460px;border-radius:12px;border:1px solid var(--line)"></div><?php endif; ?>
  <div id="drvList" class="small" style="margin-top:10px"></div>
<?php if (KJ_LIVE_TRACKING): ?>  <p class="help">السائق بيفتح لينك الموبايل بتاعه ويدوس «ابدأ الشغل»، ومكانه بيتحدث كل <?= (int)($cfg['ping_sec'] ?? 20) ?> ثانية طول ما الصفحة مفتوحة. الطلبات اللي فيها موقع على الخريطة بتظهر كنقطة عسلي.</p><?php else: ?>  <p class="help">السائق بيفتح لينك الموبايل بتاعه ويدوس «ابدأ الشغل»، ويغيّر حالة كل طلب من هناك.</p><?php endif; ?></div>
</div>
<?php if (KJ_LIVE_TRACKING): ?><link rel="stylesheet" href="../assets/vendor/leaflet/leaflet.css"><script src="../assets/vendor/leaflet/leaflet.js"></script><?php endif; ?>
<script>
(function () {
  var map = null, layer = null, first = true, LIVE = <?= KJ_LIVE_TRACKING ? 'true' : 'false' ?>;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function draw(j) {
    document.getElementById('liveAt').textContent = 'آخر تحديث ' + j.at.slice(11, 16);
    document.getElementById('drvList').innerHTML = j.drivers.map(function (d) {
      return '<div style="display:flex;gap:8px;align-items:center;padding:4px 0"><span class="badge ' + (d.on ? (d.fresh || !LIVE ? 'ok' : 'warn') : 'mute') + '">' + (d.on ? (d.fresh || !LIVE ? 'شغال' : 'مفيش إشارة') : 'واقف') + '</span><b>' + esc(d.name) + '</b><span class="muted">' + (d.busy ? d.busy + ' طلب' : 'فاضي') + (d.seen ? ' · آخر ظهور ' + esc(d.seen.slice(11, 16)) : '') + '</span></div>';
    }).join('') || '<span class="muted">مفيش سائقين متسجلين</span>';
    if (!window.L) return;
    if (!map) { map = L.map('map').setView([30.0444, 31.2357], 11); L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map); layer = L.layerGroup().addTo(map); }
    layer.clearLayers(); var pts = [];
    j.drivers.forEach(function (d) { if (d.lat == null) return; pts.push([d.lat, d.lng]);
      L.circleMarker([d.lat, d.lng], { radius: 10, color: '#2B1D16', weight: 2, fillColor: d.fresh ? '#6E7B4F' : '#999', fillOpacity: .9 }).addTo(layer).bindTooltip(esc(d.name) + (d.seen ? ' · ' + d.seen.slice(11, 16) : ''), { permanent: true, direction: 'top', offset: [0, -8] }); });
    j.orders.forEach(function (o) { pts.push([o.lat, o.lng]);
      L.circleMarker([o.lat, o.lng], { radius: 7, color: '#2B1D16', weight: 1, fillColor: '#C8892E', fillOpacity: .95 }).addTo(layer).bindTooltip(esc(o.code) + (o.driver ? ' · ' + esc(o.driver) : '')); });
    if (first && pts.length) { map.fitBounds(pts, { padding: [30, 30], maxZoom: 15 }); first = false; }
  }
  function load() { fetch('delivery.php?live=1', { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(draw).catch(function () { }); }
  load(); setInterval(load, 15000);
  setTimeout(function () { if (!document.querySelector('form :focus')) location.reload(); }, 60000);
})();
</script>

<?php elseif ($tab === 'partners'):
    $edit = isset($_GET['id']) ? (partner((int)$_GET['id']) ?: []) : null; ?>
<?php if ($edit !== null): ?>
<form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="partner"><input type="hidden" name="id" value="<?= (int)($edit['id'] ?? 0) ?>">
  <h3><?= $edit ? 'تعديل ' . e($edit['name']) : 'شركة جديدة' ?></h3>
  <div class="row"><div><label>اسم الشركة / التطبيق</label><input name="name" required value="<?= e($edit['name'] ?? '') ?>" placeholder="مثلاً: طلبات، مرسول، بوسطة"></div>
    <div><label>نوع التعاقد</label><select name="kind"><?= sel(KJ_PARTNER_KINDS, $edit['kind'] ?? 'orders') ?></select></div>
    <div><label>كود المحل عندهم</label><input name="store_ref" value="<?= e($edit['store_ref'] ?? '') ?>" dir="ltr"></div></div>
  <div class="row" style="margin-top:10px"><div><label>المسؤول</label><input name="contact" value="<?= e($edit['contact'] ?? '') ?>"></div><div><label>الموبايل</label><input name="phone" inputmode="tel" value="<?= e($edit['phone'] ?? '') ?>" dir="ltr"></div><div><label>الإيميل</label><input name="email" type="email" value="<?= e($edit['email'] ?? '') ?>" dir="ltr"></div></div>
  <div class="row" style="margin-top:10px"><div><label>رقم العقد</label><input name="contract_no" value="<?= e($edit['contract_no'] ?? '') ?>"></div><div><label>بداية العقد</label><input type="date" name="contract_from" value="<?= e((string)($edit['contract_from'] ?? '')) ?>"></div><div><label>نهاية العقد</label><input type="date" name="contract_to" value="<?= e((string)($edit['contract_to'] ?? '')) ?>"></div></div>
  <div class="row" style="margin-top:10px"><div><label>العمولة % من الطلب</label><input name="commission_pct" inputmode="decimal" value="<?= e((string)($edit['commission_pct'] ?? 0)) ?>"></div>
    <div><label>مبلغ ثابت على كل طلب (ج.م)</label><input name="fee_per_order" inputmode="decimal" value="<?= isset($edit['fee_per_order']) ? (int)$edit['fee_per_order'] / 100 : 0 ?>"></div>
    <div><label>التسوية كل (يوم)</label><input name="settle_days" inputmode="numeric" value="<?= (int)($edit['settle_days'] ?? 7) ?>"></div></div>
  <p class="help">تطبيقات الطلبات: العمولة % + المبلغ الثابت بيتخصموا تلقائياً من كل طلب جاي منهم. شركة التوصيل فقط: المبلغ الثابت = رسوم التوصيلة (أو رسوم المنطقة لو محددة في «مناطق التوصيل»).</p>
  <label class="chk"><input type="checkbox" name="collects_cash" value="1"<?= !empty($edit['collects_cash']) ? ' checked' : '' ?>> المندوب بتاعهم بيحصّل الكاش من العميل ويورّده لنا في التسوية</label>
  <label>ملاحظات وشروط العقد</label><textarea name="note" rows="3"><?= e($edit['note'] ?? '') ?></textarea>
  <label class="chk"><input type="checkbox" name="active" value="1"<?= ($edit['active'] ?? 1) ? ' checked' : '' ?>> التعاقد شغال</label>
  <div class="bar-actions" style="margin-top:14px"><a class="btn" href="?tab=partners">رجوع</a><button class="btn primary">حفظ</button></div></form>
<?php else: ?>
<div class="bar-actions"><a class="btn primary" href="?tab=partners&id=0">+ شركة جديدة</a></div>
<div class="card"><table class="t"><tr><th>الشركة</th><th>النوع</th><th>العقد</th><th>العمولة</th><th>طلبات الشهر</th><th>الرصيد</th><th></th></tr>
<?php foreach ($partnersAll as $p): $bal = partner_balance((int)$p['id']); $n = (int)qv('SELECT COUNT(*) FROM orders WHERE (partner_id=? OR courier_id=?) AND created_at>=?', [$p['id'], $p['id'], date('Y-m-01') . ' 00:00:00']);
    $exp = $p['contract_to'] && $p['contract_to'] < today(); ?>
<tr style="<?= (int)$p['active'] ? '' : 'opacity:.5' ?>"><td><b><?= e($p['name']) ?></b><div class="small muted"><?= e((string)$p['contact']) ?> <span dir="ltr"><?= e((string)$p['phone']) ?></span></div></td><td class="small"><?= e(KJ_PARTNER_KINDS[$p['kind']] ?? $p['kind']) ?></td>
  <td class="small"><?= e((string)$p['contract_no']) ?><?= $p['contract_to'] ? '<br>لحد ' . e($p['contract_to']) : '' ?><?= $exp ? ' <span class="badge err">منتهي</span>' : '' ?></td>
  <td class="small"><?= (float)$p['commission_pct'] ?>%<?= (int)$p['fee_per_order'] ? ' + ' . money((int)$p['fee_per_order']) : '' ?></td><td class="n"><?= $n ?></td>
  <td class="n <?= $bal < 0 ? 'neg' : '' ?>"><?= money(abs($bal)) ?><div class="small muted"><?= $bal > 0 ? 'ليك عندهم' : ($bal < 0 ? 'ليهم عندك' : 'متسوّي') ?></div></td>
  <td><a class="btn sm" href="?tab=partners&id=<?= $p['id'] ?>">تعديل</a> <a class="btn sm" href="?tab=settle&p=<?= $p['id'] ?>">تسوية</a></td></tr><?php endforeach; ?>
<?php if (!$partnersAll): ?><tr><td colspan="7" class="muted">لسه مفيش شركات. ضيف أول تعاقد (تطبيق طلبات، تطبيق طلبات وتوصيل، أو شركة توصيل) وهيتعمله حساب جاري في الحسابات لوحده.</td></tr><?php endif; ?></table></div>
<?php endif; ?>

<?php elseif ($tab === 'drivers'):
    $m = date('Y-m'); ?>
<div class="bar-actions"><a class="btn primary" href="hr.php?tab=emps&id=0&driver=1">+ سجّل سائق (موظف)</a></div>
<div class="card"><table class="t"><tr><th>السائق</th><th>المركبة</th><th>الحالة</th><th>معاه كاش</th><th>توصيلات الشهر</th><th>لينك الموبايل</th><th></th></tr>
<?php foreach (drivers(false) as $d): $mm = driver_month((int)$d['id'], $m); $cash = driver_cash((int)$d['id']); $link = driver_link((int)$d['id']); $licExp = $d['license_exp'] && $d['license_exp'] < today(); ?>
<tr style="<?= (int)$d['active'] ? '' : 'opacity:.5' ?>"><td><b><?= e($d['name']) ?></b><div class="small muted" dir="ltr" style="text-align:right"><?= e((string)$d['phone']) ?></div></td>
  <td class="small"><?= e((string)$d['vehicle']) ?> <?= e((string)$d['plate']) ?><?= $d['license_no'] ? '<br>رخصة ' . e($d['license_no']) : '' ?><?= $licExp ? ' <span class="badge err">الرخصة منتهية</span>' : '' ?></td>
  <td><?= (int)$d['driver_on'] ? '<span class="badge ok">شغال</span>' : '<span class="badge mute">واقف</span>' ?><div class="small muted"><?= $d['last_seen'] ? 'آخر ظهور ' . e(substr($d['last_seen'], 5, 11)) : 'لسه مافتحش اللينك' ?></div></td>
  <td class="n"><?= $cash ? '<b>' . money($cash) . '</b>' : '—' ?></td><td class="n"><?= $mm['n'] ?><div class="small muted"><?= money($mm['fee']) ?> عمولة</div></td>
  <td style="min-width:220px"><input readonly value="<?= e($link) ?>" dir="ltr" onclick="this.select()" style="font-size:12px"><div class="small"><?php if ($d['phone']): ?><a target="_blank" href="https://wa.me/2<?= e(ltrim(preg_replace('/\D/', '', (string)$d['phone']), '0')) ?>?text=<?= rawurlencode('لينك التوصيل بتاعك في كاچو و بن، افتحه من الموبايل وسيبه مفتوح وانت شغال: ' . $link) ?>">ابعته واتساب</a> · <?php endif; ?>
    <form method="post" style="display:inline" onsubmit="return confirm('اللينك القديم هيوقف. متأكد؟')"><?= csrf_field() ?><input type="hidden" name="act" value="token"><input type="hidden" name="emp" value="<?= $d['id'] ?>"><button class="btn sm" style="padding:0 8px">لينك جديد</button></form></div></td>
  <td><a class="btn sm" href="hr.php?tab=emps&id=<?= $d['id'] ?>">بياناته</a> <?php if ($cash): ?><a class="btn sm" href="?tab=settle&d=<?= $d['id'] ?>">توريد</a><?php endif; ?></td></tr><?php endforeach; ?>
<?php if (!drivers(false)): ?><tr><td colspan="7" class="muted">لسه مفيش سائقين. السائق بيتسجل كموظف عادي (مرتب، حضور، سلف) وتعلّم عليه «سائق توصيل»، وعمولة التوصيلات بتنزل في مرتبه لوحدها.</td></tr><?php endif; ?></table></div>
<form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="settings"><h3>إعدادات التتبع</h3>
  <?php if (KJ_LIVE_TRACKING): ?><div class="row"><div><label>تحديث مكان السائق كل (ثانية)</label><input name="ping_sec" inputmode="numeric" value="<?= (int)($cfg['ping_sec'] ?? 20) ?>"></div></div><?php else: ?><input type="hidden" name="ping_sec" value="<?= (int)($cfg['ping_sec'] ?? 20) ?>"><?php endif; ?>
  <label class="chk"><input type="checkbox" name="show_driver" value="1"<?= ($cfg['show_driver'] ?? true) ? ' checked' : '' ?>> العميل يشوف اسم المندوب<?= KJ_LIVE_TRACKING ? ' ومكانه' : '' ?> في صفحة تتبع الطلب على الموقع وهو في الطريق</label>
  <label class="chk"><input type="checkbox" name="show_driver_phone" value="1"<?= !empty($cfg['show_driver_phone']) ? ' checked' : '' ?>> ويشوف رقم المندوب كمان</label>
  <div class="bar-actions" style="margin-top:12px"><button class="btn primary">حفظ</button></div></form>

<?php elseif ($tab === 'zones'):
    $edit = isset($_GET['id']) ? (q1('SELECT * FROM delivery_zones WHERE id=?', [(int)$_GET['id']]) ?: []) : []; ?>
<div class="grid2" style="align-items:start">
<form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="zone"><input type="hidden" name="id" value="<?= (int)($edit['id'] ?? 0) ?>">
  <h3><?= $edit ? 'تعديل ' . e($edit['name']) : 'منطقة جديدة' ?></h3>
  <label>اسم المنطقة</label><input name="name" required value="<?= e($edit['name'] ?? '') ?>" placeholder="مثلاً: مدينة نصر">
  <div class="row"><div><label>رسوم التوصيل على العميل</label><input name="fee" inputmode="decimal" value="<?= isset($edit['fee']) ? (int)$edit['fee'] / 100 : '' ?>"></div><div><label>أقل طلب</label><input name="min_order" inputmode="decimal" value="<?= isset($edit['min_order']) ? (int)$edit['min_order'] / 100 : '' ?>"></div></div>
  <div class="row"><div><label>عمولة السائق على التوصيلة</label><input name="driver_fee" inputmode="decimal" value="<?= isset($edit['driver_fee']) ? (int)$edit['driver_fee'] / 100 : '' ?>"></div><div><label>رسوم شركة التوصيل</label><input name="courier_fee" inputmode="decimal" value="<?= isset($edit['courier_fee']) ? (int)$edit['courier_fee'] / 100 : '' ?>"></div></div>
  <div class="row"><div><label>الوقت المتوقع (دقيقة)</label><input name="eta_min" inputmode="numeric" value="<?= (int)($edit['eta_min'] ?? 45) ?>"></div><div><label>الترتيب</label><input name="sort" inputmode="numeric" value="<?= (int)($edit['sort'] ?? 0) ?>"></div></div>
  <label class="chk"><input type="checkbox" name="active" value="1"<?= ($edit['active'] ?? 1) ? ' checked' : '' ?>> شغالة</label>
  <p class="help">عمولة السائق هنا بتتطبق لو السائق نفسه مالوش عمولة ثابتة في بياناته.</p>
  <div class="bar-actions" style="margin-top:12px"><?php if ($edit): ?><a class="btn" href="?tab=zones">جديدة</a><?php endif; ?><button class="btn primary">حفظ</button></div></form>
<div class="card"><table class="t"><tr><th>المنطقة</th><th>على العميل</th><th>السائق</th><th>الشركة</th><th>وقت</th><th></th></tr>
<?php foreach (zones(false) as $z): ?><tr style="<?= (int)$z['active'] ? '' : 'opacity:.5' ?>"><td><b><?= e($z['name']) ?></b><?= (int)$z['min_order'] ? '<div class="small muted">أقل طلب ' . money((int)$z['min_order']) . '</div>' : '' ?></td><td class="n"><?= money((int)$z['fee']) ?></td><td class="n"><?= money((int)$z['driver_fee']) ?></td><td class="n"><?= money((int)$z['courier_fee']) ?></td><td class="n"><?= (int)$z['eta_min'] ?> د</td><td><a class="btn sm" href="?tab=zones&id=<?= $z['id'] ?>">تعديل</a></td></tr><?php endforeach; ?>
<?php if (!zones(false)): ?><tr><td colspan="6" class="muted">لسه مفيش مناطق.</td></tr><?php endif; ?></table></div>
</div>

<?php elseif ($tab === 'settle'):
    $rows = qall("SELECT s.*, a.name acc, CASE s.kind WHEN 'partner' THEN (SELECT name FROM delivery_partners WHERE id=s.ref_id) ELSE (SELECT name FROM employees WHERE id=s.ref_id) END who FROM delivery_settlements s LEFT JOIN accounts a ON a.id=s.account_id ORDER BY s.id DESC LIMIT 200"); ?>
<div class="grid2" style="align-items:start">
<form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="settle_p"><h3>تسوية مع شركة</h3>
  <label>الشركة</label><select name="partner_id"><?php foreach ($partnersAll as $p) { $b = partner_balance((int)$p['id']); echo '<option value="' . $p['id'] . '"' . ((int)($_GET['p'] ?? 0) === (int)$p['id'] ? ' selected' : '') . '>' . e($p['name']) . ' · ' . ($b > 0 ? 'ليك ' . money($b) : ($b < 0 ? 'ليهم ' . money(-$b) : 'متسوّي')) . '</option>'; } ?></select>
  <div class="row"><div><label>الحركة</label><select name="dir"><option value="in">استلمنا منهم فلوس</option><option value="out">دفعنالهم فلوس</option></select></div><div><label>المبلغ (ج.م)</label><input name="amount" inputmode="decimal" required></div></div>
  <label>في / من</label><select name="account_id"><?php foreach ($cashAcc as $a) echo '<option value="' . $a['id'] . '"' . ($a['code'] === '1120' ? ' selected' : '') . '>' . e($a['name']) . '</option>'; ?></select>
  <label>ملاحظة (رقم التحويل / الفترة)</label><input name="note"><div class="bar-actions" style="margin-top:12px"><button class="btn primary"<?= $partnersAll ? '' : ' disabled' ?>>تسجيل</button></div></form>
<form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="settle_d"><h3>توريد كاش من سائق</h3>
  <label>السائق</label><select name="emp"><?php foreach (drivers(false) as $d) { $c = driver_cash((int)$d['id']); echo '<option value="' . $d['id'] . '"' . ((int)($_GET['d'] ?? 0) === (int)$d['id'] ? ' selected' : '') . '>' . e($d['name']) . ' · معاه ' . money($c) . '</option>'; } ?></select>
  <div class="row"><div><label>المبلغ (ج.م)</label><input name="amount" inputmode="decimal" required></div><div><label>اتورّد في</label><select name="account_id"><?php foreach ($cashAcc as $a) echo '<option value="' . $a['id'] . '"' . ($a['code'] === '1100' ? ' selected' : '') . '>' . e($a['name']) . '</option>'; ?></select></div></div>
  <label>ملاحظة</label><input name="note"><div class="bar-actions" style="margin-top:12px"><button class="btn primary"<?= drivers(false) ? '' : ' disabled' ?>>تسجيل التوريد</button></div></form>
</div>
<div class="card"><h3>آخر التسويات</h3><table class="t"><tr><th>التاريخ</th><th>مع</th><th>الحركة</th><th>المبلغ</th><th>الحساب</th><th>ملاحظة</th></tr>
<?php foreach ($rows as $r): ?><tr><td class="small"><?= e(substr($r['at'], 0, 16)) ?></td><td><?= e((string)$r['who']) ?></td><td class="small"><?= $r['kind'] === 'driver' ? 'توريد سائق' : ((int)$r['amount'] < 0 ? 'دفعنا للشركة' : 'استلمنا من الشركة') ?></td><td class="n"><?= money(abs((int)$r['amount'])) ?></td><td class="small"><?= e((string)$r['acc']) ?></td><td class="small"><?= e((string)$r['note']) ?></td></tr><?php endforeach; ?>
<?php if (!$rows): ?><tr><td colspan="6" class="muted">مفيش تسويات لسه</td></tr><?php endif; ?></table>
<p class="help">كل تسوية بتتسجل قيد في «المالية والحسابات»: حساب جاري لكل شركة تحت «شركات الطلبات والتوصيل»، وكاش المناديب تحت «نقدية مع المناديب (تحت التحصيل)».</p></div>

<?php elseif ($tab === 'history'):
    [$from, $to, $f, $t] = date_range();
    $rows = qall("SELECT o.*, e.name driver_name, p.name courier_name, pp.name partner_name FROM orders o LEFT JOIN employees e ON e.id=o.driver_id LEFT JOIN delivery_partners p ON p.id=o.courier_id LEFT JOIN delivery_partners pp ON pp.id=o.partner_id
        WHERE (o.fulfil='delivery' OR o.partner_id IS NOT NULL) AND o.created_at BETWEEN ? AND ? ORDER BY o.id DESC LIMIT 500", [$f, $t]);
    $by = [];
    foreach ($rows as $o) { $k = $o['driver_name'] ?: ($o['courier_name'] ?: ($o['partner_name'] ? 'عبر ' . $o['partner_name'] : 'بدون')); $by[$k]['n'] = ($by[$k]['n'] ?? 0) + 1; $by[$k]['sum'] = ($by[$k]['sum'] ?? 0) + (int)$o['total']; $by[$k]['fee'] = ($by[$k]['fee'] ?? 0) + (int)$o['driver_fee'] + (int)$o['courier_fee'] + (int)$o['commission']; } ?>
<?= range_form($from, $to, '<input type="hidden" name="tab" value="history">') ?>
<div class="card"><h3>ملخص حسب المندوب / الشركة</h3><table class="t"><tr><th></th><th>طلبات</th><th>قيمة الطلبات</th><th>عمولات ورسوم</th></tr>
<?php foreach ($by as $k => $v): ?><tr><td><b><?= e($k) ?></b></td><td class="n"><?= $v['n'] ?></td><td class="n"><?= money($v['sum']) ?></td><td class="n"><?= money($v['fee']) ?></td></tr><?php endforeach; ?></table></div>
<div class="card"><table class="t"><tr><th>الطلب</th><th>المصدر</th><th>المندوب</th><th>الحالة</th><th>خرج</th><th>اتسلم</th><th>المبلغ</th></tr>
<?php foreach ($rows as $o): $mins = $o['picked_at'] && $o['delivered_at'] ? (int)round((strtotime($o['delivered_at']) - strtotime($o['picked_at'])) / 60) : null; ?>
<tr><td><a href="orders.php?id=<?= $o['id'] ?>"><?= e($o['code']) ?></a><div class="small muted"><?= e(substr($o['created_at'], 0, 16)) ?></div></td><td class="small"><?= e($o['partner_name'] ?: (KJ_CHANNELS[$o['channel'] ?? ''] ?? '')) ?><?= $o['ext_ref'] ? ' · ' . e($o['ext_ref']) : '' ?></td>
  <td><?= e((string)($o['driver_name'] ?: $o['courier_name'])) ?></td><td><?= $o['fulfil'] === 'delivery' ? $dbadge($o['dlv_status']) : '<span class="small muted">استلام</span>' ?></td><td class="small"><?= e(substr((string)$o['picked_at'], 11, 5)) ?></td><td class="small"><?= e(substr((string)$o['delivered_at'], 11, 5)) ?><?= $mins !== null ? ' <span class="muted">(' . $mins . ' د)</span>' : '' ?></td><td class="n"><?= money((int)$o['total']) ?></td></tr><?php endforeach; ?>
<?php if (!$rows): ?><tr><td colspan="7" class="muted">مفيش طلبات في الفترة دي</td></tr><?php endif; ?></table></div>
<?php endif; ?>
<?php layout_foot();
