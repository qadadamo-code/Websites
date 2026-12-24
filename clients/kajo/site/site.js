/* Kajo & Bon storefront v3: video hero, numbered menu with live stock states, bundles/offers, blend builder + house blends,
   reels, loyalty club, customer account (phone + PIN, addresses with map location, saved recipes, points, orders/reorder),
   checkout with saved address / GPS location / points redeem, order tracking. AR/EN + day/night, Western digits. */
(function () {
  'use strict';
  var KJ = window.KJ || {}, C = KJ.cat || {}, S = KJ.s || {}, ME = KJ.me || null;
  var CATS = C.categories || [], PRODS = C.products || [], OFFERS = C.offers || [], HOUSE = C.recipes || [], RC = C.recipe_cfg || {}, LOY = C.loyalty || {}, VIDS = C.videos || [];
  var MODE = C.stock_mode || 'soldout';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var html = document.documentElement, lang = html.lang === 'en' ? 'en' : 'ar';
  var COLORS = ['#C8892E', '#6E7B4F', '#8B5A3C', '#D9B26F', '#4E3A2E', '#A3794F'];

  /* ---------------- i18n ---------------- */
  var T = { ar: {}, en: {
    n_menu: 'Menu', n_deals: 'Bundles', n_blend: 'Your blend', n_club: 'Kajo Club', n_visit: 'Visit', login: 'Account',
    open_now: 'Taking orders now', closed_now: 'Online orders are closed right now', h1a: 'Coffee roasted today.', h1b: 'Cashews and honey, your way.',
    lede: 'An Egyptian roastery that weighs and packs your order on the spot. Pick a weight, build your own blend and earn points on every order.',
    cta_order: 'Order now', cta_blend: 'Build your blend', watch: 'See how we roast', today_batch: "Today's batch", last_batch: 'Latest roast batch', small_batch: 'Roasted in small batches',
    f_del: 'Delivery', free: 'Free', f_min: 'Min. order', f_pick: 'Store pickup', f_pick2: 'Ready in minutes', f_pick3: 'Once the branch address is announced', f_pts: 'Points on every order', f_pts2: 'Turn into discounts',
    tick: 'Coffee roasted daily · Cashews slow-roasted, no oil · Fresh nuts · Raw honey as it is · Your blend, your name · ',
    menu_h: 'Menu', menu_sub: 'Everything by the weight you like. Prices include everything, and availability is live from our stock.', search_ph: 'Search coffee, cashew, honey…',
    no_result: 'No results. Try another word.', deals_h: 'Bundles & deals', deals_sub: 'Discounts apply automatically in your cart. Add a bundle in one tap.',
    blend_h: 'Build your blend', blend_sub: 'Choose the beans, the ratios, the roast and the grind. We roast and grind it for you, and it is saved under your name.',
    reels_h: 'Inside the roastery', reels_sub: 'Short clips from our daily work. Tap any clip to see the product.',
    club_h: 'Kajo Club', club_p: 'Every order earns points, and points come off your next order. The more you buy, the higher your level and the faster you earn.',
    club_join: 'Create your account', visit_h: 'Visit the shop', address: 'Address', hours: 'Hours', phone: 'Phone & WhatsApp', cta_wa: 'Message us on WhatsApp',
    gifts_eyebrow: 'Gifts & seasons', gifts_h: 'Gift boxes and Ramadan yamish, hand-wrapped.', gifts_p: 'For companies and occasions: ask us about quantities and branded packing.',
    gifts_b2b: 'Ask about corporate gifts', foot: 'Kajo & Bon · Coffee, nuts & honey roastery', staff: 'Staff login', view_cart: 'Cart'
  } };
  var U = {
    ar: { kg: 'كجم', g: 'جم', per_kg: 'للكيلو', each: 'للقطعة', add: 'أضف للسلة', update: 'حدّث السلة', weight: 'الوزن', note: 'ملاحظة', optional: 'اختياري', required: 'مطلوب',
      note_ph: 'مثلاً: طحن ناعم جداً، تغليف هدية…', cart: 'سلتك', empty: 'السلة فاضية. اختار من المنيو.', subtotal: 'المجموع', delivery: 'التوصيل', free: 'مجاني', total: 'الإجمالي',
      checkout: 'كمّل الطلب', clear: 'فضّي', tier: 'خصم %p% من %m', save: 'وفّرت', free_left: 'فاضل %a وياخد توصيل مجاني', free_ok: 'طلبك واخد توصيل مجاني',
      coupon: 'كوبون خصم', apply: 'تطبيق', coupon_ok: 'اتطبق الكود', name: 'الاسم', phone: 'رقم الموبايل', how: 'الاستلام', pickup: 'من المحل', pick_soon: 'الاستلام من المحل هيتفتح أول ما نعلن عنوان الفرع', deliver: 'توصيل',
      address: 'العنوان بالتفصيل', pay: 'الدفع', cash: 'كاش', vfcash: 'فودافون كاش', proof: 'صورة إيصال التحويل', order_note: 'ملاحظات على الطلب', place: 'أكد الطلب',
      sending: 'بنبعت الطلب...', back: 'رجوع', min: 'أقل طلب أونلاين %a', closed: 'الطلب الأونلاين مقفول دلوقتي. كلمنا على واتساب.', e_contact: 'اكتب اسمك ورقم موبايل صحيح.', e_phone: 'رقم الموبايل مش صحيح. اكتب رقم مصري 11 رقم يبدأ بـ 010 أو 011 أو 012 أو 015.',
      e_address: 'اكتب العنوان أو حدد موقعك.', e_empty: 'السلة فاضية.', e_rate: 'طلبات كتير من نفس الجهاز. جرّب بعد شوية.', e_server: 'حصلت مشكلة. جرّب تاني أو كلمنا على واتساب.',
      e_stock: 'الكمية المتاحة مش كفاية:', have: 'متاح', pay_to: 'حوّل المبلغ على', then_upload: 'وارفع صورة الإيصال هنا أو ابعتها على واتساب.', done_h: 'طلبك وصل!',
      done_p: 'رقم طلبك', done_hint: 'هنأكد معاك على الموبايل، وتقدر تتابع الطلب من هنا.', st_pending: 'استلمنا الطلب', st_accepted: 'اتأكد وبيتجهز', st_ready: 'جاهز',
      st_out: 'خرج للتوصيل', st_paid: 'اتسلّم', st_cancelled: 'الطلب اتلغى', st_void: 'اتلغى', st_refund: 'مرتجع', new_order: 'كمّل تسوق', wa_send: 'ابعت الإيصال على واتساب', added: 'اتضاف للسلة',
      track: 'تابع طلبك', sale: 'عرض', off: 'خصم', items: 'قطعة', edit: 'تعديل', soldout: 'خلص', low: 'باقي قليل', avail: 'متاح %q', video: 'فيديو',
      bundle: 'باقة', bxgy: 'اشتري واكسب', mix: 'اختار على مزاجك', pct: 'خصم', amount: 'خصم', free_delivery: 'توصيل مجاني', add_bundle: 'أضف الباقة', shop_now: 'تسوق القسم',
      members: 'للأعضاء بس', join_to_use: 'سجل دخول عشان تستخدمه', over: 'للطلبات فوق %a', instead: 'بدل', bundle_added: 'الباقة اتضافت للسلة',
      house: 'خلطات البيت', mine: 'خلطاتك', builder: 'خلطتك', builder_hint: 'لازم مجموع النسب يبقى 100%. أقل نسبة %m% وأقصى عدد أنواع %n.', add_bean: 'أضف نوع', even: 'وزّع بالتساوي',
      sum: 'المجموع', roast: 'التحميص', grind: 'الطحن', extras: 'إضافات', size: 'حجم الكيس', blend_name: 'اسم الخلطة', blend_name_ph: 'مثلاً: خلطة الصبح',
      save_blend: 'احفظها في حسابي', save_login: 'سجل دخول عشان تحفظها', per_bag: 'للكيس', add_blend: 'أضف للسلة', fix_sum: 'خلي المجموع 100%', blend_saved: 'الخلطة اتحفظت',
      my_blend: 'خلطتي', blend: 'خلطة', bags: 'أكياس', use_blend: 'اطلبها', edit_blend: 'عدّل', del: 'امسح', tried: 'اتطلبت %n مرة',
      club_earn: 'كل %a = نقطة', club_val: 'النقطة = %a', club_min: 'تقدر تستبدل من %n نقطة', club_cap: 'لحد %p% من الطلب', club_signup: 'هدية فتح الحساب', club_ref: 'لما صاحبك يطلب أول مرة',
      club_bd: 'هدية عيد ميلادك', pts: 'نقطة', from_spent: 'من %a مشتريات', x: '×%m', your_level: 'مستواك', club_mine: 'افتح حسابي',
      acct: 'حسابي', signin: 'دخول', register: 'حساب جديد', pin: 'الرقم السري (4 لـ 6 أرقام)', remember: 'افتكرني على الجهاز ده', birthday: 'تاريخ ميلادك', ref: 'كود دعوة',
      claim: 'كود التفعيل من الكاشير', claim_why: 'الرقم ده متسجل عندنا من المحل. اطلب كود التفعيل من الكاشير واكتبه هنا.',
      auth_h: 'اجمع نقاط على كل طلب', auth_p: 'احفظ عناوينك وخلطاتك واطلب تاني بضغطة.', bonus: 'هدية %n نقطة أول ما تفتح الحساب',
      hi: 'أهلاً %n', points: 'نقطة', worth: 'بقيمة %a', next_lvl: 'فاضل %a وتوصل %t', top_lvl: 'إنت في أعلى مستوى',
      t_orders: 'طلباتي', t_addr: 'عناويني', t_rec: 'خلطاتي', t_pts: 'النقاط', t_prof: 'بياناتي', no_orders: 'لسه مفيش طلبات.', no_addr: 'مفيش عناوين محفوظة.', no_rec: 'لسه معندكش خلطات. اعمل واحدة من قسم اعمل خلطتك.',
      reorder: 'اطلب تاني', reordered: 'الطلب اتضاف للسلة', add_addr: 'أضف عنوان', default: 'الأساسي', set_default: 'خليه الأساسي', map: 'الخريطة',
      label: 'اسم العنوان', home: 'البيت', work: 'الشغل', other: 'تاني', area: 'المنطقة', street: 'الشارع', building: 'العمارة', floor: 'الدور', apt: 'الشقة', landmark: 'علامة مميزة', phone2: 'موبايل تاني',
      locate: 'حدد موقعي', locating: 'بنحدد موقعك...', loc_ok: 'اتحدد الموقع', loc_err: 'مش قادرين نحدد موقعك. اكتب العنوان أو الصق لينك خرايط جوجل.', map_paste: 'أو الصق لينك الموقع من خرايط جوجل',
      no_loc: 'حدد موقعك عشان المندوب يوصل أسرع', save_addr: 'احفظ العنوان', save_this_addr: 'احفظ العنوان في حسابي', new_addr: 'عنوان جديد', saved: 'اتحفظ',
      history: 'حركة النقاط', ref_h: 'ادعي صاحبك', ref_p: 'ابعت الكود ده لصاحبك. لما يطلب أول مرة تاخد %n نقطة.', ref_p0: 'ابعت الكود ده لصاحبك يستخدمه وهو بيفتح حسابه.', copy: 'انسخ', copied: 'اتنسخ', share: 'ابعت واتساب',
      marketing: 'ابعتولي العروض الجديدة', change_pin: 'غيّر الرقم السري', old_pin: 'الرقم الحالي', new_pin: 'الرقم الجديد', save_btn: 'احفظ', logout: 'خروج',
      as: 'بتطلب باسم', not_you: 'مش إنت؟', join_nudge: 'سجل دخول وخد %n نقطة على الطلب ده', join_nudge0: 'سجل دخول واجمع نقاط على طلباتك', join: 'دخول',
      use_pts: 'استخدم نقاطك', pts_have: 'معاك %n نقطة', pts_use: 'هتستخدم %n نقطة = خصم %a', pts_min: 'تقدر تستبدل من %n نقطة', pts_line: 'نقاط', earn_line: 'هتكسب %n نقطة على الطلب ده',
      earned: 'هتاخد %n نقطة لما الطلب يتسلم', promo: 'عرض', loading: 'لحظة...', confirm_del: 'متأكد؟',
      types: { earn: 'شراء', redeem: 'استبدال', adjust: 'تعديل', expire: 'انتهاء', birthday: 'عيد ميلاد', signup: 'هدية التسجيل', referral: 'دعوة صديق', refund: 'مرتجع', opening: 'رصيد سابق' } },
    en: { kg: 'kg', g: 'g', per_kg: 'per kg', each: 'each', add: 'Add to cart', update: 'Update cart', weight: 'Weight', note: 'Note', optional: 'optional', required: 'required',
      note_ph: 'e.g. extra fine grind, gift wrap…', cart: 'Your cart', empty: 'Your cart is empty. Pick from the menu.', subtotal: 'Subtotal', delivery: 'Delivery', free: 'Free', total: 'Total',
      checkout: 'Checkout', clear: 'Clear', tier: '%p% off from %m', save: 'You save', free_left: 'Add %a for free delivery', free_ok: 'Your order ships free',
      coupon: 'Coupon', apply: 'Apply', coupon_ok: 'Code applied', name: 'Name', phone: 'Mobile number', how: 'Fulfilment', pickup: 'Pick up', pick_soon: 'Store pickup opens once the branch address is announced', deliver: 'Delivery',
      address: 'Full address', pay: 'Payment', cash: 'Cash', vfcash: 'Vodafone Cash', proof: 'Transfer receipt photo', order_note: 'Order notes', place: 'Place order',
      sending: 'Sending...', back: 'Back', min: 'Minimum online order %a', closed: 'Online ordering is closed right now. Message us on WhatsApp.', e_contact: 'Enter your name and a valid mobile number.', e_phone: 'Invalid mobile number. Enter an 11-digit Egyptian mobile starting with 010, 011, 012 or 015.',
      e_address: 'Enter your address or share your location.', e_empty: 'Your cart is empty.', e_rate: 'Too many orders from this device. Try again shortly.', e_server: 'Something went wrong. Try again or message us on WhatsApp.',
      e_stock: 'Not enough stock for:', have: 'available', pay_to: 'Transfer the amount to', then_upload: 'and upload the receipt here, or send it on WhatsApp.', done_h: 'Order received!',
      done_p: 'Your order number', done_hint: "We'll confirm by phone. Track your order here.", st_pending: 'Order received', st_accepted: 'Confirmed, being prepared', st_ready: 'Ready',
      st_out: 'Out for delivery', st_paid: 'Delivered', st_cancelled: 'Order cancelled', st_void: 'Cancelled', st_refund: 'Refunded', new_order: 'Keep shopping', wa_send: 'Send receipt on WhatsApp', added: 'Added to cart',
      track: 'Track your order', sale: 'Sale', off: 'off', items: 'pcs', edit: 'Edit', soldout: 'Sold out', low: 'Almost gone', avail: '%q available', video: 'Video',
      bundle: 'Bundle', bxgy: 'Buy & get', mix: 'Mix & match', pct: 'Discount', amount: 'Discount', free_delivery: 'Free delivery', add_bundle: 'Add bundle', shop_now: 'Shop the range',
      members: 'Members only', join_to_use: 'Sign in to use it', over: 'on orders over %a', instead: 'instead of', bundle_added: 'Bundle added to cart',
      house: 'House blends', mine: 'Your blends', builder: 'Your blend', builder_hint: 'Ratios must add up to 100%. Minimum %m% per bean, up to %n beans.', add_bean: 'Add a bean', even: 'Split evenly',
      sum: 'Total', roast: 'Roast', grind: 'Grind', extras: 'Extras', size: 'Bag size', blend_name: 'Blend name', blend_name_ph: 'e.g. My morning blend',
      save_blend: 'Save to my account', save_login: 'Sign in to save it', per_bag: 'per bag', add_blend: 'Add to cart', fix_sum: 'Make it 100%', blend_saved: 'Blend saved',
      my_blend: 'My blend', blend: 'Blend', bags: 'bags', use_blend: 'Order it', edit_blend: 'Edit', del: 'Delete', tried: 'Ordered %n times',
      club_earn: 'Every %a = 1 point', club_val: '1 point = %a', club_min: 'Redeem from %n points', club_cap: 'Up to %p% of an order', club_signup: 'Welcome gift', club_ref: 'When a friend orders first',
      club_bd: 'Birthday gift', pts: 'pts', from_spent: 'From %a spent', x: '×%m', your_level: 'Your level', club_mine: 'Open my account',
      acct: 'My account', signin: 'Sign in', register: 'New account', pin: 'PIN (4 to 6 digits)', remember: 'Remember me on this device', birthday: 'Birthday', ref: 'Invite code',
      claim: 'Activation code from the cashier', claim_why: 'This number is already registered in store. Ask the cashier for an activation code and enter it here.',
      auth_h: 'Earn points on every order', auth_p: 'Save your addresses and blends, and reorder in one tap.', bonus: '%n points gift when you sign up',
      hi: 'Hi %n', points: 'points', worth: 'worth %a', next_lvl: '%a more to reach %t', top_lvl: 'You are at the top level',
      t_orders: 'Orders', t_addr: 'Addresses', t_rec: 'Blends', t_pts: 'Points', t_prof: 'Profile', no_orders: 'No orders yet.', no_addr: 'No saved addresses.', no_rec: 'No blends yet. Build one in the blend section.',
      reorder: 'Reorder', reordered: 'Order added to cart', add_addr: 'Add address', default: 'Default', set_default: 'Make default', map: 'Map',
      label: 'Address name', home: 'Home', work: 'Work', other: 'Other', area: 'Area', street: 'Street', building: 'Building', floor: 'Floor', apt: 'Apt', landmark: 'Landmark', phone2: 'Second mobile',
      locate: 'Use my location', locating: 'Finding you...', loc_ok: 'Location set', loc_err: "We couldn't get your location. Type the address or paste a Google Maps link.", map_paste: 'or paste a Google Maps link',
      no_loc: 'Share your location so the courier finds you faster', save_addr: 'Save address', save_this_addr: 'Save this address to my account', new_addr: 'New address', saved: 'Saved',
      history: 'Points history', ref_h: 'Invite a friend', ref_p: 'Send this code to a friend. When they order for the first time you get %n points.', ref_p0: 'Send this code to a friend to use when they sign up.', copy: 'Copy', copied: 'Copied', share: 'Share on WhatsApp',
      marketing: 'Send me new offers', change_pin: 'Change PIN', old_pin: 'Current PIN', new_pin: 'New PIN', save_btn: 'Save', logout: 'Sign out',
      as: 'Ordering as', not_you: 'Not you?', join_nudge: 'Sign in and earn %n points on this order', join_nudge0: 'Sign in and earn points on your orders', join: 'Sign in',
      use_pts: 'Use your points', pts_have: 'You have %n points', pts_use: 'Using %n points = %a off', pts_min: 'Redeem from %n points', pts_line: 'Points', earn_line: 'You will earn %n points on this order',
      earned: 'You will get %n points once delivered', promo: 'Deal', loading: 'One moment...', confirm_del: 'Are you sure?',
      types: { earn: 'Purchase', redeem: 'Redeemed', adjust: 'Adjustment', expire: 'Expired', birthday: 'Birthday', signup: 'Welcome gift', referral: 'Referral', refund: 'Refund', opening: 'Opening balance' } }
  };
  var EN_WORDS = { 'الطحن': 'Grind', 'حبوب كاملة': 'Whole beans', 'إسبريسو': 'Espresso', 'فلتر / V60': 'Filter / V60', 'فرنساوي': 'French press', 'تركي ناعم': 'Fine Turkish', 'تركي': 'Turkish',
    'التغليف': 'Packing', 'عادي': 'Standard', 'هدية': 'Gift wrap', 'جديد': 'New', 'الأكثر طلباً': 'Best seller', 'مميز': 'Featured', 'عرض': 'Sale', 'البرازيل': 'Brazil', 'كولومبيا': 'Colombia',
    'إثيوبيا': 'Ethiopia', 'خلطة': 'Blend', 'فيتنام': 'Vietnam', 'أمريكا': 'USA', 'تركيا': 'Turkey', 'إيران': 'Iran', 'تشيلي': 'Chile', 'مصر': 'Egypt', 'اليمن': 'Yemen', 'الهند': 'India',
    'كينيا': 'Kenya', 'فاتح': 'Light', 'وسط': 'Medium', 'غامق': 'Dark', 'فاتح وسط': 'Medium-light', 'وسط غامق': 'Medium-dark', 'حبهان': 'Cardamom', 'محوّج': 'Spiced', 'العنوان': 'Address', 'البيت': 'Home', 'الشغل': 'Work' };
  function u(k, rep) { var s = (U[lang][k] != null ? U[lang][k] : U.ar[k]); if (s == null) s = k; if (rep) Object.keys(rep).forEach(function (r) { s = String(s).split('%' + r).join(rep[r]); }); return s; }
  function tr(s) { return lang === 'en' ? (EN_WORDS[s] || s) : s; }
  $$('[data-t]').forEach(function (el) { T.ar[el.dataset.t] = el.textContent; });
  $$('[data-ph]').forEach(function (el) { T.ar[el.dataset.ph] = el.placeholder; });

  /* ---------------- helpers ---------------- */
  function money(c) { var v = Math.round(c) / 100, s = v.toLocaleString('en-US', { maximumFractionDigits: 2 }); return lang === 'en' ? 'EGP ' + s : s + ' ج.م'; }
  function wlabel(g) { return g >= 1000 ? (g / 1000) + ' ' + u('kg') : g + ' ' + u('g'); }
  function qlabel(q, unit) { return unit === 'kg' ? (q >= 1 ? +q.toFixed(2) + ' ' + u('kg') : Math.round(q * 1000) + ' ' + u('g')) : (+q.toFixed(2)) + ' ' + u('items'); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function nm(o) { return lang === 'en' && o.name_en ? o.name_en : o.name; }
  function pdesc(p) { return lang === 'en' ? p.desc_en : p.desc; }
  function byId(id) { for (var i = 0; i < PRODS.length; i++) if (PRODS[i].id === +id) return PRODS[i]; return null; }
  function catById(id) { for (var i = 0; i < CATS.length; i++) if (CATS[i].id === +id) return CATS[i]; return null; }
  function store(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } }
  function toast(msg) { var t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast._t); toast._t = setTimeout(function () { t.hidden = true; }, 2200); }
  function fmtDate(s) { var d = String(s || '').slice(0, 10).split('-'); return d.length === 3 ? d[2] + '/' + d[1] + '/' + d[0] : ''; }
  var ILL = { coffee: 'i-bean', nuts: 'i-cashew', honey: 'i-drop', gifts: 'i-box' };
  function lineIcon(line) { return ILL[line] || 'i-nut'; }
  function api(path, body) {
    var opt = body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Kajo': '1' }, body: JSON.stringify(body) };
    opt.credentials = 'same-origin';
    return fetch(path, opt).then(function (r) { return r.json().catch(function () { return { ok: false, error: u('e_server') }; }); }, function () { return { ok: false, error: u('e_server') }; });
  }

  /* ---------------- pricing (mirror of the server; the server re-prices every order) ---------------- */
  function unitPrice(p) { return p.sale && p.sale < p.price ? p.sale : p.price; }
  function tierPct(p, qty) { var b = 0; (p.tiers || []).forEach(function (t) { if (qty + 1e-9 >= +t.min && +t.pct > b) b = +t.pct; }); return Math.min(90, b); }
  function blendKg(parts, extras) {
    var v = 0; (parts || []).forEach(function (pt) { var p = byId(pt.id); if (p) v += unitPrice(p) * pt.pct / 100; });
    v += +RC.fee || 0;
    (RC.extras || []).forEach(function (x) { if ((extras || []).indexOf(x.name) >= 0) v += Math.round((+x.price || 0) * 100); });
    return Math.round(v);
  }
  function recipeById(id) { var all = HOUSE.concat(ME ? ME.recipes : []); for (var i = 0; i < all.length; i++) if (all[i].id === +id) return all[i]; return null; }
  function priceLine(i) {
    if (i.t === 'r') { var r = recipeById(i.r); if (!r) return null; var t = Math.round(r.kg_price * i.g * i.n / 1000); return { gross: t, disc: 0, total: t, was: t, qty: i.g * i.n / 1000 }; }
    if (i.t === 'b') { var tb = Math.round(blendKg(i.blend.parts, i.blend.extras) * i.g * i.n / 1000); return { gross: tb, disc: 0, total: tb, was: tb, qty: i.g * i.n / 1000 }; }
    var p = byId(i.id); if (!p) return null;
    var q = p.unit === 'kg' ? i.g * i.n / 1000 : i.n, gross = Math.round(unitPrice(p) * q), d = Math.round(gross * tierPct(p, q) / 100);
    return { gross: gross, disc: d, total: gross - d, was: Math.round(p.price * q), qty: q };
  }
  function localTotals() {
    var sub = 0, was = 0, plines = [];
    cart.forEach(function (i) { var r = priceLine(i); if (!r) return; sub += r.total; was += r.was; if (i.t === 'p') { var p = byId(i.id); plines.push({ pid: p.id, cat: p.cat, qty: r.qty, total: r.total }); } });
    var promos = window.KJPromo ? KJPromo.apply(plines, OFFERS.filter(function (o) { return KJPromo.isPromo(o) && (!o.members || ME); })) : [];
    var pd = promos.reduce(function (a, p) { return a + p.discount; }, 0), base = sub - pd, best = null, bd = 0;
    OFFERS.forEach(function (o) {
      if (o.coupon || (o.members && !ME) || o.kind === 'free_delivery' || (window.KJPromo && KJPromo.isPromo(o)) || base < o.min) return;
      var b = 0; cart.forEach(function (i) { if (i.t !== 'p') { if (o.scope === 'all') b += priceLine(i).total; return; } var p = byId(i.id); if (o.scope === 'all' || (o.scope === 'product' && p.id === o.target) || (o.scope === 'cat' && p.cat === o.target)) b += priceLine(i).total; });
      b = Math.min(b, base);
      var d = o.kind === 'amount' ? Math.min(b, Math.round(o.value * 100)) : Math.round(b * Math.min(100, o.value) / 100);
      if (d > bd) { bd = d; best = o; }
    });
    var fd = OFFERS.filter(function (o) { return o.kind === 'free_delivery' && !o.coupon && (!o.members || ME); })[0];
    return { sub: sub, promos: promos, offer: best, discount: pd + bd, offerDisc: bd, saved: was - sub + pd + bd, freeAt: fd ? fd.min : 0, freeOk: fd ? sub - pd - bd >= fd.min : false };
  }

  /* ---------------- availability ---------------- */
  function canSell(p) { return !p.block; }
  function inCartQty(pid) { var q = 0; cart.forEach(function (i) { if (i.t === 'p' && i.id === pid) { var r = priceLine(i); if (r) q += r.qty; } }); return q; }
  function limited(p) { return p.avail !== null && p.avail !== undefined && MODE !== 'allow'; }
  function fitWeight(p, grams) {
    var pr = (p.presets || []).slice().sort(function (a, b) { return b - a; });
    if (pr.indexOf(grams) >= 0) return { g: grams, n: 1 };
    for (var k = 0; k < pr.length; k++) if (grams % pr[k] === 0) return { g: pr[k], n: grams / pr[k] };
    var s = pr[pr.length - 1] || 250; return { g: s, n: Math.max(1, Math.ceil(grams / s)) };
  }

  /* ---------------- language + theme + header ---------------- */
  function applyLang() {
    html.lang = lang; html.dir = lang === 'en' ? 'ltr' : 'rtl';
    $$('[data-t]').forEach(function (el) { var v = T[lang][el.dataset.t]; if (v != null) el.textContent = v; });
    $$('[data-ph]').forEach(function (el) { var v = T[lang][el.dataset.ph]; if (v != null) el.placeholder = v; });
    $$('[data-ar]').forEach(function (el) { var v = lang === 'en' ? (el.dataset.en || el.dataset.ar) : el.dataset.ar; if (v) el.textContent = v; });
    $('#langBtn').textContent = lang === 'en' ? 'ع' : 'EN';
    document.title = lang === 'en' ? 'Kajo & Bon · Fresh-roasted coffee, cashews, nuts & raw honey' : 'كاچو و بن · بن محمص النهارده، كاچو، مكسرات وعسل خام';
    renderAll();
  }
  function renderAll() {
    renderMenu(); renderDeals(); renderBlend(); renderReels(); renderClub(); renderBag(); renderAcctBtn();
    if (drawerView) drawerView(); if (modalView) modalView();
  }
  $('#langBtn').addEventListener('click', function () { lang = lang === 'en' ? 'ar' : 'en'; try { localStorage.kjLang = lang; } catch (e) { } applyLang(); });
  $('#themeBtn').addEventListener('click', function () { var t = html.dataset.theme === 'dark' ? 'light' : 'dark'; html.dataset.theme = t; try { localStorage.kjSiteTheme = t; } catch (e) { } });
  var top = $('#top');
  function onScroll() { top.classList.toggle('solid', scrollY > innerHeight * 0.55 - 70); spy(); }
  addEventListener('scroll', function () { requestAnimationFrame(onScroll); }, { passive: true });

  /* ---------------- hero video ---------------- */
  var hv = $('#heroVid');
  if (hv) {
    var slow = navigator.connection && (navigator.connection.saveData || /2g/.test(navigator.connection.effectiveType || ''));
    var calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (hv.dataset.auto && !slow && !calm) { hv.src = hv.dataset.src; var pp = hv.play(); if (pp && pp.catch) pp.catch(function () { }); }
    $('#heroPlay').addEventListener('click', function () { openVideo({ id: +hv.dataset.id, src: hv.dataset.src, poster: hv.poster, title: T[lang].watch || '', wide: true }); });
  }

  /* ---------------- menu ---------------- */
  var query = '', spyLock = 0;
  function matches(p) {
    if (!query) return true;
    var c = catById(p.cat) || {};
    var hay = (p.name + ' ' + (p.name_en || '') + ' ' + (p.desc || '') + ' ' + (p.desc_en || '') + ' ' + (p.origin || '') + ' ' + (c.name || '') + ' ' + (c.name_en || '')).toLowerCase();
    return query.toLowerCase().split(/\s+/).every(function (w) { return hay.indexOf(w) >= 0; });
  }
  function baseG(p) { return p.presets.indexOf(250) >= 0 ? 250 : (p.presets[0] || 1000); }
  function card(p) {
    var c = catById(p.cat) || {}, up = unitPrice(p), out = !canSell(p), n = cartCountOf(p.id);
    var meta = []; if (p.origin) meta.push(esc(tr(p.origin))); if (p.roast) meta.push(lang === 'en' ? esc(tr(p.roast)) + ' roast' : 'تحميص ' + esc(p.roast));
    var price = p.unit === 'kg'
      ? '<b>' + money(Math.round(up * baseG(p) / 1000)) + '</b><small>/ ' + wlabel(baseG(p)) + '</small>' + (p.sale ? '<s>' + money(Math.round(p.price * baseG(p) / 1000)) + '</s>' : '')
      : '<b>' + money(up) + '</b>' + (p.sale ? '<s>' + money(p.price) + '</s>' : '');
    var tags = [];
    if (p.sale) tags.push('<span class="tag sale">' + u('sale') + ' ' + Math.round((1 - p.sale / p.price) * 100) + '%</span>');
    else if (p.badge) tags.push('<span class="tag">' + esc(tr(p.badge)) + '</span>');
    if (!out && p.low) tags.push('<span class="tag low">' + u('low') + '</span>');
    if (videoFor(p)) tags.push('<span class="tag vid"><svg><use href="#i-play"/></svg>' + u('video') + '</span>');
    var tier = (p.tiers || []).length ? '<span class="tier">' + esc(u('tier', { p: p.tiers[p.tiers.length - 1].pct, m: p.tiers[p.tiers.length - 1].min + ' ' + (p.unit === 'kg' ? u('kg') : u('items')) })) + '</span>' : '';
    var av = !out && p.avail !== null && p.avail !== undefined ? '<div class="stock">' + esc(u('avail', { q: qlabel(Math.max(0, p.avail), p.unit) })) + '</div>' : '';
    return '<article class="card' + (out ? ' out' : '') + '" data-open="' + p.id + '" tabindex="0" role="button" aria-label="' + esc(nm(p)) + '"><div class="ph">' +
      (p.image ? '<img loading="lazy" src="' + esc(p.image) + '" alt="">' : '<svg class="ill"><use href="#' + lineIcon(c.line) + '"/></svg>') +
      '<div class="tags">' + tags.join('') + '</div>' + (out ? '<span class="soldout">' + u('soldout') + '</span>' : '<span class="add" data-quick="' + p.id + '" aria-hidden="true"><svg><use href="#i-plus"/></svg></span>') +
      (n ? '<span class="qn">' + n + '</span>' : '') + '</div><div class="body"><h4>' + esc(nm(p)) + '</h4>' + (meta.length ? '<div class="meta"><span>' + meta.join('</span><span>') + '</span></div>' : '') +
      '<div class="price">' + price + '</div>' + tier + av + '</div></article>';
  }
  function renderMenu() {
    var chips = '', body = '', any = false;
    CATS.forEach(function (c) {
      var list = PRODS.filter(function (p) { return p.cat === c.id && matches(p); });
      if (!list.length) return;
      any = true;
      list.sort(function (a, b) { return (a.block ? 1 : 0) - (b.block ? 1 : 0); });
      chips += '<button class="chip" data-go="' + c.id + '"><svg><use href="#' + lineIcon(c.line) + '"/></svg>' + esc(nm(c)) + ' <small>' + list.length + '</small></button>';
      body += '<div class="cat-block" id="cat-' + c.id + '"><div class="cat-title"><h3>' + esc(nm(c)) + '</h3><span>' + list.length + '</span></div><div class="grid">' + list.map(card).join('') + '</div></div>';
    });
    $('#chips').innerHTML = chips; $('#menuBody').innerHTML = body; $('#noResult').hidden = any;
    spy();
  }
  function cartCountOf(pid) { return cart.reduce(function (a, i) { return a + (i.t === 'p' && i.id === pid ? i.n : 0); }, 0); }
  $('#q').addEventListener('input', function (e) { query = e.target.value.trim(); renderMenu(); });
  $('#chips').addEventListener('click', function (e) {
    var b = e.target.closest('[data-go]'); if (!b) return;
    var sec = document.getElementById('cat-' + b.dataset.go); if (!sec) return;
    spyLock = Date.now() + 900; setChip(b.dataset.go);
    scrollTo({ top: sec.getBoundingClientRect().top + scrollY - (top.offsetHeight + $('#filterbar').offsetHeight + 8), behavior: 'smooth' });
  });
  function setChip(id) {
    $$('#chips .chip').forEach(function (t) { var on = t.dataset.go === String(id); if (on !== t.classList.contains('on')) { t.classList.toggle('on', on); if (on) { var c = $('#chips'); c.scrollTo({ left: t.offsetLeft - (c.clientWidth - t.clientWidth) / 2, behavior: 'smooth' }); } } });
  }
  function spy() {
    if (Date.now() < spyLock) return;
    var off = top.offsetHeight + $('#filterbar').offsetHeight + 30, cur = null;
    $$('.cat-block').forEach(function (s) { if (s.getBoundingClientRect().top - off <= 0) cur = s.id.slice(4); });
    if (!cur) { var f = $('.cat-block'); cur = f ? f.id.slice(4) : null; }
    if (cur) setChip(cur);
    var secs = ['menu', 'deals', 'blend', 'club', 'visit'], act = null;
    secs.forEach(function (id) { var el = document.getElementById(id); if (el && !el.hidden && el.getBoundingClientRect().top < innerHeight * 0.4) act = id; });
    $$('.links a').forEach(function (a) { a.classList.toggle('on', a.getAttribute('href') === '#' + act); });
  }
  document.addEventListener('click', function (e) {
    var q = e.target.closest('[data-quick]');
    if (q) { e.stopPropagation(); var p = byId(q.dataset.quick); if (p.unit !== 'kg' && !(p.options || []).length) { addLine({ t: 'p', id: p.id, g: 0, n: 1, opts: [], o: '', note: '' }); toast(u('added')); return; } openProduct(p.id); return; }
    var o = e.target.closest('[data-open]'); if (o && !o.classList.contains('out')) openProduct(+o.dataset.open);
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.matches && e.target.matches('.card[data-open]')) e.target.click(); });

  /* ---------------- product modal ---------------- */
  function videoFor(p) { if (p.video) return { src: p.video, poster: p.image, id: 0 }; for (var i = 0; i < VIDS.length; i++) if (VIDS[i].product === p.id && VIDS[i].place !== 'hero') return VIDS[i]; return null; }
  function openProduct(id, editIdx) {
    var p = byId(id); if (!p) return;
    var ed = editIdx != null ? cart[editIdx] : null;
    var st = { g: ed ? ed.g : (p.unit === 'kg' ? baseG(p) : 0), n: ed ? ed.n : 1, opts: ed ? (ed.opts || []).slice() : (p.options || []).map(function (g) { return (g.choices || [])[0] || ''; }), note: ed ? ed.note || '' : '', media: 'img' };
    var vid = videoFor(p);
    openModal(function () {
      var it = { t: 'p', id: p.id, g: st.g, n: st.n }, pr = priceLine(it), tp = tierPct(p, pr.qty), up = unitPrice(p);
      var have = limited(p) ? Math.max(0, p.avail - inCartQty(p.id) + (ed ? priceLine(ed).qty : 0)) : Infinity;
      var facts = [];
      if (p.origin) facts.push('<span>' + esc(tr(p.origin)) + '</span>');
      if (p.roast) facts.push('<span>' + (lang === 'en' ? esc(tr(p.roast)) + ' roast' : 'تحميص ' + esc(p.roast)) + '</span>');
      (p.tiers || []).forEach(function (t) { facts.push('<span class="t">' + esc(u('tier', { p: t.pct, m: t.min + ' ' + (p.unit === 'kg' ? u('kg') : u('items')) })) + '</span>'); });
      if (p.avail !== null && p.avail !== undefined) facts.push('<span class="' + (p.low ? 'w' : 't') + '">' + esc(u('avail', { q: qlabel(Math.max(0, p.avail), p.unit) })) + '</span>');
      else if (p.low) facts.push('<span class="w">' + u('low') + '</span>');
      var media = st.media === 'vid' && vid ? '<video src="' + esc(vid.src) + '" poster="' + esc(vid.poster || '') + '" autoplay muted loop playsinline controls></video>' : (p.image ? '<img src="' + esc(p.image) + '" alt="">' : '');
      var over = pr.qty > have + 1e-9;
      $('#modal').innerHTML = '<button class="xb" data-mclose aria-label="close"><svg><use href="#i-x"/></svg></button><div class="pm"><div class="pm-media">' + media +
        (vid ? '<div class="mtabs"><button data-media="img" class="' + (st.media === 'img' ? 'on' : '') + '">' + (lang === 'en' ? 'Photo' : 'صورة') + '</button><button data-media="vid" class="' + (st.media === 'vid' ? 'on' : '') + '"><svg><use href="#i-play"/></svg>' + u('video') + '</button></div>' : '') +
        '</div><div class="pm-body"><div class="pm-scroll"><h3>' + esc(nm(p)) + '</h3>' + (pdesc(p) ? '<p class="desc">' + esc(pdesc(p)) + '</p>' : '') +
        '<p class="pp">' + money(up) + ' <small>' + (p.unit === 'kg' ? u('per_kg') : u('each')) + '</small>' + (p.sale ? '<s>' + money(p.price) + '</s>' : '') + '</p>' +
        (facts.length ? '<div class="facts-sm">' + facts.join('') + '</div>' : '') +
        (p.unit === 'kg' ? '<div class="grp"><label>' + u('weight') + '<small>' + u('required') + '</small></label><div class="wts">' + p.presets.map(function (g) {
          return '<button data-g="' + g + '" class="' + (g === st.g ? 'on' : '') + '"' + (g / 1000 > have + 1e-9 ? ' disabled' : '') + '>' + wlabel(g) + '<small>' + money(Math.round(up * g / 1000)) + '</small></button>'; }).join('') + '</div></div>' : '') +
        (p.options || []).map(function (g, gi) { return '<div class="grp"><label>' + esc(tr(g.name)) + '<small>' + u('required') + '</small></label><div class="seg">' + (g.choices || []).map(function (c) {
          return '<button data-og="' + gi + '" data-oc="' + esc(c) + '" class="' + (st.opts[gi] === c ? 'on' : '') + '">' + esc(tr(c)) + '</button>'; }).join('') + '</div></div>'; }).join('') +
        '<div class="grp"><label>' + u('note') + '<small>' + u('optional') + '</small></label><textarea class="inp" id="pnote" dir="auto" maxlength="100" placeholder="' + esc(p.hint || u('note_ph')) + '">' + esc(st.note) + '</textarea></div>' +
        (over ? '<p class="msg err">' + esc(u('avail', { q: qlabel(have, p.unit) })) + '</p>' : '') + '</div>' +
        '<div class="pm-foot"><div class="step"><button data-n="-1" aria-label="-">−</button><span>' + st.n + '</span><button data-n="1" aria-label="+">+</button></div>' +
        '<button class="btn ink" id="addBtn"' + (over ? ' disabled' : '') + '><span>' + (ed ? u('update') : u('add')) + '</span><span>' + money(pr.total) + (tp ? ' <small style="opacity:.7">-' + tp + '%</small>' : '') + '</span></button></div></div></div>';
      $('#modal').onclick = function (e) {
        var b = e.target.closest('button'); if (!b) return;
        st.note = ($('#pnote') || {}).value != null ? $('#pnote').value : st.note;
        if (b.dataset.g) { st.g = +b.dataset.g; modalView(); }
        else if (b.dataset.media) { st.media = b.dataset.media; modalView(); }
        else if (b.dataset.og != null) { st.opts[b.dataset.og] = b.dataset.oc; modalView(); }
        else if (b.dataset.n) { st.n = Math.max(1, Math.min(50, st.n + +b.dataset.n)); modalView(); }
        else if (b.id === 'addBtn') {
          var optTxt = (p.options || []).map(function (g, gi) { return st.opts[gi]; }).filter(Boolean).join(' · ');
          var line = { t: 'p', id: p.id, g: st.g, n: st.n, opts: st.opts, o: optTxt, note: st.note.trim() };
          if (ed) { cart[editIdx] = line; saveCart(); } else addLine(line);
          closeModal(); toast(u('added'));
        }
      };
    }, 'pmodal');
  }

  /* ---------------- deals ---------------- */
  var KIND_LBL = { bundle: 'bundle', bxgy: 'bxgy', mix: 'mix', pct: 'pct', amount: 'amount', free_delivery: 'free_delivery' };
  function selDesc(sel) {
    if (!sel) return '';
    if (sel.pid) { var p = byId(sel.pid); return p ? nm(p) : ''; }
    if (sel.cat) { var c = catById(sel.cat); return c ? nm(c) : ''; }
    return '';
  }
  function bundleLines(o) {
    var out = [];
    ((o.rules || {}).items || []).forEach(function (it) {
      var p = byId(it.pid); if (!p) return;
      if (p.unit === 'kg') { var w = fitWeight(p, Math.round(+it.qty * 1000)); out.push({ t: 'p', id: p.id, g: w.g, n: w.n, opts: (p.options || []).map(function (g) { return (g.choices || [])[0] || ''; }), o: '', note: '' }); }
      else out.push({ t: 'p', id: p.id, g: 0, n: Math.max(1, Math.round(+it.qty)), opts: [], o: '', note: '' });
    });
    out.forEach(function (l) { var p = byId(l.id); l.o = (p.options || []).map(function (g, gi) { return l.opts[gi]; }).filter(Boolean).join(' · '); });
    return out;
  }
  function renderDeals() {
    var cards = [];
    OFFERS.forEach(function (o) {
      if (!o.banner && !(window.KJPromo && KJPromo.isPromo(o))) return;
      var r = o.rules || {}, body = '', price = '', action = '', thumbs = '';
      var desc = lang === 'en' ? (o.desc_en || '') : (o.desc || '');
      if (o.kind === 'bundle') {
        var lines = bundleLines(o), normal = 0, ok = lines.length > 0;
        lines.forEach(function (l) { var p = byId(l.id); if (!canSell(p)) ok = false; normal += Math.round(unitPrice(p) * (p.unit === 'kg' ? l.g * l.n / 1000 : l.n)); thumbs += p.image ? '<img src="' + esc(p.image) + '" alt="">' : ''; });
        body = desc || lines.map(function (l) { var p = byId(l.id); return (p.unit === 'kg' ? wlabel(l.g * l.n) : l.n + ' ' + u('items')) + ' ' + nm(p); }).join(' + ');
        price = '<span class="big">' + money(o.value * 100) + (normal > o.value * 100 ? '<s>' + money(normal) + '</s>' : '') + '</span>';
        action = ok ? '<button class="btn solid" data-bundle="' + o.id + '">' + u('add_bundle') + '</button>' : '<span class="lock">' + u('soldout') + '</span>';
      } else if (o.kind === 'bxgy') {
        body = desc || (lang === 'en' ? 'Buy ' + (r.buy || {}).qty + ' of ' + selDesc(r.buy) + ', get ' + (r.get || {}).qty + ' of ' + selDesc(r.get) + (o.value >= 100 ? ' free' : ' at ' + o.value + '% off')
          : 'اشتري ' + (r.buy || {}).qty + ' من ' + selDesc(r.buy) + ' وخد ' + (r.get || {}).qty + ' ' + (o.value >= 100 ? 'هدية' : 'بخصم ' + o.value + '%'));
        price = '<span class="big">' + (o.value >= 100 ? (lang === 'en' ? 'FREE' : 'هدية') : o.value + '%') + '</span>';
        action = '<button class="btn solid" data-shop="' + ((r.buy || {}).cat || '') + '" data-shopp="' + ((r.buy || {}).pid || '') + '">' + u('shop_now') + '</button>';
      } else if (o.kind === 'mix') {
        body = desc || (lang === 'en' ? 'Any ' + r.qty + ' of ' + selDesc(r.pool) + (r.pct ? ' at ' + o.value + '% off' : ' for ' + money(o.value * 100)) : 'أي ' + r.qty + ' من ' + selDesc(r.pool) + (r.pct ? ' بخصم ' + o.value + '%' : ' بـ ' + money(o.value * 100)));
        price = '<span class="big">' + (r.pct ? o.value + '%' : money(o.value * 100)) + '</span>';
        action = '<button class="btn solid" data-shop="' + ((r.pool || {}).cat || '') + '" data-shopp="' + ((r.pool || {}).pid || '') + '">' + u('shop_now') + '</button>';
      } else if (o.kind === 'free_delivery') {
        body = desc || u('over', { a: money(o.min) }); price = '<span class="big">' + u('free') + '</span>'; action = '<a class="btn solid" href="#menu">' + u('shop_now') + '</a>';
      } else {
        body = desc || (o.min ? u('over', { a: money(o.min) }) : ''); price = '<span class="big">' + (o.kind === 'pct' ? o.value + '%' : money(o.value * 100)) + '</span>';
        action = '<a class="btn solid" href="#menu">' + u('shop_now') + '</a>';
      }
      if (o.members && !ME) action = '<button class="btn solid" data-joinbtn>' + u('join_to_use') + '</button>';
      cards.push('<article class="deal' + (o.members ? ' mem' : '') + '"><div class="d-top"><span class="kind">' + esc(u(KIND_LBL[o.kind] || 'promo')) + (o.members ? ' · ' + u('members') : '') + '</span><h3>' + esc(nm(o)) + '</h3>' +
        (body ? '<p>' + esc(body) + '</p>' : '') + (thumbs ? '<div class="thumbs">' + thumbs + '</div>' : '') + '</div><div class="d-bot">' + price + action + '</div></article>');
    });
    $('#dealGrid').innerHTML = cards.join('');
    $('#deals').hidden = !cards.length;
  }
  $('#dealGrid').addEventListener('click', function (e) {
    var b = e.target.closest('[data-bundle]');
    if (b) { var o = OFFERS.filter(function (x) { return x.id === +b.dataset.bundle; })[0]; bundleLines(o).forEach(addLine); toast(u('bundle_added')); return; }
    var s = e.target.closest('[data-shop]');
    if (s) { if (s.dataset.shopp) return openProduct(+s.dataset.shopp); var sec = document.getElementById('cat-' + s.dataset.shop); if (sec) scrollTo({ top: sec.getBoundingClientRect().top + scrollY - 140, behavior: 'smooth' }); return; }
    if (e.target.closest('[data-joinbtn]')) openAccount();
  });

  /* ---------------- blends ---------------- */
  var BEANS = PRODS.filter(function (p) { return p.blend && p.unit === 'kg'; });
  var bs = store('kjBuilder') || null;
  function freshBuilder() {
    var a = BEANS.filter(canSell);
    return { parts: a.slice(0, 2).map(function (p) { return { id: p.id, pct: 50 }; }), roast: (RC.roasts || [])[Math.floor(((RC.roasts || []).length - 1) / 2)] || '', grind: (RC.grinds || [])[0] || '', extras: [], g: (RC.sizes || [250])[0], name: '', save: !!ME, editId: 0 };
  }
  if (!bs || !bs.parts) bs = freshBuilder();
  function partsBar(parts) { return '<div class="bar">' + parts.map(function (pt, k) { return '<i style="width:' + pt.pct + '%;background:' + COLORS[k % COLORS.length] + '"></i>'; }).join('') + '</div>'; }
  function partsTxt(parts) { return '<div class="parts">' + parts.map(function (pt, k) { return '<span><i style="background:' + COLORS[k % COLORS.length] + '"></i>' + esc(nm(pt)) + ' ' + (+pt.pct) + '%</span>'; }).join('') + '</div>'; }
  function recipeMeta(r) { return [r.roast ? (lang === 'en' ? tr(r.roast) + ' roast' : 'تحميص ' + r.roast) : '', tr(r.grind)].concat((r.extras || []).map(tr)).filter(Boolean).join(' · '); }
  function recipeCard(r, mine) {
    var sizes = RC.sizes || [250], g = sizes.indexOf(r.g) >= 0 ? r.g : sizes[0];
    return '<div class="hb"><div><b>' + esc(r.name) + '</b><div class="small muted">' + esc(recipeMeta(r)) + '</div></div><div class="pr">' + money(Math.round(r.kg_price * g / 1000)) + '<small>/ ' + wlabel(g) + '</small></div>' +
      partsBar(r.parts) + partsTxt(r.parts) + '<div class="row"><div class="seg" data-rsize="' + r.id + '">' + sizes.map(function (s) { return '<button data-rs="' + s + '" class="' + (s === g ? 'on' : '') + '">' + wlabel(s) + '</button>'; }).join('') + '</div>' +
      '<button class="btn ink" data-radd="' + r.id + '" data-g="' + g + '"><svg><use href="#i-plus"/></svg>' + u('add') + '</button>' + (mine ? '<button class="btn ghost" data-redit="' + r.id + '">' + u('edit_blend') + '</button>' : '') + '</div></div>';
  }
  function renderBlend() {
    var show = RC.enabled && (HOUSE.length || (RC.builder && BEANS.length));
    $('#blend').hidden = !show; if (!show) return;
    var h = '';
    if (ME && ME.recipes.length) h += '<h4>' + u('mine') + '</h4>' + ME.recipes.map(function (r) { return recipeCard(r, true); }).join('');
    if (HOUSE.length) h += '<h4>' + u('house') + '</h4>' + HOUSE.map(function (r) { return recipeCard(r, false); }).join('');
    $('#houseBlends').innerHTML = h;
    $('#builder').hidden = !(RC.builder && BEANS.length);
    if (!$('#builder').hidden) paintBuilder();
  }
  function bSum() { return bs.parts.reduce(function (a, p) { return a + (+p.pct || 0); }, 0); }
  function paintBuilder() {
    var sum = Math.round(bSum() * 10) / 10, okSum = Math.abs(sum - 100) <= 0.5, kg = blendKg(bs.parts, bs.extras), maxP = RC.max_parts || 4;
    var used = bs.parts.map(function (p) { return +p.id; });
    var rows = bs.parts.map(function (pt, k) {
      return '<div class="bpart" data-k="' + k + '"><i style="background:' + COLORS[k % COLORS.length] + '"></i><select data-bp="' + k + '" aria-label="bean">' + BEANS.map(function (p) {
        return '<option value="' + p.id + '"' + (p.id === +pt.id ? ' selected' : '') + ((used.indexOf(p.id) >= 0 && p.id !== +pt.id) || !canSell(p) ? ' disabled' : '') + '>' + esc(nm(p)) + ' · ' + money(unitPrice(p)) + '/' + u('kg') + '</option>'; }).join('') +
        '</select><span class="pct">' + (+pt.pct) + '%</span><button class="rm" data-brm="' + k + '" aria-label="remove"' + (bs.parts.length < 2 ? ' disabled' : '') + '><svg><use href="#i-x"/></svg></button>' +
        '<input type="range" min="0" max="100" step="5" value="' + pt.pct + '" data-br="' + k + '" aria-label="%"></div>';
    }).join('');
    var meter = '<div class="meter">' + bs.parts.map(function (pt, k) { return '<i style="width:' + Math.min(100, pt.pct) + '%;background:' + COLORS[k % COLORS.length] + '"></i>'; }).join('') + '</div>';
    var canAdd = okSum && bs.parts.every(function (p) { return +p.pct >= (RC.min_pct || 0); });
    var price = Math.round(kg * bs.g / 1000);
    $('#builder').innerHTML = '<h3>' + u('builder') + '</h3><p class="hint">' + esc(u('builder_hint', { m: RC.min_pct || 0, n: maxP })) + '</p>' + rows +
      '<div class="row" style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">' + (bs.parts.length < Math.min(maxP, BEANS.length) ? '<button class="btn ghost" data-badd style="min-height:38px;font-size:13px"><svg><use href="#i-plus"/></svg>' + u('add_bean') + '</button>' : '') +
      '<button class="btn ghost" data-beven style="min-height:38px;font-size:13px">' + u('even') + '</button></div>' + meter +
      '<div class="meter-l' + (okSum ? '' : ' bad') + '"><span>' + u('sum') + '</span><b>' + sum + '%</b></div>' +
      ((RC.roasts || []).length ? '<div class="bopt"><label>' + u('roast') + '</label><div class="seg">' + RC.roasts.map(function (r) { return '<button data-broast="' + esc(r) + '" class="' + (bs.roast === r ? 'on' : '') + '">' + esc(tr(r)) + '</button>'; }).join('') + '</div></div>' : '') +
      ((RC.grinds || []).length ? '<div class="bopt"><label>' + u('grind') + '</label><div class="seg">' + RC.grinds.map(function (r) { return '<button data-bgrind="' + esc(r) + '" class="' + (bs.grind === r ? 'on' : '') + '">' + esc(tr(r)) + '</button>'; }).join('') + '</div></div>' : '') +
      ((RC.extras || []).length ? '<div class="bopt"><label>' + u('extras') + '</label><div class="seg">' + RC.extras.map(function (x) { return '<button data-bx="' + esc(x.name) + '" class="' + (bs.extras.indexOf(x.name) >= 0 ? 'on' : '') + '">' + esc(tr(x.name)) + (+x.price ? '<small>+' + money(x.price * 100) + '/' + u('kg') + '</small>' : '') + '</button>'; }).join('') + '</div></div>' : '') +
      '<div class="bopt"><label>' + u('size') + '</label><div class="seg">' + (RC.sizes || [250]).map(function (s) { return '<button data-bsize="' + s + '" class="' + (bs.g === s ? 'on' : '') + '">' + wlabel(s) + '<small>' + money(Math.round(kg * s / 1000)) + '</small></button>'; }).join('') + '</div></div>' +
      '<div class="bopt"><label>' + u('blend_name') + '</label><input class="inp" id="bname" dir="auto" maxlength="40" value="' + esc(bs.name) + '" placeholder="' + u('blend_name_ph') + '"></div>' +
      '<div class="bopt"><label class="chk"><input type="checkbox" id="bsave"' + (bs.save ? ' checked' : '') + '>' + (ME ? u('save_blend') : u('save_login')) + '</label></div>' +
      '<div class="bfoot"><div class="tot"><b>' + money(price) + '</b><small>' + wlabel(bs.g) + ' · ' + money(kg) + '/' + u('kg') + '</small></div><button class="btn solid" data-bgo' + (canAdd ? '' : ' disabled') + '>' + (canAdd ? u('add_blend') : u('fix_sum')) + '</button></div>';
  }
  function keepB() { store('kjBuilder', bs); }
  $('#builder').addEventListener('input', function (e) {
    var r = e.target.closest('[data-br]'); if (r) { bs.parts[+r.dataset.br].pct = +r.value; keepB(); var pos = r.value; paintBuilder(); var nr = $('[data-br="' + r.dataset.br + '"]'); if (nr) { nr.value = pos; nr.focus(); } return; }
    if (e.target.id === 'bname') { bs.name = e.target.value; keepB(); }
  });
  $('#builder').addEventListener('change', function (e) {
    var s = e.target.closest('[data-bp]'); if (s) { bs.parts[+s.dataset.bp].id = +s.value; keepB(); paintBuilder(); }
    if (e.target.id === 'bsave') { bs.save = e.target.checked; keepB(); if (bs.save && !ME) { openAccount(); } }
  });
  $('#builder').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    bs.name = ($('#bname') || {}).value || bs.name;
    if (b.dataset.brm) { bs.parts.splice(+b.dataset.brm, 1); }
    else if (b.hasAttribute('data-badd')) { var used = bs.parts.map(function (p) { return +p.id; }), nx = BEANS.filter(function (p) { return used.indexOf(p.id) < 0 && canSell(p); })[0]; if (nx) bs.parts.push({ id: nx.id, pct: 0 }); }
    else if (b.hasAttribute('data-beven')) { var n = bs.parts.length, each = Math.floor(100 / n / 5) * 5; bs.parts.forEach(function (p, k) { p.pct = each; }); bs.parts[0].pct += 100 - each * n; }
    else if (b.dataset.broast != null) bs.roast = b.dataset.broast;
    else if (b.dataset.bgrind != null) bs.grind = b.dataset.bgrind;
    else if (b.dataset.bx != null) { var i = bs.extras.indexOf(b.dataset.bx); if (i >= 0) bs.extras.splice(i, 1); else bs.extras.push(b.dataset.bx); }
    else if (b.dataset.bsize) bs.g = +b.dataset.bsize;
    else if (b.hasAttribute('data-bgo')) return addBlend(b);
    else return;
    keepB(); paintBuilder();
  });
  function addBlend(btn) {
    var name = (bs.name || '').trim() || u('my_blend');
    var blend = { name: name, parts: bs.parts.filter(function (p) { return +p.pct > 0; }).map(function (p) { return { id: +p.id, pct: +p.pct }; }), roast: bs.roast, grind: bs.grind, extras: bs.extras.slice() };
    if (bs.save && ME) {
      btn.disabled = true;
      api('api/account.php?a=recipe', { id: bs.editId || 0, name: name, parts: blend.parts, roast: blend.roast, grind: blend.grind, extras: blend.extras, g: bs.g }).then(function (j) {
        btn.disabled = false;
        if (!j.ok) return toast(j.error || u('e_server'));
        var before = (ME.recipes || []).map(function (r) { return r.id; });
        setMe(j.me);
        var r = bs.editId ? recipeById(bs.editId) : (ME.recipes.filter(function (x) { return before.indexOf(x.id) < 0; })[0] || ME.recipes[0]);
        if (r) addLine({ t: 'r', r: r.id, g: bs.g, n: 1 });
        toast(u('blend_saved')); bs.editId = 0; bs.name = ''; keepB(); renderBlend();
      });
      return;
    }
    addLine({ t: 'b', blend: blend, g: bs.g, n: 1 }); toast(u('added'));
  }
  $('#houseBlends').addEventListener('click', function (e) {
    var sz = e.target.closest('[data-rs]');
    if (sz) { var box = sz.closest('.hb'); $$('[data-rs]', box).forEach(function (x) { x.classList.toggle('on', x === sz); }); var add = $('[data-radd]', box); add.dataset.g = sz.dataset.rs; var r = recipeById(add.dataset.radd); $('.pr', box).innerHTML = money(Math.round(r.kg_price * +sz.dataset.rs / 1000)) + '<small>/ ' + wlabel(+sz.dataset.rs) + '</small>'; return; }
    var a = e.target.closest('[data-radd]'); if (a) { addLine({ t: 'r', r: +a.dataset.radd, g: +a.dataset.g, n: 1 }); toast(u('added')); return; }
    var ed = e.target.closest('[data-redit]'); if (ed) editRecipe(+ed.dataset.redit);
  });
  function editRecipe(id) {
    var r = recipeById(id); if (!r) return;
    bs = { parts: r.parts.map(function (p) { return { id: p.id, pct: p.pct }; }), roast: r.roast, grind: r.grind, extras: (r.extras || []).slice(), g: (RC.sizes || []).indexOf(r.g) >= 0 ? r.g : (RC.sizes || [250])[0], name: r.name, save: true, editId: r.id };
    keepB(); closeDrawer(); paintBuilder(); $('#builder').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* ---------------- reels + video player ---------------- */
  function renderReels() {
    var list = S.video && S.video.reels === false ? [] : VIDS.filter(function (v) { return v.place === 'reel'; });
    $('#reels').hidden = !list.length; if (!list.length) return;
    $('#reelRow').innerHTML = list.map(function (v) {
      var p = v.product ? byId(v.product) : null;
      return '<button class="reel" data-reel="' + v.id + '">' + (v.poster ? '<img loading="lazy" src="' + esc(v.poster) + '" alt="">' : '<video muted preload="metadata" src="' + esc(v.src) + '#t=0.5"></video>') +
        '<span class="pl"><svg><use href="#i-play"/></svg></span><span class="cap">' + esc(lang === 'en' && v.title_en ? v.title_en : v.title) + (p ? '<small>' + esc(nm(p)) + ' · ' + money(unitPrice(p)) + (p.unit === 'kg' ? '/' + u('kg') : '') + '</small>' : '') + '</span></button>';
    }).join('');
  }
  $('#reelRow').addEventListener('click', function (e) { var b = e.target.closest('[data-reel]'); if (!b) return; var v = VIDS.filter(function (x) { return x.id === +b.dataset.reel; })[0]; if (v) openVideo(v); });
  var viewed = {};
  function openVideo(v) {
    if (v.id && !viewed[v.id]) { viewed[v.id] = 1; fetch('api/shop.php?a=video_view&id=' + v.id, { method: 'POST' }).catch(function () { }); }
    var p = v.product ? byId(v.product) : null;
    openModal(function () {
      $('#modal').innerHTML = '<button class="xb" data-mclose aria-label="close"><svg><use href="#i-x"/></svg></button><video src="' + esc(v.src) + '" poster="' + esc(v.poster || '') + '" autoplay playsinline controls' + (v.wide ? '' : ' loop') + '></video>' +
        '<div class="vcap"><b>' + esc(lang === 'en' && v.title_en ? v.title_en : (v.title || '')) + '</b>' + (p && canSell(p) ? '<button class="btn solid" data-vprod="' + p.id + '">' + u('add') + '</button>' : '') + '</div>';
      $('#modal').onclick = function (e) { var b = e.target.closest('[data-vprod]'); if (b) openProduct(+b.dataset.vprod); };
    }, 'vmodal' + (v.wide ? ' wide' : ''));
  }

  /* ---------------- loyalty club ---------------- */
  function renderClub() {
    var on = LOY.enabled && (LOY.tiers || []).length;
    $('#club').hidden = !on; if (!on) return;
    var per = LOY.earn > 0 ? Math.round(100 / LOY.earn) : 0;
    var li = [];
    if (per) li.push('<li><b>1 ' + u('pts') + '</b>' + esc(u('club_earn', { a: money(per) })) + '</li>');
    li.push('<li><b>' + money(LOY.value) + '</b>' + esc(u('club_val', { a: money(LOY.value) })) + ' · ' + esc(u('club_min', { n: LOY.min })) + ' · ' + esc(u('club_cap', { p: LOY.max_pct })) + '</li>');
    if (LOY.signup) li.push('<li><b>+' + LOY.signup + '</b>' + u('club_signup') + '</li>');
    if (LOY.referral) li.push('<li><b>+' + LOY.referral + '</b>' + u('club_ref') + '</li>');
    if (LOY.birthday) li.push('<li><b>+' + LOY.birthday + '</b>' + u('club_bd') + '</li>');
    $('#earnList').innerHTML = li.join('');
    $('#clubBtn').textContent = ME ? u('club_mine') : (T[lang].club_join || T.ar.club_join);
    $('#tierList').innerHTML = LOY.tiers.map(function (t, k) {
      var me = ME && ME.tier.i === k;
      return '<div class="tierc' + (me ? ' me' : '') + '"><span class="lv">' + (k + 1) + '</span><div><b>' + esc(lang === 'en' && t.name_en ? t.name_en : t.name) + (me ? ' · ' + u('your_level') : '') + '</b><span>' + esc(u('from_spent', { a: money(+t.min * 100) })) + '</span></div><span class="x">' + esc(u('x', { m: +t.mult })) + '</span></div>';
    }).join('');
  }
  $('#clubBtn').addEventListener('click', function () { openAccount(); });

  /* ---------------- cart ---------------- */
  var cart = (store('kjCart3') || []).filter(function (i) { return priceLine(i); });
  (store('kjCart2') || []).forEach(function (i) { if (byId(i.id)) cart.push({ t: 'p', id: i.id, g: i.g, n: i.n, opts: i.opts || [], o: i.o || '', note: i.note || '' }); });
  try { localStorage.removeItem('kjCart2'); } catch (e) { }
  var coupon = store('kjCoupon') || '', quote = null, quoteKey = '', fulfil = S.pickup === false ? 'delivery' : (store('kjFulfil') || 'pickup'), usePts = 0; // pickup closed until the branch address is set
  function sameLine(a, b) { return a.t === b.t && (a.t === 'p' ? a.id === b.id && a.g === b.g && (a.o || '') === (b.o || '') && (a.note || '') === (b.note || '') : a.t === 'r' ? a.r === b.r && a.g === b.g : JSON.stringify(a.blend) === JSON.stringify(b.blend) && a.g === b.g); }
  function addLine(l) { var s = cart.filter(function (x) { return sameLine(x, l); })[0]; if (s) s.n = Math.min(50, s.n + l.n); else cart.push(l); saveCart(); }
  function saveCart() { store('kjCart3', cart); renderBag(); renderMenu(); requote(); if (drawerView === cartView) cartView(); }
  function cartN() { return cart.reduce(function (a, i) { return a + i.n; }, 0); }
  function cartItems() {
    return cart.map(function (i) {
      if (i.t === 'r') return { r: i.r, g: i.g, n: i.n };
      if (i.t === 'b') return { blend: i.blend, g: i.g, n: i.n };
      return { id: i.id, g: i.g, n: i.n, o: i.o || '', note: i.note || '' };
    });
  }
  function totals() {
    var t = localTotals(), q = quote && quoteKey === qkey() ? quote : null;
    var fee = q ? q.fee : (fulfil === 'delivery' && !t.freeOk ? S.fee : 0);
    var disc = q ? q.discount : t.discount, sub = q ? q.sub : t.sub, pv = q ? q.points_value : 0;
    return { sub: sub, disc: disc, fee: fee, pv: pv, total: q ? q.total : sub - disc + fee, promos: q ? q.promos : t.promos, offer: q ? q.offer : (t.offer ? { name: t.offer.name, name_en: t.offer.name_en, amount: t.offerDisc } : null),
      freeAt: t.freeAt, freeOk: q ? q.free_delivery : t.freeOk, saved: q ? q.saved : t.saved, earn: q ? q.earn : 0, cap: q ? q.points_cap : 0, short: q ? q.short || [] : [], couponErr: q ? q.coupon_error : '', coupon: q ? q.coupon : '', exact: !!q };
  }
  function renderBag() {
    var n = cartN(), t = totals();
    $('#bagN').textContent = n; $('#bagN').style.visibility = n ? 'visible' : 'hidden';
    $('#bagPill').hidden = !n || !!drawerView;
    $('#pillN').textContent = n; $('#pillT').textContent = money(t.total - (fulfil === 'delivery' ? t.fee : 0));
  }
  function lineView(i, ix) {
    var r = priceLine(i), img = '', title = '', desc = '';
    if (i.t === 'p') { var p = byId(i.id); img = p.image ? '<img src="' + esc(p.image) + '" alt="">' : '<svg><use href="#' + lineIcon((catById(p.cat) || {}).line) + '"/></svg>'; title = nm(p);
      desc = (p.unit === 'kg' ? wlabel(i.g) + (i.n > 1 ? ' × ' + i.n : '') : '× ' + i.n) + (i.o ? ' · ' + i.o.split(' · ').map(tr).join(' · ') : '') + (i.note ? ' · ' + i.note : ''); }
    else { var rc = i.t === 'r' ? recipeById(i.r) : i.blend; img = '<svg><use href="#i-bean"/></svg>'; title = rc.name; desc = wlabel(i.g) + (i.n > 1 ? ' × ' + i.n : '') + ' · ' + rc.parts.map(function (pt) { var pp = byId(pt.id); return (pp ? nm(pp) : '') + ' ' + pt.pct + '%'; }).join(' + '); }
    return '<div class="cl"><div class="th">' + img + '</div><div><b>' + esc(title) + '</b><small>' + esc(desc) + '</small>' + (r.disc ? '<small style="color:var(--olive)">-' + money(r.disc) + '</small>' : '') +
      (i.t === 'p' ? '<a href="#" class="ed" data-edit="' + ix + '">' + u('edit') + '</a>' : '') + '</div><div class="r"><b>' + money(r.total) + '</b><div class="step sm"><button data-q="' + ix + '" data-d="-1">−</button><span>' + i.n + '</span><button data-q="' + ix + '" data-d="1">+</button></div></div></div>';
  }
  function sumsHTML(t, withFee) {
    var h = '<div><span>' + u('subtotal') + '</span><span>' + money(t.sub) + '</span></div>';
    (t.promos || []).forEach(function (p) { h += '<div class="ds"><span>' + esc(nm(p)) + (p.times > 1 ? ' ×' + p.times : '') + '</span><span>-' + money(p.discount) + '</span></div>'; });
    if (t.offer && t.offer.amount) h += '<div class="ds"><span>' + esc(nm(t.offer)) + '</span><span>-' + money(t.offer.amount) + '</span></div>';
    if (withFee && fulfil === 'delivery') h += '<div><span>' + u('delivery') + '</span><span>' + (t.fee ? money(t.fee) : u('free')) + '</span></div>';
    if (t.pv) h += '<div class="ds"><span>' + u('pts_line') + '</span><span>-' + money(t.pv) + '</span></div>';
    var total = withFee ? t.total : t.total - (fulfil === 'delivery' ? t.fee : 0);
    h += '<div class="tot"><span>' + u('total') + '</span><span>' + money(total) + '</span></div>';
    if (t.saved > 0) h += '<div class="sv"><span>' + u('save') + '</span><span>' + money(t.saved) + '</span></div>';
    if (t.earn > 0 && LOY.enabled) h += '<div class="er"><span>' + esc(u('earn_line', { n: t.earn })) + '</span></div>';
    return '<div class="sums">' + h + '</div>';
  }
  function shortHTML(t) {
    if (!t.short.length) return '';
    return '<p class="msg err">' + u('e_stock') + ' ' + t.short.map(function (s) { return esc(lang === 'en' && s.name_en ? s.name_en : s.name) + ' (' + u('have') + ' ' + qlabel(s.have, s.unit) + ')'; }).join('، ') + '</p>';
  }
  function cartView() {
    var t = totals(), last = store('kjLastOrder');
    var body = !cart.length ? '<div class="cart-empty"><svg><use href="#i-bag"/></svg><p>' + u('empty') + '</p>' + (last && last.code ? '<button class="btn ghost" data-track>' + u('track') + ' ' + esc(last.code) + '</button>' : '') + '</div>'
      : cart.map(lineView).join('') +
        (t.freeAt ? '<div class="freebar" style="--p:' + Math.min(100, Math.round((t.sub - t.disc) * 100 / t.freeAt)) + '%">' + (t.freeOk ? u('free_ok') : esc(u('free_left', { a: money(Math.max(0, t.freeAt - t.sub + t.disc)) }))) + '<i></i></div>' : '') +
        sumsHTML(t, false) + shortHTML(t) +
        (!ME && LOY.enabled ? '<div class="nudge"><svg style="width:22px;height:22px;color:var(--honey)"><use href="#i-star"/></svg><span>' + (t.earn ? esc(u('join_nudge', { n: t.earn })) : u('join_nudge0')) + '</span><button class="btn ink" data-join>' + u('join') + '</button></div>' : '');
    $('#drawer').innerHTML = '<div class="dh"><h3>' + u('cart') + '</h3>' + (cart.length ? '<button class="backb" data-clear>' + u('clear') + '</button>' : '') + '<button class="xb" data-dclose aria-label="close"><svg><use href="#i-x"/></svg></button></div>' +
      '<div class="db">' + body + '</div>' + (cart.length ? '<div class="df">' + (S.min && t.sub < S.min ? '<p class="msg err" style="margin:0 0 10px">' + esc(u('min', { a: money(S.min) })) + '</p>' : '') + (!S.open ? '<p class="msg err" style="margin:0 0 10px">' + u('closed') + '</p>' : '') +
      '<button class="btn solid" data-checkout' + (!S.open || t.short.length ? ' disabled' : '') + '><span>' + u('checkout') + '</span><span>' + money(t.total - (fulfil === 'delivery' ? t.fee : 0)) + '</span></button></div>' : '');
    $('#drawer').onclick = function (e) {
      var q = e.target.closest('[data-q]'); if (q) { var i = cart[+q.dataset.q]; i.n += +q.dataset.d; if (i.n <= 0) cart.splice(+q.dataset.q, 1); saveCart(); return; }
      var ed = e.target.closest('[data-edit]'); if (ed) { e.preventDefault(); var ix = +ed.dataset.edit; openProduct(cart[ix].id, ix); return; }
      if (e.target.closest('[data-clear]')) { cart = []; saveCart(); return; }
      if (e.target.closest('[data-checkout]')) { openDrawer(checkoutView); return; }
      if (e.target.closest('[data-track]')) { openDrawer(doneView); return; }
      if (e.target.closest('[data-join]')) { afterAuth = function () { openDrawer(cartView); }; openDrawer(authView); }
    };
  }
  $('#bagBtn').addEventListener('click', function () { openDrawer(cartView); });
  $('#bagPill').addEventListener('click', function () { openDrawer(cartView); });

  /* ---------------- server quote ---------------- */
  var qt = null;
  function qkey() { return JSON.stringify([cartItems(), coupon, fulfil, usePts, ME ? ME.id : 0]); }
  function requote() {
    clearTimeout(qt);
    if (!cart.length) { quote = null; return; }
    var key = qkey();
    qt = setTimeout(function () {
      fetch('api/shop.php?a=quote', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: cartItems(), coupon: coupon, fulfil: fulfil, points: usePts }) })
        .then(function (r) { return r.json(); }).then(function (j) {
          if (!j.ok || key !== qkey()) return;
          quote = j; quoteKey = key; renderBag();
          if (drawerView === cartView) cartView(); else if (drawerView === checkoutView) paintSummary();
        }).catch(function () { });
    }, 150);
  }

  /* ---------------- checkout ---------------- */
  var pay = 'cash', form = store('kjForm') || {}, addrSel = null, newLoc = null, saveAddr = true;
  function defaultAddr() { if (!ME || !ME.addresses.length) return 0; var d = ME.addresses.filter(function (a) { return a.is_default; })[0]; return (d || ME.addresses[0]).id; }
  function keepForm() {
    var f = $('#coForm'); if (!f) return;
    ['name', 'phone', 'address', 'note'].forEach(function (k) { if (f[k]) form[k] = f[k].value; });
    if (f.save_address) saveAddr = f.save_address.checked;
    store('kjForm', { name: form.name, phone: form.phone, address: form.address });
  }
  function mapFrame(lat, lng) {
    if (lat == null || lng == null) return '<div class="mapbox"><div class="none">' + u('no_loc') + '</div></div>';
    var d = 0.004;
    return '<div class="mapbox"><iframe loading="lazy" title="map" src="https://www.openstreetmap.org/export/embed.html?bbox=' + (lng - d) + '%2C' + (lat - d) + '%2C' + (lng + d) + '%2C' + (lat + d) + '&amp;layer=mapnik&amp;marker=' + lat + '%2C' + lng + '"></iframe></div>';
  }
  function parseLoc(s) {
    var m = String(s || '').match(/@(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/) || String(s || '').match(/[?&](?:q|ll|query)=(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/) || String(s || '').match(/(-?\d{1,2}\.\d{3,}),\s*(-?\d{1,3}\.\d{3,})/);
    return m ? { lat: +m[1], lng: +m[2] } : null;
  }
  function locate(cb) {
    if (!navigator.geolocation) { toast(u('loc_err')); return; }
    toast(u('locating'));
    navigator.geolocation.getCurrentPosition(function (pos) { cb({ lat: +pos.coords.latitude.toFixed(6), lng: +pos.coords.longitude.toFixed(6) }); toast(u('loc_ok')); },
      function () { toast(u('loc_err')); }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
  }
  function checkoutView() {
    if (addrSel === null) addrSel = defaultAddr();
    var payBtns = [['cash', u('cash')]].concat(S.instapay ? [['instapay', 'InstaPay']] : []).concat(S.vf ? [['vfcash', u('vfcash')]] : []);
    var who = ME ? '<div class="f"><div class="addr-opt on" style="cursor:default"><svg><use href="#i-user"/></svg><div><b>' + esc(u('as')) + ' ' + esc(ME.name) + '</b><small dir="ltr">' + esc(ME.phone) + '</small></div></div></div>'
      : '<div class="f2"><div class="f"><label>' + u('name') + '</label><input class="inp" name="name" dir="auto" autocomplete="name" value="' + esc(form.name || '') + '"></div>' +
        '<div class="f"><label>' + u('phone') + '</label><input class="inp" name="phone" inputmode="tel" autocomplete="tel" dir="ltr" value="' + esc(form.phone || '') + '"></div></div>';
    var addr = '';
    if (fulfil === 'delivery') {
      var list = ME ? ME.addresses : [];
      addr = '<div class="f"><label>' + u('address') + '</label>' + list.map(function (a) {
        return '<button type="button" class="addr-opt' + (addrSel === a.id ? ' on' : '') + '" data-as="' + a.id + '"><svg><use href="#i-pin"/></svg><div><b>' + esc(tr(a.label)) + (a.is_default ? ' · ' + u('default') : '') + '</b><small>' + esc(a.text) + '</small></div></button>';
      }).join('') + (list.length ? '<button type="button" class="addr-opt' + (addrSel === 0 ? ' on' : '') + '" data-as="0"><svg><use href="#i-plus"/></svg><div><b>' + u('new_addr') + '</b></div></button>' : '') +
      (addrSel === 0 || !list.length ? '<textarea class="inp" name="address" dir="auto" autocomplete="street-address" placeholder="' + esc(u('area') + '، ' + u('street') + '، ' + u('building') + '، ' + u('floor')) + '">' + esc(form.address || '') + '</textarea>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:10px"><button type="button" class="locbtn" data-loc><svg><use href="#i-pin"/></svg>' + u('locate') + '</button><input class="inp" id="mapPaste" dir="ltr" style="flex:1;min-width:160px;height:40px" placeholder="' + esc(u('map_paste')) + '"></div>' +
        mapFrame(newLoc ? newLoc.lat : null, newLoc ? newLoc.lng : null) + (ME ? '<label class="chk" style="margin-top:10px"><input type="checkbox" name="save_address"' + (saveAddr ? ' checked' : '') + '>' + u('save_this_addr') + '</label>' : '') : '') + '</div>';
    }
    var redeem = '';
    if (ME && LOY.enabled) {
      var cap = quote && quoteKey === qkey() ? quote.points_cap : null;
      redeem = '<div class="f"><div class="redeem" id="redeem"><div class="rh"><b>' + u('use_pts') + '</b><small>' + esc(u('pts_have', { n: ME.points })) + '</small></div><div id="redeemIn"></div></div></div>';
    }
    $('#drawer').innerHTML = '<div class="dh"><button class="backb" data-back>' + u('back') + '</button><h3>' + u('checkout') + '</h3><button class="xb" data-dclose aria-label="close"><svg><use href="#i-x"/></svg></button></div>' +
      '<form class="db" id="coForm" autocomplete="on" onsubmit="return false">' +
      '<div class="f"><label>' + u('how') + '</label><div class="seg2"><button type="button" data-f="pickup" class="' + (fulfil === 'pickup' ? 'on' : '') + '"' + (S.pickup === false ? ' disabled style="opacity:.55" title="' + esc(u('pick_soon')) + '"' : '') + '>' + u('pickup') + '</button><button type="button" data-f="delivery" class="' + (fulfil === 'delivery' ? 'on' : '') + '">' + u('deliver') + '</button></div></div>' +
      who + addr +
      '<div class="f"><label>' + u('pay') + '</label><div class="seg2" style="--n:' + payBtns.length + '">' + payBtns.map(function (b) { return '<button type="button" data-p="' + b[0] + '" class="' + (pay === b[0] ? 'on' : '') + '">' + b[1] + '</button>'; }).join('') + '</div>' +
      (pay !== 'cash' ? '<div class="payinfo">' + u('pay_to') + ' <b dir="ltr">' + esc(pay === 'instapay' ? S.instapay : S.vf) + '</b> ' + u('then_upload') + '</div><div class="f" style="margin-top:10px"><label>' + u('proof') + '<small>' + u('optional') + '</small></label><input type="file" name="proof" accept="image/jpeg,image/png,image/webp"></div>' : '') + '</div>' +
      redeem +
      '<div class="f"><label>' + u('coupon') + '</label><div style="display:flex;gap:8px"><input class="inp" id="cpn" dir="ltr" value="' + esc(coupon) + '" placeholder="KAJO10"><button type="button" class="btn ghost" id="cpnBtn">' + u('apply') + '</button></div><div id="cpnMsg"></div></div>' +
      '<div class="f"><label>' + u('order_note') + '<small>' + u('optional') + '</small></label><input class="inp" name="note" dir="auto" value="' + esc(form.note || '') + '"></div>' +
      '<input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true"><div id="coSum"></div><p class="msg err" id="coErr" hidden></p></form>' +
      '<div class="df"><button class="btn solid" id="placeBtn"><span>' + u('place') + '</span><span id="placeAmt"></span></button></div>';
    paintSummary(); requote();
    var mp = $('#mapPaste'); if (mp) mp.addEventListener('change', function () { var l = parseLoc(mp.value); if (l) { keepForm(); newLoc = l; checkoutView(); toast(u('loc_ok')); } else toast(u('loc_err')); });
    $('#drawer').onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-back')) { keepForm(); openDrawer(cartView); return; }
      if (b.dataset.f) { if (b.dataset.f === 'pickup' && S.pickup === false) return; keepForm(); fulfil = b.dataset.f; store('kjFulfil', fulfil); checkoutView(); requote(); }
      else if (b.dataset.as != null) { keepForm(); addrSel = +b.dataset.as; checkoutView(); }
      else if (b.hasAttribute('data-loc')) { keepForm(); locate(function (l) { newLoc = l; checkoutView(); }); }
      else if (b.dataset.p) { keepForm(); pay = b.dataset.p; checkoutView(); }
      else if (b.id === 'cpnBtn') { coupon = $('#cpn').value.trim().toUpperCase(); store('kjCoupon', coupon); requote(); }
      else if (b.id === 'placeBtn') placeOrder();
    };
  }
  function paintRedeem() {
    var box = $('#redeemIn'); if (!box) return;
    var q = quote && quoteKey === qkey() ? quote : null, cap = q ? q.points_cap : 0;
    if (ME.points < LOY.min) { box.innerHTML = '<small>' + esc(u('pts_min', { n: LOY.min })) + '</small>'; return; }
    if (!q) { box.innerHTML = '<small>' + u('loading') + '</small>'; return; }
    if (!cap) { box.innerHTML = '<small>' + esc(u('pts_min', { n: LOY.min })) + '</small>'; return; }
    var v = Math.min(usePts, cap);
    box.innerHTML = '<input type="range" min="0" max="' + cap + '" step="1" value="' + v + '" id="ptsR" aria-label="points"><small id="ptsL">' + esc(u('pts_use', { n: v, a: money(v * LOY.value) })) + '</small>';
    $('#ptsR').addEventListener('input', function (e) { $('#ptsL').textContent = u('pts_use', { n: e.target.value, a: money(e.target.value * LOY.value) }); });
    $('#ptsR').addEventListener('change', function (e) { usePts = +e.target.value; requote(); paintSummary(); });
  }
  function paintSummary() {
    var el = $('#coSum'); if (!el) return;
    var t = totals();
    el.innerHTML = sumsHTML(t, true) + shortHTML(t);
    $('#placeAmt').textContent = money(t.total);
    var m = $('#cpnMsg'); if (m) m.innerHTML = t.exact && coupon ? (t.couponErr ? '<p class="msg err">' + esc(t.couponErr) + '</p>' : (t.coupon ? '<p class="msg ok">' + u('coupon_ok') + '</p>' : '')) : '';
    $('#placeBtn').disabled = !!t.short.length;
    if (ME) paintRedeem();
  }
  function normPhone(s) { var d = String(s || '').replace(/[٠-٩]/g, function (c) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(c); }).replace(/\D+/g, ''); if (/^0020\d{10}$/.test(d)) d = d.slice(4); if (/^20\d{10}$/.test(d)) d = '0' + d.slice(2); if (/^1\d{9}$/.test(d)) d = '0' + d; return d; }
  // Same rule as the server (valid_mobile in inc/phase3.php): Egyptian mobile 010/011/012/015 + 8 digits, not all-same digits.
  function validMobile(p) { var m = /^01[0125](\d{8})$/.exec(p || ''); return !!m && !/^(\d)\1{7}$/.test(m[1]); }
  // One idempotency key per checkout: a double tap or a retry after a dropped connection returns the same order instead of a second one.
  function orderIdem() { var k = store('kjIdem'); if (!k) { k = 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, function () { return (Math.random() * 16 | 0).toString(16); }); store('kjIdem', k); } return k; }
  function placeOrder() {
    var f = $('#coForm'), err = $('#coErr'), btn = $('#placeBtn');
    keepForm();
    function fail(msg) { err.textContent = msg; err.hidden = false; btn.disabled = false; btn.firstChild.textContent = u('place'); err.scrollIntoView({ block: 'nearest' }); }
    var phone = ME ? ME.phone : normPhone(form.phone);
    if (!ME && !(form.name || '').trim()) return fail(u('e_contact'));
    if (!ME && !validMobile(phone)) return fail(u('e_phone'));
    var useSaved = fulfil === 'delivery' && ME && ME.addresses.length && addrSel;
    if (fulfil === 'delivery' && !useSaved && (form.address || '').trim().length < 6 && !newLoc) return fail(u('e_address'));
    var fd = new FormData(f);
    fd.set('name', ME ? ME.name : form.name); fd.set('phone', phone); fd.set('fulfil', fulfil); fd.set('pay', pay); fd.set('coupon', coupon); fd.set('items', JSON.stringify(cartItems())); fd.set('idem', orderIdem());
    if (useSaved) fd.set('address_id', addrSel); else if (fulfil === 'delivery' && newLoc) { fd.set('lat', newLoc.lat); fd.set('lng', newLoc.lng); if (!(form.address || '').trim()) fd.set('address', 'https://maps.google.com/?q=' + newLoc.lat + ',' + newLoc.lng); }
    if (ME && saveAddr && !useSaved) fd.set('save_address', '1'); else fd.delete('save_address');
    if (ME && usePts) fd.set('points', usePts);
    btn.disabled = true; btn.firstChild.textContent = u('sending'); err.hidden = true;
    fetch('api/shop.php?a=order', { method: 'POST', credentials: 'same-origin', body: fd }).then(function (r) { return r.json().catch(function () { return { ok: false, error: 'server' }; }); }).then(function (j) {
      if (!j.ok) {
        if (j.error === 'stock') { quote = null; requote(); return fail(u('e_stock') + ' ' + (j.short || []).map(function (s) { return (lang === 'en' && s.name_en ? s.name_en : s.name) + ' (' + u('have') + ' ' + qlabel(s.have, s.unit) + ')'; }).join('، ')); }
        return fail(({ contact: u('e_contact'), phone: u('e_phone'), pickup_off: u('pick_soon'), address: u('e_address'), empty: u('e_empty'), rate: u('e_rate'), closed: u('closed'), min: u('min', { a: money(j.min || S.min || 0) }) })[j.error] || u('e_server'));
      }
      store('kjIdem', '');
      store('kjLastOrder', { code: j.code, k: j.k, total: j.total, pay: pay, earn: j.earn || 0, at: Date.now() });
      cart = []; coupon = ''; usePts = 0; newLoc = null; addrSel = null; store('kjCoupon', ''); saveCart(); lastStatus = 'pending';
      if (ME) api('api/account.php?a=me').then(function (r) { if (r.ok && r.me) setMe(r.me); });
      openDrawer(doneView);
    });
  }

  /* ---------------- done + tracking ---------------- */
  var pollT = null, lastStatus = 'pending', lastDriver = null;
  function stopPoll() { clearTimeout(pollT); pollT = null; }
  function doneView() {
    var o = store('kjLastOrder'); if (!o) return cartView();
    var steps = ['pending', 'accepted', 'ready', 'out', 'paid'], cur = steps.indexOf(lastStatus);
    var waTxt = (lang === 'en' ? 'Payment receipt for order ' : 'إيصال الدفع لطلب ') + o.code;
    $('#drawer').innerHTML = '<div class="dh"><h3>' + u('track') + '</h3><button class="xb" data-dclose aria-label="close"><svg><use href="#i-x"/></svg></button></div><div class="db"><div class="done">' +
      '<div class="ok"><svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-10" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></div><h3>' + u('done_h') + '</h3>' +
      '<p class="muted" style="margin:6px 0 0">' + u('done_p') + '</p><div class="code" dir="ltr">' + esc(o.code) + '</div>' + (o.total ? '<p style="margin:0">' + money(o.total) + '</p>' : '') +
      (o.earn ? '<p><span class="earned"><svg style="width:14px;height:14px"><use href="#i-star"/></svg>' + esc(u('earned', { n: o.earn })) + '</span></p>' : '') + '<p class="muted small">' + u('done_hint') + '</p>' +
      '<div class="track">' + (['cancelled', 'void', 'refund'].indexOf(lastStatus) >= 0 ? '<div class="on"><i style="background:var(--danger);border-color:var(--danger)"></i>' + u('st_' + lastStatus) + '</div>' : steps.map(function (s, ix) { return '<div class="' + (ix <= cur ? 'on' : '') + '"><i></i>' + u('st_' + s) + '</div>'; }).join('')) + '</div>' +
      (lastDriver && lastStatus === 'out' ? '<div class="driver-box"><b>' + esc((lang === 'en' ? 'Your driver: ' : 'المندوب: ') + lastDriver.name) + '</b>' +
        (lastDriver.lat ? ' · <a target="_blank" rel="noopener" href="https://maps.google.com/?q=' + lastDriver.lat + ',' + lastDriver.lng + '">' + (lang === 'en' ? 'Where is he now' : 'مكانه دلوقتي') + '</a>' : '') +
        (lastDriver.phone ? ' · <a dir="ltr" href="tel:' + esc(lastDriver.phone) + '">' + esc(lastDriver.phone) + '</a>' : '') + '</div>' : '') +
      (o.pay && o.pay !== 'cash' ? '<a class="btn ghost wide" target="_blank" rel="noopener" href="https://wa.me/' + esc(String(S.wa || '').replace(/\D+/g, '')) + '?text=' + encodeURIComponent(waTxt) + '">' + u('wa_send') + '</a>' : '') +
      '</div></div><div class="df"><button class="btn solid" data-dclose style="justify-content:center">' + u('new_order') + '</button></div>';
    $('#drawer').onclick = null;
    if (!pollT && o.k) poll();
  }
  function poll() {
    var o = store('kjLastOrder'); if (!o || !o.k) return;
    fetch('api/shop.php?a=track&c=' + encodeURIComponent(o.code) + '&k=' + encodeURIComponent(o.k)).then(function (r) { return r.json(); }).then(function (j) {
      if (j.ok && (j.order.status !== lastStatus || JSON.stringify(j.order.driver) !== JSON.stringify(lastDriver))) { lastStatus = j.order.status; lastDriver = j.order.driver || null; if (drawerView === doneView) doneView(); }
    }).catch(function () { }).then(function () { pollT = drawerView === doneView && ['paid', 'cancelled', 'void', 'refund'].indexOf(lastStatus) < 0 ? setTimeout(poll, 15000) : null; });
  }

  /* ---------------- account ---------------- */
  var afterAuth = null, authTab = 'login', needClaim = false, acctTab = 'orders';
  function setMe(me) { ME = me; renderAcctBtn(); renderBlend(); renderClub(); renderDeals(); quote = null; requote(); }
  function renderAcctBtn() {
    $('#acctLbl').textContent = ME ? (ME.name || '').split(' ')[0] || u('acct') : (T[lang].login || T.ar.login);
    var p = $('#acctBtn .pts'); if (p) p.remove();
    if (ME && LOY.enabled) $('#acctBtn').insertAdjacentHTML('beforeend', '<span class="pts">' + ME.points + '</span>');
  }
  function openAccount() { openDrawer(ME ? accountView : authView); }
  $('#acctBtn').addEventListener('click', openAccount);
  function authView() {
    var ref = store('kjRef') || '';
    $('#drawer').innerHTML = '<div class="dh"><h3>' + u('acct') + '</h3><button class="xb" data-dclose aria-label="close"><svg><use href="#i-x"/></svg></button></div><form class="db" id="authF" onsubmit="return false">' +
      '<div class="auth-art"><svg><use href="#i-bean"/></svg><div><b>' + u('auth_h') + '</b><small>' + u('auth_p') + (LOY.signup ? ' ' + esc(u('bonus', { n: LOY.signup })) : '') + '</small></div></div>' +
      '<div class="seg2 auth-tabs"><button type="button" data-at="login" class="' + (authTab === 'login' ? 'on' : '') + '">' + u('signin') + '</button><button type="button" data-at="register" class="' + (authTab === 'register' ? 'on' : '') + '">' + u('register') + '</button></div>' +
      (authTab === 'register' ? '<div class="f"><label>' + u('name') + '</label><input class="inp" name="name" dir="auto" autocomplete="name" required value="' + esc(form.name || '') + '"></div>' : '') +
      '<div class="f"><label>' + u('phone') + '</label><input class="inp" name="phone" dir="ltr" inputmode="tel" autocomplete="tel" placeholder="01xxxxxxxxx" value="' + esc(form.phone || '') + '"></div>' +
      '<div class="f"><label>' + u('pin') + '</label><input class="inp" name="pin" dir="ltr" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="' + (authTab === 'login' ? 'current-password' : 'new-password') + '"></div>' +
      (authTab === 'register' ? '<div class="f2"><div class="f"><label>' + u('birthday') + '<small>' + u('optional') + '</small></label><input class="inp" type="date" name="birthday" dir="ltr"></div><div class="f"><label>' + u('ref') + '<small>' + u('optional') + '</small></label><input class="inp" name="ref" dir="ltr" value="' + esc(ref) + '"></div></div>' +
        (needClaim ? '<div class="f"><label>' + u('claim') + '</label><input class="inp" name="claim" dir="ltr"><p class="msg ok">' + u('claim_why') + '</p></div>' : '') : '<label class="chk"><input type="checkbox" name="remember" checked>' + u('remember') + '</label>') +
      '<p class="msg err" id="authErr" hidden></p></form><div class="df"><button class="btn solid" id="authGo" style="justify-content:center">' + (authTab === 'login' ? u('signin') : u('register')) + '</button></div>';
    $('#drawer').onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.at) { authTab = b.dataset.at; needClaim = false; authView(); }
      else if (b.id === 'authGo') doAuth(b);
    };
    $('#authF').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); doAuth($('#authGo')); } });
  }
  function doAuth(btn) {
    var f = $('#authF'), err = $('#authErr'), d = {};
    ['name', 'phone', 'pin', 'birthday', 'ref', 'claim'].forEach(function (k) { if (f[k]) d[k] = f[k].value.trim(); });
    if (f.remember) d.remember = f.remember.checked;
    d.phone = (d.phone || '').replace(/\D+/g, '');
    btn.disabled = true; err.hidden = true;
    api('api/account.php?a=' + authTab, d).then(function (j) {
      btn.disabled = false;
      if (!j.ok) { if (j.need_claim) { needClaim = true; authView(); var e2 = $('#authErr'); e2.textContent = j.error; e2.hidden = false; return; } err.textContent = j.error || u('e_server'); err.hidden = false; return; }
      form.name = j.me.name; form.phone = j.me.phone; store('kjForm', { name: form.name, phone: form.phone, address: form.address });
      setMe(j.me); bs.save = true; keepB(); renderBlend();
      var go = afterAuth; afterAuth = null;
      if (go) go(); else openDrawer(accountView);
    });
  }
  function accountView() {
    if (!ME) return authView();
    var m = ME, nx = m.next, prog = nx ? Math.min(100, Math.round(m.spent * 100 / (m.spent + nx.left))) : 100;
    var tabs = [['orders', u('t_orders')], ['addr', u('t_addr')], ['rec', u('t_rec')]].concat(LOY.enabled ? [['pts', u('t_pts')]] : []).concat([['prof', u('t_prof')]]);
    var body = '';
    if (acctTab === 'orders') {
      body = m.orders.length ? m.orders.map(function (o, k) {
        return '<div class="li"><div class="lt"><b dir="ltr">' + esc(o.code) + '</b><span class="st ' + esc(o.status) + '">' + esc(u('st_' + o.status)) + '</span></div><small>' + fmtDate(o.at) + ' · ' + money(o.total) + '</small>' +
          '<small>' + esc(o.lines.map(function (l) { return l.name; }).join('، ')) + '</small><div class="acts"><button class="pri" data-reorder="' + k + '">' + u('reorder') + '</button>' + (o.track ? '<button data-otrack="' + esc(o.track) + '">' + u('track') + '</button>' : '') + '</div></div>';
      }).join('') : '<p class="muted">' + u('no_orders') + '</p>';
    } else if (acctTab === 'addr') {
      body = (m.addresses.length ? m.addresses.map(function (a) {
        return '<div class="li"><div class="lt"><b>' + esc(tr(a.label)) + '</b>' + (a.is_default ? '<span class="st paid">' + u('default') + '</span>' : '') + '</div><small>' + esc(a.text) + '</small><div class="acts">' +
          (a.map ? '<a href="' + esc(a.map) + '" target="_blank" rel="noopener">' + u('map') + '</a>' : '') + '<button data-aedit="' + a.id + '">' + u('edit') + '</button>' + (a.is_default ? '' : '<button data-adef="' + a.id + '">' + u('set_default') + '</button>') + '<button class="del" data-adel="' + a.id + '">' + u('del') + '</button></div></div>';
      }).join('') : '<p class="muted">' + u('no_addr') + '</p>') + '<button class="btn ghost wide" style="margin-top:14px" data-aedit="0"><svg><use href="#i-plus"/></svg>' + u('add_addr') + '</button>';
    } else if (acctTab === 'rec') {
      body = m.recipes.length ? m.recipes.map(function (r) {
        return '<div class="li"><div class="lt"><b>' + esc(r.name) + '</b><span class="pt">' + money(r.kg_price) + '/' + u('kg') + '</span></div><small>' + esc(r.parts.map(function (p) { return nm(p) + ' ' + p.pct + '%'; }).join(' + ')) + '</small><small>' + esc(recipeMeta(r)) + (r.times ? ' · ' + u('tried', { n: r.times }) : '') + '</small>' +
          '<div class="acts"><button class="pri" data-rord="' + r.id + '">' + u('use_blend') + ' · ' + wlabel(r.g) + '</button><button data-redit2="' + r.id + '">' + u('edit_blend') + '</button><button class="del" data-rdel="' + r.id + '">' + u('del') + '</button></div></div>';
      }).join('') : '<p class="muted">' + u('no_rec') + '</p>';
    } else if (acctTab === 'pts') {
      var link = location.origin + location.pathname + '?ref=' + encodeURIComponent(m.ref_code);
      body = '<div class="refbox"><code dir="ltr">' + esc(m.ref_code) + '</code><button class="btn ghost" data-copy="' + esc(m.ref_code) + '" style="min-height:38px">' + u('copy') + '</button></div><p class="small muted">' + esc(LOY.referral ? u('ref_p', { n: LOY.referral }) : u('ref_p0')) + '</p>' +
        '<a class="btn ghost wide" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent((lang === 'en' ? 'Try Kajo & Bon coffee. Use my code ' : 'جرب بن كاچو و بن، واستخدم كودي ') + m.ref_code + ' ' + link) + '">' + u('share') + '</a>' +
        '<h4 style="margin:22px 0 4px">' + u('history') + '</h4>' + (m.history.length ? m.history.map(function (h) {
          return '<div class="li"><div class="lt"><b>' + esc(U[lang].types[h.type] || h.label) + '</b><span class="pt ' + (h.points >= 0 ? 'plus' : 'minus') + '" dir="ltr">' + (h.points > 0 ? '+' : '') + h.points + '</span></div><small>' + fmtDate(h.at) + (h.note ? ' · ' + esc(h.note) : '') + '</small></div>';
        }).join('') : '<p class="muted">—</p>');
    } else {
      body = '<form id="profF" onsubmit="return false"><div class="f"><label>' + u('name') + '</label><input class="inp" name="name" dir="auto" value="' + esc(m.name) + '"></div>' +
        '<div class="f"><label>' + u('phone') + '</label><input class="inp" dir="ltr" value="' + esc(m.phone) + '" disabled></div>' +
        (m.birthday ? '' : '<div class="f"><label>' + u('birthday') + '<small>' + u('optional') + '</small></label><input class="inp" type="date" name="birthday" dir="ltr"></div>') +
        '<label class="chk"><input type="checkbox" name="marketing"' + (m.marketing ? ' checked' : '') + '>' + u('marketing') + '</label><button class="btn ink wide" style="margin-top:14px" data-prof>' + u('save_btn') + '</button>' +
        '<h4 style="margin:26px 0 10px">' + u('change_pin') + '</h4><div class="f2"><div class="f"><label>' + u('old_pin') + '</label><input class="inp" name="old" type="password" inputmode="numeric" maxlength="6" dir="ltr" autocomplete="current-password"></div><div class="f"><label>' + u('new_pin') + '</label><input class="inp" name="new" type="password" inputmode="numeric" maxlength="6" dir="ltr" autocomplete="new-password"></div></div>' +
        '<button class="btn ghost wide" data-pin>' + u('change_pin') + '</button><p class="msg err" id="profErr" hidden></p></form>' +
        '<button class="btn line wide" style="margin-top:26px;color:var(--danger)" data-logout>' + u('logout') + '</button>';
    }
    $('#drawer').innerHTML = '<div class="dh"><h3>' + u('acct') + '</h3><button class="xb" data-dclose aria-label="close"><svg><use href="#i-x"/></svg></button></div><div class="db">' +
      '<div class="mcard"><div class="hi">' + esc(u('hi', { n: (m.name || '').split(' ')[0] })) + '</div>' + (LOY.enabled ? '<span class="tier"><svg><use href="#i-star"/></svg>' + esc(lang === 'en' ? m.tier.name_en : m.tier.name) + '</span>' +
        '<div class="ptsbig"><b>' + m.points + '</b><span>' + u('points') + ' · ' + esc(u('worth', { a: money(m.points_value) })) + '</span></div><div class="prog"><i style="width:' + prog + '%"></i></div><small>' + (nx ? esc(u('next_lvl', { a: money(nx.left), t: lang === 'en' ? nx.name_en : nx.name })) : u('top_lvl')) + '</small>' : '') + '</div>' +
      '<div class="mtabs2">' + tabs.map(function (t) { return '<button data-tab="' + t[0] + '" class="' + (acctTab === t[0] ? 'on' : '') + '">' + t[1] + '</button>'; }).join('') + '</div>' + body + '</div>';
    $('#drawer').onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var d = b.dataset;
      if (d.tab) { acctTab = d.tab; accountView(); }
      else if (d.reorder != null) reorder(m.orders[+d.reorder]);
      else if (d.otrack) { var p = d.otrack.split('.'); store('kjLastOrder', { code: p[0], k: p[1] }); lastStatus = ''; stopPoll(); openDrawer(doneView); }
      else if (d.aedit != null) addrModal(+d.aedit);
      else if (d.adef) api('api/account.php?a=address_default', { id: +d.adef }).then(meResp);
      else if (d.adel) { if (confirmTwice(b)) api('api/account.php?a=address_del', { id: +d.adel }).then(meResp); }
      else if (d.rord) { var r = recipeById(+d.rord); addLine({ t: 'r', r: r.id, g: (RC.sizes || []).indexOf(r.g) >= 0 ? r.g : (RC.sizes || [250])[0], n: 1 }); toast(u('added')); }
      else if (d.redit2) editRecipe(+d.redit2);
      else if (d.rdel) { if (confirmTwice(b)) api('api/account.php?a=recipe_del', { id: +d.rdel }).then(meResp); }
      else if (d.copy) { try { navigator.clipboard.writeText(d.copy); } catch (x) { } toast(u('copied')); }
      else if (b.hasAttribute('data-prof')) { var f = $('#profF'); api('api/account.php?a=profile', { name: f.name.value, birthday: f.birthday ? f.birthday.value : '', marketing: f.marketing.checked }).then(function (j) { meResp(j); if (j.ok) toast(u('saved')); }); }
      else if (b.hasAttribute('data-pin')) { var g = $('#profF'); api('api/account.php?a=pin', { old: g.old.value, new: g['new'].value }).then(function (j) { if (!j.ok) { $('#profErr').textContent = j.error; $('#profErr').hidden = false; return; } toast(u('saved')); meResp(j); }); }
      else if (b.hasAttribute('data-logout')) api('api/account.php?a=logout', {}).then(function () { setMe(null); usePts = 0; openDrawer(authView); });
    };
  }
  function confirmTwice(b) { if (b.dataset.sure) return true; b.dataset.sure = 1; b.textContent = u('confirm_del'); setTimeout(function () { delete b.dataset.sure; b.textContent = u('del'); }, 3000); return false; }
  function meResp(j) { if (!j.ok) { toast(j.error || u('e_server')); return; } setMe(j.me); if (drawerView === accountView) accountView(); }
  function reorder(o) {
    var n = 0;
    o.lines.forEach(function (l) {
      if (l.r && recipeById(l.r)) { var sizes = RC.sizes || [250], g = Math.round(l.qty * 1000), s = sizes.indexOf(g) >= 0 ? g : sizes.filter(function (x) { return g % x === 0; }).pop() || sizes[0]; addLine({ t: 'r', r: l.r, g: s, n: Math.max(1, Math.round(g / s)) }); n++; return; }
      var p = l.id ? byId(l.id) : null; if (!p || !canSell(p)) return;
      if (p.unit === 'kg') { var w = fitWeight(p, Math.round(l.qty * 1000)), opts = (p.options || []).map(function (g) { return (g.choices || [])[0] || ''; }); addLine({ t: 'p', id: p.id, g: w.g, n: w.n, opts: opts, o: opts.filter(Boolean).join(' · '), note: '' }); }
      else addLine({ t: 'p', id: p.id, g: 0, n: Math.max(1, Math.round(l.qty)), opts: [], o: '', note: '' });
      n++;
    });
    toast(n ? u('reordered') : u('soldout'));
    if (n) openDrawer(cartView);
  }
  function addrModal(id) {
    var a = id ? ME.addresses.filter(function (x) { return x.id === id; })[0] : { label: 'البيت', area: '', street: '', building: '', floor: '', apt: '', landmark: '', phone2: '', lat: null, lng: null, is_default: ME.addresses.length ? 0 : 1 };
    var st = { label: a.label, lat: a.lat, lng: a.lng };
    openModal(function () {
      var f = $('#addrF'); if (f) ['area', 'street', 'building', 'floor', 'apt', 'landmark', 'phone2'].forEach(function (k) { a[k] = f[k].value; });
      var labels = ['البيت', 'الشغل'];
      $('#modal').innerHTML = '<button class="xb" data-mclose aria-label="close"><svg><use href="#i-x"/></svg></button><form class="db" id="addrF" onsubmit="return false" style="padding:26px"><h3 style="font-size:22px;margin-bottom:16px">' + (id ? u('edit') : u('add_addr')) + '</h3>' +
        '<div class="f"><label>' + u('label') + '</label><div class="seg">' + labels.map(function (l) { return '<button type="button" data-lb="' + l + '" class="' + (st.label === l ? 'on' : '') + '">' + esc(tr(l)) + '</button>'; }).join('') +
        '<input class="inp" name="label" dir="auto" style="flex:1;min-width:120px;height:40px" maxlength="30" placeholder="' + u('other') + '" value="' + esc(labels.indexOf(st.label) >= 0 ? '' : st.label) + '"></div></div>' +
        '<div class="f2"><div class="f"><label>' + u('area') + '</label><input class="inp" name="area" dir="auto" value="' + esc(a.area) + '"></div><div class="f"><label>' + u('street') + '</label><input class="inp" name="street" dir="auto" value="' + esc(a.street) + '"></div></div>' +
        '<div class="f2" style="grid-template-columns:1fr 1fr 1fr"><div class="f"><label>' + u('building') + '</label><input class="inp" name="building" dir="auto" value="' + esc(a.building) + '"></div><div class="f"><label>' + u('floor') + '</label><input class="inp" name="floor" dir="auto" value="' + esc(a.floor) + '"></div><div class="f"><label>' + u('apt') + '</label><input class="inp" name="apt" dir="auto" value="' + esc(a.apt) + '"></div></div>' +
        '<div class="f2"><div class="f"><label>' + u('landmark') + '<small>' + u('optional') + '</small></label><input class="inp" name="landmark" dir="auto" value="' + esc(a.landmark) + '"></div><div class="f"><label>' + u('phone2') + '<small>' + u('optional') + '</small></label><input class="inp" name="phone2" dir="ltr" inputmode="tel" value="' + esc(a.phone2) + '"></div></div>' +
        '<div class="f"><div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="locbtn" data-loc><svg><use href="#i-pin"/></svg>' + u('locate') + '</button><input class="inp" id="amap" dir="ltr" style="flex:1;min-width:160px;height:40px" placeholder="' + esc(u('map_paste')) + '"></div>' + mapFrame(st.lat, st.lng) + '</div>' +
        '<label class="chk"><input type="checkbox" name="is_default"' + (a.is_default ? ' checked' : '') + '>' + u('set_default') + '</label><p class="msg err" id="aErr" hidden></p>' +
        '<button class="btn solid wide" style="margin-top:16px" data-asave>' + u('save_addr') + '</button></form>';
      $('#amap').addEventListener('change', function (e) { var l = parseLoc(e.target.value); if (l) { st.lat = l.lat; st.lng = l.lng; modalView(); toast(u('loc_ok')); } else toast(u('loc_err')); });
      $('#modal').onclick = function (e) {
        var b = e.target.closest('button'); if (!b) return;
        if (b.dataset.lb) { st.label = b.dataset.lb; $('#addrF').label.value = ''; modalView(); }
        else if (b.hasAttribute('data-loc')) locate(function (l) { st.lat = l.lat; st.lng = l.lng; modalView(); });
        else if (b.hasAttribute('data-asave')) {
          var g = $('#addrF'), d = { id: id, label: g.label.value.trim() || st.label, lat: st.lat, lng: st.lng, is_default: g.is_default.checked };
          ['area', 'street', 'building', 'floor', 'apt', 'landmark', 'phone2'].forEach(function (k) { d[k] = g[k].value.trim(); });
          b.disabled = true;
          api('api/account.php?a=address', d).then(function (j) { b.disabled = false; if (!j.ok) { $('#aErr').textContent = j.error; $('#aErr').hidden = false; return; } setMe(j.me); closeModal(); toast(u('saved')); if (drawerView) drawerView(); });
        }
      };
    }, 'amodal');
  }

  /* ---------------- drawer + modal plumbing ---------------- */
  var drawerView = null, modalView = null;
  function openDrawer(fn) { drawerView = fn; fn(); $('#drawerWrap').hidden = false; document.body.style.overflow = 'hidden'; renderBag(); }
  function closeDrawer() { $('#drawerWrap').hidden = true; drawerView = null; stopPoll(); if (!modalView) document.body.style.overflow = ''; renderBag(); }
  function openModal(fn, cls) { modalView = fn; $('#modal').className = 'modal ' + (cls || ''); $('#modal').innerHTML = ''; fn(); $('#modalWrap').hidden = false; document.body.style.overflow = 'hidden'; }
  function closeModal() { $('#modalWrap').hidden = true; $('#modal').innerHTML = ''; modalView = null; if (!drawerView) document.body.style.overflow = ''; }
  $('#drawerWrap').addEventListener('click', function (e) { if (e.target.id === 'drawerWrap' || e.target.closest('[data-dclose]')) closeDrawer(); });
  $('#modalWrap').addEventListener('click', function (e) { if (e.target.id === 'modalWrap' || e.target.closest('[data-mclose]')) closeModal(); });
  document.addEventListener('keydown', function (e) { if (e.key !== 'Escape') return; if (modalView) closeModal(); else if (drawerView) closeDrawer(); });

  /* ---------------- boot ---------------- */
  var ref = (location.search.match(/[?&]ref=([A-Za-z0-9-]+)/) || [])[1];
  if (ref) { store('kjRef', ref.toUpperCase()); if (!ME) { authTab = 'register'; setTimeout(function () { openDrawer(authView); }, 400); } }
  var m = location.hash.match(/^#track=([\w-]+)\.([a-f0-9]+)$/);
  if (m) { store('kjLastOrder', { code: m[1], k: m[2] }); lastStatus = ''; setTimeout(function () { openDrawer(doneView); }, 300); }
  applyLang();
  onScroll();
  requote();
})();
