/* Kajo & Bon · online ordering app (Menux-style). Data: window.KJ (catalogue + settings + member).
   Server is the source of truth: every cart is re-priced by api/shop.php?a=quote and every order by ?a=order. */
(function () {
  'use strict';
  var KJ = window.KJ || {}, CAT = KJ.cat || {}, S = KJ.s || {}, ME = KJ.me || null;
  var CATS = CAT.categories || [], OFFERS = CAT.offers || [], LOY = CAT.loyalty || {}, MODE = CAT.stock_mode || 'soldout';
  var CATIDS = {}; CATS.forEach(function (c) { CATIDS[c.id] = 1; });
  var PRODS = (CAT.products || []).filter(function (p) { return CATIDS[p.cat]; });
  var html = document.documentElement, $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var lang = html.lang === 'en' ? 'en' : 'ar';

  /* ---------------- strings ---------------- */
  var U = {
    ar: {
      delivery: 'توصيل', pickup: 'استلام من الفرع', pick_soon: 'الاستلام من الفرع هيتفتح أول ما نعلن عنوان الفرع', how_title: 'حدد طريقة الطلب', open: 'مفتوح', closed: 'مقفول دلوقتي', cats: 'قائمة التصنيفات', menu_all: 'القائمة',
      deals: 'عروض النهارده', best: 'الأكثر طلباً', again: 'اطلب تاني', again_p: 'نفس طلبك اللي فات بضغطة', add_again: 'أضف للسلة',
      from: 'من', items_n: '%n عناصر', item1: 'عنصر واحد', checkout: 'إتمام الطلب', added: 'تم الإضافة للسلة بنجاح', updated: 'اتعدلت في السلة',
      size: 'الحجم', choose: 'اختار', required: 'مطلوب', optional: 'اختياري', note_item: 'ملاحظة على الصنف', note_ph: 'مثلاً: طحن متوسط، بدون ملح…', add_n: 'إضافة %n للسلة', save_n: 'حفظ التعديل',
      out: 'خلصت', soon: 'هيرجع قريب', tier_hint: 'وفّر %p% لما تطلب %q أو أكتر من الصنف ده', origin: 'المنشأ', roast: 'التحميص', per_kg: 'الكيلو',
      cart: 'السلة', eta_d: 'الوقت المتوقع للتوصيل: %n دقيقة', eta_p: 'هيكون جاهز للاستلام خلال %n دقيقة', empty: 'السلة فاضية', empty_p: 'ابدأ من المنيو واختار اللي على مزاجك', browse: 'تصفح المنيو',
      may_like: 'ممكن يعجبك كمان', notes: 'ملاحظات للطلب', coupon: 'عندك كود خصم؟', apply: 'تطبيق', coupon_ok: 'الكود اتطبق', sub: 'المجموع', disc: 'الخصم', fee: 'التوصيل', free: 'مجاني', total: 'الإجمالي', pts_disc: 'خصم النقاط',
      free_left: 'فاضلك %a وتاخد توصيل مجاني', free_ok: 'مبروك! التوصيل عليك مجاني', min: 'أقل طلب أونلاين %a', closed_msg: 'الطلب أونلاين مقفول دلوقتي، جرّب بعد شوية',
      info: 'معلوماتك', info_p: 'بتسجيلك نعبّي بياناتك تلقائياً ونحفظ طلباتك ونقاطك', login: 'الدخول بالموبايل', as: 'هتطلب باسم', switch_acc: 'تغيير',
      deliver_to: 'التوصيل إلى', add_addr: 'أضف عنوان التوصيل', add: 'إضافة', addr_full: 'العنوان بالكامل (المنطقة والشارع)', building: 'المبنى', floor: 'الدور', apt: 'الشقة', landmark: 'علامة مميزة',
      locate: 'حدد موقعي', located: 'تم تحديد موقعك', locating: 'بنحدد موقعك…', loc_err: 'معرفناش نحدد موقعك، اكتب العنوان', new_addr: 'عنوان جديد', save_addr: 'احفظ العنوان في حسابي',
      pick_from: 'هتستلم من', name: 'الاسم كاملاً', phone: 'رقم الموبايل', pay: 'طريقة الدفع', cash_d: 'كاش عند الاستلام', cash_p: 'كاش في الفرع', instapay: 'InstaPay', vfcash: 'فودافون كاش',
      pay_to: 'حوّل على', then_upload: 'وارفع صورة التحويل هنا أو ابعتها واتساب', proof: 'صورة إيصال التحويل', use_pts: 'استخدم نقاطك', pts_have: 'معاك %n نقطة', pts_use: '%n نقطة = خصم %a',
      place: 'اكمال الطلب', sending: 'بنبعت طلبك…', e_contact: 'اكتب اسمك ورقم موبايل صحيح', e_phone: 'رقم الموبايل مش صحيح. اكتب رقم مصري 11 رقم يبدأ بـ 010 أو 011 أو 012 أو 015', e_addr: 'اكتب العنوان ورقم المبنى أو حدد موقعك', e_stock: 'الكمية مش متاحة:', have: 'المتاح',
      e_server: 'حصلت مشكلة، جرّب تاني', e_rate: 'طلبات كتير، استنى شوية', e_empty: 'السلة فاضية',
      done_h: 'طلبك وصلنا!', done_p: 'هنكلمك نأكد الطلب في أقرب وقت', order_no: 'رقم الطلب', earned: 'كسبت %n نقطة', track: 'تتبع الطلب', new_order: 'اطلب تاني', wa_send: 'ابعت إيصال الدفع واتساب',
      st_pending: 'استلمنا طلبك', st_accepted: 'اتأكد وبيتجهز', st_ready: 'جاهز', st_ready_p: 'جاهز للاستلام', st_out: 'خرج للتوصيل', st_paid: 'اتسلم', st_cancelled: 'اتلغى', st_void: 'اتلغى', st_refund: 'اترد',
      sub_pending: 'هنراجعه حالاً', sub_accepted: 'بنحمص ونوزن ونغلف', sub_ready: 'مستني المندوب', sub_ready_p: 'تعالى استلمه', sub_out: 'المندوب في الطريق', sub_paid: 'بالهنا والشفا',
      driver: 'المندوب', where: 'مكانه دلوقتي', no_order: 'مفيش طلب نتتبعه', home: 'الرئيسية', my: 'حسابي وطلباتي', last_track: 'تتبع آخر طلب', hours: 'مواعيد العمل', about: 'نبذة عنا', loc: 'الموقع', rate: 'قيّم تجربتك', share: 'مشاركة', call: 'اتصل بينا', menu: 'القائمة',
      about_p: 'كاچو و بن محمصة مصرية بريميوم: بن بنحمصه كل يوم وعليه تاريخ التحميص والتعبئة، كاچو ومكسرات محمصة طازة، عسل خام، وعلب هدايا. بتطلب بالوزن اللي يناسبك، ونوصلك أو تستلم من الفرع.',
      rate_h: 'رأيك يهمنا', rate_ph: 'اكتب رأيك أو اقتراحك (اختياري)', rate_send: 'ابعت التقييم', thanks: 'شكراً على تقييمك',
      search_ph: 'دوّر على بن، كاچو، عسل…', no_res: 'مفيش نتايج لـ «%q»', popular: 'الأكثر بحثاً',
      acc: 'حسابي', signin: 'دخول', register: 'حساب جديد', pin: 'الرقم السري (4-6 أرقام)', claim: 'كود التفعيل من الكاشير', go_in: 'دخول', create: 'افتح حسابي', bonus: 'وهدية %n نقطة أول ما تفتح حسابك',
      points: 'نقطة', tier_next: 'فاضلك %a وتوصل لمستوى %t', orders: 'طلباتي', addresses: 'عناويني', logout: 'خروج', no_orders: 'لسه مفيش طلبات', reorder: 'اطلب تاني', default: 'الأساسي', del: 'حذف',
      powered: 'صُمّم وطُوّر بواسطة', shared: 'اتنسخ الرابط', g: 'جم', kg: 'كيلو', quarter: 'ربع كيلو', half: 'نص كيلو', pcs: 'قطعة', sale: 'عرض', new: 'جديد', featured: 'الأكثر طلباً',
      call_us: 'كلمنا', wa: 'واتساب', reorder_ok: 'ضفنا طلبك اللي فات للسلة', could: 'افتح حساب ومن طلبك الجاي تكسب نقاط زي الـ %n نقطة دي', unavailable: 'بعض الأصناف مش متاحة دلوقتي'
    },
    en: {
      delivery: 'Delivery', pickup: 'Pickup', pick_soon: 'Store pickup opens once the branch address is announced', how_title: 'How would you like it?', open: 'Open', closed: 'Closed now', cats: 'Categories', menu_all: 'Menu',
      deals: "Today's deals", best: 'Best sellers', again: 'Order again', again_p: 'Your last order in one tap', add_again: 'Add to cart',
      from: 'from', items_n: '%n items', item1: '1 item', checkout: 'Checkout', added: 'Added to cart', updated: 'Cart updated',
      size: 'Size', choose: 'Choose', required: 'Required', optional: 'Optional', note_item: 'Note for this item', note_ph: 'e.g. medium grind, no salt…', add_n: 'Add %n to cart', save_n: 'Save changes',
      out: 'Sold out', soon: 'Back soon', tier_hint: 'Save %p% when you order %q or more', origin: 'Origin', roast: 'Roast', per_kg: 'per kg',
      cart: 'Cart', eta_d: 'Estimated delivery: %n min', eta_p: 'Ready for pickup in %n min', empty: 'Your cart is empty', empty_p: 'Start from the menu and pick what you like', browse: 'Browse menu',
      may_like: 'You may also like', notes: 'Order notes', coupon: 'Have a promo code?', apply: 'Apply', coupon_ok: 'Code applied', sub: 'Subtotal', disc: 'Discount', fee: 'Delivery', free: 'Free', total: 'Total', pts_disc: 'Points discount',
      free_left: '%a more for free delivery', free_ok: 'You got free delivery!', min: 'Minimum online order %a', closed_msg: 'Online ordering is closed right now',
      info: 'Your details', info_p: 'Sign in to autofill your details and keep your orders and points', login: 'Sign in with phone', as: 'Ordering as', switch_acc: 'Change',
      deliver_to: 'Deliver to', add_addr: 'Add a delivery address', add: 'Add', addr_full: 'Full address (area, street)', building: 'Building', floor: 'Floor', apt: 'Apartment', landmark: 'Landmark',
      locate: 'Use my location', located: 'Location set', locating: 'Locating…', loc_err: "Couldn't get your location, type the address", new_addr: 'New address', save_addr: 'Save address to my account',
      pick_from: 'Pick up from', name: 'Full name', phone: 'Mobile number', pay: 'Payment', cash_d: 'Cash on delivery', cash_p: 'Cash at the shop', instapay: 'InstaPay', vfcash: 'Vodafone Cash',
      pay_to: 'Send to', then_upload: 'and upload the receipt here or send it on WhatsApp', proof: 'Transfer receipt', use_pts: 'Use your points', pts_have: 'You have %n points', pts_use: '%n points = %a off',
      place: 'Place order', sending: 'Sending…', e_contact: 'Enter your name and a valid mobile number', e_phone: 'Invalid mobile number. Enter an 11-digit Egyptian mobile starting with 010, 011, 012 or 015', e_addr: 'Enter the address and building, or use your location', e_stock: 'Not enough stock:', have: 'available',
      e_server: 'Something went wrong, try again', e_rate: 'Too many requests, wait a bit', e_empty: 'Your cart is empty',
      done_h: 'Order received!', done_p: "We'll call you to confirm shortly", order_no: 'Order no.', earned: 'You earned %n points', track: 'Track order', new_order: 'Order again', wa_send: 'Send payment receipt on WhatsApp',
      st_pending: 'Order received', st_accepted: 'Confirmed & preparing', st_ready: 'Ready', st_ready_p: 'Ready for pickup', st_out: 'Out for delivery', st_paid: 'Delivered', st_cancelled: 'Cancelled', st_void: 'Cancelled', st_refund: 'Refunded',
      sub_pending: "We're reviewing it", sub_accepted: 'Roasting, weighing, packing', sub_ready: 'Waiting for the driver', sub_ready_p: 'Come pick it up', sub_out: 'Driver on the way', sub_paid: 'Enjoy!',
      driver: 'Driver', where: 'Where is he now', no_order: 'No order to track', home: 'Home', my: 'My account & orders', last_track: 'Track last order', hours: 'Opening hours', about: 'About us', loc: 'Location', rate: 'Rate us', share: 'Share', call: 'Call us', menu: 'Menu',
      about_p: 'Kajo & Bon is a premium Egyptian roastery: coffee roasted daily with roast and pack dates on every bag, freshly roasted cashews and nuts, raw honey and gift boxes. Order by the weight you want, delivered or picked up.',
      rate_h: 'Your opinion matters', rate_ph: 'Write a comment (optional)', rate_send: 'Send rating', thanks: 'Thanks for your rating',
      search_ph: 'Search coffee, cashews, honey…', no_res: 'No results for “%q”', popular: 'Popular',
      acc: 'My account', signin: 'Sign in', register: 'New account', pin: 'PIN (4-6 digits)', claim: 'Activation code from the cashier', go_in: 'Sign in', create: 'Create account', bonus: 'and get %n bonus points',
      points: 'points', tier_next: '%a more to reach %t', orders: 'My orders', addresses: 'My addresses', logout: 'Sign out', no_orders: 'No orders yet', reorder: 'Reorder', default: 'Default', del: 'Delete',
      powered: 'Designed & built by', shared: 'Link copied', g: 'g', kg: 'kg', quarter: '250 g', half: '500 g', pcs: 'pc', sale: 'Sale', new: 'New', featured: 'Best seller',
      call_us: 'Call', wa: 'WhatsApp', reorder_ok: 'Your last order is in the cart', could: 'Create an account to earn points like these %n next time', unavailable: 'Some items are unavailable now'
    }
  };
  var EN_WORDS = { 'الطحن': 'Grind', 'حبوب كاملة': 'Whole beans', 'إسبريسو': 'Espresso', 'فلتر / V60': 'Filter / V60', 'فرنساوي': 'French press', 'تركي ناعم': 'Fine Turkish', 'عرض': 'Sale', 'جديد': 'New', 'الأكثر طلباً': 'Best seller', 'مميز': 'Featured',
    'البرازيل': 'Brazil', 'كولومبيا': 'Colombia', 'إثيوبيا': 'Ethiopia', 'خلطة': 'Blend', 'فاتح': 'Light', 'وسط': 'Medium', 'غامق': 'Dark', 'التغليف': 'Packing', 'عادي': 'Standard', 'هدية': 'Gift wrap' };
  function u(k, rep) { var s = U[lang][k] != null ? U[lang][k] : (U.ar[k] != null ? U.ar[k] : k); if (rep) Object.keys(rep).forEach(function (r) { s = String(s).split('%' + r).join(rep[r]); }); return s; }
  function tr(s) { return lang === 'en' ? (EN_WORDS[s] || s) : s; }
  function nm(o) { return lang === 'en' && o.name_en ? o.name_en : o.name; }

  /* ---------------- helpers ---------------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function money(c) { var v = Math.round(c) / 100, s = v.toLocaleString('en-US', { maximumFractionDigits: 2 }); return lang === 'en' ? 'EGP ' + s : s + ' ج.م'; }
  function store(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } }
  function asset(p) { return !p ? '' : /^(https?:)?\/\//.test(p) || p.charAt(0) === '/' ? p : '../' + p; }
  function byId(id) { for (var i = 0; i < PRODS.length; i++) if (PRODS[i].id === +id) return PRODS[i]; return null; }
  function catById(id) { for (var i = 0; i < CATS.length; i++) if (CATS[i].id === +id) return CATS[i]; return null; }
  function catProds(cid) { return PRODS.filter(function (p) { return p.cat === cid; }); }
  function ico(id) { return '<svg><use href="#' + id + '"/></svg>'; }
  function wlabel(g) { if (g === 250) return u('quarter'); if (g === 500) return u('half'); if (g === 1000) return u('kg'); if (g > 1000 && g % 1000 === 0) return (g / 1000) + ' ' + u('kg'); return g + ' ' + u('g'); }
  function qlabel(q, unit) { return unit === 'kg' ? (q >= 1 ? +q.toFixed(2) + ' ' + u('kg') : Math.round(q * 1000) + ' ' + u('g')) : (+q.toFixed(2)) + ' ' + u('pcs'); }
  function api(path, body) {
    var opt = body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Kajo': '1' }, body: JSON.stringify(body) };
    opt.credentials = 'same-origin';
    return fetch('../api/' + path, opt).then(function (r) { return r.json().catch(function () { return { ok: false, error: u('e_server') }; }); }, function () { return { ok: false, error: u('e_server') }; });
  }
  var toastT;
  function toast(msg, bad) { var t = $('#toast'); t.className = 'toast' + (bad ? ' err' : ''); t.innerHTML = ico(bad ? 'i-x' : 'i-check') + '<span>' + esc(msg) + '</span>'; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, 2300); }
  function norm(s) { return String(s || '').toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/چ/g, 'ج').replace(/ڤ/g, 'ف').replace(/\s+/g, ' ').trim(); }

  /* category artwork: by line + name, falls back to the first product photo */
  function catImage(c) {
    var n = norm(c.name), l = c.line;
    if (l === 'coffee') return /تركي|محوج/.test(n) ? '../assets/order/cat-turkish.webp' : '../assets/order/cat-coffee.webp';
    if (l === 'nuts') return /كاجو|cashew/.test(n + ' ' + (c.name_en || '').toLowerCase()) ? '../assets/order/cat-cashew.webp' : '../assets/order/cat-nuts.webp';
    if (l === 'honey') return '../assets/order/cat-honey.webp';
    if (l === 'gifts') return '../assets/order/cat-gifts.webp';
    var p = catProds(c.id).filter(function (x) { return x.image; })[0];
    return p ? asset(p.image) : '../assets/order/hero.webp';
  }
  function pimg(p) { return p.image ? asset(p.image) : catImage(catById(p.cat) || {}); }

  /* ---------------- pricing (mirrors the server; the server re-prices) ---------------- */
  function unitPrice(p) { return p.sale && p.sale < p.price ? p.sale : p.price; }
  function tierPct(p, q) { var b = 0; (p.tiers || []).forEach(function (t) { if (q + 1e-9 >= +t.min && +t.pct > b) b = +t.pct; }); return Math.min(90, b); }
  function presets(p) { var a = (p.presets && p.presets.length ? p.presets : [100, 250, 500, 1000]).slice(); a.sort(function (x, y) { return x - y; }); return a; }
  function sizePrice(p, g) { return p.unit === 'kg' ? Math.round(unitPrice(p) * g / 1000) : unitPrice(p); }
  function sizeWas(p, g) { return p.unit === 'kg' ? Math.round(p.price * g / 1000) : p.price; }
  function lineCalc(i) {
    var p = byId(i.id); if (!p) return null;
    var q = p.unit === 'kg' ? i.g * i.n / 1000 : i.n, gross = Math.round(unitPrice(p) * q), d = Math.round(gross * tierPct(p, q) / 100);
    return { total: gross - d, gross: gross, qty: q, p: p };
  }
  function soldOut(p) { return (p.out && MODE !== 'allow') || p.block; }

  /* ---------------- state ---------------- */
  var cart = (store('kjoCart') || []).filter(function (i) { return byId(i.id); });
  var fulfil = store('kjFulfil') === 'pickup' && S.pickup !== false ? 'pickup' : 'delivery'; // pickup closed until the branch address is set
  var coupon = store('kjCoupon') || '', note = '', usePts = 0, pay = 'cash';
  var form = store('kjoForm') || {}, loc = null, addrSel = null, addrOpen = false, saveAddr = true;
  var quote = null, quoteKey = '';
  function cartItems() { return cart.map(function (i) { return { id: i.id, g: i.g || 0, n: i.n, o: i.o || '', note: i.note || '' }; }); }
  function saveCart() { store('kjoCart', cart); quote = null; renderCartbar(); }
  function cartCount() { return cart.reduce(function (a, i) { return a + i.n; }, 0); }
  function localSub() { return cart.reduce(function (a, i) { var r = lineCalc(i); return a + (r ? r.total : 0); }, 0); }
  function freeAt() { var fd = OFFERS.filter(function (o) { return o.kind === 'free_delivery' && !o.coupon && (!o.members || ME); })[0]; return fd ? fd.min : 0; }
  function qtyInCart(pid) { return cart.reduce(function (a, i) { return a + (i.id === pid ? i.n : 0); }, 0); }

  /* ---------------- theme / lang / chrome ---------------- */
  function applyChrome() {
    html.lang = lang; html.dir = lang === 'en' ? 'ltr' : 'rtl';
    $('#langBtn').textContent = lang === 'en' ? 'ع' : 'EN';
    $('#themeBtn').innerHTML = ico(html.dataset.theme === 'dark' ? 'i-sun' : 'i-moon');
    $('#fulfilLbl').textContent = u(fulfil);
    $$('[data-al]').forEach(function (b) { b.setAttribute('aria-label', u(b.dataset.al === 'acct' ? 'acc' : b.dataset.al === 'search' ? 'search_ph' : b.dataset.al === 'theme' ? 'menu' : b.dataset.al)); });
    document.title = (lang === 'en' ? 'Order online · ' : 'اطلب أونلاين · ') + (lang === 'en' ? S.name_en : S.name);
    var dot = $('#acctDot'); dot.hidden = !(ME && LOY.enabled); if (ME) dot.textContent = ME.points;
    $('#powered').innerHTML = u('powered') + ' <a href="https://theplanetco.com" target="_blank" rel="noopener">Planet Creative Marketing</a>';
    var wa = String(S.wa || '').replace(/\D+/g, ''); $('#waFab').href = 'https://wa.me/' + wa;
  }
  $('#langBtn').addEventListener('click', function () { lang = lang === 'en' ? 'ar' : 'en'; try { localStorage.kjLang = lang; } catch (e) { } applyChrome(); route(); });
  $('#themeBtn').addEventListener('click', function () { var t = html.dataset.theme === 'dark' ? 'light' : 'dark'; html.dataset.theme = t; try { localStorage.kjSiteTheme = t; } catch (e) { } applyChrome(); });
  $('#searchBtn').addEventListener('click', openSearch);
  $('#acctBtn').addEventListener('click', function () { location.hash = ME ? 'account' : ''; if (!ME) openAuth(); });
  $('#menuBtn').addEventListener('click', openMenu);
  $('#fulfilBtn').addEventListener('click', openFulfil);
  var bar = $('#bar');
  function onScroll() { if (!bar.classList.contains('plain')) bar.classList.toggle('solid', scrollY > 120); if (curView === 'cat') spy(); }
  addEventListener('scroll', function () { requestAnimationFrame(onScroll); }, { passive: true });

  /* ---------------- sheet ---------------- */
  var sheetClose = null;
  function openSheet(inner, onClose) {
    var sh = $('#sheet'); sh.innerHTML = inner; sh.hidden = false; $('#scrim').hidden = false; document.body.style.overflow = 'hidden'; sheetClose = onClose || null;
    sh.onclick = null; return sh;
  }
  function closeSheet() { $('#sheet').hidden = true; $('#scrim').hidden = true; document.body.style.overflow = ''; var f = sheetClose; sheetClose = null; if (f) f(); }
  $('#scrim').addEventListener('click', closeSheet);
  addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('#sheet').hidden) closeSheet(); });
  function sx() { return '<button class="sx" data-close aria-label="close">' + ico('i-x') + '</button>'; }
  document.addEventListener('click', function (e) { if (e.target.closest('[data-close]')) closeSheet(); });

  /* ---------------- views ---------------- */
  var curView = '', view = $('#view');
  function route() {
    var h = decodeURIComponent(location.hash.replace(/^#/, '')), m;
    if (!$('#sheet').hidden && !/^p\//.test(h)) closeSheetSilently();
    stopPoll();
    if ((m = h.match(/^c\/(\d+)/))) return showCat(+m[1]);
    if ((m = h.match(/^p\/(\d+)/))) { if (curView !== 'home' && curView !== 'cat') showHome(); return openProduct(+m[1]); }
    if (h === 'cart') return showCart();
    if (h === 'checkout') return cart.length ? showCheckout() : (location.hash = 'cart');
    if ((m = h.match(/^track=([\w-]+)\.([a-f0-9]+)$/))) { var lo = store('kjLastOrder'); if (!lo || lo.code !== m[1]) { store('kjLastOrder', { code: m[1], k: m[2], at: Date.now() }); lastStatus = 'pending'; lastDriver = null; } history.replaceState(null, '', '#track'); return showTrack(); }
    if (h === 'track') return showTrack();
    if (h === 'account') return ME ? showAccount() : (showHome(), openAuth());
    showHome();
  }
  function closeSheetSilently() { $('#sheet').hidden = true; $('#scrim').hidden = true; document.body.style.overflow = ''; sheetClose = null; }
  addEventListener('hashchange', route);
  function setChrome(v) {
    var changed = curView !== v;
    curView = v;
    if (changed && v !== 'home' && v !== 'cat') scrollTo(0, 0);
    bar.hidden = v !== 'home';
    bar.classList.remove('plain'); bar.classList.toggle('solid', scrollY > 120);
    $('#powered').hidden = !(v === 'home' || v === 'cat');
    renderCartbar();
  }

  /* --- home --- */
  function showHome() {
    var keep = curView === 'home';
    setChrome('home');
    var deals = OFFERS.filter(function (o) { return o.banner && (!o.members || ME); });
    var feat = PRODS.filter(function (p) { return p.featured || p.badge; }); if (feat.length < 4) feat = feat.concat(PRODS.filter(function (p) { return feat.indexOf(p) < 0; })).slice(0, 8);
    var last = lastCart();
    var h = '<div class="hero"><img class="ph" src="../assets/order/hero.webp" alt="" fetchpriority="high"><img class="wordmark" src="../assets/brand/logo-light.svg" alt="' + esc(lang === 'en' ? S.name_en : S.name) + '"></div>' +
      '<div class="store"><div class="badge-logo"><img src="../assets/brand/logo-light.svg" alt=""></div><div class="store-txt"><h1>' + esc(lang === 'en' ? S.name_en : S.name) + ' <small>' + esc(lang === 'en' ? S.name : S.name_en) + '</small></h1><p>' + (lang === 'en' ? 'Coffee • Cashews • Nuts • Raw honey • Gifts' : 'بن محمص • كاچو • مكسرات • عسل خام • هدايا') + '</p></div>' +
      '<span class="open-pill' + (S.open ? '' : ' closed') + '">' + u(S.open ? 'open' : 'closed') + '</span></div>' +
      '<div class="facts"><span class="fact">' + ico(fulfil === 'delivery' ? 'i-scooter' : 'i-store') + (fulfil === 'delivery' ? u('eta_d', { n: '<b>' + (S.eta || 60) + '</b>' }) : u('eta_p', { n: '<b>' + (S.eta_pickup || 20) + '</b>' })) + '</span>' +
      (fulfil === 'delivery' && S.fee ? '<span class="fact">' + ico('i-receipt') + u('fee') + ' <b>' + money(S.fee) + '</b></span>' : '') +
      (freeAt() ? '<span class="fact">' + ico('i-gift') + esc(lang === 'en' ? 'Free delivery over ' + money(freeAt()) : 'توصيل مجاني فوق ' + money(freeAt())) + '</span>' : '') +
      (LOY.enabled ? '<span class="fact">' + ico('i-star') + (lang === 'en' ? 'Points on every order' : 'نقاط على كل طلب') + '</span>' : '') + '</div>' +
      (last ? '<div class="sec"><div class="again"><span class="ic">' + ico('i-redo') + '</span><div><b>' + u('again') + '</b><small>' + esc(last.map(function (i) { var p = byId(i.id); return p ? nm(p) : ''; }).filter(Boolean).join('، ')) + '</small></div><button class="btn-s" data-again>' + u('add_again') + '</button></div></div>' : '') +
      (deals.length ? '<div class="sec"><div class="sec-h"><h2>' + u('deals') + '</h2></div><div class="deals">' + deals.map(dealCard).join('') + '</div></div>' : '') +
      '<div class="sec"><div class="sec-h"><h2>' + u('cats') + '</h2></div><div class="cats">' + CATS.map(function (c) {
        var n = catProds(c.id).length; if (!n) return '';
        return '<a class="cat" href="#c/' + c.id + '"><img src="' + catImage(c) + '" alt="" loading="lazy"><em>' + n + ' ' + (lang === 'en' ? 'items' : 'صنف') + '</em><span>' + esc(nm(c)) + '</span></a>';
      }).join('') + '</div></div>' +
      (feat.length ? '<div class="sec"><div class="sec-h"><h2>' + u('best') + '</h2></div><div class="row">' + feat.slice(0, 10).map(card).join('') + '</div></div>' : '');
    view.innerHTML = h;
    if (!keep) scrollTo(0, 0);
    view.onclick = homeClick;
  }
  function dealCard(o) {
    return '<button class="deal" data-deal="' + o.id + '"><b>' + esc(nm(o)) + '</b>' + (o.desc || o.desc_en ? '<small>' + esc(lang === 'en' ? o.desc_en || o.desc : o.desc) + '</small>' : (o.min ? '<small>' + (lang === 'en' ? 'Orders over ' : 'للطلبات فوق ') + money(o.min) + '</small>' : '')) +
      (o.coupon && o.code ? '<span class="code" dir="ltr">' + esc(o.code) + '</span>' : '') + '<svg class="bg"><use href="#' + (o.kind === 'free_delivery' ? 'i-scooter' : o.kind === 'bundle' ? 'i-gift' : 'i-star') + '"/></svg></button>';
  }
  function homeClick(e) {
    var a = e.target.closest('[data-again]'); if (a) { reorder(lastCart()); return; }
    var d = e.target.closest('[data-deal]'); if (d) { dealOpen(+d.dataset.deal); return; }
    cardClick(e);
  }
  function dealOpen(id) {
    var o = OFFERS.filter(function (x) { return x.id === id; })[0]; if (!o) return;
    if (o.kind === 'bundle' && o.rules && o.rules.items) {
      o.rules.items.forEach(function (it) { var p = byId(it.pid); if (!p || soldOut(p)) return; var g = p.unit === 'kg' ? Math.round(it.qty * 1000) : 0; addLine({ id: p.id, g: p.unit === 'kg' ? fit(p, g).g : 0, n: p.unit === 'kg' ? fit(p, g).n : Math.max(1, Math.round(it.qty)), o: '', note: '' }); });
      toast(u('added')); return;
    }
    if (o.code) { coupon = String(o.code).toUpperCase(); store('kjCoupon', coupon); toast(u('coupon_ok') + ': ' + coupon); return; }
    if (o.scope === 'cat' && o.target) location.hash = 'c/' + o.target;
    else if (o.scope === 'product' && o.target) location.hash = 'p/' + o.target;
  }
  function fit(p, g) {
    var pr = presets(p).slice().reverse();
    if (pr.indexOf(g) >= 0) return { g: g, n: 1 };
    for (var k = 0; k < pr.length; k++) if (g % pr[k] === 0) return { g: pr[k], n: g / pr[k] };
    var s = pr[pr.length - 1] || 250; return { g: s, n: Math.max(1, Math.ceil(g / s)) };
  }

  /* --- product card --- */
  function card(p) {
    var out = soldOut(p), q = qtyInCart(p.id), pr;
    if (p.unit === 'kg') { var ps = presets(p); pr = money(sizePrice(p, ps[0])) + (ps.length > 1 ? '  -  ' + money(sizePrice(p, ps[ps.length - 1])) : ''); }
    else pr = money(unitPrice(p)) + (p.sale && p.sale < p.price ? '<s>' + money(p.price) + '</s>' : '');
    var tag = p.sale && p.sale < p.price ? '<span class="tag sale">' + u('sale') + '</span>' : p.badge ? '<span class="tag' + (p.badge === 'جديد' ? ' new' : '') + '">' + esc(tr(p.badge)) + '</span>' : '';
    return '<button class="pc' + (out ? ' out' : '') + '" data-p="' + p.id + '"><div class="im" data-out="' + esc(u('out')) + '">' + tag + '<img src="' + pimg(p) + '" alt="" loading="lazy"></div>' +
      '<div class="nm">' + (q ? '<span class="qn">' + q + '×</span>' : '') + '<span>' + esc(nm(p)) + '</span></div><div class="pr">' + pr + '</div>' + (out ? '' : '<i class="add">' + ico('i-plus') + '</i>') + '</button>';
  }
  function cardClick(e) { var c = e.target.closest('[data-p]'); if (c) { e.preventDefault(); openProduct(+c.dataset.p); } }

  /* --- category page --- */
  var spyLock = 0;
  function showCat(cid) {
    var c = catById(cid); if (!c) { location.hash = ''; return; }
    setChrome('cat');
    view.innerHTML = '<div class="cbar"><div class="cbar-top"><a class="ib back" href="#" aria-label="' + u('home') + '">' + ico('i-back') + '</a><h1 id="cTitle">' + esc(nm(c)) + '</h1><button class="ib" data-search aria-label="search">' + ico('i-search') + '</button></div>' +
      '<div class="chips" id="chips"><a class="chip" href="#"><i>' + ico('i-grid') + '</i><span>' + u('menu_all') + '</span></a>' + CATS.map(function (x) {
        if (!catProds(x.id).length) return '';
        return '<a class="chip' + (x.id === cid ? ' on' : '') + '" data-chip="' + x.id + '" href="#c/' + x.id + '"><i><img src="' + catImage(x) + '" alt=""></i><span>' + esc(nm(x)) + '</span></a>';
      }).join('') + '</div></div>' +
      CATS.map(function (x) {
        var ps = catProds(x.id); if (!ps.length) return '';
        ps = ps.slice().sort(function (a, b) { return soldOut(a) - soldOut(b); });
        return '<section class="csec" id="sec-' + x.id + '" data-sec="' + x.id + '"><h2>' + esc(nm(x)) + '</h2><div class="grid">' + ps.map(card).join('') + '</div></section>';
      }).join('');
    view.onclick = function (e) {
      if (e.target.closest('[data-search]')) { openSearch(); return; }
      var ch = e.target.closest('[data-chip]'); if (ch) { e.preventDefault(); jumpTo(+ch.dataset.chip); history.replaceState(null, '', '#c/' + ch.dataset.chip); return; }
      cardClick(e);
    };
    jumpTo(cid, true);
  }
  function jumpTo(cid, instant) {
    var s = $('#sec-' + cid); if (!s) return;
    var y = s.getBoundingClientRect().top + scrollY - ($('.cbar').offsetHeight + 4);
    if (cid === CATS.filter(function (x) { return catProds(x.id).length; })[0].id) y = 0;
    spyLock = Date.now() + 700; markChip(cid);
    scrollTo({ top: y, behavior: instant ? 'auto' : 'smooth' });
  }
  function markChip(cid) {
    $$('[data-chip]').forEach(function (c) { var on = +c.dataset.chip === cid; c.classList.toggle('on', on); if (on) { var box = $('#chips'), l = c.offsetLeft - box.clientWidth / 2 + c.clientWidth / 2; box.scrollTo({ left: l, behavior: 'smooth' }); } });
    var c = catById(cid); if (c && $('#cTitle')) $('#cTitle').textContent = nm(c);
  }
  function spy() {
    if (Date.now() < spyLock) return;
    var off = ($('.cbar') ? $('.cbar').offsetHeight : 150) + 30, cur = null;
    $$('[data-sec]').forEach(function (s) { if (s.getBoundingClientRect().top - off <= 0) cur = +s.dataset.sec; });
    if (cur == null) { var f = $('[data-sec]'); if (f) cur = +f.dataset.sec; }
    var on = $('.chip.on'); if (cur != null && (!on || +on.dataset.chip !== cur)) { markChip(cur); history.replaceState(null, '', '#c/' + cur); }
  }

  /* --- product sheet --- */
  var ps = null;
  function openProduct(pid, editIdx) {
    var p = byId(pid); if (!p) return;
    var ed = editIdx != null ? cart[editIdx] : null, pr = presets(p);
    ps = { p: p, g: ed ? ed.g : (p.unit === 'kg' ? (pr.indexOf(250) >= 0 ? 250 : pr[0]) : 0), n: ed ? ed.n : 1, opts: {}, note: ed ? ed.note || '' : '', edit: editIdx };
    if (ed && ed.o) { var parts = ed.o.split(' · '); (p.options || []).forEach(function (g, gi) { g.choices.forEach(function (ch) { if (parts.indexOf(typeof ch === 'string' ? ch : ch.name) >= 0) ps.opts[gi] = typeof ch === 'string' ? ch : ch.name; }); }); }
    (p.options || []).forEach(function (g, gi) { if (ps.opts[gi] == null && g.choices && g.choices.length) ps.opts[gi] = typeof g.choices[0] === 'string' ? g.choices[0] : g.choices[0].name; });
    var back = location.hash;
    drawProduct();
    sheetClose = function () { ps = null; if (/^#p\//.test(location.hash)) history.replaceState(null, '', curView === 'cat' ? '#c/' + p.cat : '#'); };
    if (!/^#p\//.test(back) && curView === 'home') history.replaceState(null, '', '#p/' + p.id);
  }
  function drawProduct() {
    var p = ps.p, out = soldOut(p), pr = presets(p);
    var meta = [];
    if (p.origin) meta.push('<span class="meta">' + u('origin') + ': <b>' + esc(tr(p.origin)) + '</b></span>');
    if (p.roast) meta.push('<span class="meta">' + u('roast') + ': <b>' + esc(tr(p.roast)) + '</b></span>');
    if (p.unit === 'kg') meta.push('<span class="meta">' + u('per_kg') + ': <b>' + money(unitPrice(p)) + '</b></span>');
    var tier = (p.tiers || []).slice().sort(function (a, b) { return a.min - b.min; })[0];
    var sizes = p.unit === 'kg' ? '<div class="grp"><h4>' + u('size') + '<small>' + u('required') + '</small></h4>' + pr.map(function (g) {
      var was = sizeWas(p, g), now = sizePrice(p, g);
      return '<button class="opt' + (ps.g === g ? ' on' : '') + '" data-g="' + g + '"><i class="rd"></i><span>' + wlabel(g) + '</span><em>' + money(now) + '</em>' + (was > now ? '<s>' + money(was) + '</s>' : '') + '</button>';
    }).join('') + '</div>' : '';
    var opts = (p.options || []).map(function (g, gi) {
      return '<div class="grp"><h4>' + esc(lang === 'en' && g.name_en ? g.name_en : tr(g.name)) + '<small>' + u('choose') + '</small></h4>' + g.choices.map(function (ch) {
        var c = typeof ch === 'string' ? ch : ch.name;
        return '<button class="opt' + (ps.opts[gi] === c ? ' on' : '') + '" data-og="' + gi + '" data-ov="' + esc(c) + '"><i class="rd"></i><span>' + esc(tr(c)) + '</span></button>';
      }).join('') + '</div>';
    }).join('');
    var total = lineCalc({ id: p.id, g: ps.g, n: ps.n });
    var sh = openSheet(sx() + '<div class="sb"><div class="p-img"><img src="' + pimg(p) + '" alt=""></div><div class="p-body"><h3>' + esc(nm(p)) + '</h3>' +
      ((lang === 'en' ? p.desc_en : p.desc) ? '<p class="d">' + esc(lang === 'en' ? p.desc_en : p.desc) + '</p>' : '') + (meta.length ? '<div class="metas">' + meta.join('') + '</div>' : '') +
      (tier ? '<div class="hint">' + ico('i-flame') + esc(u('tier_hint', { p: tier.pct, q: qlabel(+tier.min, p.unit) })) + '</div>' : '') +
      sizes + opts +
      '<div class="grp"><h4>' + u('note_item') + '<small>' + u('optional') + '</small></h4><textarea class="inp" id="pNote" dir="auto" rows="2" placeholder="' + esc(u('note_ph')) + '">' + esc(ps.note) + '</textarea></div></div></div>' +
      '<div class="sf"><div class="addbar">' + (out ? '<button class="bigbtn center" disabled>' + u('out') + ' · ' + u('soon') + '</button>' :
        '<div class="step"><button data-dn aria-label="-">' + ico('i-minus') + '</button><b>' + ps.n + '</b><button data-up aria-label="+">' + ico('i-plus') + '</button></div>' +
        '<button class="bigbtn" data-addp><span>' + (ps.edit != null ? u('save_n') : u('add_n', { n: ps.n })) + '</span><span class="amt">' + money(total ? total.total : 0) + '</span></button>') + '</div></div>', sheetClose);
    sh.onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.g) { ps.g = +b.dataset.g; keepNote(); drawProduct(); }
      else if (b.dataset.og != null) { ps.opts[b.dataset.og] = b.dataset.ov; keepNote(); drawProduct(); }
      else if (b.hasAttribute('data-up')) { ps.n = Math.min(50, ps.n + 1); keepNote(); drawProduct(); }
      else if (b.hasAttribute('data-dn')) { ps.n = Math.max(1, ps.n - 1); keepNote(); drawProduct(); }
      else if (b.hasAttribute('data-addp')) { keepNote(); commitProduct(); }
    };
  }
  function keepNote() { var n = $('#pNote'); if (n) ps.note = n.value.trim().slice(0, 80); }
  function commitProduct() {
    var p = ps.p, o = Object.keys(ps.opts).sort().map(function (k) { return ps.opts[k]; }).join(' · ');
    var line = { id: p.id, g: p.unit === 'kg' ? ps.g : 0, n: ps.n, o: o, note: ps.note };
    var wasEdit = ps.edit != null;
    if (wasEdit) cart.splice(ps.edit, 1, line); else addLine(line, true);
    saveCart(); closeSheet(); toast(wasEdit ? u('updated') : u('added'));
    refreshView();
  }
  function addLine(line, noSave) {
    for (var i = 0; i < cart.length; i++) { var c = cart[i]; if (c.id === line.id && c.g === line.g && (c.o || '') === (line.o || '') && (c.note || '') === (line.note || '')) { c.n = Math.min(50, c.n + line.n); if (!noSave) saveCart(); return; } }
    cart.push(line); if (!noSave) saveCart();
  }
  function refreshView() {
    if (curView === 'cat') { var y = scrollY, cid = +(($('.chip.on') || {}).dataset || {}).chip || 0; $$('[data-p]').forEach(function (el) { var p = byId(+el.dataset.p); if (p) { var t = document.createElement('div'); t.innerHTML = card(p); el.replaceWith(t.firstChild); } }); scrollTo(0, y); }
    else if (curView === 'home') { $$('[data-p]').forEach(function (el) { var p = byId(+el.dataset.p); if (p) { var t = document.createElement('div'); t.innerHTML = card(p); el.replaceWith(t.firstChild); } }); }
    else if (curView === 'cart') showCart();
  }

  /* --- floating cart bar --- */
  function renderCartbar() {
    var b = $('#cartbar'), n = cartCount(), show = n > 0 && (curView === 'home' || curView === 'cat');
    document.body.classList.toggle('has-cart', show);
    if (!show) { b.hidden = true; return; }
    var sub = localSub(), fa = freeAt();
    b.innerHTML = '<span class="bagic">' + ico('i-bag') + '</span><div class="ct"><b>' + (n === 1 ? u('item1') : u('items_n', { n: n })) + '</b><small>' + money(sub) + '</small></div>' +
      '<a class="go" href="#cart">' + u('checkout') + '</a>' + (fa && fulfil === 'delivery' ? '<span class="frb" style="--p:' + Math.min(100, Math.round(sub * 100 / fa)) + '%"><i></i></span>' : '');
    b.hidden = false;
  }

  /* --- quote --- */
  var qt = null;
  function qkey() { return JSON.stringify([cartItems(), coupon, fulfil, usePts, ME ? ME.id : 0]); }
  function requote(cb) {
    clearTimeout(qt);
    if (!cart.length) { quote = null; return; }
    var key = qkey();
    qt = setTimeout(function () {
      fetch('../api/shop.php?a=quote', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: cartItems(), coupon: coupon, fulfil: fulfil, points: usePts }) })
        .then(function (r) { return r.json(); }).then(function (j) { if (!j.ok || key !== qkey()) return; quote = j; quoteKey = key; if (cb) cb(); }).catch(function () { });
    }, 120);
  }
  function Q() { return quote && quoteKey === qkey() ? quote : null; }
  function sumHTML(withFee) {
    var q = Q(), sub = q ? q.sub : localSub(), disc = q ? q.discount : 0, fee = withFee && fulfil === 'delivery' ? (q ? q.fee : S.fee) : 0, pv = q ? q.points_value : 0;
    var promos = q ? (q.promos || []) : [];
    var rows = '<div><span>' + u('sub') + '</span><span>' + money(sub) + '</span></div>' +
      promos.map(function (p) { return '<div class="g"><span>' + esc(lang === 'en' && p.name_en ? p.name_en : p.name) + '</span><span>- ' + money(p.discount) + '</span></div>'; }).join('') +
      (q && q.offer ? '<div class="g"><span>' + esc(lang === 'en' && q.offer.name_en ? q.offer.name_en : q.offer.name) + '</span><span>- ' + money(q.offer.amount) + '</span></div>' : (disc && !promos.length ? '<div class="g"><span>' + u('disc') + '</span><span>- ' + money(disc) + '</span></div>' : '')) +
      (pv ? '<div class="g"><span>' + u('pts_disc') + '</span><span>- ' + money(pv) + '</span></div>' : '') +
      (withFee && fulfil === 'delivery' ? '<div><span>' + u('fee') + '</span><span>' + (fee ? money(fee) : '<b class="g" style="color:var(--ok)">' + u('free') + '</b>') + '</span></div>' : '');
    var total = q ? (withFee ? q.total : q.total - q.fee) : sub;
    return { html: '<div class="sum">' + rows + '<div class="t"><span>' + u('total') + '</span><span>' + money(total) + '</span></div></div>', total: total, q: q };
  }
  function shortHTML() { var q = Q(); if (!q || !q.short || !q.short.length) return ''; return '<p class="msg err">' + u('e_stock') + ' ' + q.short.map(function (s) { return esc((lang === 'en' && s.name_en ? s.name_en : s.name) + ' (' + u('have') + ' ' + qlabel(s.have, s.unit) + ')'); }).join('، ') + '</p>'; }

  /* --- cart page --- */
  function lineHTML(i, ix) {
    var r = lineCalc(i); if (!r) return '';
    var p = r.p, size = p.unit === 'kg' ? wlabel(i.g) : '';
    return '<div class="line"><a class="th" href="#" data-edit="' + ix + '"><img src="' + pimg(p) + '" alt=""></a><div class="li"><b>' + esc(nm(p)) + (size ? ' <small>(' + size + ')</small>' : '') + '</b>' +
      (i.o || i.note ? '<div class="o">' + esc([i.o ? i.o.split(' · ').map(tr).join(' · ') : '', i.note].filter(Boolean).join(' · ')) + '</div>' : '') +
      '<div class="p">' + money(r.total) + (r.gross > r.total ? ' <s style="color:var(--mute);font-weight:400;font-size:12px">' + money(r.gross) + '</s>' : '') + '</div>' +
      '<div class="step sm"><button data-q="' + ix + '" data-d="-1" aria-label="-">' + ico('i-minus') + '</button><b>' + i.n + '</b><button data-q="' + ix + '" data-d="1" aria-label="+">' + ico('i-plus') + '</button></div></div>' +
      '<button class="rm" data-rm="' + ix + '" aria-label="remove">' + ico('i-x') + '</button></div>';
  }
  function showCart() {
    setChrome('cart');
    if (!cart.length) {
      view.innerHTML = '<div class="page"><div class="backrow"><a class="ib back" href="#">' + ico('i-back') + '</a><h1>' + u('cart') + '</h1></div><div class="empty">' + ico('i-bag') + '<h3>' + u('empty') + '</h3><p>' + u('empty_p') + '</p><a class="bigbtn center" style="display:inline-flex;max-width:260px;margin-top:10px" href="#c/' + (CATS[0] ? CATS[0].id : '') + '">' + u('browse') + '</a></div>' + (store('kjLastOrder') ? '<a class="ghost" href="#track">' + ico('i-receipt') + u('last_track') + '</a>' : '') + '</div>';
      view.onclick = null; return;
    }
    var inCartIds = cart.map(function (i) { return i.id; }), inLines = {}; cart.forEach(function (i) { var p = byId(i.id); if (p) inLines[p.cat] = 1; });
    var ups = PRODS.filter(function (p) { return inCartIds.indexOf(p.id) < 0 && !soldOut(p); }).sort(function (a, b) { return (inLines[a.cat] ? 1 : 0) - (inLines[b.cat] ? 1 : 0) || (b.featured || 0) - (a.featured || 0); }).slice(0, 8);
    var s = sumHTML(false), fa = freeAt(), base = s.q ? s.q.sub - s.q.discount : localSub();
    view.innerHTML = '<div class="page"><div class="backrow"><a class="ib back" href="#' + (curCatBack() ? 'c/' + curCatBack() : '') + '">' + ico('i-back') + '</a><h1>' + u('cart') + '</h1></div>' +
      '<div class="card eta">' + ico('i-clock') + (fulfil === 'delivery' ? u('eta_d', { n: S.eta || 60 }) : u('eta_p', { n: S.eta_pickup || 20 })) + '</div>' +
      '<div class="card">' + cart.map(lineHTML).join('') + '</div>' +
      (fa && fulfil === 'delivery' ? '<div class="card freebar">' + (base >= fa ? u('free_ok') : esc(u('free_left', { a: money(fa - base) }))) + '<div class="tr" style="--p:' + Math.min(100, Math.round(base * 100 / fa)) + '%"><i></i></div></div>' : '') +
      (ups.length ? '<span class="lbl">' + u('may_like') + '</span><div class="upsell">' + ups.map(function (p) { return '<button class="us" data-p="' + p.id + '"><img src="' + pimg(p) + '" alt="" loading="lazy"><b>' + esc(nm(p)) + '</b><small>' + (lang === 'en' ? 'from ' : 'من ') + money(p.unit === 'kg' ? sizePrice(p, presets(p)[0]) : unitPrice(p)) + '</small><i>' + ico('i-plus') + '</i></button>'; }).join('') + '</div>' : '') +
      '<label class="lbl" for="oNote">' + u('notes') + ' <small>(' + u('optional') + ')</small></label><textarea class="inp" id="oNote" dir="auto" rows="3">' + esc(note) + '</textarea>' +
      '<label class="lbl" for="cpn">' + u('coupon') + '</label><div class="cpn"><input class="inp" id="cpn" dir="ltr" value="' + esc(coupon) + '" placeholder="KAJO10" autocapitalize="characters"><button id="cpnBtn">' + u('apply') + '</button></div><div id="cpnMsg"></div>' +
      '<div class="card" style="margin-top:14px" id="sumBox">' + s.html + '</div>' + shortHTML() +
      (S.min && localSub() < S.min ? '<p class="msg err">' + esc(u('min', { a: money(S.min) })) + '</p>' : '') + (!S.open ? '<p class="msg err">' + u('closed_msg') + '</p>' : '') +
      '</div><div class="fixbar"><a class="bigbtn" id="goCo" href="#checkout"' + (!S.open || (S.min && localSub() < S.min) ? ' style="pointer-events:none;opacity:.45"' : '') + '><span>' + u('checkout') + '</span><span class="amt" id="cTot">' + money(s.total) + '</span></a></div>';
    paintCoupon();
    $('#oNote').addEventListener('input', function (e) { note = e.target.value; });
    view.onclick = function (e) {
      var q = e.target.closest('[data-q]'); if (q) { var i = cart[+q.dataset.q]; i.n += +q.dataset.d; if (i.n <= 0) cart.splice(+q.dataset.q, 1); saveCart(); showCart(); return; }
      var rm = e.target.closest('[data-rm]'); if (rm) { cart.splice(+rm.dataset.rm, 1); saveCart(); showCart(); return; }
      var ed = e.target.closest('[data-edit]'); if (ed) { e.preventDefault(); openProduct(cart[+ed.dataset.edit].id, +ed.dataset.edit); return; }
      if (e.target.closest('#cpnBtn')) { coupon = $('#cpn').value.trim().toUpperCase(); store('kjCoupon', coupon); quote = null; requote(updCart); return; }
      cardClick(e);
    };
    if (!Q()) requote(updCart);
  }
  function updCart() { if (curView !== 'cart') return; var s = sumHTML(false); $('#sumBox').innerHTML = s.html; $('#cTot').textContent = money(s.total); paintCoupon(); var sh = shortHTML(); if (sh && !$('#sumBox').nextElementSibling.classList.contains('msg')) $('#sumBox').insertAdjacentHTML('afterend', sh); }
  function paintCoupon() { var m = $('#cpnMsg'), q = Q(); if (!m) return; m.innerHTML = q && coupon ? (q.coupon_error ? '<p class="msg err">' + esc(q.coupon_error) + '</p>' : q.coupon ? '<p class="msg ok">' + u('coupon_ok') + '</p>' : '') : ''; }
  var lastCatSeen = 0;
  function curCatBack() { return lastCatSeen; }
  addEventListener('hashchange', function () { var m = location.hash.match(/^#c\/(\d+)/); if (m) lastCatSeen = +m[1]; });

  /* --- checkout --- */
  function defaultAddr() { if (!ME || !ME.addresses.length) return 0; var d = ME.addresses.filter(function (a) { return a.is_default; })[0]; return (d || ME.addresses[0]).id; }
  function keepForm() {
    var f = $('#coForm'); if (!f) return;
    ['name', 'phone', 'full', 'building', 'floor', 'apt', 'landmark'].forEach(function (k) { if (f[k]) form[k] = f[k].value; });
    if (f.save_address) saveAddr = f.save_address.checked;
    store('kjoForm', { name: form.name, phone: form.phone, full: form.full, building: form.building, floor: form.floor, apt: form.apt, landmark: form.landmark });
  }
  function mapFrame(l) { var d = 0.004; return '<div class="mapbox"><iframe loading="lazy" title="map" src="https://www.openstreetmap.org/export/embed.html?bbox=' + (l.lng - d) + '%2C' + (l.lat - d) + '%2C' + (l.lng + d) + '%2C' + (l.lat + d) + '&amp;layer=mapnik&amp;marker=' + l.lat + '%2C' + l.lng + '"></iframe></div>'; }
  function addrText() { return [form.full, form.building ? (lang === 'en' ? 'Bldg ' : 'مبنى ') + form.building : '', form.floor ? (lang === 'en' ? 'Floor ' : 'دور ') + form.floor : '', form.apt ? (lang === 'en' ? 'Apt ' : 'شقة ') + form.apt : '', form.landmark ? (lang === 'en' ? 'Landmark: ' : 'علامة: ') + form.landmark : ''].map(function (s) { return (s || '').trim(); }).filter(Boolean).join('، '); }
  function showCheckout() {
    setChrome('checkout');
    if (addrSel === null) addrSel = defaultAddr();
    var payBtns = [['cash', fulfil === 'delivery' ? u('cash_d') : u('cash_p'), '']].concat(S.instapay ? [['instapay', u('instapay'), S.instapay]] : []).concat(S.vf ? [['vfcash', u('vfcash'), S.vf]] : []);
    var list = ME ? ME.addresses : [], newOpen = addrSel === 0 || !list.length;
    var dest = '';
    if (fulfil === 'delivery') {
      dest = '<span class="lbl">' + u('deliver_to') + '</span>' + list.map(function (a) {
        return '<button type="button" class="addr-opt' + (addrSel === a.id ? ' on' : '') + '" data-as="' + a.id + '">' + ico('i-pin') + '<div><b>' + esc(a.label || u('deliver_to')) + (a.is_default ? ' · ' + u('default') : '') + '</b><small>' + esc(a.text) + '</small></div></button>';
      }).join('') + (list.length ? '<button type="button" class="addr-opt' + (addrSel === 0 ? ' on' : '') + '" data-as="0">' + ico('i-plus') + '<div><b>' + u('new_addr') + '</b></div></button>' : '') +
        (newOpen ? (!list.length ? '<div class="dest">' + ico('i-pin') + '<div><small>' + u('deliver_to') + '</small><b>' + esc(addrText() || u('add_addr')) + '</b></div><button type="button" data-loc>' + (loc ? '✓ ' : '') + u('locate') + '</button></div>' : '') +
          '<div class="flds"><div class="fl full"><label>' + u('addr_full') + ' <i>*</i></label><input class="inp" name="full" dir="auto" autocomplete="street-address" value="' + esc(form.full || '') + '"></div>' +
          '<div class="fl"><label>' + u('building') + ' <i>*</i></label><input class="inp" name="building" dir="auto" value="' + esc(form.building || '') + '"></div>' +
          '<div class="fl"><label>' + u('floor') + ' · ' + u('optional') + '</label><input class="inp" name="floor" dir="auto" value="' + esc(form.floor || '') + '"></div>' +
          '<div class="fl"><label>' + u('apt') + ' · ' + u('optional') + '</label><input class="inp" name="apt" dir="auto" value="' + esc(form.apt || '') + '"></div>' +
          '<div class="fl"><label>' + u('landmark') + ' · ' + u('optional') + '</label><input class="inp" name="landmark" dir="auto" value="' + esc(form.landmark || '') + '"></div></div>' +
          (list.length ? '<div class="locrow"><button type="button" class="locbtn' + (loc ? ' on' : '') + '" data-loc>' + ico('i-gps') + (loc ? u('located') : u('locate')) + '</button></div>' : '') +
          (loc ? mapFrame(loc) : '') + (ME ? '<label class="chk"><input type="checkbox" name="save_address"' + (saveAddr ? ' checked' : '') + '>' + u('save_addr') + '</label>' : '') : '');
    } else {
      dest = '<span class="lbl">' + u('pick_from') + '</span><div class="dest">' + ico('i-store') + '<div><small>' + esc(lang === 'en' ? S.name_en : S.name) + '</small><b>' + esc(lang === 'en' ? S.addr_en || S.addr : S.addr) + '</b><small>' + esc(lang === 'en' ? S.hours_en || S.hours : S.hours) + '</small></div>' + (S.map ? '<a class="linkbtn" target="_blank" rel="noopener" href="' + esc(S.map) + '">' + u('loc') + '</a>' : '') + '</div>';
    }
    var who = ME ? '<span class="lbl">' + u('as') + '</span><div class="dest">' + ico('i-user') + '<div><b>' + esc(ME.name) + '</b><small dir="ltr" style="text-align:start">' + esc(ME.phone) + '</small></div><button type="button" data-switch>' + u('switch_acc') + '</button></div>'
      : '<label class="lbl">' + u('name') + '</label><input class="inp" name="name" dir="auto" autocomplete="name" value="' + esc(form.name || '') + '">' +
        '<label class="lbl">' + u('phone') + '</label><div class="tel" dir="ltr"><span><b></b>+20</span><input name="phone" inputmode="tel" autocomplete="tel-national" placeholder="1x xxxx xxxx" value="' + esc(form.phone || '') + '"></div>';
    var s = sumHTML(true);
    view.innerHTML = '<div class="page"><div class="backrow"><a class="ib back" href="#cart">' + ico('i-back') + '</a><div style="flex:1"><h1>' + u('info') + '</h1>' + (ME ? '' : '<p>' + u('info_p') + '</p>') + '</div>' + (ME ? '' : '<button class="gbtn" data-auth>' + ico('i-phone') + u('login') + '</button>') + '</div>' +
      '<form id="coForm" autocomplete="on" onsubmit="return false">' +
      '<div class="seg"><button type="button" data-f="delivery" class="' + (fulfil === 'delivery' ? 'on' : '') + '">' + ico('i-scooter') + u('delivery') + '</button><button type="button" data-f="pickup" class="' + (fulfil === 'pickup' ? 'on' : '') + '"' + (S.pickup === false ? ' disabled title="' + esc(u('pick_soon')) + '"' : '') + '>' + ico('i-store') + u('pickup') + '</button></div>' + (S.pickup === false ? '<p class="note" style="margin:6px 0 0;font-size:.85em;color:var(--mute)">' + u('pick_soon') + '</p>' : '') +
      dest + who +
      '<span class="lbl">' + u('pay') + '</span><div class="pay">' + payBtns.map(function (b) { return '<button type="button" data-pay="' + b[0] + '" class="' + (pay === b[0] ? 'on' : '') + '"><i class="rd"></i><span>' + b[1] + '</span>' + (b[2] ? '<small dir="ltr">' + esc(b[2]) + '</small>' : '') + '</button>'; }).join('') + '</div>' +
      (pay !== 'cash' ? '<div class="payinfo">' + u('pay_to') + ' <b dir="ltr">' + esc(pay === 'instapay' ? S.instapay : S.vf) + '</b> ' + u('then_upload') + '</div><label class="lbl">' + u('proof') + ' <small>(' + u('optional') + ')</small></label><input class="inp" type="file" name="proof" accept="image/jpeg,image/png,image/webp">' : '') +
      (ME && LOY.enabled ? '<span class="lbl">' + u('use_pts') + ' <small>' + esc(u('pts_have', { n: ME.points })) + '</small></span><div class="card redeem" id="redeem"></div>' : '') +
      '<input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">' +
      '<div class="card" style="margin-top:16px" id="coSum">' + s.html + '</div>' + shortHTML() + '<p class="msg err" id="coErr" hidden></p></form></div>' +
      '<div class="fixbar"><button class="bigbtn" id="placeBtn"><span>' + u('place') + '</span><span class="amt" id="placeAmt">' + money(s.total) + '</span></button></div>';
    paintRedeem();
    view.onclick = function (e) {
      var b = e.target.closest('button,[data-auth]'); if (!b) return;
      if (b.dataset.f) { if (b.dataset.f === 'pickup' && S.pickup === false) return; keepForm(); fulfil = b.dataset.f; store('kjFulfil', fulfil); applyChrome(); quote = null; showCheckout(); requote(updCo); }
      else if (b.dataset.as != null) { keepForm(); addrSel = +b.dataset.as; showCheckout(); }
      else if (b.hasAttribute('data-loc')) { keepForm(); locate(); }
      else if (b.dataset.pay) { keepForm(); pay = b.dataset.pay; showCheckout(); }
      else if (b.hasAttribute('data-auth') || b.hasAttribute('data-switch')) { keepForm(); openAuth(function () { addrSel = null; showCheckout(); }); }
      else if (b.id === 'placeBtn') placeOrder();
    };
    if (!Q()) requote(updCo);
  }
  function updCo() { if (curView !== 'checkout') return; var s = sumHTML(true); $('#coSum').innerHTML = s.html; $('#placeAmt').textContent = money(s.total); paintRedeem(); }
  function paintRedeem() {
    var box = $('#redeem'); if (!box) return;
    var q = Q(), cap = q ? q.points_cap : 0;
    if (ME.points < (LOY.min || 0) || (q && !cap)) { box.innerHTML = '<small>' + esc(lang === 'en' ? 'Redeem from ' + LOY.min + ' points' : 'تقدر تستخدم النقاط من ' + LOY.min + ' نقطة') + '</small>'; return; }
    if (!q) { box.innerHTML = '<div class="skel" style="height:20px;border-radius:8px"></div>'; return; }
    var v = Math.min(usePts, cap);
    box.innerHTML = '<input type="range" min="0" max="' + cap + '" value="' + v + '" id="ptsR" aria-label="points"><small id="ptsL">' + esc(u('pts_use', { n: v, a: money(v * LOY.value) })) + '</small>';
    $('#ptsR').addEventListener('input', function (e) { $('#ptsL').textContent = u('pts_use', { n: e.target.value, a: money(e.target.value * LOY.value) }); });
    $('#ptsR').addEventListener('change', function (e) { usePts = +e.target.value; requote(updCo); });
  }
  function locate() {
    if (!navigator.geolocation) { toast(u('loc_err'), 1); return; }
    toast(u('locating'));
    navigator.geolocation.getCurrentPosition(function (pos) { loc = { lat: +pos.coords.latitude.toFixed(6), lng: +pos.coords.longitude.toFixed(6) }; toast(u('located')); if (curView === 'checkout') showCheckout(); },
      function () { toast(u('loc_err'), 1); }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
  }
  function normPhone(s) { var d = String(s || '').replace(/[٠-٩]/g, function (c) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(c); }).replace(/\D+/g, ''); if (/^0020\d{10}$/.test(d)) d = d.slice(4); if (/^20\d{10}$/.test(d)) d = '0' + d.slice(2); if (/^1\d{9}$/.test(d)) d = '0' + d; return d; }
  // Same rule as the server (valid_mobile in inc/phase3.php): Egyptian mobile 010/011/012/015 + 8 digits, not all-same digits.
  function validMobile(p) { var m = /^01[0125](\d{8})$/.exec(p || ''); return !!m && !/^(\d)\1{7}$/.test(m[1]); }
  // One idempotency key per checkout: a double tap or a retry after a dropped connection returns the same order instead of a second one.
  function orderIdem() { var k = store('kjIdem'); if (!k) { k = 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, function () { return (Math.random() * 16 | 0).toString(16); }); store('kjIdem', k); } return k; }
  function placeOrder() {
    var f = $('#coForm'), err = $('#coErr'), btn = $('#placeBtn');
    keepForm();
    function fail(msg) { err.textContent = msg; err.hidden = false; btn.disabled = false; btn.firstChild.textContent = u('place'); err.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    var phone = ME ? ME.phone : normPhone(form.phone);
    if (!ME && !(form.name || '').trim()) return fail(u('e_contact'));
    if (!ME && !validMobile(phone)) return fail(u('e_phone'));
    var useSaved = fulfil === 'delivery' && ME && ME.addresses.length && addrSel;
    if (fulfil === 'delivery' && !useSaved && !(((form.full || '').trim().length >= 4 && (form.building || '').trim()) || loc)) return fail(u('e_addr'));
    var fd = new FormData(f);
    ['full', 'building', 'floor', 'apt', 'landmark'].forEach(function (k) { fd.delete(k); });
    fd.set('name', ME ? ME.name : form.name.trim()); fd.set('phone', phone); fd.set('fulfil', fulfil); fd.set('pay', pay); fd.set('coupon', coupon); fd.set('items', JSON.stringify(cartItems())); fd.set('idem', orderIdem()); fd.set('note', note.trim());
    if (useSaved) fd.set('address_id', addrSel);
    else if (fulfil === 'delivery') { var t = addrText(); if (loc) { fd.set('lat', loc.lat); fd.set('lng', loc.lng); } fd.set('address', t || ('https://maps.google.com/?q=' + loc.lat + ',' + loc.lng)); }
    if (ME && saveAddr && !useSaved && fulfil === 'delivery') fd.set('save_address', '1'); else fd.delete('save_address');
    if (ME && usePts) fd.set('points', usePts);
    btn.disabled = true; btn.firstChild.textContent = u('sending'); err.hidden = true;
    fetch('../api/shop.php?a=order', { method: 'POST', credentials: 'same-origin', body: fd }).then(function (r) { return r.json().catch(function () { return { ok: false, error: 'server' }; }); }, function () { return { ok: false, error: 'server' }; }).then(function (j) {
      if (!j.ok) {
        if (j.error === 'stock') { quote = null; requote(updCo); return fail(u('e_stock') + ' ' + (j.short || []).map(function (s) { return (lang === 'en' && s.name_en ? s.name_en : s.name) + ' (' + u('have') + ' ' + qlabel(s.have, s.unit) + ')'; }).join('، ')); }
        return fail(({ contact: u('e_contact'), phone: u('e_phone'), pickup_off: u('pick_soon'), address: u('e_addr'), empty: u('e_empty'), rate: u('e_rate'), closed: u('closed_msg'), min: u('min', { a: money(j.min || S.min || 0) }) })[j.error] || u('e_server'));
      }
      store('kjIdem', '');
      store('kjLastOrder', { code: j.code, k: j.k, total: j.total, pay: pay, earn: ME ? j.earn || 0 : 0, could: ME ? 0 : j.earn || 0, at: Date.now(), fulfil: fulfil });
      store('kjoLastCart', cart);
      cart = []; coupon = ''; usePts = 0; note = ''; loc = null; addrSel = null; store('kjCoupon', ''); saveCart(); lastStatus = 'pending'; lastDriver = null;
      if (ME) api('account.php?a=me').then(function (r) { if (r.ok && r.me) { ME = r.me; applyChrome(); } });
      location.hash = 'track';
    });
  }

  /* --- tracking --- */
  var pollT = null, lastStatus = 'pending', lastDriver = null;
  function stopPoll() { clearTimeout(pollT); pollT = null; }
  function showTrack() {
    setChrome('track');
    var o = store('kjLastOrder');
    if (!o) { view.innerHTML = '<div class="page"><div class="backrow"><a class="ib back" href="#">' + ico('i-back') + '</a><h1>' + u('track') + '</h1></div><div class="empty">' + ico('i-receipt') + '<p>' + u('no_order') + '</p></div></div>'; return; }
    var pick = o.fulfil === 'pickup';
    var steps = pick ? ['pending', 'accepted', 'ready', 'paid'] : ['pending', 'accepted', 'ready', 'out', 'paid'], cur = steps.indexOf(lastStatus === 'out' && pick ? 'ready' : lastStatus);
    var bad = ['cancelled', 'void', 'refund'].indexOf(lastStatus) >= 0;
    var wa = String(S.wa || '').replace(/\D+/g, ''), waTxt = (lang === 'en' ? 'Payment receipt for order ' : 'إيصال الدفع لطلب ') + o.code;
    view.innerHTML = '<div class="page"><div class="backrow"><a class="ib back" href="#">' + ico('i-back') + '</a><h1>' + u('track') + '</h1></div><div class="card done">' +
      '<div class="okc">' + ico('i-check') + '</div><h2>' + u('done_h') + '</h2><p>' + u('done_p') + '</p><small style="color:var(--mute)">' + u('order_no') + '</small><div class="code" dir="ltr">' + esc(o.code) + '</div>' +
      (o.total ? '<p style="color:var(--ink);font-weight:600">' + money(o.total) + '</p>' : '') + (o.earn ? '<p><span class="earned">' + ico('i-star') + esc(u('earned', { n: o.earn })) + '</span></p>' : (o.could && !ME && LOY.enabled ? '<p><button class="earned" data-join>' + ico('i-star') + esc(u('could', { n: o.could })) + '</button></p>' : '')) +
      '<div class="steps">' + (bad ? '<div class="st on now"><i style="background:var(--danger);border-color:var(--danger)">' + ico('i-x') + '</i><div><b>' + u('st_' + lastStatus) + '</b></div></div>' : steps.map(function (s, ix) {
        var k = s === 'ready' && pick ? 'ready_p' : s;
        return '<div class="st' + (ix <= cur ? ' on' : '') + (ix === cur ? ' now' : '') + '"><i>' + ico('i-check') + '</i><div><b>' + u('st_' + k) + '</b><small>' + (ix === cur ? u('sub_' + k) : '') + '</small></div></div>';
      }).join('')) + '</div>' +
      (lastDriver && lastStatus === 'out' ? '<div class="dest" style="text-align:start">' + ico('i-scooter') + '<div><small>' + u('driver') + '</small><b>' + esc(lastDriver.name) + '</b></div>' + (lastDriver.lat ? '<a class="linkbtn" target="_blank" rel="noopener" href="https://maps.google.com/?q=' + lastDriver.lat + ',' + lastDriver.lng + '">' + u('where') + '</a>' : '') + (lastDriver.phone ? ' <a class="linkbtn" dir="ltr" href="tel:' + esc(lastDriver.phone) + '">' + esc(lastDriver.phone) + '</a>' : '') + '</div>' : '') +
      '</div>' + (o.pay && o.pay !== 'cash' ? '<a class="ghost" target="_blank" rel="noopener" href="https://wa.me/' + esc(wa) + '?text=' + encodeURIComponent(waTxt) + '">' + ico('i-wa') + u('wa_send') + '</a>' : '') +
      '<a class="ghost" href="#">' + ico('i-redo') + u('new_order') + '</a></div>';
    view.onclick = function (e) { if (e.target.closest('[data-join]')) openAuth(function () { showTrack(); }); };
    if (o.k) poll();
  }
  function poll() {
    var o = store('kjLastOrder'); if (!o || !o.k) return;
    fetch('../api/shop.php?a=track&c=' + encodeURIComponent(o.code) + '&k=' + encodeURIComponent(o.k)).then(function (r) { return r.json(); }).then(function (j) {
      if (j.ok && (j.order.status !== lastStatus || JSON.stringify(j.order.driver) !== JSON.stringify(lastDriver))) { lastStatus = j.order.status; lastDriver = j.order.driver || null; if (j.order.fulfil) { o.fulfil = j.order.fulfil; store('kjLastOrder', o); } if (curView === 'track') { var y = scrollY; showTrack(); scrollTo(0, y); return; } }
    }).catch(function () { }).then(function () { if (curView === 'track' && !pollT && ['paid', 'cancelled', 'void', 'refund'].indexOf(lastStatus) < 0) pollT = setTimeout(function () { pollT = null; poll(); }, 15000); });
  }

  /* --- reorder --- */
  function lastCart() {
    var c = store('kjoLastCart');
    if (c && c.length) return c.filter(function (i) { return byId(i.id); });
    if (ME && ME.orders && ME.orders.length) {
      var out = []; (ME.orders[0].lines || []).forEach(function (l) {
        var p = l.id && byId(l.id); if (!p) return;
        var parts = String(l.note || '').split(' · '), m = parts[0].match(/^(\d+)\s*×/), o = m ? parts.slice(1).join(' · ') : parts.join(' · ');
        if (p.unit === 'kg') { var f = fit(p, Math.round(l.qty * 1000)); out.push({ id: p.id, g: f.g, n: f.n, o: o, note: '' }); } else out.push({ id: p.id, g: 0, n: Math.max(1, Math.round(l.qty)), o: o, note: '' });
      });
      return out.length ? out : null;
    }
    return null;
  }
  function reorder(lines) {
    if (!lines) return; var skipped = 0;
    lines.forEach(function (i) { var p = byId(i.id); if (!p || soldOut(p)) { skipped++; return; } addLine({ id: i.id, g: i.g, n: i.n, o: i.o || '', note: i.note || '' }, true); });
    saveCart(); toast(skipped ? u('unavailable') : u('reorder_ok'), !!skipped && skipped === lines.length); refreshView();
  }

  /* --- fulfil picker --- */
  function openFulfil() {
    var sh = openSheet('<div class="sh-h"><h3>' + u('how_title') + '</h3><button class="sx" data-close>' + ico('i-x') + '</button></div><div class="sb" style="padding:0 12px 16px">' +
      ['delivery', 'pickup'].map(function (k) { var off = k === 'pickup' && S.pickup === false; return '<button class="opt' + (fulfil === k ? ' on' : '') + '" data-ff="' + k + '"' + (off ? ' disabled style="opacity:.55"' : '') + '>' + ico(k === 'delivery' ? 'i-scooter' : 'i-store') + '<span><b>' + u(k) + '</b><br><small style="color:var(--mute)">' + (k === 'delivery' ? u('eta_d', { n: S.eta || 60 }) + (S.fee ? ' · ' + money(S.fee) : '') : (off ? u('pick_soon') : esc(lang === 'en' ? S.addr_en || S.addr : S.addr))) + '</small></span><i class="rd"></i></button>'; }).join('') + '</div>');
    sh.onclick = function (e) { var b = e.target.closest('[data-ff]'); if (!b || b.disabled) return; fulfil = b.dataset.ff; store('kjFulfil', fulfil); quote = null; applyChrome(); closeSheet(); route(); };
  }

  /* --- side menu --- */
  function openMenu() {
    var wa = String(S.wa || '').replace(/\D+/g, ''), mapUrl = S.map || 'https://maps.google.com/?q=' + encodeURIComponent((S.addr || '') + ' كاچو و بن');
    var sh = openSheet('<div class="menu-h"><h3>' + u('menu') + '</h3><button class="sx" style="position:static;box-shadow:none;background:var(--soft)" data-close>' + ico('i-x') + '</button></div><div class="sb"><div class="menu">' +
      '<a class="mi" href="#" data-close>' + ico('i-home') + '<span>' + u('home') + '</span></a>' +
      '<a class="mi" href="#account" data-mi="acct">' + ico('i-user') + '<span>' + u('my') + '</span>' + (ME && LOY.enabled ? '<em>' + ME.points + ' ' + u('points') + '</em>' : '') + '</a>' +
      (store('kjLastOrder') ? '<a class="mi" href="#track" data-close>' + ico('i-receipt') + '<span>' + u('last_track') + '</span><em dir="ltr">' + esc(store('kjLastOrder').code) + '</em></a>' : '') +
      '<button class="mi" data-mi="rate">' + ico('i-star') + '<span>' + u('rate') + '</span></button>' +
      '<button class="mi" data-mi="hours">' + ico('i-clock') + '<span>' + u('hours') + '</span></button>' +
      '<button class="mi" data-mi="about">' + ico('i-info') + '<span>' + u('about') + '</span></button>' +
      '<a class="mi" target="_blank" rel="noopener" href="' + esc(mapUrl) + '">' + ico('i-pin') + '<span>' + u('loc') + '</span><em>' + esc(lang === 'en' ? S.addr_en || S.addr : S.addr) + '</em></a>' +
      '<button class="mi" data-mi="share">' + ico('i-share') + '<span>' + u('share') + '</span></button>' +
      '</div><div class="socials"><a href="https://wa.me/' + esc(wa) + '" target="_blank" rel="noopener" aria-label="WhatsApp">' + ico('i-wa') + '</a><a href="tel:' + esc(S.phone) + '" aria-label="' + u('call') + '">' + ico('i-phone') + '</a>' +
      '<a href="../" aria-label="site"><img src="../assets/brand/icon-on-dark.svg" alt="" style="width:12px"></a></div></div>');
    sh.onclick = function (e) {
      var b = e.target.closest('[data-mi]'); if (!b) return;
      var k = b.dataset.mi;
      if (k === 'acct') { e.preventDefault(); closeSheet(); if (ME) location.hash = 'account'; else openAuth(); }
      else if (k === 'hours') infoSheet(u('hours'), '<div class="hours"><div><span>' + esc(lang === 'en' ? S.hours_en || S.hours : S.hours) + '</span></div></div><p>' + esc(u('eta_d', { n: S.eta || 60 })) + '</p>');
      else if (k === 'about') infoSheet(u('about'), '<p>' + esc(u('about_p')) + '</p>');
      else if (k === 'rate') rateSheet();
      else if (k === 'share') { var url = location.href.split('#')[0]; if (navigator.share) navigator.share({ title: S.name, url: url }).catch(function () { }); else { (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(function () { toast(u('shared')); }).catch(function () { }); } }
    };
  }
  function infoSheet(title, body) { openSheet('<div class="sh-h"><h3>' + esc(title) + '</h3><button class="sx" data-close>' + ico('i-x') + '</button></div><div class="sb prose">' + body + '</div>'); }
  function rateSheet() {
    var stars = 5;
    function draw() {
      var sh = openSheet('<div class="sh-h"><h3>' + u('rate_h') + '</h3><button class="sx" data-close>' + ico('i-x') + '</button></div><div class="sb" style="padding:0 20px 8px"><div class="stars">' + [1, 2, 3, 4, 5].map(function (n) { return '<button data-star="' + n + '" class="' + (n <= stars ? 'on' : '') + '" aria-label="' + n + '">' + ico('i-star') + '</button>'; }).join('') + '</div>' +
        '<textarea class="inp" id="rateTxt" dir="auto" placeholder="' + esc(u('rate_ph')) + '"></textarea></div><div class="sf"><button class="bigbtn center" data-rsend>' + ico('i-wa') + ' ' + u('rate_send') + '</button></div>');
      sh.onclick = function (e) {
        var s = e.target.closest('[data-star]'); if (s) { var t = $('#rateTxt').value; stars = +s.dataset.star; draw(); $('#rateTxt').value = t; return; }
        if (e.target.closest('[data-rsend]')) { var msg = (lang === 'en' ? 'My rating for Kajo & Bon: ' : 'تقييمي لكاچو و بن: ') + '★★★★★'.slice(0, stars) + '☆☆☆☆☆'.slice(0, 5 - stars) + ($('#rateTxt').value.trim() ? '\n' + $('#rateTxt').value.trim() : ''); window.open('https://wa.me/' + String(S.wa || '').replace(/\D+/g, '') + '?text=' + encodeURIComponent(msg), '_blank', 'noopener'); closeSheet(); toast(u('thanks')); }
      };
    }
    draw();
  }

  /* --- search --- */
  function openSearch() {
    var sh = openSheet('<div class="srch"><div class="wrap">' + ico('i-search') + '<input class="inp" id="sq" dir="auto" type="search" placeholder="' + esc(u('search_ph')) + '" autocomplete="off"></div><button class="sx" style="position:static;box-shadow:none;background:var(--soft)" data-close>' + ico('i-x') + '</button></div><div class="sb sres" id="sres"></div>');
    sh.style.height = '86vh';
    var inp = $('#sq'); setTimeout(function () { inp.focus(); }, 60);
    function draw() {
      var q = norm(inp.value), res;
      if (!q) res = PRODS.filter(function (p) { return p.featured || p.badge; }).concat(PRODS).filter(function (p, i, a) { return a.indexOf(p) === i; }).slice(0, 8);
      else {
        var words = q.split(' ');
        res = PRODS.map(function (p) {
          var c = catById(p.cat) || {}, hay = norm([p.name, p.name_en, p.desc, p.desc_en, p.origin, c.name, c.name_en].join(' ')), sc = 0;
          words.forEach(function (w) { if (hay.indexOf(w) >= 0) sc += norm(p.name).indexOf(w) === 0 ? 3 : norm(p.name + ' ' + p.name_en).indexOf(w) >= 0 ? 2 : 1; else sc -= 10; });
          return { p: p, s: sc };
        }).filter(function (x) { return x.s > 0; }).sort(function (a, b) { return b.s - a.s; }).map(function (x) { return x.p; });
      }
      $('#sres').innerHTML = (!q ? '<span class="lbl" style="margin-top:4px">' + u('popular') + '</span>' : '') + (res.length ? res.map(function (p) {
        return '<button class="sr" data-sp="' + p.id + '"><img src="' + pimg(p) + '" alt="" loading="lazy"><div><b>' + esc(nm(p)) + '</b><small>' + (p.unit === 'kg' ? (lang === 'en' ? 'from ' : 'من ') + money(sizePrice(p, presets(p)[0])) : money(unitPrice(p))) + '</small></div>' + (soldOut(p) ? '<span class="pill">' + u('out') + '</span>' : '') + '</button>';
      }).join('') : '<div class="empty">' + ico('i-search') + '<p>' + esc(u('no_res', { q: inp.value })) + '</p></div>');
    }
    inp.addEventListener('input', draw); draw();
    sh.onclick = function (e) { var b = e.target.closest('[data-sp]'); if (b) { var id = +b.dataset.sp; closeSheetSilently(); openProduct(id); } };
  }

  /* --- auth --- */
  function openAuth(after) {
    var tab = 'login', need = false;
    function draw(msg) {
      var sh = openSheet('<div class="sh-h"><h3>' + u('acc') + '</h3><button class="sx" data-close>' + ico('i-x') + '</button></div><form class="sb" id="authF" style="padding:0 20px 8px" onsubmit="return false">' +
        '<p style="margin:0 0 14px;color:var(--mute);font-size:13.5px">' + u('info_p') + (LOY.signup ? ' ' + esc(u('bonus', { n: LOY.signup })) : '') + '</p>' +
        '<div class="tabs2"><button type="button" data-at="login" class="' + (tab === 'login' ? 'on' : '') + '">' + u('signin') + '</button><button type="button" data-at="register" class="' + (tab === 'register' ? 'on' : '') + '">' + u('register') + '</button></div>' +
        (tab === 'register' ? '<div class="f"><label>' + u('name') + '</label><input class="inp" name="name" dir="auto" autocomplete="name" value="' + esc(form.name || '') + '"></div>' : '') +
        '<div class="f"><label>' + u('phone') + '</label><input class="inp" name="phone" dir="ltr" inputmode="tel" autocomplete="tel" placeholder="01xxxxxxxxx" value="' + esc(form.phone ? normPhone(form.phone) : '') + '"></div>' +
        '<div class="f"><label>' + u('pin') + '</label><input class="inp" name="pin" dir="ltr" type="password" inputmode="numeric" maxlength="6" autocomplete="' + (tab === 'login' ? 'current-password' : 'new-password') + '"></div>' +
        (need ? '<div class="f"><label>' + u('claim') + '</label><input class="inp" name="claim" dir="ltr"></div>' : '') +
        (msg ? '<p class="msg err">' + esc(msg) + '</p>' : '') + '</form><div class="sf"><button class="bigbtn center" data-go>' + (tab === 'login' ? u('go_in') : u('create')) + '</button></div>');
      sh.onclick = function (e) {
        var t = e.target.closest('[data-at]'); if (t) { tab = t.dataset.at; need = false; draw(); return; }
        if (!e.target.closest('[data-go]')) return;
        var f = $('#authF'), body = { phone: normPhone(f.phone.value), pin: f.pin.value.trim() };
        if (tab === 'register') { body.name = f.name.value.trim(); if (f.claim) body.claim = f.claim.value.trim(); }
        var b = e.target.closest('[data-go]'); b.disabled = true;
        api('account.php?a=' + tab, body).then(function (r) {
          b.disabled = false;
          if (!r.ok) { if (r.need_claim) need = true; draw(r.error || u('e_server')); return; }
          ME = r.me; quote = null; applyChrome(); closeSheet(); toast((lang === 'en' ? 'Welcome ' : 'أهلاً ') + (ME.name || '').split(' ')[0]);
          if (after) after(); else if (curView === 'home') showHome();
        });
      };
    }
    draw();
  }

  /* --- account --- */
  function showAccount() {
    setChrome('account');
    var nx = ME.next, sp = ME.spent || 0, pct = nx ? Math.max(4, Math.min(100, Math.round(sp * 100 / (sp + nx.left)))) : 100;
    view.innerHTML = '<div class="page"><div class="backrow"><a class="ib back" href="#">' + ico('i-back') + '</a><div style="flex:1"><h1>' + esc(ME.name || u('acc')) + '</h1><p dir="ltr" style="text-align:start">' + esc(ME.phone) + '</p></div><button class="linkbtn" data-out>' + u('logout') + '</button></div>' +
      (LOY.enabled ? '<div class="tier"><svg class="bg"><use href="#i-star"/></svg><small>' + esc(lang === 'en' ? ME.tier.name_en : ME.tier.name) + '</small><div class="pts">' + ME.points + ' <small style="font-size:14px">' + u('points') + '</small></div><small>= ' + money(ME.points_value) + '</small>' +
        (nx ? '<div class="bar2" style="--p:' + pct + '%"><i></i></div><small style="display:block;margin-top:6px">' + esc(u('tier_next', { a: money(nx.left), t: lang === 'en' ? nx.name_en : nx.name })) + '</small>' : '') + '</div>' : '') +
      '<span class="lbl">' + u('orders') + '</span><div class="card">' + (ME.orders.length ? ME.orders.map(function (o, ix) {
        var st = u('st_' + o.status);
        return '<div class="ord"><div><b dir="ltr">' + esc(o.code) + '</b> <span class="pill' + (o.status === 'paid' ? ' g' : '') + '">' + esc(st) + '</span><small>' + esc(String(o.at).slice(0, 10)) + ' · ' + esc(o.lines.map(function (l) { return l.name; }).join('، ')) + '</small></div><b>' + money(o.total) + '</b>' +
          '<button class="btn-s" data-ro="' + ix + '">' + u('reorder') + '</button></div>';
      }).join('') : '<p style="color:var(--mute);margin:4px 0">' + u('no_orders') + '</p>') + '</div>' +
      (ME.addresses.length ? '<span class="lbl">' + u('addresses') + '</span><div class="card">' + ME.addresses.map(function (a) { return '<div class="ord"><div><b>' + esc(a.label) + (a.is_default ? ' · <span class="pill g">' + u('default') + '</span>' : '') + '</b><small>' + esc(a.text) + '</small></div><button class="linkbtn" data-adel="' + a.id + '">' + u('del') + '</button></div>'; }).join('') + '</div>' : '') +
      '</div>';
    view.onclick = function (e) {
      var r = e.target.closest('[data-ro]'); if (r) {
        var o = ME.orders[+r.dataset.ro], out = [];
        (o.lines || []).forEach(function (l) { var p = l.id && byId(l.id); if (!p) return; var parts = String(l.note || '').split(' · '), m = parts[0].match(/^(\d+)\s*×/), op = m ? parts.slice(1).join(' · ') : parts.join(' · '); if (p.unit === 'kg') { var f = fit(p, Math.round(l.qty * 1000)); out.push({ id: p.id, g: f.g, n: f.n, o: op }); } else out.push({ id: p.id, g: 0, n: Math.max(1, Math.round(l.qty)), o: op }); });
        reorder(out); location.hash = 'cart'; return;
      }
      var d = e.target.closest('[data-adel]'); if (d) { api('account.php?a=address_del', { id: +d.dataset.adel }).then(function (j) { if (j.ok) { ME = j.me; showAccount(); } }); return; }
      if (e.target.closest('[data-out]')) api('account.php?a=logout', {}).then(function () { ME = null; applyChrome(); location.hash = ''; });
    };
  }

  /* ---------------- boot ---------------- */
  applyChrome();
  var m0 = location.hash.match(/^#c\/(\d+)/); if (m0) lastCatSeen = +m0[1];
  route();
  if (store('kjLastOrder') && !ME) { /* nothing */ }
})();
