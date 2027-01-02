<?php
declare(strict_types=1);
require_once __DIR__ . '/../inc/logic.php';
$u = user();
if (!$u) { header('Location: ../admin/login.php?next=' . rawurlencode(kj_base_path() . 'pos/')); exit; }
if ((int)$u['must_change']) { header('Location: ../admin/account.php?first=1&next=' . rawurlencode(kj_base_path() . 'pos/')); exit; }
header('Cache-Control: no-cache');
?><!doctype html>
<html lang="ar" dir="rtl" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<meta name="theme-color" content="#17100c">
<title>كاشير · كاچو و بن</title>
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="../assets/brand/favicon.svg">
<link rel="apple-touch-icon" href="../assets/brand/icon-192.png">
<link rel="stylesheet" href="../assets/fonts.css">
<script src="../assets/js/i18n.js?v=<?= KJ_VERSION ?>"></script>
<link rel="stylesheet" href="pos.css?v=<?= KJ_VERSION ?>">
<script>try{if(localStorage.kjPosTheme==='light')document.documentElement.dataset.theme='light'}catch(e){}</script>
</head>
<body>
<div id="app" class="pos">
  <nav class="rail">
    <div class="rail-logo"><img src="../assets/brand/icon-on-dark.svg" alt="كاچو و بن"></div>
    <div class="cats" id="cats"></div>
    <div class="rail-foot"><span id="net" class="net" title="حالة الاتصال"><i></i><span>متصل</span></span></div>
  </nav>

  <section class="catalog">
    <header class="bar">
      <div class="search"><svg viewBox="0 0 24 24"><path d="M11 18a7 7 0 100-14 7 7 0 000 14zM21 21l-4.3-4.3"/></svg><input id="search" placeholder="ابحث أو امسح الباركود" autocomplete="off"><span class="scan-hint" id="scanHint" title="الماسح جاهز"><svg viewBox="0 0 24 24"><path d="M4 7V4h3M17 4h3v3M20 17v3h-3M7 20H4v-3M7 8v8M10 8v8M13 8v8M17 8v8"/></svg></span></div>
      <div class="bar-mid"><span id="queue" class="queue" hidden></span><span id="shiftInfo" class="shift-info"></span><span id="whInfo" class="wh-info"></span></div>
      <div class="bar-actions">
        <button class="bar-btn" id="btnOnline" data-perm="online.manage" title="طلبات الموقع"><svg viewBox="0 0 24 24"><path d="M3 6h18l-2 9H5zM8 20a1 1 0 100-2 1 1 0 000 2zM17 20a1 1 0 100-2 1 1 0 000 2z"/></svg><span>الموقع</span><em id="onlineBadge" hidden>0</em></button>
        <button class="bar-btn" id="btnOrders" title="الفواتير"><svg viewBox="0 0 24 24"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/></svg><span>الفواتير</span></button>
        <button class="bar-btn" id="btnMenu" title="القائمة"><svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16"/></svg><span id="who">…</span></button>
      </div>
    </header>
    <div class="grid" id="grid"></div>
    <footer class="keys-hint">F2 بحث · F3 عميل · F4 دفع · F6 كوبون · F7 خصم · F8 الدرج · F9 تعليق</footer>
  </section>

  <aside class="cart">
    <div class="tabs" id="tabs"></div>
    <div class="ticket">
      <div class="cust" id="cust"></div>
      <div class="lines" id="lines"></div>
      <div class="sum" id="sum"></div>
    </div>
    <div class="cart-actions">
      <button class="btn ghost" id="btnHold" title="تعليق الطلب وفتح طلب جديد"><svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>تعليق</button>
      <button class="btn ghost" id="btnDisc"><svg viewBox="0 0 24 24"><path d="M19 5L5 19M7 9a2 2 0 100-4 2 2 0 000 4zM17 19a2 2 0 100-4 2 2 0 000 4z"/></svg>خصم</button>
      <button class="btn danger-ghost" id="btnVoid"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>إلغاء</button>
      <button class="btn pay" id="btnPay"><span>دفع <kbd>F4</kbd></span><b id="payAmt"></b></button>
    </div>
  </aside>
</div>

<button id="weighBubble" class="weigh-bubble" hidden title="وزنات الميزان"><svg viewBox="0 0 24 24"><path d="M12 3v3M5 21h14M7 6h10l3 8a4 4 0 01-8 0l3-8M7 6l-3 8a4 4 0 008 0"/></svg><i class="wb-dot"></i><span>الميزان</span><em id="weighN">0</em></button>
<div id="modal" class="modal" hidden><div class="sheet" id="sheet"></div></div>
<div id="toast" class="toast" hidden></div>
<iframe id="printFrame" title="print" style="position:absolute;width:0;height:0;border:0;left:-9999px"></iframe>
<script>window.KJ_CSRF = <?= json_encode(csrf_token()) ?>;</script>
<script src="../assets/vendor/qrcode.js?v=<?= KJ_VERSION ?>"></script>
<script src="../assets/js/promo.js?v=<?= KJ_VERSION ?>"></script>
<script src="print.js?v=<?= KJ_VERSION ?>"></script>
<script src="pos.js?v=<?= KJ_VERSION ?>"></script>
</body>
</html>
