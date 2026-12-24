<?php
declare(strict_types=1);
require_once __DIR__ . '/inc/logic.php';
require_once __DIR__ . '/inc/member.php';
$cat = catalogue(false);
$S = [
    'name' => setting('store_name_ar'), 'name_en' => setting('store_name_en'), 'phone' => setting('phone'), 'wa' => setting('whatsapp'),
    'addr' => setting('address_ar'), 'addr_en' => setting('address_en'), 'hours' => setting('hours_ar'), 'hours_en' => setting('hours_en'),
    'fee' => (int)setting('delivery_fee', 0), 'min' => (int)setting('online_min', 0), 'open' => (bool)setting('online_open', true),
    'instapay' => setting('instapay_handle'), 'vf' => setting('vfcash_number'), 'pickup' => kj_pickup_ready(), 'map' => (string)setting('map_url', ''),
    'video' => (array)setting('site_video', []) + ['hero' => true, 'reels' => true, 'autoplay' => true],
];
$roast = q1("SELECT r.at, r.level, p.name_ar, p.name_en, p.origin FROM roasts r JOIN products p ON p.id=r.out_product_id WHERE r.kind='roast' ORDER BY r.at DESC, r.id DESC LIMIT 1");
// «دفعة النهارده» only when a roast was really logged today (shop time zone); otherwise the real date as «آخر دفعة تحميص»; no roast at all = no date, no claim.
if (!$roast) { $f = q1("SELECT p.name_ar, p.name_en, p.origin, p.roast level FROM products p JOIN categories c ON c.id=p.cat_id WHERE c.line='coffee' AND p.active=1 ORDER BY p.featured DESC, p.sort LIMIT 1"); $roast = ($f ?: ['name_ar' => 'برازيلي وسط', 'name_en' => 'Brazilian medium', 'origin' => 'البرازيل', 'level' => 'وسط']) + ['at' => null]; }
$batchKey = !$roast['at'] ? 'small_batch' : (substr((string)$roast['at'], 0, 10) === today() ? 'today_batch' : 'last_batch');
$batchAr = ['today_batch' => 'دفعة النهارده', 'last_batch' => 'آخر دفعة تحميص', 'small_batch' => 'بنحمّص على دفعات صغيرة'][$batchKey];
$hero = null;
if ($S['video']['hero']) foreach ($cat['videos'] as $v) if ($v['place'] === 'hero') { $hero = $v; break; }
$m = member();
$wa = preg_replace('/\D+/', '', (string)$S['wa']);
?><!doctype html>
<html lang="ar" dir="rtl" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>كاچو و بن · بن محمص النهارده، كاچو، مكسرات وعسل خام</title>
<meta name="description" content="كاچو و بن: محمصة مصرية بريميوم. بن محمص كل يوم، كاچو ومكسرات، عسل خام، خلطات بن على مزاجك ونقاط على كل طلب.">
<meta name="theme-color" content="#2B1D16">
<link rel="icon" href="assets/brand/favicon.svg">
<link rel="preload" as="image" href="<?= e($hero['poster'] ?? 'assets/img/hero.webp') ?>">
<link rel="stylesheet" href="assets/fonts.css">
<link rel="stylesheet" href="site/site.css?v=<?= KJ_VERSION ?>">
<script>try{var t=localStorage.kjSiteTheme;if(t)document.documentElement.dataset.theme=t;var l=localStorage.kjLang;if(l==='en'){document.documentElement.lang='en';document.documentElement.dir='ltr'}}catch(e){}</script>
</head>
<body>
<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
  <symbol id="i-bean" viewBox="0 0 100 130"><ellipse cx="50" cy="65" rx="42" ry="58" fill="currentColor"/><path d="M58 10c-26 22 8 58-16 110" fill="none" stroke="var(--bg)" stroke-width="7" stroke-linecap="round"/></symbol>
  <symbol id="i-cashew" viewBox="0 0 120 100"><path d="M98 22c14 22 6 58-26 70-30 11-62-2-66-26-3-15 12-20 22-11 11 10 26 14 40 7 14-8 14-24 8-35-4-8 14-18 22-5z" fill="currentColor"/></symbol>
  <symbol id="i-nut" viewBox="0 0 100 100"><path d="M50 8c22 0 40 18 40 42S72 92 50 92 10 74 10 50 28 8 50 8z" fill="currentColor"/><path d="M50 14v72M30 26c8 14 8 34 0 48M70 26c-8 14-8 34 0 48" fill="none" stroke="var(--bg)" stroke-width="4" stroke-linecap="round" opacity=".6"/></symbol>
  <symbol id="i-drop" viewBox="0 0 100 130"><path d="M50 6C36 34 12 58 12 84a38 38 0 0076 0C88 58 64 34 50 6z" fill="currentColor"/></symbol>
  <symbol id="i-box" viewBox="0 0 100 100"><rect x="10" y="34" width="80" height="58" rx="6" fill="currentColor"/><rect x="6" y="22" width="88" height="18" rx="5" fill="currentColor" opacity=".8"/><rect x="45" y="22" width="10" height="70" fill="var(--honey)"/></symbol>
  <symbol id="i-bag" viewBox="0 0 24 24"><path d="M5 8h14l-1.3 11.3a2 2 0 01-2 1.7H8.3a2 2 0 01-2-1.7zM9 8V6.5a3 3 0 016 0V8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></symbol>
  <symbol id="i-user" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M4 21a8 8 0 0116 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></symbol>
  <symbol id="i-moon" viewBox="0 0 24 24"><path d="M21 13A9 9 0 1111 3a7 7 0 0010 10z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></symbol>
  <symbol id="i-search" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M20 20l-4-4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></symbol>
  <symbol id="i-play" viewBox="0 0 24 24"><path d="M8 5.5v13a1 1 0 001.5.9l10.2-6.5a1 1 0 000-1.7L9.5 4.6A1 1 0 008 5.5z" fill="currentColor"/></symbol>
  <symbol id="i-pin" viewBox="0 0 24 24"><path d="M12 22s7-6.6 7-12a7 7 0 10-14 0c0 5.4 7 12 7 12z" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="10" r="2.6" fill="currentColor"/></symbol>
  <symbol id="i-x" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></symbol>
  <symbol id="i-plus" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></symbol>
  <symbol id="i-star" viewBox="0 0 24 24"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" fill="currentColor"/></symbol>
