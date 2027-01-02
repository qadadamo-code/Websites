<?php
declare(strict_types=1);
// Customer-facing display: a second screen next to the cashier. The POS tab in the same browser sends the live ticket over BroadcastChannel.
require_once __DIR__ . '/../inc/logic.php';
$u = user();
if (!$u) { header('Location: ../admin/login.php?next=' . rawurlencode(kj_base_path() . 'pos/display.php')); exit; }
$cat = catalogue(false);
$offers = array_values(array_filter($cat['offers'] ?? [], fn($o) => empty($o['coupon'])));
$hero = null;
foreach ($cat['videos'] ?? [] as $v) { if (($v['place'] ?? '') === 'hero') { $hero = $v; break; } }
$orderUrl = (isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off' ? 'https' : 'http') . '://' . ($_SERVER['HTTP_HOST'] ?? '') . kj_base_path() . 'order/';
$cfg = [
    'name' => setting('store_name_ar'), 'name_en' => setting('store_name_en'), 'tag' => setting('tagline_ar', ''),
    'offers' => array_map(fn($o) => ['name' => $o['name'] ?? '', 'desc' => $o['desc'] ?? ''], array_slice($offers, 0, 6)),
    'order_url' => $orderUrl, 'loyalty' => !empty(($cat['loyalty'] ?? [])['enabled']),
];
header('Cache-Control: no-cache');
?><!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>شاشة الزبون · <?= e((string)$cfg['name']) ?></title>
<link rel="icon" href="../assets/brand/favicon.svg">
<link rel="stylesheet" href="../assets/fonts.css">
<script src="../assets/js/i18n.js?v=<?= KJ_VERSION ?>"></script>
<style>
:root{--brown:#2B1D16;--cream:#F4ECDD;--honey:#C8892E;--olive:#6E7B4F;--paper:#FBF8F2;--f-head:'Alexandria','IBM Plex Sans Arabic',system-ui,sans-serif;--f-body:'IBM Plex Sans Arabic',system-ui,sans-serif}
[hidden]{display:none!important}*{box-sizing:border-box}html,body{margin:0;height:100%;overflow:hidden;background:var(--brown);color:var(--cream);font-family:var(--f-body);font-variant-numeric:tabular-nums}
.wrap{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(360px,.9fr);height:100vh}
.side{position:relative;overflow:hidden;display:flex;flex-direction:column;justify-content:flex-end;padding:48px}
.side video,.side .bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.55}
.side .bg{background:radial-gradient(1200px 600px at 20% 10%,#4a3325,transparent),var(--brown)}
.side::after{content:"";position:absolute;inset:0;background:linear-gradient(0deg,rgba(23,16,12,.95),rgba(23,16,12,.1) 60%)}
.side>*{position:relative;z-index:1}
.side img.logo{height:92px;align-self:flex-start;margin-bottom:auto}
.side h1{font-family:var(--f-head);font-size:clamp(34px,4vw,56px);margin:0 0 8px;line-height:1.15}
.side p{margin:0;font-size:20px;opacity:.85}
.offers{display:grid;gap:10px;margin-top:26px}
.offer{background:rgba(244,236,221,.1);border:1px solid rgba(244,236,221,.18);border-radius:16px;padding:14px 18px;backdrop-filter:blur(6px)}
.offer b{display:block;font-family:var(--f-head);font-size:20px;color:#f1c27a}.offer span{opacity:.85}
.ticket{background:var(--paper);color:var(--brown);display:flex;flex-direction:column;min-height:0}
.ticket header{padding:26px 30px 14px;border-bottom:1px dashed #d8ccb8}
.ticket header h2{margin:0;font-family:var(--f-head);font-size:26px}.ticket header small{color:#86766a;font-size:16px}
.lines{flex:1;overflow:auto;padding:8px 30px}
.line{display:grid;grid-template-columns:1fr auto;gap:2px 12px;padding:14px 0;border-bottom:1px solid #eee3d2;animation:in .25s ease}
.line b{font-size:20px}.line .q{color:#86766a;font-size:16px}.line .t{font-weight:700;font-size:20px;text-align:end}.line .d{grid-column:1/-1;color:var(--olive);font-size:15px}
@keyframes in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
.sum{padding:16px 30px 26px;border-top:2px solid var(--brown);background:#f5efe4}
.sum div{display:flex;justify-content:space-between;font-size:18px;padding:3px 0}.sum .disc{color:var(--olive)}
.sum .total{font-family:var(--f-head);font-size:40px;font-weight:700;margin-top:8px}
.cust{margin:10px 30px 0;padding:10px 14px;border-radius:12px;background:#efe6d6;font-size:16px;display:none}.cust.on{display:block}
.idle{flex:1;display:grid;place-items:center;text-align:center;padding:30px;color:#86766a}
.idle img{height:84px;margin-bottom:14px}.idle h3{font-family:var(--f-head);color:var(--brown);font-size:28px;margin:0 0 6px}
.qr{margin-top:22px;display:inline-grid;gap:8px;justify-items:center}.qr #qr{width:170px;height:170px;background:#fff;padding:10px;border-radius:14px}.qr svg{width:100%;height:100%}
.paid{position:fixed;inset:0;display:none;place-items:center;background:rgba(23,16,12,.92);z-index:5;text-align:center}
.paid.on{display:grid}.paid .box{background:var(--paper);color:var(--brown);border-radius:28px;padding:44px 60px;min-width:420px;animation:in .3s ease}
.paid h2{font-family:var(--f-head);font-size:40px;margin:0 0 10px}.paid .big{font-size:30px;font-weight:700;margin:6px 0}.paid .chg{color:var(--olive);font-size:26px}
.paid .pts{margin-top:12px;color:var(--honey);font-size:20px}
.conn{position:fixed;bottom:10px;left:12px;font-size:12px;opacity:.5}
@media (max-width:900px){.wrap{grid-template-columns:1fr}.side{display:none}}
</style>
</head>
<body>
<div class="wrap">
  <section class="side">
    <?php if ($hero): ?><video src="../<?= e((string)$hero['src']) ?>" poster="../<?= e((string)($hero['poster'] ?? '')) ?>" autoplay muted loop playsinline></video><?php else: ?><div class="bg"></div><?php endif; ?>
    <img class="logo" src="../assets/brand/logo-light.svg" alt="<?= e((string)$cfg['name']) ?>">
    <h1>أهلاً بيك في <?= e((string)$cfg['name']) ?></h1>
    <p><?= e((string)$cfg['tag']) ?></p>
    <div class="offers" id="offers"></div>
  </section>
  <section class="ticket">
    <header><h2>طلبك</h2><small id="sub">بنجهزلك طلبك</small></header>
    <div class="cust" id="cust"></div>
    <div class="lines" id="lines"></div>
    <div class="sum" id="sum" hidden></div>
    <div class="idle" id="idle"><div><img src="../assets/brand/icon.svg" alt=""><h3>نورتنا</h3><div>اطلب أونلاين واكسب نقاط مع كل طلب</div>
      <div class="qr"><div id="qr"></div><small dir="ltr"><?= e(preg_replace('#^https?://#', '', $orderUrl)) ?></small></div></div></div>
  </section>
</div>
<div class="paid" id="paid"><div class="box"><h2>شكرًا لزيارتك</h2><div class="big" id="pTotal"></div><div class="chg" id="pChange"></div><div class="pts" id="pPts"></div></div></div>
<div class="conn" id="conn">في انتظار الكاشير…</div>
<script src="../assets/vendor/qrcode.js?v=<?= KJ_VERSION ?>"></script>
<script>
(function () {
  var CFG = <?= json_encode($cfg, JSON_UNESCAPED_UNICODE) ?>;
  function $(s) { return document.querySelector(s); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function money(c) { var v = Math.round(c) / 100, neg = v < 0; v = Math.abs(v); var s = (v % 1 === 0 ? v.toFixed(0) : v.toFixed(2)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); return (neg ? '-' : '') + s + ' ج.م'; }
  $('#offers').innerHTML = CFG.offers.map(function (o) { return '<div class="offer"><b>' + esc(o.name) + '</b><span>' + esc(o.desc) + '</span></div>'; }).join('');
  try { var q = qrcode(0, 'M'); q.addData(unescape(encodeURIComponent(CFG.order_url))); q.make(); document.getElementById('qr').innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); } catch (e) { }
  var paidTimer = null;
  function show(m) {
    $('#conn').textContent = '';
    if (m.type === 'paid') {
      $('#pTotal').textContent = 'الإجمالي ' + money(m.total);
      $('#pChange').textContent = m.change > 0 ? 'الباقي ليك ' + money(m.change) : '';
      $('#pPts').textContent = m.points ? 'كسبت ' + m.points.earned + ' نقطة · رصيدك ' + m.points.balance : '';
      $('#paid').classList.add('on'); clearTimeout(paidTimer);
      paidTimer = setTimeout(function () { $('#paid').classList.remove('on'); }, 9000);
      return;
    }
    if (m.type !== 'cart') return;
    if (m.lines.length) $('#paid').classList.remove('on');
    var has = m.lines.length > 0;
    $('#idle').hidden = has; $('#sum').hidden = !has;
    $('#sub').textContent = has ? m.lines.length + ' صنف' : 'بنجهزلك طلبك';
    var c = m.customer;
    $('#cust').className = 'cust' + (c ? ' on' : '');
    $('#cust').innerHTML = c ? 'أهلاً ' + esc(c.name || '') + (c.points != null ? ' · رصيد نقاطك ' + c.points + (c.tier ? ' · ' + esc(c.tier) : '') : '') : '';
    $('#lines').innerHTML = m.lines.map(function (l) {
      return '<div class="line"><b>' + esc(l.name) + '</b><span class="t">' + money(l.total) + '</span><span class="q">' + esc(l.qty) + '</span><span></span>' + (l.disc ? '<span class="d">وفرت ' + money(l.disc) + '</span>' : '') + '</div>';
    }).join('');
    var lb = $('#lines'); lb.scrollTop = lb.scrollHeight;
    var t = m.totals || {};
    $('#sum').innerHTML = (t.disc ? '<div><span>قبل الخصم</span><span>' + money(t.gross) + '</span></div><div class="disc"><span>الخصومات والعروض</span><span>-' + money(t.disc) + '</span></div>' : '') +
      '<div class="total"><span>المطلوب</span><span>' + money(t.total || 0) + '</span></div>';
  }
  var bc = null; try { bc = new BroadcastChannel('kj-display'); bc.onmessage = function (e) { show(e.data); }; } catch (e) { }
  window.addEventListener('storage', function (e) { if (e.key === 'kjDisplay' && e.newValue) { try { show(JSON.parse(e.newValue)); } catch (x) { } } });
  try { var last = localStorage.getItem('kjDisplay'); if (last) show(JSON.parse(last)); } catch (e) { }
  if (bc) bc.postMessage({ type: 'hello' });
})();
</script>
</body>
</html>
