/* Kajo & Bon storefront v2: menu first (delivery-app style), product sheet with weight/options/note, live cart with offers,
   coupon + free delivery quoted by the server, checkout into the POS, order tracking. AR/EN + day/night, Western digits. */
(function () {
  'use strict';
  var KJ = window.KJ || { cat: { categories: [], products: [], offers: [] }, s: {} };
  var S = KJ.s, CATS = KJ.cat.categories, PRODS = KJ.cat.products, OFFERS = KJ.cat.offers || [];
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var html = document.documentElement;
  var lang = html.lang === 'en' ? 'en' : 'ar';

  /* ---------- i18n: Arabic comes from the markup, English here ---------- */
  var T = { ar: {}, en: {
    store_name: 'Kajo & Bon', store_tag: 'Coffee, cashews, nuts and raw honey. We weigh and pack your order fresh.', open_now: 'Taking orders', closed_now: 'Online orders closed',
    fee_lbl: 'Delivery', free: 'Free', min_lbl: 'Min. order', pickup_lbl: 'Store pickup', today_batch: "Today's batch", no_result: 'No results. Try another word.',
    four_eyebrow: 'A specialty roastery, not a supermarket', four_h: 'Just four things, done right.',
    about_p: 'Coffee roasted daily in small batches, cashews and nuts slow-roasted with no oil, and honey raw as it is. The roast or pack date is printed on every bag, with clear weight and price.',
    v1: 'Purity', v1p: 'No additives at all.', v2: 'Freshness', v2p: 'Roasted every day.', v3: 'Honesty', v3p: 'Origin, weight and price on the label.', v4: 'Care', v4p: 'In packing, wrapping and service.',
    l_coffee: 'Coffee', l_cashew: 'Cashew', l_nuts: 'Nuts', l_honey: 'Honey', gifts_eyebrow: 'Gifts & seasons', gifts_h: 'Gift boxes and Ramadan yamish, hand-wrapped.',
    gifts_p: 'For companies and occasions: ask us about quantities and branded packing.', gifts_b2b: 'Corporate gifts', address: 'Address', hours: 'Hours', phone: 'Phone & WhatsApp',
    cta_wa: 'Order on WhatsApp', foot: 'Kajo & Bon · Coffee, nuts & honey roastery', staff: 'Staff login', view_cart: 'View cart', search_ph: 'Search coffee, cashew, honey…'
  } };
  var U = {
    ar: { deals: 'العروض', kg: 'كجم', g: 'جم', per_kg: 'للكيلو', per_pc: 'للقطعة', from: 'من', add: 'أضف للسلة', update: 'تحديث', weight: 'الوزن', qty: 'الكمية', note: 'ملاحظة',
      note_ph: 'مثلاً: طحن ناعم جداً، تغليف هدية…', optional: 'اختياري', required: 'مطلوب', cart: 'سلتك', empty: 'السلة فاضية. اختار من المنيو.', subtotal: 'المجموع',
      items_disc: 'خصم الكميات', delivery: 'التوصيل', free: 'مجاني', total: 'الإجمالي', checkout: 'كمّل الطلب', clear: 'فضّي السلة', tier: 'خصم %p% من %m',
      save: 'وفّرت', free_left: 'فاضل %a وياخد توصيل مجاني', free_ok: 'طلبك واخد توصيل مجاني', coupon: 'كوبون خصم', apply: 'تطبيق', coupon_ok: 'اتطبق الكود',
      name: 'الاسم', phone: 'رقم الموبايل', how: 'الاستلام', pickup: 'من المحل', deliver: 'توصيل', address: 'العنوان بالتفصيل', pay: 'الدفع', cash: 'كاش عند الاستلام',
      vfcash: 'فودافون كاش', proof: 'صورة إيصال التحويل', order_note: 'ملاحظات على الطلب', place: 'أكد الطلب', sending: 'بنبعت الطلب...', back: 'رجوع',
      min: 'أقل طلب أونلاين %a', closed: 'الطلب الأونلاين مقفول دلوقتي. كلمنا على واتساب.', e_contact: 'اكتب اسمك ورقم موبايل صحيح.', e_address: 'اكتب العنوان بالتفصيل.',
      e_empty: 'السلة فاضية.', e_rate: 'طلبات كتير من نفس الجهاز. جرّب بعد شوية.', e_server: 'حصلت مشكلة. جرّب تاني أو كلمنا على واتساب.',
      pay_to: 'حوّل المبلغ على', then_upload: 'وارفع صورة الإيصال هنا أو ابعتها على واتساب.', done_h: 'طلبك وصل!', done_p: 'رقم طلبك', done_hint: 'هنأكد معاك على الموبايل، وتقدر تتابع الطلب من هنا.',
      st_pending: 'استلمنا الطلب', st_accepted: 'اتأكد وبيتجهز', st_ready: 'جاهز', st_out: 'خرج للتوصيل', st_paid: 'اتسلّم', st_cancelled: 'الطلب اتلغى',
      new_order: 'طلب جديد', wa_send: 'ابعت الإيصال على واتساب', added: 'اتضاف للسلة', track: 'تابع طلبك', sale: 'عرض', grind: 'الطحن', till: 'لحد', off: 'خصم', code: 'بكود',
      over: 'للطلبات فوق', items: 'صنف', edit: 'تعديل' },
    en: { deals: 'Deals', kg: 'kg', g: 'g', per_kg: 'per kg', per_pc: 'each', from: 'from', add: 'Add to cart', update: 'Update', weight: 'Weight', qty: 'Quantity', note: 'Note',
      note_ph: 'e.g. extra fine grind, gift wrap…', optional: 'optional', required: 'required', cart: 'Your cart', empty: 'Your cart is empty. Pick from the menu.', subtotal: 'Subtotal',
      items_disc: 'Quantity discount', delivery: 'Delivery', free: 'Free', total: 'Total', checkout: 'Checkout', clear: 'Clear cart', tier: '%p% off from %m',
      save: 'You save', free_left: 'Add %a for free delivery', free_ok: 'Your order ships free', coupon: 'Coupon', apply: 'Apply', coupon_ok: 'Code applied',
      name: 'Name', phone: 'Mobile number', how: 'Fulfilment', pickup: 'Pick up', deliver: 'Delivery', address: 'Full address', pay: 'Payment', cash: 'Cash on delivery',
      vfcash: 'Vodafone Cash', proof: 'Transfer receipt photo', order_note: 'Order notes', place: 'Place order', sending: 'Sending...', back: 'Back',
      min: 'Minimum online order %a', closed: 'Online ordering is closed right now. Message us on WhatsApp.', e_contact: 'Enter your name and a valid mobile number.', e_address: 'Enter your full address.',
      e_empty: 'Your cart is empty.', e_rate: 'Too many orders from this device. Try again shortly.', e_server: 'Something went wrong. Try again or message us on WhatsApp.',
      pay_to: 'Transfer the amount to', then_upload: 'and upload the receipt here, or send it on WhatsApp.', done_h: 'Order received!', done_p: 'Your order number', done_hint: "We'll confirm by phone. Track your order here.",
      st_pending: 'Order received', st_accepted: 'Confirmed, being prepared', st_ready: 'Ready', st_out: 'Out for delivery', st_paid: 'Delivered', st_cancelled: 'Order cancelled',
      new_order: 'New order', wa_send: 'Send receipt on WhatsApp', added: 'Added to cart', track: 'Track your order', sale: 'Sale', grind: 'Grind', till: 'until', off: 'off', code: 'code',
      over: 'on orders over', items: 'items', edit: 'Edit' }
  };
  var OPT_EN = { 'الطحن': 'Grind', 'حبوب كاملة': 'Whole beans', 'إسبريسو': 'Espresso', 'فلتر / V60': 'Filter / V60', 'فرنساوي': 'French press', 'تركي ناعم': 'Fine Turkish', 'التغليف': 'Packing', 'عادي': 'Standard', 'هدية': 'Gift wrap' };
  var EN_WORDS = { 'جديد': 'New', 'الأكثر طلباً': 'Best seller', 'الأكثر طلبا': 'Best seller', 'مميز': 'Featured', 'البرازيل': 'Brazil', 'كولومبيا': 'Colombia', 'إثيوبيا': 'Ethiopia', 'خلطة': 'Blend', 'فيتنام': 'Vietnam', 'أمريكا': 'USA', 'تركيا': 'Turkey', 'إيران': 'Iran', 'تشيلي': 'Chile', 'مصر': 'Egypt',
    'اليمن': 'Yemen', 'الهند': 'India', 'كينيا': 'Kenya', 'فاتح': 'Light', 'وسط': 'Medium', 'غامق': 'Dark', 'فاتح وسط': 'Medium-light', 'وسط غامق': 'Medium-dark' };
  function u(k, rep) { var s = (U[lang] && U[lang][k]) || U.ar[k] || k; if (rep) Object.keys(rep).forEach(function (r) { s = s.replace('%' + r, rep[r]); }); return s; }
  $$('[data-t]').forEach(function (el) { T.ar[el.dataset.t] = el.textContent; });
  $$('[data-ph]').forEach(function (el) { T.ar[el.dataset.ph] = el.placeholder; });

  function money(c) { var v = Math.round(c) / 100, s = v.toLocaleString('en-US', { maximumFractionDigits: 2 }); return lang === 'en' ? 'EGP ' + s : s + ' ج.م'; }
  function wlabel(g) { return g >= 1000 ? (g / 1000) + ' ' + u('kg') : g + ' ' + u('g'); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function tr(s) { return lang === 'en' ? (OPT_EN[s] || EN_WORDS[s] || s) : s; }
  function pname(p) { return lang === 'en' && p.name_en ? p.name_en : p.name; }
  function cname(c) { return lang === 'en' && c.name_en ? c.name_en : c.name; }
  function oname(o) { return lang === 'en' && o.name_en ? o.name_en : o.name; }
  function catOf(p) { for (var i = 0; i < CATS.length; i++) if (CATS[i].id === p.cat) return CATS[i]; return { line: 'coffee' }; }
  function byId(id) { for (var i = 0; i < PRODS.length; i++) if (PRODS[i].id === id) return PRODS[i]; return null; }
  function store(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } }
  function toast(msg) { var t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast._t); toast._t = setTimeout(function () { t.hidden = true; }, 2000); }

  /* ---------- pricing (mirrors inc/pricing.php; the server re-prices every order) ---------- */
  function unitPrice(p) { return p.sale && p.sale < p.price ? p.sale : p.price; }
  function tierPct(p, qty) { var b = 0; (p.tiers || []).forEach(function (t) { if (qty + 1e-9 >= +t.min && +t.pct > b) b = +t.pct; }); return Math.min(90, b); }
  function itemQty(i, p) { return p.unit === 'kg' ? i.g * i.n / 1000 : i.n; }
  function priceItem(i) {
    var p = byId(i.id), q = itemQty(i, p), gross = Math.round(unitPrice(p) * q), d = Math.round(gross * tierPct(p, q) / 100);
    return { gross: gross, disc: d, total: gross - d, was: Math.round(p.price * q) };
  }
  function localTotals() {
    var sub = 0, disc = 0, was = 0;
    cart.forEach(function (i) { var r = priceItem(i); sub += r.total; disc += r.disc; was += r.was; });
    var auto = null, ad = 0;
    OFFERS.forEach(function (o) {
      if (o.coupon || o.kind === 'free_delivery' || sub < o.min) return;
      var base = 0; cart.forEach(function (i) { var p = byId(i.id); if (o.scope === 'all' || (o.scope === 'product' && p.id === o.target) || (o.scope === 'cat' && p.cat === o.target)) base += priceItem(i).total; });
      var d = o.kind === 'amount' ? Math.min(base, Math.round(o.value * 100)) : Math.round(base * Math.min(100, o.value) / 100);
      if (d > ad) { ad = d; auto = o; }
    });
    var fd = OFFERS.filter(function (o) { return o.kind === 'free_delivery' && !o.coupon; })[0];
    return { sub: sub, lineDisc: disc, offer: auto, offerDisc: ad, saved: was - sub + ad, freeAt: fd ? fd.min : 0, freeOk: fd ? sub >= fd.min : false };
  }

  /* ---------- language + theme ---------- */
  function applyLang() {
    html.lang = lang; html.dir = lang === 'en' ? 'ltr' : 'rtl';
    $$('[data-t]').forEach(function (el) { var v = T[lang][el.dataset.t]; if (v != null) el.textContent = v; });
    $$('[data-ph]').forEach(function (el) { var v = T[lang][el.dataset.ph]; if (v != null) el.placeholder = v; });
    $$('[data-ar]').forEach(function (el) { var v = lang === 'en' ? (el.dataset.en || el.dataset.ar) : el.dataset.ar; if (v) el.textContent = v; });
    $('#langBtn').textContent = lang === 'en' ? 'ع' : 'EN';
    document.title = lang === 'en' ? 'Kajo & Bon · Order coffee, cashews, nuts & honey' : 'كاچو و بن · اطلب بن، كاچو، مكسرات وعسل';
    renderOffers(); renderMenu(); renderCart();
    if (!$('#sheetWrap').hidden && sheetView) sheetView();
  }
  $('#langBtn').addEventListener('click', function () { lang = lang === 'en' ? 'ar' : 'en'; try { localStorage.kjLang = lang; } catch (e) { } applyLang(); });
  $('#themeBtn').addEventListener('click', function () { var t = html.dataset.theme === 'dark' ? 'light' : 'dark'; html.dataset.theme = t; try { localStorage.kjSiteTheme = t; } catch (e) { } });

  /* ---------- offers strip ---------- */
  var ILL = { coffee: 'bean', nuts: 'cashew', honey: 'drop', gifts: 'box' };
  function renderOffers() {
    var cards = [];
    OFFERS.filter(function (o) { return o.banner; }).forEach(function (o) {
      var sub = o.kind === 'free_delivery' ? u('over') + ' ' + money(o.min) : (o.min ? u('over') + ' ' + money(o.min) : '');
      cards.push('<div class="offer"><svg class="ill"><use href="#' + (o.kind === 'free_delivery' ? 'box' : 'bean') + '"/></svg><b>' + esc(oname(o)) + '</b>' + (sub ? '<span>' + esc(sub) + '</span>' : '') + '</div>');
    });
    PRODS.filter(function (p) { return p.sale; }).slice(0, 6).forEach(function (p) {
      var pct = Math.round((1 - p.sale / p.price) * 100);
      cards.push('<button class="offer" data-open="' + p.id + '"><svg class="ill"><use href="#' + (ILL[catOf(p).line] || 'bean') + '"/></svg><b>' + esc(pname(p)) + ' · ' + u('off') + ' ' + pct + '%</b><span>' + money(p.sale) + ' ' + (p.unit === 'kg' ? u('per_kg') : '') + (p.sale_to ? ' · ' + u('till') + ' ' + esc(p.sale_to.slice(5).split('-').reverse().join('/')) : '') + '</span></button>');
    });
    $('#offersRow').innerHTML = cards.join('');
    $('#offers').hidden = !cards.length;
  }

  /* ---------- menu ---------- */
  var query = '';
  function matches(p) {
    if (!query) return true;
    var hay = (p.name + ' ' + (p.name_en || '') + ' ' + (p.desc || '') + ' ' + (p.desc_en || '') + ' ' + (p.origin || '') + ' ' + cname(catOf(p))).toLowerCase();
    return query.toLowerCase().split(/\s+/).every(function (w) { return hay.indexOf(w) >= 0; });
  }
  function inCart(id) { return cart.filter(function (i) { return i.id === id; }).reduce(function (a, i) { return a + i.n; }, 0); }
  function itemCard(p) {
    var up = unitPrice(p), base = p.unit === 'kg' ? (p.presets.indexOf(250) >= 0 ? 250 : p.presets[0] || 1000) : 0;
    var meta = [];
    if (p.origin) meta.push(esc(tr(p.origin)));
    if (p.roast) meta.push(lang === 'en' ? esc(tr(p.roast) + ' roast') : 'تحميص ' + esc(p.roast));
    var price = p.unit === 'kg'
      ? '<b>' + money(Math.round(up * base / 1000)) + '</b><small>' + wlabel(base) + '</small>' + (p.sale ? '<s>' + money(Math.round(p.price * base / 1000)) + '</s>' : '')
      : '<b>' + money(up) + '</b>' + (p.sale ? '<s>' + money(p.price) + '</s>' : '');
    var tier = (p.tiers || []).length ? '<span class="it-tier">' + esc(u('tier', { p: p.tiers[p.tiers.length - 1].pct, m: p.tiers[p.tiers.length - 1].min + ' ' + (p.unit === 'kg' ? u('kg') : u('items')) })) + '</span>' : '';
    var n = inCart(p.id), tag = p.sale ? '<span class="tag sale">' + u('sale') + '</span>' : (p.badge ? '<span class="tag">' + esc(tr(p.badge)) + '</span>' : '');
    return '<button class="item" data-open="' + p.id + '"><div class="it-body"><h3>' + esc(pname(p)) + '</h3>' +
      ((lang === 'en' ? p.desc_en : p.desc) ? '<p class="it-desc" style="margin:0">' + esc(lang === 'en' ? p.desc_en : p.desc) + '</p>' : '') +
      (meta.length ? '<div class="it-meta"><span>' + meta.join('</span><span>') + '</span></div>' : '') + tier +
      '<div class="it-price">' + price + '</div></div>' +
      '<div class="it-img">' + (p.image ? '<img loading="lazy" src="' + esc(p.image) + '" alt="">' : '') + (n ? '<span class="qbadge">' + n + '</span>' : '') + tag +
      '<span class="plus" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></span></div></button>';
  }
  function renderMenu() {
    var h = '', tabs = '', any = false;
    var deals = PRODS.filter(function (p) { return (p.sale || (p.tiers || []).length) && matches(p); });
    if (deals.length && !query) { tabs += '<button class="cat deals" data-go="deals"><i></i>' + u('deals') + '</button>'; h += '<div class="msec" id="sec-deals"><h2>' + u('deals') + '</h2><div class="mgrid">' + deals.map(itemCard).join('') + '</div></div>'; }
    CATS.forEach(function (c) {
      var list = PRODS.filter(function (p) { return p.cat === c.id && matches(p); });
      if (!list.length) return;
      any = true;
      tabs += '<button class="cat ' + esc(c.line) + '" data-go="' + c.id + '"><i></i>' + esc(cname(c)) + '</button>';
      h += '<div class="msec" id="sec-' + c.id + '"><h2>' + esc(cname(c)) + ' <small>' + list.length + '</small></h2><div class="mgrid">' + list.map(itemCard).join('') + '</div></div>';
    });
    $('#menu').innerHTML = h; $('#catsIn').innerHTML = tabs; $('#noResult').hidden = any;
    spy();
  }
  $('#q').addEventListener('input', function (e) { query = e.target.value.trim(); renderMenu(); if (query) { var m = $('#menu'); if (m.getBoundingClientRect().top < 0 || m.getBoundingClientRect().top > innerHeight) scrollTo({ top: m.offsetTop - 140, behavior: 'smooth' }); } });
  $('#catsIn').addEventListener('click', function (e) {
    var b = e.target.closest('[data-go]'); if (!b) return;
    var sec = document.getElementById('sec-' + b.dataset.go); if (!sec) return;
    spyLock = Date.now() + 900; setTab(b.dataset.go);
    scrollTo({ top: sec.getBoundingClientRect().top + scrollY - ($('.nav').offsetHeight + $('#cats').offsetHeight + 4), behavior: 'smooth' });
  });
  var spyLock = 0;
  function setTab(id) {
    $$('#catsIn .cat').forEach(function (t) { var on = t.dataset.go === String(id); t.classList.toggle('on', on); if (on) { var c = $('#catsIn'); var l = t.offsetLeft - (c.clientWidth - t.clientWidth) / 2; c.scrollTo({ left: l, behavior: 'smooth' }); } });
  }
  function spy() {
    if (Date.now() < spyLock) return;
    var off = $('.nav').offsetHeight + $('#cats').offsetHeight + 20, cur = null;
    $$('.msec').forEach(function (s) { if (s.getBoundingClientRect().top - off <= 0) cur = s.id.slice(4); });
    if (!cur) { var f = $('.msec'); cur = f ? f.id.slice(4) : null; }
    if (cur) setTab(cur);
  }
  addEventListener('scroll', function () { requestAnimationFrame(spy); }, { passive: true });
  $$('[data-line]').forEach(function (a) { a.addEventListener('click', function (e) {
    e.preventDefault();
    var want = a.classList.contains('nuts2') ? /مكسرات|Nuts/i : (a.dataset.line === 'nuts' ? /كاچو|Cashew/i : null);
    var c = CATS.filter(function (c) { return c.line === a.dataset.line && (!want || want.test(c.name + ' ' + c.name_en)); })[0];
    var sec = c && document.getElementById('sec-' + c.id); if (sec) scrollTo({ top: sec.offsetTop - 130, behavior: 'smooth' });
  }); });

  /* ---------- sheet ---------- */
  var sheetView = null;
  function openSheet(fn) { sheetView = fn; fn(); $('#sheetWrap').hidden = false; document.body.style.overflow = 'hidden'; }
  function closeSheet() { $('#sheetWrap').hidden = true; document.body.style.overflow = ''; sheetView = null; stopPoll(); }
  $('#sheetWrap').addEventListener('click', function (e) { if (e.target.id === 'sheetWrap' || e.target.closest('[data-close]')) closeSheet(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('#sheetWrap').hidden) closeSheet(); });
  document.addEventListener('click', function (e) { var o = e.target.closest('[data-open]'); if (o && !e.target.closest('#sheet')) openProduct(+o.dataset.open); });

  /** Product sheet: weight chips, options, quantity, note, live price incl. quantity discount. editIdx edits a cart line. */
  function openProduct(id, editIdx) {
    var p = byId(id); if (!p) return;
    var ed = editIdx != null ? cart[editIdx] : null;
    var st = { g: ed ? ed.g : (p.unit === 'kg' ? (p.presets.indexOf(250) >= 0 ? 250 : p.presets[0]) : 0), n: ed ? ed.n : 1, opts: ed ? (ed.opts || {}) : {}, note: ed ? ed.note || '' : '' };
    (p.options || []).forEach(function (g, gi) { if (st.opts[gi] == null) st.opts[gi] = (g.choices || [])[0]; });
    openSheet(function draw() {
      var it = { id: p.id, g: st.g, n: st.n }, pr = priceItem(it), tp = tierPct(p, itemQty(it, p));
      var meta = [];
      if (p.origin) meta.push('<span>' + esc(tr(p.origin)) + '</span>');
      if (p.roast) meta.push('<span>' + (lang === 'en' ? esc(tr(p.roast)) + ' roast' : 'تحميص ' + esc(p.roast)) + '</span>');
      (p.tiers || []).forEach(function (t) { meta.push('<span class="tier">' + esc(u('tier', { p: t.pct, m: t.min + ' ' + (p.unit === 'kg' ? u('kg') : u('items')) })) + '</span>'); });
      var up = unitPrice(p);
      $('#sheet').innerHTML = '<button class="x" data-close aria-label="close">×</button>' +
        (p.image ? '<div class="sh-img"><img src="' + esc(p.image) + '" alt=""></div>' : '') +
        '<div class="sh-body"><h3>' + esc(pname(p)) + '</h3>' + ((lang === 'en' ? p.desc_en : p.desc) ? '<p class="desc">' + esc(lang === 'en' ? p.desc_en : p.desc) + '</p>' : '') +
        '<p class="desc"><b>' + money(up) + '</b> ' + (p.unit === 'kg' ? u('per_kg') : u('per_pc')) + (p.sale ? ' <s>' + money(p.price) + '</s>' : '') + '</p>' +
        (meta.length ? '<div class="sh-meta">' + meta.join('') + '</div>' : '') +
        (p.unit === 'kg' ? '<div class="grp"><label>' + u('weight') + '<small>' + u('required') + '</small></label><div class="opts">' + p.presets.map(function (g) {
          return '<button class="opt' + (g === st.g ? ' on' : '') + '" data-g="' + g + '">' + wlabel(g) + '<small>' + money(Math.round(up * g / 1000)) + '</small></button>'; }).join('') + '</div></div>' : '') +
        (p.options || []).map(function (g, gi) { return '<div class="grp"><label>' + esc(tr(g.name)) + '<small>' + u('required') + '</small></label><div class="opts">' + (g.choices || []).map(function (c) {
          return '<button class="opt' + (st.opts[gi] === c ? ' on' : '') + '" data-og="' + gi + '" data-oc="' + esc(c) + '">' + esc(tr(c)) + '</button>'; }).join('') + '</div></div>'; }).join('') +
        '<div class="grp"><label>' + u('note') + '<small>' + u('optional') + '</small></label><textarea id="pnote" maxlength="100" placeholder="' + esc(p.hint || u('note_ph')) + '">' + esc(st.note) + '</textarea></div></div>' +
        '<div class="sh-foot"><div class="step"><button data-n="-1" aria-label="-">−</button><span>' + st.n + '</span><button data-n="1" aria-label="+">+</button></div>' +
        '<button class="btn dark" id="addBtn"><span>' + (ed ? u('update') : u('add')) + '</span><span>' + money(pr.total) + (tp ? ' <small style="opacity:.75">(-' + tp + '%)</small>' : '') + '</span></button></div>';
    });
    var sh = $('#sheet');
    sh.onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      st.note = ($('#pnote') || {}).value || st.note;
      if (b.dataset.g) { st.g = +b.dataset.g; sheetView(); }
      else if (b.dataset.og != null) { st.opts[b.dataset.og] = b.dataset.oc; sheetView(); }
      else if (b.dataset.n) { st.n = Math.max(1, Math.min(50, st.n + +b.dataset.n)); sheetView(); }
      else if (b.id === 'addBtn') {
        var optTxt = (p.options || []).map(function (g, gi) { return st.opts[gi]; }).filter(Boolean).join(' · ');
        var line = { id: p.id, g: st.g, n: st.n, opts: st.opts, o: optTxt, note: st.note.trim() };
        if (ed) cart[editIdx] = line;
        else {
          var same = cart.filter(function (i) { return i.id === line.id && i.g === line.g && (i.o || '') === line.o && (i.note || '') === line.note; })[0];
          if (same) same.n = Math.min(50, same.n + line.n); else cart.push(line);
        }
        saveCart(); closeSheet(); toast(u('added'));
      }
    };
  }

  /* ---------- cart ---------- */
  var cart = (store('kjCart2') || []).filter(function (i) { return byId(i.id); });
  var coupon = store('kjCoupon') || '', quote = null;
  function saveCart() { store('kjCart2', cart); renderCart(); renderMenuBadges(); requote(); }
  function renderMenuBadges() { renderMenu(); }
  function cartCount() { return cart.reduce(function (a, i) { return a + i.n; }, 0); }
  function lineDesc(i, p) { return (p.unit === 'kg' ? wlabel(i.g) + (i.n > 1 ? ' × ' + i.n : '') : '× ' + i.n) + (i.o ? ' · ' + i.o.split(' · ').map(tr).join(' · ') : '') + (i.note ? ' · ' + i.note : ''); }
  function cartHTML(compact) {
    if (!cart.length) return '<div class="cp-empty"><img src="assets/brand/icon.svg" alt="">' + u('empty') + '</div>';
    var t = localTotals();
    var rows = cart.map(function (i, ix) {
      var p = byId(i.id), r = priceItem(i);
      return '<div class="cl">' + (p.image ? '<img src="' + esc(p.image) + '" alt="">' : '<span></span>') + '<div><b>' + esc(pname(p)) + '</b><small>' + esc(lineDesc(i, p)) + '</small>' +
        (r.disc ? '<small style="color:var(--olive)">' + u('items_disc') + ' -' + money(r.disc) + '</small>' : '') + '<small><a href="#" data-edit="' + ix + '">' + u('edit') + '</a></small></div>' +
        '<div class="cl-r"><b>' + money(r.total) + '</b><div class="step"><button data-q="' + ix + '" data-d="-1">−</button><span>' + i.n + '</span><button data-q="' + ix + '" data-d="1">+</button></div></div></div>';
    }).join('');
    var free = t.freeAt ? '<div class="free-hint" style="--p:' + Math.min(100, Math.round(t.sub * 100 / t.freeAt)) + '%">' + (t.freeOk ? u('free_ok') : esc(u('free_left', { a: money(t.freeAt - t.sub) }))) + '<i></i></div>' : '';
    return '<div class="cp-lines">' + rows + '</div>' + free + '<div class="sums"><div><span>' + u('subtotal') + '</span><span>' + money(t.sub) + '</span></div>' +
      (t.offer ? '<div class="disc"><span>' + esc(oname(t.offer)) + '</span><span>-' + money(t.offerDisc) + '</span></div>' : '') +
      '<div class="tot"><span>' + u('total') + '</span><span>' + money(t.sub - t.offerDisc) + '</span></div>' +
      (t.saved > 0 ? '<div class="disc small"><span>' + u('save') + '</span><span>' + money(t.saved) + '</span></div>' : '') + '</div>';
  }
  function renderCart() {
    var n = cartCount(), t = localTotals();
    $('#cartCount').textContent = n; $('#cartCount').style.visibility = n ? 'visible' : 'hidden';
    $('#cartBar').hidden = !n;
    $('#cbN').textContent = n; $('#cbT').textContent = money(t.sub - t.offerDisc);
    var last = store('kjLastOrder');
    $('#cartPanel').innerHTML = '<div class="cp-head"><h3>' + u('cart') + '</h3>' + (cart.length ? '<button class="small muted" data-clear>' + u('clear') + '</button>' : '') + '</div>' + cartHTML() +
      (cart.length ? '<div class="cp-foot"><button class="btn honey wide" data-checkout' + (S.open ? '' : ' disabled') + '>' + u('checkout') + '</button>' + (S.min && t.sub < S.min ? '<p class="msg err">' + esc(u('min', { a: money(S.min) })) + '</p>' : '') + (!S.open ? '<p class="msg err">' + u('closed') + '</p>' : '') + '</div>' : '') +
      (last && last.code ? '<button class="btn ghost wide" style="margin-top:10px" data-track>' + u('track') + ' ' + esc(last.code) + '</button>' : '');
  }
  function cartClicks(e) {
    var q = e.target.closest('[data-q]');
    if (q) { var i = cart[+q.dataset.q]; i.n += +q.dataset.d; if (i.n <= 0) cart.splice(+q.dataset.q, 1); saveCart(); if (sheetView === cartSheet) cartSheet(); return true; }
    var ed = e.target.closest('[data-edit]'); if (ed) { e.preventDefault(); var ix = +ed.dataset.edit; openProduct(cart[ix].id, ix); return true; }
    if (e.target.closest('[data-clear]')) { cart = []; saveCart(); return true; }
    if (e.target.closest('[data-checkout]')) { openSheet(checkoutSheet); return true; }
    if (e.target.closest('[data-track]')) { openSheet(doneSheet); return true; }
    return false;
  }
  $('#cartPanel').addEventListener('click', cartClicks);
  function cartSheet() {
    var t = localTotals();
    $('#sheet').innerHTML = '<button class="x" data-close>×</button><div class="sh-pad"><h3>' + u('cart') + '</h3>' + cartHTML() + '</div>' +
      (cart.length ? '<div class="sh-foot"><button class="btn honey" data-checkout' + (S.open ? '' : ' disabled') + '><span>' + u('checkout') + '</span><span>' + money(t.sub - t.offerDisc) + '</span></button></div>' : '');
    $('#sheet').onclick = function (e) { cartClicks(e); };
  }
  $('#cartBar').addEventListener('click', function () { openSheet(cartSheet); });
  $('#cartBtn').addEventListener('click', function () { if (innerWidth > 1020 && cart.length) { $('#cartPanel').scrollIntoView({ behavior: 'smooth', block: 'center' }); return; } openSheet(cart.length ? cartSheet : (store('kjLastOrder') ? doneSheet : cartSheet)); });

  /* ---------- server quote (coupon, offers, free delivery) ---------- */
  var fulfil = store('kjFulfil') || 'pickup', pay = 'cash', form = store('kjForm') || {}, qt = null;
  function requote(cb) {
    clearTimeout(qt);
    if (!cart.length) { quote = null; return; }
    qt = setTimeout(function () {
      fetch('api/shop.php?a=quote', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: cartItems(), coupon: coupon, fulfil: fulfil }) })
        .then(function (r) { return r.json(); }).then(function (j) { if (j.ok) { quote = j; if (sheetView === checkoutSheet) paintSummary(); } if (cb) cb(); }).catch(function () { if (cb) cb(); });
    }, 120);
  }
  function cartItems() { return cart.map(function (i) { return { id: i.id, g: i.g, n: i.n, o: i.o || '', note: i.note || '' }; }); }

  function keepForm() { var f = $('#coForm'); if (!f) return; ['name', 'phone', 'address', 'note'].forEach(function (k) { if (f[k]) form[k] = f[k].value; }); store('kjForm', { name: form.name, phone: form.phone, address: form.address }); }
  function checkoutSheet() {
    var payBtns = [['cash', u('cash')]].concat(S.instapay ? [['instapay', 'InstaPay']] : []).concat(S.vf ? [['vfcash', u('vfcash')]] : []);
    $('#sheet').innerHTML = '<button class="x" data-close>×</button><form class="sh-pad" id="coForm" autocomplete="on" onsubmit="return false"><h3>' + u('checkout') + '</h3>' +
      '<div class="f"><label>' + u('how') + '</label><div class="seg"><button type="button" data-f="pickup" class="' + (fulfil === 'pickup' ? 'on' : '') + '">' + u('pickup') + '</button><button type="button" data-f="delivery" class="' + (fulfil === 'delivery' ? 'on' : '') + '">' + u('deliver') + '</button></div></div>' +
      '<div class="f"><label>' + u('name') + '</label><input name="name" autocomplete="name" value="' + esc(form.name || '') + '"></div>' +
      '<div class="f"><label>' + u('phone') + '</label><input name="phone" inputmode="tel" autocomplete="tel" dir="ltr" value="' + esc(form.phone || '') + '"></div>' +
      (fulfil === 'delivery' ? '<div class="f"><label>' + u('address') + '</label><textarea name="address" autocomplete="street-address">' + esc(form.address || '') + '</textarea></div>' : '') +
      '<div class="f"><label>' + u('pay') + '</label><div class="seg" style="--n:' + payBtns.length + '">' + payBtns.map(function (b) { return '<button type="button" data-p="' + b[0] + '" class="' + (pay === b[0] ? 'on' : '') + '">' + b[1] + '</button>'; }).join('') + '</div>' +
      (pay !== 'cash' ? '<div class="payinfo">' + u('pay_to') + ' <b dir="ltr">' + esc(pay === 'instapay' ? S.instapay : S.vf) + '</b> ' + u('then_upload') + '</div><div class="f"><label>' + u('proof') + '<small>' + u('optional') + '</small></label><input type="file" name="proof" accept="image/jpeg,image/png,image/webp"></div>' : '') + '</div>' +
      '<div class="f"><label>' + u('coupon') + '</label><div class="coupon"><input id="cpn" dir="ltr" value="' + esc(coupon) + '" placeholder="KAJO10"><button type="button" class="btn ghost" id="cpnBtn">' + u('apply') + '</button></div><div id="cpnMsg"></div></div>' +
      '<div class="f"><label>' + u('order_note') + '<small>' + u('optional') + '</small></label><input name="note" value="' + esc(form.note || '') + '"></div>' +
      '<input class="hp" name="website" tabindex="-1" autocomplete="off"><div class="sums" id="coSum"></div><p class="msg err" id="coErr" hidden></p></form>' +
      '<div class="sh-foot"><button class="btn ghost" data-backcart style="flex:0 0 auto">' + u('back') + '</button><button class="btn honey" id="placeBtn"><span>' + u('place') + '</span><span id="placeAmt"></span></button></div>';
    paintSummary(); requote();
    $('#sheet').onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.f) { keepForm(); fulfil = b.dataset.f; store('kjFulfil', fulfil); checkoutSheet(); }
      else if (b.dataset.p) { keepForm(); pay = b.dataset.p; checkoutSheet(); }
      else if (b.id === 'cpnBtn') { coupon = $('#cpn').value.trim().toUpperCase(); store('kjCoupon', coupon); requote(); }
      else if (b.hasAttribute('data-backcart')) { keepForm(); openSheet(cartSheet); }
      else if (b.id === 'placeBtn') placeOrder();
    };
  }
  function paintSummary() {
    var el = $('#coSum'); if (!el) return;
    var t = localTotals(), q = quote;
    var sub = q ? q.sub : t.sub, disc = q ? q.discount : t.offerDisc, fee = q ? q.fee : (fulfil === 'delivery' ? S.fee : 0), total = sub - disc + fee;
    var offerName = q && q.offer ? (lang === 'en' && q.offer.name_en ? q.offer.name_en : q.offer.name) : (t.offer ? oname(t.offer) : '');
    el.innerHTML = '<div><span>' + u('subtotal') + '</span><span>' + money(sub) + '</span></div>' + (disc ? '<div class="disc"><span>' + esc(offerName) + '</span><span>-' + money(disc) + '</span></div>' : '') +
      (fulfil === 'delivery' ? '<div><span>' + u('delivery') + '</span><span>' + (fee ? money(fee) : u('free')) + '</span></div>' : '') +
      '<div class="tot"><span>' + u('total') + '</span><span>' + money(total) + '</span></div>';
    $('#placeAmt').textContent = money(total);
    var m = $('#cpnMsg');
    if (m) m.innerHTML = q && coupon ? (q.coupon_error ? '<p class="msg err">' + esc(q.coupon_error) + '</p>' : (q.coupon ? '<p class="msg ok">' + u('coupon_ok') + '</p>' : '')) : '';
  }
  function placeOrder() {
    var f = $('#coForm'), err = $('#coErr'), btn = $('#placeBtn');
    keepForm();
    var phone = (f.phone.value || '').replace(/\D+/g, '');
    function fail(k, rep) { err.textContent = u(k, rep); err.hidden = false; btn.disabled = false; err.scrollIntoView({ block: 'nearest' }); }
    if (!f.name.value.trim() || !/^(01\d{9}|20\d{10}|\d{8,15})$/.test(phone)) return fail('e_contact');
    if (fulfil === 'delivery' && (!f.address || f.address.value.trim().length < 6)) return fail('e_address');
    var fd = new FormData(f);
    fd.set('phone', phone); fd.set('fulfil', fulfil); fd.set('pay', pay); fd.set('coupon', coupon); fd.set('items', JSON.stringify(cartItems()));
    btn.disabled = true; btn.firstChild.textContent = u('sending'); err.hidden = true;
    fetch('api/shop.php?a=order', { method: 'POST', body: fd }).then(function (r) { return r.json().catch(function () { return { ok: false, error: 'server' }; }); }).then(function (j) {
      btn.firstChild.textContent = u('place');
      if (!j.ok) return fail({ contact: 'e_contact', address: 'e_address', empty: 'e_empty', rate: 'e_rate', closed: 'closed', min: 'min' }[j.error] || 'e_server', { a: money(j.min || S.min || 0) });
      store('kjLastOrder', { code: j.code, k: j.k, total: j.total, pay: pay, at: Date.now() });
      cart = []; coupon = ''; store('kjCoupon', ''); saveCart(); lastStatus = 'pending'; openSheet(doneSheet);
    }).catch(function () { btn.firstChild.textContent = u('place'); fail('e_server'); });
  }

  /* ---------- order done + tracking ---------- */
  var pollT = null, lastStatus = 'pending';
  function stopPoll() { clearTimeout(pollT); pollT = null; }
  function doneSheet() {
    var o = store('kjLastOrder'); if (!o) return cartSheet();
    var steps = ['pending', 'accepted', 'ready', 'out', 'paid'], cur = steps.indexOf(lastStatus);
    var waTxt = (lang === 'en' ? 'Payment receipt for order ' : 'إيصال الدفع لطلب ') + o.code;
    $('#sheet').innerHTML = '<button class="x" data-close>×</button><div class="done"><div class="big"><svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg></div><h3>' + u('done_h') + '</h3><p class="muted" style="margin:6px 0 0">' + u('done_p') + '</p><div class="code" dir="ltr">' + esc(o.code) + '</div>' +
      (o.total ? '<p style="margin:0">' + money(o.total) + '</p>' : '') + '<p class="muted small">' + u('done_hint') + '</p>' +
      '<div class="track">' + (lastStatus === 'cancelled' ? '<div class="on"><i style="background:var(--danger);border-color:var(--danger)"></i>' + u('st_cancelled') + '</div>' : steps.map(function (s, ix) { return '<div class="' + (ix <= cur ? 'on' : '') + '"><i></i>' + u('st_' + s) + '</div>'; }).join('')) + '</div>' +
      (o.pay && o.pay !== 'cash' ? '<a class="btn ghost wide" target="_blank" rel="noopener" href="https://wa.me/' + esc(S.wa) + '?text=' + encodeURIComponent(waTxt) + '">' + u('wa_send') + '</a>' : '') +
      '<button class="btn honey wide" style="margin-top:10px" data-close>' + u('new_order') + '</button></div>';
    $('#sheet').onclick = null;
    if (!pollT && o.k) poll();
  }
  function poll() {
    var o = store('kjLastOrder'); if (!o || !o.k) return;
    fetch('api/shop.php?a=track&c=' + encodeURIComponent(o.code) + '&k=' + encodeURIComponent(o.k)).then(function (r) { return r.json(); }).then(function (j) {
      if (j.ok && j.order.status !== lastStatus) { lastStatus = j.order.status; if (sheetView === doneSheet) doneSheet(); }
    }).catch(function () { }).then(function () { pollT = sheetView === doneSheet && ['paid', 'cancelled'].indexOf(lastStatus) < 0 ? setTimeout(poll, 15000) : null; });
  }
  var m = location.hash.match(/^#track=([\w-]+)\.([a-f0-9]+)$/);
  if (m) { store('kjLastOrder', { code: m[1], k: m[2] }); setTimeout(function () { openSheet(doneSheet); }, 300); }

  applyLang();
  requote();
})();