</defs></svg>

<header class="top" id="top">
  <a class="brand" href="#" aria-label="كاچو و بن"><img class="lg-d" src="assets/brand/logo.svg" alt="كاچو و بن"><img class="lg-l" src="assets/brand/logo-light.svg" alt=""></a>
  <nav class="links" aria-label="sections">
    <a href="#menu" data-t="n_menu">المنيو</a>
    <a href="#deals" data-t="n_deals">الباقات</a>
    <a href="#blend" data-t="n_blend">اعمل خلطتك</a>
    <a href="#club" data-t="n_club">نادي كاچو</a>
    <a href="#visit" data-t="n_visit">زورنا</a>
  </nav>
  <div class="tools">
    <button class="ic" id="langBtn" aria-label="Language">EN</button>
    <button class="ic" id="themeBtn" aria-label="Theme"><svg><use href="#i-moon"/></svg></button>
    <button class="acct" id="acctBtn" aria-label="Account"><svg><use href="#i-user"/></svg><span id="acctLbl" data-t="login">حسابي</span></button>
    <button class="bagbtn" id="bagBtn" aria-label="Cart"><svg><use href="#i-bag"/></svg><em id="bagN">0</em></button>
  </div>
</header>

<section class="hero">
  <div class="hero-media">
    <?php if ($hero): ?><video id="heroVid" muted playsinline loop preload="metadata" poster="<?= e($hero['poster'] ?: 'assets/img/hero.webp') ?>" data-src="<?= e($hero['src']) ?>" data-id="<?= (int)$hero['id'] ?>" <?= $S['video']['autoplay'] ? 'data-auto="1"' : '' ?>></video>
    <?php else: ?><img src="assets/img/hero.webp" alt=""><?php endif; ?>
  </div>
  <div class="hero-in">
    <p class="kicker"><span class="dot"></span><span data-t="<?= $S['open'] ? 'open_now' : 'closed_now' ?>"><?= $S['open'] ? 'بنستقبل الطلبات دلوقتي' : 'الطلب الأونلاين مقفول دلوقتي' ?></span></p>
    <h1><span data-t="h1a">بن محمّص النهارده.</span><em data-t="h1b">وكاچو وعسل على مزاجك.</em></h1>
    <p class="lede" data-t="lede">محمصة مصرية بنوزن ونغلف طلبك ساعتها. اختار الوزن، اعمل خلطتك، واجمع نقاط على كل طلب.</p>
    <div class="cta">
      <a class="btn solid" href="#menu" data-t="cta_order">اطلب دلوقتي</a>
      <a class="btn line" href="#blend" data-t="cta_blend">اعمل خلطتك</a>
      <?php if ($hero): ?><button class="btn play" id="heroPlay" aria-label="play"><svg><use href="#i-play"/></svg><span data-t="watch">شوف بنحمص إزاي</span></button><?php endif; ?>
    </div>
  </div>
  <aside class="batch-card">
    <div class="stamp" aria-hidden="true"><svg viewBox="0 0 100 100"><defs><path id="circ" d="M50 50m-38 0a38 38 0 1076 0a38 38 0 10-76 0"/></defs><text><textPath href="#circ"><?= $batchKey === 'today_batch' ? 'ROASTED TODAY' : 'FRESH ROASTED' ?> · KAJO &amp; BON · </textPath></text></svg><b><svg><use href="#i-bean"/></svg></b></div>
    <div>
      <small data-t="<?= $batchKey ?>"><?= e($batchAr) ?></small>
      <strong data-ar="<?= e($roast['name_ar']) ?>" data-en="<?= e($roast['name_en'] ?: $roast['name_ar']) ?>"><?= e($roast['name_ar']) ?></strong>
      <?php if ($roast['at']): ?><span><?= $batchKey === 'today_batch' ? '' : e(date('d/m', strtotime($roast['at']))) . ' · ' ?><?= e(date('H:i', strtotime($roast['at']))) ?></span><?php endif; ?>
    </div>
  </aside>
