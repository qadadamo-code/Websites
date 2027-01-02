<?php
// Driver phone page: his assigned orders, status buttons, cash to collect, live location while working.
declare(strict_types=1);
require_once __DIR__ . '/../inc/logic.php';
$t = (string)($_GET['t'] ?? '');
$d = driver_by_token($t);
header('Cache-Control: no-store');
header('Referrer-Policy: no-referrer');
?><!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#2B1D16">
<meta name="robots" content="noindex">
<title>التوصيل · كاچو و بن</title>
<link rel="icon" href="../assets/brand/favicon.svg">
<link rel="stylesheet" href="../assets/fonts.css">
<style>
:root{--brown:#2B1D16;--cream:#F4ECDD;--honey:#C8892E;--olive:#6E7B4F;--paper:#FBF8F2;--line:#e4d8c4;--muted:#7a6a5d;--danger:#a3402a}
*{box-sizing:border-box}html,body{margin:0}body{font-family:'IBM Plex Sans Arabic',sans-serif;background:var(--paper);color:var(--brown);min-height:100vh;padding-bottom:30px}
h1,h2,h3,b.h{font-family:Alexandria,'IBM Plex Sans Arabic',sans-serif}
header{background:var(--brown);color:var(--cream);padding:16px 16px 18px;padding-top:max(16px,env(safe-area-inset-top))}
.top{display:flex;align-items:center;gap:12px}.top img{width:40px;height:40px}.top h1{font-size:18px;margin:0}.top small{opacity:.75;font-size:13px}
.onb{margin-top:14px;width:100%;height:58px;border:0;border-radius:16px;font:700 18px Alexandria,'IBM Plex Sans Arabic';background:var(--honey);color:var(--brown)}
.onb.off{background:#4a382c;color:var(--cream)}
.gps{display:flex;gap:8px;align-items:center;font-size:13px;margin-top:10px;opacity:.9}.gps i{width:9px;height:9px;border-radius:50%;background:#999}.gps.ok i{background:#9fc36b}.gps.bad i{background:#e0785f}
.stats{display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:14px 14px 0}.stat{background:#fff;border:1px solid var(--line);border-radius:14px;padding:12px}.stat small{color:var(--muted);font-size:12px}.stat b{display:block;font-size:20px;margin-top:2px}
.list{padding:14px;display:grid;gap:12px}
.card{background:#fff;border:1px solid var(--line);border-radius:18px;padding:14px;box-shadow:0 1px 0 rgba(0,0,0,.03)}
.card.picked{border-color:var(--honey);box-shadow:0 0 0 2px rgba(200,137,46,.25)}
.ch{display:flex;align-items:center;gap:8px}.ch b{font-size:17px}.tag{font-size:12px;padding:2px 9px;border-radius:999px;background:var(--cream)}.tag.p{background:var(--honey)}
.who{margin-top:8px;font-size:15px}.addr{margin-top:6px;color:#4d3d31;line-height:1.6}.items{margin-top:6px;font-size:13px;color:var(--muted)}
.due{margin-top:10px;padding:10px 12px;border-radius:12px;background:var(--cream);display:flex;justify-content:space-between;align-items:center;font-weight:700}.due.zero{background:#eef2e3;color:#4b5a2b}
.links{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:10px}.links a{display:flex;align-items:center;justify-content:center;height:44px;border-radius:12px;border:1px solid var(--line);text-decoration:none;color:var(--brown);font-weight:600;font-size:14px}
.act{display:grid;gap:8px;margin-top:10px}.act button{height:54px;border-radius:14px;border:0;font:700 16px Alexandria,'IBM Plex Sans Arabic';background:var(--brown);color:var(--cream)}.act button.go{background:var(--olive)}.act button.no{background:transparent;color:var(--danger);border:1px solid #ebc4ba;height:44px;font-size:14px}
.empty{text-align:center;color:var(--muted);padding:40px 20px}.err{padding:40px 22px;text-align:center}
.toast{position:fixed;inset-inline:14px;bottom:18px;background:var(--brown);color:var(--cream);padding:14px;border-radius:14px;text-align:center;opacity:0;transition:.25s;pointer-events:none}.toast.on{opacity:1}
.note{font-size:12.5px;color:var(--muted);padding:0 16px;line-height:1.7}
select,textarea{width:100%;font:inherit;border:1px solid var(--line);border-radius:12px;padding:10px;background:#fff}
</style>
</head>
<body>
<?php if (!$d): ?>
<div class="err"><img src="../assets/brand/logo.svg" alt="كاچو و بن" style="height:60px"><h2>اللينك ده مش شغال</h2><p>اطلب من الإدارة لينك التوصيل بتاعك.</p></div>
<?php else: ?>
<header>
  <div class="top"><img src="../assets/brand/icon-on-dark.svg" alt=""><div><h1>أهلاً <?= e(explode(' ', trim($d['name']))[0]) ?></h1><small>توصيل كاچو و بن</small></div></div>
  <button class="onb off" id="onb">ابدأ الشغل</button>
<?php if (KJ_LIVE_TRACKING): ?>  <div class="gps" id="gps"><i></i><span>الموقع مش شغال</span></div><?php endif; ?>
</header>
<div class="stats"><div class="stat"><small>توصيلات النهارده</small><b id="sN">0</b></div><div class="stat"><small>كاش معاك للمحل</small><b id="sC">0</b></div></div>
<div class="list" id="list"><div class="empty">بيحمّل...</div></div>
<p class="note"><?= KJ_LIVE_TRACKING ? 'سيب الصفحة دي مفتوحة والشاشة منوّرة وانت شغال عشان المحل يشوف مكانك. لما تخلص دوس «وقف الشغل».' : 'غيّر حالة كل طلب من هنا أول بأول (استلمت، اتسلم للعميل). لما تخلص دوس «وقف الشغل».' ?></p>
<div class="toast" id="toast"></div>
<script>
(function () {
  var T = <?= json_encode($t) ?>, S = { on: false, orders: [], ping: 20, pos: null, sent: 0, watch: null, lock: null, known: {} };
  function $(s) { return document.querySelector(s); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function money(c) { return (Math.round(c) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' ج.م'; }
  function toast(m) { var t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove('on'); }, 2600); }
  function api(a, body) {
    return fetch('../api/driver.php?a=' + a, { method: body ? 'POST' : 'GET', headers: { 'X-Driver': T, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' })
      .then(function (r) { return r.json(); });
  }
  function render(j) {
    if (!j.ok) { $('#list').innerHTML = '<div class="empty">' + esc(j.error || 'حصل خطأ') + '</div>'; return; }
    S.on = !!j.me.on; S.ping = Math.max(10, j.ping_sec || 20); S.orders = j.orders;
    $('#onb').textContent = S.on ? 'وقف الشغل' : 'ابدأ الشغل'; $('#onb').classList.toggle('off', !S.on);
    $('#sN').textContent = j.today.n; $('#sC').textContent = money(j.cash);
    var fresh = j.orders.filter(function (o) { return !S.known[o.id]; });
    if (Object.keys(S.known).length && fresh.length) { toast('طلب جديد ليك: ' + fresh[0].code); try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch (e) { } }
    j.orders.forEach(function (o) { S.known[o.id] = 1; });
    $('#list').innerHTML = j.orders.length ? j.orders.map(card).join('') : '<div class="empty">مفيش طلبات معاك دلوقتي.' + (S.on ? '<br>أول ما المحل يديك طلب هيظهر هنا.' : '<br>دوس «ابدأ الشغل» عشان تستقبل طلبات.') + '</div>';
    track();
  }
  function card(o) {
    var dest = o.lat ? o.lat + ',' + o.lng : o.address;
    var tel = String(o.phone || '').replace(/[^\d+]/g, ''), wa = tel.replace(/^\+?2?0/, '20');
    return '<div class="card' + (o.st === 'picked' ? ' picked' : '') + '"><div class="ch"><b>' + esc(o.code) + '</b><span class="tag' + (o.st === 'picked' ? ' p' : '') + '">' + (o.st === 'picked' ? 'معاك في الطريق' : 'استلمه من المحل') + '</span></div>' +
      '<div class="who"><b>' + esc(o.name || 'العميل') + '</b></div><div class="addr">' + esc(o.address || 'مفيش عنوان مكتوب، كلم العميل') + '</div>' +
      (o.note ? '<div class="items">ملاحظة: ' + esc(o.note) + '</div>' : '') + '<div class="items">' + esc(o.items.join(' · ')) + '</div>' +
      '<div class="due' + (o.due ? '' : ' zero') + '"><span>' + (o.due ? 'حصّل من العميل' : 'مدفوع، متحصّلش حاجة') + '</span><span>' + (o.due ? money(o.due) : '✓') + '</span></div>' +
      '<div class="links">' + (tel ? '<a href="tel:' + esc(tel) + '">اتصال</a><a target="_blank" href="https://wa.me/' + esc(wa) + '">واتساب</a>' : '<span></span><span></span>') +
      (dest ? '<a target="_blank" href="https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(dest) + '">الطريق</a>' : '') + '</div>' +
      '<div class="act">' + (o.st === 'assigned' ? '<button data-st="picked" data-id="' + o.id + '">استلمت الطلب وخارج</button>' :
        '<button class="go" data-st="delivered" data-id="' + o.id + '">سلّمت' + (o.due ? ' واستلمت ' + money(o.due) : '') + '</button>') +
      '<button class="no" data-st="failed" data-id="' + o.id + '">ماتسلمش</button></div></div>';
  }
  function load() { return api('me').then(render).catch(function () { toast('مفيش نت، هنحاول تاني'); }); }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-st]'); if (!b) return;
    var st = b.dataset.st, id = +b.dataset.id, note = '';
    if (st === 'failed') { note = prompt('ليه ماتسلمش؟ (العميل مش بيرد، العنوان غلط، رفض الطلب...)') || ''; if (!note) return; }
    if (st === 'delivered') { var o = S.orders.filter(function (x) { return x.id === id; })[0]; if (!confirm(o && o.due ? 'استلمت ' + money(o.due) + ' من العميل؟' : 'تأكيد التسليم؟')) return; }
    b.disabled = true;
    api('status', { id: id, st: st, note: note, lat: S.pos && S.pos.lat, lng: S.pos && S.pos.lng }).then(function (j) { if (!j.ok) { toast(j.error || 'حصل خطأ'); load(); return; } toast(st === 'picked' ? 'بالتوفيق، المحل شايف مكانك' : st === 'delivered' ? 'تمام، اتسجل التسليم' : 'اتبلغ المحل'); render(j); })
      .catch(function () { b.disabled = false; toast('مفيش نت، جرب تاني'); });
  });
  $('#onb').onclick = function () { api('on', { on: S.on ? 0 : 1 }).then(function (j) { render(j); toast(S.on ? 'بدأت الشغل' : 'وقفت الشغل'); }); };
  function gps(ok, msg) { var g = $('#gps'); if (!g) return; g.className = 'gps ' + (ok ? 'ok' : 'bad'); g.lastChild.textContent = msg; }
  function track() {
    if (!<?= KJ_LIVE_TRACKING ? 'true' : 'false' ?>) return;
    var want = S.on || S.orders.some(function (o) { return o.st === 'picked'; });
    if (want && S.watch == null) {
      if (!navigator.geolocation) { gps(false, 'الموبايل مش بيدعم تحديد الموقع'); return; }
      S.watch = navigator.geolocation.watchPosition(function (p) {
        S.pos = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy };
        gps(true, 'الموقع شغال (دقة ' + Math.round(p.coords.accuracy) + ' متر)');
        if (Date.now() - S.sent > S.ping * 1000) { S.sent = Date.now(); api('ping', S.pos).catch(function () { }); }
      }, function (er) { gps(false, er.code === 1 ? 'اسمح للمتصفح يعرف موقعك من الإعدادات' : 'مش لاقي إشارة GPS'); }, { enableHighAccuracy: true, maximumAge: 10000, timeout: 30000 });
      try { if (navigator.wakeLock) navigator.wakeLock.request('screen').then(function (l) { S.lock = l; l.onrelease = function () { S.lock = null; }; }).catch(function () { }); } catch (e) { }
    } else if (!want && S.watch != null) {
      navigator.geolocation.clearWatch(S.watch); S.watch = null; gps(false, 'الموقع واقف'); if (S.lock) { S.lock.release(); S.lock = null; }
    }
  }
  // Re-send the last spot even when the phone stands still, so the shop knows he is alive.
  setInterval(function () { if (S.watch != null && S.pos && Date.now() - S.sent > S.ping * 1000) { S.sent = Date.now(); api('ping', S.pos).catch(function () { }); } }, 5000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { load(); if (S.watch != null && navigator.wakeLock && !S.lock) navigator.wakeLock.request('screen').then(function (l) { S.lock = l; l.onrelease = function () { S.lock = null; }; }).catch(function () { }); } });
  load(); setInterval(load, 20000);
})();
</script>
<?php endif; ?>
</body>
</html>
