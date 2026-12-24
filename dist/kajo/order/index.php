<?php
// Kajo & Bon online ordering app (Menux-style): menu-first, categories grid, product sheet, cart, checkout, tracking.
// Same catalogue, pricing, accounts and orders as the main site and the POS (api/shop.php + api/account.php).
declare(strict_types=1);
require_once __DIR__ . '/../inc/logic.php';
require_once __DIR__ . '/../inc/member.php';
$cat = catalogue(false);
$S = [
    'name' => setting('store_name_ar'), 'name_en' => setting('store_name_en'),
    'tag' => setting('tagline_ar', ''), 'tag_en' => setting('tagline_en', ''),
    'phone' => setting('phone'), 'wa' => setting('whatsapp'),
    'addr' => setting('address_ar'), 'addr_en' => setting('address_en'), 'hours' => setting('hours_ar'), 'hours_en' => setting('hours_en'),
    'fee' => (int)setting('delivery_fee', 0), 'min' => (int)setting('online_min', 0), 'open' => (bool)setting('online_open', true),
    'instapay' => setting('instapay_handle'), 'vf' => setting('vfcash_number'),
    'eta' => (int)setting('order_eta_delivery', 60), 'eta_pickup' => (int)setting('order_eta_pickup', 20),
    'map' => (string)setting('map_url', ''), 'pickup' => kj_pickup_ready(),
];
$m = member();
$v = KJ_VERSION . '-o2';
?><!doctype html>
<html lang="ar" dir="rtl" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>اطلب أونلاين · كاچو و بن</title>
<meta name="description" content="اطلب من كاچو و بن أونلاين: بن محمص النهارده، كاچو، مكسرات، عسل خام وعلب هدايا. توصيل أو استلام من الفرع.">
<meta name="theme-color" content="#2B1D16">
<meta property="og:title" content="كاچو و بن · اطلب أونلاين">
<meta property="og:image" content="../assets/order/hero.webp">
<link rel="icon" href="../assets/brand/favicon.svg">
<link rel="preload" as="image" href="../assets/order/hero.webp">
<link rel="stylesheet" href="../assets/fonts.css">
<link rel="stylesheet" href="order.css?v=<?= e($v) ?>">
<script>try{var t=localStorage.kjSiteTheme;if(t)document.documentElement.dataset.theme=t;var l=localStorage.kjLang;if(l==='en'){document.documentElement.lang='en';document.documentElement.dir='ltr'}}catch(e){}</script>
</head>
<body>
<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
  <symbol id="i-menu" viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></symbol>
  <symbol id="i-search" viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M20 20l-4.2-4.2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></symbol>
  <symbol id="i-user" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4" fill="currentColor"/><path d="M4 21a8 8 0 0116 0z" fill="currentColor"/></symbol>
  <symbol id="i-moon" viewBox="0 0 24 24"><path d="M21 13A9 9 0 1111 3a7 7 0 0010 10z" fill="currentColor"/></symbol>
  <symbol id="i-sun" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.5" fill="currentColor"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></symbol>
  <symbol id="i-chev" viewBox="0 0 24 24"><path d="M7 10l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></symbol>
  <symbol id="i-back" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></symbol>
  <symbol id="i-x" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></symbol>
  <symbol id="i-plus" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></symbol>
  <symbol id="i-minus" viewBox="0 0 24 24"><path d="M5 12h14" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></symbol>
  <symbol id="i-bag" viewBox="0 0 24 24"><path d="M5 8h14l-1.3 11.3a2 2 0 01-2 1.7H8.3a2 2 0 01-2-1.7zM9 8V6.5a3 3 0 016 0V8" fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/><path d="M9 8V6.5a3 3 0 016 0V8" fill="none" stroke="var(--on)" stroke-width="1.6"/></symbol>
  <symbol id="i-scooter" viewBox="0 0 24 24"><circle cx="6" cy="17" r="2.6" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="18" cy="17" r="2.6" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8.6 17h6.8l2-6H20M14 6h3l2 5M4 12h7l2 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></symbol>
  <symbol id="i-store" viewBox="0 0 24 24"><path d="M4 9l1.4-4.2A1 1 0 016.3 4h11.4a1 1 0 01.9.8L20 9M4 9h16v1.5a2.7 2.7 0 01-5.3 0 2.7 2.7 0 01-5.4 0 2.7 2.7 0 01-5.3 0zM5.5 13v7h13v-7M10 20v-4h4v4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></symbol>
  <symbol id="i-home" viewBox="0 0 24 24"><path d="M4 11l8-7 8 7v9a1 1 0 01-1 1h-4v-6h-6v6H5a1 1 0 01-1-1z" fill="currentColor"/></symbol>
  <symbol id="i-star" viewBox="0 0 24 24"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" fill="currentColor"/></symbol>
  <symbol id="i-clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="currentColor"/><path d="M12 7v5l3.2 2" fill="none" stroke="var(--on)" stroke-width="1.9" stroke-linecap="round"/></symbol>
  <symbol id="i-info" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="currentColor"/><path d="M12 11v6M12 7.5v.5" stroke="var(--on)" stroke-width="2" stroke-linecap="round"/></symbol>
  <symbol id="i-pin" viewBox="0 0 24 24"><path d="M12 22s7-6.6 7-12a7 7 0 10-14 0c0 5.4 7 12 7 12z" fill="currentColor"/><circle cx="12" cy="10" r="2.6" fill="var(--on)"/></symbol>
  <symbol id="i-share" viewBox="0 0 24 24"><circle cx="18" cy="5" r="2.8" fill="currentColor"/><circle cx="6" cy="12" r="2.8" fill="currentColor"/><circle cx="18" cy="19" r="2.8" fill="currentColor"/><path d="M8.5 10.7l7-4.2M8.5 13.3l7 4.2" stroke="currentColor" stroke-width="1.8"/></symbol>
  <symbol id="i-receipt" viewBox="0 0 24 24"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" fill="currentColor"/><path d="M9 8h6M9 12h6" stroke="var(--on)" stroke-width="1.7" stroke-linecap="round"/></symbol>
  <symbol id="i-grid" viewBox="0 0 24 24"><rect x="4" y="4" width="7" height="7" rx="2" fill="currentColor"/><rect x="13" y="4" width="7" height="7" rx="2" fill="currentColor" opacity=".6"/><rect x="4" y="13" width="7" height="7" rx="2" fill="currentColor" opacity=".6"/><rect x="13" y="13" width="7" height="7" rx="2" fill="currentColor"/></symbol>
  <symbol id="i-check" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></symbol>
  <symbol id="i-gps" viewBox="0 0 24 24"><circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="2.6" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></symbol>
  <symbol id="i-redo" viewBox="0 0 24 24"><path d="M20 12a8 8 0 11-2.3-5.6M20 4v5h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></symbol>
  <symbol id="i-gift" viewBox="0 0 24 24"><rect x="3.5" y="9" width="17" height="4" rx="1" fill="currentColor"/><path d="M5 13h14v7a1 1 0 01-1 1H6a1 1 0 01-1-1z" fill="currentColor" opacity=".75"/><path d="M12 9v12M12 9c-1.5-3.5-5.5-4-5.5-1.5S10 9 12 9zm0 0c1.5-3.5 5.5-4 5.5-1.5S14 9 12 9z" fill="none" stroke="var(--on)" stroke-width="1.5"/></symbol>
  <symbol id="i-wa" viewBox="0 0 32 32"><path fill="currentColor" d="M16 3a13 13 0 00-11.2 19.6L3 29l6.6-1.7A13 13 0 1016 3zm0 23.6a10.6 10.6 0 01-5.4-1.5l-.4-.2-3.9 1 1-3.8-.2-.4A10.6 10.6 0 1116 26.6zm5.8-7.9c-.3-.2-1.9-.9-2.2-1s-.5-.2-.7.2-.8 1-1 1.2-.4.2-.7 0a8.7 8.7 0 01-4.3-3.8c-.3-.6.3-.5.9-1.7a.6.6 0 000-.5l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6a1.2 1.2 0 00-.9.4 3.6 3.6 0 00-1.1 2.7 6.3 6.3 0 001.3 3.3 14.4 14.4 0 005.5 4.9c2 .9 2.8.9 3.9.8a3.3 3.3 0 002.1-1.5 2.7 2.7 0 00.2-1.5c-.1-.2-.3-.3-.7-.5z"/></symbol>
  <symbol id="i-phone" viewBox="0 0 24 24"><path d="M6.6 3.5l2.6.4 1.3 4-2 1.6a11 11 0 005.9 5.9l1.6-2 4 1.3.4 2.6a2 2 0 01-2 2.2A16.5 16.5 0 014.3 5.5a2 2 0 012.3-2z" fill="currentColor"/></symbol>
  <symbol id="i-flame" viewBox="0 0 24 24"><path d="M12 2c1 4 5 5.5 5 10.5A5 5 0 017 12.5C7 9.5 9 8 9 5.5c1.5 1 2.2 2.4 2.2 4C13 8 13 5 12 2z" fill="currentColor"/></symbol>
