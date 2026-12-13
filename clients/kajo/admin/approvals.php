<?php
// Cashier approvals: requests waiting for a manager (live, with sound and phone notifications) and the approvals report.
declare(strict_types=1);
require_once __DIR__ . '/_init.php';
$me = user();
if (!can('pos.approve') && !can('shifts.manage')) require_perm('pos.approve');

$kinds = array_map(fn($k) => $k[0], KJ_APPROVAL_KINDS);
$stAr = ['pending' => 'منتظر', 'approved' => 'موافَق', 'rejected' => 'مرفوض', 'expired' => 'انتهى وقته', 'cancelled' => 'اتلغى'];
$stCls = ['pending' => 'new', 'approved' => 'ok', 'rejected' => 'err', 'expired' => 'mute', 'cancelled' => 'mute'];

function approvals_pending(): array
{
    $ttl = (int)pos_ctl()['remote_timeout'];
    if ($ttl > 0) q("UPDATE approvals SET status='expired' WHERE status='pending' AND mode='remote' AND created_at<?", [date('Y-m-d H:i:s', time() - $ttl)]);
    return qall("SELECT a.*, u.name requester FROM approvals a LEFT JOIN users u ON u.id=a.requested_by WHERE a.status='pending' ORDER BY a.id DESC LIMIT 50");
}
function approval_json(array $a): array
{
    $d = json_decode((string)$a['detail'], true);
    return ['id' => (int)$a['id'], 'kind' => $a['kind'], 'label' => KJ_APPROVAL_KINDS[$a['kind']][0] ?? $a['kind'], 'amount' => (int)$a['amount'], 'amount_txt' => $a['amount'] ? money((int)$a['amount']) : '',
        'pct' => (float)$a['pct'], 'reason' => $a['reason'], 'note' => (string)$a['note'], 'by' => (string)$a['requester'], 'device' => (string)$a['device'], 'at' => substr((string)$a['created_at'], 11, 5),
        'ref' => (string)$a['order_ref'], 'mode' => $a['mode'], 'detail' => is_array($d) ? $d : null];
}

if (($_GET['a'] ?? '') === 'poll') json_out(['ok' => true, 'items' => array_map('approval_json', approvals_pending())]);

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $ok = post('act') === 'approve';
    try {
        $a = approval_decide((int)post('id'), $me, $ok, trim((string)post('note')));
        if (($_GET['ajax'] ?? '') === '1') json_out(['ok' => true, 'status' => $a['status']]);
        flash($ok ? 'اتوافق على الطلب' : 'اترفض الطلب');
    } catch (Throwable $e) {
        if (($_GET['ajax'] ?? '') === '1') json_out(['ok' => false, 'error' => $e->getMessage()], 409);
        flash($e->getMessage(), 'err');
    }
    redirect('approvals.php');
}

