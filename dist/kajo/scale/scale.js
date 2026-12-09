/* Kajo & Bon scale station: pick product -> weight from the scale (Web Serial) or keypad -> price with sale/tiers -> print sticker -> POS scans it. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var P = window.KJPrint, money = P.money, esc = P.esc;
  var S = { boot: null, cat: null, pid: null, w: 0, src: 'manual', typed: '', tare: 0, opts: {}, scale: { port: null, last: [], stable: false }, busy: false };
  var LINES = { coffee: '#2B1D16', nuts: '#6E7B4F', honey: '#C8892E', gifts: '#9b5d3a' };

  function api(a, body) {
    return fetch('../api/scale.php?a=' + a, body ? { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF': S.boot ? S.boot.csrf : '' }, body: JSON.stringify(body), credentials: 'same-origin' } : { credentials: 'same-origin' })
      .then(function (r) { return r.json(); });
  }
  function toast(m, t) { var e = $('#toast'); e.textContent = m; e.className = 'toast ' + (t || ''); e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(function () { e.hidden = true; }, 2400); }
  function prod(id) { return S.boot.catalogue.products.filter(function (p) { return p.id === id; })[0]; }
  function catOf(p) { return S.boot.catalogue.categories.filter(function (c) { return c.id === p.cat; })[0] || {}; }
  function unitPrice(p) { return p.sale && p.sale < p.price ? p.sale : p.price; }
  function tierPct(p, q) { var b = 0; (p.tiers || []).forEach(function (t) { if (q + 1e-9 >= t.min && t.pct > b) b = t.pct; }); return Math.min(90, b); }
  function priceLine(p, q) { var u = unitPrice(p), g = Math.round(u * q), d = Math.round(g * tierPct(p, q) / 100); return { unit: u, gross: g, disc: d, total: g - d }; }
  function net() { return Math.max(0, Math.round((S.w - S.tare) * 1000) / 1000); }

  function boot() {
    api('boot').then(function (j) {
      if (!j.ok) { toast(j.error || 'خطأ', 'err'); return; }
      S.boot = j;
      var sizes = Object.keys(P.sizes), saved = localStorage.kjLabelSize || j.settings.size;
      $('#size').innerHTML = sizes.map(function (s) { return '<option' + (s === saved ? ' selected' : '') + '>' + s + '</option>'; }).join('');
      S.cat = (j.catalogue.categories[0] || {}).id;
      renderCats(); renderGrid(); renderKeypad(); renderPanel();
      reconnect();
    }).catch(function () { toast('مفيش اتصال بالسيرفر', 'err'); });
  }

  function renderCats() {
    $('#cats').innerHTML = S.boot.catalogue.categories.map(function (c) {
      var n = S.boot.catalogue.products.filter(function (p) { return p.cat === c.id; }).length;
      return n ? '<button class="cat' + (c.id === S.cat ? ' on' : '') + '" style="--line-c:' + (LINES[c.line] || '#2B1D16') + '" data-c="' + c.id + '">' + esc(c.name) + '<small>' + n + '</small></button>' : '';
    }).join('');
  }
  function renderGrid() {
    var q = ($('#q').value || '').trim();
    var list = S.boot.catalogue.products.filter(function (p) { return q ? (p.name.indexOf(q) >= 0 || (p.name_en || '').toLowerCase().indexOf(q.toLowerCase()) >= 0 || p.plu === q) : p.cat === S.cat; });
    $('#grid').innerHTML = list.map(function (p) {
      var c = catOf(p);
      return '<button class="sp' + (p.id === S.pid ? ' on' : '') + '" data-pid="' + p.id + '" style="--line-c:' + (LINES[c.line] || '#2B1D16') + '">' +
        (p.image ? '<img src="../' + esc(p.image) + '" alt="" loading="lazy">' : '<span class="ph"></span>') +
        '<b>' + esc(p.name) + '</b><span class="pr">' + (p.sale ? '<s>' + money(p.price, false) + '</s> ' : '') + money(unitPrice(p)) + '<small>' + (p.unit === 'kg' ? '/كجم' : '/قطعة') + '</small></span>' +
        (p.plu ? '<span class="plu">PLU ' + esc(p.plu) + '</span>' : '') + '</button>';
    }).join('') || '<p class="muted">مفيش أصناف</p>';
  }
  function renderKeypad() {
    var k = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'];
    $('#keypad').innerHTML = k.map(function (x) { return '<button data-k="' + x + '">' + x + '</button>'; }).join('') +
      '<button data-k="C" class="wide">مسح</button><button data-k="g" class="wide">جرام</button><button data-k="kg" class="wide">كيلو</button>';
  }
  function renderPanel() {
    var p = S.pid && prod(S.pid);
    $('#w').textContent = p && p.unit === 'pc' ? String(Math.max(1, Math.round(net() || 1))) : net().toFixed(3);
    $('#wu').textContent = p && p.unit === 'pc' ? 'قطعة' : 'كجم';
    $('#wsrc').textContent = S.src === 'scale' ? (S.scale.stable ? 'من الميزان · ثابت' : 'من الميزان · بيتحرك…') : 'يدوي' + (S.typed ? ': ' + S.typed : '');
    $('.sc-weight').classList.toggle('stable', S.src === 'scale' && S.scale.stable);
    if (!p) { $('#prod').innerHTML = '<p class="muted">اختار صنف من القائمة، أو اكتب كود الميزان PLU في البحث</p>'; $('#sum').innerHTML = ''; $('#opts').innerHTML = ''; $('#print').disabled = true; return; }
    $('#prod').innerHTML = (p.image ? '<img src="../' + esc(p.image) + '" alt="">' : '') + '<div><b>' + esc(p.name) + '</b><small>' + esc([p.origin, p.roast].filter(Boolean).join(' · ')) + '</small>' +
      ((p.tiers || []).length ? '<small class="tiers">' + p.tiers.map(function (t) { return 'من ' + t.min + (p.unit === 'kg' ? ' كجم' : ' قطعة') + ' خصم ' + t.pct + '%'; }).join(' · ') + '</small>' : '') + '</div>';
    $('#opts').innerHTML = (p.options || []).map(function (g, gi) {
      return '<div class="og"><span>' + esc(g.name) + '</span>' + g.choices.map(function (c) { return '<button data-o="' + gi + '" data-v="' + esc(c) + '" class="' + (S.opts[gi] === c ? 'on' : '') + '">' + esc(c) + '</button>'; }).join('') + '</div>';
    }).join('');
    var q = p.unit === 'pc' ? Math.max(1, Math.round(net() || 1)) : net(), pl = priceLine(p, q);
    $('#sum').innerHTML = '<div><span>السعر</span><b>' + money(pl.unit) + (p.unit === 'kg' ? ' / كجم' : '') + '</b></div>' + (pl.disc ? '<div class="disc"><span>خصم كمية ' + tierPct(p, q) + '%</span><b>-' + money(pl.disc) + '</b></div>' : '') +
      '<div class="tot"><span>الإجمالي</span><b>' + money(pl.total) + '</b></div>';
    $('#print').disabled = !(q > 0);
  }

  function pick(id) { S.pid = id; S.opts = {}; if (S.src === 'manual') { S.typed = ''; S.w = 0; } renderGrid(); renderPanel(); }

  document.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.c) { S.cat = +b.dataset.c; $('#q').value = ''; renderCats(); renderGrid(); }
    if (b.dataset.pid) pick(+b.dataset.pid);
    if (b.dataset.k) key(b.dataset.k);
    if (b.dataset.o != null) { S.opts[b.dataset.o] = S.opts[b.dataset.o] === b.dataset.v ? undefined : b.dataset.v; renderPanel(); }
    if (b.id === 'tare') { S.tare = S.src === 'scale' ? S.w : 0; toast(S.tare ? 'اتصفّر وزن الكيس/العلبة: ' + S.tare.toFixed(3) : 'اتشال التصفير'); renderPanel(); }
    if (b.id === 'print') doPrint();
    if (b.id === 'btnConnect') connect();
    if (b.id === 'btnHistory') history();
    if (b.dataset.close != null || e.target.id === 'modal') closeModal();
    if (b.dataset.reprint) { var l = S.recent.filter(function (x) { return x.id === +b.dataset.reprint; })[0]; if (l) P.labels([l], $('#size').value); }
    if (b.dataset.void) api('void', { id: +b.dataset.void }).then(function (j) { toast(j.ok ? 'اتلغى الستيكر' : j.error, j.ok ? 'ok' : 'err'); history(); });
  });
  $('#modal').addEventListener('click', function (e) { if (e.target.id === 'modal') closeModal(); });
  $('#q').addEventListener('input', function () { var v = this.value.trim(); var hit = /^\d{5}$/.test(v) && S.boot.catalogue.products.filter(function (p) { return p.plu === v; })[0]; renderGrid(); if (hit) { pick(hit.id); this.value = ''; renderGrid(); } });
  $('#size').addEventListener('change', function () { localStorage.kjLabelSize = this.value; });

  function key(k) {
    S.src = 'manual';
    if (k === 'C') S.typed = '';
    else if (k === '⌫') S.typed = S.typed.slice(0, -1);
    else if (k === 'g') { S.w = (parseFloat(S.typed) || 0) / 1000; S.typed = ''; renderPanel(); return; }
    else if (k === 'kg') { S.w = parseFloat(S.typed) || 0; S.typed = ''; renderPanel(); return; }
    else if (S.typed.length < 7) S.typed += k;
    var v = parseFloat(S.typed) || 0;
    S.w = v > 50 ? v / 1000 : v; // big numbers are grams
    S.tare = 0;
    renderPanel();
  }
  document.addEventListener('keydown', function (e) {
    if (e.target.tagName === 'INPUT' && e.target.id !== 'copies') { if (e.key === 'Enter' && e.target.id === 'note') doPrint(); return; }
    if (e.key === 'Enter') { e.preventDefault(); doPrint(); }
    else if (/^[0-9.]$/.test(e.key)) key(e.key);
    else if (e.key === 'Backspace') key('⌫');
    else if (e.key === 'Escape') key('C');
  });

  function doPrint() {
    var p = S.pid && prod(S.pid); if (!p || S.busy) return;
    var q = p.unit === 'pc' ? Math.max(1, Math.round(net() || 1)) : net();
    if (!(q > 0)) { toast('حط الصنف على الميزان أو اكتب الوزن', 'err'); return; }
    if (S.src === 'scale' && !S.scale.stable) { toast('استنى الوزن يثبت', 'err'); return; }
    var opts = (p.options || []).map(function (g, i) { return S.opts[i] ? g.name + ': ' + S.opts[i] : ''; }).filter(Boolean).join(' · ');
    S.busy = true; $('#print').disabled = true;
    api('label', { product_id: p.id, qty: q, options: opts, note: $('#note').value.trim(), copies: +$('#copies').value || 1, device: localStorage.kj_device || '' }).then(function (j) {
      S.busy = false; $('#print').disabled = false;
      if (!j.ok) { toast(j.error, 'err'); return; }
      P.labels(j.labels, $('#size').value);
      toast('اتطبع ' + j.labels.length + ' ستيكر · ' + money(j.labels[0].total), 'ok');
      $('#note').value = ''; $('#copies').value = 1;
      if (S.src === 'manual') { S.typed = ''; S.w = 0; renderPanel(); }
    }).catch(function () { S.busy = false; $('#print').disabled = false; toast('مفيش اتصال. الستيكر محتاج نت عشان يتسجل', 'err'); });
  }

  function history() {
    api('recent').then(function (j) {
      S.recent = j.recent || [];
      var st = { printed: 'مستني الكاشير', sold: 'اتباع', void: 'ملغي' };
      openModal('<h2>آخر الستيكرات</h2><p class="sub">الستيكر بيفضل «مستني الكاشير» لحد ما يتمسح على الكاشير ويتدفع.</p><div class="hist">' + S.recent.map(function (l) {
        return '<div class="hr-row ' + l.status + '"><div><b>' + esc(l.name) + '</b><small>' + esc(P.qty(l.qty, l.unit)) + ' · ' + esc(l.printed_at.slice(11, 16)) + ' · ' + esc(st[l.status] || l.status) + (l.note ? ' · ' + esc(l.note) : '') + '</small></div><b>' + money(l.total) + '</b>' +
          '<button class="btn ghost" data-reprint="' + l.id + '">طباعة تاني</button>' + (l.status === 'printed' ? '<button class="btn danger-ghost" data-void="' + l.id + '">إلغاء</button>' : '') + '</div>';
      }).join('') + '</div>');
    });
  }
  function openModal(h) { $('#sheet').className = 'sheet wide'; $('#sheet').innerHTML = '<button class="x" data-close>×</button>' + h; $('#modal').hidden = false; }
  function closeModal() { $('#modal').hidden = true; }

  /* ---------- scale over Web Serial (Chrome / Edge) ---------- */
  function setState(on) { var e = $('#scaleState'); e.classList.toggle('off', !on); e.lastChild.textContent = on ? 'الميزان متوصل' : 'الميزان مش متوصل'; }
  function reconnect() { setState(false); if ('serial' in navigator) navigator.serial.getPorts().then(function (ps) { if (ps[0]) open(ps[0]); }).catch(function () { }); }
  function connect() {
    if (!('serial' in navigator)) { toast('استخدم Chrome أو Edge على الكمبيوتر عشان الميزان يتوصل', 'err'); return; }
    navigator.serial.requestPort().then(open).catch(function () { });
  }
  function open(port) {
    var baud = +(localStorage.kjScaleBaud || 9600);
    port.open({ baudRate: baud }).catch(function (e) { if (!/already open/i.test(e.message)) throw e; }).then(function () {
      S.scale.port = port; setState(true); toast('الميزان متوصل', 'ok');
      var dec = new TextDecoderStream(); port.readable.pipeTo(dec.writable).catch(function () { });
      var rd = dec.readable.getReader(), acc = '';
      (function loop() {
        rd.read().then(function (r) {
          if (r.done) return;
          acc += r.value;
          var parts = acc.split(/[\r\n\x02\x03]+/); acc = parts.pop();
          parts.forEach(function (ln) {
            var m = ln.match(/([-+]?\s*\d+(?:[.,]\d+)?)\s*(kg|g)?/i); if (!m) return;
            var v = parseFloat(m[1].replace(/\s/g, '').replace(',', '.'));
            if (m[2] && m[2].toLowerCase() === 'g') v /= 1000; else if (!m[2] && v > 50) v /= 1000;
            S.scale.last.push(v); if (S.scale.last.length > 4) S.scale.last.shift();
            S.scale.stable = S.scale.last.length >= 3 && S.scale.last.every(function (x) { return Math.abs(x - v) < 0.002; });
            S.w = v; S.src = 'scale'; S.typed = ''; renderPanel();
          });
          loop();
        }).catch(function () { S.scale.port = null; setState(false); });
      })();
    }).catch(function (e) { toast('مقدرناش نفتح الميزان: ' + e.message, 'err'); });
  }

  boot();
})();
