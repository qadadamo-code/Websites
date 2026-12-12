/* Kajo & Bon printing: receipts (58 / 80 mm thermal or A4), scale stickers in any size, EAN-13 + QR. Works with any printer the OS has (thermal or laser) through the browser print dialog / Chrome --kiosk-printing. */
(function () {
  'use strict';
  var BASE = new URL('../', location.href).href;
  var SIZES = { '30x20': [30, 20], '40x30': [40, 30], '50x30': [50, 30], '58x40': [58, 40], '60x40': [60, 40], '70x50': [70, 50], '100x50': [100, 50], '100x70': [100, 70] };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function money(c, cur) { var s = (Math.round(c) / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 }); return cur === false ? s : s + ' ج.م'; }
  function qty(q, u) { return u === 'kg' ? (Math.abs(q) < 1 ? Math.round(q * 1000) + ' جم' : (+q).toFixed(3).replace(/\.?0+$/, '') + ' كجم') : (+q) + ' قطعة'; }

  function ean13(code, h) {
    if (!/^\d{13}$/.test(code)) return '';
    h = h || 40;
    var L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
    var G = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111'];
    var R = ['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100'];
    var P = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
    var b = '101', par = P[+code[0]], i;
    for (i = 1; i <= 6; i++) b += (par[i - 1] === 'L' ? L : G)[+code[i]];
    b += '01010';
    for (i = 7; i <= 12; i++) b += R[+code[i]];
    b += '101';
    var s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 113 ' + (h + 11) + '" preserveAspectRatio="none" class="ean"><rect width="113" height="' + (h + 11) + '" fill="#fff"/>';
    for (i = 0; i < b.length; i++) if (b[i] === '1') { var g = i < 3 || (i >= 45 && i < 50) || i >= 92; s += '<rect x="' + (i + 9) + '" width="1" height="' + (g ? h + 5 : h) + '"/>'; }
    s += '<text x="3" y="' + (h + 10) + '" font-size="10" font-family="monospace">' + code[0] + '</text><text x="33" y="' + (h + 10) + '" font-size="10" font-family="monospace" text-anchor="middle">' + code.slice(1, 7) + '</text><text x="79" y="' + (h + 10) + '" font-size="10" font-family="monospace" text-anchor="middle">' + code.slice(7) + '</text>';
    return s + '</svg>';
  }
  function ean13check(d12) { var s = 0; for (var i = 0; i < 12; i++) s += (+d12[i]) * (i % 2 ? 3 : 1); return d12 + ((10 - s % 10) % 10); }

  function qr(text, px) {
    if (typeof qrcode !== 'function' || !text) return '';
    try { var q = qrcode(0, 'M'); q.addData(unescape(encodeURIComponent(text))); q.make(); return q.createSvgTag({ cellSize: 2, margin: 0, scalable: true }); } catch (e) { return ''; }
  }

  function frame() {
    var f = document.getElementById('printFrame');
    if (!f) { f = document.createElement('iframe'); f.id = 'printFrame'; f.style.cssText = 'position:absolute;width:0;height:0;border:0;left:-9999px'; document.body.appendChild(f); }
    return f;
  }
  function print(doc) {
    var f = frame();
    f.onload = function () { setTimeout(function () { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { } }, 350); };
    f.srcdoc = doc;
  }
  var FONT = '<link rel="stylesheet" href="' + BASE + 'assets/fonts.css">';

  /** Receipt-style page. width: '58' | '80' | 'a4'. st = store settings. */
  function page(inner, st, width) {
    st = st || {}; width = String(width || st.receipt_width || '80');
    var a4 = width === 'a4', w = width === '58' ? 48 : 72;
    var css = a4
      ? '@page{size:A4;margin:14mm}body{font-family:"IBM Plex Sans Arabic",Tahoma,sans-serif;font-size:13px;color:#111;max-width:180mm;margin:0 auto}.logo{width:46mm}.head{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #2B1D16;padding-bottom:5mm;margin-bottom:5mm}.head .c{text-align:left}table.items{width:100%;border-collapse:collapse;margin-top:4mm}table.items th{background:#F4ECDD;text-align:right;padding:2.5mm}table.items td{padding:2.5mm;border-bottom:1px solid #e4d8c4}'
      : '@page{size:' + width + 'mm auto;margin:0}body{width:' + w + 'mm;margin:0 auto;padding:3mm 0;font-family:"IBM Plex Sans Arabic",Tahoma,sans-serif;font-size:' + (width === '58' ? 10.5 : 12) + 'px;color:#000}.logo{width:' + (width === '58' ? 26 : 34) + 'mm;display:block;margin:0 auto 2mm}';
    css += '.c{text-align:center}h3{margin:2mm 0;text-align:center;font-size:1.15em}table{width:100%;border-collapse:collapse}td{padding:.8mm 0;vertical-align:top}td.r{text-align:left;white-space:nowrap}.hr{border-top:1px dashed #000;margin:2mm 0}.tot td{font-size:1.25em;font-weight:700}.kv{display:grid;grid-template-columns:1fr auto;gap:.8mm 3mm}.sm{font-size:.86em}.qr{width:' + (a4 ? 28 : 24) + 'mm;margin:2mm auto 0;display:block}.qr svg{width:100%;height:auto}';
    var head = a4
      ? '<div class="head"><img class="logo" src="' + BASE + 'assets/brand/logo.svg"><div class="c sm">' + esc(st.name || '') + '<br>' + esc(st.address || '') + '<br>' + esc(st.phone || '') + (st.tax_reg ? '<br>رقم التسجيل الضريبي: ' + esc(st.tax_reg) : '') + '</div></div>'
      : (st.logo_receipt === false ? '' : '<img class="logo" src="' + BASE + 'assets/brand/logo.svg">') + '<div class="c sm">' + esc(st.tagline || '') + '<br>' + esc(st.address || '') + '<br>' + esc(st.phone || '') + (st.tax_reg ? '<br>رقم التسجيل الضريبي: ' + esc(st.tax_reg) : '') + '</div><div class="hr"></div>';
    print('<!doctype html><html dir="rtl"><head><meta charset="utf-8">' + FONT + '<style>' + css + '</style></head><body>' + head + inner + (st.footer ? '<div class="hr"></div><div class="c">' + esc(st.footer) + '</div>' : '') + '</body></html>');
  }

  /** v = {code, created_at, cashier, customer, lines:[{name,qty,unit,price,discount,note}], totals:{sub,disc,delivery,total}, payments, change, note, url} */
  function receipt(v, st, pm, width) {
    pm = pm || {}; width = String(width || (st && st.receipt_width) || '80');
    var t = v.totals || {}, a4 = width === 'a4';
    var rows = (v.lines || []).map(function (l) {
      var g = Math.round(l.price * l.qty), d = l.discount || 0;
      if (a4) return '<tr><td>' + esc(l.name) + (l.note ? '<br><span class="sm">' + esc(l.note) + '</span>' : '') + '</td><td>' + esc(qty(l.qty, l.unit)) + '</td><td>' + money(l.price, false) + '</td><td>' + (d ? money(d, false) : '—') + '</td><td>' + money(g - d, false) + '</td></tr>';
      return '<tr><td>' + esc(l.name) + (l.note ? '<br><span class="sm">' + esc(l.note) + '</span>' : '') + '<br><span class="sm">' + esc(qty(l.qty, l.unit)) + ' × ' + money(l.price, false) + '</span>' + (d ? '<br><span class="sm">خصم ' + money(d, false) + '</span>' : '') + '</td><td class="r">' + money(g - d, false) + '</td></tr>';
    }).join('');
    var meta = '<div class="kv sm"><span>' + (v.title || 'فاتورة') + ' ' + esc(v.code) + (v.copy ? ' (نسخة)' : '') + '</span><span>' + esc((v.created_at || '').slice(0, 16)) + '</span>' + (v.cashier ? '<span>الكاشير</span><span>' + esc(v.cashier) + '</span>' : '') +
      (v.customer && (v.customer.name || v.customer.phone) ? '<span>العميل</span><span>' + esc((v.customer.name || '') + ' ' + (v.customer.phone || '')) + '</span>' : '') + (v.address ? '<span>العنوان</span><span>' + esc(v.address) + '</span>' : '') + '</div>';
    var items = a4 ? '<table class="items"><tr><th>الصنف</th><th>الكمية</th><th>السعر</th><th>خصم</th><th>الإجمالي</th></tr>' + rows + '</table>' : '<div class="hr"></div><table>' + rows + '</table>';
    var sums = '<div class="hr"></div><table>' +
      (t.disc ? '<tr><td>الإجمالي قبل الخصم</td><td class="r">' + money(t.sub, false) + '</td></tr><tr><td>خصم' + (v.offer ? ' (' + esc(v.offer) + ')' : '') + '</td><td class="r">-' + money(t.disc, false) + '</td></tr>' : '') +
      (t.ptsValue ? '<tr><td>خصم النقاط (' + (t.ptsUsed || '') + ' نقطة)</td><td class="r">-' + money(t.ptsValue, false) + '</td></tr>' : '') +
      (t.delivery ? '<tr><td>توصيل</td><td class="r">' + money(t.delivery, false) + '</td></tr>' : '') +
      '<tr class="tot"><td>الإجمالي</td><td class="r">' + money(t.total) + '</td></tr>' +
      (v.payments || []).map(function (p) { return '<tr><td>' + esc(pm[p.method] || p.method) + '</td><td class="r">' + money(p.amount, false) + '</td></tr>'; }).join('') +
      (v.change ? '<tr><td>الباقي للعميل</td><td class="r">' + money(v.change, false) + '</td></tr>' : '') + '</table>' +
      (v.points_line ? '<div class="c sm">نقاطك: ' + (v.points_line.earned ? '+' + v.points_line.earned + ' · ' : '') + 'الرصيد ' + v.points_line.balance + ' نقطة</div>' : '') +
      (v.saved ? '<div class="c sm">وفّرت ' + money(v.saved) + ' النهارده</div>' : '') +
      (v.note ? '<div class="hr"></div><div class="sm">ملاحظة: ' + esc(v.note) + '</div>' : '') +
      (v.url && (!st || st.receipt_qr !== false) ? '<div class="qr">' + qr(v.url) + '</div><div class="c sm">امسح الكود للفاتورة الإلكترونية</div>' : '');
    page(meta + items + sums, st, width);
  }

  /** Scale stickers. l = {code, name, name_en, qty, unit, unit_price, discount, total, note, made, expires, origin, roast}. */
  function labels(list, size, st) {
    var d = SIZES[size] || SIZES['58x40'], W = d[0], H = d[1], small = W <= 40;
    var css = '@page{size:' + W + 'mm ' + H + 'mm;margin:0}*{box-sizing:border-box}body{margin:0;font-family:"IBM Plex Sans Arabic",Tahoma,sans-serif;color:#000}' +
      '.lb{width:' + W + 'mm;height:' + H + 'mm;padding:1.6mm 2mm;display:flex;flex-direction:column;justify-content:space-between;page-break-after:always;overflow:hidden}' +
      '.t{display:flex;justify-content:space-between;align-items:center;gap:1mm}.t img{height:' + (small ? 4.5 : 6.5) + 'mm}.n{font-weight:700;font-size:' + (small ? 7.5 : (W >= 70 ? 12 : 9.5)) + 'pt;line-height:1.15}' +
      '.m{display:flex;justify-content:space-between;font-size:' + (small ? 6 : 7.2) + 'pt}.tot{font-weight:800;font-size:' + (small ? 9 : (W >= 70 ? 15 : 12)) + 'pt}.ean{width:100%;height:' + Math.max(7, H * 0.32) + 'mm;display:block}.note{font-size:6.5pt}';
    var html = list.map(function (l) {
      return '<div class="lb"><div class="t"><div class="n">' + esc(l.name) + '</div>' + (small ? '' : '<img src="' + BASE + 'assets/brand/logo.svg">') + '</div>' +
        '<div class="m"><span>الوزن: <b>' + esc(qty(l.qty, l.unit)) + '</b></span><span>' + money(l.unit_price, false) + (l.unit === 'kg' ? '/كجم' : '') + '</span></div>' +
        (l.note && !small ? '<div class="note">' + esc(l.note) + '</div>' : '') +
        '<div class="m"><span>' + (l.made ? 'تعبئة ' + esc(l.made) : '') + (l.expires && !small ? ' · صلاحية ' + esc(l.expires) : '') + '</span><span class="tot">' + money(l.total) + '</span></div>' +
        (l.discount ? '<div class="m"><span>شامل خصم ' + money(l.discount, false) + '</span></div>' : '') +
        ean13(l.code, 30) + '</div>';
    }).join('');
    print('<!doctype html><html dir="rtl"><head><meta charset="utf-8">' + FONT + '<style>' + css + '</style></head><body>' + html + '</body></html>');
  }

  window.KJPrint = { page: page, receipt: receipt, labels: labels, ean13: ean13, ean13check: ean13check, qr: qr, sizes: SIZES, money: money, qty: qty, esc: esc };
})();