$tab = in_array($_GET['tab'] ?? '', ['live', 'history', 'summary'], true) ? $_GET['tab'] : 'live';
layout_head('موافقات الكاشير', 'approvals.php');
?>
<div class="tabs-nav"><?php foreach (['live' => 'الطلبات المنتظرة', 'history' => 'سجل الموافقات', 'summary' => 'ملخص لكل كاشير'] as $k => $l) echo '<a href="?tab=' . $k . '" class="' . ($tab === $k ? 'on' : '') . '">' . $l . '</a>'; ?></div>
<?php if ($tab === 'live'): ?>
  <div class="card">
    <p class="muted">لما الكاشير يطلب موافقة «من موبايل المدير» بتوصل هنا فوراً مع صوت. افتح الصفحة دي على موبايلك واضغط «تفعيل الإشعارات» عشان يوصلك تنبيه حتى لو الصفحة في الخلفية.</p>
    <button class="btn" id="notif">تفعيل الإشعارات والصوت</button>
    <span class="muted small" id="lastPoll"></span>
  </div>
  <div id="pend" class="approvals"></div>
  <script>
  (function () {
    var box = document.getElementById('pend'), seen = {}, first = true, csrf = <?= json_encode(csrf_token()) ?>, actx;
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function chime() { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); [880, 1320, 1760].forEach(function (f, i) { var o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = f; o.connect(g); g.connect(actx.destination); var t = actx.currentTime + i * 0.18; g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3); o.start(t); o.stop(t + 0.3); }); } catch (e) { } if (navigator.vibrate) navigator.vibrate([200, 100, 200]); }
    document.getElementById('notif').onclick = function () { chime(); if ('Notification' in window) Notification.requestPermission().then(function (p) { document.getElementById('notif').textContent = p === 'granted' ? 'الإشعارات شغالة ✓' : 'المتصفح رفض الإشعارات، الصوت بس'; }); };
    function paint(items) {
      if (!items.length) { box.innerHTML = '<div class="card empty"><h2>مفيش طلبات منتظرة</h2><p>أي طلب جديد من الكاشير هيظهر هنا لوحده.</p></div>'; return; }
      box.innerHTML = items.map(function (a) {
        var d = a.detail || {}, extra = '';
        if (d.lines) extra = '<div class="small muted">' + d.lines.map(function (l) { return esc(l); }).join(' · ') + '</div>';
        if (a.kind === 'shift_diff' && d.expected != null) extra = '<div class="small muted">المفروض ' + (d.expected / 100).toFixed(2) + ' · الفعلي ' + (d.counted / 100).toFixed(2) + '</div>';
        return '<div class="card appr"><div class="appr-h"><b>' + esc(a.label) + '</b><span class="badge new">' + esc(a.at) + '</span></div>' +
          '<div class="appr-b"><div><small>الكاشير</small>' + esc(a.by) + (a.device ? ' · جهاز ' + esc(a.device) : '') + '</div>' +
          (a.amount_txt ? '<div><small>المبلغ</small><b>' + esc(a.amount_txt) + '</b></div>' : '') + (a.pct ? '<div><small>النسبة</small><b>' + a.pct + '%</b></div>' : '') +
          '<div><small>السبب</small>' + esc(a.reason) + (a.note ? ' · ' + esc(a.note) : '') + '</div>' + (a.ref ? '<div><small>المرجع</small>' + esc(a.ref) + '</div>' : '') + '</div>' + extra +
          '<div class="appr-a"><input placeholder="ملاحظة (اختياري)" data-note="' + a.id + '"><button class="btn" data-dec="reject" data-id="' + a.id + '">رفض</button><button class="btn primary" data-dec="approve" data-id="' + a.id + '">موافقة</button></div></div>';
      }).join('');
    }
    function poll() {
      fetch('approvals.php?a=poll', { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (j) {
        if (!j.ok) return;
        var fresh = j.items.filter(function (a) { return !seen[a.id]; });
        j.items.forEach(function (a) { seen[a.id] = 1; });
        if (fresh.length && !first) {
          chime();
          if ('Notification' in window && Notification.permission === 'granted') fresh.forEach(function (a) { try { new Notification('طلب موافقة: ' + a.label, { body: a.by + (a.amount_txt ? ' · ' + a.amount_txt : '') + ' · ' + a.reason, tag: 'kj-ap-' + a.id }); } catch (e) { } });
        }
        first = false;
        if (!box.contains(document.activeElement)) paint(j.items);
        document.getElementById('lastPoll').textContent = 'آخر تحديث ' + new Date().toLocaleTimeString('en-GB');
      }).catch(function () { });
    }
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-dec]'); if (!b) return;
      var fd = new FormData(); fd.append('_csrf', csrf); fd.append('act', b.dataset.dec); fd.append('id', b.dataset.id);
      var n = box.querySelector('[data-note="' + b.dataset.id + '"]'); if (n) fd.append('note', n.value);
      b.disabled = true;
      fetch('approvals.php?ajax=1', { method: 'POST', body: fd, credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (j) {
        if (!j.ok) alert(j.error); document.activeElement && document.activeElement.blur && document.activeElement.blur(); poll();
      }).catch(function () { b.disabled = false; });
    });
    poll(); setInterval(poll, 3000);
  })();
  </script>
