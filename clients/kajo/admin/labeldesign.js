/* Kajo scale sticker designer. Dots: 8 per mm, width 448. Static items are drawn into the 1-bit background;
   fields are printed by the scale itself, so here they are only boxes with sample values. */
(function () {
  'use strict';
  var L = window.LD, S = 2, W = 448;
  var SZ = { 0: 26, 8: 20, 10: 28, 12: 36, 13: 46 };
  var SZN = { 0: 'تلقائي', 8: 'صغير', 10: 'وسط', 12: 'كبير', 13: 'كبير جدًا' };
  var FONTS = { 'IBM Plex Sans Arabic': 'IBM Plex Sans Arabic', 'Alexandria': 'Alexandria', 'Arial': 'Arial' };
  var $ = function (s) { return document.querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var cv = $('#ldc'), ctx = cv.getContext('2d');
  var D, sel = null, logoImg = new Image(), drag = null;

  function def() {
    var st = L.store, f = {};
    L.fields.forEach(function (x) { var t = L.tplFields[x.i] || {}; f[x.i] = { on: 0, x: t.x || 0, y: t.y || 0, size: t.size || 8 }; });
    var put = function (i, x, y, size) { f[i] = { on: 1, x: x, y: y, size: size }; };
    put(1, 10, 18, 12); put(3, 316, 108, 10); put(2, 172, 108, 10); put(4, 14, 92, 12); put(6, 316, 220, 8); put(5, 172, 220, 8); put(0, 12, 242, 0);
    return {
      on: 1, h_mm: 40, kind: 2, paper: 0, ink: 170, logo: '', fields: f,
      items: [
        { t: 'logo', x: 356, y: 6, w: 84 },
        { t: 'line', x: 0, y: 72, w: 448, h: 3 },
        { t: 'text', x: 306, y: 78, w: 136, text: 'الوزن', size: 20, font: 'IBM Plex Sans Arabic', bold: 1, align: 'right' },
        { t: 'text', x: 166, y: 78, w: 134, text: 'سعر الكيلو', size: 20, font: 'IBM Plex Sans Arabic', bold: 1, align: 'right' },
        { t: 'box', x: 4, y: 80, w: 154, h: 100, th: 3 },
        { t: 'text', x: 8, y: 146, w: 146, text: 'الإجمالي ' + st.cur, size: 21, font: 'IBM Plex Sans Arabic', bold: 1, align: 'center' },
        { t: 'line', x: 162, y: 186, w: 286, h: 2 },
        { t: 'text', x: 306, y: 190, w: 136, text: 'تاريخ التعبئة', size: 18, font: 'IBM Plex Sans Arabic', bold: 1, align: 'right' },
        { t: 'text', x: 166, y: 190, w: 134, text: 'صالح حتى', size: 18, font: 'IBM Plex Sans Arabic', bold: 1, align: 'right' },
        { t: 'text', x: 236, y: 252, w: 206, text: st.name || 'كاچو و بن', size: 26, font: 'Alexandria', bold: 1, align: 'right' },
        { t: 'text', x: 236, y: 288, w: 206, text: st.phone || '', size: 18, font: 'IBM Plex Sans Arabic', bold: 0, align: 'right' }
      ]
    };
  }
  function load() {
    D = L.design && L.design.items ? JSON.parse(JSON.stringify(L.design)) : def();
    L.fields.forEach(function (x) { if (!D.fields[x.i]) { var t = L.tplFields[x.i] || {}; D.fields[x.i] = { on: 0, x: t.x || 0, y: t.y || 0, size: t.size || 8 }; } });
    logoImg.onload = draw; logoImg.src = D.logo || L.logo;
  }
  function H() { return D.h_mm * 8; }

  /* ---------- geometry ---------- */
  function fieldBox(i) {
    var f = D.fields[i], s = SZ[f.size] || 22;
    if (+i === 0) return { x: f.x, y: f.y, w: 200, h: 74 };
    if (+i === 15) return { x: f.x, y: f.y, w: 80, h: 80 };
    var smp = sample(i);
    ctx.font = '700 ' + s + 'px monospace';
    return { x: f.x, y: f.y, w: Math.max(30, ctx.measureText(smp).width), h: s };
  }
  function sample(i) { for (var k = 0; k < L.fields.length; k++) if (+L.fields[k].i === +i) return L.fields[k].sample || L.fields[k].name; return ''; }
  function fname(i) { for (var k = 0; k < L.fields.length; k++) if (+L.fields[k].i === +i) return L.fields[k].name; return ''; }
  function itemBox(it) {
    if (it.t === 'text') { var lines = String(it.text || ' ').split('\n'); return { x: it.x, y: it.y, w: it.w || 150, h: Math.round(it.size * 1.35 * lines.length) }; }
    if (it.t === 'logo') { var r = logoImg.naturalWidth ? logoImg.naturalHeight / logoImg.naturalWidth : 0.83; return { x: it.x, y: it.y, w: it.w, h: Math.round(it.w * r) }; }
    return { x: it.x, y: it.y, w: it.w, h: it.h };
  }

  /* ---------- drawing ---------- */
  function drawStatic(c, ink) {
    c.fillStyle = ink; c.strokeStyle = ink;
    D.items.forEach(function (it) {
      if (it.t === 'line') c.fillRect(it.x, it.y, it.w, it.h);
      else if (it.t === 'box') { var t = it.th || 2; c.fillRect(it.x, it.y, it.w, t); c.fillRect(it.x, it.y + it.h - t, it.w, t); c.fillRect(it.x, it.y, t, it.h); c.fillRect(it.x + it.w - t, it.y, t, it.h); }
      else if (it.t === 'logo') { var b = itemBox(it); if (logoImg.complete && logoImg.naturalWidth) c.drawImage(logoImg, b.x, b.y, b.w, b.h); }
      else if (it.t === 'text') {
        c.font = (it.bold ? '700 ' : '400 ') + it.size + 'px "' + (FONTS[it.font] || it.font) + '"';
        c.textBaseline = 'top'; c.direction = /[؀-ۿ]/.test(it.text) ? 'rtl' : 'ltr';
        var al = it.align || 'right', w = it.w || 150;
        c.textAlign = al === 'center' ? 'center' : (al === 'left' ? 'left' : 'right');
        var x = al === 'center' ? it.x + w / 2 : (al === 'left' ? it.x : it.x + w);
        String(it.text || '').split('\n').forEach(function (ln, k) { c.fillText(ln, x, it.y + k * it.size * 1.35); });
      }
    });
  }
  function draw() {
    var h = H();
    cv.width = W * S; cv.height = h * S; cv.style.width = W * S + 'px';
    ctx.setTransform(S, 0, 0, S, 0, 0);
    // preview exactly what the scale prints: the thresholded background
    var bg = background();
    var tmp = document.createElement('canvas'); tmp.width = W; tmp.height = h;
    var tc = tmp.getContext('2d'), im = tc.createImageData(W, h);
    for (var p = 0; p < W * h; p++) { var on = bg.px[p]; im.data[p * 4] = im.data[p * 4 + 1] = im.data[p * 4 + 2] = on ? 20 : 255; im.data[p * 4 + 3] = 255; }
    tc.putImageData(im, 0, 0);
    ctx.imageSmoothingEnabled = false; ctx.drawImage(tmp, 0, 0);
    // scale fields
    Object.keys(D.fields).forEach(function (i) {
      var f = D.fields[i]; if (!f.on) return;
      var b = fieldBox(i);
      ctx.fillStyle = 'rgba(200,137,46,.16)'; ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = '#7a4b0c';
      if (+i === 0) { barcode(b); return; }
      if (+i === 15) { ctx.strokeStyle = '#7a4b0c'; ctx.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2); ctx.font = '12px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('QR', b.x + b.w / 2, b.y + b.h / 2); return; }
      ctx.font = '700 ' + (SZ[f.size] || 22) + 'px monospace'; ctx.textBaseline = 'top'; ctx.textAlign = 'left'; ctx.direction = 'ltr';
      ctx.fillText(sample(i), b.x, b.y);
    });
    // selection
    if (sel) {
      var sb = sel.k === 'f' ? fieldBox(sel.i) : itemBox(D.items[sel.i]);
      ctx.save(); ctx.setLineDash([4, 3]); ctx.strokeStyle = '#d23'; ctx.lineWidth = 1.2 / S * 2; ctx.strokeRect(sb.x - 2, sb.y - 2, sb.w + 4, sb.h + 4); ctx.restore();
    }
  }
  function barcode(b) {
    var x = b.x, seed = 7;
    for (var k = 0; k < 60; k++) { seed = (seed * 31 + 11) % 97; var w = 1 + seed % 3; if (k % 2 === 0) ctx.fillRect(x, b.y, w, b.h - 16); x += w + 1; if (x > b.x + b.w - 4) break; }
    ctx.font = '13px monospace'; ctx.textBaseline = 'top'; ctx.textAlign = 'center'; ctx.fillText('2 101001 005003', b.x + b.w / 2, b.y + b.h - 14);
  }
  function background() {
    var h = H(), c = document.createElement('canvas'); c.width = W; c.height = h;
    var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, h);
    drawStatic(x, '#000');
    var d = x.getImageData(0, 0, W, h).data, px = new Uint8Array(W * h), lim = D.ink || 170;
    for (var p = 0; p < W * h; p++) px[p] = (d[p * 4] * 0.299 + d[p * 4 + 1] * 0.587 + d[p * 4 + 2] * 0.114) < lim ? 1 : 0;
    return { px: px };
  }
  function packBits() {
    var h = H(), px = background().px, out = new Uint8Array(W / 8 * h);
    for (var p = 0; p < W * h; p++) if (px[p]) out[p >> 3] |= 128 >> (p & 7);
    var s = ''; for (var i = 0; i < out.length; i += 4096) s += String.fromCharCode.apply(null, out.subarray(i, i + 4096));
    return btoa(s);
  }

  /* ---------- panels ---------- */
  function fieldsPanel() {
    $('#ldFields').innerHTML = L.fields.map(function (x) {
      var f = D.fields[x.i];
      return '<label class="ld-f' + (sel && sel.k === 'f' && +sel.i === +x.i ? ' on' : '') + '" data-fi="' + x.i + '"><input type="checkbox" data-fon="' + x.i + '"' + (f.on ? ' checked' : '') + '><span>' + esc(x.name) + '</span><small class="muted">' + (f.on ? SZN[f.size] || f.size : '') + '</small></label>';
    }).join('');
  }
  function num(id, v, lbl) { return '<div><label>' + lbl + '</label><input data-p="' + id + '" type="number" dir="ltr" value="' + v + '"></div>'; }
  function propsPanel() {
    var p = $('#ldProps'), h = '';
    if (!sel) { p.innerHTML = '<h2>العنصر</h2><p class="muted small">اضغط على أي عنصر بالملصق عشان تعدّله.</p>'; return; }
    if (sel.k === 'f') {
      var f = D.fields[sel.i];
      h = '<h2>' + esc(fname(sel.i)) + '</h2><p class="muted small">الميزان بيطبع قيمتها مع كل وزنة.</p>' +
        '<label class="chk"><input type="checkbox" data-p="on"' + (f.on ? ' checked' : '') + '> ظاهر على الملصق</label>' +
        (+sel.i === 0 ? '' : '<label>حجم الخط</label><select data-p="size">' + [0, 8, 10, 12, 13].map(function (s) { return '<option value="' + s + '"' + (+f.size === s ? ' selected' : '') + '>' + SZN[s] + '</option>'; }).join('') + '</select>') +
        '<div class="r2">' + num('x', f.x, 'من اليسار (نقطة)') + num('y', f.y, 'من فوق (نقطة)') + '</div>';
    } else {
      var it = D.items[sel.i];
      if (it.t === 'text') h = '<h2>نص</h2><label>الكلام</label><textarea data-p="text" rows="2" dir="auto">' + esc(it.text) + '</textarea>' +
        '<div class="r2"><div><label>الخط</label><select data-p="font">' + Object.keys(FONTS).map(function (k) { return '<option' + (it.font === k ? ' selected' : '') + '>' + k + '</option>'; }).join('') + '</select></div>' + num('size', it.size, 'حجم الخط') + '</div>' +
        '<div class="r2"><div><label>المحاذاة</label><select data-p="align"><option value="right"' + (it.align === 'right' ? ' selected' : '') + '>يمين</option><option value="center"' + (it.align === 'center' ? ' selected' : '') + '>وسط</option><option value="left"' + (it.align === 'left' ? ' selected' : '') + '>يسار</option></select></div>' + num('w', it.w, 'عرض المساحة') + '</div>' +
        '<label class="chk"><input type="checkbox" data-p="bold"' + (it.bold ? ' checked' : '') + '> عريض</label>';
      if (it.t === 'logo') h = '<h2>اللوجو</h2>' + num('w', it.w, 'العرض (نقطة)') + '<label>صورة تانية</label><input type="file" id="ldLogo" accept="image/png,image/jpeg,image/svg+xml"><button class="btn sm" type="button" id="ldLogoReset" style="margin-top:8px">رجّع لوجو كاچو</button>';
      if (it.t === 'line') h = '<h2>خط</h2><div class="r2">' + num('w', it.w, 'الطول') + num('h', it.h, 'السماكة') + '</div><p class="muted small">للخط العمودي خلّي الطول صغير والسماكة كبيرة.</p>';
      if (it.t === 'box') h = '<h2>مربع</h2><div class="r2">' + num('w', it.w, 'العرض') + num('h', it.h, 'الارتفاع') + '</div>' + num('th', it.th, 'سماكة الإطار');
      h += '<div class="r2">' + num('x', it.x, 'من اليسار (نقطة)') + num('y', it.y, 'من فوق (نقطة)') + '</div>';
    }
    p.innerHTML = h;
  }
  function target() { return sel ? (sel.k === 'f' ? D.fields[sel.i] : D.items[sel.i]) : null; }
  $('#ldProps').addEventListener('input', function (e) {
    var k = e.target.dataset.p, o = target(); if (!k || !o) return;
    if (e.target.type === 'checkbox') o[k] = e.target.checked ? 1 : 0;
    else if (e.target.type === 'number' || k === 'size') o[k] = Math.round(+e.target.value || 0);
    else o[k] = e.target.value;
    if (k === 'on' || k === 'size') fieldsPanel();
    draw();
  });
  $('#ldProps').addEventListener('change', function (e) {
    if (e.target.id === 'ldLogo' && e.target.files[0]) {
      var fr = new FileReader();
      fr.onload = function () {
        var im = new Image();
        im.onload = function () { // shrink to keep the saved design small
          var k = Math.min(1, 500 / Math.max(im.width, im.height)), c = document.createElement('canvas');
          c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
          var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
          D.logo = c.toDataURL('image/png'); logoImg.src = D.logo;
        };
        im.src = fr.result;
      };
      fr.readAsDataURL(e.target.files[0]);
    }
  });
  $('#ldProps').addEventListener('click', function (e) { if (e.target.id === 'ldLogoReset') { D.logo = ''; logoImg.src = L.logo; } });
  $('#ldFields').addEventListener('click', function (e) {
    var on = e.target.closest('[data-fon]');
    if (on) { D.fields[on.dataset.fon].on = on.checked ? 1 : 0; sel = { k: 'f', i: +on.dataset.fon }; refresh(); return; }
    var r = e.target.closest('[data-fi]'); if (r && e.target.tagName !== 'INPUT') { e.preventDefault(); sel = { k: 'f', i: +r.dataset.fi }; refresh(); }
  });
  function refresh() { fieldsPanel(); propsPanel(); draw(); }

  /* ---------- canvas interaction ---------- */
  function pt(e) { var r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H() / r.height }; }
  function inside(b, p) { return p.x >= b.x - 3 && p.x <= b.x + b.w + 3 && p.y >= b.y - 3 && p.y <= b.y + b.h + 3; }
  function hit(p) {
    var ks = Object.keys(D.fields);
    for (var a = 0; a < ks.length; a++) if (D.fields[ks[a]].on && inside(fieldBox(ks[a]), p)) return { k: 'f', i: +ks[a] };
    for (var i = D.items.length - 1; i >= 0; i--) if (inside(itemBox(D.items[i]), p)) return { k: 'i', i: i };
    return null;
  }
  cv.addEventListener('pointerdown', function (e) {
    var p = pt(e); sel = hit(p);
    if (sel) { var o = target(); drag = { dx: p.x - o.x, dy: p.y - o.y }; cv.setPointerCapture(e.pointerId); }
    refresh();
  });
  cv.addEventListener('pointermove', function (e) {
    var p = pt(e);
    if (!drag || !sel) { cv.style.cursor = hit(p) ? 'move' : 'default'; return; }
    var o = target(); o.x = Math.max(0, Math.round(p.x - drag.dx)); o.y = Math.max(0, Math.round(p.y - drag.dy)); draw();
  });
  cv.addEventListener('pointerup', function () { if (drag) { drag = null; propsPanel(); } });
  document.addEventListener('keydown', function (e) {
    if (!sel || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
    var d = e.shiftKey ? 10 : 1, o = target(), m = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key];
    if (m) { e.preventDefault(); o.x = Math.max(0, o.x + m[0]); o.y = Math.max(0, o.y + m[1]); propsPanel(); draw(); }
    if ((e.key === 'Delete' || e.key === 'Backspace') && sel.k === 'i') { e.preventDefault(); del(); }
  });

  /* ---------- toolbar ---------- */
  document.querySelectorAll('[data-add]').forEach(function (b) {
    b.onclick = function () {
      var t = b.dataset.add, it = t === 'text' ? { t: 'text', x: 150, y: 120, w: 150, text: 'نص جديد', size: 22, font: 'IBM Plex Sans Arabic', bold: 1, align: 'right' }
        : t === 'logo' ? { t: 'logo', x: 180, y: 110, w: 90 } : t === 'line' ? { t: 'line', x: 20, y: 150, w: 400, h: 2 } : { t: 'box', x: 120, y: 100, w: 160, h: 90, th: 2 };
      D.items.push(it); sel = { k: 'i', i: D.items.length - 1 }; refresh();
    };
  });
  function del() { if (!sel || sel.k !== 'i') return; D.items.splice(sel.i, 1); sel = null; refresh(); }
  $('#ldDel').onclick = function () { if (sel && sel.k === 'f') { D.fields[sel.i].on = 0; refresh(); } else del(); };
  $('#ldDup').onclick = function () { if (!sel || sel.k !== 'i') return; var c = JSON.parse(JSON.stringify(D.items[sel.i])); c.x += 10; c.y += 10; D.items.push(c); sel = { k: 'i', i: D.items.length - 1 }; refresh(); };
  $('#ldReset').onclick = function () { if (confirm('ترجع للتصميم الأساسي؟ التعديلات اللي ما انحفظت بتروح.')) { L.design = null; load(); sel = null; syncForm(); refresh(); } };

  /* ---------- label settings + save ---------- */
  function syncForm() { $('#ldH').value = D.h_mm; $('#ldInk').value = D.ink || 170; $('#ldOn').checked = !!D.on; $('#ldKind').value = D.kind; $('#ldPaper').value = D.paper || 0; }
  $('#ldH').onchange = function () { D.h_mm = +this.value; D.kind = L.kinds[D.h_mm]; $('#ldKind').value = D.kind; draw(); };
  $('#ldInk').oninput = function () { D.ink = +this.value; draw(); };
  $('#ldOn').onchange = function () { D.on = this.checked ? 1 : 0; };
  $('#ldKind').oninput = function () { D.kind = +this.value || 0; };
  $('#ldPaper').oninput = function () { D.paper = +this.value || 0; };
  $('#ldForm').addEventListener('submit', function () {
    var f = this; f.design.value = JSON.stringify(D); f.bmp.value = packBits();
  });

  load(); syncForm();
  var fl = ['700 20px "IBM Plex Sans Arabic"', '400 20px "IBM Plex Sans Arabic"', '700 20px "Alexandria"'];
  Promise.all(fl.map(function (f) { return document.fonts.load(f, 'كاچو').catch(function () { }); })).then(function () { refresh(); });
  refresh();
})();