</defs></svg>

<div class="app" id="app">
  <header class="bar" id="bar">
    <div class="bar-s">
      <button class="ib" id="menuBtn" aria-label="القائمة" data-al="menu"><svg><use href="#i-menu"/></svg></button>
      <span class="mini-logo"><img src="../assets/brand/icon-on-dark.svg" alt=""></span>
      <button class="fulfil-btn" id="fulfilBtn"><span id="fulfilLbl">توصيل</span><svg><use href="#i-chev"/></svg></button>
    </div>
    <div class="bar-e">
      <button class="ib txt" id="langBtn" aria-label="Language">EN</button>
      <button class="ib" id="themeBtn" aria-label="الوضع الليلي" data-al="theme"><svg><use href="#i-moon"/></svg></button>
      <button class="ib" id="acctBtn" aria-label="حسابي" data-al="acct"><svg><use href="#i-user"/></svg><span class="dot" id="acctDot" hidden></span></button>
      <button class="ib" id="searchBtn" aria-label="بحث" data-al="search"><svg><use href="#i-search"/></svg></button>
    </div>
  </header>
  <main id="view" tabindex="-1"></main>
  <footer class="powered" id="powered"></footer>
</div>

<div class="cartbar" id="cartbar" hidden></div>
<div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
<a class="wa-fab" id="waFab" target="_blank" rel="noopener" aria-label="WhatsApp"><svg><use href="#i-wa"/></svg></a>
<div class="scrim" id="scrim" hidden></div>
<section class="sheet" id="sheet" role="dialog" aria-modal="true" hidden></section>

<script>window.KJ = <?= json_encode(['cat' => $cat, 's' => $S, 'me' => $m ? member_public($m) : null], JSON_UNESCAPED_UNICODE | JSON_HEX_TAG) ?>;</script>
<script src="../assets/js/promo.js?v=<?= e($v) ?>"></script>
<script src="order.js?v=<?= e($v) ?>"></script>
</body>
</html>