<?php elseif ($tab === 'history'):
    [$from, $to, $f, $t] = date_range();
    $w = ['a.created_at BETWEEN ? AND ?']; $args = [$f, $t];
    if (!empty($_GET['kind']) && isset($kinds[$_GET['kind']])) { $w[] = 'a.kind=?'; $args[] = $_GET['kind']; }
    if ((int)($_GET['user'] ?? 0)) { $w[] = 'a.requested_by=?'; $args[] = (int)$_GET['user']; }
    if (!empty($_GET['device'])) { $w[] = 'a.device=?'; $args[] = (string)$_GET['device']; }
    if (!empty($_GET['st']) && isset($stAr[$_GET['st']])) { $w[] = 'a.status=?'; $args[] = $_GET['st']; }
    $rows = qall('SELECT a.*, r.name requester, m.name approver FROM approvals a LEFT JOIN users r ON r.id=a.requested_by LEFT JOIN users m ON m.id=a.approver_id WHERE ' . implode(' AND ', $w) . ' ORDER BY a.id DESC LIMIT 500', $args);
    $users = qall('SELECT id, name FROM users ORDER BY name');
    $extra = '<select name="kind"><option value="">كل العمليات</option>' . implode('', array_map(fn($k, $l) => '<option value="' . $k . '"' . (($_GET['kind'] ?? '') === $k ? ' selected' : '') . '>' . e($l) . '</option>', array_keys($kinds), $kinds)) . '</select>'
        . '<select name="user"><option value="">كل الكاشيرية</option>' . implode('', array_map(fn($x) => '<option value="' . $x['id'] . '"' . ((int)($_GET['user'] ?? 0) === (int)$x['id'] ? ' selected' : '') . '>' . e($x['name']) . '</option>', $users)) . '</select>'
        . '<select name="st"><option value="">كل الحالات</option>' . implode('', array_map(fn($k, $l) => '<option value="' . $k . '"' . (($_GET['st'] ?? '') === $k ? ' selected' : '') . '>' . $l . '</option>', array_keys($stAr), $stAr)) . '</select><input type="hidden" name="tab" value="history">';
    echo range_form($from, $to, $extra);
    echo '<div class="card tbl-wrap"><table class="t"><tr><th>الوقت</th><th>العملية</th><th>الكاشير</th><th class="n">المبلغ / النسبة</th><th>السبب</th><th>الطريقة</th><th>الحالة</th><th>المدير</th><th>المرجع</th></tr>';
    foreach ($rows as $a) echo '<tr><td class="small">' . e(substr($a['created_at'], 0, 16)) . '</td><td>' . e($kinds[$a['kind']] ?? $a['kind']) . '</td><td>' . e((string)$a['requester']) . ' <span class="muted small">' . e((string)$a['device']) . '</span></td>'
        . '<td class="n">' . ($a['amount'] ? money((int)$a['amount']) : '') . ((float)$a['pct'] ? ' ' . (float)$a['pct'] . '%' : '') . '</td><td>' . e($a['reason']) . ($a['note'] ? '<div class="small muted">' . e($a['note']) . '</div>' : '') . '</td>'
        . '<td class="small">' . ($a['mode'] === 'remote' ? 'من الموبايل' : 'على الجهاز') . '</td><td><span class="badge ' . ($stCls[$a['status']] ?? '') . '">' . ($stAr[$a['status']] ?? $a['status']) . '</span>' . ($a['used_at'] ? '' : ($a['status'] === 'approved' && $a['kind'] !== 'shift_diff' ? ' <span class="small muted">ما اتستخدمتش</span>' : '')) . '</td>'
        . '<td>' . e((string)$a['approver']) . ($a['decision_note'] ? '<div class="small muted">' . e($a['decision_note']) . '</div>' : '') . '</td><td class="small">' . e((string)$a['order_ref']) . '</td></tr>';
    if (!$rows) echo '<tr><td colspan="9" class="muted">مفيش موافقات في الفترة دي</td></tr>';
    echo '</table></div>';
