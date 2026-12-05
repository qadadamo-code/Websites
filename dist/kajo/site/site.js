/* Kajo & Bon storefront: catalogue, cart, checkout into the POS, order tracking, AR/EN + day/night. */
(function () {
  'use strict';
  var KJ = window.KJ || { cat: { categories: [], products: [] }, s: {} };
  var S = KJ.s, CATS = KJ.cat.categories, PRODS = KJ.cat.products;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var html = document.documentElement;
  var lang = html.lang === 'en' ? 'en' : 'ar';

  var T = {
    ar: {}, // Arabic comes from the markup itself (captured on load)
    en: {
      nav_shop: 'Shop', nav_story: 'About', nav_gifts: 'Gifts', nav_visit: 'Visit', cart: 'Cart',
      eyebrow: 'Coffee, nuts & honey roastery', h1a: 'Roasted today.', h1b: 'Not last month.',
      lead: 'Small-batch coffee, cashews and nuts slow-roasted with no oil, and raw honey. The roast date is printed on every bag.',
      cta_shop: 'Order now', cta_wa: 'Order on WhatsApp', f1: 'things only, done right', f2: 'no additives', f3: 'last batch roasted',
      today_batch: "Today's batch", fresh: 'Fresh', roast_level: 'Roast', origin: 'Origin', roasted_at: 'Out at', date: 'Date',
      ticket_note: "You'll find this date printed on the bag you receive.",
      four_eyebrow: 'A specialty roastery, not a supermarket', four_h: 'Just four things, done right.',
      l_coffee: 'Coffee', l_coffee_p: 'Roasted in small batches, date on the bag.', l_cashew: 'Cashew', l_cashew_p: 'W240 for guests, W320 for every day.',
      l_nuts: 'Nuts', l_nuts_p: 'Slow-roasted, no oil.', l_honey: 'Honey', l_honey_p: 'Raw as it is. If it sets in the cold, that is proof, not a flaw.', see: 'See the range',
      v1: 'Purity', v1p: 'Organic, no additives at all.', v2: 'Freshness', v2p: 'Roasted daily in small batches.', v3: 'Honesty', v3p: 'Origin, weight and price clearly written.', v4: 'Care', v4p: 'In roasting, packing, wrapping and service.',
      shop_eyebrow: 'Order online', shop_h: 'You choose. We weigh and pack.', shop_note: 'Prices are per kilo or per piece. Pick the weight you need.',
      learn_eyebrow: 'Know your product', or: 'or', learn_p: 'The number is kernels per pound. The lower it is, the bigger the kernel. Big for guests, smaller for snacking and cooking.', w240: 'For guests', w320: 'Everyday',
      gifts_eyebrow: 'Gifts & seasons', gifts_h: 'Wrapped well enough to give.', gifts_p: 'Kajo & Bon boxes: coffee, cashews and honey in a brown box with a honey ribbon. Plus the Ramadan yamish box, hand-packed. Companies: ask us about bulk.',
      gifts_cta: 'See the boxes', gifts_b2b: 'Corporate gifts', steps_eyebrow: 'How to order', steps_h: 'Order in 3 steps.',
      s1: 'Pick the product and weight', s2: 'Pay cash, InstaPay or Vodafone Cash', s3: 'Pick up in store or get it delivered',
      visit_eyebrow: 'Visit us', visit_h: 'The smell of coffee will lead you here.', address: 'Address', hours: 'Hours', phone: 'Phone & WhatsApp',
      visit_card: 'Come by the store. Tasting is always free.', foot: 'Kajo & Bon · Coffee, nuts & honey roastery', staff: 'Staff login', your_cart: 'Your cart'
    }
  };
  var U = {
    ar: { all_line: 'الكل', add: 'أضف', added: 'اتضافت', kg: 'كجم', g: 'جم', per_kg: '/ كجم', per_pc: '/ قطعة', pc_lbl: 'للقطعة', out: 'خلصت', soon: 'قريب', featured: 'الأكثر طلبًا',
      empty: 'السلة فاضية لسه.', browse: 'تسوّق المنتجات', subtotal: 'المجموع', delivery: 'التوصيل', total: 'الإجمالي', checkout: 'كمّل الطلب', back: 'رجوع للسلة',
      name: 'الاسم', phone: 'رقم الموبايل', how: 'الاستلام', pickup: 'من المحل', deliver: 'توصيل', address: 'العنوان بالتفصيل', pay: 'الدفع', cash: 'كاش',
      instapay: 'InstaPay', vfcash: 'فودافون كاش', proof: 'صورة إيصال التحويل (اختياري)', note: 'ملاحظات', place: 'أكد الطلب', sending: 'بنبعت الطلب...',
      min: 'أقل طلب أونلاين', closed: 'الطلب الأونلاين مقفول دلوقتي. كلمنا على واتساب.', e_contact: 'اكتب اسمك ورقم موبايل صحيح.', e_address: 'اكتب العنوان بالتفصيل.',
      e_empty: 'السلة فاضية.', e_rate: 'طلبات كتير من نفس الجهاز. جرّب بعد شوية.', e_server: 'حصلت مشكلة. جرّب تاني أو كلمنا على واتساب.',
      pay_to: 'حوّل المبلغ على', then_upload: 'وارفع صورة الإيصال هنا، أو ابعتها على واتساب.', done_h: 'طلبك وصل!', done_p: 'رقم طلبك', done_hint: 'هنأكد معاك على الموبايل. تقدر تتابع الطلب من هنا.',
      st_pending: 'استلمنا الطلب', st_accepted: 'اتأكد وبيتجهز', st_ready: 'جاهز', st_out: 'خرج للتوصيل', st_paid: 'اتسلّم', st_cancelled: 'الطلب اتلغى',
      new_order: 'طلب جديد', wa_send: 'ابعت الإيصال على واتساب', added_toast: 'اتضاف للسلة', fee_note: 'رسوم التوصيل' },
    en: { all_line: 'All', add: 'Add', added: 'Added', kg: 'kg', g: 'g', per_kg: '/ kg', per_pc: '/ pc', pc_lbl: 'per piece', out: 'Sold out', soon: 'Soon', featured: 'Best seller',
      empty: 'Your cart is empty.', browse: 'Browse products', subtotal: 'Subtotal', delivery: 'Delivery', total: 'Total', checkout: 'Checkout', back: 'Back to cart',
      name: 'Name', phone: 'Mobile number', how: 'Fulfilment', pickup: 'Pick up', deliver: 'Delivery', address: 'Full address', pay: 'Payment', cash: 'Cash',
      instapay: 'InstaPay', vfcash: 'Vodafone Cash', proof: 'Transfer receipt photo (optional)', note: 'Notes', place: 'Place order', sending: 'Sending...',
      min: 'Minimum online order', closed: 'Online ordering is closed right now. Message us on WhatsApp.', e_contact: 'Enter your name and a valid mobile number.', e_address: 'Enter your full address.',
      e_empty: 'Your cart is empty.', e_rate: 'Too many orders from this device. Try again shortly.', e_server: 'Something went wrong. Try again or message us on WhatsApp.',
      pay_to: 'Transfer the amount to', then_upload: 'and upload the receipt here, or send it on WhatsApp.', done_h: 'Order received!', done_p: 'Your order number', done_hint: "We'll confirm by phone. Track your order here.",
      st_pending: 'Order received', st_accepted: 'Confirmed, being prepared', st_ready: 'Ready', st_out: 'Out for delivery', st_paid: 'Delivered', st_cancelled: 'Order cancelled',
      new_order: 'New order', wa_send: 'Send receipt on WhatsApp', added_toast: 'Added to cart', fee_note: 'Delivery fee' }
  };
  function u(k) { return (U[lang] && U[lang][k]) || U.ar[k] || k; }

  // capture Arabic strings from markup
  $$('[data-t]').forEach(function (el) { T.ar[el.dataset.t] = el.textContent; });

  function money(c) { var v = c / 100; var s = (Math.round(v * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 }); return lang === 'en' ? 'EGP ' + s : s + ' ج.م'; }
  function wlabel(g) { return g >= 1000 ? (g / 1000) + ' ' + u('kg') : g + ' ' + u('g'); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pname(p) { return lang === 'en' && p.name_en ? p.name_en : p.name; }
  function catOf(p) { for (var i = 0; i < CATS.length; i++) if (CATS[i].id === p.cat) return CATS[i]; return { line: 'coffee' }; }
  function byId(id) { for (var i = 0; i < PRODS.length; i++) if (PRODS[i].id === id) return PRODS[i]; return null; }
  function linePrice(p, g) { return p.unit === 'kg' ? Math.round(p.price * g / 1000) : p.price; }
  function toast(msg) { var t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast._t); toast._t = setTimeout(function () { t.hidden = true; }, 2200); }
  function store(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } }

  /* ---------- language + theme ---------- */
  function applyLang() {
    html.lang = lang; html.dir = lang === 'en' ? 'ltr' : 'rtl';
    $$('[data-t]').forEach(function (el) { var v = T[lang][el.dataset.t]; if (v != null) el.textContent = v; });
    $$('[data-ar]').forEach(function (el) { var v = lang === 'en' ? (el.dataset.en || el.dataset.ar) : el.dataset.ar; if (v) el.textContent = v; });
    $('#langBtn').textContent = lang === 'en' ? 'ع' : 'EN';
    document.title = lang === 'en' ? 'Kajo & Bon · Coffee, nuts & honey roastery' : 'كاچو و بن · محمصة البن والمكسرات والعسل';
    renderChips(); renderProducts(); renderCart();
  }
  $('#langBtn').addEventListener('click', function () { lang = lang === 'en' ? 'ar' : 'en'; try { localStorage.kjLang = lang; } catch (e) {} applyLang(); });
  $('#themeBtn').addEventListener('click', function () { var t = html.dataset.theme === 'dark' ? 'light' : 'dark'; html.dataset.theme = t; try { localStorage.kjSiteTheme = t; } catch (e) {} });

  /* ---------- shop ---------- */
  var filter = { line: null, cat: null };
  var pick = {}; // product id -> chosen grams
  function renderChips() {
    var box = $('#chips'); if (!box) return;
    var h = '<button class="chip' + (!filter.cat && !filter.line ? ' on' : '') + '" data-c="">' + u('all_line') + '</button>';
    CATS.forEach(function (c) {
      if (!PRODS.some(function (p) { return p.cat === c.id; })) return;
      h += '<button class="chip ' + esc(c.line) + (filter.cat === c.id ? ' on' : '') + '" data-c="' + c.id + '"><i></i>' + esc(lang === 'en' && c.name_en ? c.name_en : c.name) + '</button>';
    });
    box.innerHTML = h;
  }
  $('#chips').addEventListener('click', function (e) {
    var b = e.target.closest('.chip'); if (!b) return;
    filter = { line: null, cat: b.dataset.c ? +b.dataset.c : null }; renderChips(); renderProducts();
  });
  var EN_WORDS = { 'البرازيل': 'Brazil', 'كولومبيا': 'Colombia', 'إثيوبيا': 'Ethiopia', 'خلطة': 'Blend', 'فيتنام': 'Vietnam', 'أمريكا': 'USA', 'تركيا': 'Turkey', 'إيران': 'Iran',
    'تشيلي': 'Chile', 'مصر': 'Egypt', 'اليمن': 'Yemen', 'الهند': 'India', 'كينيا': 'Kenya', 'فاتح': 'Light', 'وسط': 'Medium', 'غامق': 'Dark', 'فاتح وسط': 'Medium-light', 'وسط غامق': 'Medium-dark' };
  var ILL = { coffee: 'bean', nuts: 'cashew', honey: 'drop', gifts: 'box' };
  function illFor(p, c) { if (c.line === 'nuts' && !/كاچو|cashew/i.test(p.name + p.name_en)) return 'nut'; return ILL[c.line] || 'bean'; }
  function renderProducts() {
    var box = $('#products'); if (!box) return;
    var list = PRODS.filter(function (p) { var c = catOf(p); if (filter.cat) return p.cat === filter.cat; if (filter.line) return c.line === filter.line; return true; });
    box.innerHTML = list.map(function (p) {
      var c = catOf(p), soldOut = p.track && p.stock <= 0 && false; // stock shown only in POS for now
      var g = pick[p.id] || (p.unit === 'kg' ? (p.presets.indexOf(250) >= 0 ? 250 : p.presets[0]) : 0);
      pick[p.id] = g;
      var meta = [];
      if (p.origin) meta.push(esc(lang === 'en' ? (EN_WORDS[p.origin] || p.origin) : p.origin));
      if (p.roast) meta.push(lang === 'en' ? esc((EN_WORDS[p.roast] || p.roast) + ' roast') : 'تحميص ' + esc(p.roast));
      var desc = lang === 'en' ? (p.desc_en || '') : (p.desc || '');
      var vis = p.image ? '<img loading="lazy" src="' + esc(p.image) + '" alt="">' : '<svg class="ill"><use href="#' + illFor(p, c) + '"/></svg>';
      var weights = p.unit === 'kg' ? '<div class="weights">' + p.presets.map(function (w) { return '<button data-w="' + w + '" class="' + (w === g ? 'on' : '') + '">' + wlabel(w) + '</button>'; }).join('') + '</div>' : '';
      var price = p.unit === 'kg' ? money(linePrice(p, g)) + '<small>' + money(p.price) + ' ' + u('per_kg') + '</small>' : money(p.price) + '<small>' + u('pc_lbl') + '</small>';
      return '<article class="pcard reveal in" data-id="' + p.id + '"><div class="pvis ' + esc(c.line) + '">' + vis + (p.featured ? '<span class="badge">' + u('featured') + '</span>' : '') + '<span class="stripe"></span></div>' +
        '<div class="pbody"><h3>' + esc(pname(p)) + '</h3>' + (meta.length ? '<div class="pmeta"><span>' + meta.join('</span><span>') + '</span></div>' : '') +
        '<p class="pdesc">' + esc(desc) + '</p>' + weights +
        '<div class="pfoot"><span class="price">' + price + '</span><button class="add"' + (soldOut ? ' disabled' : '') + '><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>' + u('add') + '</button></div></div></article>';
    }).join('');
  }
  $('#products').addEventListener('click', function (e) {
    var card = e.target.closest('.pcard'); if (!card) return;
    var id = +card.dataset.id, p = byId(id);
    var wb = e.target.closest('[data-w]');
    if (wb) { pick[id] = +wb.dataset.w; $$('[data-w]', card).forEach(function (b) { b.classList.toggle('on', b === wb); }); $('.price', card).innerHTML = money(linePrice(p, pick[id])) + '<small>' + money(p.price) + ' ' + u('per_kg') + '</small>'; return; }
    var ab = e.target.closest('.add');
    if (ab) { addToCart(id, p.unit === 'kg' ? pick[id] : 0); ab.classList.add('done'); ab.lastChild.textContent = u('added'); setTimeout(function () { ab.classList.remove('done'); ab.lastChild.textContent = u('add'); }, 1200); }
  });
  $$('[data-line]').forEach(function (a) { a.addEventListener('click', function () {
    var line = a.dataset.line, want = a.classList.contains('nuts2') ? /مكسرات|Nuts/ : (line === 'nuts' ? /كاچو|Cashew/ : null);
    var c = CATS.filter(function (c) { return c.line === line && (!want || want.test(c.name + ' ' + c.name_en)); })[0];
    filter = want && c ? { line: null, cat: c.id } : { line: line, cat: null }; renderChips(); renderProducts();
  }); });
  $$('[data-gifts]').forEach(function (a) { a.addEventListener('click', function () { var g = CATS.filter(function (c) { return c.line === 'gifts'; })[0]; filter = { line: null, cat: g ? g.id : null }; renderChips(); renderProducts(); }); });

  /* ---------- cart ---------- */
  var cart = (store('kjCart') || []).filter(function (i) { return byId(i.id); });
  function saveCart() { store('kjCart', cart); var n = cart.reduce(function (a, i) { return a + i.n; }, 0); $('#cartCount').textContent = n; $('#cartCount').style.visibility = n ? 'visible' : 'hidden'; }
  function addToCart(id, g) {
    var f = cart.filter(function (i) { return i.id === id && i.g === g; })[0];
    if (f) f.n = Math.min(50, f.n + 1); else cart.push({ id: id, g: g, n: 1 });
    saveCart(); renderCart(); toast(u('added_toast'));
  }
  function subtotal() { return cart.reduce(function (a, i) { var p = byId(i.id); return a + (p ? linePrice(p, i.g) * i.n : 0); }, 0); }
  var view = 'cart', fulfil = store('kjFulfil') || 'pickup', pay = 'cash', lastOrder = store('kjLastOrder');

  function renderCart() {
    var body = $('#cartBody'), foot = $('#cartFoot'); if (!body) return;
    $('.drawer-head h3').textContent = view === 'done' ? (lang === 'en' ? 'Your order' : 'طلبك') : T[lang].your_cart || T.ar.your_cart;
    if (view === 'done') return renderDone();
    if (!cart.length) {
      body.innerHTML = '<div class="empty"><svg><use href="#bean"/></svg><p>' + u('empty') + '</p><a class="btn honey" href="#shop" data-close>' + u('browse') + '</a></div>' +
        (lastOrder ? '<button class="btn ghost wide" id="trackLast">' + (lang === 'en' ? 'Track order ' : 'تابع طلب ') + esc(lastOrder.code) + '</button>' : '');
      foot.innerHTML = ''; return;
    }
    var sub = subtotal(), fee = fulfil === 'delivery' ? S.fee : 0;
    if (view === 'cart') {
      body.innerHTML = cart.map(function (i, ix) {
        var p = byId(i.id);
        return '<div class="ci"><b>' + esc(pname(p)) + '</b><span class="t">' + money(linePrice(p, i.g) * i.n) + '</span>' +
          '<span class="w">' + (p.unit === 'kg' ? wlabel(i.g) + ' · ' : '') + money(linePrice(p, i.g)) + '</span>' +
          '<span class="q"><button data-q="' + ix + '" data-d="-1" aria-label="-">−</button><b>' + i.n + '</b><button data-q="' + ix + '" data-d="1" aria-label="+">+</button></span></div>';
      }).join('');
      var minOk = sub >= S.min;
      foot.innerHTML = '<div class="sumrow total"><span>' + u('subtotal') + '</span><span>' + money(sub) + '</span></div>' +
        (S.min && !minOk ? '<p class="err">' + u('min') + ': ' + money(S.min) + '</p>' : '') +
        (!S.open ? '<p class="err">' + u('closed') + '</p>' : '') +
        '<button class="btn honey wide" id="toCheckout"' + (!minOk || !S.open ? ' disabled' : '') + '>' + u('checkout') + '</button>';
      return;
    }
    // checkout
    var saved = store('kjCustomer') || {};
    body.innerHTML = '<form class="form" id="coForm" autocomplete="on">' +
      '<label>' + u('name') + '</label><input name="name" required maxlength="60" value="' + esc(saved.name || '') + '" autocomplete="name">' +
      '<label>' + u('phone') + '</label><input name="phone" required inputmode="tel" dir="ltr" maxlength="15" placeholder="01xxxxxxxxx" value="' + esc(saved.phone || '') + '" autocomplete="tel">' +
      '<label>' + u('how') + '</label><div class="seg" id="segF"><button type="button" data-f="pickup" class="' + (fulfil === 'pickup' ? 'on' : '') + '">' + u('pickup') + '</button><button type="button" data-f="delivery" class="' + (fulfil === 'delivery' ? 'on' : '') + '">' + u('deliver') + (S.fee ? ' (+' + money(S.fee) + ')' : '') + '</button></div>' +
      (fulfil === 'delivery' ? '<label>' + u('address') + '</label><textarea name="address" required maxlength="300">' + esc(saved.address || '') + '</textarea>' : '') +
      '<label>' + u('pay') + '</label><div class="seg" style="--n:3" id="segP"><button type="button" data-p="cash" class="' + (pay === 'cash' ? 'on' : '') + '">' + u('cash') + '</button><button type="button" data-p="instapay" class="' + (pay === 'instapay' ? 'on' : '') + '">InstaPay</button><button type="button" data-p="vfcash" class="' + (pay === 'vfcash' ? 'on' : '') + '">' + u('vfcash') + '</button></div>' +
      (pay !== 'cash' ? '<div class="payinfo">' + u('pay_to') + ' <b dir="ltr">' + esc(pay === 'instapay' ? S.instapay : S.vf) + '</b> ' + u('then_upload') + '</div><label>' + u('proof') + '</label><input type="file" name="proof" accept="image/jpeg,image/png,image/webp" style="padding:12px">' : '') +
      '<label>' + u('note') + '</label><textarea name="note" maxlength="300"></textarea>' +
      '<input name="website" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px;height:0;opacity:0" aria-hidden="true">' +
      '</form>';
    foot.innerHTML = '<div class="sumrow"><span>' + u('subtotal') + '</span><span>' + money(sub) + '</span></div>' +
      (fee ? '<div class="sumrow"><span>' + u('delivery') + '</span><span>' + money(fee) + '</span></div>' : '') +
      '<div class="sumrow total"><span>' + u('total') + '</span><span>' + money(sub + fee) + '</span></div><p class="err" id="coErr" hidden></p>' +
      '<button class="btn honey wide" id="placeBtn">' + u('place') + '</button><button class="btn ghost wide" id="backCart" style="margin-top:8px">' + u('back') + '</button>';
  }
  function keepForm() {
    var f = $('#coForm'); if (!f) return;
    var c = store('kjCustomer') || {};
    c.name = f.name.value; c.phone = f.phone.value; if (f.address) c.address = f.address.value;
    store('kjCustomer', c);
  }

  var drawer = $('#drawer');
  function openDrawer(v) { if (v) view = v; else if (view === 'done' && cart.length) view = 'cart'; renderCart(); drawer.hidden = false; document.body.style.overflow = 'hidden'; }
  function closeDrawer() { keepForm(); drawer.hidden = true; document.body.style.overflow = ''; stopPoll(); }
  $('#cartBtn').addEventListener('click', function () { openDrawer(); });
  drawer.addEventListener('click', function (e) {
    if (e.target === drawer || e.target.closest('[data-close]')) return closeDrawer();
    var q = e.target.closest('[data-q]');
    if (q) { var i = cart[+q.dataset.q]; i.n += +q.dataset.d; if (i.n <= 0) cart.splice(+q.dataset.q, 1); saveCart(); renderCart(); return; }
    if (e.target.id === 'toCheckout') { view = 'checkout'; renderCart(); return; }
    if (e.target.id === 'backCart') { keepForm(); view = 'cart'; renderCart(); return; }
    if (e.target.id === 'trackLast') { view = 'done'; renderCart(); return; }
    if (e.target.id === 'newOrder') { view = 'cart'; renderCart(); return; }
    var fb = e.target.closest('[data-f]'); if (fb) { keepForm(); fulfil = fb.dataset.f; store('kjFulfil', fulfil); renderCart(); return; }
    var pb = e.target.closest('[data-p]'); if (pb) { keepForm(); pay = pb.dataset.p; renderCart(); return; }
    if (e.target.id === 'placeBtn') placeOrder();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !drawer.hidden) closeDrawer(); });

  function placeOrder() {
    var f = $('#coForm'), err = $('#coErr'), btn = $('#placeBtn');
    keepForm();
    var phone = f.phone.value.replace(/\D+/g, '');
    function fail(k) { err.textContent = u(k); err.hidden = false; btn.disabled = false; btn.textContent = u('place'); }
    if (!f.name.value.trim() || !/^(01\d{9}|20\d{10}|\d{8,15})$/.test(phone)) return fail('e_contact');
    if (fulfil === 'delivery' && (!f.address || f.address.value.trim().length < 6)) return fail('e_address');
    var fd = new FormData(f);
    fd.set('phone', phone); fd.set('fulfil', fulfil); fd.set('pay', pay);
    fd.set('items', JSON.stringify(cart.map(function (i) { return { id: i.id, g: i.g, n: i.n }; })));
    btn.disabled = true; btn.textContent = u('sending'); err.hidden = true;
    fetch('api/shop.php?a=order', { method: 'POST', body: fd }).then(function (r) { return r.json().catch(function () { return { ok: false, error: 'server' }; }); }).then(function (j) {
      if (!j.ok) return fail({ contact: 'e_contact', address: 'e_address', empty: 'e_empty', rate: 'e_rate', closed: 'closed', min: 'min' }[j.error] || 'e_server');
      lastOrder = { code: j.code, k: j.k, total: j.total, pay: pay, at: Date.now() }; store('kjLastOrder', lastOrder);
      cart = []; saveCart(); view = 'done'; renderCart();
    }).catch(function () { fail('e_server'); });
  }

  var pollT = null, lastStatus = 'pending';
  function stopPoll() { clearTimeout(pollT); pollT = null; }
  function renderDone() {
    var o = lastOrder, body = $('#cartBody'), foot = $('#cartFoot');
    if (!o) { view = 'cart'; return renderCart(); }
    var steps = ['pending', 'accepted', 'ready', 'out', 'paid'];
    var cur = steps.indexOf(lastStatus);
    var waTxt = (lang === 'en' ? 'Payment receipt for order ' : 'إيصال الدفع لطلب ') + o.code;
    body.innerHTML = '<div class="done-box"><img src="assets/brand/icon.svg" alt=""><h3>' + u('done_h') + '</h3><p>' + u('done_p') + ' <b dir="ltr">' + esc(o.code) + '</b></p><p class="muted">' + u('done_hint') + '</p>' +
      '<div class="track">' + (lastStatus === 'cancelled' ? '<div class="on"><i style="background:#a63d2a"></i>' + u('st_cancelled') + '</div>' :
        steps.map(function (s, ix) { return '<div class="' + (ix <= cur ? 'on' : '') + '"><i></i>' + u('st_' + s) + '</div>'; }).join('')) + '</div></div>';
    foot.innerHTML = (o.pay && o.pay !== 'cash' ? '<a class="btn ghost wide" target="_blank" rel="noopener" href="https://wa.me/' + esc(S.wa) + '?text=' + encodeURIComponent(waTxt) + '">' + u('wa_send') + '</a>' : '') +
      '<button class="btn honey wide" id="newOrder">' + u('new_order') + '</button>';
    if (!pollT && o.k) poll();
  }
  function poll() {
    var o = lastOrder; if (!o || !o.k) return;
    fetch('api/shop.php?a=track&c=' + encodeURIComponent(o.code) + '&k=' + encodeURIComponent(o.k)).then(function (r) { return r.json(); }).then(function (j) {
      if (j.ok && j.order.status !== lastStatus) { lastStatus = j.order.status; if (view === 'done' && !drawer.hidden) renderDone(); }
    }).catch(function () {}).then(function () {
      if (view === 'done' && !drawer.hidden && ['paid', 'cancelled'].indexOf(lastStatus) < 0) pollT = setTimeout(poll, 15000); else pollT = null;
    });
  }
  // open tracking straight from a link: #track=CODE.KEY
  var m = location.hash.match(/^#track=([\w-]+)\.([a-f0-9]+)$/);
  if (m) { lastOrder = { code: m[1], k: m[2] }; store('kjLastOrder', lastOrder); setTimeout(function () { openDrawer('done'); }, 300); }

  /* ---------- nav + reveal ---------- */
  var nav = $('.nav');
  function onScroll() { nav.classList.toggle('scrolled', scrollY > 30); }
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }); }, { threshold: .12 });
    $$('.sec-head, .tile, .values > div, .steps li, .learn-copy, .learn-vis, .gifts-in > *, .visit > *').forEach(function (el) { el.classList.add('reveal'); io.observe(el); });
  }

  saveCart();
  applyLang();
})();
