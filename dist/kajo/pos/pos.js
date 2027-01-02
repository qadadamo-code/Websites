/* Kajo & Bon POS — offline-first cashier. Money in piastres (1 EGP = 100). Weight items: qty in kg. */
(function () {
  'use strict';
  var API = '../api/pos.php';
  var LS = { boot: 'kj_boot', state: 'kj_state', queue: 'kj_queue', seq: 'kj_seq', device: 'kj_device', hist: 'kj_hist', scale: 'kj_scale' };
  var S = {
    boot: null, cat: null, search: '', orders: [], cur: 0, shift: null, online: navigator.onLine,
    queue: { shifts: [], cash: [], orders: [], closes: [] }, hist: [], onlineCount: 0, sel: -1, scale: { port: null, w: null, stable: false, last: [] }
  };
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var load = function (k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  var save = function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toast('مساحة الجهاز ممتلئة', 'err'); } };
  var uuid = function () {
    if (crypto.randomUUID) return crypto.randomUUID();
    var b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    var h = Array.prototype.map.call(b, function (x) { return (x + 256).toString(16).slice(1); }).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  };
  var pad = function (n, l) { n = String(n); while (n.length < l) n = '0' + n; return n; };
  var stamp = function (d) { d = d || new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1, 2) + '-' + pad(d.getDate(), 2) + ' ' + pad(d.getHours(), 2) + ':' + pad(d.getMinutes(), 2) + ':' + pad(d.getSeconds(), 2); };
  function money(c, cur) {
    var v = Math.round(c) / 100, neg = v < 0; v = Math.abs(v);
    var s = (v % 1 === 0 ? v.toFixed(0) : v.toFixed(2)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '-' : '') + s + (cur === false ? '' : ' ج.م');
  }
  function qtyFmt(q, unit) {
    if (unit === 'kg') return Math.abs(q) < 1 ? Math.round(q * 1000) + ' جم' : (+q.toFixed(3)) + ' كجم';
    return (+q.toFixed(2)) + (q === 1 ? ' قطعة' : ' قطع');
  }
  function can(p) { return S.boot && S.boot.perms.indexOf(p) >= 0; }
  function prodById(id) { var ps = S.boot.catalogue.products; for (var i = 0; i < ps.length; i++) if (ps[i].id === id) return ps[i]; return null; }
  function catById(id) { var cs = S.boot.catalogue.categories; for (var i = 0; i < cs.length; i++) if (cs[i].id === id) return cs[i]; return null; }

  /* ---------------- network ---------------- */
  function api(action, body, method) {
    var opt = { method: method || (body ? 'POST' : 'GET'), credentials: 'same-origin', headers: { 'X-CSRF': window.KJ_CSRF || '' } };
    if (body) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
    return fetch(API + '?a=' + action + (action === 'boot' ? '&device=' + encodeURIComponent(load(LS.device, '')) + '&wh=' + (+load('kj_wh', 0) || '') : ''), opt).then(function (r) {
      return r.json().catch(function () { return { ok: false, error: 'رد غير متوقع من السيرفر' }; }).then(function (j) {
        if (r.status === 401) { location.href = '../admin/login.php?next=' + encodeURIComponent(location.pathname); throw new Error('login'); }
        setNet(true);
        return j;
      });
    }, function (e) { setNet(false); throw e; });
  }
  function setNet(on) {
    S.online = on;
    var n = $('#net'); n.classList.toggle('off', !on); n.lastElementChild.textContent = on ? 'متصل' : 'بدون نت (البيع شغال)';
  }
  function queueCount() { var q = S.queue; return q.orders.length + q.cash.length + q.shifts.length + q.closes.length; }
  function renderQueue() {
    var n = queueCount(), el = $('#queue');
    el.hidden = !n; el.textContent = n + ' في انتظار المزامنة';
  }
  var syncing = false;
  function sync() {
    if (syncing || !queueCount()) return Promise.resolve();
    syncing = true;
    var q = S.queue, payload = { shifts: q.shifts.slice(), cash: q.cash.slice(), orders: q.orders.slice(0, 40), closes: q.closes.slice() };
    return api('sync', payload).then(function (r) {
      if (!r.ok) throw new Error(r.error || 'sync');
      var rm = function (arr, keys, f) { return arr.filter(function (x) { return keys.indexOf(f(x)) < 0; }); };
      q.shifts = rm(q.shifts, r.shifts || [], function (x) { return x.uuid; });
      q.cash = rm(q.cash, r.cash || [], function (x) { return x.uuid; });
      q.orders = rm(q.orders, r.orders || [], function (x) { return x.uuid; });
      q.closes = rm(q.closes, r.closed || [], function (x) { return x.uuid; });
      save(LS.queue, q); renderQueue();
      if (r.errors && r.errors.length) toast(r.errors[0], 'err');
      if (r.summaries) Object.keys(r.summaries).forEach(function (k) { if (S.pendingZ === k) { S.pendingZ = null; showZ(r.summaries[k]); } });
    }).catch(function () { }).then(function () { syncing = false; });
  }

  /* ---------------- boot ---------------- */
  function init() {
    S.queue = load(LS.queue, S.queue);
    S.hist = load(LS.hist, []);
    var st = load(LS.state, null);
    if (st) { S.orders = st.orders || []; S.cur = st.cur || 0; S.shift = st.shift || null; }
    var cached = load(LS.boot, null);
    api('boot').then(function (b) {
      if (!b.ok) throw new Error(b.error);
      window.KJ_CSRF = b.csrf; save(LS.device, b.device); save(LS.boot, b);
      S.boot = b;
      if (b.shift && (!S.shift || S.shift.uuid !== b.shift.uuid) && !S.queue.closes.length) S.shift = { uuid: b.shift.uuid, opened_at: b.shift.opened_at, opening_cash: b.shift.opening_cash };
      start();
    }).catch(function (e) {
      if (e && e.message === 'login') return;
      if (cached) { S.boot = cached; toast('شغالين بدون نت من آخر نسخة للأصناف'); start(); }
      else document.body.innerHTML = '<div style="padding:40px;font-family:sans-serif;text-align:center">أول تشغيل محتاج نت عشان ينزل الأصناف. اتأكد من الاتصال وحدّث الصفحة.</div>';
    });
  }
  function start() {
    var b = S.boot;
    $('#who').textContent = b.user.name;
    $('#who').title = 'جهاز ' + b.device;
    renderWh();
    document.querySelectorAll('[data-perm]').forEach(function (el) { el.hidden = !can(el.dataset.perm); });
    if (S.cat !== 'R' && (!S.cat || !catById(S.cat))) S.cat = b.catalogue.categories.length ? b.catalogue.categories[0].id : null;
    if (!S.orders.length) newOrder();
    renderAll(); renderQueue();
    if (!S.shift) openShiftModal();
    setInterval(sync, 6000); sync();
    if (can('online.manage')) { pollOnline(); setInterval(pollOnline, 15000); }
    $('#weighBubble').onclick = weighModal;
    if (b.settings.weighs) { $('#weighBubble').hidden = false; pollWeighs(); setInterval(pollWeighs, 3000); }
    window.addEventListener('online', function () { sync(); });
    window.addEventListener('offline', function () { setNet(false); });
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () { });
    reconnectScale();
  }
  function curWh() { var w = +load('kj_wh', 0), ws = (S.boot.settings.warehouses || []); return ws.some(function (x) { return x.id === w; }) ? w : (S.boot.settings.wh_pos || 1); }
  function renderWh() { var ws = S.boot.settings.warehouses || [], id = curWh(); var w = ws.filter(function (x) { return x.id === id; })[0]; $('#whInfo').textContent = ws.length > 1 && w ? w.name : ''; }
  function persist() { save(LS.state, { orders: S.orders, cur: S.cur, shift: S.shift }); }

  /* ---------------- orders (tabs) ---------------- */
  function newOrder() {
    S.orders.push({ id: uuid(), lines: [], discount: null, customer: null, note: '', started: false, at: stamp() });
    S.cur = S.orders.length - 1; S.sel = -1; persist();
  }
  function cur() { return S.orders[S.cur]; }
  function nextCode() { var n = load(LS.seq, 0) + 1; save(LS.seq, n); return S.boot.device + '-' + pad(n, 4); }
  /** Client rule: an order that had items and ends with none is recorded as VOID, never kept open. */
  function leaveOrder(idx) {
    var o = S.orders[idx];
    if (o && o.started && !o.lines.length) recordVoid(o, 'طلب بدون أصناف');
    if (o && !o.lines.length) { S.orders.splice(idx, 1); if (S.cur >= S.orders.length) S.cur = Math.max(0, S.orders.length - 1); }
  }
  function recordVoid(o, reason, apId) {
    var rec = { uuid: o.id, code: nextCode(), status: 'void', void_reason: reason, created_at: stamp(), device: S.boot.device, shift_uuid: S.shift && S.shift.uuid,
      lines: o.lines.map(lineOut), discount: 0, payments: [], customer: o.customer || null, approvals: (o.approvals || []).concat(apId ? [apId] : []) };
    S.queue.orders.push(rec); save(LS.queue, S.queue); renderQueue(); sync();
  }
  /* pricing (mirrors inc/pricing.php): sale price -> quantity tiers -> best cart offer or coupon -> manual discount */
  function unitPrice(p) { return p.sale && p.sale < p.price ? p.sale : p.price; }
  function tierPct(p, qty) { var b = 0; (p && p.tiers || []).forEach(function (t) { if (qty + 1e-9 >= +t.min && +t.pct > b) b = +t.pct; }); return Math.min(90, b); }
  function isMember(o) { return !!(o.customer && o.customer.member); }
  function offerFor(o, lines, promoDisc) {
    var offers = (S.boot.catalogue.offers || []), code = (o.coupon || '').toUpperCase(), sub = -promoDisc, best = null, bestD = 0, err = '';
    lines.forEach(function (l) { sub += l.total; });
    offers.forEach(function (of) {
      if (of.kind === 'free_delivery' || KJPromo.isPromo(of)) return;
      if (of.members && !isMember(o)) return;
      if (of.coupon && (of.code || '').toUpperCase() !== code) return;
      if (sub < of.min) { if (of.coupon) err = 'الكود محتاج فاتورة ' + money(of.min) + ' على الأقل'; return; }
      var base = 0;
      lines.forEach(function (l) {
        var p = l.pid ? prodById(l.pid) : null;
        if (of.scope === 'all') base += l.total - Math.round(promoDisc * (l.total / Math.max(1, sub + promoDisc)));
        else if ((of.scope === 'product' && l.pid === of.target) || (of.scope === 'cat' && p && p.cat === of.target)) base += l.total;
      });
      if (base <= 0) return;
      var d = of.kind === 'amount' ? Math.min(base, Math.round(of.value * 100)) : Math.round(base * Math.min(100, of.value) / 100);
      if (d > bestD) { bestD = d; best = of; }
    });
    if (code && !err && !(best && best.coupon)) err = err || (offers.some(function (x) { return x.coupon && (x.code || '').toUpperCase() === code; }) ? '' : 'الكود مش صحيح');
    return { offer: best, disc: bestD, err: err };
  }
  function totals(o) {
    var sub = 0, ld = 0, gl = [];
    o.lines.forEach(function (l) { var g = Math.round(l.price * l.qty); var d = lineDisc(l, g); sub += g - d; ld += d; var p = l.pid ? prodById(l.pid) : null; gl.push({ pid: l.label ? 0 : l.pid, cat: p ? p.cat : 0, qty: l.qty, total: g - d }); });
    var promos = o.noOffer ? [] : KJPromo.apply(gl, (S.boot.catalogue.offers || []).filter(function (x) { return KJPromo.isPromo(x) && (!x.members || isMember(o)); }));
    var pd = 0; promos.forEach(function (x) { pd += x.discount; });
    pd = Math.min(pd, sub);
    var of = o.noOffer ? { offer: null, disc: 0 } : offerFor(o, gl, pd);
    var after = sub - pd - of.disc, man = 0;
    if (o.discount) man = o.discount.type === 'pct' ? Math.round(after * o.discount.value / 100) : Math.min(after, Math.round(o.discount.value));
    return { gross: sub + ld, lineDisc: ld, sub: sub, promos: promos, promoDisc: pd, offer: of.offer, offerDisc: of.disc, couponErr: of.err, manDisc: man, disc: pd + of.disc + man, total: after - man };
  }
  function lineDisc(l, g) {
    if (l.label) return Math.min(g, l.ldisc || 0);
    if (l.disc) return l.disc.type === 'pct' ? Math.round(g * l.disc.value / 100) : Math.min(g, Math.round(l.disc.value));
    var pct = tierPct(prodById(l.pid), l.qty);
    return pct ? Math.round(g * pct / 100) : 0;
  }
  function lineOut(l) { var g = Math.round(l.price * l.qty); return { product_id: l.pid, name: l.name, unit: l.unit, qty: l.qty, price: l.price, discount: lineDisc(l, g), note: l.note || '', label: l.label || '', weigh: l.weigh || null, recipe_id: l.rid || null, parts: l.parts || null }; }
  function savedOf(o, t) { var s = t.disc + t.lineDisc; o.lines.forEach(function (l) { if (!l.label && l.pid) { var p = prodById(l.pid); if (p && p.price > l.price) s += Math.round((p.price - l.price) * l.qty); } }); return s; }

  /** Qty of a product already in the open order (products, recipe parts). */
  function inCart(pid, o) {
    var q = 0;
    (o || cur()).lines.forEach(function (l) {
      if (l.pid === pid) q += l.qty;
      (l.parts || []).forEach(function (pt) { if (+pt.id === pid) q += l.qty * pt.pct / 100; });
    });
    return q;
  }
  /** Stock policy at the till (settings: warn / block / allow; product override shows as out without block). */
  function checkStock(need, go) {
    var mode = S.boot.catalogue.stock_mode || 'warn', short = [];
    need.forEach(function (n) {
      var p = prodById(n.pid);
      if (!p || p.avail == null || p.kit) return;
      if (p.out && !p.block) return; // product set to "sell anyway"
      var want = inCart(n.pid) + n.qty;
      if (want > p.avail + 1e-6) short.push(p.name + ' (المتاح ' + qtyFmt(Math.max(0, p.avail), p.unit) + ')');
    });
    if (!short.length || mode === 'allow') { go(); return; }
    if (mode === 'warn') { toast('تنبيه مخزون: ' + short.join('، '), 'err'); beep(330, 0.15); go(); return; }
    var sh = modal('<h2>الكمية مش كفاية</h2><div class="warn-box">' + short.map(esc).join('<br>') + '</div><p class="sub">البيع بدون رصيد مقفول من الإعدادات. المدير يقدر يسمح للطلب ده.</p>' +
      '<div class="row"><div><label>اسم المدير</label><input id="smu"></div><div><label>كلمة السر أو PIN</label><input id="smp" type="password"></div></div>' +
      '<div class="actions"><button class="btn ghost" data-close>رجوع</button><button class="btn primary" id="smok">سماح</button></div>');
    $('#smok', sh).onclick = function () {
      if (!S.online) { toast('موافقة المدير محتاجة نت', 'err'); return; }
      api('approve', { mgr_user: $('#smu', sh).value, mgr_pass: $('#smp', sh).value, pct: 0 }).then(function (r) {
        if (r.ok) { closeModal(); toast('وافق ' + r.name, 'ok'); go(); } else toast(r.error || 'مرفوض', 'err');
      }).catch(function () { toast('مفيش نت', 'err'); });
    };
  }
  function addProduct(p, qty, note) {
    if (!S.shift) { openShiftModal(); return; }
    qty = qty || 1; note = note || '';
    checkStock([{ pid: p.id, qty: qty }], function () {
      var o = cur();
      if (p.unit === 'pc') {
        for (var i = 0; i < o.lines.length; i++) if (o.lines[i].pid === p.id && !o.lines[i].disc && !o.lines[i].label && (o.lines[i].note || '') === note) { o.lines[i].qty += qty; S.sel = i; done(); return; }
      }
      o.lines.push({ pid: p.id, name: p.name, unit: p.unit, price: unitPrice(p), qty: qty, disc: null, note: note });
      S.sel = o.lines.length - 1;
      function done() { o.started = true; persist(); renderCart(); flashLine(); }
      done();
    });
  }
  /** Coffee recipe (house blend or the customer's own) as one line; stock leaves per part. */
  function recipeKg(r) {
    var cfg = S.boot.catalogue.recipe_cfg || {}, v = 0;
    (r.parts || []).forEach(function (pt) { var p = prodById(+pt.id); if (p) v += unitPrice(p) * pt.pct / 100; });
    v += cfg.fee || 0;
    (cfg.extras || []).forEach(function (x) { if ((r.extras || []).indexOf(x.name) >= 0) v += Math.round((+x.price || 0) * 100); });
    return Math.round(v);
  }
  function recipeDesc(r) {
    return (r.parts || []).map(function (pt) { var p = prodById(+pt.id); return (p ? p.name : pt.name || '') + ' ' + (+pt.pct) + '%'; }).join(' + ') +
      (r.roast ? ' · ' + r.roast : '') + (r.grind ? ' · ' + r.grind : '') + ((r.extras || []).length ? ' · ' + r.extras.join('، ') : '');
  }
  function addRecipe(r, grams, n) {
    if (!S.shift) { openShiftModal(); return; }
    var qty = Math.round(grams * (n || 1)) / 1000;
    var parts = (r.parts || []).map(function (pt) { return { id: +pt.id, pct: +pt.pct }; });
    checkStock(parts.map(function (pt) { return { pid: pt.id, qty: qty * pt.pct / 100 }; }), function () {
      var o = cur();
      o.lines.push({ pid: null, rid: r.id || null, parts: parts, extras: r.extras || [], name: 'خلطة: ' + r.name, unit: 'kg', price: recipeKg(r), qty: qty, disc: null,
        note: (n > 1 ? n + ' × ' : '') + (grams >= 1000 ? grams / 1000 + ' كجم' : grams + ' جم') + ' · ' + recipeDesc(r) });
      S.sel = o.lines.length - 1; o.started = true; persist(); renderCart(); flashLine();
      toast('اتضافت ' + r.name, 'ok');
    });
  }
  function flashLine() { var el = $('#lines .line.sel'); if (el) el.scrollIntoView({ block: 'nearest' }); }

  /* ---------------- rendering ---------------- */
  function renderAll() { renderCats(); renderGrid(); renderCart(); renderShift(); }
  function recipesOn() { var c = S.boot.catalogue.recipe_cfg; return c && c.enabled; }
  function renderCats() {
    var h = '';
    S.boot.catalogue.categories.forEach(function (c) {
      var n = S.boot.catalogue.products.filter(function (p) { return p.cat === c.id; }).length;
      h += '<button class="cat line-' + c.line + (c.id === S.cat && !S.search ? ' on' : '') + '" data-cat="' + c.id + '"><i></i><span>' + esc(c.name) + '</span><small>' + n + '</small></button>';
    });
    if (recipesOn()) h += '<button class="cat cat-r' + (S.cat === 'R' && !S.search ? ' on' : '') + '" data-cat="R"><i></i><span>خلطات البن</span><small>' + (S.boot.catalogue.recipes || []).length + '</small></button>';
    $('#cats').innerHTML = h;
  }
  function stockPill(p) {
    if (p.avail == null || p.kit) return '';
    if (p.out || p.avail <= 0) return '<span class="pill out">خلصان</span>';
    var lowAt = p.unit === 'kg' ? 2 : 5;
    return '<span class="pill' + (p.low || p.avail <= lowAt ? ' low' : '') + '">' + esc(qtyFmt(p.avail, p.unit)) + '</span>';
  }
  function tile(p) {
    var c = catById(p.cat) || { line: 'coffee' }, up = unitPrice(p);
    var img = p.image ? '<img src="../' + esc(p.image) + '" alt="" loading="lazy">' : '<span class="ph">' + esc(p.name.replace(/^(كاچو|كاجو|عسل|بن)\s+/, '').slice(0, 2)) + '</span>';
    var blocked = p.block && (S.boot.catalogue.stock_mode === 'block');
    return '<button class="prod line-' + c.line + (blocked ? ' blocked' : '') + (p.out ? ' is-out' : '') + '" data-pid="' + p.id + '"><span class="pic">' + img + stockPill(p) +
      (p.badge ? '<span class="pbadge">' + esc(p.badge) + '</span>' : '') + (p.unit === 'kg' ? '<span class="scale-ico" title="بالوزن"><svg viewBox="0 0 24 24"><path d="M5 20h14l-2-11H7zM12 9V5M9 5h6"/></svg></span>' : '') + '</span>' +
      '<b>' + esc(p.name) + '</b><span class="price">' + money(up, false) + '<small> ج.م/' + (p.unit === 'kg' ? 'كجم' : 'قطعة') + '</small>' + (up < p.price ? ' <s>' + money(p.price, false) + '</s>' : '') + '</span>' +
      ((p.tiers || []).length ? '<span class="ptier">خصم كميات</span>' : '') + '</button>';
  }
  function renderGrid() {
    var term = S.search.trim().toLowerCase(), ps = S.boot.catalogue.products;
    if (S.cat === 'R' && !term) { renderRecipes(); return; }
    var list = term ? ps.filter(function (p) { return (p.name + ' ' + p.name_en + ' ' + p.barcode + ' ' + p.plu).toLowerCase().indexOf(term) >= 0; }) : ps.filter(function (p) { return p.cat === S.cat; });
    if (!list.length) { $('#grid').innerHTML = '<div class="empty-grid">مفيش أصناف' + (term ? ' بالاسم ده' : ' في الفئة دي') + '</div>'; return; }
    $('#grid').innerHTML = list.map(tile).join('');
  }
  function recipeCard(r, mine) {
    return '<button class="rcard' + (mine ? ' mine' : '') + '" data-rec="' + (mine ? 'c' : 'h') + r.id + '"><span class="rk">' + (mine ? 'خلطة الزبون' : 'خلطة المحل') + '</span><b>' + esc(r.name) + '</b>' +
      '<span class="rp">' + (r.parts || []).map(function (pt) { var p = prodById(+pt.id); return '<i style="flex:' + pt.pct + '" title="' + esc((p ? p.name : '') + ' ' + pt.pct + '%') + '"></i>'; }).join('') + '</span>' +
      '<span class="rd">' + esc(recipeDesc(r)) + '</span><span class="price">' + money(recipeKg(r), false) + '<small> ج.م/كجم</small></span></button>';
  }
  function renderRecipes() {
    var o = cur(), c = o.customer, h = '';
    if (c && (c.recipes || []).length) h += '<div class="grid-h">خلطات ' + esc(c.name || c.phone) + '</div>' + c.recipes.map(function (r) { return recipeCard(r, true); }).join('');
    h += '<div class="grid-h">خلطات المحل</div>' + (S.boot.catalogue.recipes || []).map(function (r) { return recipeCard(r, false); }).join('');
    h += '<button class="rcard new" data-rec="new"><b>+ خلطة جديدة</b><span class="rd">اختار الأنواع والنسب' + (c ? ' واحفظها للزبون' : '') + '</span></button>';
    $('#grid').innerHTML = h;
  }
  function recipeById(key) {
    var id = +key.slice(1), list = key[0] === 'c' ? ((cur().customer || {}).recipes || []) : (S.boot.catalogue.recipes || []);
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function recipeSizeModal(r) {
    var sizes = (S.boot.catalogue.recipe_cfg || {}).sizes || [250, 500, 1000], g = r.g || sizes[0], n = 1, kg = recipeKg(r);
    var sh = modal('<h2>' + esc(r.name) + '</h2><p class="sub">' + esc(recipeDesc(r)) + (r.note ? '<br>' + esc(r.note) : '') + '</p>' +
      '<label>الوزن</label><div class="chips">' + sizes.map(function (x) { return '<button class="chip' + (x === g ? ' on' : '') + '" data-sz="' + x + '">' + (x >= 1000 ? x / 1000 + ' كجم' : x + ' جم') + '</button>'; }).join('') + '</div>' +
      '<label>عدد الأكياس</label><div class="stepper"><button data-n="-1">−</button><b id="rn">1</b><button data-n="1">+</button></div>' +
      '<div class="big-num" id="rt"></div><div class="actions"><button class="btn ghost" data-close>رجوع</button><button class="btn primary" id="rok">إضافة للطلب</button></div>');
    function paint() { $('#rn', sh).textContent = n; $('#rt', sh).innerHTML = money(Math.round(kg * g * n / 1000)); sh.querySelectorAll('[data-sz]').forEach(function (b) { b.classList.toggle('on', +b.dataset.sz === g); }); }
    sh.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.sz) { g = +b.dataset.sz; paint(); }
      if (b.dataset.n) { n = Math.max(1, Math.min(20, n + +b.dataset.n)); paint(); }
      if (b.id === 'rok') { closeModal(); addRecipe(r, g, n); }
    });
    paint();
  }
  /** Blend builder at the till: up to max parts, percentages total 100, roast/grind/extras; optional save to the customer. */
  function blendModal(base) {
    var cfg = S.boot.catalogue.recipe_cfg || {}, o = cur(), c = o.customer;
    var beans = S.boot.catalogue.products.filter(function (p) { return p.blend && p.unit === 'kg'; });
    if (!beans.length) { toast('مفيش أنواع بن متاحة للخلطات. فعّلها من صفحة الصنف', 'err'); return; }
    var max = cfg.max_parts || 4, parts = (base && base.parts || []).map(function (pt) { return { id: +pt.id, pct: +pt.pct }; });
    if (!parts.length) parts = [{ id: beans[0].id, pct: 100 }];
    var r = { name: base ? base.name : '', roast: base ? base.roast : '', grind: base ? base.grind : '', extras: base ? (base.extras || []).slice() : [], g: base ? base.g : (cfg.sizes || [250])[0] };
    var opt = function (sel) { return beans.map(function (p) { return '<option value="' + p.id + '"' + (p.id === sel ? ' selected' : '') + '>' + esc(p.name) + ' · ' + money(unitPrice(p), false) + '</option>'; }).join(''); };
    var sh = modal('<h2>خلطة جديدة</h2><p class="sub">أقل نسبة ' + (cfg.min_pct || 10) + '% · لحد ' + max + ' أنواع · المجموع 100%</p><div id="bp"></div>' +
      '<button class="btn ghost" id="badd" style="width:100%;margin-top:8px">+ نوع كمان</button>' +
      '<div class="row"><div><label>التحميص</label><select id="br"><option value="">—</option>' + (cfg.roasts || []).map(function (x) { return '<option' + (x === r.roast ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select></div>' +
      '<div><label>الطحن</label><select id="bg"><option value="">—</option>' + (cfg.grinds || []).map(function (x) { return '<option' + (x === r.grind ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select></div></div>' +
      ((cfg.extras || []).length ? '<label>إضافات</label><div class="chips">' + cfg.extras.map(function (x) { return '<button class="chip' + (r.extras.indexOf(x.name) >= 0 ? ' on' : '') + '" data-x="' + esc(x.name) + '">' + esc(x.name) + '</button>'; }).join('') + '</div>' : '') +
      '<label>اسم الخلطة</label><input id="bn" value="' + esc(r.name) + '" placeholder="' + (c ? 'خلطة ' + esc(c.name || '') : 'خلطة خاصة') + '">' +
      (c && c.id ? '<label class="chk"><input type="checkbox" id="bs" checked> احفظها في ملف الزبون عشان يطلبها تاني</label>' : '') +
      '<div class="blend-total" id="bt"></div><div class="actions"><button class="btn ghost" data-close>رجوع</button><button class="btn primary" id="bok">التالي: الوزن</button></div>', true);
    function sum() { return parts.reduce(function (a, x) { return a + (+x.pct || 0); }, 0); }
    function paint() {
      $('#bp', sh).innerHTML = parts.map(function (pt, i) {
        return '<div class="bp-row"><select data-pi="' + i + '">' + opt(pt.id) + '</select><input data-pp="' + i + '" inputmode="decimal" value="' + pt.pct + '"><span>%</span>' + (parts.length > 1 ? '<button data-pr="' + i + '">×</button>' : '<span></span>') + '</div>';
      }).join('');
      $('#badd', sh).hidden = parts.length >= max;
      paintT();
    }
    function paintT() {
      var s0 = sum(), ok = Math.abs(s0 - 100) < 0.5;
      r.parts = parts; r.roast = $('#br', sh).value; r.grind = $('#bg', sh).value;
      $('#bt', sh).innerHTML = '<span class="' + (ok ? 'ok' : 'bad') + '">المجموع ' + Math.round(s0 * 10) / 10 + '%</span><span>' + money(recipeKg(r)) + ' / كجم</span>';
    }
    sh.addEventListener('input', function (e) { var i = e.target.dataset.pp; if (i != null) { parts[+i].pct = parseFloat(e.target.value) || 0; paintT(); } });
    sh.addEventListener('change', function (e) { var i = e.target.dataset.pi; if (i != null) parts[+i].id = +e.target.value; paintT(); });
    sh.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.id === 'badd') { var left = Math.max(0, 100 - sum()); parts.push({ id: beans[Math.min(parts.length, beans.length - 1)].id, pct: left }); paint(); }
      if (b.dataset.pr != null) { parts.splice(+b.dataset.pr, 1); paint(); }
      if (b.dataset.x) { var k = r.extras.indexOf(b.dataset.x); if (k >= 0) r.extras.splice(k, 1); else r.extras.push(b.dataset.x); b.classList.toggle('on'); paintT(); }
      if (b.id === 'bok') {
        paintT();
        if (Math.abs(sum() - 100) > 0.5) { toast('مجموع النسب لازم يبقى 100%', 'err'); return; }
        if (parts.some(function (x) { return x.pct < (cfg.min_pct || 0); })) { toast('أقل نسبة ' + cfg.min_pct + '%', 'err'); return; }
        r.name = $('#bn', sh).value.trim() || (c ? 'خلطة ' + (c.name || '') : 'خلطة خاصة');
        var keep = $('#bs', sh) && $('#bs', sh).checked;
        if (keep && S.online) {
          api('recipe_save', { customer_id: c.id, name: r.name, parts: parts, roast: r.roast, grind: r.grind, extras: r.extras, g: r.g }).then(function (x) {
            if (!x.ok) { toast(x.error || 'مقدرناش نحفظ الخلطة', 'err'); return; }
            o.customer = x.customer; r.id = x.id; persist(); toast('اتحفظت في ملف ' + (c.name || 'الزبون'), 'ok'); recipeSizeModal(r); renderGrid();
          }).catch(function () { toast('مفيش نت، هتتباع من غير حفظ', 'err'); recipeSizeModal(r); });
        } else recipeSizeModal(r);
      }
    });
    paint();
  }
  function renderCart() {
    var o = cur();
    $('#tabs').innerHTML = S.orders.map(function (x, i) {
      var label = x.customer && x.customer.name ? x.customer.name : (x.lines.length ? 'طلب ' + (i + 1) + ' (' + x.lines.length + ')' : 'طلب جديد');
      return '<button class="tab' + (i === S.cur ? ' on' : '') + '" data-tab="' + i + '">' + esc(label) + '</button>';
    }).join('') + '<button class="tab new" data-tab="new">+ طلب</button>';
    var c = o.customer, ful = o.fulfil || 'counter';
    $('#cust').innerHTML = (c ? '<button id="btnCust" class="cchip"><i>' + esc((c.name || c.phone || '?').slice(0, 1)) + '</i><span><b>' + esc(c.name || c.phone) + '</b><small>' +
        (c.tier ? esc(c.tier) + ' · ' : '') + (c.points != null ? c.points + ' نقطة' : esc(c.phone || '')) + '</small></span></button>'
      : '<button id="btnCust" class="cchip add"><svg viewBox="0 0 24 24"><path d="M16 11a4 4 0 10-8 0 4 4 0 008 0zM4 21c1-4 5-6 8-6s7 2 8 6"/></svg><span><b>عميل</b><small>نقاط وعناوين ووصفات · F3</small></span></button>') +
      '<div class="cust-tools"><button id="btnFul" class="' + (ful !== 'counter' ? 'on' : '') + '" title="استلام / توصيل">' + ({ counter: 'في المحل', pickup: 'استلام لاحقًا', delivery: 'توصيل' }[ful]) + '</button>' +
      '<button id="btnNote" class="' + (o.note ? 'on' : '') + '">ملاحظة</button><button id="btnCoupon" class="' + (o.coupon ? 'on' : '') + '">' + (o.coupon ? esc(o.coupon) : 'كوبون') + '</button></div>' +
      (ful === 'delivery' && o.address ? '<div class="addr-line"><svg viewBox="0 0 24 24"><path d="M12 21s-7-6.5-7-12a7 7 0 0114 0c0 5.5-7 12-7 12zM12 11a2 2 0 100-4 2 2 0 000 4z"/></svg>' + esc(o.address) + '</div>' : '') +
      (srcLabel(o) ? '<div class="addr-line src-line"><svg viewBox="0 0 24 24"><path d="M4 4h16v12H8l-4 4z"/></svg>المصدر: ' + esc(srcLabel(o)) + (o.ext_ref ? ' · رقم ' + esc(o.ext_ref) : '') + '</div>' : '');
    if (!o.lines.length) {
      $('#lines').innerHTML = '<div class="cart-empty"><div><img src="../assets/brand/icon.svg" alt=""><b>الطلب فاضي</b><div>اختار صنف أو امسح باركود</div></div></div>';
    } else {
      $('#lines').innerHTML = o.lines.map(function (l, i) {
        var g = Math.round(l.price * l.qty), d = lineDisc(l, g);
        var auto = d && !l.disc && !l.label, fixed = l.label || l.weigh;
        return '<div class="line' + (i === S.sel ? ' sel' : '') + (l.parts ? ' rline' : '') + '" data-line="' + i + '"><b>' + (fixed ? '<i class="lbl" title="' + (l.weigh ? 'وزنة من الميزان' : 'ستيكر ميزان') + '">⚖</i> ' : '') + esc(l.name) + '</b><span class="t">' + money(g - d) + '</span>' +
          '<span class="q">' + esc(qtyFmt(l.qty, l.unit)) + ' × ' + money(l.price, false) + (l.unit === 'kg' ? '/كجم' : '') + '</span><span></span>' +
          (l.note ? '<span class="n">' + esc(l.note) + '</span><span></span>' : '') +
          (d ? '<span class="d">' + (auto ? 'خصم كميات ' : (l.label ? 'خصم الستيكر ' : 'خصم ')) + money(d) + '</span>' : '') +
          (i === S.sel ? '<div class="ctl">' + (fixed ? '' : (l.unit === 'pc' ? '<button data-act="minus">−</button><button data-act="plus">+</button>' : (l.parts ? '' : '<button data-act="weight">تعديل الوزن</button>'))) +
            '<button data-act="lnote">ملاحظة</button>' + (l.label ? '' : '<button data-act="ldisc">خصم</button>' + (l.parts || l.weigh ? '' : '<button data-act="price">سعر</button>')) + '<button data-act="rm" class="rm">حذف</button></div>' : '') + '</div>';
      }).join('');
    }
    var t = totals(o);
    $('#sum').innerHTML = (t.lineDisc || t.disc ? '<div><span>قبل الخصم</span><span>' + money(t.gross) + '</span></div>' : '') +
      (t.lineDisc ? '<div class="disc"><span>خصم الأصناف</span><span>-' + money(t.lineDisc) + '</span></div>' : '') +
      t.promos.map(function (x) { return '<div class="disc"><span>' + esc(x.name) + (x.times > 1 ? ' ×' + x.times : '') + ' <button class="mini" data-act="nooffer">شيل</button></span><span>-' + money(x.discount) + '</span></div>'; }).join('') +
      (t.offerDisc ? '<div class="disc"><span>' + esc(t.offer.name) + ' <button class="mini" data-act="nooffer">شيل</button></span><span>-' + money(t.offerDisc) + '</span></div>' : '') +
      (t.manDisc ? '<div class="disc"><span>خصم الفاتورة' + (o.discount.type === 'pct' ? ' ' + o.discount.value + '%' : '') + '</span><span>-' + money(t.manDisc) + '</span></div>' : '') +
      (o.coupon ? '<div class="' + (t.couponErr ? 'cerr' : 'disc') + '"><span>كود ' + esc(o.coupon) + (t.couponErr ? ': ' + esc(t.couponErr) : '') + '</span><span><button class="mini" data-act="nocoupon">×</button></span></div>' : '') +
      '<div class="total"><span>المطلوب</span><span>' + money(t.total) + '</span></div>';
    $('#payAmt').textContent = money(t.total);
    pushDisplay(o, t);
    $('#btnPay').disabled = !o.lines.length;
    $('#btnVoid').disabled = !o.lines.length;
    $('#btnHold').disabled = !o.lines.length;
  }
  /** Customer display (pos/display.php on a second screen, same browser): live ticket over BroadcastChannel + localStorage fallback. */
  var dispBC = null; try { dispBC = new BroadcastChannel('kj-display'); dispBC.onmessage = function (e) { if (e.data && e.data.type === 'hello') renderCart(); }; } catch (e) { }
  function sendDisplay(m) { try { if (dispBC) dispBC.postMessage(m); localStorage.setItem('kjDisplay', JSON.stringify(m)); } catch (e) { } }
  function pushDisplay(o, t) {
    var c = o.customer;
    sendDisplay({ type: 'cart', lines: o.lines.map(function (l) { var g = Math.round(l.price * l.qty), d = lineDisc(l, g); return { name: l.name, qty: qtyFmt(l.qty, l.unit), total: g - d, disc: d }; }),
      totals: { gross: t.gross, disc: t.disc + t.lineDisc, total: t.total }, customer: c ? { name: c.name || '', points: c.points != null ? c.points : null, tier: c.tier || '' } : null });
  }
  function renderShift() {
    $('#shiftInfo').textContent = S.shift ? 'وردية من ' + S.shift.opened_at.slice(11, 16) : 'الوردية مقفولة';
  }

  /* ---------------- events ---------------- */
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest('[data-cat],[data-pid],[data-tab],[data-line],[data-act],button');
    if (!t) return;
    if (t.dataset.rec) { if (t.dataset.rec === 'new') blendModal(null); else { var rr = recipeById(t.dataset.rec); if (rr) recipeSizeModal(rr); } return; }
    if (t.dataset.cat) { S.cat = t.dataset.cat === 'R' ? 'R' : +t.dataset.cat; S.search = ''; $('#search').value = ''; renderCats(); renderGrid(); return; }
    if (t.dataset.pid) { pickProduct(prodById(+t.dataset.pid)); return; }
    if (t.dataset.tab) {
      if (t.dataset.tab === 'new') { leaveEmptyCurrent(); newOrder(); }
      else { var i = +t.dataset.tab; if (i !== S.cur) { var keep = S.orders[i]; leaveOrder(S.cur); S.cur = S.orders.indexOf(keep); } }
      S.sel = -1; persist(); renderCart(); return;
    }
    if (t.dataset.act === 'nooffer') { cur().noOffer = true; persist(); renderCart(); return; }
    if (t.dataset.act === 'nocoupon') { cur().coupon = ''; persist(); renderCart(); return; }
    if (t.dataset.act) { lineAction(t.dataset.act); return; }
    if (t.dataset.line != null && !ev.target.closest('.ctl')) { var li = +t.dataset.line; S.sel = S.sel === li ? -1 : li; renderCart(); return; }
    switch (t.id) {
      case 'btnPay': payModal(); break;
      case 'btnVoid': voidModal(); break;
      case 'btnHold': if (cur().lines.length) { newOrder(); renderCart(); toast('اتعلّق الطلب، تقدر ترجعله من فوق'); } break;
      case 'btnDisc': discModal(null); break;
      case 'btnCust': custModal(); break;
      case 'btnFul': fulfilModal(); break;
      case 'btnNote': noteModal(); break;
      case 'btnCoupon': couponModal(); break;
      case 'btnOrders': ordersModal(); break;
      case 'btnOnline': onlineModal(); break;
      case 'btnMenu': menuModal(); break;
    }
  });
  function leaveEmptyCurrent() { var o = cur(); if (o && !o.lines.length) leaveOrder(S.cur); }
  function lineAction(act) {
    var o = cur(), l = o.lines[S.sel];
    if (!l) return;
    if (act === 'plus') l.qty += 1;
    if (act === 'minus') { l.qty -= 1; if (l.qty <= 0) { o.lines.splice(S.sel, 1); S.sel = -1; } }
    if (act === 'rm') {
      if (ctl().line_rm && needs('line_rm')) { var li = S.sel; guard('line_rm', { title: 'حذف ' + l.name, amount: Math.round(l.price * l.qty) }, function (g) { if (g.approval_id) o.approvals = (o.approvals || []).concat(g.approval_id); releaseWeighs([l]); var k = o.lines.indexOf(l); if (k >= 0) o.lines.splice(k, 1); S.sel = -1; persist(); renderCart(); }); return; }
      releaseWeighs([l]); o.lines.splice(S.sel, 1); S.sel = -1;
    }
    if (act === 'price') { priceModal(S.sel); return; }
    if (act === 'weight') { weightModal(prodById(l.pid) || { id: l.pid, name: l.name, unit: 'kg', price: l.price, presets: [] }, S.sel); return; }
    if (act === 'ldisc') { discModal(S.sel); return; }
    if (act === 'lnote') { lineNoteModal(S.sel); return; }
    persist(); renderCart();
  }
  $('#search').addEventListener('input', function (e) { S.search = e.target.value; renderCats(); renderGrid(); });
  $('#search').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { var v = e.target.value.trim(); if (v && handleCode(v)) { e.target.value = ''; S.search = ''; renderCats(); renderGrid(); } }
  });

  /* ---------------- barcode scanner (works as a fast keyboard) ---------------- */
  var buf = '', lastKey = 0;
  document.addEventListener('keydown', function (e) {
    if (!$('#modal').hidden && e.key === 'Escape') { if (!$('#modal').dataset.lock) closeModal(); return; }
    if ($('#modal').dataset.lock) return;
    var tgt = e.target;
    if ($('#modal').hidden && /^F\d+$/.test(e.key)) {
      var fk = { F2: function () { $('#search').focus(); }, F4: function () { if (cur().lines.length) payModal(); }, F3: function () { custModal(); }, F6: function () { couponModal(); }, F7: function () { discModal(null); },
        F8: function () { if (S.shift && can('pos.drawer')) nosaleModal(); }, F9: function () { if (cur().lines.length) { newOrder(); renderCart(); } }, F10: function () { lockScreen(false); } }[e.key];
      if (fk) { e.preventDefault(); fk(); return; }
    }
    if (tgt && (tgt.tagName === 'INPUT' || tgt.tagName === 'TEXTAREA') && tgt.id !== 'search') return;
    if (tgt && tgt.id === 'search') return; // search box handles Enter itself
    var now = Date.now();
    if (now - lastKey > 60) buf = '';
    lastKey = now;
    if (e.key === 'Enter') { if (buf.length >= 4) { handleCode(buf); e.preventDefault(); } buf = ''; return; }
    if (e.key.length === 1) buf += e.key;
  });
  function ean13ok(c) { if (!/^\d{13}$/.test(c)) return false; var s = 0; for (var i = 0; i < 12; i++) s += (+c[i]) * (i % 2 ? 3 : 1); return (10 - s % 10) % 10 === +c[12]; }
  function handleCode(code) {
    code = String(code).trim();
    if (!S.boot) return false;
    var ps = S.boot.catalogue.products, st = S.boot.settings;
    // 1) product barcode
    for (var i = 0; i < ps.length; i++) if (ps[i].barcode && ps[i].barcode === code) { scanHit(); addProduct(ps[i], 1); return true; }
    // 2) sticker from our scale station: 29 + label serial(10) + check
    if (ean13ok(code) && code.slice(0, 2) === '29') { scanLabel(code); return true; }
    // 3) weight / price embedded stickers: PP + PLU(5) + value(5) + check. 22 = price in EGP, 21/20 = grams (or per setting)
    var pre = code.slice(0, 2);
    if (ean13ok(code) && (pre === '22' || (st.scale_prefixes || []).indexOf(pre) >= 0)) {
      if (S.boot.labels && S.boot.labels.some(function (x) { return x.code === code; })) { scanLabel(code); return true; }
      var plu = code.slice(2, 7), val = +code.slice(7, 12);
      for (var j = 0; j < ps.length; j++) if (ps[j].plu === plu) {
        var p = ps[j], up = unitPrice(p), byPrice = pre === '22' || (st.scale_mode === 'price' && pre !== '21');
        var qty = byPrice ? (pre === '22' ? val * 100 : val) / up : val / 1000;
        if (p.unit === 'pc') qty = Math.max(1, Math.round(qty));
        if (qty > 0) { scanHit(); addProduct(p, Math.round(qty * 1000) / 1000); toast(p.name + ' · ' + qtyFmt(qty, p.unit), 'ok'); return true; }
      }
    }
    // 4) PLU typed by hand
    for (var k = 0; k < ps.length; k++) if (ps[k].plu && ps[k].plu === code) { scanHit(); pickProduct(ps[k]); return true; }
    if (/^\d{6,}$/.test(code)) { toast('الباركود ده مش متسجل: ' + code, 'err'); beep(220, 0.25); return true; }
    return false;
  }
  /** A sticker printed at the scale station: fixed weight, price and discount, sold once. */
  function scanLabel(code) {
    if (!S.shift) { openShiftModal(); return; }
    var inCart = false;
    S.orders.forEach(function (o) { o.lines.forEach(function (l) { if (l.label === code) inCart = true; }); });
    if (inCart) { toast('الستيكر ده متضاف قبل كده', 'err'); beep(220, 0.25); return; }
    if (S.queue.orders.some(function (q) { return q.status === 'paid' && q.lines.some(function (l) { return l.label === code; }); })) { toast('الستيكر ده اتباع خلاص', 'err'); beep(220, 0.25); return; }
    var add = function (lb) {
      var p = prodById(lb.pid);
      if (!p) { toast('الصنف بتاع الستيكر مش موجود', 'err'); return; }
      var o = cur();
      o.lines.push({ pid: p.id, name: p.name, unit: p.unit, price: lb.price, qty: lb.qty, disc: null, note: lb.note || '', label: code, ldisc: lb.discount || 0 });
      o.started = true; S.sel = o.lines.length - 1; persist(); renderCart(); flashLine(); scanHit();
      toast(p.name + ' · ' + qtyFmt(lb.qty, p.unit) + ' · ' + money(lb.total), 'ok');
      S.boot.labels = (S.boot.labels || []).filter(function (x) { return x.code !== code; });
    };
    var local = (S.boot.labels || []).filter(function (x) { return x.code === code; })[0];
    if (local) { add(local); return; }
    if (!S.online) { toast('الستيكر ده جديد ومحتاج نت أول مرة. حدّث الأصناف أو استنى النت', 'err'); return; }
    api('label&code=' + code).then(function (r) {
      if (!r.ok) { toast(r.error || 'الستيكر مش متسجل', 'err'); beep(220, 0.25); return; }
      if (r.label.status !== 'printed') { toast(r.label.status === 'sold' ? 'الستيكر ده اتباع قبل كده' : 'الستيكر ده ملغي', 'err'); beep(220, 0.25); return; }
      add(r.label);
    }).catch(function () { toast('مفيش نت', 'err'); });
  }
  function scanHit() { var h = $('#scanHint'); h.classList.add('hit'); beep(1250, 0.07); setTimeout(function () { h.classList.remove('hit'); }, 500); }

  /* ---------------- scale (Web Serial, Chrome/Edge) ---------------- */
  function reconnectScale() {
    if (!('serial' in navigator)) return;
    navigator.serial.getPorts().then(function (ports) { if (ports[0]) openScale(ports[0]); }).catch(function () { });
  }
  function connectScale() {
    if (!('serial' in navigator)) { toast('المتصفح ده ما بيدعمش الميزان. استخدم Chrome أو Edge على الكمبيوتر', 'err'); return; }
    navigator.serial.requestPort().then(openScale).catch(function () { });
  }
  function openScale(port) {
    var cfg = load(LS.scale, { baud: 9600 });
    port.open({ baudRate: cfg.baud || 9600 }).catch(function (e) { if (!/already open/i.test(e.message)) throw e; }).then(function () {
      S.scale.port = port; toast('الميزان متوصل', 'ok');
      var dec = new TextDecoderStream(); port.readable.pipeTo(dec.writable).catch(function () { });
      var reader = dec.readable.getReader(), acc = '';
      (function loop() {
        reader.read().then(function (r) {
          if (r.done) return;
          acc += r.value;
          var parts = acc.split(/[\r\n\x02\x03]+/); acc = parts.pop();
          parts.forEach(function (ln) {
            var m = ln.match(/([-+]?\s*\d+(?:[.,]\d+)?)\s*(kg|g)?/i);
            if (!m) return;
            var v = parseFloat(m[1].replace(/\s/g, '').replace(',', '.'));
            if (m[2] && m[2].toLowerCase() === 'g') v = v / 1000; else if (!m[2] && v > 50) v = v / 1000; // assume grams if the number is large
            S.scale.last.push(v); if (S.scale.last.length > 4) S.scale.last.shift();
            S.scale.stable = S.scale.last.length >= 3 && S.scale.last.every(function (x) { return Math.abs(x - v) < 0.002; });
            S.scale.w = v; onScale();
          });
          loop();
        }).catch(function () { S.scale.port = null; });
      })();
    }).catch(function (e) { toast('مقدرناش نفتح الميزان: ' + e.message, 'err'); });
  }
  var onScale = function () { };

  /* ---------------- modals ---------------- */
  function modal(html, wide) {
    var m = $('#modal'), old = $('#sheet'), sh = old.cloneNode(false); // fresh node: drops listeners of the previous modal
    old.parentNode.replaceChild(sh, old);
    sh.className = 'sheet' + (wide ? ' wide' : ''); sh.innerHTML = '<button class="x" data-close>×</button>' + html; m.hidden = false;
    var f = sh.querySelector('[autofocus]'); if (f) setTimeout(function () { f.focus(); f.select && f.select(); }, 30);
    return sh;
  }
  function closeModal() { $('#modal').hidden = true; $('#sheet').innerHTML = ''; onScale = function () { }; }
  $('#modal').addEventListener('click', function (e) { if ($('#modal').dataset.lock) return; if (e.target.id === 'modal' || e.target.closest('[data-close]')) closeModal(); });

  function weightModal(p, editIdx, note) {
    var mode = 'g', val = '', presets = (p.presets && p.presets.length ? p.presets : [100, 250, 500, 1000]), up = unitPrice(p);
    var sh = modal('<h2>' + esc(p.name) + '</h2><p class="sub">' + money(up) + ' للكيلو' + (up < p.price ? ' <s>' + money(p.price) + '</s>' : '') + (note ? ' · ' + esc(note) : '') +
      ((p.tiers || []).length ? '<br>' + p.tiers.map(function (t) { return 'خصم ' + t.pct + '% من ' + t.min + ' كجم'; }).join(' · ') : '') + '</p>' +
      '<div class="scale-box"><div><small>الميزان</small><div class="live" id="sw">' + (S.scale.port ? '…' : 'مش متوصل') + '</div></div>' +
      (S.scale.port ? '<button class="btn honey" id="useScale">خد الوزن</button>' : '<button class="btn line-btn" id="conScale">توصيل الميزان</button>') + '</div>' +
      '<div class="chips">' + presets.map(function (g) { return '<button class="chip" data-g="' + g + '">' + (g >= 1000 ? (g / 1000) + ' كجم' : g + ' جم') + '</button>'; }).join('') + '</div>' +
      '<div class="seg" style="margin-top:12px"><button data-m="g" class="on">بالجرام</button><button data-m="egp">بالمبلغ (ج.م)</button></div>' +
      '<div class="big-num"><span id="wv">0</span> <small id="wu">جم</small></div><div class="sub" id="wcalc" style="text-align:center"></div>' +
      '<div class="pad">' + [1, 2, 3, 4, 5, 6, 7, 8, 9, '.', 0, '⌫'].map(function (k) { return '<button data-k="' + k + '">' + k + '</button>'; }).join('') + '</div>' +
      '<div class="actions"><button class="btn ghost" data-close>رجوع</button><button class="btn primary" id="wok">إضافة</button></div>');
    function qty() {
      var n = parseFloat(val || '0');
      return mode === 'g' ? n / 1000 : (up ? (n * 100) / up : 0);
    }
    function paint() {
      $('#wv', sh).textContent = val || '0'; $('#wu', sh).textContent = mode === 'g' ? 'جم' : 'ج.م';
      var q = qty();
      var g = Math.round(up * q), tp = tierPct(p, q);
      $('#wcalc', sh).textContent = q > 0 ? qtyFmt(q, 'kg') + ' = ' + money(g - Math.round(g * tp / 100)) + (tp ? ' (بعد خصم ' + tp + '%)' : '') : '';
      sh.querySelectorAll('.chip').forEach(function (c) { c.classList.toggle('on', mode === 'g' && +c.dataset.g === +val); });
    }
    sh.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.g) { mode = 'g'; val = b.dataset.g; sh.querySelectorAll('[data-m]').forEach(function (x) { x.classList.toggle('on', x.dataset.m === 'g'); }); paint(); }
      if (b.dataset.m) { mode = b.dataset.m; val = ''; sh.querySelectorAll('[data-m]').forEach(function (x) { x.classList.toggle('on', x === b); }); paint(); }
      if (b.dataset.k != null) { var k = b.dataset.k; if (k === '⌫') val = val.slice(0, -1); else if (k === '.' && val.indexOf('.') >= 0) return; else if (val.length < 7) val += k; paint(); }
      if (b.id === 'conScale') connectScale();
      if (b.id === 'useScale' && S.scale.w > 0) { mode = 'g'; val = String(Math.round(S.scale.w * 1000)); paint(); }
      if (b.id === 'wok') {
        var q = Math.round(qty() * 1000) / 1000;
        if (q <= 0) { toast('اكتب الوزن', 'err'); return; }
        if (editIdx != null) { cur().lines[editIdx].qty = q; persist(); renderCart(); } else addProduct(p, q, note);
        closeModal();
      }
    });
    onScale = function () { var el = $('#sw', sh); if (el && S.scale.w != null) { el.textContent = qtyFmt(Math.max(0, S.scale.w), 'kg'); el.classList.toggle('stable', S.scale.stable); } };
    onScale(); paint();
  }

  function payModal() {
    var o = cur(), t0 = totals(o), pays = [], method = 'cash', methods = Object.assign({}, S.boot.settings.pay_methods || { cash: 'كاش' }), extra = S.boot.settings.pay_extra || {};
    if (o.partner_id && srcLabel(o)) { methods.partner = 'مدفوع عبر ' + srcLabel(o); method = 'partner'; }
    if (o.fulfil === 'delivery' && extra.cod) methods.cod = extra.cod;
    if (extra.credit_note) methods.credit_note = extra.credit_note;
    if (!o.lines.length) return;
    var c = o.customer, red = c && c.id && c.redeem && c.redeem.enabled ? c.redeem : null, pts = 0;
    var cap = red && c.points >= red.min ? Math.max(0, Math.min(c.points, Math.floor(t0.total * red.max_pct / 100 / Math.max(1, red.value)))) : 0;
    var t = Object.assign({}, t0);
    function applyPts(n) { pts = Math.max(0, Math.min(cap, Math.floor(n) || 0)); t = Object.assign({}, t0, { ptsUsed: pts, ptsValue: pts * (red ? red.value : 0) }); t.total = t0.total - t.ptsValue; }
    applyPts(0);
    var icons = { cash: '💵', card: '💳', instapay: '⚡', vfcash: '📱', partner: '🛵', cod: '🤝', credit_note: '🎫' };
    var sh = modal('<h2>الدفع</h2><p class="sub" id="due">المطلوب ' + money(t.total) + '</p>' +
      (cap > 0 ? '<div class="redeem"><div><b>' + esc(c.name || c.phone) + '</b> معاه ' + c.points + ' نقطة · يقدر يستبدل لحد ' + cap + ' (' + money(cap * red.value) + ')</div><div class="redeem-c"><input id="rpts" inputmode="numeric" placeholder="عدد النقاط"><button class="chip" id="rmax">الكل</button><button class="chip" id="r0">بدون</button></div></div>' :
        (c && c.id && red && c.points ? '<p class="sub">رصيد النقاط ' + c.points + ' (أقل استبدال ' + red.min + ')</p>' : '')) +
      '<div class="pm">' + Object.keys(methods).map(function (k) { return '<button data-pm="' + k + '"' + (k === method ? ' class="on"' : '') + '><span>' + (icons[k] || '•') + '</span>' + esc(methods[k]) + '</button>'; }).join('') + '</div>' +
      '<div class="row"><div><label>المبلغ</label><input id="pamt" inputmode="decimal" autofocus></div><div id="refWrap" hidden><label>رقم العملية (اختياري)</label><input id="pref"></div></div>' +
      '<div class="chips" id="quick" style="margin-top:10px"></div>' +
      '<div class="pays" id="pays"></div><div class="remain" id="remain"></div>' +
      '<div class="actions"><button class="btn ghost" id="addPay">دفعة جزئية</button><button class="btn primary" id="finish">إتمام البيع</button></div>');
    function paid() { return pays.reduce(function (s, p) { return s + p.amount; }, 0); }
    function rem() { return t.total - paid(); }
    function paint() {
      var r = rem();
      $('#due', sh).textContent = 'المطلوب ' + money(t.total) + (t.ptsValue ? ' بعد خصم النقاط ' + money(t.ptsValue) : '');
      $('#pamt', sh).value = r > 0 ? (r / 100) : '';
      $('#refWrap', sh).hidden = method === 'cash';
      var q = [];
      if (method === 'cash' && r > 0) {
        var e = r / 100; q.push(e);
        [50, 100, 200, 500, 1000].forEach(function (d) { var v = Math.ceil(e / d) * d; if (v > e && q.indexOf(v) < 0 && q.length < 4) q.push(v); });
      }
      $('#quick', sh).innerHTML = q.map(function (v, i) { return '<button class="chip" data-q="' + v + '">' + (i === 0 ? 'المبلغ بالظبط' : v) + '</button>'; }).join('');
      $('#pays', sh).innerHTML = pays.map(function (p, i) { return '<div><span>' + esc(methods[p.method]) + (p.ref ? ' · ' + esc(p.ref) : '') + '</span><span>' + money(p.amount) + ' <button data-rp="' + i + '">×</button></span></div>'; }).join('');
      $('#remain', sh).className = 'remain' + (r < 0 ? ' change' : '');
      $('#remain', sh).innerHTML = r > 0 ? '<span>الباقي</span><span>' + money(r) + '</span>' : (r < 0 ? '<span>الفكة للعميل</span><span>' + money(-r) + '</span>' : '<span>تمام</span><span>✓</span>');
      preview();
    }
    // Live preview only: what the typed/picked amount would leave as change. Nothing is recorded until «إتمام البيع».
    function typed() { return Math.round(parseFloat(($('#pamt', sh).value || '0').replace(',', '.')) * 100) || 0; }
    function preview() {
      var r = rem(), a = typed(), fb = $('#finish', sh), after = r - (a > 0 ? a : 0);
      sh.querySelectorAll('[data-q]').forEach(function (x) { x.classList.toggle('on', Math.round(+x.dataset.q * 100) === a && a > 0); });
      if (r > 0 && a > 0 && method === 'cash' && after < 0) $('#remain', sh).innerHTML = '<span>المستلم ' + money(a) + ' · الفكة للعميل</span><span>' + money(-after) + '</span>', $('#remain', sh).className = 'remain change';
      fb.textContent = (r > 0 && after > 0) ? 'إتمام البيع' : 'تأكيد وإتمام البيع' + (after < 0 ? ' · فكة ' + money(-after) : (r < 0 ? ' · فكة ' + money(-r) : ''));
    }
    function addCurrent() {
      var a = Math.round(parseFloat(($('#pamt', sh).value || '0').replace(',', '.')) * 100);
      if (!(a > 0)) return false;
      if (method !== 'cash' && a > rem()) { toast('الدفع الإلكتروني ما ينفعش يزيد عن الباقي', 'err'); return false; }
      pays.push({ method: method, amount: a, ref: method === 'cash' ? '' : ($('#pref', sh).value || '').trim() });
      return true;
    }
    sh.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.id === 'rmax' || b.id === 'r0') { if (pays.length) { toast('امسح الدفعات الأول', 'err'); return; } applyPts(b.id === 'rmax' ? cap : 0); $('#rpts', sh).value = pts || ''; paint(); return; }
      if (b.dataset.pm === 'credit_note') { useVoucher(); return; }
      if (b.dataset.pm) { method = b.dataset.pm; sh.querySelectorAll('[data-pm]').forEach(function (x) { x.classList.toggle('on', x === b); }); paint(); $('#pamt', sh).focus(); }
      if (b.dataset.q) { $('#pamt', sh).value = b.dataset.q; preview(); $('#finish', sh).focus(); return; } // fills the amount + shows change; never completes the sale
      if (b.dataset.rp != null) { pays.splice(+b.dataset.rp, 1); paint(); }
      if (b.id === 'addPay') { if (addCurrent()) paint(); }
      if (b.id === 'finish') { if (done) return; if (rem() > 0) addCurrent(); if (rem() > 0) { toast('لسه باقي ' + money(rem()), 'err'); paint(); return; } finish(); }
    });
    if ($('#rpts', sh)) $('#rpts', sh).addEventListener('change', function () { if (pays.length) { this.value = pts || ''; toast('امسح الدفعات الأول', 'err'); return; } applyPts(+this.value); this.value = pts || ''; paint(); });
    // Enter records the typed amount as a payment and shows the change; the sale is completed only by «إتمام البيع» (or a second Enter on the confirm button).
    $('#pamt', sh).addEventListener('input', preview);
    $('#pamt', sh).addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); if (rem() > 0 && addCurrent()) paint(); if (rem() <= 0) $('#finish', sh).focus(); } });
    function useVoucher(code) {
      if (rem() <= 0) return;
      code = code || prompt('رقم إشعار المرتجع (CN…)', S.voucher ? S.voucher.code : '');
      if (!code) return;
      code = code.trim().toUpperCase();
      if (pays.some(function (p) { return p.method === 'credit_note' && p.ref === code; })) { toast('الإشعار ده مستخدم في الفاتورة', 'err'); return; }
      api('voucher&code=' + encodeURIComponent(code)).then(function (v) {
        if (!v.ok) { toast(v.error, 'err'); return; }
        var a = Math.min(v.left, rem());
        pays.push({ method: 'credit_note', amount: a, ref: v.code }); S.voucher = null;
        toast('اتخصم ' + money(a) + ' من الرصيد' + (v.left > a ? ' · يفضل ' + money(v.left - a) : ''), 'ok');
        paint();
      }).catch(function () { toast('الرصيد محتاج نت', 'err'); });
    }
    var done = false;
    function finish() {
      if (done) return; done = true; // double-click / double-Enter guard: one sale per confirmation
      var rec = { uuid: o.id, code: nextCode(), status: 'paid', created_at: stamp(), device: S.boot.device, shift_uuid: S.shift && S.shift.uuid,
        lines: o.lines.map(lineOut), discount: t.disc, payments: pays, customer: o.customer ? { id: o.customer.id || 0, name: o.customer.name, phone: o.customer.phone } : null, note: o.note,
        cashier: S.boot.user.name, offer_id: t.offer ? t.offer.id : null, coupon: t.offer && t.offer.coupon ? o.coupon : '',
        points: pts, points_value: t.ptsValue || 0, promos: t.promos, wh: curWh(), fulfil: o.fulfil || 'counter', address: o.address || '', address_id: o.address_id || null,
        channel: o.channel || 'store', partner_id: o.partner_id || null, ext_ref: o.ext_ref || '', approvals: o.approvals || [] };
      S.queue.orders.push(rec); save(LS.queue, S.queue);
      var earn = c && c.points != null && S.boot.catalogue.loyalty && S.boot.catalogue.loyalty.enabled ? Math.floor(t.total / 100 * (S.boot.catalogue.loyalty.earn || 0) * (c.mult || 1)) : 0;
      var view = Object.assign({}, rec, { totals: t, change: Math.max(0, paid() - t.total), offer: [t.offer ? t.offer.name : ''].concat(t.promos.map(function (x) { return x.name; })).filter(Boolean).join(' + '), saved: savedOf(o, t), url: receiptUrl(rec.uuid),
        points_line: c && c.points != null ? { used: pts, earned: earn, balance: c.points - pts + earn } : null });
      if (c && c.points != null) { c.points = c.points - pts + earn; }
      S.hist.unshift(view); S.hist = S.hist.slice(0, 150); save(LS.hist, S.hist);
      // optimistic local stock
      o.lines.forEach(function (l) {
        var take = function (pid, q) { var p = prodById(pid); if (!p || !p.track) return; p.stock = Math.round((p.stock - q) * 1000) / 1000; if (p.avail != null) { p.avail = Math.round((p.avail - q) * 1000) / 1000; p.out = p.avail <= 0 ? 1 : 0; } };
        if (l.parts) l.parts.forEach(function (pt) { take(+pt.id, l.qty * pt.pct / 100); }); else take(l.pid, l.qty);
      });
      S.orders.splice(S.cur, 1); if (!S.orders.length) newOrder(); else S.cur = S.orders.length - 1;
      persist(); closeModal(); renderAll(); renderQueue();
      printReceipt(view);
      sendDisplay({ type: 'paid', total: t.total, change: view.change, points: view.points_line && view.points_line.earned ? view.points_line : null });
      if (view.change > 0) toast('الفكة: ' + money(view.change), 'ok'); else toast('اتسجلت الفاتورة ' + rec.code, 'ok');
      sync();
    }
    paint();
    if (S.voucher) setTimeout(function () { useVoucher(S.voucher.code); }, 50);
  }

  function voidModal() {
    var o = cur(); if (!o.lines.length) return;
    guard('void', { title: 'إلغاء الطلب', sub: 'الطلب هيتسجل «لاغي» باسمك في سجل الحركات وتقرير الوردية.', amount: totals(o).total, detail: { lines: o.lines.map(function (l) { return l.name + ' ' + qtyFmt(l.qty, l.unit); }) } }, function (g) {
      recordVoid(o, g.reason + (g.by ? ' (موافقة: ' + g.by + ')' : ''), g.approval_id); releaseWeighs(o.lines);
      var i = S.orders.indexOf(o); if (i >= 0) S.orders.splice(i, 1); if (!S.orders.length) newOrder(); else S.cur = S.orders.length - 1;
      persist(); renderCart(); toast('الطلب اتلغى');
    });
  }

  function discModal(lineIdx) {
    var o = cur(); if (!o.lines.length) return;
    var target = lineIdx == null ? o : o.lines[lineIdx], type = (target.discount || target.disc || {}).type || 'pct';
    var curV = (target.discount || target.disc || {}).value || '';
    var sh = modal('<h2>' + (lineIdx == null ? 'خصم على الفاتورة' : 'خصم على ' + esc(target.name)) + '</h2><p class="sub">الحد المسموح لك: ' + S.boot.user.max_discount + '%</p>' +
      '<div class="seg"><button data-t="pct"' + (type === 'pct' ? ' class="on"' : '') + '>نسبة %</button><button data-t="amt"' + (type === 'amt' ? ' class="on"' : '') + '>مبلغ ج.م</button></div>' +
      '<input id="dv" inputmode="decimal" autofocus value="' + (type === 'amt' && curV ? curV / 100 : curV) + '">' +
      '<div class="chips" style="margin-top:10px"><button class="chip" data-p="5">5%</button><button class="chip" data-p="10">10%</button><button class="chip" data-p="15">15%</button><button class="chip" data-p="0">بدون</button></div>' +
      '<div class="actions"><button class="btn ghost" data-close>رجوع</button><button class="btn primary" id="dok">تطبيق</button></div>');
    sh.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.t) { type = b.dataset.t; sh.querySelectorAll('[data-t]').forEach(function (x) { x.classList.toggle('on', x === b); }); }
      if (b.dataset.p != null) { type = 'pct'; sh.querySelectorAll('[data-t]').forEach(function (x) { x.classList.toggle('on', x.dataset.t === 'pct'); }); $('#dv', sh).value = b.dataset.p; }
      if (b.id === 'dok') apply();
    });
    function apply() {
      var v = parseFloat(($('#dv', sh).value || '0').replace(',', '.')) || 0;
      var base = lineIdx == null ? totals(o).sub : Math.round(target.price * target.qty);
      var pct = type === 'pct' ? v : (base ? (v * 100 / base) * 100 : 0);
      if (v <= 0) { if (lineIdx == null) o.discount = null; else target.disc = null; persist(); renderCart(); closeModal(); return; }
      if (type === 'pct' && v > 100) { toast('النسبة غلط', 'err'); return; }
      var setIt = function () {
        var d = { type: type, value: type === 'pct' ? v : Math.round(v * 100) };
        if (lineIdx == null) o.discount = d; else target.disc = d;
        persist(); renderCart(); closeModal();
      };
      if (!needs('discount', 0, pct)) { setIt(); return; }
      var amt = type === 'amt' ? Math.round(v * 100) : Math.round(base * v / 100);
      guard('discount', { title: 'خصم ' + (Math.round(pct * 10) / 10) + '%' + (lineIdx == null ? ' على الفاتورة' : ' على ' + target.name), pct: Math.round(pct * 10) / 10, amount: amt }, function (g) {
        if (g.approval_id) o.approvals = (o.approvals || []).concat(g.approval_id);
        o.discNote = g.reason + (g.by ? ' · ' + g.by : '');
        setIt();
      });
    }
  }

  /* ---------------- customers: search, card, addresses, recipes, points ---------------- */
  function setCustomer(c) {
    var o = cur(); o.customer = c;
    if (o.fulfil === 'delivery' && c && !o.address) { var d = (c.addresses || []).filter(function (a) { return a.is_default; })[0] || (c.addresses || [])[0]; if (d) { o.address = d.text; o.address_id = d.id; } }
    persist(); renderCart(); if (S.cat === 'R') renderGrid();
  }
  function custModal() {
    var o = cur();
    if (o.customer && o.customer.id) { custCard(o.customer); return; }
    if (!S.online) { custOffline(); return; }
    var sh = modal('<h2>العميل</h2><p class="sub">دوّر بالموبايل أو الاسم. العميل بيكسب نقاط وبيتحفظ له عناوين وخلطات.</p>' +
      '<input id="cq" inputmode="search" autofocus placeholder="01xxxxxxxxx أو الاسم" value="' + esc(o.customer ? o.customer.phone || '' : '') + '">' +
      '<div class="clist" id="cl"></div><div class="actions"><button class="btn ghost" data-close>رجوع</button><button class="btn primary" id="cnew">عميل جديد</button></div>', true);
    var tmr;
    function search() {
      var q = $('#cq', sh).value.trim();
      if (q.length < 2) { $('#cl', sh).innerHTML = ''; return; }
      api('customers&q=' + encodeURIComponent(q)).then(function (r) {
        $('#cl', sh).innerHTML = (r.list || []).map(function (c) { return '<button data-cid="' + c.id + '"><i>' + esc((c.name || c.phone).slice(0, 1)) + '</i><span><b>' + esc(c.name || 'بدون اسم') + '</b><small dir="ltr">' + esc(c.phone) + '</small></span><em>' + c.points + ' نقطة · ' + c.orders_count + ' طلب</em></button>'; }).join('') ||
          '<div class="empty-grid" style="padding:24px">مفيش عميل بالبيانات دي</div>';
      }).catch(function () { });
    }
    $('#cq', sh).addEventListener('input', function () { clearTimeout(tmr); tmr = setTimeout(search, 250); });
    $('#cq', sh).addEventListener('keydown', function (e) { if (e.key === 'Enter') { var f = $('#cl [data-cid]', sh); if (f) f.click(); } });
    sh.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.cid) api('customer&id=' + b.dataset.cid).then(function (r) { if (r.customer) { setCustomer(r.customer); custCard(r.customer); } });
      if (b.id === 'cnew') { var q = $('#cq', sh).value.trim(); custForm(/^\d+$/.test(q.replace(/\D/g, '')) && q.replace(/\D/g, '').length >= 8 ? { phone: q.replace(/\D/g, '') } : { name: q }); }
    });
    if ($('#cq', sh).value) search();
  }
  function custOffline() {
    var o = cur(), c = o.customer || {};
    var sh = modal('<h2>العميل (بدون نت)</h2><p class="sub">هيتسجل برقم الموبايل ويكسب نقاطه أول ما النت يرجع.</p><label>الموبايل</label><input id="cp" inputmode="tel" autofocus value="' + esc(c.phone || '') + '">' +
      '<label>الاسم</label><input id="cn" value="' + esc(c.name || '') + '"><div class="actions">' + (o.customer ? '<button class="btn ghost" id="crm">شيل العميل</button>' : '<button class="btn ghost" data-close>رجوع</button>') + '<button class="btn primary" id="cok">حفظ</button></div>');
    sh.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.id === 'crm') { setCustomer(null); closeModal(); }
      if (b.id === 'cok') { var ph = $('#cp', sh).value.replace(/\D/g, ''); if (ph && ph.length < 10) { toast('رقم الموبايل ناقص', 'err'); return; } setCustomer(ph ? { phone: ph, name: $('#cn', sh).value.trim() } : null); closeModal(); }
    });
  }
  function custForm(c) {
    c = c || {};
    var sh = modal('<h2>' + (c.id ? 'تعديل بيانات العميل' : 'عميل جديد') + '</h2><div class="row"><div><label>الموبايل</label><input id="fp" inputmode="tel" dir="ltr" autofocus value="' + esc(c.phone || '') + '"></div><div><label>الاسم</label><input id="fn" value="' + esc(c.name || '') + '"></div></div>' +
      '<div class="row"><div><label>تاريخ الميلاد (هدية نقاط)</label><input id="fb" type="date" value="' + esc(c.birthday || '') + '"></div><div><label>ملاحظة</label><input id="fo" value="' + esc(c.note || '') + '" placeholder="بيحب التحميص الغامق"></div></div>' +
      (c.id ? '' : addrFields({}, 'na')) +
      '<div class="actions"><button class="btn ghost" data-close>رجوع</button><button class="btn primary" id="fok">حفظ</button></div>', true);
    $('#fok', sh).onclick = function () {
      var body = { id: c.id || 0, phone: $('#fp', sh).value, name: $('#fn', sh).value, birthday: $('#fb', sh).value, note: $('#fo', sh).value };
      if (!c.id) { var a = addrRead(sh, 'na'); if (a.street || a.area || a.lat) body.address = a; }
      api('customer_save', body).then(function (r) { if (!r.ok) { toast(r.error, 'err'); return; } setCustomer(r.customer); custCard(r.customer); toast('اتحفظ العميل', 'ok'); }).catch(function () { toast('مفيش نت', 'err'); });
    };
  }
  function addrFields(a, k) {
    return '<fieldset class="af"><legend>عنوان التوصيل</legend><div class="row"><div><label>اسم العنوان</label><input id="' + k + 'l" value="' + esc(a.label || 'البيت') + '"></div><div><label>المنطقة</label><input id="' + k + 'a" value="' + esc(a.area || '') + '"></div></div>' +
      '<label>الشارع</label><input id="' + k + 's" value="' + esc(a.street || '') + '"><div class="row"><div><label>العمارة</label><input id="' + k + 'b" value="' + esc(a.building || '') + '"></div><div><label>الدور</label><input id="' + k + 'f" value="' + esc(a.floor || '') + '"></div><div><label>الشقة</label><input id="' + k + 'p" value="' + esc(a.apt || '') + '"></div></div>' +
      '<div class="row"><div><label>علامة مميزة</label><input id="' + k + 'm" value="' + esc(a.landmark || '') + '"></div><div><label>موبايل تاني</label><input id="' + k + 't" inputmode="tel" dir="ltr" value="' + esc(a.phone2 || '') + '"></div></div>' +
      '<label>لينك اللوكيشن من واتساب أو جوجل ماب (اختياري)</label><input id="' + k + 'g" dir="ltr" placeholder="https://maps.google.com/?q=30.0,31.2" value="' + (a.lat ? a.lat + ',' + a.lng : '') + '"></fieldset>';
  }
  function addrRead(sh, k) {
    var g = ($('#' + k + 'g', sh).value || '').match(/(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/) || ($('#' + k + 'g', sh).value || '').match(/@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/);
    return { label: $('#' + k + 'l', sh).value, area: $('#' + k + 'a', sh).value, street: $('#' + k + 's', sh).value, building: $('#' + k + 'b', sh).value, floor: $('#' + k + 'f', sh).value,
      apt: $('#' + k + 'p', sh).value, landmark: $('#' + k + 'm', sh).value, phone2: $('#' + k + 't', sh).value, lat: g ? +g[1] : null, lng: g ? +g[2] : null };
  }
  function custCard(c) {
    var o = cur(), red = c.redeem || {};
    var sh = modal('<div class="ccard"><div class="ccard-h"><i>' + esc((c.name || c.phone).slice(0, 1)) + '</i><div><h2>' + esc(c.name || 'بدون اسم') + '</h2><span dir="ltr">' + esc(c.phone) + '</span>' + (c.member ? ' <em class="tag">عضو الموقع</em>' : '') + '</div>' +
      '<div class="ccard-p"><b>' + c.points + '</b><small>نقطة' + (red.value ? ' = ' + money(c.points * red.value) : '') + '</small></div></div>' +
      '<div class="ccard-s"><span><small>المستوى</small><b>' + esc(c.tier || '—') + (c.mult > 1 ? ' ×' + c.mult : '') + '</b></span><span><small>المشتريات</small><b>' + money(c.total_spent) + '</b></span><span><small>الطلبات</small><b>' + c.orders_count + '</b></span>' +
      (c.next ? '<span><small>للمستوى ' + esc(c.next.name) + '</small><b>' + money(c.next.left) + '</b></span>' : '') + '</div>' +
      (c.note ? '<div class="info-box">' + esc(c.note) + '</div>' : '') +
      '<h3>العناوين</h3><div class="alist">' + (c.addresses || []).map(function (a) {
        return '<div class="aitem' + (o.address_id === a.id ? ' on' : '') + '"><b>' + esc(a.label) + (a.is_default ? ' · الأساسي' : '') + '</b><span>' + esc(a.text) + '</span><div>' +
          '<button data-ause="' + a.id + '">توصيل للعنوان ده</button>' + (a.map ? '<a href="' + esc(a.map) + '" target="_blank" rel="noopener">الخريطة</a>' : '') + '<button data-aed="' + a.id + '">تعديل</button></div></div>';
      }).join('') + '<button class="aitem add" data-aed="0">+ عنوان جديد</button></div>' +
      '<h3>خلطات البن</h3><div class="alist">' + (c.recipes || []).map(function (r) {
        return '<div class="aitem"><b>' + esc(r.name) + ' <small>' + money(r.kg_price) + '/كجم · اتطلبت ' + r.times + '</small></b><span>' + esc(recipeDesc(r)) + '</span><div><button data-radd="' + r.id + '">إضافة للطلب</button><button data-red="' + r.id + '">تعديل</button><button data-rdel="' + r.id + '">مسح</button></div></div>';
      }).join('') + '<button class="aitem add" data-rnew="1">+ خلطة جديدة</button></div>' +
      ((c.last || []).length ? '<h3>آخر الطلبات</h3><div class="kv">' + c.last.map(function (x) { return '<span>' + esc(x.code) + ' · ' + esc(x.created_at.slice(0, 10)) + '</span><span>' + money(x.total) + '</span>'; }).join('') + '</div>' : '') +
      '</div><div class="actions"><button class="btn ghost" id="cedit">تعديل البيانات</button>' + (!c.member ? '<button class="btn ghost" id="cclaim">كود تفعيل حساب الموقع</button>' : '') +
      '<button class="btn ghost" id="crm2">شيل العميل</button><button class="btn primary" data-close>تمام</button></div>', true);
    sh.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.id === 'crm2') { setCustomer(null); closeModal(); }
      if (b.id === 'cedit') custForm(c);
      if (b.id === 'cclaim') api('claim_code', { customer_id: c.id }).then(function (r) { if (r.ok) modal('<h2>كود التفعيل</h2><p class="sub">الزبون يكتب الكود ده وهو بيعمل حساب على الموقع بنفس الرقم، عشان نقاطه وطلباته تتنقل.</p><div class="big-num" dir="ltr">' + r.code + '</div><div class="actions"><button class="btn primary" data-close>تمام</button></div>'); });
      if (b.dataset.ause) { var a = c.addresses.filter(function (x) { return x.id === +b.dataset.ause; })[0]; if (a) { o.fulfil = 'delivery'; o.address = a.text; o.address_id = a.id; persist(); renderCart(); closeModal(); toast('الطلب هيتوصل لـ ' + a.label, 'ok'); } }
      if (b.dataset.aed != null) addrModal(c, +b.dataset.aed);
      if (b.dataset.radd) { var r = c.recipes.filter(function (x) { return x.id === +b.dataset.radd; })[0]; if (r) recipeSizeModal(r); }
      if (b.dataset.red) { var r2 = c.recipes.filter(function (x) { return x.id === +b.dataset.red; })[0]; if (r2) blendEdit(c, r2); }
      if (b.dataset.rnew) blendModal(null);
      if (b.dataset.rdel && confirm('مسح الخلطة؟')) api('recipe_save', { customer_id: c.id, id: +b.dataset.rdel, delete: 1 }).then(function (r) { if (r.ok) { setCustomer(r.customer); custCard(r.customer); } });
    });
  }
  function blendEdit(c, r) {
    // edit = rebuild in the blend modal then overwrite the saved recipe
    blendModal(r);
    var sh = $('#sheet'), ok = $('#bok', sh), keep = $('#bs', sh);
    if (keep) keep.closest('label').innerHTML = '<input type="checkbox" id="bs" checked> حفظ التعديل على نفس الخلطة';
    ok.addEventListener('click', function (ev) {
      if (!$('#bs', sh) || !$('#bs', sh).checked) return;
      ev.stopImmediatePropagation();
      var parts = []; sh.querySelectorAll('.bp-row').forEach(function (row) { parts.push({ id: +row.querySelector('select').value, pct: parseFloat(row.querySelector('input').value) || 0 }); });
      var ex = []; sh.querySelectorAll('[data-x].on').forEach(function (x) { ex.push(x.dataset.x); });
      api('recipe_save', { customer_id: c.id, id: r.id, name: $('#bn', sh).value || r.name, parts: parts, roast: $('#br', sh).value, grind: $('#bg', sh).value, extras: ex, g: r.g }).then(function (x) {
        if (!x.ok) { toast(x.error, 'err'); return; } setCustomer(x.customer); custCard(x.customer); toast('اتعدلت الخلطة', 'ok');
      });
    }, true);
  }
  function addrModal(c, id) {
    var a = (c.addresses || []).filter(function (x) { return x.id === id; })[0] || {};
    var sh = modal('<h2>' + (id ? 'تعديل العنوان' : 'عنوان جديد') + ' · ' + esc(c.name || c.phone) + '</h2>' + addrFields(a, 'ad') + '<label class="chk"><input type="checkbox" id="add"' + (a.is_default || !id ? ' checked' : '') + '> العنوان الأساسي</label>' +
      '<div class="actions">' + (id ? '<button class="btn ghost" id="adel">مسح</button>' : '') + '<button class="btn ghost" id="aback">رجوع</button><button class="btn primary" id="aok">حفظ</button></div>', true);
    sh.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.id === 'aback') custCard(c);
      if (b.id === 'adel' && confirm('مسح العنوان؟')) api('address_save', { customer_id: c.id, id: id, delete: 1 }).then(function (r) { if (r.ok) { setCustomer(r.customer); custCard(r.customer); } });
      if (b.id === 'aok') {
        var body = addrRead(sh, 'ad'); body.customer_id = c.id; body.id = id; body.is_default = $('#add', sh).checked ? 1 : 0;
        api('address_save', body).then(function (r) { if (!r.ok) { toast(r.error, 'err'); return; } setCustomer(r.customer); custCard(r.customer); toast('اتحفظ العنوان', 'ok'); }).catch(function () { toast('مفيش نت', 'err'); });
      }
    });
  }
  /** Where the order came from: walk-in, phone, WhatsApp, or an ordering app the management registered. */
  function srcLabel(o) {
    var st = S.boot.settings;
    if (o.partner_id) { var p = (st.partners || []).filter(function (x) { return x.id === o.partner_id; })[0]; return p ? p.name : ''; }
    return o.channel && o.channel !== 'store' ? ((st.channels || {})[o.channel] || '') : '';
  }
  function fulfilModal() {
    var o = cur(), c = o.customer, f = o.fulfil || 'counter', st = S.boot.settings;
    var src = o.partner_id ? 'partner:' + o.partner_id : (o.channel || 'store'), isP = function (x) { return x.indexOf('partner:') === 0; };
    var srcs = Object.keys(st.channels || { store: 'المحل' }).map(function (k) { return [k, st.channels[k]]; }).concat((st.partners || []).map(function (p) { return ['partner:' + p.id, p.name]; }));
    var sh = modal('<h2>الاستلام</h2><div class="seg"><button data-f="counter"' + (f === 'counter' ? ' class="on"' : '') + '>في المحل</button><button data-f="pickup"' + (f === 'pickup' ? ' class="on"' : '') + '>يستلم بعدين</button><button data-f="delivery"' + (f === 'delivery' ? ' class="on"' : '') + '>توصيل</button></div>' +
      '<label>مصدر الطلب</label><div class="chips src-chips">' + srcs.map(function (s) { return '<button class="chip' + (s[0] === src ? ' on' : '') + '" data-src="' + s[0] + '">' + esc(s[1]) + '</button>'; }).join('') + '</div>' +
      '<div id="extW"' + (isP(src) ? '' : ' hidden') + '><label>رقم الطلب في التطبيق</label><input id="extR" value="' + esc(o.ext_ref || '') + '" dir="ltr"></div>' +
      (!(st.partners || []).length ? '<p class="sub">تطبيقات الطلبات (طلبات، مرسول...) بتظهر هنا بعد ما الإدارة تضيفها من لوحة التحكم ← التوصيل وشركات الطلبات.</p>' : '') +
      '<div id="fd"></div><div class="actions"><button class="btn primary" id="fok2">تمام</button></div>');
    function paint() {
      $('#fd', sh).innerHTML = f !== 'delivery' ? '' : (c && (c.addresses || []).length ? '<label>عنوان العميل</label><div class="alist">' + c.addresses.map(function (a) { return '<button class="aitem' + (o.address_id === a.id ? ' on' : '') + '" data-aid="' + a.id + '"><b>' + esc(a.label) + '</b><span>' + esc(a.text) + '</span></button>'; }).join('') + '</div>' : '') +
        '<label>أو اكتب العنوان</label><textarea id="fa">' + esc(o.address_id ? '' : (o.address || '')) + '</textarea>' + (!c ? '<p class="sub">اختار العميل الأول عشان تستخدم عناوينه المحفوظة.</p>' : '');
    }
    sh.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.f) { f = b.dataset.f; sh.querySelectorAll('[data-f]').forEach(function (x) { x.classList.toggle('on', x === b); }); paint(); }
      if (b.dataset.src) { src = b.dataset.src; sh.querySelectorAll('[data-src]').forEach(function (x) { x.classList.toggle('on', x === b); }); $('#extW', sh).hidden = !isP(src); }
      if (b.dataset.aid) { var a = c.addresses.filter(function (x) { return x.id === +b.dataset.aid; })[0]; o.address = a.text; o.address_id = a.id; paint(); }
      if (b.id === 'fok2') {
        var t = $('#fa', sh) ? $('#fa', sh).value.trim() : '';
        if (t) { o.address = t; o.address_id = null; }
        if (f === 'delivery' && !o.address) { toast('اختار أو اكتب العنوان', 'err'); return; }
        o.fulfil = f; if (f !== 'delivery') { o.address = ''; o.address_id = null; }
        if (isP(src)) { o.partner_id = +src.slice(8); o.channel = 'partner'; o.ext_ref = $('#extR', sh).value.trim(); } else { o.partner_id = null; o.channel = src; o.ext_ref = ''; }
        persist(); renderCart(); closeModal();
      }
    });
    paint();
  }
  function noteModal() {
    var o = cur();
    var sh = modal('<h2>ملاحظة على الطلب</h2><textarea id="nt" autofocus placeholder="مثلاً: طحن ناعم للكنكة، تغليف هدية">' + esc(o.note) + '</textarea><div class="actions"><button class="btn primary" id="nok">حفظ</button></div>');
    $('#nok', sh).onclick = function () { o.note = $('#nt', sh).value.trim(); persist(); renderCart(); closeModal(); };
  }

  /** Tap on a product: options (grind, packing...) first if it has any, then weight or quantity. */
  function pickProduct(p) {
    if (!p) return;
    if (!S.shift) { openShiftModal(); return; }
    var go = function (note) { if (p.unit === 'kg') weightModal(p, null, note); else addProduct(p, 1, note); };
    if (!(p.options || []).length) { go(''); return; }
    var sel = {};
    var sh = modal('<h2>' + esc(p.name) + '</h2><p class="sub">اختار المطلوب</p>' + p.options.map(function (g, gi) {
      return '<label>' + esc(g.name) + '</label><div class="chips">' + (g.choices || []).map(function (c, ci) { return '<button class="chip' + (ci === 0 ? ' on' : '') + '" data-g="' + gi + '" data-c="' + esc(c) + '">' + esc(c) + '</button>'; }).join('') + '</div>';
    }).join('') + '<label>ملاحظة (اختياري)</label><input id="on" placeholder="' + esc(p.hint || 'مثلاً: تغليف هدية') + '">' +
      '<div class="actions"><button class="btn ghost" data-close>رجوع</button><button class="btn primary" id="ook2">التالي</button></div>');
    p.options.forEach(function (g, gi) { sel[gi] = (g.choices || [])[0] || ''; });
    sh.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.g != null && b.dataset.c != null) { sel[b.dataset.g] = b.dataset.c; sh.querySelectorAll('[data-g="' + b.dataset.g + '"]').forEach(function (x) { x.classList.toggle('on', x === b); }); }
      if (b.id === 'ook2') { var n = Object.keys(sel).map(function (k) { return sel[k]; }).filter(Boolean).concat([$('#on', sh).value.trim()]).filter(Boolean).join(' · '); closeModal(); go(n); }
    });
  }
  function lineNoteModal(i) {
    var l = cur().lines[i]; if (!l) return;
    var p = prodById(l.pid) || {};
    var sh = modal('<h2>ملاحظة على ' + esc(l.name) + '</h2>' + ((p.options || []).length ? '<div class="chips">' + p.options.reduce(function (a, g) { return a.concat(g.choices || []); }, []).map(function (c) { return '<button class="chip" data-add="' + esc(c) + '">' + esc(c) + '</button>'; }).join('') + '</div>' : '') +
      '<textarea id="ln" autofocus>' + esc(l.note || '') + '</textarea><div class="actions"><button class="btn primary" id="lnok">حفظ</button></div>');
    sh.addEventListener('click', function (e) { var b = e.target.closest('[data-add]'); if (b) { var t = $('#ln', sh); t.value = (t.value ? t.value + ' · ' : '') + b.dataset.add; } });
    $('#lnok', sh).onclick = function () { l.note = $('#ln', sh).value.trim(); persist(); renderCart(); closeModal(); };
  }
  function couponModal() {
    var o = cur();
    var auto = (S.boot.catalogue.offers || []).filter(function (x) { return !x.coupon && x.kind !== 'free_delivery'; });
    var sh = modal('<h2>كوبون خصم</h2><p class="sub">اكتب كود العميل. أحسن عرض بيتطبق لوحده، والكود بيتطبق لو بيدّي خصم أكبر.</p><input id="cpn" autofocus dir="ltr" style="text-transform:uppercase" value="' + esc(o.coupon || '') + '">' +
      (auto.length ? '<p class="sub" style="margin-top:12px">العروض الشغالة: ' + auto.map(function (x) { return esc(x.name); }).join(' · ') + '</p>' : '') +
      (o.noOffer ? '<label class="chk"><input type="checkbox" id="rof"> رجّع العروض التلقائية</label>' : '') +
      '<div class="actions"><button class="btn ghost" data-close>رجوع</button><button class="btn primary" id="cpok">تطبيق</button></div>');
    $('#cpok', sh).onclick = function () {
      o.coupon = $('#cpn', sh).value.trim().toUpperCase();
      if ($('#rof', sh) && $('#rof', sh).checked) o.noOffer = false;
      persist(); renderCart(); closeModal();
      var t = totals(o); if (o.coupon && t.couponErr) toast(t.couponErr, 'err'); else if (o.coupon) toast('اتطبق الكود', 'ok');
    };
  }

  /* ---------------- shifts & cash ---------------- */
  /** Denomination counter: returns total in piastres via cb on every change. */
  function denomsHTML() {
    return '<div class="denoms">' + (S.boot.settings.denoms || [200, 100, 50, 20, 10, 5, 1]).map(function (d) {
      return '<label class="dn"><span>' + d + '</span><input data-dn="' + d + '" inputmode="numeric" placeholder="0"></label>';
    }).join('') + '</div>';
  }
  function denomsRead(sh) {
    var tot = 0, m = {};
    sh.querySelectorAll('[data-dn]').forEach(function (i) { var n = parseInt(i.value, 10) || 0; if (n) { m[i.dataset.dn] = n; tot += Math.round(+i.dataset.dn * 100) * n; } });
    return { total: tot, map: m };
  }
  function openShiftModal() {
    var ho = load('kj_handover', null);
    if (ho && Date.now() - ho.ts > 36 * 3600 * 1000) ho = null;
    var sh = modal('<h2>' + (ho ? 'استلام العهدة وفتح وردية' : 'فتح وردية') + '</h2>' +
      (ho ? '<div class="info-box">' + esc(ho.from) + ' سلّم العهدة الساعة ' + esc(ho.at.slice(11, 16)) + ' بمبلغ <b>' + money(ho.amount) + '</b>. عدّ الدرج واكتب اللي استلمته فعلاً.</div>' : '<p class="sub">عدّ الفلوس اللي في الدرج قبل ما تبدأ</p>') +
      '<div class="seg" style="margin:10px 0"><button data-om="sum" class="on">المبلغ مرة واحدة</button><button data-om="dn">عدّ بالفئات</button></div>' +
      '<div id="omSum"><label>نقدية أول الوردية (ج.م)</label><input id="oc" inputmode="decimal" autofocus value="' + (ho ? ho.amount / 100 : 0) + '"></div><div id="omDn" hidden>' + denomsHTML() + '<div class="remain"><span>الإجمالي</span><span id="dnt">0</span></div></div>' +
      '<div id="hoDiff" class="sub"></div><div class="actions"><button class="btn ghost" id="clk">بصمة حضور</button><button class="btn primary" id="ook">ابدأ الوردية</button></div>');
    sh.querySelector('.x').remove();
    var mode = 'sum';
    function amount() { return mode === 'dn' ? denomsRead(sh).total : Math.round((parseFloat($('#oc', sh).value) || 0) * 100); }
    function paint() { if (mode === 'dn') $('#dnt', sh).textContent = money(amount()); if (ho) { var d = amount() - ho.amount; $('#hoDiff', sh).innerHTML = d ? '<span style="color:var(--danger)">فرق عن المُسلَّم: ' + money(d) + '</span>' : 'مطابق للمُسلَّم ✓'; } }
    sh.addEventListener('input', paint);
    sh.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.om) { mode = b.dataset.om; sh.querySelectorAll('[data-om]').forEach(function (x) { x.classList.toggle('on', x === b); }); $('#omSum', sh).hidden = mode !== 'sum'; $('#omDn', sh).hidden = mode !== 'dn'; paint(); }
      if (b.id === 'clk') clockModal(true);
    });
    paint();
    $('#ook', sh).onclick = function () {
      var c = amount();
      S.shift = { uuid: uuid(), opened_at: stamp(), opening_cash: c };
      var rec = { uuid: S.shift.uuid, opened_at: S.shift.opened_at, opening_cash: c, device: S.boot.device };
      if (ho) { rec.handover_from = ho.from; rec.handover_amount = ho.amount; localStorage.removeItem('kj_handover'); }
      S.queue.shifts.push(rec);
      save(LS.queue, S.queue); persist(); renderShift(); renderQueue(); closeModal(); sync();
      toast('الوردية بدأت', 'ok');
    };
  }
  function cashModal(type) {
    var title = { in: 'إيداع نقدية في الدرج', out: 'سحب نقدية من الدرج', expense: 'مصروف من الدرج', drop: 'توريد نقدية للخزنة' }[type];
    var accs = S.boot.settings.expense_accounts || [];
    var sh = modal('<h2>' + title + '</h2>' + (type === 'expense' ? '<p class="sub">بيتسجل في المصروفات والحسابات تلقائياً</p><label>نوع المصروف</label><select id="cacc">' + accs.map(function (a) { return '<option value="' + a.id + '">' + esc(a.name) + '</option>'; }).join('') + '</select>' : '') +
      (type === 'out' && (S.boot.settings.employees || []).length ? '<label>سلفة لموظف؟</label><select id="cemp"><option value="">لا، سحب عادي</option>' + S.boot.settings.employees.map(function (e) { return '<option value="' + e.id + '">سلفة لـ ' + esc(e.name) + '</option>'; }).join('') + '</select>' : '') +
      '<label>المبلغ (ج.م)</label><input id="ca" inputmode="decimal" autofocus><label>' + (type === 'expense' ? 'التفاصيل' : 'السبب') + '</label><input id="cr" placeholder="' + (type === 'in' ? 'فكة من البنك' : (type === 'expense' ? 'أكياس، مواصلات، صيانة…' : (type === 'drop' ? 'اسم اللي استلم (اختياري)' : 'تحويل للخزنة / سحب مالك'))) + '">' +
      '<div class="actions"><button class="btn ghost" data-close>رجوع</button><button class="btn primary" id="cok2">تسجيل</button></div>');
    $('#cok2', sh).onclick = function () {
      var a = Math.round((parseFloat(String($('#ca', sh).value).replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); })) || 0) * 100), r = $('#cr', sh).value.trim();
      var emp = $('#cemp', sh) ? +$('#cemp', sh).value : 0, empName = emp ? ((S.boot.settings.employees || []).filter(function (e) { return e.id === emp; })[0] || {}).name : '';
      if (emp && !r) r = 'سلفة ' + empName; else if (emp) r = 'سلفة ' + empName + ': ' + r;
      if (type === 'drop') r = r ? 'استلم: ' + r : 'توريد للخزنة';
      if (a <= 0 || !r) { toast('اكتب المبلغ والسبب', 'err'); return; }
      var acc = type === 'expense' ? +$('#cacc', sh).value : 0;
      var push = function (g) {
        var why = g && g.reason && g.reason !== r ? g.reason + (r ? ' · ' + r : '') + (g.by ? ' (موافقة: ' + g.by + ')' : '') : r + (g && g.by ? ' (موافقة: ' + g.by + ')' : '');
        var rec = { uuid: uuid(), shift_uuid: S.shift.uuid, type: type, amount: a, reason: why, at: stamp(), approval_id: g && g.approval_id || null };
        if (type === 'expense') rec.account_id = acc;
        if (emp) rec.employee_id = emp;
        S.queue.cash.push(rec);
        save(LS.queue, S.queue); renderQueue(); closeModal(); sync(); toast('اتسجلت الحركة', 'ok');
        printDrawerSlip(type, a, why);
      };
      if (emp) guard('advance', { amount: a, ask: false, title: 'سلفة لـ ' + empName + ' ' + money(a), reason: r }, push);
      else if (type === 'out' || type === 'expense') guard(type === 'out' ? 'cash_out' : 'expense', { amount: a, ask: false, title: title + ' ' + money(a), reason: r }, push); else push(null);
    };
  }
  /** Open the cash drawer without a sale: logged with a reason; the slip print kicks the drawer (printer driver setting). */
  function nosaleModal() {
    guard('nosale', { title: 'فتح الدرج بدون بيع', sub: 'بيتسجل باسمك وبيظهر في تقرير الوردية وتقرير الموافقات.' }, function (g) {
      var r = g.reason + (g.by ? ' (موافقة: ' + g.by + ')' : '');
      S.queue.cash.push({ uuid: uuid(), shift_uuid: S.shift.uuid, type: 'nosale', amount: 0, reason: r, at: stamp(), approval_id: g.approval_id || null });
      save(LS.queue, S.queue); renderQueue(); sync();
      printDrawerSlip('nosale', 0, r);
    });
  }
  function clockModal(keepShift) {
    var pin = '';
    var sh = modal('<h2>بصمة حضور وانصراف</h2><p class="sub">كل موظف ليه رقم سري من «الموظفين والرواتب»</p><div class="big-num"><span id="pv">••••</span></div>' +
      '<div class="pad">' + [1, 2, 3, 4, 5, 6, 7, 8, 9, 'C', 0, '✓'].map(function (k) { return '<button data-k="' + k + '">' + k + '</button>'; }).join('') + '</div>');
    function paint() { $('#pv', sh).textContent = pin ? pin.replace(/./g, '•') : '••••'; }
    sh.addEventListener('click', function (e) {
      var b = e.target.closest('[data-k]'); if (!b) return;
      var k = b.dataset.k;
      if (k === 'C') pin = ''; else if (k === '✓') {
        if (!S.online) { toast('البصمة محتاجة نت', 'err'); return; }
        api('clock', { pin: pin }).then(function (r) {
          if (!r.ok) { toast(r.error, 'err'); pin = ''; paint(); return; }
          toast((r.action === 'in' ? 'أهلاً ' : 'مع السلامة ') + r.name + (r.action === 'out' ? ' · ' + Math.floor(r.minutes / 60) + ' س ' + (r.minutes % 60) + ' د' : ''), 'ok'); closeModal(); if (keepShift && !S.shift) openShiftModal();
        }).catch(function () { toast('مفيش نت', 'err'); });
        return;
      } else if (pin.length < 8) pin += k;
      paint();
    });
  }
  function closeShiftModal(handover) {
    if (!S.shift) return;
    if (S.orders.some(function (o) { return o.lines.length; })) { toast('في طلبات متعلقة، خلّصها أو الغيها قبل التقفيل', 'err'); return; }
    var sh = modal('<h2>' + (handover ? 'تسليم العهدة' : 'تقفيل الوردية') + '</h2><p class="sub">' + (handover ? 'عدّ الدرج بالفئات. الوردية بتتقفل والمبلغ بيتسجل عهدة للكاشير اللي بعدك، وهو بيأكد استلامه.' : 'عدّ الكاش اللي في الدرج بالفئات. النظام هيقارنه بالمفروض يكون.') + '</p>' +
      denomsHTML() + '<div class="remain"><span>الكاش الفعلي في الدرج</span><span id="dnt">0</span></div>' +
      (handover ? '<label>اسم الكاشير المستلم (اختياري)</label><input id="hto">' : '') + '<label>ملاحظة</label><input id="cn2">' +
      '<div class="actions"><button class="btn ghost" data-close>رجوع</button><button class="btn primary" id="ccok">' + (handover ? 'سلّم واطبع إيصال العهدة' : 'قفّل واطبع التقرير') + '</button></div>', true);
    sh.addEventListener('input', function () { $('#dnt', sh).textContent = money(denomsRead(sh).total); });
    $('#ccok', sh).onclick = function () {
      var d = denomsRead(sh);
      if (!d.total && !confirm('الدرج فاضي؟ هيتسجل الكاش الفعلي صفر')) return;
      var uuidS = S.shift.uuid, by = S.boot.user.name, note = $('#cn2', sh).value;
      if (handover) note = ('تسليم عهدة' + ($('#hto', sh).value ? ' إلى ' + $('#hto', sh).value : '') + (note ? ' · ' + note : ''));
      S.queue.closes.push({ uuid: uuidS, counted_cash: d.total, denoms: d.map, note: note, closed_at: stamp() });
      S.pendingZ = uuidS; S.shift = null; S.orders = []; newOrder();
      save(LS.queue, S.queue); persist(); renderAll(); renderQueue(); closeModal();
      if (handover) {
        save('kj_handover', { from: by, amount: d.total, at: stamp(), ts: Date.now() });
        printHTML('<h3>إيصال تسليم عهدة</h3><div class="kv"><span>من</span><span>' + esc(by) + '</span><span>إلى</span><span>' + esc($('#hto', sh) ? $('#hto', sh).value || '—' : '—') + '</span><span>الوقت</span><span>' + stamp() + '</span>' +
          Object.keys(d.map).map(function (k) { return '<span>' + k + ' × ' + d.map[k] + '</span><span>' + money(Math.round(+k * 100) * d.map[k], false) + '</span>'; }).join('') +
          '<span class="h">الإجمالي</span><span class="h">' + money(d.total) + '</span></div><br><div class="kv"><span>توقيع المسلِّم</span><span>__________</span><span>توقيع المستلم</span><span>__________</span></div>');
      }
      if (!S.online) toast('الوردية اتقفلت، التقرير هيطبع أول ما يرجع النت');
      sync().then(function () {
        if (handover) { toast('اتسلمت العهدة. الكاشير اللي بعدك يدخل بحسابه', 'ok'); setTimeout(function () { if (!queueCount()) location.href = '../admin/logout.php'; }, 2500); }
        else if (!S.shift) openShiftModal();
      });
    };
  }
  function showZ(z) {
    var m = Object.assign({}, S.boot.settings.pay_methods || {}, S.boot.settings.pay_extra || {});
    var rows = Object.keys(z.by_method || {}).map(function (k) { return '<span>' + esc(m[k] || k) + ' (' + z.by_method[k].count + ')</span><span>' + money(z.by_method[k].amount) + '</span>'; }).join('');
    var exp = z.x ? z.expected_now : z.expected_cash;
    var html = (z.x ? '<span class="h">تقرير X</span><span>الوردية لسه مفتوحة · ' + stamp().slice(11, 16) + '</span>' : '') + '<span class="h">الوردية</span><span>' + esc(z.user_name) + '</span><span>من</span><span>' + esc(z.opened_at) + '</span><span>إلى</span><span>' + esc(z.closed_at || '') + '</span>' +
      '<span class="h">المبيعات</span><span class="h">' + money(z.sales_total) + '</span><span>عدد الفواتير</span><span>' + z.sales_count + '</span><span>المرتجعات</span><span>' + money(z.refunds_total) + '</span><span>الخصومات</span><span>' + money(z.discounts) + '</span><span>طلبات لاغية</span><span>' + z.void_count + '</span>' +
      rows + '<span>نقدية البداية</span><span>' + money(z.opening_cash) + '</span><span>إيداع / سحب</span><span>' + money(z.cash_in) + ' / ' + money(z.cash_out) + '</span>' +
      (z.expenses ? '<span>مصروفات من الدرج</span><span>' + money(z.expenses) + '</span>' : '') + (z.drops ? '<span>توريد للخزنة</span><span>' + money(z.drops) + '</span>' : '') +
      (z.refunds_cash ? '<span>مرتجعات نقدية</span><span>' + money(z.refunds_cash) + '</span>' : '') + (z.nosale ? '<span>فتح الدرج بدون بيع</span><span>' + z.nosale + ' مرة</span>' : '') + (z.approvals ? '<span>موافقات مدير</span><span>' + z.approvals + '</span>' : '') +
      (z.blind ? (z.x ? '' : '<span class="h">الكاش الفعلي</span><span class="h">' + money(z.counted_cash) + '</span><span>المراجعة</span><span>عند المدير</span>') :
        '<span class="h">الكاش المفروض</span><span class="h">' + money(exp) + '</span>' + (z.x ? '' : '<span class="h">الكاش الفعلي</span><span class="h">' + money(z.counted_cash) + '</span>' +
        '<span class="h">الفرق</span><span class="h" style="color:' + (z.diff < 0 ? 'var(--danger)' : 'var(--olive)') + '">' + money(z.diff) + '</span>'));
    modal('<h2>' + (z.x ? 'تقرير X' : 'تقرير تقفيل الوردية') + '</h2><div class="kv">' + html + '</div><div class="actions"><button class="btn ghost" data-close>تمام</button><button class="btn primary" id="zp">طباعة</button></div>');
    $('#zp').onclick = function () { printHTML('<h3>' + (z.x ? 'تقرير X' : 'تقرير وردية') + '</h3><div class="kv">' + html + '</div>'); };
    if (!z.x) setTimeout(function () { printHTML('<h3>تقرير وردية</h3><div class="kv">' + html + '</div>'); }, 300);
  }

  /* ---------------- orders history & refunds ---------------- */
  function ordersModal() {
    var sh = modal('<h2>الفواتير</h2><p class="sub">آخر فواتير الجهاز والسيرفر. المرتجع محتاج نت.</p><input id="of" placeholder="ابحث برقم الفاتورة أو الموبايل"><div class="list" id="olist" style="margin-top:12px"><div class="sub">بنحمّل…</div></div>', true);
    var data = S.hist.map(function (h) { return { local: true, uuid: h.uuid, code: h.code, status: 'paid', total: h.totals.total, created_at: h.created_at, customer_phone: h.customer && h.customer.phone, view: h }; });
    function paint() {
      var f = ($('#of', sh).value || '').trim();
      var rows = data.filter(function (r) { return !f || (r.code + ' ' + (r.customer_phone || '')).indexOf(f) >= 0; });
      $('#olist', sh).innerHTML = rows.length ? rows.slice(0, 80).map(function (r, i) {
        var pending = S.queue.orders.some(function (q) { return q.uuid === r.uuid; });
        return '<div class="ord"><b>' + esc(r.code) + '</b><span>' + esc((r.created_at || '').slice(11, 16)) + (r.customer_phone ? ' · ' + esc(r.customer_phone) : '') + (pending ? ' · <em>لسه ما اتزامنتش</em>' : '') + '</span>' +
          '<span class="st ' + r.status + '">' + statusAr(r.status) + '</span><span class="acts"><b>' + money(r.total) + '</b>' +
          '<button data-rp="' + i + '">طباعة</button>' + (r.status === 'paid' && r.id ? '<button data-rf="' + i + '">مرتجع</button>' : '') + '</span></div>';
      }).join('') : '<div class="sub">مفيش فواتير</div>';
      sh._rows = rows;
    }
    $('#of', sh).addEventListener('input', paint);
    sh.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b || !sh._rows) return;
      if (b.dataset.rp != null) { var r = sh._rows[+b.dataset.rp]; guard('reprint', { ask: false, title: 'إعادة طباعة ' + r.code, ref: r.code }, function () { var v = Object.assign({}, r.view || serverView(r), { copy: true }); printReceipt(v); }); }
      if (b.dataset.rf != null) refundModal(sh._rows[+b.dataset.rf]);
    });
    paint();
    if (S.online) api('orders').then(function (r) {
      if (!r.ok) return;
      var known = {};
      r.orders.forEach(function (o) { known[o.uuid] = 1; });
      data = r.orders.map(function (o) { return Object.assign(o, { total: +o.total || +o.subtotal }); }).concat(data.filter(function (d) { return !known[d.uuid]; }));
      data.sort(function (a, b) { return a.created_at < b.created_at ? 1 : -1; });
      paint();
    }).catch(function () { });
  }
  function statusAr(s) { return { paid: 'مدفوعة', void: 'لاغية', refunded: 'مرتجعة', refund: 'مرتجع', pending: 'جديد', accepted: 'بيتحضّر', ready: 'جاهز', out: 'مع المندوب', cancelled: 'ملغي' }[s] || s; }
  function serverView(o) {
    return { uuid: o.uuid, code: o.code, created_at: o.created_at, cashier: o.cashier, customer: { phone: o.customer_phone, name: o.customer_name }, note: '',
      lines: (o.lines || []).map(function (l) { return { name: l.name, unit: l.unit, qty: +l.qty, price: +l.price, discount: +l.discount, note: l.note || '' }; }),
      totals: { gross: +o.subtotal + 0, lineDisc: 0, sub: +o.subtotal, disc: +o.discount, total: +o.total }, payments: [{ method: o.pay_method || 'cash', amount: +o.paid }], change: +o.change_due, copy: true };
  }
  /* ---------------- scale weighs (Rongta link): each printed weigh pops up here ---------------- */
  var lastWeighN = -1, weighBusy = false;
  function pollWeighs() {
    if (weighBusy || (!S.online && !navigator.onLine)) return;
    weighBusy = true;
    api('weighs').then(gotWeighs).catch(function () { }).then(function () { weighBusy = false; });
  }
  function gotWeighs(r) {
    if (!r || !r.ok) return;
    S.weighs = r.weighs || [];
    var n = r.new || 0, b = $('#weighBubble');
    b.classList.toggle('has', n > 0); $('#weighN').textContent = n;
    var lk = r.link || {};
    b.classList.toggle('link-ok', !!lk.ok); b.classList.toggle('link-off', !lk.ok);
    b.title = lk.ok ? 'الميزان مربوط' : (lk.live ? 'البرنامج شغال بس الميزان مش راد: ' + (lk.msg || '') : 'برنامج الميزان مش شغال على جهاز الكاشير');
    if (lastWeighN >= 0 && n > lastWeighN) { chime(); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); }
    lastWeighN = n;
    if (S.weighOpen) paintWeighs();
  }
  function weighAct(act, ids) {
    return api('weighs', { act: act, ids: ids, device: S.boot.device }).then(function (r) { gotWeighs(r); return r; });
  }
  function releaseWeighs(lines) {
    var ids = (lines || []).filter(function (l) { return l.weigh; }).map(function (l) { return l.weigh; });
    if (ids.length) weighAct('release', ids).catch(function () { });
  }
  function weighTime(t) { return t ? String(t).slice(11, 16) : ''; }
  function weighModal() {
    if (!S.shift) { openShiftModal(); return; }
    S.weighOpen = true; S.weighSel = null; S.weighTo = 'cur';
    var sh = modal('<h2>وزنات الميزان</h2><p class="sub">كل وزنة بتنطبع على الميزان بتوصل هنا لحالها. علّم اللي بدك إياه وضيفه على أي فاتورة مفتوحة أو افتح فاتورة جديدة.</p><div id="wgBody"><div class="sub">بنحمّل…</div></div>', true);
    var obs = new MutationObserver(function () { if ($('#modal').hidden || !document.getElementById('wgBody')) { S.weighOpen = false; obs.disconnect(); } });
    obs.observe($('#modal'), { attributes: true, childList: true, subtree: true });
    sh.addEventListener('change', function (e) {
      var c = e.target.closest('input[data-wid]'); if (c) { var id = +c.dataset.wid; if (c.checked) S.weighSel[id] = 1; else delete S.weighSel[id]; paintWeighFoot(); }
      if (e.target.id === 'wgAll') { (S.weighs || []).forEach(function (w) { if (w.status === 'new') { if (e.target.checked) S.weighSel[w.id] = 1; else delete S.weighSel[w.id]; } }); paintWeighs(); }
    });
    sh.addEventListener('click', function (e) {
      var t = e.target.closest('[data-to]'); if (t) { S.weighTo = t.dataset.to; paintWeighs(); return; }
      var rl = e.target.closest('[data-wrel]'); if (rl) { weighAct('release', [+rl.dataset.wrel]).catch(function () { toast('مفيش نت', 'err'); }); return; }
      if (e.target.id === 'wgAdd') takeWeighs();
      if (e.target.id === 'wgDrop') {
        var ids = selWeighs().map(function (w) { return w.id; }); if (!ids.length) return;
        weighAct('dismiss', ids).then(function () { S.weighSel = {}; paintWeighs(); toast('اتشالت من القائمة'); }).catch(function () { toast('مفيش نت', 'err'); });
      }
    });
    if (S.weighs) paintWeighs();
    pollWeighs();
  }
  function selWeighs() { return (S.weighs || []).filter(function (w) { return w.status === 'new' && S.weighSel[w.id]; }); }
  function paintWeighs() {
    var box = document.getElementById('wgBody'); if (!box) return;
    var ws = S.weighs || [], fresh = ws.filter(function (w) { return w.status === 'new'; }), taken = ws.filter(function (w) { return w.status === 'taken'; });
    if (S.weighSel === null) { S.weighSel = {}; fresh.forEach(function (w) { S.weighSel[w.id] = 1; }); }
    Object.keys(S.weighSel).forEach(function (k) { if (!fresh.some(function (w) { return w.id === +k; })) delete S.weighSel[k]; });
    var row = function (w, isNew) {
      return '<div class="wg-row' + (isNew ? '' : ' off') + '">' + (isNew ? '<input type="checkbox" data-wid="' + w.id + '"' + (S.weighSel[w.id] ? ' checked' : '') + '>' : '<span class="wg-dot"></span>') +
        '<b>' + esc(w.name || ('PLU ' + w.plu)) + '</b><span class="wg-g">' + qtyFmt(w.grams / 1000, 'kg') + '</span><span class="wg-t">' + money(w.total) + '</span><span class="wg-at">' + weighTime(w.weighed_at) + '</span>' +
        (isNew ? '' : '<span class="wg-by">انضافت' + (w.taken_by ? ' على ' + esc(w.taken_by) : '') + '</span><button class="chip" data-wrel="' + w.id + '">رجّعها</button>') + '</div>';
    };
    var tabs = S.orders.map(function (o, i) {
      var nm = o.customer && o.customer.name ? o.customer.name : 'طلب ' + (i + 1);
      return '<button class="chip' + (S.weighTo === String(i) || (S.weighTo === 'cur' && i === S.cur) ? ' on' : '') + '" data-to="' + i + '">' + esc(nm) + (o.lines.length ? ' (' + o.lines.length + ')' : '') + (i === S.cur ? ' · الحالية' : '') + '</button>';
    }).join('') + '<button class="chip' + (S.weighTo === 'new' ? ' on' : '') + '" data-to="new">+ فاتورة جديدة</button>';
    box.innerHTML = (fresh.length
      ? '<label class="chk wg-all"><input type="checkbox" id="wgAll"' + (fresh.every(function (w) { return S.weighSel[w.id]; }) ? ' checked' : '') + '> الكل (' + fresh.length + ')</label><div class="wg-list">' + fresh.map(function (w) { return row(w, true); }).join('') + '</div>' +
        '<label>ضيفهم على</label><div class="chips">' + tabs + '</div>' +
        '<div class="actions"><button class="btn ghost" id="wgDrop">شيل المحدد</button><button class="btn primary" id="wgAdd"></button></div>'
      : '<div class="empty-w">مفيش وزنات جديدة. أول ما تطبع وزنة على الميزان بتظهر هنا.</div>') +
      (taken.length ? '<h3>انضافت آخر ساعة</h3><div class="wg-list">' + taken.map(function (w) { return row(w, false); }).join('') + '</div>' : '');
    paintWeighFoot();
  }
  function paintWeighFoot() {
    var b = document.getElementById('wgAdd'); if (!b) return;
    var sel = selWeighs(), tot = sel.reduce(function (a, w) { return a + weighPrice(w).total; }, 0);
    b.disabled = !sel.length; b.textContent = sel.length ? 'أضف ' + sel.length + ' · ' + money(tot) : 'اختار وزنة';
  }
  function weighPrice(w) {
    var p = w.product_id ? prodById(+w.product_id) : null, price = p ? unitPrice(p) : +w.unit_price;
    return { p: p, price: price, qty: w.grams / 1000, total: Math.round(price * w.grams / 1000) };
  }
  function takeWeighs() {
    var sel = selWeighs(); if (!sel.length) return;
    var bad = sel.filter(function (w) { return !w.product_id; });
    if (bad.length) { toast('الصنف ' + (bad[0].name || bad[0].plu) + ' مش مربوط بصنف في السيستم', 'err'); return; }
    var need = sel.map(function (w) { return { pid: +w.product_id, qty: w.grams / 1000 }; });
    var to = S.weighTo;
    if (to === 'new') { leaveEmptyCurrent(); newOrder(); }
    else if (to !== 'cur' && S.orders[+to]) { S.cur = +to; S.sel = -1; }
    checkStock(need, function () {
      var ids = sel.map(function (w) { return w.id; });
      weighAct('take', ids).then(function (r) {
        var o = cur();
        sel.forEach(function (w) {
          var x = weighPrice(w);
          o.lines.push({ pid: +w.product_id, name: x.p ? x.p.name : w.name, unit: 'kg', price: x.price, qty: x.qty, disc: null, note: '', weigh: w.id });
        });
        o.started = true; S.sel = o.lines.length - 1; persist(); closeModal(); renderCart(); flashLine();
        toast('انضاف ' + sel.length + ' وزنة على الفاتورة', 'ok');
      }).catch(function () { toast('محتاج نت عشان ناخد الوزنات', 'err'); });
    });
  }

  /* ---------------- online orders ---------------- */
  var lastPending = -1;
  function pollOnline() {
    if (!S.online && !navigator.onLine) return;
    api('ping').then(function (r) {
      if (!r.ok) return;
      var n = r.pending || 0, b = $('#onlineBadge');
      b.hidden = !n; b.textContent = n;
      if (lastPending >= 0 && n > lastPending) { chime(); toast('طلب جديد من الموقع', 'ok'); }
      lastPending = n;
      if (S.onlineOpen) loadOnline();
    }).catch(function () { });
  }
  function onlineModal() {
    S.onlineOpen = true;
    var sh = modal('<h2>طلبات الموقع</h2><p class="sub">الطلب الجديد بيظهر هنا فورًا مع صوت. اقبله، جهّزه، وسلّمه.</p><div class="list" id="onl"><div class="sub">بنحمّل…</div></div>', true);
    var obs = new MutationObserver(function () { if ($('#modal').hidden || !document.getElementById('onl')) { S.onlineOpen = false; obs.disconnect(); } });
    obs.observe($('#modal'), { attributes: true, childList: true, subtree: true });
    sh.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-oa]'); if (!b) return;
      var id = +b.dataset.id, act = b.dataset.oa, body = { id: id, act: act, shift_uuid: S.shift && S.shift.uuid };
      if (act === 'print') { var o = (S.onlineList || []).filter(function (x) { return +x.id === id; })[0]; if (o) printReceipt(onlineView(o)); return; }
      if (act === 'cancel') { var why = prompt('سبب الإلغاء؟'); if (!why) return; body.reason = why; }
      if (act === 'complete') { var o2 = (S.onlineList || []).filter(function (x) { return +x.id === id; })[0]; body.method = o2 && o2.pay_method ? o2.pay_method : 'cash'; }
      api('online', body).then(function (r) { if (!r.ok) toast(r.error, 'err'); else { S.onlineList = r.orders; paintOnline(); pollOnline(); if (act === 'complete') toast('اتسلم واتسجل في المبيعات', 'ok'); } });
    });
    loadOnline();
  }
  function loadOnline() { api('online').then(function (r) { if (r.ok) { S.onlineList = r.orders; paintOnline(); } }).catch(function () { }); }
  function onlineView(o) {
    return { code: o.code, created_at: o.created_at, cashier: 'طلب موقع', customer: { name: o.customer_name, phone: o.customer_phone }, note: (o.note || '') + (o.address ? ' · العنوان: ' + o.address : ''),
      lines: o.lines.map(function (l) { return { name: l.name, unit: l.unit, qty: +l.qty, price: +l.price, discount: 0 }; }),
      totals: { gross: +o.subtotal, lineDisc: 0, sub: +o.subtotal, disc: +o.discount, total: +o.total, delivery: +o.delivery_fee }, payments: [{ method: o.pay_method || 'cash', amount: +o.total }], change: 0, online: true };
  }
  function paintOnline() {
    var el = document.getElementById('onl'); if (!el) return;
    var pm = S.boot.settings.pay_methods || {};
    var list = S.onlineList || [];
    el.innerHTML = list.length ? list.map(function (o) {
      var next = { pending: ['accept', 'قبول'], accepted: ['ready', 'جاهز'], ready: [o.fulfil === 'delivery' ? 'out' : 'complete', o.fulfil === 'delivery' ? 'خرج مع المندوب' : 'تم التسليم والدفع'], out: ['complete', 'تم التسليم والدفع'] }[o.status];
      return '<div class="ord"><b>' + esc(o.code) + '</b><span>' + esc(o.customer_name || '') + ' · ' + esc(o.customer_phone || '') + ' · ' + (o.fulfil === 'delivery' ? 'توصيل' : 'استلام من المحل') + ' · ' + esc(pm[o.pay_method] || o.pay_method || '') + (o.has_proof ? ' (إيصال مرفوع)' : '') + '</span>' +
        '<span class="st ' + o.status + '">' + statusAr(o.status) + '</span><span class="acts"><b>' + money(+o.total) + '</b><button data-oa="print" data-id="' + o.id + '">طباعة</button>' + (o.wa ? '<a class="wa" target="_blank" rel="noopener" href="' + esc(o.wa) + '" title="ابعت حالة الطلب للزبون على واتساب">واتساب للزبون</a>' : '') +
        (next ? '<button class="go" data-oa="' + next[0] + '" data-id="' + o.id + '">' + next[1] + '</button>' : '') + (['pending', 'accepted', 'ready'].indexOf(o.status) >= 0 ? '<button data-oa="cancel" data-id="' + o.id + '">إلغاء</button>' : '') + '</span>' +
        '<div class="ord-detail">' + o.lines.map(function (l) { return esc(l.name) + ' ' + esc(qtyFmt(+l.qty, l.unit)); }).join(' · ') + (o.address ? '<br>العنوان: ' + esc(o.address) : '') + (o.note ? '<br>ملاحظة: ' + esc(o.note) : '') + '</div></div>';
    }).join('') : '<div class="sub">مفيش طلبات دلوقتي</div>';
  }

  /* ---------------- cashier controls: reasons + manager approval (PIN here or remote from the manager's phone) ---------------- */
  function ctl() { return S.boot.ctl || { reasons: {}, limits: {}, kinds: {} }; }
  /** Mirrors approval_needed() in inc/posctl.php. */
  function needs(kind, amount, pct) {
    var k = (ctl().kinds || {})[kind]; if (!k) return false;
    if (kind === 'discount') return pct > S.boot.user.max_discount && !can('pos.discount') && S.boot.user.role !== 'owner';
    if (!can(k.perm)) return true;
    var lim = ctl().limits || {};
    if (kind === 'refund' && +lim.max_refund > 0 && amount > +lim.max_refund) return true;
    if (kind === 'price' && pct > (+lim.max_price_drop || 0) && S.boot.user.role !== 'owner') return true;
    return false;
  }
  function pinPad(id) {
    return '<div class="big-num gpin"><span id="' + id + '">••••</span></div><div class="pad sm">' + [1, 2, 3, 4, 5, 6, 7, 8, 9, 'C', 0, '⌫'].map(function (k) { return '<button type="button" data-pk="' + k + '">' + k + '</button>'; }).join('') + '</div>';
  }
  /**
   * Ask for a reason and, when the cashier can't do it alone, a manager.
   * info: { title, sub, amount, pct, ref, detail, need (force), reason (preset, skips the list), ask (false = no reason when no approval is needed) }
   * cb({ reason, approval_id, by, max }) runs after the modal closes.
   */
  function guard(kind, info, cb) {
    info = info || {};
    var need = info.need != null ? info.need : needs(kind, info.amount || 0, info.pct || 0);
    if (!need && info.ask === false) { cb({ reason: info.reason || '' }); return; }
    var lst = (ctl().reasons || {})[kind] || [], reason = info.reason || '', other = false, mode = 'pin', pin = '', poll = null, reqId = null;
    var kl = ((ctl().kinds || {})[kind] || {}).label || '';
    var sh = modal('<h2>' + esc(info.title || kl) + '</h2>' + (info.sub ? '<p class="sub">' + info.sub + '</p>' : '') +
      (info.reason ? '<p class="sub">السبب: <b>' + esc(info.reason) + '</b></p>' :
        '<label>السبب</label><div class="chips reasons">' + lst.map(function (r) { return '<button type="button" class="chip" data-rs="' + esc(r) + '">' + esc(r) + '</button>'; }).join('') +
        '<button type="button" class="chip" data-rs="">سبب تاني</button></div><input id="gro" hidden placeholder="اكتب السبب" maxlength="120">') +
      (need ? '<div class="warn-box">العملية دي محتاجة موافقة مدير' + (info.amount ? ' · ' + money(info.amount) : '') + (info.pct ? ' · ' + info.pct + '%' : '') + '</div>' +
        '<div class="seg gseg"><button type="button" data-gm="pin" class="on">رقم المدير السري</button><button type="button" data-gm="remote">من موبايل المدير</button><button type="button" data-gm="user">اسم وكلمة سر</button></div>' +
        '<div data-gp="pin">' + pinPad('gpv') + '</div>' +
        '<div data-gp="user" hidden><div class="row"><div><label>اسم المستخدم</label><input id="gmu" dir="ltr" autocomplete="off"></div><div><label>كلمة السر أو PIN</label><input id="gmp" type="password" autocomplete="off"></div></div></div>' +
        '<div data-gp="remote" hidden><div class="info-box" id="gwait">الطلب هيوصل لموبايل المدير في صفحة «موافقات الكاشير» مع صوت وإشعار.</div></div>' : '') +
      '<div class="actions"><button type="button" class="btn ghost" data-close>رجوع</button><button type="button" class="btn primary" id="gok">' + (need ? 'تأكيد بموافقة المدير' : 'تأكيد') + '</button></div>');
    function stop() { if (poll) { clearInterval(poll); poll = null; } }
    var obs = new MutationObserver(function () { if ($('#modal').hidden || !sh.isConnected) { stop(); if (reqId) api('approval_cancel', { id: reqId }).catch(function () { }); reqId = null; obs.disconnect(); } });
    obs.observe($('#modal'), { attributes: true, childList: true, subtree: true });
    function why() { return info.reason || (other ? ($('#gro', sh).value || '').trim() : reason); }
    function done(r) { reqId = null; stop(); obs.disconnect(); closeModal(); if (r.by && r.by !== S.boot.user.name) toast('وافق ' + r.by, 'ok'); cb({ reason: why(), approval_id: r.id || null, by: r.self ? '' : r.by, max: r.max }); }
    function body(extra) { return Object.assign({ kind: kind, reason: why(), amount: info.amount || 0, pct: info.pct || 0, detail: info.detail || null, order_ref: info.ref || '', device: S.boot.device }, extra); }
    function paintPin() { var e = $('#gpv', sh); if (e) e.textContent = pin ? pin.replace(/./g, '•') : '••••'; }
    sh.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.rs != null) {
        other = b.dataset.rs === ''; reason = b.dataset.rs;
        sh.querySelectorAll('[data-rs]').forEach(function (x) { x.classList.toggle('on', x === b); });
        $('#gro', sh).hidden = !other; if (other) $('#gro', sh).focus();
        if (!need) { /* one tap is enough */ if (!other) go(); }
        return;
      }
      if (b.dataset.gm) {
        mode = b.dataset.gm; stop();
        sh.querySelectorAll('[data-gm]').forEach(function (x) { x.classList.toggle('on', x === b); });
        sh.querySelectorAll('[data-gp]').forEach(function (x) { x.hidden = x.dataset.gp !== mode; });
        $('#gok', sh).textContent = mode === 'remote' ? 'ابعت الطلب للمدير' : 'تأكيد بموافقة المدير';
        return;
      }
      if (b.dataset.pk != null) { var k = b.dataset.pk; if (k === 'C') pin = ''; else if (k === '⌫') pin = pin.slice(0, -1); else if (pin.length < 6) pin += k; paintPin(); if (pin.length === 6) go(); return; }
      if (b.id === 'gok') go();
    });
    // Manager PIN from the PC keyboard too (Latin or Arabic digits), Backspace and Enter — the pad alone didn't take typed digits.
    if (need) {
      sh.tabIndex = -1; setTimeout(function () { if (mode === 'pin' && !(document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName))) sh.focus(); }, 30);
      sh.addEventListener('keydown', function (e) {
        if (mode !== 'pin' || (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName))) return;
        var d = '0123456789'.indexOf(e.key) >= 0 ? e.key : ('٠١٢٣٤٥٦٧٨٩'.indexOf(e.key) >= 0 ? String('٠١٢٣٤٥٦٧٨٩'.indexOf(e.key)) : null);
        if (d !== null) { e.preventDefault(); if (pin.length < 6) { pin += d; paintPin(); if (pin.length === 6) go(); } }
        else if (e.key === 'Backspace') { e.preventDefault(); pin = pin.slice(0, -1); paintPin(); }
        else if (e.key === 'Enter') { e.preventDefault(); go(); }
      });
    }
    function go() {
      if (!why()) { toast('اختار السبب', 'err'); return; }
      if (!need) { done({}); return; }
      if (!S.online && !navigator.onLine) { toast('موافقة المدير محتاجة نت', 'err'); return; }
      if (mode === 'remote') {
        if (reqId) return;
        $('#gok', sh).disabled = true;
        api('approval', body({ mode: 'remote' })).then(function (r) {
          if (!r.ok) { toast(r.error || 'مرفوض', 'err'); $('#gok', sh).disabled = false; return; }
          if (r.status === 'approved') { done(r); return; }
          reqId = r.id; var t0 = Date.now(), ttl = (ctl().remote_timeout || 180) * 1000;
          var paint = function (txt) { var w = $('#gwait', sh); if (w) w.innerHTML = txt; };
          paint('<span class="spin"></span> مستني موافقة المدير… <b id="gcd"></b> <button type="button" class="chip" id="gcancel">إلغاء الطلب</button>');
          poll = setInterval(function () {
            var left = Math.max(0, Math.round((ttl - (Date.now() - t0)) / 1000)), cd = $('#gcd', sh); if (cd) cd.textContent = left + ' ث';
            api('approval_status&id=' + reqId).then(function (x) {
              if (!x.ok || !reqId) return;
              if (x.status === 'approved') done({ id: x.id, by: x.by });
              else if (x.status !== 'pending') { stop(); reqId = null; $('#gok', sh).disabled = false; paint(x.status === 'rejected' ? '<b style="color:var(--danger)">المدير رفض' + (x.note ? ': ' + esc(x.note) : '') + '</b>' : 'الطلب انتهى وقته. ابعته تاني أو استخدم الرقم السري.'); beep(220, 0.3); }
            }).catch(function () { });
          }, 2000);
          sh.addEventListener('click', function (e2) { if (e2.target.id === 'gcancel') { stop(); api('approval_cancel', { id: reqId }).catch(function () { }); reqId = null; $('#gok', sh).disabled = false; paint('اتلغى الطلب.'); } });
        }).catch(function () { toast('مفيش نت', 'err'); $('#gok', sh).disabled = false; });
        return;
      }
      var cred = mode === 'pin' ? { pin: pin } : { mgr_user: $('#gmu', sh).value.trim(), mgr_pass: $('#gmp', sh).value };
      if (mode === 'pin' && pin.length < 4) { toast('اكتب رقم المدير السري', 'err'); return; }
      api('approval', body(Object.assign({ mode: 'device' }, cred))).then(function (r) {
        if (r.ok && r.status === 'approved') done(r); else { toast(r.error || 'مرفوض', 'err'); pin = ''; paintPin(); beep(220, 0.25); }
      }).catch(function () { toast('مفيش نت', 'err'); });
    }
  }

  /* ---------------- user switch / lock (PIN), X report, cash drop ---------------- */
  function sha(s) {
    try { return crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)).then(function (b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return (x + 256).toString(16).slice(1); }).join(''); }); }
    catch (e) { return Promise.resolve(''); }
  }
  function lockScreen(switching) {
    var pin = '';
    var sh = modal('<h2>' + (switching ? 'تبديل المستخدم' : 'الشاشة مقفولة') + '</h2><p class="sub">' + (switching ? 'الكاشير اللي هيستلم يكتب رقمه السري. الوردية والدرج زي ما هم، والفواتير الجاية باسمه.' : 'مقفولة باسم ' + esc(S.boot.user.name) + '. اكتب رقمك السري للفتح، أو رقم كاشير تاني للتبديل.') + '</p>' +
      pinPad('lpv') + '<div class="actions">' + (switching ? '<button type="button" class="btn ghost" data-close>رجوع</button>' : '') + '<button type="button" class="btn primary" id="lok">' + (switching ? 'تبديل' : 'فتح') + '</button></div>');
    if (!switching) { sh.querySelector('.x').remove(); $('#modal').dataset.lock = '1'; }
    function paint() { $('#lpv', sh).textContent = pin ? pin.replace(/./g, '•') : '••••'; }
    function unlock() { delete $('#modal').dataset.lock; closeModal(); }
    function go() {
      if (pin.length < 4) return;
      var p = pin;
      if (!S.online && !navigator.onLine) {
        sha(p + ':' + S.boot.user.id).then(function (h) { var saved = load('kj_pinh', {}); if (h && saved[S.boot.user.id] === h) { unlock(); toast('أهلاً ' + S.boot.user.name, 'ok'); } else { toast('مفيش نت: الفتح بالرقم السري لنفس الكاشير بس', 'err'); pin = ''; paint(); } });
        return;
      }
      if (queueCount() && !switching) { /* unlocking as the same user is fine with a queue */ }
      api('switch', { pin: p, device: S.boot.device }).then(function (r) {
        if (!r.ok) { toast(r.error, 'err'); pin = ''; paint(); beep(220, 0.25); return; }
        sha(p + ':' + r.id).then(function (h) { if (h) { var s2 = load('kj_pinh', {}); s2[r.id] = h; save('kj_pinh', s2); } });
        if (r.same) { unlock(); toast('أهلاً ' + r.name, 'ok'); return; }
        window.KJ_CSRF = r.csrf;
        api('boot').then(function (b) { if (!b.ok) throw new Error(b.error); window.KJ_CSRF = b.csrf; S.boot = b; save(LS.boot, b); unlock(); $('#who').textContent = b.user.name;
          document.querySelectorAll('[data-perm]').forEach(function (el) { el.hidden = !can(el.dataset.perm); }); renderAll(); toast('الكاشير دلوقتي ' + b.user.name, 'ok'); })
          .catch(function () { location.reload(); });
      }).catch(function () { toast('مفيش نت', 'err'); });
    }
    sh.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.pk != null) { var k = b.dataset.pk; if (k === 'C') pin = ''; else if (k === '⌫') pin = pin.slice(0, -1); else if (pin.length < 6) pin += k; paint(); return; }
      if (b.id === 'lok') go();
    });
    sh.addEventListener('keydown', function (e) { if (/^\d$/.test(e.key) && pin.length < 6) { pin += e.key; paint(); } else if (e.key === 'Backspace') { pin = pin.slice(0, -1); paint(); } else if (e.key === 'Enter') go(); });
    sh.tabIndex = -1; sh.focus();
  }
  function switchUser() {
    if (queueCount()) { sync(); if (queueCount()) { toast('استنى لما الفواتير تتزامن (' + queueCount() + ') قبل التبديل', 'err'); return; } }
    if (S.orders.some(function (o) { return o.lines.length; })) toast('الطلبات المفتوحة هتفضل زي ما هي للكاشير الجديد');
    lockScreen(true);
  }
  function xReport() {
    if (!S.shift) return;
    if (!S.online && !navigator.onLine) { toast('تقرير X محتاج نت', 'err'); return; }
    sync().then(function () { return api('xreport&uuid=' + S.shift.uuid); }).then(function (r) { if (r && r.ok) showZ(r.summary); else toast((r && r.error) || 'الوردية لسه ما اتزامنتش', 'err'); }).catch(function () { toast('مفيش نت', 'err'); });
  }

  /* ---------------- price change on a line ---------------- */
  function priceModal(idx) {
    var o = cur(), l = o.lines[idx]; if (!l) return;
    var p = l.pid ? prodById(l.pid) : null, base = l.orig || (p ? unitPrice(p) : l.price);
    var sh = modal('<h2>سعر ' + esc(l.name) + '</h2><p class="sub">السعر الأصلي ' + money(base) + (l.unit === 'kg' ? ' للكيلو' : '') + '</p><label>السعر الجديد (ج.م' + (l.unit === 'kg' ? ' للكيلو' : '') + ')</label><input id="npv" inputmode="decimal" autofocus value="' + (l.price / 100) + '"><div class="sub" id="npd"></div>' +
      '<div class="actions"><button class="btn ghost" data-close>رجوع</button><button class="btn primary" id="npok">تغيير السعر</button></div>');
    function val() { return Math.round((parseFloat(($('#npv', sh).value || '0').replace(',', '.')) || 0) * 100); }
    function drop() { var v = val(); return base > 0 ? Math.max(0, Math.round((base - v) * 1000 / base) / 10) : 0; }
    sh.addEventListener('input', function () { var d = drop(); $('#npd', sh).textContent = d > 0 ? 'تخفيض ' + d + '%' : (val() > base ? 'زيادة عن السعر الأصلي' : ''); });
    $('#npok', sh).onclick = function () {
      var v = val(); if (v <= 0) { toast('اكتب السعر', 'err'); return; }
      if (v === l.price) { closeModal(); return; }
      var d = drop();
      guard('price', { title: 'تغيير سعر ' + l.name, sub: money(base) + ' ← ' + money(v), pct: d, amount: Math.round(Math.max(0, base - v) * l.qty), detail: { lines: [l.name + ': ' + money(base, false) + ' ← ' + money(v, false)] } }, function (g) {
        if (!l.orig) l.orig = base;
        l.price = v; l.note = ((l.note || '').replace(/ ?\(سعر معدّل[^)]*\)/, '') + ' (سعر معدّل: ' + g.reason + (g.by ? ' · ' + g.by : '') + ')').trim();
        if (g.approval_id) o.approvals = (o.approvals || []).concat(g.approval_id);
        persist(); renderCart();
      });
    };
  }

  /* ---------------- returns: partial, exchange (credit note), without receipt ---------------- */
  function refundModal(r) {
    if (!S.online && !navigator.onLine) { toast('المرتجع محتاج نت', 'err'); return; }
    api('order_lines&id=' + r.id).then(function (x) {
      if (!x.ok) { toast(x.error, 'err'); return; }
      if (x.order.status !== 'paid') { toast('الفاتورة دي اترجعت بالكامل', 'err'); return; }
      returnForm(x.order, x.lines.filter(function (l) { return +l.left > 0; }));
    }).catch(function () { toast('مفيش نت', 'err'); });
  }
  function returnByCode() {
    var sh = modal('<h2>مرتجع فاتورة</h2><p class="sub">امسح الباركود اللي على الإيصال أو اكتب رقم الفاتورة.</p><input id="rcq" autofocus placeholder="K1-0042">' +
      '<div class="actions"><button class="btn ghost" id="rnr">مرتجع بدون فاتورة</button><button class="btn primary" id="rcok">بحث</button></div>');
    function go() { var c = ($('#rcq', sh).value || '').trim(); if (!c) return; api('find_order&code=' + encodeURIComponent(c)).then(function (x) { if (!x.ok) { toast(x.error, 'err'); return; } refundModal({ id: x.id }); }).catch(function () { toast('مفيش نت', 'err'); }); }
    $('#rcq', sh).addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); });
    $('#rcok', sh).onclick = go;
    $('#rnr', sh).onclick = function () { noReceiptReturn(); };
  }
  /** Return without receipt: the items are scanned into the current cart first, then returned from it. */
  function noReceiptReturn() {
    var o = cur();
    if (!o.lines.length) { closeModal(); toast('امسح أو اختار الأصناف المرتجعة في السلة الأول، وبعدين «مرتجع بدون فاتورة» من القائمة', 'err'); return; }
    returnForm(null, o.lines.filter(function (l) { return l.pid; }).map(function (l, i) { return { id: 'c' + i, product_id: l.pid, name: l.name, unit: l.unit, qty: l.qty, left: l.qty, price: l.price, net: Math.round(l.price * l.qty) }; }));
  }
  function noReceiptReturnAsk() {
    var sh = modal('<h2>مرتجع</h2><p class="sub">في أصناف في السلة. ترجّعها كمرتجع بدون فاتورة، ولا تدوّر على فاتورة؟</p><div class="actions"><button class="btn ghost" id="rbc">مرتجع فاتورة</button><button class="btn primary" id="rnr2">رجّع أصناف السلة</button></div>');
    $('#rbc', sh).onclick = returnByCode; $('#rnr2', sh).onclick = noReceiptReturn;
  }
  function returnForm(ord, lines) {
    var pm = S.boot.settings.pay_methods || {}, rs = (ctl().reasons || {})[ord ? 'refund' : 'refund_noreceipt'] || [];
    var q = {}, act = {}, reason = '', method = ord ? 'same' : 'cash';
    lines.forEach(function (l) { q[l.id] = 0; act[l.id] = 'restock'; });
    var sh = modal('<h2>' + (ord ? 'مرتجع فاتورة ' + esc(ord.code) : 'مرتجع بدون فاتورة') + '</h2>' +
      (ord ? '<p class="sub">' + esc((ord.created_at || '').slice(0, 16)) + (ord.customer ? ' · ' + esc(ord.customer) : '') + ' · إجمالي ' + money(ord.total) + (ord.old ? ' · <b style="color:var(--danger)">أقدم من ' + ctl().refund_days + ' يوم</b>' : '') + '</p>' : '<p class="sub">بسعر البيع الحالي. محتاج موافقة مدير لو مش من صلاحيتك.</p>') +
      '<div class="rt-list">' + lines.map(function (l) {
        var step = l.unit === 'pc' ? 1 : 0.05;
        return '<div class="rt-row" data-rl="' + l.id + '"><b>' + esc(l.name) + '</b><span class="muted">' + esc(qtyFmt(+l.left, l.unit)) + ' متاح</span>' +
          '<span class="rt-q"><button type="button" data-qm="' + l.id + '">−</button><input data-qi="' + l.id + '" inputmode="decimal" value="0" data-step="' + step + '"><button type="button" data-qp="' + l.id + '">+</button><button type="button" class="chip" data-qa="' + l.id + '">الكل</button></span>' +
          '<span class="seg rt-a"><button type="button" data-ac="restock" data-id="' + l.id + '" class="on">للمخزون</button><button type="button" data-ac="waste" data-id="' + l.id + '">تالف</button></span></div>';
      }).join('') + '</div><div class="chips fx"><button type="button" class="chip" id="rtall">رجّع الفاتورة كلها</button></div>' +
      '<label>السبب</label><div class="chips fx">' + rs.map(function (x) { return '<button type="button" class="chip" data-rr="' + esc(x) + '">' + esc(x) + '</button>'; }).join('') + '<button type="button" class="chip" data-rr="">سبب تاني</button></div><input id="rro" hidden maxlength="120" placeholder="اكتب السبب">' +
      '<label>رد الفلوس</label><div class="chips fx">' + (ord ? '<button type="button" class="chip on" data-mt="same">نفس طريقة الدفع</button>' : '') + Object.keys(pm).map(function (k) { return '<button type="button" class="chip' + (!ord && k === 'cash' ? ' on' : '') + '" data-mt="' + k + '">' + esc(pm[k]) + '</button>'; }).join('') +
      '<button type="button" class="chip" data-mt="credit_note">رصيد للعميل (إشعار مرتجع)</button><button type="button" class="chip" data-mt="exchange">استبدال بصنف تاني</button></div>' +
      '<div class="remain"><span>المبلغ المرتجع تقريباً</span><span id="rtt">0</span></div>' +
      '<div class="actions"><button type="button" class="btn ghost" data-close>رجوع</button><button type="button" class="btn primary" id="rtok">تأكيد المرتجع</button></div>', true);
    function find(id) { for (var i = 0; i < lines.length; i++) if (String(lines[i].id) === String(id)) return lines[i]; }
    function setQ(id, v) { var l = find(id); v = Math.max(0, Math.min(+l.left, Math.round(v * 1000) / 1000)); if (l.unit === 'pc') v = Math.floor(v); q[id] = v; var i = sh.querySelector('[data-qi="' + id + '"]'); if (i && document.activeElement !== i) i.value = v; paint(); }
    function est() { return lines.reduce(function (a, l) { return a + (+l.qty ? Math.round(l.net * q[l.id] / +l.qty) : 0); }, 0); }
    function paint() { $('#rtt', sh).textContent = money(est()); }
    sh.addEventListener('input', function (e) { var id = e.target.dataset.qi; if (id != null) setQ(id, parseFloat(e.target.value.replace(',', '.')) || 0); });
    sh.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.qm != null) { var l = find(b.dataset.qm); setQ(b.dataset.qm, q[b.dataset.qm] - (l.unit === 'pc' ? 1 : 0.05)); }
      if (b.dataset.qp != null) { var l2 = find(b.dataset.qp); setQ(b.dataset.qp, q[b.dataset.qp] + (l2.unit === 'pc' ? 1 : 0.05)); }
      if (b.dataset.qa != null) setQ(b.dataset.qa, +find(b.dataset.qa).left);
      if (b.id === 'rtall') lines.forEach(function (l) { setQ(l.id, +l.left); });
      if (b.dataset.ac) { act[b.dataset.id] = b.dataset.ac; b.parentNode.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); }); }
      if (b.dataset.rr != null) { reason = b.dataset.rr; sh.querySelectorAll('[data-rr]').forEach(function (x) { x.classList.toggle('on', x === b); }); $('#rro', sh).hidden = reason !== ''; if (reason === '') $('#rro', sh).focus(); }
      if (b.dataset.mt) { method = b.dataset.mt; sh.querySelectorAll('[data-mt]').forEach(function (x) { x.classList.toggle('on', x === b); }); }
      if (b.id === 'rtok') submit();
    });
    function submit(apId) {
      var why = reason || ($('#rro', sh) ? ($('#rro', sh).value || '').trim() : '');
      if (!why) { toast('اختار السبب', 'err'); return; }
      var items = lines.filter(function (l) { return q[l.id] > 0; }).map(function (l) { return ord ? { line_id: l.id, qty: q[l.id], action: act[l.id] } : { pid: l.product_id, qty: q[l.id], price: l.price, action: act[l.id] }; });
      if (!items.length) { toast('حدد الكميات المرتجعة', 'err'); return; }
      var exch = method === 'exchange';
      var body = { id: ord ? ord.id : 0, items: items, method: exch ? 'credit_note' : method, reason: why, shift_uuid: S.shift && S.shift.uuid, approval_id: apId || null };
      $('#rtok', sh).disabled = true;
      api('refund', body).then(function (x) {
        if (x.need_approval) {
          var keep = sh;
          guard(x.kind, { title: x.kind === 'refund' ? 'موافقة على مرتجع' : 'موافقة على مرتجع بدون فاتورة', amount: x.amount, need: true, reason: why, ref: ord ? ord.code : '', detail: { lines: lines.filter(function (l) { return q[l.id] > 0; }).map(function (l) { return l.name + ' ' + qtyFmt(q[l.id], l.unit); }) }, sub: x.error }, function (g) {
            api('refund', Object.assign(body, { approval_id: g.approval_id })).then(finish).catch(function () { toast('مفيش نت', 'err'); });
          });
          return;
        }
        finish(x);
      }).catch(function () { toast('مفيش نت', 'err'); }).then(function () { var b = $('#rtok', sh); if (b) b.disabled = false; });
      function finish(x) {
        if (!x.ok) { toast(x.error, 'err'); return; }
        closeModal();
        if (!ord) { var o = cur(); o.lines = []; o.started = false; persist(); renderCart(); }
        var mt = x.method === 'credit_note' ? 'إشعار مرتجع' : (pm[x.method] || x.method);
        printHTML('<h3>' + (ord ? 'مستند مرتجع' : 'مرتجع بدون فاتورة') + '</h3><div class="kv"><span>رقم</span><span>' + esc(x.code) + '</span>' + (ord ? '<span>الفاتورة</span><span>' + esc(ord.code) + '</span>' : '') +
          x.lines.map(function (l) { return '<span>' + esc(l.name) + ' ' + esc(qtyFmt(+l.qty, l.unit)) + (l.note === 'تالف' ? ' (تالف)' : '') + '</span><span>' + money(l.total, false) + '</span>'; }).join('') +
          '<span class="h">الإجمالي</span><span class="h">' + money(x.total) + '</span><span>الرد</span><span>' + esc(mt) + '</span><span>السبب</span><span>' + esc(why) + '</span><span>الكاشير</span><span>' + esc(S.boot.user.name) + '</span><span>الوقت</span><span>' + stamp() + '</span></div>' +
          (x.credit_note ? '<br><div style="text-align:center;border:1px dashed #000;padding:8px"><div>رصيد للعميل</div><div style="font-size:20px;font-weight:700;letter-spacing:2px">' + esc(x.credit_note.code) + '</div><div>' + money(x.credit_note.amount) + ' · صالح 90 يوم</div></div>' : ''));
        if (x.credit_note && exch) {
          S.voucher = { code: x.credit_note.code, left: x.credit_note.amount };
          leaveEmptyCurrent(); newOrder(); renderCart();
          toast('اتعمل المرتجع. ضيف الأصناف البديلة، والرصيد ' + money(x.credit_note.amount) + ' هيتخصم في الدفع', 'ok');
        } else toast('اتعمل المرتجع ' + x.code + (x.credit_note ? ' · رصيد ' + x.credit_note.code : ''), 'ok');
      }
    }
    paint();
  }

  /* ---------------- menu ---------------- */
  function menuModal() {
    var sh = modal('<h2>القائمة</h2><div class="menu-list">' +
      (S.shift ? (can('pos.drawer') ? '<button data-m="nosale">فتح الدرج <kbd>F8</kbd></button><button data-m="in">إيداع نقدية في الدرج</button>' : '') + '<button data-m="out">سحب نقدية أو سلفة موظف</button>' + (can('pos.drawer') ? '<button data-m="drop">توريد للخزنة</button>' : '') + '<button data-m="expense">مصروف من الدرج</button>' : '') +
      (S.shift ? '<button data-m="ret">مرتجع (فاتورة أو بدون فاتورة)</button><button data-m="x">تقرير X (الوردية مستمرة)</button>' : '') +
      '<button data-m="switch">تبديل المستخدم</button><button data-m="lock">قفل الشاشة <kbd>F10</kbd></button>' +
      (S.shift ? '<button data-m="handover">تسليم العهدة لكاشير تاني</button><button data-m="close">تقفيل الوردية</button>' : '<button data-m="open">فتح وردية</button>') +
      '<button data-m="clock">بصمة حضور وانصراف</button>' +
      '<button data-m="rw">مقاس الإيصال: ' + ({ '58': '58 مم', '80': '80 مم', a4: 'A4' }[load('kj_rw', '') || S.boot.settings.receipt_width] || '80 مم') + '</button>' +
      '<a href="../scale/" target="_blank">محطة الميزان</a>' +
      '<button data-m="scale">' + (S.scale.port ? 'الميزان متوصل ✓' : 'توصيل الميزان') + '</button>' +
      '<button data-m="refresh">تحديث الأصناف والأسعار</button>' +
      '<button data-m="theme">الوضع النهاري / الليلي</button>' +
      '<button data-m="lang" data-no-tr>' + (window.kjIsEn ? 'عربي' : 'English') + '</button>' +
      ((S.boot.settings.warehouses || []).length > 1 ? '<button data-m="wh">البيع من: ' + esc(((S.boot.settings.warehouses || []).filter(function (x) { return x.id === curWh(); })[0] || {}).name || '') + '</button>' : '') +
      '<button data-m="display">فتح شاشة الزبون (شاشة تانية)</button>' +
      '<button data-m="test">طباعة إيصال تجربة</button>' +
      ((can('reports.view') || can('products.edit') || can('stock.manage')) ? '<a href="../admin/">لوحة الإدارة</a>' : '') +
      '<a href="../admin/logout.php" id="lo">تسجيل خروج</a></div>');
    sh.addEventListener('click', function (e) {
      var b = e.target.closest('[data-m]'); if (!b) { if (e.target.id === 'lo' && queueCount()) { if (!confirm('في ' + queueCount() + ' عملية لسه ما اتزامنتش. هتتبعت أول ما تدخل تاني على نفس الجهاز. تكمل؟')) e.preventDefault(); } return; }
      var m = b.dataset.m;
      if (m === 'in' || m === 'out' || m === 'expense' || m === 'drop') cashModal(m);
      if (m === 'ret') { if (cur().lines.length) { noReceiptReturnAsk(); } else returnByCode(); }
      if (m === 'x') { closeModal(); xReport(); }
      if (m === 'switch') switchUser();
      if (m === 'lock') lockScreen(false);
      if (m === 'nosale') nosaleModal();
      if (m === 'clock') clockModal();
      if (m === 'handover') closeShiftModal(true);
      if (m === 'rw') { var order = ['58', '80', 'a4'], c0 = load('kj_rw', '') || S.boot.settings.receipt_width || '80'; save('kj_rw', order[(order.indexOf(c0) + 1) % 3]); menuModal(); return; }
      if (m === 'wh') { var ws = S.boot.settings.warehouses, i = ws.map(function (x) { return x.id; }).indexOf(curWh()); save('kj_wh', ws[(i + 1) % ws.length].id); closeModal();
        api('boot').then(function (b2) { if (b2.ok) { S.boot = b2; save(LS.boot, b2); renderAll(); renderWh(); toast('البيع دلوقتي من ' + ws[(i + 1) % ws.length].name, 'ok'); } }).catch(function () { toast('مفيش نت', 'err'); }); return; }
      if (m === 'close') closeShiftModal();
      if (m === 'open') openShiftModal();
      if (m === 'scale') { closeModal(); connectScale(); }
      if (m === 'refresh') { closeModal(); api('boot').then(function (b2) { if (b2.ok) { S.boot = b2; save(LS.boot, b2); renderAll(); toast('اتحدثت الأصناف', 'ok'); } }).catch(function () { toast('مفيش نت', 'err'); }); }
      if (m === 'lang') { window.kjLang && window.kjLang(); return; }
      if (m === 'theme') { var d = document.documentElement; d.dataset.theme = d.dataset.theme === 'dark' ? 'light' : 'dark'; try { localStorage.kjPosTheme = d.dataset.theme; } catch (x) { } }
      if (m === 'display') { var w = window.open('display.php', 'kjdisplay', 'popup,width=1280,height=800'); if (!w) toast('المتصفح منع فتح الشاشة، اسمح بالنوافذ المنبثقة للموقع ده', 'err'); else toast('اسحب الشاشة للشاشة التانية ودوس F11 عشان تملا الشاشة', 'ok'); return; }
      if (m === 'test') printReceipt({ code: 'TEST', created_at: stamp(), cashier: S.boot.user.name, lines: [{ name: 'برازيلي وسط', unit: 'kg', qty: 0.25, price: 82000, discount: 0 }], totals: { gross: 20500, lineDisc: 0, sub: 20500, disc: 0, total: 20500 }, payments: [{ method: 'cash', amount: 20500 }], change: 0 });
    });
  }

  /* ---------------- printing: any printer, 58 / 80 mm or A4 (pos/print.js) ---------------- */
  function receiptUrl(u) { return new URL('../r.php?u=' + u, location.href).href; }
  function printHTML(inner) { KJPrint.page(inner, S.boot.settings, S.boot.settings.receipt_width); }
  function printReceipt(v) {
    if (!v.url && v.uuid) v.url = receiptUrl(v.uuid);
    KJPrint.receipt(v, S.boot.settings, Object.assign({}, S.boot.settings.pay_methods || {}, S.boot.settings.pay_extra || {}), load('kj_rw', '') || S.boot.settings.receipt_width);
  }
  function printDrawerSlip(type, a, r) { printHTML('<h3>' + ({ in: 'إيداع نقدية', out: 'سحب نقدية', expense: 'مصروف من الدرج', nosale: 'فتح الدرج بدون بيع', drop: 'توريد نقدية للخزنة' }[type] || type) + '</h3><div class="kv"><span>المبلغ</span><span>' + money(a) + '</span><span>السبب</span><span>' + esc(r) + '</span><span>بواسطة</span><span>' + esc(S.boot.user.name) + '</span><span>الوقت</span><span>' + stamp() + '</span></div>' + (type === 'drop' ? '<br><div class="kv"><span>توقيع الكاشير</span><span>__________</span><span>توقيع المستلم</span><span>__________</span></div>' : '')); }

  /* ---------------- feedback ---------------- */
  var tt;
  function toast(msg, type) { var t = $('#toast'); t.textContent = msg; t.className = 'toast ' + (type || ''); t.hidden = false; clearTimeout(tt); tt = setTimeout(function () { t.hidden = true; }, 2600); }
  var actx;
  function beep(f, d) { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); var o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = f; o.connect(g); g.connect(actx.destination); g.gain.setValueAtTime(0.15, actx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + d); o.start(); o.stop(actx.currentTime + d); } catch (e) { } }
  function chime() { beep(880, 0.18); setTimeout(function () { beep(1320, 0.25); }, 180); setTimeout(function () { beep(1760, 0.3); }, 380); }

  init();
})();
