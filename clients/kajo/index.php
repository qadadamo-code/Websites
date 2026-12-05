<?php
declare(strict_types=1);
require_once __DIR__ . '/inc/logic.php';
$cat = catalogue(false);
$S = [
    'name' => setting('store_name_ar'), 'name_en' => setting('store_name_en'), 'phone' => setting('phone'), 'wa' => setting('whatsapp'),
    'addr' => setting('address_ar'), 'addr_en' => setting('address_en'), 'hours' => setting('hours_ar'), 'hours_en' => setting('hours_en'),
    'fee' => (int)setting('delivery_fee', 0), 'min' => (int)setting('online_min', 0), 'open' => (bool)setting('online_open', true),
    'instapay' => setting('instapay_handle'), 'vf' => setting('vfcash_number'),
];
$roast = q1("SELECT r.at, r.level, p.name_ar, p.name_en, p.origin FROM roasts r JOIN products p ON p.id=r.out_product_id WHERE r.kind='roast' ORDER BY r.id DESC LIMIT 1");
if (!$roast) { $f = q1("SELECT p.name_ar, p.name_en, p.origin, p.roast level FROM products p JOIN categories c ON c.id=p.cat_id WHERE c.line='coffee' AND p.active=1 ORDER BY p.featured DESC, p.sort LIMIT 1"); $roast = ($f ?: ['name_ar' => 'برازيلي وسط', 'name_en' => 'Brazilian medium', 'origin' => 'البرازيل', 'level' => 'وسط']) + ['at' => today() . ' 10:30:00']; }
$base = kj_base_path();
?><!doctype html>
<html lang="ar" dir="rtl" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>كاچو و بن · محمصة البن والمكسرات والعسل</title>
<meta name="description" content="كاچو و بن: محمصة مصرية بريميوم. بن محمص على دفعات صغيرة، كاچو ومكسرات، وعسل خام. اطلب أونلاين واستلم من المحل أو يوصلك.">
<meta name="theme-color" content="#2B1D16">
<link rel="icon" href="assets/brand/favicon.svg">
<link rel="stylesheet" href="assets/fonts.css">
<link rel="stylesheet" href="site/site.css?v=<?= KJ_VERSION ?>">
<script>try{var t=localStorage.kjSiteTheme;if(t)document.documentElement.dataset.theme=t;var l=localStorage.kjLang;if(l==='en'){document.documentElement.lang='en';document.documentElement.dir='ltr'}}catch(e){}</script>
</head>
<body>
<svg width="0" height="0" style="position:absolute" aria-hidden="true">
  <defs>
    <symbol id="bean" viewBox="0 0 100 130"><ellipse cx="50" cy="65" rx="42" ry="58" fill="currentColor"/><path d="M58 10c-26 22 8 58-16 110" fill="none" stroke="var(--bean-line,#F4ECDD)" stroke-width="7" stroke-linecap="round"/></symbol>
    <symbol id="cashew" viewBox="0 0 120 100"><path d="M98 22c14 22 6 58-26 70-30 11-62-2-66-26-3-15 12-20 22-11 11 10 26 14 40 7 14-8 14-24 8-35-4-8 14-18 22-5z" fill="currentColor"/></symbol>
    <symbol id="drop" viewBox="0 0 100 130"><path d="M50 6C36 34 12 58 12 84a38 38 0 0076 0C88 58 64 34 50 6z" fill="currentColor"/><path d="M34 86a16 16 0 0016 16" fill="none" stroke="rgba(255,255,255,.5)" stroke-width="6" stroke-linecap="round"/></symbol>
    <symbol id="nut" viewBox="0 0 100 100"><path d="M50 8c22 0 40 18 40 42S72 92 50 92 10 74 10 50 28 8 50 8z" fill="currentColor"/><path d="M50 14v72M30 26c8 14 8 34 0 48M70 26c-8 14-8 34 0 48" fill="none" stroke="var(--bean-line,#F4ECDD)" stroke-width="4" stroke-linecap="round" opacity=".55"/></symbol>
    <symbol id="box" viewBox="0 0 100 100"><rect x="10" y="34" width="80" height="58" rx="6" fill="currentColor"/><rect x="6" y="22" width="88" height="18" rx="5" fill="currentColor" opacity=".85"/><rect x="45" y="22" width="10" height="70" fill="#C8892E"/></symbol>
  </defs>
