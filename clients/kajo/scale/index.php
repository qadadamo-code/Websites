<?php
declare(strict_types=1);
require_once __DIR__ . '/../inc/logic.php';
$u = user();
if (!$u) { header('Location: ../admin/login.php?next=' . rawurlencode(kj_base_path() . 'scale/')); exit; }
if ((int)$u['must_change']) { header('Location: ../admin/account.php?first=1&next=' . rawurlencode(kj_base_path() . 'scale/')); exit; }
if (!can('scale.use', $u)) { http_response_code(403); exit('مش عندك صلاحية الميزان'); }
header('Cache-Control: no-cache');
?><!doctype html>
<html lang="ar" dir="rtl" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<meta name="theme-color" content="#2B1D16">
<title>محطة الميزان · كاچو و بن</title>
<link rel="icon" href="../assets/brand/favicon.svg">
<link rel="stylesheet" href="../assets/fonts.css">
<script src="../assets/js/i18n.js?v=<?= KJ_VERSION ?>"></script>
<link rel="stylesheet" href="../pos/pos.css?v=<?= KJ_VERSION ?>">
<link rel="stylesheet" href="scale.css?v=<?= KJ_VERSION ?>">
<script>try{if(localStorage.kjTheme==='dark')document.documentElement.dataset.theme='dark'}catch(e){}</script>
</head>
<body>
<div class="sc">
  <header class="bar">
    <div class="brand"><img src="../assets/brand/icon-on-dark.svg" alt=""><div><b>محطة الميزان</b><small><?= e($u['name']) ?></small></div></div>
    <div class="bar-mid"><span class="net" id="scaleState"><i></i><span>الميزان مش متوصل</span></span></div>
    <div class="bar-actions">
      <button class="bar-btn" id="btnConnect"><svg viewBox="0 0 24 24"><path d="M5 20h14l-2-11H7zM12 9V5M9 5h6"/></svg>توصيل الميزان</button>
      <button class="bar-btn" id="btnHistory"><svg viewBox="0 0 24 24"><path d="M12 7v5l3 2M12 21a9 9 0 110-18 9 9 0 010 18z"/></svg>آخر الستيكرات</button>
      <a class="bar-btn" href="../pos/"><svg viewBox="0 0 24 24"><path d="M3 5h18v11H3zM8 20h8M12 16v4"/></svg>الكاشير</a>
      <a class="bar-btn" href="../admin/"><svg viewBox="0 0 24 24"><path d="M3 12l9-8 9 8M5 10v10h14V10"/></svg>الإدارة</a>
    </div>
  </header>
  <section class="sc-cat">
    <div class="cats" id="cats"></div>
    <div class="search"><svg viewBox="0 0 24 24"><path d="M11 18a7 7 0 100-14 7 7 0 000 14zM21 21l-4.3-4.3"/></svg><input id="q" placeholder="ابحث باسم الصنف أو كود الميزان PLU"></div>
    <div class="sc-grid" id="grid"></div>
  </section>
  <section class="sc-panel">
    <div class="sc-prod" id="prod"><p class="muted">اختار صنف من القائمة</p></div>
    <div class="sc-weight">
      <small>الوزن</small>
      <div class="w"><b id="w">0.000</b><span id="wu">كجم</span></div>
      <div class="w-src"><span id="wsrc">يدوي</span><button id="tare">تصفير / Tare</button></div>
    </div>
    <div class="keypad" id="keypad"></div>
    <div class="sc-opts" id="opts"></div>
    <input class="sc-note" id="note" placeholder="ملاحظة على الستيكر (اختياري)">
    <div class="sc-sum" id="sum"></div>
    <div class="sc-print">
      <label>نسخ<input id="copies" type="number" min="1" max="20" value="1"></label>
      <label>المقاس<select id="size"></select></label>
      <button class="btn primary big" id="print">اطبع الستيكر <kbd>Enter</kbd></button>
    </div>
  </section>
</div>
<div class="modal" id="modal" hidden><div class="sheet" id="sheet"></div></div>
<div class="toast" id="toast" hidden></div>
<iframe id="printFrame" title="print" style="position:absolute;width:0;height:0;border:0;left:-9999px"></iframe>
<script src="../assets/vendor/qrcode.js"></script>
<script src="../pos/print.js?v=<?= KJ_VERSION ?>"></script>
<script src="scale.js?v=<?= KJ_VERSION ?>"></script>
</body>
</html>