else:
    [$from, $to, $f, $t] = date_range();
    echo range_form($from, $to, '<input type="hidden" name="tab" value="summary">');
    $rows = qall("SELECT u.name, a.kind, COUNT(*) n, SUM(a.status='approved') ok, SUM(a.status='rejected') rej, SUM(CASE WHEN a.status='approved' THEN a.amount ELSE 0 END) amt
        FROM approvals a JOIN users u ON u.id=a.requested_by WHERE a.created_at BETWEEN ? AND ? GROUP BY u.id, a.kind ORDER BY u.name, n DESC", [$f, $t]);
    $voids = qall("SELECT u.name, COUNT(*) n FROM orders o JOIN users u ON u.id=o.cashier_id WHERE o.status='void' AND o.created_at BETWEEN ? AND ? GROUP BY u.id", [$f, $t]);
    $nos = qall("SELECT u.name, COUNT(*) n FROM cash_moves c JOIN users u ON u.id=c.user_id WHERE c.type='nosale' AND c.at BETWEEN ? AND ? GROUP BY u.id", [$f, $t]);
    $diffs = qall("SELECT u.name, COUNT(*) n, SUM(CASE WHEN s.diff<0 THEN -s.diff ELSE 0 END) short, SUM(CASE WHEN s.diff>0 THEN s.diff ELSE 0 END) over FROM shifts s JOIN users u ON u.id=s.user_id WHERE s.closed_at BETWEEN ? AND ? GROUP BY u.id", [$f, $t]);
    echo '<div class="grid2"><div class="card"><h3>الموافقات لكل كاشير</h3><table class="t"><tr><th>الكاشير</th><th>العملية</th><th class="n">طلبات</th><th class="n">موافَق</th><th class="n">مرفوض</th><th class="n">المبالغ الموافَق عليها</th></tr>';
    foreach ($rows as $r) echo '<tr><td>' . e($r['name']) . '</td><td>' . e($kinds[$r['kind']] ?? $r['kind']) . '</td><td class="n">' . (int)$r['n'] . '</td><td class="n">' . (int)$r['ok'] . '</td><td class="n">' . (int)$r['rej'] . '</td><td class="n">' . money((int)$r['amt']) . '</td></tr>';
    if (!$rows) echo '<tr><td colspan="6" class="muted">مفيش</td></tr>';
    echo '</table></div><div class="card"><h3>مؤشرات الدرج</h3><table class="t"><tr><th>الكاشير</th><th class="n">طلبات لاغية</th><th class="n">فتح درج بدون بيع</th><th class="n">ورديات</th><th class="n">عجز</th><th class="n">زيادة</th></tr>';
    $names = array_unique(array_merge(array_column($voids, 'name'), array_column($nos, 'name'), array_column($diffs, 'name')));
    $ix = fn($arr) => array_column($arr, null, 'name');
    $V = $ix($voids); $N = $ix($nos); $D = $ix($diffs);
    foreach ($names as $n) echo '<tr><td>' . e($n) . '</td><td class="n">' . (int)($V[$n]['n'] ?? 0) . '</td><td class="n">' . (int)($N[$n]['n'] ?? 0) . '</td><td class="n">' . (int)($D[$n]['n'] ?? 0) . '</td><td class="n neg">' . money((int)($D[$n]['short'] ?? 0)) . '</td><td class="n pos">' . money((int)($D[$n]['over'] ?? 0)) . '</td></tr>';
    if (!$names) echo '<tr><td colspan="6" class="muted">مفيش</td></tr>';
    echo '</table></div></div>';
endif;
layout_foot();