</section>

<div class="facts">
  <div><small data-t="f_del">التوصيل</small><b><?= $S['fee'] ? e(money($S['fee'])) : '<span data-t="free">مجاني</span>' ?></b></div>
  <?php if ($S['min']): ?><div><small data-t="f_min">أقل طلب</small><b><?= e(money($S['min'])) ?></b></div><?php endif; ?>
  <div><small data-t="f_pick">استلام من المحل</small><?php if ($S['pickup']): ?><b data-t="f_pick2">جاهز في دقايق</b><?php else: ?><b data-t="f_pick3">بعد إعلان عنوان الفرع</b><?php endif; ?></div>
  <div><small data-t="f_pts">نقاط على كل طلب</small><b data-t="f_pts2">تتحول لخصم</b></div>
</div>

<div class="ticker" aria-hidden="true"><div class="ticker-in"><span data-t="tick">بن محمص كل يوم · كاچو على الهادي من غير زيت · مكسرات طازة · عسل خام زي ما هو · خلطتك باسمك · </span><span data-t="tick">بن محمص كل يوم · كاچو على الهادي من غير زيت · مكسرات طازة · عسل خام زي ما هو · خلطتك باسمك · </span></div></div>

<main>
  <section class="menu-wrap" id="menu">
    <div class="sec-head">
      <p class="num">01</p>
      <h2 data-t="menu_h">المنيو</h2>
      <p class="sub" data-t="menu_sub">كل حاجة بالوزن اللي تحبه. الأسعار شاملة، والتوفر من المخزن لحظة بلحظة.</p>
    </div>
    <div class="filterbar" id="filterbar">
      <label class="search"><svg><use href="#i-search"/></svg><input id="q" type="search" dir="auto" autocomplete="off" data-ph="search_ph" placeholder="دوّر على بن، كاچو، عسل…"></label>
      <div class="chips" id="chips"></div>
    </div>
    <div id="menuBody"></div>
    <p class="empty-q" id="noResult" hidden data-t="no_result">مفيش نتايج. جرّب كلمة تانية.</p>
  </section>

  <section class="deals" id="deals" hidden>
    <div class="sec-head light">
      <p class="num">02</p>
      <h2 data-t="deals_h">باقات وعروض</h2>
      <p class="sub" data-t="deals_sub">الخصم بيتحسب لوحده في السلة. ضيف الباقة بضغطة واحدة.</p>
    </div>
    <div class="deal-grid" id="dealGrid"></div>
  </section>

  <section class="blend" id="blend" hidden>
    <div class="sec-head">
      <p class="num">03</p>
      <h2 data-t="blend_h">اعمل خلطتك</h2>
      <p class="sub" data-t="blend_sub">اختار أنواع البن والنسب ودرجة التحميص والطحن. بنحمصها ونطحنها لك، وتتحفظ باسمك في حسابك.</p>
    </div>
    <div class="blend-grid">
      <div class="house" id="houseBlends"></div>
      <div class="builder" id="builder"></div>
    </div>
  </section>

  <section class="reels" id="reels" hidden>
    <div class="sec-head">
      <p class="num">04</p>
      <h2 data-t="reels_h">من جوه المحمصة</h2>
      <p class="sub" data-t="reels_sub">فيديوهات قصيرة من الشغل اليومي. دوس على أي فيديو وشوف المنتج.</p>
    </div>
    <div class="reel-row" id="reelRow"></div>
  </section>

  <section class="club" id="club" hidden>
    <div class="club-copy">
      <p class="num">05</p>
      <h2 data-t="club_h">نادي كاچو</h2>
      <p data-t="club_p">كل طلب بيجمع لك نقاط، والنقاط بتتخصم من طلبك الجاي. وكل ما تشتري أكتر، مستواك يعلى ونقاطك تتضاعف.</p>
      <ul class="earn" id="earnList"></ul>
      <button class="btn solid" id="clubBtn" data-t="club_join">افتح حسابك</button>
    </div>
    <div class="tiers" id="tierList"></div>
  </section>

  <section class="visit" id="visit">
    <div class="visit-copy">
      <p class="num">06</p>
      <h2 data-t="visit_h">زورنا في المحل</h2>
      <dl>
        <div><dt data-t="address">العنوان</dt><dd data-ar="<?= e($S['addr']) ?>" data-en="<?= e($S['addr_en']) ?>"><?= e($S['addr']) ?></dd></div>
        <div><dt data-t="hours">المواعيد</dt><dd data-ar="<?= e($S['hours']) ?>" data-en="<?= e($S['hours_en']) ?>"><?= e($S['hours']) ?></dd></div>
        <div><dt data-t="phone">تليفون وواتساب</dt><dd><a dir="ltr" href="tel:<?= e($S['phone']) ?>"><?= e($S['phone']) ?></a></dd></div>
      </dl>
      <div class="cta"><a class="btn solid" target="_blank" rel="noopener" href="https://wa.me/<?= e($wa) ?>" data-t="cta_wa">كلمنا على واتساب</a></div>
    </div>
    <div class="gift">
      <svg class="gift-ill"><use href="#i-box"/></svg>
      <p class="eyebrow" data-t="gifts_eyebrow">هدايا ومواسم</p>
      <h3 data-t="gifts_h">علب هدايا وياميش رمضان، متغلفة بإيدينا.</h3>
      <p data-t="gifts_p">للشركات والمناسبات: كلمنا على الكميات والتغليف باسم شركتك.</p>
      <a class="btn line" target="_blank" rel="noopener" href="https://wa.me/<?= e($wa) ?>?text=<?= rawurlencode('عايز أسأل عن هدايا الشركات') ?>" data-t="gifts_b2b">اسأل عن هدايا الشركات</a>
    </div>
  </section>
