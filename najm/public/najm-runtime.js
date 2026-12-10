/* najm runtime: tracking, AI assistant, online payments, system database, PWA. Injected into every published najm site. */
(function () {
  var me = document.currentScript || document.querySelector('script[data-slug]');
  if (!me) return;
  var slug = me.getAttribute('data-slug'), kind = me.getAttribute('data-kind') || 'website';
  var chatOn = me.getAttribute('data-chat') === '1', bizName = me.getAttribute('data-name') || '';
  var isAr = (document.documentElement.lang || 'ar').indexOf('ar') === 0 || document.documentElement.dir === 'rtl';
  var T = function (ar, en) { return isAr ? ar : en; };
  var lastTrack = 0;

  function post(url, body) {
    return fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), keepalive: true });
  }
  var najm = window.najm = window.najm || {};
  najm.track = function (type, data, total) {
    lastTrack = Date.now();
    try { return post('/api/track', { slug: slug, type: type, data: data || {}, total: typeof total === 'number' ? total : null }).catch(function () {}); } catch (e) {}
  };

  // Fallback capture: any WhatsApp hand-off that the site did not track explicitly
  function waText(href) {
    try { var u = new URL(href, location.href); if (!/wa\.me|whatsapp\.com/.test(u.hostname)) return null; return u.searchParams.get('text') || ''; } catch (e) { return null; }
  }
  function guessType(t) {
    if (/حجز|موعد|book|appointment|reserv/i.test(t)) return 'booking';
    if (/طلب|order|سلة|cart|الإجمالي|total|المجموع/i.test(t)) return 'order';
    return 'whatsapp';
  }
  function guessTotal(t) {
    var m = t.match(/(?:الإجمالي|المجموع|الاجمالي|total)[^0-9]{0,20}([0-9][0-9,\.]*)/i);
    return m ? parseFloat(m[1].replace(/,/g, '')) : null;
  }
  function capture(href) {
    var t = waText(href);
    if (t === null || Date.now() - lastTrack < 3000) return;
    najm.track(guessType(t), { message: t.slice(0, 3000), auto: true }, guessTotal(t));
  }
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('a[href]');
    if (a) capture(a.href);
  }, true);
  var _open = window.open;
  window.open = function (u) { if (u) capture(String(u)); return _open.apply(window, arguments); };

  // One visit per session (for reports)
  try { if (!sessionStorage.getItem('najm-v-' + slug)) { sessionStorage.setItem('najm-v-' + slug, '1'); post('/api/track', { slug: slug, type: 'visit', data: { ref: document.referrer.slice(0, 200), path: location.pathname, w: window.innerWidth } }).catch(function () {}); } } catch (e) {}

  // PWA: installable on phones
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('/s/' + slug + '/sw.js', { scope: '/s/' + slug }).catch(function () {}); });
  }

  var css = document.createElement('style');
  css.textContent =
    '.nj-fab{position:fixed;bottom:88px;' + (isAr ? 'left' : 'right') + ':18px;z-index:2147483645;width:56px;height:56px;border-radius:50%;border:0;cursor:pointer;background:linear-gradient(140deg,#3A0F8C,#1A0B3D);color:#FCBB00;box-shadow:0 12px 30px rgba(26,11,61,.45);display:grid;place-items:center}' +
    '.nj-panel{position:fixed;bottom:156px;' + (isAr ? 'left' : 'right') + ':18px;z-index:2147483645;width:min(360px,calc(100vw - 36px));height:min(520px,calc(100vh - 190px));background:#fff;color:#1A0B3D;border-radius:22px;box-shadow:0 30px 80px rgba(0,0,0,.3);display:none;flex-direction:column;overflow:hidden;font-family:"IBM Plex Sans Arabic","Inter Tight",system-ui,sans-serif;direction:' + (isAr ? 'rtl' : 'ltr') + '}' +
    '.nj-panel.on{display:flex}.nj-hd{padding:14px 16px;background:linear-gradient(140deg,#3A0F8C,#1A0B3D);color:#fff;display:flex;align-items:center;gap:10px}.nj-hd b{font-size:15px}.nj-hd small{display:block;opacity:.7;font-size:12px}' +
    '.nj-av{width:34px;height:34px;border-radius:50%;background:#FCBB00;color:#1A0B3D;display:grid;place-items:center;font-weight:800}.nj-x{margin-inline-start:auto;background:none;border:0;color:#fff;font-size:22px;cursor:pointer}' +
    '.nj-ms{flex:1;overflow:auto;padding:14px;display:flex;flex-direction:column;gap:8px;background:#f6f4fb}.nj-m{max-width:85%;padding:9px 12px;border-radius:14px;font-size:14px;line-height:1.6;white-space:pre-wrap}' +
    '.nj-m.u{align-self:flex-end;background:#3A0F8C;color:#fff}.nj-m.a{align-self:flex-start;background:#fff;border:1px solid #ebe6f5}' +
    '.nj-in{display:flex;gap:8px;padding:10px;border-top:1px solid #eee;background:#fff}.nj-in input{flex:1;border:1px solid #e3ddef;border-radius:12px;padding:10px 12px;font:inherit;font-size:14px;outline:none;color:#1A0B3D;background:#fff}.nj-in button{border:0;border-radius:12px;background:#FCBB00;color:#1A0B3D;font-weight:700;padding:0 14px;cursor:pointer}' +
    '.nj-pin{position:fixed;inset:0;z-index:2147483647;background:linear-gradient(140deg,#3A0F8C,#0E0526);display:grid;place-items:center;font-family:"IBM Plex Sans Arabic","Inter Tight",system-ui,sans-serif;direction:' + (isAr ? 'rtl' : 'ltr') + '}' +
    '.nj-pin form{background:#fff;color:#1A0B3D;border-radius:24px;padding:28px;width:min(340px,90vw);display:flex;flex-direction:column;gap:12px;text-align:center}.nj-pin input{font-size:24px;letter-spacing:.4em;text-align:center;padding:12px;border-radius:14px;border:1px solid #ddd}.nj-pin button{padding:13px;border:0;border-radius:14px;background:#FCBB00;font-weight:800;font-size:16px;cursor:pointer}.nj-pin .e{color:#e5484d;font-size:13px;min-height:18px}';
  document.head.appendChild(css);

  // AI customer assistant
  if (chatOn) {
    var hist = [];
    var fab = document.createElement('button'); fab.className = 'nj-fab'; fab.setAttribute('aria-label', T('اسأل المساعد', 'Ask the assistant'));
    fab.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>';
    var p = document.createElement('div'); p.className = 'nj-panel';
    p.innerHTML = '<div class="nj-hd"><div class="nj-av">' + T('س', 'S') + '</div><div><b>' + T('سهيل', 'Suhail') + '</b><small>' + T('مساعد ', 'Assistant · ') + bizName + '</small></div><button class="nj-x" aria-label="close">×</button></div><div class="nj-ms"></div><form class="nj-in"><input dir="auto" placeholder="' + T('اسأل عن الأسعار، المواعيد، التوصيل…', 'Ask about prices, hours, delivery…') + '"><button>' + T('إرسال', 'Send') + '</button></form>';
    document.body.appendChild(fab); document.body.appendChild(p);
    var ms = p.querySelector('.nj-ms'), inp = p.querySelector('input');
    function add(role, text) { var d = document.createElement('div'); d.className = 'nj-m ' + (role === 'user' ? 'u' : 'a'); d.textContent = text; ms.appendChild(d); ms.scrollTop = ms.scrollHeight; return d; }
    fab.onclick = function () { p.classList.toggle('on'); if (!hist.length && !ms.children.length) add('assistant', T('أهلاً! أنا سهيل، بقدر أساعدك بأي سؤال عن ' + bizName + '.', 'Hi! I am Suhail. Ask me anything about ' + bizName + '.')); inp.focus(); };
    p.querySelector('.nj-x').onclick = function () { p.classList.remove('on'); };
    p.querySelector('form').onsubmit = function (e) {
      e.preventDefault(); var q = inp.value.trim(); if (!q) return; inp.value = '';
      add('user', q); hist.push({ role: 'user', content: q });
      var d = add('assistant', '…');
      fetch('/api/agent/' + slug, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages: hist }) }).then(function (r) {
        if (!r.ok || !r.body) throw 0; var rd = r.body.getReader(), dec = new TextDecoder(), acc = '';
        function pump() { return rd.read().then(function (x) { if (x.done) { hist.push({ role: 'assistant', content: acc }); return; } acc += dec.decode(x.value, { stream: true }); d.textContent = acc; ms.scrollTop = ms.scrollHeight; return pump(); }); }
        return pump();
      }).catch(function () { d.textContent = T('معلش، صار خطأ. جرّب كمان مرة أو كلّمنا على الواتساب.', 'Sorry, something went wrong. Try again or message us on WhatsApp.'); });
    };
  }

  // Online payments (Paymob, the owner's own account). najm.pay.checkout(items[, customer]) opens a checkout
  // sheet, then sends the visitor to Paymob's secure page. Buttons with data-najm-pay work with no code.
  var payOn = me.getAttribute('data-pay') === '1';
  var pcss = document.createElement('style');
  pcss.textContent = (payOn ? '' : '[data-najm-pay]{display:none!important}') +
    '.nj-pay{position:fixed;inset:0;z-index:2147483647;background:rgba(14,5,38,.55);backdrop-filter:blur(6px);display:flex;align-items:flex-end;justify-content:center;font-family:"IBM Plex Sans Arabic","Inter Tight",system-ui,sans-serif;direction:' + (isAr ? 'rtl' : 'ltr') + ';animation:njf .2s}' +
    '@keyframes njf{from{opacity:0}}@keyframes nju{from{transform:translateY(40px);opacity:0}}' +
    '.nj-pay form{width:min(460px,100%);max-height:92vh;overflow:auto;background:#fff;color:#1A0B3D;border-radius:26px 26px 0 0;padding:22px 20px 18px;display:flex;flex-direction:column;gap:10px;animation:nju .3s cubic-bezier(.2,.8,.2,1)}' +
    '@media(min-width:640px){.nj-pay{align-items:center}.nj-pay form{border-radius:26px}}' +
    '.nj-pay h3{margin:0 0 2px;font-size:19px;display:flex;align-items:center;gap:8px}.nj-pay .nj-lock{font-size:12px;color:#12B886;font-weight:600}' +
    '.nj-pay .nj-li{background:#F6F4FB;border-radius:16px;padding:10px 14px;font-size:14px}.nj-pay .nj-row{display:flex;justify-content:space-between;gap:10px;padding:5px 0}.nj-pay .nj-row small{color:#8A82A0}' +
    '.nj-pay .nj-tot{border-top:1px dashed #D8D0EA;margin-top:6px;padding-top:8px;font-weight:800;font-size:17px}' +
    '.nj-pay input,.nj-pay textarea{width:100%;border:1px solid #E3DDEF;border-radius:13px;padding:12px 13px;font:inherit;font-size:15px;color:#1A0B3D;background:#fff;outline:none}.nj-pay input:focus,.nj-pay textarea:focus{border-color:#7C4DFF;box-shadow:0 0 0 3px rgba(124,77,255,.15)}' +
    '.nj-pay .nj-go{border:0;border-radius:15px;padding:15px;background:#FCBB00;color:#1A0B3D;font:inherit;font-weight:800;font-size:16px;cursor:pointer}.nj-pay .nj-go[disabled]{opacity:.6;cursor:wait}' +
    '.nj-pay .nj-x2{background:none;border:0;color:#6B6283;font:inherit;cursor:pointer;padding:6px}.nj-pay .nj-er{color:#E5484D;font-size:13px;min-height:16px}' +
    '.nj-pay .nj-pm{display:flex;gap:6px;justify-content:center;color:#8A82A0;font-size:12px}';
  document.head.appendChild(pcss);
  function money(n) { return Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 }); }
  function esc2(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function startPay(items, customer) {
    return post('/api/pay/' + slug, { items: items, customer: customer }).then(function (r) {
      return r.json().then(function (j) { if (!r.ok || !j.url) throw new Error(j.message || 'PAY'); location.href = j.url; return j; });
    });
  }
  najm.pay = {
    enabled: payOn,
    checkout: function (items, customer) {
      if (!payOn) return Promise.reject(new Error('OFF'));
      items = (Array.isArray(items) ? items : [items]).map(function (i) { return { name: i.name || i.title, price: Number(i.price), qty: Math.max(1, parseInt(i.qty || i.quantity || 1, 10)) }; });
      if (customer && customer.name && customer.phone) return startPay(items, customer);
      return new Promise(function (resolve, reject) {
        var total = items.reduce(function (a, i) { return a + i.price * i.qty; }, 0);
        var saved = {}; try { saved = JSON.parse(localStorage.getItem('najm-buyer') || '{}'); } catch (e) {}
        var o = document.createElement('div'); o.className = 'nj-pay';
        o.innerHTML = '<form novalidate><h3>' + T('إتمام الطلب', 'Checkout') + ' <span class="nj-lock">🔒 ' + T('دفع آمن', 'Secure') + '</span></h3>' +
          '<div class="nj-li">' + items.map(function (i) { return '<div class="nj-row"><span>' + esc2(i.name) + ' <small>× ' + i.qty + '</small></span><b dir="ltr">' + money(i.price * i.qty) + '</b></div>'; }).join('') +
          '<div class="nj-row nj-tot"><span>' + T('الإجمالي', 'Total') + '</span><span dir="ltr">' + money(total) + ' EGP</span></div></div>' +
          '<input name="name" autocomplete="name" dir="auto" placeholder="' + T('الاسم', 'Full name') + '" value="' + esc2(saved.name || '') + '">' +
          '<input name="phone" type="tel" inputmode="tel" autocomplete="tel" dir="ltr" placeholder="' + T('رقم الهاتف', 'Phone number') + '" value="' + esc2(saved.phone || '') + '">' +
          '<input name="address" autocomplete="street-address" dir="auto" placeholder="' + T('العنوان (للتوصيل)', 'Address (for delivery)') + '" value="' + esc2(saved.address || '') + '">' +
          '<textarea name="notes" rows="2" dir="auto" placeholder="' + T('ملاحظات (اختياري)', 'Notes (optional)') + '"></textarea>' +
          '<div class="nj-er"></div><button class="nj-go">' + T('ادفع ', 'Pay ') + '<span dir="ltr">' + money(total) + ' EGP</span></button>' +
          '<div class="nj-pm">' + T('بطاقة · محفظة إلكترونية · عبر Paymob', 'Card · mobile wallet · via Paymob') + '</div><button type="button" class="nj-x2">' + T('إلغاء', 'Cancel') + '</button></form>';
        document.body.appendChild(o);
        var f = o.querySelector('form'), er = o.querySelector('.nj-er'), go = o.querySelector('.nj-go');
        var F = function (n) { return f.querySelector('[name="' + n + '"]'); }, fn = F('name'), fp = F('phone'), fa = F('address'), fo = F('notes');
        function close() { o.remove(); reject(new Error('CANCELLED')); }
        o.addEventListener('click', function (e) { if (e.target === o) close(); });
        o.querySelector('.nj-x2').onclick = close;
        (fn.value ? fp.value ? fa : fp : fn).focus();
        f.onsubmit = function (e) {
          e.preventDefault();
          var c = { name: fn.value.trim(), phone: fp.value.trim(), address: fa.value.trim(), notes: fo.value.trim() };
          if (c.name.length < 2 || c.phone.replace(/\D/g, '').length < 9) { er.textContent = T('اكتب الاسم ورقم الهاتف.', 'Enter your name and phone.'); return; }
          try { localStorage.setItem('najm-buyer', JSON.stringify({ name: c.name, phone: c.phone, address: c.address })); } catch (x) {}
          go.disabled = true; go.textContent = T('جارٍ فتح صفحة الدفع…', 'Opening secure checkout…'); er.textContent = '';
          startPay(items, c).then(resolve, function (x) { go.disabled = false; go.innerHTML = T('ادفع ', 'Pay ') + '<span dir="ltr">' + money(total) + ' EGP</span>'; er.textContent = x.message && x.message !== 'PAY' ? x.message : T('تعذّر بدء الدفع، حاول مرة أخرى.', 'Could not start the payment.'); });
        };
      });
    }
  };
  if (payOn) {
    document.addEventListener('click', function (e) {
      var b = e.target && e.target.closest && e.target.closest('[data-najm-pay]');
      if (!b) return;
      e.preventDefault();
      var items;
      try { items = b.getAttribute('data-items') ? JSON.parse(b.getAttribute('data-items')) : [{ name: b.getAttribute('data-name'), price: b.getAttribute('data-price'), qty: b.getAttribute('data-qty') || 1 }]; } catch (x) { return; }
      najm.pay.checkout(items).catch(function () {});
    }, true);
    var unhide = function () { Array.prototype.forEach.call(document.querySelectorAll('[data-najm-pay][hidden]'), function (b) { b.hidden = false; }); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', unhide); else unhide();
  }
  window.dispatchEvent(new Event('najm-pay-ready'));

  // Management systems: PIN + database
  if (kind === 'system') {
    var key = 'najm-pin-' + slug;
    var pin = sessionStorage.getItem(key) || '';
    function call(op, collection, id, data) {
      return post('/api/db/' + slug, { pin: pin, op: op, collection: collection, id: id, data: data }).then(function (r) {
        return r.json().then(function (j) { if (r.status === 401) { sessionStorage.removeItem(key); lock(); throw new Error('PIN'); } if (j.error) throw new Error(j.error); if (j.result && j.result.error === 'forbidden') throw new Error('FORBIDDEN'); return j.result; });
      });
    }
    najm.db = {
      me: { role: 'admin', member: null },
      list: function (c, o) { return call('list', c, null, o && o.member != null ? { _member: String(o.member) } : null); },
      add: function (c, d) { return call('add', c, null, d); },
      update: function (c, id, d) { return call('update', c, id, d); },
      remove: function (c, id) { return call('remove', c, id); },
      members: {
        list: function () { return call('members', 'x'); },
        save: function (d, id) { return call('member_set', 'x', id || null, d).then(function (r) { if (r && r.error) throw new Error(r.error); return r; }); },
        remove: function (id) { return call('member_remove', 'x', id); },
      },
    };
    function who(r) { return r.json().then(function (j) { var x = j && j.result; if (x && x.role) najm.db.me = { role: x.role, member: x.member || null }; }).catch(function () {}); }
    function ready() { window.najmReady = true; window.dispatchEvent(new Event('najm-ready')); }
    function lock() {
      if (document.querySelector('.nj-pin')) return;
      var o = document.createElement('div'); o.className = 'nj-pin';
      o.innerHTML = '<form><div style="font-size:30px">★</div><b style="font-size:20px">' + (bizName || T('السستم', 'System')) + '</b><span style="color:#6b6380;font-size:14px">' + T('اكتب رمز الدخول', 'Enter your PIN') + '</span><input type="password" inputmode="numeric" autocomplete="current-password" maxlength="12"><div class="e"></div><button>' + T('دخول', 'Unlock') + '</button></form>';
      document.body.appendChild(o);
      var f = o.querySelector('form'), i = o.querySelector('input'), er = o.querySelector('.e'); i.focus();
      f.onsubmit = function (e) {
        e.preventDefault(); pin = i.value;
        post('/api/db/' + slug, { pin: pin, op: 'check', collection: 'x' }).then(function (r) {
          if (r.ok) { sessionStorage.setItem(key, pin); who(r).then(function () { o.remove(); ready(); }); } else { er.textContent = T('الرمز غلط', 'Wrong PIN'); i.value = ''; }
        });
      };
    }
    if (pin) post('/api/db/' + slug, { pin: pin, op: 'check', collection: 'x' }).then(function (r) { if (r.ok) who(r).then(ready); else { sessionStorage.removeItem(key); lock(); } });
    else if (document.body) lock(); else document.addEventListener('DOMContentLoaded', lock);
  }
})();
