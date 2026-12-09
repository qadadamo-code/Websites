<?php
declare(strict_types=1);
require_once __DIR__ . '/../inc/logic.php';
$u = user();
if (!$u) { header('Location: ../admin/login.php?next=' . rawurlencode(kj_base_path() . 'pos/')); exit; }
if ((int)$u['must_change']) { header('Location: ../admin/account.php?first=1&next=' . rawurlencode(kj_base_path() . 'pos/')); exit; }
header('Cache-Control: no-cache');
?><!doctype html>
<html lang="ar" dir="rtl" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<meta name="theme-color" content="#2B1D16">
<title>كاشير · كاچو و بن</title>
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="../assets/brand/favicon.svg">
<link rel="apple-touch-icon" href="../assets/brand/icon-192.png">
<link rel="stylesheet" href="../assets/fonts.css">
<link rel="stylesheet" href="pos.css?v=<?= KJ_VERSION ?>">
<script>try{if(localStorage.kjTheme==='dark')document.documentElement.dataset.theme='dark'}catch(e){}</script>
</head>
<body>
<div id="app" class="pos">
  <header class="bar">
    <div class="brand"><img src="../assets/brand/icon-on-dark.svg" alt=""><div><b>كاچو و بن</b><small id="who">…</small></div></div>
    <div class="bar-mid">
      <span id="net" class="net" title="حالة الاتصال"><i></i><span>متصل</span></span>
      <span id="queue" class="queue" hidden></span>
      <span id="shiftInfo" class="shift-info"></span>
    </div>
    <div class="bar-actions">
      <button class="bar-btn" id="btnOnline" data-perm="online.manage"><svg viewBox="0 0 24 24"><path d="M3 6h18l-2 9H5zM8 20a1 1 0 100-2 1 1 0 000 2zM17 20a1 1 0 100-2 1 1 0 000 2z"/></svg><span>طلبات الموقع</span><em id="onlineBadge" hidden>0</em></button>
      <button class="bar-btn" id="btnOrders"><svg viewBox="0 0 24 24"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/></svg><span>الفواتير</span></button>
      <button class="bar-btn" id="btnMenu"><svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16"/></svg><span>القائمة</span></button>
    </div>
  </header>

  <section class="catalog">
    <div class="cats" id="cats"></div>
    <div class="search-row">
      <div class="search"><svg viewBox="0 0 24 24"><path d="M11 18a7 7 0 100-14 7 7 0 000 14zM21 21l-4.3-4.3"/></svg><input id="search" placeholder="ابحث باسم الصنف أو امسح الباركود" autocomplete="off"></div>
      <span class="keys-hint">F2 بحث · F6 كوبون · F7 خصم · F8 الدرج · F9 تعليق</span><span class="scan-hint" id="scanHint"><svg viewBox="0 0 24 24"><path d="M4 7V4h3M17 4h3v3M20 17v3h-3M7 20H4v-3M7 8v8M10 8v8M13 8v8M17 8v8"/></svg>الماسح جاهز</span>
    </div>
    <div class="grid" id="grid"></div>
  </section>

  <aside class="cart">
    <div class="tabs" id="tabs"></div>
    <div class="cust" id="cust"></div>
    <div class="lines" id="lines"></div>
    <div class="sum" id="sum"></div>
    <div class="cart-actions">
      <button class="btn ghost" id="btnHold" title="تعليق الطلب وفتح طلب جديد">تعليق</button>
      <button class="btn ghost" id="btnDisc">خصم</button>
      <button class="btn danger-ghost" id="btnVoid">إلغاء</button>
      <button class="btn pay" id="btnPay"><span>دفع <kbd>F4</kbd></span><b id="payAmt"></b></button>
    </div>
  </aside>
</div>

<div id="modal" class="modal" hidden><div class="sheet" id="sheet"></div></div>
<div id="toast" class="toast" hidden></div>
<iframe id="printFrame" title="print" style="position:absolute;width:0;height:0;border:0;left:-9999px"></iframe>
<script>window.KJ_CSRF = <?= json_encode(csrf_token()) ?>;</script>
<script src="../assets/vendor/qrcode.js?v=<?= KJ_VERSION ?>"></script>
<script src="print.js?v=<?= KJ_VERSION ?>"></script>
<script src="pos.js?v=<?= KJ_VERSION ?>"></script>
</body>
</html>