</main>

<footer class="foot">
  <img class="lg-d" src="assets/brand/logo.svg" alt=""><img class="lg-l" src="assets/brand/logo-light.svg" alt="">
  <p data-t="foot">كاچو و بن · محمصة البن والمكسرات والعسل</p>
  <p class="small">© <?= date('Y') ?> · <a href="admin/" data-t="staff">دخول الموظفين</a></p>
</footer>

<button class="bag-pill" id="bagPill" hidden><span class="n" id="pillN">0</span><span data-t="view_cart">السلة</span><b id="pillT"></b></button>

<div class="drawer-wrap" id="drawerWrap" hidden><aside class="drawer" id="drawer" role="dialog" aria-modal="true"></aside></div>
<div class="modal-wrap" id="modalWrap" hidden><div class="modal" id="modal" role="dialog" aria-modal="true"></div></div>
<div class="toast" id="toast" hidden></div>

<script>window.KJ = <?= json_encode(['cat' => $cat, 's' => $S, 'me' => $m ? member_public($m) : null], JSON_UNESCAPED_UNICODE | JSON_HEX_TAG) ?>;</script>
<script src="assets/js/promo.js?v=<?= KJ_VERSION ?>"></script>
<script src="site/site.js?v=<?= KJ_VERSION ?>"></script>
</body>
</html>
