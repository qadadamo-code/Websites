<?php
/** Shared shell for the customer sub-pages (track, table QR, pre-order, booking). */
require_once __DIR__ . '/actions.php';
function page_head(string $titleAr, string $titleEn, string $subAr = '', string $subEn = ''): void {
    header('Cache-Control: no-cache');
    header('X-Robots-Tag: noindex');
    ?><!doctype html>
<html lang="ar" dir="rtl" data-theme="dark">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title><?= e($titleAr) ?> | Zaza Cuisine</title>
<meta name="theme-color" content="#0f182d"><meta name="zz-api" content="api/site.php">
<link rel="icon" href="assets/img/logo-navy.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700;800&family=IBM+Plex+Sans+Arabic:wght@300;400;500;600;700&family=Manrope:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="assets/css/style.css?v=31"><link rel="stylesheet" href="assets/css/order.css?v=31"><link rel="stylesheet" href="assets/css/v3.css?v=31">
<script>(function(){try{var l=localStorage.getItem('zaza-lang')||'ar',t=localStorage.getItem('zaza-theme');var h=document.documentElement;h.lang=l;h.dir=l==='en'?'ltr':'rtl';if(t)h.dataset.theme=t;}catch(e){}})();</script>
</head>
<body class="zp">
<header class="zp-hdr">
  <a href="./" aria-label="Zaza Cuisine"><img src="assets/img/logo.svg" alt="Zaza Cuisine" width="40" height="44"></a>
  <div class="grow"><h1 data-ar="<?= e($titleAr) ?>" data-en="<?= e($titleEn) ?>"><?= e($titleAr) ?></h1><p id="zpSub" data-ar="<?= e($subAr) ?>" data-en="<?= e($subEn) ?>"><?= e($subAr) ?></p></div>
  <button class="pill" id="langBtn" type="button" aria-label="Language"><span class="ar-only">EN</span><span class="en-only">ع</span></button>
  <button class="pill icon" id="themeBtn" type="button" aria-label="Day / Night"><svg class="i-sun" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.2"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/></svg><svg class="i-moon" viewBox="0 0 24 24"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg></button>
</header>
<main class="zp-main" id="zpMain">
<?php
}
function page_foot(string $script): void {
    ?>
</main>
<script src="assets/js/order.js?v=31"></script>
<script src="assets/js/account.js?v=31"></script>
<script>
(function(){
  var h=document.documentElement;
  function paint(){ document.querySelectorAll('[data-en][data-ar]').forEach(function(el){ el.textContent = h.lang==='en' ? el.dataset.en : el.dataset.ar; }); }
  paint();
  document.getElementById('langBtn').addEventListener('click',function(){ var l=h.lang==='en'?'ar':'en'; h.lang=l; h.dir=l==='en'?'ltr':'rtl'; try{localStorage.setItem('zaza-lang',l)}catch(e){} paint(); document.dispatchEvent(new CustomEvent('zaza:lang',{detail:l})); });
  document.getElementById('themeBtn').addEventListener('click',function(){ h.dataset.theme=h.dataset.theme==='dark'?'light':'dark'; try{localStorage.setItem('zaza-theme',h.dataset.theme)}catch(e){} });
})();
</script>
<script src="assets/js/pages.js?v=31"></script>
<script>ZPage.<?= $script ?>();</script>
</body></html>
<?php
}