</svg>

<header class="nav" id="top">
  <a class="nav-logo" href="#top" aria-label="كاچو و بن"><img class="lg-d" src="assets/brand/logo.svg" alt="كاچو و بن"><img class="lg-l" src="assets/brand/logo-light.svg" alt=""></a>
  <nav class="nav-links">
    <a href="#shop" data-t="nav_shop">المنتجات</a><a href="#four" data-t="nav_story">إحنا مين</a><a href="#gifts" data-t="nav_gifts">الهدايا</a><a href="#visit" data-t="nav_visit">زورنا</a>
  </nav>
  <div class="nav-tools">
    <button class="pill" id="langBtn" aria-label="Language">EN</button>
    <button class="pill icon" id="themeBtn" aria-label="Theme"><svg viewBox="0 0 24 24"><path d="M21 13A9 9 0 1111 3a7 7 0 0010 10z"/></svg></button>
    <button class="cart-btn" id="cartBtn"><svg viewBox="0 0 24 24"><path d="M5 8h14l-1.4 11.2a2 2 0 01-2 1.8H8.4a2 2 0 01-2-1.8zM9 8V6a3 3 0 016 0v2"/></svg><span data-t="cart">السلة</span><em id="cartCount">0</em></button>
  </div>
</header>

<main>
  <section class="hero">
    <div class="hero-pattern" aria-hidden="true"></div>
    <div class="hero-copy">
      <p class="eyebrow" data-t="eyebrow">محمصة البن والمكسرات والعسل</p>
      <h1><span data-t="h1a">محمّص النهارده.</span><br><em data-t="h1b">مش من شهر.</em></h1>
      <p class="lead" data-t="lead">بن على دفعات صغيرة، كاچو ومكسرات محمصة على الهادي من غير زيت، وعسل خام. تاريخ التحميص مكتوب على كل كيس.</p>
      <div class="cta"><a class="btn honey" href="#shop" data-t="cta_shop">اطلب دلوقتي</a><a class="btn ghost" target="_blank" rel="noopener" href="https://wa.me/<?= e($S['wa']) ?>?text=<?= rawurlencode('أهلًا كاچو و بن') ?>" data-t="cta_wa">اطلب على واتساب</a></div>
      <ul class="facts"><li><b>4</b><span data-t="f1">حاجات بس، بنعملهم صح</span></li><li><b>100%</b><span data-t="f2">من غير إضافات</span></li><li><b><?= date('d/m') ?></b><span data-t="f3">آخر دفعة اتحمصت</span></li></ul>
    </div>
    <div class="hero-card">
      <div class="ticket">
        <div class="ticket-top"><span data-t="today_batch">دفعة النهارده</span><span class="live"><i></i><span data-t="fresh">طازة</span></span></div>
        <h2 class="t-name" data-ar="<?= e($roast['name_ar']) ?>" data-en="<?= e($roast['name_en'] ?: $roast['name_ar']) ?>"><?= e($roast['name_ar']) ?></h2>
        <dl>
          <div><dt data-t="roast_level">التحميص</dt><dd><?= e($roast['level'] ?: 'وسط') ?></dd></div>
          <div><dt data-t="origin">المصدر</dt><dd><?= e($roast['origin'] ?: '—') ?></dd></div>
          <div><dt data-t="roasted_at">خرجت الساعة</dt><dd><?= e(date('g:i', strtotime($roast['at']))) ?> <?= date('A', strtotime($roast['at'])) === 'AM' ? 'ص' : 'م' ?></dd></div>
          <div><dt data-t="date">التاريخ</dt><dd><?= e(date('d/m/Y', strtotime($roast['at']))) ?></dd></div>
        </dl>
        <div class="ticket-bottom"><img src="assets/brand/icon.svg" alt=""><span data-t="ticket_note">التاريخ ده هتلاقيه مطبوع على الكيس اللي هيوصلك.</span></div>
      </div>
      <div class="seal" aria-hidden="true"><svg viewBox="0 0 200 200"><defs><path id="circ" d="M100,100 m-74,0 a74,74 0 1,1 148,0 a74,74 0 1,1 -148,0"/></defs><text><textPath href="#circ">محمص طازة · ROASTED FRESH · محمص طازة · ROASTED FRESH ·</textPath></text></svg><img src="assets/brand/icon-on-dark.svg" alt=""></div>
    </div>
  </section>

  <section class="four" id="four">
    <div class="sec-head"><p class="eyebrow" data-t="four_eyebrow">محمصة متخصصة، مش سوبر ماركت</p><h2 data-t="four_h">أربع حاجات بس، وبنعملهم صح.</h2></div>
    <div class="four-grid">
      <a class="tile coffee" href="#shop" data-line="coffee"><svg class="ill"><use href="#bean"/></svg><h3 data-t="l_coffee">البن</h3><p data-t="l_coffee_p">تحميص على دفعات صغيرة، والتاريخ على الكيس.</p><span class="more" data-t="see">شوف الأنواع</span></a>
      <a class="tile nuts" href="#shop" data-line="nuts"><svg class="ill"><use href="#cashew"/></svg><h3 data-t="l_cashew">الكاچو</h3><p data-t="l_cashew_p">W240 للضيافة، وW320 للأكل اليومي.</p><span class="more" data-t="see">شوف الأنواع</span></a>
      <a class="tile nuts2" href="#shop" data-line="nuts"><svg class="ill"><use href="#nut"/></svg><h3 data-t="l_nuts">المكسرات</h3><p data-t="l_nuts_p">محمصة على الهادي، من غير زيت.</p><span class="more" data-t="see">شوف الأنواع</span></a>
      <a class="tile honey" href="#shop" data-line="honey"><svg class="ill"><use href="#drop"/></svg><h3 data-t="l_honey">العسل</h3><p data-t="l_honey_p">خام زي ما هو. لو جمّد في البرد، ده دليل مش عيب.</p><span class="more" data-t="see">شوف الأنواع</span></a>
    </div>
    <div class="values"><div><b data-t="v1">نقاء</b><span data-t="v1p">أورجانيك ومن غير أي إضافات.</span></div><div><b data-t="v2">طزاجة</b><span data-t="v2p">بنحمص كل يوم على دفعات صغيرة.</span></div><div><b data-t="v3">أمانة</b><span data-t="v3p">المصدر والوزن والسعر مكتوبين بوضوح.</span></div><div><b data-t="v4">عناية</b><span data-t="v4p">في التحميص والتعبئة والتغليف والخدمة.</span></div></div>
  </section>

  <section class="shop" id="shop">
    <div class="sec-head row"><div><p class="eyebrow" data-t="shop_eyebrow">اطلب أونلاين</p><h2 data-t="shop_h">اختار، وإحنا نوزن ونغلف.</h2></div><p class="muted" data-t="shop_note">الأسعار للكيلو أو للقطعة. اختار الوزن اللي يناسبك.</p></div>
    <div class="chips" id="chips"></div>
    <div class="products" id="products"></div>
  </section>

  <section class="learn">
    <div class="learn-copy"><p class="eyebrow" data-t="learn_eyebrow">اعرف منتجك</p><h2>W240 <span data-t="or">ولا</span> W320؟</h2><p data-t="learn_p">الرقم هو عدد الحبايات في الرطل. كل ما يقل، الحباية تكبر. الكبير للضيافة، والأصغر للأكل اليومي وفي الطبخ.</p></div>
    <div class="learn-vis"><div class="nutc big"><svg><use href="#cashew"/></svg><b>W240</b><span data-t="w240">للضيافة</span></div><div class="nutc"><svg><use href="#cashew"/></svg><b>W320</b><span data-t="w320">للأكل اليومي</span></div></div>
  </section>

  <section class="gifts" id="gifts">
    <div class="gifts-in">
      <div><p class="eyebrow" data-t="gifts_eyebrow">هدايا ومواسم</p><h2 data-t="gifts_h">متغلف بشكل يليق إنه يتقدم هدية.</h2><p data-t="gifts_p">علب كاچو و بن: بن وكاچو وعسل في علبة بني بشريط عسلي. وعلبة الياميش في رمضان، متعبية ومتغلفة بإيدينا. للشركات: كلمنا على الكميات.</p>
        <div class="cta"><a class="btn honey" href="#shop" data-gifts="1" data-t="gifts_cta">شوف العلب</a><a class="btn ghost-l" target="_blank" rel="noopener" href="https://wa.me/<?= e($S['wa']) ?>?text=<?= rawurlencode('عايز أسأل عن هدايا الشركات') ?>" data-t="gifts_b2b">هدايا الشركات</a></div></div>
      <div class="giftbox" aria-hidden="true"><div class="lid"></div><div class="box"><img src="assets/brand/logo-light.svg" alt=""></div><div class="ribbon"></div></div>
    </div>
  </section>

  <section class="steps">
    <div class="sec-head"><p class="eyebrow" data-t="steps_eyebrow">إزاي تطلب</p><h2 data-t="steps_h">اطلب في 3 خطوات.</h2></div>
    <ol><li><b>1</b><span data-t="s1">اختار المنتج والوزن</span></li><li><b>2</b><span data-t="s2">ادفع كاش أو InstaPay أو فودافون كاش</span></li><li><b>3</b><span data-t="s3">استلم من المحل أو يوصلك لحد البيت</span></li></ol>
  </section>

  <section class="visit" id="visit">
    <div><p class="eyebrow" data-t="visit_eyebrow">زورنا</p><h2 data-t="visit_h">ريحة البن هتدلك على المكان.</h2>
      <dl><div><dt data-t="address">العنوان</dt><dd data-ar="<?= e($S['addr']) ?>" data-en="<?= e($S['addr_en']) ?>"><?= e($S['addr']) ?></dd></div><div><dt data-t="hours">المواعيد</dt><dd data-ar="<?= e($S['hours']) ?>" data-en="<?= e($S['hours_en']) ?>"><?= e($S['hours']) ?></dd></div><div><dt data-t="phone">تليفون وواتساب</dt><dd dir="ltr"><a href="tel:<?= e($S['phone']) ?>"><?= e($S['phone']) ?></a></dd></div></dl>
      <a class="btn honey" target="_blank" rel="noopener" href="https://wa.me/<?= e($S['wa']) ?>" data-t="cta_wa">اطلب على واتساب</a></div>
    <div class="visit-card"><img src="assets/brand/logo.svg" alt="كاچو و بن"><p data-t="visit_card">بنكلم بيوت وشباب بيهتموا بالجودة، وبنحب نشوفك في المحل. تذوق مجاني دايمًا.</p></div>
  </section>
</main>

<footer class="foot"><img src="assets/brand/logo-light.svg" alt=""><p data-t="foot">كاچو و بن · محمصة البن والمكسرات والعسل</p><p class="small">© <?= date('Y') ?> · <a href="admin/" class="staff" data-t="staff">دخول الموظفين</a></p></footer>

<div class="drawer" id="drawer" hidden><div class="drawer-in" role="dialog" aria-modal="true">
  <div class="drawer-head"><h3 data-t="your_cart">سلتك</h3><button class="x" data-close aria-label="close">×</button></div>
  <div class="drawer-body" id="cartBody"></div>
  <div class="drawer-foot" id="cartFoot"></div>
</div></div>
<div class="toast" id="toast" hidden></div>

<script>window.KJ = <?= json_encode(['cat' => $cat, 's' => $S], JSON_UNESCAPED_UNICODE) ?>;</script>
<script src="site/site.js?v=<?= KJ_VERSION ?>"></script>
</body>
</html>
