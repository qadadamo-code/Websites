/* najm runtime: tracking, AI assistant, online payments, customer accounts, system database, PWA. Injected into every published najm site. */
(function () {
  var me = document.currentScript || document.querySelector('script[data-slug]');
  if (!me) return;
  var slug = me.getAttribute('data-slug'), kind = me.getAttribute('data-kind') || 'website';
  var chatOn = me.getAttribute('data-chat') === '1', bizName = me.getAttribute('data-name') || '';
  var isAr = (document.documentElement.lang || 'ar').indexOf('ar') === 0 || document.documentElement.dir === 'rtl';
  var T = function (ar, en) { return isAr ? ar : en; };
  var lastTrack = 0;
  var acctOn = me.getAttribute('data-acct') === '1', lite = me.getAttribute('data-lite') === '1';
  var who = null; // the signed-in customer of this site (customer accounts), when known

  // Headline A/B test the owner started: each visitor keeps one version (A = the page's own headline, B = the owner's
  // alternative); the visit and every order, booking, message or WhatsApp click carry it, so the owner sees which wins.
  var abB = me.getAttribute('data-ab') || '', abK = me.getAttribute('data-abk') || '', ab = '';
  if (abB && abK) try {
    var abKey = 'najm-ab-' + slug + '-' + abK;
    ab = localStorage.getItem(abKey) || '';
    if (ab !== 'a' && ab !== 'b') { ab = Math.random() < 0.5 ? 'a' : 'b'; localStorage.setItem(abKey, ab); }
    if (ab === 'b') { var h1 = document.querySelector('h1'); if (h1) h1.textContent = abB; else ab = ''; }
  } catch (e) { ab = ''; }

  function post(url, body) {
    return fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), keepalive: true });
  }
  var najm = window.najm = window.najm || {};
  najm.track = function (type, data, total) {
    lastTrack = Date.now();
    // analytics tools the owner connected (GA4, Meta, TikTok) hear about orders, bookings and messages too
    try { if (type !== 'visit' && typeof window.najmPixel === 'function') window.najmPixel(type, typeof total === 'number' ? total : null); } catch (e) {}
    // A signed-in customer's order or booking carries the verified phone or email, so it shows on their "My orders" page.
    if (who && type !== 'visit' && data && typeof data === 'object' && !Array.isArray(data)) { var d2 = {}; for (var k in data) d2[k] = data[k]; d2._account = { phone: who.phone || null, email: who.email || null }; data = d2; }
    if (ab && type !== 'visit') { var d3 = {}; if (data && typeof data === 'object' && !Array.isArray(data)) for (var k3 in data) d3[k3] = data[k3]; else if (data != null) d3.value = String(data); d3._ab = ab; data = d3; }
    try { return post('/api/track', { slug: slug, type: type, data: data || {}, total: typeof total === 'number' ? total : null }).catch(function () {}); } catch (e) {}
  };

  // Outside services with the owner's saved keys: najm.call('WEATHER_KEY', {path:'/current', query:{q:'Cairo'}}).
  // Najm adds the key on its server, so it never appears in the page. Resolves with the parsed reply; rejects with
  // an Error whose .status is the HTTP status when the call fails.
  najm.call = function (name, opts) {
    opts = opts || {};
    return fetch('/s/' + slug + '/najm-call/' + encodeURIComponent(String(name || '')), { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ path: opts.path || '', method: opts.method || 'GET', query: opts.query || null, body: opts.body === undefined ? undefined : opts.body }) })
      .then(function (r) {
        var ct = r.headers.get('content-type') || '';
        return (ct.indexOf('json') >= 0 ? r.json() : r.text()).catch(function () { return null; }).then(function (d) {
          if (!r.ok) { var e = new Error((d && d.error) || ('HTTP ' + r.status)); e.status = r.status; e.data = d; throw e; }
          return d;
        });
      });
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
  // Fallback capture for forms: a contact or booking form the page handles itself without telling najm (no najm.track
  // call and no WhatsApp hand-off within a moment of the submit) is still saved for the owner. Only what the visitor
  // typed and sent; never a sign-in form, files, hidden fields, search boxes, najm's own windows or a system's screens.
  function formData(f) {
    var out = {}, n = 0;
    Array.prototype.forEach.call(f.elements || [], function (el) {
      var ty = (el.type || '').toLowerCase(), tag = (el.tagName || '').toLowerCase();
      if (!/^(input|textarea|select)$/.test(tag) || /^(password|hidden|file|submit|button|reset|image)$/.test(ty)) return;
      if ((ty === 'checkbox' || ty === 'radio') && !el.checked) return;
      var ac = (el.getAttribute('autocomplete') || '').toLowerCase();
      if (/cc-|password|one-time-code/.test(ac)) return;
      var v = String(el.value || '').trim(); if (!v || n >= 20) return;
      var lab = el.name || el.id || el.getAttribute('aria-label') || el.placeholder || ('field' + (n + 1));
      out[String(lab).slice(0, 40)] = v.slice(0, ty === 'textarea' || tag === 'textarea' ? 2000 : 200); n++;
    });
    return n ? out : null;
  }
  if (kind !== 'system') document.addEventListener('submit', function (e) {
    var f = e.target;
    if (!f || !f.elements || (f.closest && f.closest('.nj-pay,[id^="nj-"],[class^="nj-"],[data-najm-skip]')) || f.getAttribute('role') === 'search' || f.querySelector('input[type="search"],input[type="password"]')) return;
    var at = Date.now(), d = formData(f);
    if (!d || Object.keys(d).length < 2) return;
    var txt = (f.textContent || '').slice(0, 2000) + ' ' + Object.keys(d).join(' ');
    setTimeout(function () {
      if (lastTrack >= at) return; // the page told najm itself, or handed the message to WhatsApp
      d.auto = true; d.path = location.pathname.slice(0, 120);
      najm.track(/حجز|موعد|book|appointment|reserv/i.test(txt) ? 'booking' : 'contact', d, null);
    }, 1500);
  }, true);
  var _open = window.open;
  window.open = function (u) { if (u) capture(String(u)); return _open.apply(window, arguments); };

  // One visit per session (for reports)
  if (!lite) try { if (!sessionStorage.getItem('najm-v-' + slug)) { sessionStorage.setItem('najm-v-' + slug, '1'); post('/api/track', { slug: slug, type: 'visit', data: ab ? { ref: document.referrer.slice(0, 200), path: location.pathname, w: window.innerWidth, ab: ab } : { ref: document.referrer.slice(0, 200), path: location.pathname, w: window.innerWidth } }).catch(function () {}); } } catch (e) {}

  // Site health for the owner: script errors (a few per visit) and speed (Core Web Vitals), sent with no personal data.
  if (!lite) try {
    var errs = 0, seen = {};
    var report = function (msg, src) {
      msg = String(msg || '').slice(0, 300); if (!msg || seen[msg] || errs >= 3 || /najm-runtime|Script error\.?$/.test(msg + src)) return;
      seen[msg] = 1; errs++;
      post('/api/health/' + slug, { kind: 'error', data: { msg: msg, src: String(src || '').slice(0, 300) } }).catch(function () {});
    };
    window.addEventListener('error', function (e) { if (e && e.message) report(e.message, e.filename || ''); });
    window.addEventListener('unhandledrejection', function (e) { var r = e && e.reason; report('Unhandled: ' + (r && r.message ? r.message : String(r)), ''); });
    if (window.PerformanceObserver && Math.random() < 0.5) {
      var vit = { lcp: null, cls: 0, inp: null, ttfb: null, m: window.innerWidth < 768 ? 1 : 0 }, sent = false;
      try { var nav = performance.getEntriesByType('navigation')[0]; if (nav) vit.ttfb = Math.round(nav.responseStart); } catch (x) {}
      try { new PerformanceObserver(function (l) { var es = l.getEntries(); if (es.length) vit.lcp = Math.round(es[es.length - 1].startTime); }).observe({ type: 'largest-contentful-paint', buffered: true }); } catch (x) {}
      try { new PerformanceObserver(function (l) { l.getEntries().forEach(function (e) { if (!e.hadRecentInput) vit.cls += e.value; }); }).observe({ type: 'layout-shift', buffered: true }); } catch (x) {}
      try { new PerformanceObserver(function (l) { l.getEntries().forEach(function (e) { if (e.interactionId && (vit.inp == null || e.duration > vit.inp)) vit.inp = Math.round(e.duration); }); }).observe({ type: 'event', buffered: true, durationThreshold: 40 }); } catch (x) {}
      var flush = function () { if (sent || vit.lcp == null) return; sent = true; vit.cls = Math.round(vit.cls * 1000) / 1000; post('/api/health/' + slug, { kind: 'vitals', data: vit }).catch(function () {}); };
      document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(); });
      window.addEventListener('pagehide', flush);
    }
  } catch (e) {}

  // Heatmaps for the owner: where visitors click (share of the page width, pixels from the top) and how far they
  // scroll, sent once when the visit ends. Half of the visits, no personal data.
  if (!lite && Math.random() < 0.5) try {
    var hc = [], hd = 0, hsent = false;
    var docH = function () { return Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0); };
    document.addEventListener('click', function (e) {
      if (hc.length >= 40) return;
      var w = Math.max(document.documentElement.scrollWidth, 1);
      hc.push([Math.max(0, Math.min(1000, Math.round(e.pageX / w * 1000))), Math.max(0, Math.min(40000, Math.round(e.pageY)))]);
    }, true);
    var depth = function () { var h = docH(), v = window.innerHeight, p = h <= v ? 100 : Math.round((window.scrollY + v) / h * 100); if (p > hd) hd = Math.min(100, p); };
    window.addEventListener('scroll', depth, { passive: true }); setTimeout(depth, 1500);
    var hflush = function () {
      if (hsent) return; hsent = true;
      var path = location.pathname.replace(new RegExp('^/s/' + slug), '') || '/';
      post('/api/health/' + slug, { kind: 'heat', data: { path: path.slice(0, 120), m: window.innerWidth < 768 ? 1 : 0, c: hc, d: hd } }).catch(function () {});
    };
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') hflush(); });
    window.addEventListener('pagehide', hflush);
  } catch (e) {}

  // PWA: installable on phones
  if (!lite && 'serviceWorker' in navigator) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('/s/' + slug + '/sw.js', { scope: '/s/' + slug }).catch(function () {}); });
  }

  var css = document.createElement('style');
  css.textContent =
    '.nj-fab{position:fixed;bottom:88px;' + (isAr ? 'left' : 'right') + ':18px;z-index:2147483645;width:56px;height:56px;border-radius:50%;border:0;cursor:pointer;background:linear-gradient(140deg,#3A0F8C,#1A0B3D);color:#FCBB00;box-shadow:0 12px 30px rgba(26,11,61,.45);display:grid;place-items:center}' +
    '.nj-panel{position:fixed;bottom:156px;' + (isAr ? 'left' : 'right') + ':18px;z-index:2147483645;width:min(360px,calc(100vw - 36px));height:min(520px,calc(100vh - 190px));background:#fff;color:#1A0B3D;border-radius:22px;box-shadow:0 30px 80px rgba(0,0,0,.3);display:none;flex-direction:column;overflow:hidden;font-family:"IBM Plex Sans Arabic","Inter Tight",system-ui,sans-serif;direction:' + (isAr ? 'rtl' : 'ltr') + '}' +
    '.nj-mic{border:0;background:#F1EDFA;color:#3A0F8C;border-radius:12px;width:40px;display:grid;place-items:center;cursor:pointer}.nj-mic.on{background:#E5484D;color:#fff}.nj-panel.on{display:flex}.nj-hd{padding:14px 16px;background:linear-gradient(140deg,#3A0F8C,#1A0B3D);color:#fff;display:flex;align-items:center;gap:10px}.nj-hd b{font-size:15px}.nj-hd small{display:block;opacity:.7;font-size:12px}' +
    '.nj-av{width:34px;height:34px;border-radius:50%;background:#FCBB00;color:#1A0B3D;display:grid;place-items:center;font-weight:800}.nj-x{margin-inline-start:auto;background:none;border:0;color:#fff;font-size:22px;cursor:pointer}' +
    '.nj-ms{flex:1;overflow:auto;padding:14px;display:flex;flex-direction:column;gap:8px;background:#f6f4fb}.nj-m{max-width:85%;padding:9px 12px;border-radius:14px;font-size:14px;line-height:1.6;white-space:pre-wrap}' +
    '.nj-m.u{align-self:flex-end;background:#3A0F8C;color:#fff}.nj-m.a{align-self:flex-start;background:#fff;border:1px solid #ebe6f5}' +
    '.nj-in{display:flex;gap:8px;padding:10px;border-top:1px solid #eee;background:#fff}.nj-in input{flex:1;border:1px solid #e3ddef;border-radius:12px;padding:10px 12px;font:inherit;font-size:14px;outline:none;color:#1A0B3D;background:#fff}.nj-in button{border:0;border-radius:12px;background:#FCBB00;color:#1A0B3D;font-weight:700;padding:0 14px;cursor:pointer}' +
    '.nj-pin{position:fixed;inset:0;z-index:2147483647;background:linear-gradient(140deg,#3A0F8C,#0E0526);display:grid;place-items:center;font-family:"IBM Plex Sans Arabic","Inter Tight",system-ui,sans-serif;direction:' + (isAr ? 'rtl' : 'ltr') + '}' +
    '.nj-pin form{background:#fff;color:#1A0B3D;border-radius:24px;padding:28px;width:min(340px,90vw);display:flex;flex-direction:column;gap:12px;text-align:center}.nj-pin input{font-size:24px;letter-spacing:.4em;text-align:center;padding:12px;border-radius:14px;border:1px solid #ddd}.nj-pin button{padding:13px;border:0;border-radius:14px;background:#FCBB00;font-weight:800;font-size:16px;cursor:pointer}.nj-pin .e{color:#e5484d;font-size:13px;min-height:18px}';
  document.head.appendChild(css);

  // AI customer assistant
  if (chatOn && !lite) {
    var hist = [];
    var fab = document.createElement('button'); fab.className = 'nj-fab'; fab.setAttribute('aria-label', T('اسأل المساعد', 'Ask the assistant'));
    fab.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>';
    var p = document.createElement('div'); p.className = 'nj-panel';
    p.innerHTML = '<div class="nj-hd"><div class="nj-av">' + T('س', 'S') + '</div><div><b>' + T('سهيل', 'Suhail') + '</b><small>' + T('مساعد ', 'Assistant · ') + esc2(bizName) + '</small></div><button class="nj-x" aria-label="close">×</button></div><div class="nj-ms"></div><form class="nj-in"><input dir="auto" placeholder="' + T('اسأل عن الأسعار، المواعيد، التوصيل…', 'Ask about prices, hours, delivery…') + '"><button type="button" class="nj-mic" aria-label="' + T('تحدّث', 'Speak') + '" hidden><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button><button>' + T('إرسال', 'Send') + '</button></form>';
    document.body.appendChild(fab); document.body.appendChild(p);
    var ms = p.querySelector('.nj-ms'), inp = p.querySelector('input');
    function add(role, text) { var d = document.createElement('div'); d.className = 'nj-m ' + (role === 'user' ? 'u' : 'a'); d.textContent = text; ms.appendChild(d); ms.scrollTop = ms.scrollHeight; return d; }
    // The conversation is kept for the business's team: this visitor's own random key opens it again after a reload,
    // and brings the team's answers when a person takes the conversation over from the assistant.
    var vid = '', lastId = 0, seen = {}, restored = false, pollT = null, activeAt = 0, humanTold = false;
    try {
      var vk = 'nj_vid_' + slug; vid = localStorage.getItem(vk) || '';
      if (!/^[A-Za-z0-9_-]{20,64}$/.test(vid)) {
        vid = ''; var rb = new Uint8Array(24); (window.crypto || window.msCrypto).getRandomValues(rb);
        for (var ri = 0; ri < rb.length; ri++) vid += 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'.charAt(rb[ri] % 64);
        localStorage.setItem(vk, vid); restored = true; // a new visitor has nothing to restore
      }
    } catch (er) { vid = ''; }
    function feed(after, cb) {
      if (!vid) return;
      fetch('/api/agent/' + slug + '?vid=' + vid + '&after=' + after, { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (j && j.msgs) cb(j); }).catch(function () {});
    }
    function take(j, all) {
      for (var i = 0; i < j.msgs.length; i++) {
        var m = j.msgs[i]; if (seen[m.id]) continue; seen[m.id] = 1; if (m.id > lastId) lastId = m.id;
        if (!all && m.by !== 'agent' && m.by !== 'system') continue;
        var role = m.by === 'customer' ? 'user' : 'assistant';
        add(role, m.body); if (m.by !== 'system') hist.push({ role: role, content: m.body });
      }
    }
    function poll() {
      if (pollT || !vid) return;
      pollT = setInterval(function () {
        if (Date.now() - activeAt > 15 * 60000) { clearInterval(pollT); pollT = null; return; }
        if (!p.classList.contains('on') || document.hidden) return;
        feed(lastId, function (j) { take(j, false); });
      }, 6000);
    }
    fab.onclick = function () {
      p.classList.toggle('on');
      if (!restored && vid) {
        restored = true;
        feed(-1, function (j) {
          if (j.msgs.length && !hist.length) { ms.innerHTML = ''; take(j, true); activeAt = Date.now(); poll(); }
        });
      }
      if (!hist.length && !ms.children.length) add('assistant', T('أهلاً! أنا سهيل، بقدر أساعدك بأي سؤال عن ' + bizName + '.', 'Hi! I am Suhail. Ask me anything about ' + bizName + '.'));
      inp.focus();
    };
    p.querySelector('.nj-x').onclick = function () { p.classList.remove('on'); };
    // voice: the visitor speaks the question and hears the answer (browsers with speech recognition only)
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition, mic = p.querySelector('.nj-mic'), spoke = false;
    var vlang = isAr ? 'ar-EG' : 'en-US';
    function say(text) { try { if (!window.speechSynthesis || !text) return; var u = new SpeechSynthesisUtterance(text.slice(0, 600)); u.lang = vlang; var vs = speechSynthesis.getVoices().filter(function (v) { return v.lang && v.lang.slice(0, 2) === vlang.slice(0, 2); }); if (vs[0]) u.voice = vs[0]; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (er) { /* no voice */ } }
    if (SR && mic) {
      mic.hidden = false;
      mic.onclick = function () {
        try {
          var rec = new SR(); rec.lang = vlang; rec.interimResults = false; rec.maxAlternatives = 1;
          mic.classList.add('on');
          rec.onresult = function (ev) { var tx = ev.results[0][0].transcript; inp.value = tx; spoke = true; p.querySelector('form').requestSubmit ? p.querySelector('form').requestSubmit() : p.querySelector('form').onsubmit({ preventDefault: function () {} }); };
          rec.onend = function () { mic.classList.remove('on'); }; rec.onerror = function () { mic.classList.remove('on'); };
          rec.start();
        } catch (er) { mic.classList.remove('on'); }
      };
    }
    p.querySelector('form').onsubmit = function (e) {
      e.preventDefault(); var q = inp.value.trim(); if (!q) return; inp.value = '';
      var viaVoice = spoke; spoke = false;
      add('user', q); hist.push({ role: 'user', content: q });
      var d = add('assistant', '…');
      activeAt = Date.now(); restored = true;
      fetch('/api/agent/' + slug, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(vid ? { messages: hist, vid: vid } : { messages: hist }) }).then(function (r) {
        if (r.ok && r.headers.get('x-najm-mode') === 'human') {
          // a person from the team is answering: no automatic reply, their answer arrives here
          if (d.parentNode) d.parentNode.removeChild(d);
          if (!humanTold) { humanTold = true; var hn = add('assistant', T('وصلت رسالتك، وسيرد عليك أحد أفراد الفريق هنا.', 'Your message arrived. A team member will answer you here.')); hn.style.opacity = '.75'; }
          poll(); return;
        }
        poll();
        if (!r.ok || !r.body) throw 0; var rd = r.body.getReader(), dec = new TextDecoder(), acc = '';
        function pump() { return rd.read().then(function (x) { if (x.done) { hist.push({ role: 'assistant', content: acc }); if (viaVoice) say(acc); return; } acc += dec.decode(x.value, { stream: true }); d.textContent = acc; ms.scrollTop = ms.scrollHeight; return pump(); }); }
        return pump();
      }).catch(function () { d.textContent = T('معلش، صار خطأ. جرّب كمان مرة أو كلّمنا على الواتساب.', 'Sorry, something went wrong. Try again or message us on WhatsApp.'); });
    };
  }

  // Online payments (Paymob, the owner's own account). najm.pay.checkout(items[, customer]) opens a checkout
  // sheet, then sends the visitor to Paymob's secure page. Buttons with data-najm-pay work with no code.
  var payOn = me.getAttribute('data-pay') === '1', codOn = me.getAttribute('data-cod') === '1', stripeOn = me.getAttribute('data-stripe') === '1', paypalOn = me.getAttribute('data-paypal') === '1', shopOn = payOn || codOn || stripeOn || paypalOn;
  var CUR = /^[A-Z]{3}$/.test(me.getAttribute('data-cur') || '') ? me.getAttribute('data-cur') : 'EGP', remindOn = me.getAttribute('data-remind') === '1';
  var pcss = document.createElement('style');
  pcss.textContent = (shopOn ? '' : '[data-najm-pay]{display:none!important}') +
    '.nj-pay{position:fixed;inset:0;z-index:2147483647;background:rgba(14,5,38,.55);backdrop-filter:blur(6px);display:flex;align-items:flex-end;justify-content:center;font-family:"IBM Plex Sans Arabic","Inter Tight",system-ui,sans-serif;direction:' + (isAr ? 'rtl' : 'ltr') + ';animation:njf .2s}' +
    '@keyframes njf{from{opacity:0}}@keyframes nju{from{transform:translateY(40px);opacity:0}}' +
    '.nj-pay form{width:min(460px,100%);max-height:92vh;overflow:auto;background:#fff;color:#1A0B3D;border-radius:26px 26px 0 0;padding:22px 20px 18px;display:flex;flex-direction:column;gap:10px;animation:nju .3s cubic-bezier(.2,.8,.2,1)}' +
    '@media(min-width:640px){.nj-pay{align-items:center}.nj-pay form{border-radius:26px}}' +
    '.nj-pay h3{margin:0 0 2px;font-size:19px;display:flex;align-items:center;gap:8px}.nj-pay .nj-lock{font-size:12px;color:#12B886;font-weight:600}' +
    '.nj-pay .nj-li{background:#F6F4FB;border-radius:16px;padding:10px 14px;font-size:14px}.nj-pay .nj-row{display:flex;justify-content:space-between;gap:10px;padding:5px 0}.nj-pay .nj-row small{color:#8A82A0}' +
    '.nj-pay .nj-tot{border-top:1px dashed #D8D0EA;margin-top:6px;padding-top:8px;font-weight:800;font-size:17px}' +
    '.nj-pay input,.nj-pay textarea,.nj-pay select{width:100%;border:1px solid #E3DDEF;border-radius:13px;padding:12px 13px;font:inherit;font-size:15px;color:#1A0B3D;background:#fff;outline:none}.nj-pay input:focus,.nj-pay textarea:focus,.nj-pay select:focus{border-color:#7C4DFF;box-shadow:0 0 0 3px rgba(124,77,255,.15)}' +
    '.nj-pay .nj-cp{display:flex;gap:6px}.nj-pay .nj-cp button{border:1px solid #E3DDEF;background:#F6F4FB;border-radius:13px;padding:0 14px;font:inherit;cursor:pointer;color:#1A0B3D}' +
    '.nj-pay .nj-mt{display:flex;gap:6px}.nj-pay .nj-mt label{flex:1;display:flex;gap:6px;align-items:center;justify-content:center;border:1px solid #E3DDEF;border-radius:13px;padding:11px;cursor:pointer;font-size:14px}.nj-pay .nj-mt input{width:auto}.nj-pay .nj-mt label.on{border-color:#7C4DFF;background:#F3EEFF}' +
    '.nj-pay .nj-go{border:0;border-radius:15px;padding:15px;background:#FCBB00;color:#1A0B3D;font:inherit;font-weight:800;font-size:16px;cursor:pointer}.nj-pay .nj-go[disabled]{opacity:.6;cursor:wait}' +
    '.nj-pay .nj-x2{background:none;border:0;color:#6B6283;font:inherit;cursor:pointer;padding:6px}.nj-pay .nj-er{color:#E5484D;font-size:13px;min-height:16px}.nj-pay .nj-ok{color:#12B886;font-size:13px}' +
    '.nj-pay .nj-pm{display:flex;gap:6px;justify-content:center;color:#8A82A0;font-size:12px}';
  document.head.appendChild(pcss);
  function money(n) { return Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 }); }
  function esc2(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function payCall(body) {
    return post('/api/pay/' + slug, body).then(function (r) { return r.json().then(function (j) { if (!r.ok) { var x = new Error(j.message || 'PAY'); x.code = j.error; x.items = j.items; throw x; } return j; }); });
  }
  function startPay(items, customer, extra) {
    extra = extra || {};
    return payCall({ items: items, customer: customer, coupon: extra.coupon || '', zone: extra.zone || '', method: extra.method || (payOn ? 'card' : stripeOn ? 'stripe' : paypalOn ? 'paypal' : 'cod') }).then(function (j) {
      location.href = j.url || j.order; return j;
    });
  }
  // Product catalogue (when the owner keeps products in the store panel): the page arrives with the list as JSON.
  // najm.catalog.list() gives the products on sale; najm.catalog.price(name[, option]) the price the checkout charges.
  var catRows = [], catBy = {};
  function nkey(t) { return String(t == null ? '' : t).replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x660); }).replace(/\u0640/g, '').replace(/\s+/g, ' ').trim().toLowerCase(); }
  try { var catEl = document.getElementById('najm-catalog'); if (catEl) { catRows = JSON.parse(catEl.textContent || '[]'); if (!Array.isArray(catRows)) catRows = []; } } catch (e) { catRows = []; }
  catRows.forEach(function (r) { if (r && r.key) catBy[r.key] = r; });
  najm.catalog = {
    list: function (collection) {
      var c = nkey(collection);
      return catRows.filter(function (r) { return !c || (r.collections || []).some(function (x) { return nkey(x) === c; }); }).map(function (r) {
        var imgs = (r.images || []).slice(); if (r.image && imgs.indexOf(r.image) < 0) imgs.unshift(r.image);
        return { name: r.name, price: r.price, compareAt: r.compare_at || null, image: r.image || imgs[0] || null, images: imgs, collections: (r.collections || []).slice(), category: r.category || null, sku: r.sku || null, options: (r.options || []).slice() };
      });
    },
    // the owner's collections (e.g. "عروض الشتاء") in the order they first appear, for filter chips or sections
    collections: function () { var seen = {}, out = []; catRows.forEach(function (r) { (r.collections || []).forEach(function (x) { var k = nkey(x); if (k && !seen[k]) { seen[k] = 1; out.push(x); } }); }); return out; },
    price: function (name, option) {
      var r = catBy[nkey(name)]; if (!r) return null;
      var v = nkey(option), o = v ? (r.options || []).filter(function (x) { return nkey(x.label) === v && x.price != null; })[0] : null;
      return o ? o.price : r.price;
    }
  };
  najm.pay = {
    enabled: shopOn, card: payOn, cod: codOn, stripe: stripeOn, paypal: paypalOn, currency: CUR,
    quote: function (items, coupon, zone) { return payCall({ action: 'quote', items: items, coupon: coupon || '', zone: zone || '' }); },
    checkout: function (items, customer) {
      if (!shopOn) return Promise.reject(new Error('OFF'));
      items = (Array.isArray(items) ? items : [items]).map(function (i) { var x = { name: i.name || i.title, price: Number(i.price), qty: Math.max(1, parseInt(i.qty || i.quantity || 1, 10)) }; var v = String(i.variant || i.option || '').trim(); if (v) x.variant = v.slice(0, 60); var cp = najm.catalog.price(x.name, v); if (cp != null) { if (isFinite(x.price) && Math.abs(cp - x.price) > 0.004) x.was = x.price; x.price = cp; } return x; });
      if (customer && customer.name && customer.phone && customer.method) return startPay(items, customer, customer);
      return new Promise(function (resolve, reject) {
        var total = items.reduce(function (a, i) { return a + i.price * i.qty; }, 0), q = null, method = payOn ? 'card' : stripeOn ? 'stripe' : paypalOn ? 'paypal' : 'cod';
        var M = [];
        if (payOn) M.push(['card', T('بطاقة أو محفظة', 'Card or wallet')]);
        if (stripeOn) M.push(['stripe', payOn ? T('بطاقة دولية', 'International card') : T('بطاقة', 'Card')]);
        if (paypalOn) M.push(['paypal', 'PayPal']);
        if (codOn) M.push(['cod', T('الدفع عند الاستلام', 'Cash on delivery')]);
        try { localStorage.removeItem('najm-buyer'); } catch (e) {}
        var o = document.createElement('div'); o.className = 'nj-pay';
        o.innerHTML = '<form novalidate><h3>' + T('إتمام الطلب', 'Checkout') + (payOn || stripeOn || paypalOn ? ' <span class="nj-lock">🔒 ' + T('دفع آمن', 'Secure') + '</span>' : '') + '</h3>' +
          '<div class="nj-li"><div class="nj-lines">' + items.map(function (i) { return '<div class="nj-row"><span>' + esc2(i.name) + (i.variant ? ' <small>(' + esc2(i.variant) + ')</small>' : '') + ' <small>× ' + i.qty + '</small></span><b dir="ltr">' + money(i.price * i.qty) + '</b></div>' + (i.was != null ? '<div class="nj-row" role="status" style="color:#B45309;font-size:13px"><span>' + T('تغيّر سعر هذا المنتج: كان ', 'The price of this item changed: it was ') + '<span dir="ltr">' + money(i.was) + '</span>' + T(' وصار ', ' and is now ') + '<span dir="ltr">' + money(i.price) + '</span></span></div>' : ''); }).join('') + '</div>' +
          '<div class="nj-extra"></div><div class="nj-row nj-tot"><span>' + T('الإجمالي', 'Total') + '</span><span dir="ltr" class="nj-t">' + money(total) + ' ' + CUR + '</span></div></div>' +
          '<select name="zone" hidden></select>' +
          '<div class="nj-cp"><input name="coupon" dir="ltr" autocomplete="off" placeholder="' + T('كود خصم (اختياري)', 'Discount code (optional)') + '"><button type="button" class="nj-ap">' + T('تطبيق', 'Apply') + '</button></div><div class="nj-cm"></div>' +
          '<input name="name" autocomplete="name" dir="auto" placeholder="' + T('الاسم', 'Full name') + '">' +
          '<input name="phone" type="tel" inputmode="tel" autocomplete="tel" dir="ltr" placeholder="' + T('رقم الهاتف', 'Phone number') + '">' +
          '<input name="email" type="email" autocomplete="email" dir="ltr" placeholder="' + T('البريد الإلكتروني (اختياري)', 'Email (optional)') + '">' +
          '<input name="address" autocomplete="street-address" dir="auto" placeholder="' + T('العنوان (للتوصيل)', 'Address (for delivery)') + '">' +
          '<textarea name="notes" rows="2" dir="auto" placeholder="' + T('ملاحظات (اختياري)', 'Notes (optional)') + '"></textarea>' +
          (M.length > 1 ? '<div class="nj-mt">' + M.map(function (m, k) { return '<label' + (k ? '' : ' class="on"') + '><input type="radio" name="m" value="' + m[0] + '"' + (k ? '' : ' checked') + '>' + m[1] + '</label>'; }).join('') + '</div>' : '') +
          (remindOn && (payOn || stripeOn || paypalOn) ? '<label class="nj-rm" style="display:flex;gap:8px;align-items:center;font-size:13px;color:#6B6283"><input type="checkbox" name="remind" style="width:auto"> ' + T('ذكّرني مرة واحدة بالبريد إن لم أكمل الدفع', 'Email me once if I do not finish paying') + '</label>' : '') +
          '<div class="nj-er"></div><button class="nj-go"></button>' +
          '<div class="nj-pm"></div><button type="button" class="nj-x2">' + T('إلغاء', 'Cancel') + '</button></form>';
        document.body.appendChild(o);
        var f = o.querySelector('form'), er = o.querySelector('.nj-er'), go = o.querySelector('.nj-go'), cm = o.querySelector('.nj-cm');
        var F = function (n) { return f.querySelector('[name="' + n + '"]'); }, fn = F('name'), fp = F('phone'), fa = F('address'), fo = F('notes'), fz = F('zone'), fc = F('coupon');
        function label() {
          var t = q ? q.total : total; go.innerHTML = (method === 'cod' ? T('أكّد الطلب ', 'Place order ') : T('ادفع ', 'Pay ')) + '<span dir="ltr">' + money(t) + ' ' + CUR + '</span>';
          o.querySelector('.nj-pm').textContent = method === 'card' ? T('بطاقة · محفظة إلكترونية · عبر Paymob', 'Card · mobile wallet · via Paymob') : method === 'stripe' ? T('بطاقة · عبر Stripe', 'Card · via Stripe') : method === 'paypal' ? T('حساب PayPal أو بطاقة · عبر PayPal', 'PayPal account or card · via PayPal') : T('الدفع نقداً عند الاستلام', 'Pay in cash on delivery');
          var rm = o.querySelector('.nj-rm'); if (rm) rm.style.display = method === 'cod' ? 'none' : 'flex';
        }
        function show() {
          var x = '';
          if (q) {
            if (q.discount > 0) x += '<div class="nj-row"><span>' + T('خصم', 'Discount') + (q.coupon ? ' (' + esc2(q.coupon) + ')' : '') + '</span><b dir="ltr">-' + money(q.discount) + '</b></div>';
            if (q.zones && q.zones.length) x += '<div class="nj-row"><span>' + T('التوصيل', 'Delivery') + '</span><b dir="ltr">' + (q.zone ? (q.shipping > 0 ? money(q.shipping) : T('مجاناً', 'Free')) : '—') + '</b></div>';
            if (q.tax > 0) x += '<div class="nj-row"><span>' + T('الضريبة', 'Tax') + '</span><b dir="ltr">' + money(q.tax) + '</b></div>';
            o.querySelector('.nj-t').textContent = money(q.total) + ' ' + CUR;
          }
          o.querySelector('.nj-extra').innerHTML = x; label();
        }
        function refresh() {
          return najm.pay.quote(items, fc.value.trim(), fz.value).then(function (j) {
            q = j;
            if (j.zones && j.zones.length && fz.hidden) { fz.hidden = false; fz.innerHTML = '<option value="">' + T('اختر منطقة التوصيل', 'Choose delivery area') + '</option>' + j.zones.map(function (z) { return '<option>' + esc2(z.name) + '</option>'; }).join(''); }
            cm.className = j.couponError ? 'nj-er' : 'nj-ok';
            cm.textContent = fc.value.trim() ? (j.couponError ? T('كود الخصم غير صالح أو انتهى.', 'This code is not valid.') : T('تم تطبيق الخصم.', 'Discount applied.')) : '';
            er.textContent = j.stock && j.stock.length ? T('غير متوفر حالياً: ', 'Out of stock: ') + j.stock.join('، ') : j.error === 'MIN' ? T('الحد الأدنى للطلب ', 'Minimum order ') + money(j.minOrder) + ' ' + CUR : '';
            show();
          }).catch(function (x) { if (x.code === 'PRICE') er.textContent = x.message; });
        }
        label(); refresh();
        fz.onchange = refresh; o.querySelector('.nj-ap').onclick = refresh;
        Array.prototype.forEach.call(f.querySelectorAll('[name="m"]'), function (r) { r.onchange = function () { method = r.value; Array.prototype.forEach.call(f.querySelectorAll('.nj-mt label'), function (l) { l.classList.toggle('on', l.contains(f.querySelector('[name="m"]:checked'))); }); label(); }; });
        function close() { o.remove(); reject(new Error('CANCELLED')); }
        o.addEventListener('click', function (e) { if (e.target === o) close(); });
        o.querySelector('.nj-x2').onclick = close;
        fn.focus();
        f.onsubmit = function (e) {
          e.preventDefault();
          var fe = F('email'), fr = F('remind');
          var c = { name: fn.value.trim(), phone: fp.value.trim(), email: fe.value.trim(), address: fa.value.trim(), notes: fo.value.trim() };
          if (fr && fr.checked && method !== 'cod') { if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email)) { er.textContent = T('اكتب بريدك الإلكتروني ليصلك التذكير.', 'Enter your email for the reminder.'); return; } c.remind = true; }
          if (c.name.length < 2 || c.phone.replace(/\D/g, '').length < 9) { er.textContent = T('اكتب الاسم ورقم الهاتف.', 'Enter your name and phone.'); return; }
          if (!fz.hidden && !fz.value) { er.textContent = T('اختر منطقة التوصيل.', 'Choose the delivery area.'); return; }
          if (method === 'cod' && c.address.length < 5) { er.textContent = T('اكتب عنوان التوصيل.', 'Enter the delivery address.'); return; }
          go.disabled = true; go.textContent = method === 'cod' ? T('جارٍ تأكيد الطلب…', 'Placing your order…') : T('جارٍ فتح صفحة الدفع…', 'Opening secure checkout…'); er.textContent = '';
          startPay(items, c, { coupon: fc.value.trim(), zone: fz.value, method: method }).then(resolve, function (x) { go.disabled = false; label(); er.textContent = x.message && x.message !== 'PAY' ? x.message : T('تعذّر إتمام الطلب، حاول مرة أخرى.', 'Could not place the order.'); });
        };
      });
    }
  };
  // Options (size, colour): inside an element with data-najm-product, every field marked data-najm-option is read
  // when its pay button is pressed and joined as "Red / L". An empty required option stops the checkout.
  function pickedOptions(b) {
    var box = b.closest && b.closest('[data-najm-product]'); if (!box) return '';
    var out = [], missing = false;
    Array.prototype.forEach.call(box.querySelectorAll('[data-najm-option]'), function (f) {
      var v = '';
      if (f.type === 'radio' || f.type === 'checkbox') { if (!f.checked) return; v = f.value; } else v = f.value;
      v = String(v || '').trim();
      if (v) out.push(v); else if (f.required) { missing = true; try { f.focus(); } catch (e) {} }
    });
    return missing ? null : out.join(' / ');
  }
  if (shopOn) {
    document.addEventListener('click', function (e) {
      var b = e.target && e.target.closest && e.target.closest('[data-najm-pay]');
      if (!b) return;
      e.preventDefault();
      var items;
      try { items = b.getAttribute('data-items') ? JSON.parse(b.getAttribute('data-items')) : [{ name: b.getAttribute('data-name'), price: b.getAttribute('data-price'), qty: b.getAttribute('data-qty') || 1, variant: b.getAttribute('data-variant') || pickedOptions(b) }]; } catch (x) { return; }
      if (items.length === 1 && items[0].variant === null) { b.dispatchEvent(new CustomEvent('najm-option-missing', { bubbles: true })); return; }
      najm.pay.checkout(items).catch(function () {});
    }, true);
    var unhide = function () { Array.prototype.forEach.call(document.querySelectorAll('[data-najm-pay][hidden]'), function (b) { b.hidden = false; }); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', unhide); else unhide();
  }
  window.dispatchEvent(new Event('najm-pay-ready'));


  // Customer accounts (switched on by the owner): sign in with a one-time code sent by WhatsApp or email.
  // najm.account.me() -> customer or null, najm.account.signIn() opens the built-in sheet, najm.account.signOut().
  // Elements with data-najm-account (hidden by default) become the account link; otherwise a small button is added.
  var AAPI = '/s/' + slug + '/account/api', APAGE = '/s/' + slug + '/account';
  var chans = { wa: false, email: false, google: false }, mePromise = null;
  function aget(a) { return fetch(AAPI + '?a=' + a, { credentials: 'same-origin', cache: 'no-store' }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'ERR'); return j; }); }); }
  function apost(b) { return fetch(AAPI, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(function (r) { return r.json().then(function (j) { if (!r.ok) { var e = new Error(j.error || 'ERR'); e.left = j.left; throw e; } return j; }); }); }
  function setWho(c) { who = c || null; paint(); try { window.dispatchEvent(new CustomEvent('najm-account', { detail: who })); } catch (e) {} return who; }
  var acss = document.createElement('style');
  acss.textContent = (acctOn ? '' : '[data-najm-account]{display:none!important}') +
    '.nj-acb{position:fixed;bottom:' + (chatOn ? 154 : 88) + 'px;' + (isAr ? 'left' : 'right') + ':23px;z-index:2147483644;width:46px;height:46px;border-radius:50%;border:2px solid #fff;cursor:pointer;background:#fff;color:#3A0F8C;box-shadow:0 10px 26px rgba(26,11,61,.3);display:grid;place-items:center;font:800 17px "IBM Plex Sans Arabic","Inter Tight",system-ui,sans-serif;padding:0}' +
    '.nj-acb.in{background:#FCBB00;color:#1A0B3D}.nj-acb:focus-visible{outline:3px solid #7C4DFF;outline-offset:2px}' +
    '.nj-acc .nj-tabs{display:flex;gap:6px;background:#F1EDF9;border-radius:14px;padding:4px}.nj-acc .nj-tabs button{flex:1;border:0;background:none;border-radius:11px;padding:9px;font:inherit;font-size:14px;font-weight:700;color:#6B6283;cursor:pointer}.nj-acc .nj-tabs button.on{background:#fff;color:#1A0B3D;box-shadow:0 2px 8px rgba(26,11,61,.12)}' +
    '.nj-acc .nj-sub{margin:0;color:#6B6283;font-size:14px;line-height:1.7}.nj-acc .nj-code{font-size:26px;letter-spacing:.5em;text-align:center;font-weight:700}' +
    '.nj-acc .nj-lk{background:none;border:0;color:#3A0F8C;font:inherit;font-size:13px;font-weight:700;cursor:pointer;padding:4px}.nj-acc .nj-lk[disabled]{color:#B3ABC7;cursor:default}' +
    '.nj-acc .nj-ok{width:64px;height:64px;margin:4px auto;border-radius:50%;background:#E7FBF3;display:grid;place-items:center}';
  document.head.appendChild(acss);
  function sheet() {
    return new Promise(function (resolve, reject) {
      var o = document.createElement('div'); o.className = 'nj-pay nj-acc';
      o.innerHTML = '<form novalidate></form>';
      document.body.appendChild(o);
      var f = o.querySelector('form'), ch = chans.wa ? 'wa' : 'email', ticket = '', to = '', timer = null, settled = false;
      function close(val) { if (timer) clearInterval(timer); o.remove(); if (settled) return; settled = true; if (val) resolve(val); else reject(new Error('CANCELLED')); }
      o.addEventListener('click', function (e) { if (e.target === o) close(who); });
      document.addEventListener('keydown', function esc(e) { if (e.key === 'Escape') { document.removeEventListener('keydown', esc); close(who); } });
      var head = '<h3>' + T('تسجيل الدخول', 'Sign in') + '</h3>';
      var foot = '<div class="nj-er" role="alert"></div>';
      var cancel = '<button type="button" class="nj-x2">' + T('إلغاء', 'Cancel') + '</button>';
      function wire() { var x = f.querySelector('.nj-x2'); if (x) x.onclick = function () { close(who); }; }
      function err(m) { var e = f.querySelector('.nj-er'); if (e) e.textContent = m; }
      function msg(code) {
        return ({ phone: T('اكتب رقم هاتف صحيحاً مع مفتاح الدولة، مثل 01012345678.', 'Enter a valid phone number.'), email: T('اكتب بريداً إلكترونياً صحيحاً.', 'Enter a valid email address.'),
          wait: T('انتظر قليلاً قبل طلب رمز جديد.', 'Please wait a moment before asking for a new code.'), rate: T('طلبات كثيرة. حاول بعد ساعة.', 'Too many requests. Try again in an hour.'),
          send_failed: T('تعذّر إرسال الرمز الآن. حاول بعد قليل أو اختر طريقة أخرى.', 'Could not send the code now. Try again shortly or use the other option.'), channel: T('هذه الطريقة غير متاحة الآن.', 'This option is not available right now.'),
          wrong: T('الرمز غير صحيح.', 'Wrong code.'), expired: T('انتهت صلاحية الرمز. اطلب رمزاً جديداً.', 'The code expired. Ask for a new one.'), locked: T('محاولات كثيرة. اطلب رمزاً جديداً.', 'Too many tries. Ask for a new code.'),
          none: T('انتهت صلاحية الرمز. اطلب رمزاً جديداً.', 'The code expired. Ask for a new one.'), invite: T('الدخول في هذا الموقع بدعوة من صاحبه فقط. تواصل معه ليضيفك.', 'Sign-in on this site is by invitation only. Ask the owner to add you.'), suspended: T('هذا الحساب موقوف. تواصل مع صاحب الموقع.', 'This account is suspended. Please contact the site owner.'), off: T('تسجيل الدخول غير متاح في هذا الموقع الآن.', 'Sign in is not available on this site right now.') })[code] || T('حدث خطأ، حاول مرة أخرى.', 'Something went wrong. Please try again.');
      }
      function step1(val) {
        var gbtn = chans.google ? '<a class="nj-go" style="display:block;text-align:center;text-decoration:none;background:#fff;border:1px solid #E3DDEF" href="/s/' + slug + '/account/google">' + T('المتابعة بحساب Google', 'Continue with Google') + '</a>' : '';
        if (!chans.wa && !chans.email) { f.innerHTML = head + (gbtn ? gbtn : '<p class="nj-sub">' + T('تسجيل الدخول غير متاح الآن. حاول لاحقاً.', 'Sign in is not available right now. Please try again later.') + '</p>') + cancel; wire(); return; }
        var tabs = chans.wa && chans.email ? '<div class="nj-tabs" role="tablist"><button type="button" role="tab" data-c="wa" class="' + (ch === 'wa' ? 'on' : '') + '">' + T('واتساب', 'WhatsApp') + '</button><button type="button" role="tab" data-c="email" class="' + (ch === 'email' ? 'on' : '') + '">' + T('البريد الإلكتروني', 'Email') + '</button></div>' : '';
        f.innerHTML = head + '<p class="nj-sub">' + (bizName ? T('حسابك في ' + esc2(bizName) + ' لمتابعة طلباتك وحجوزاتك.', 'Your account at ' + esc2(bizName) + ' to follow your orders and bookings.') : T('سجّل الدخول لمتابعة طلباتك وحجوزاتك.', 'Sign in to follow your orders and bookings.')) + '</p>' + tabs +
          (ch === 'wa' ? '<input name="t" type="tel" inputmode="tel" autocomplete="tel" dir="ltr" placeholder="' + T('رقم الهاتف على واتساب', 'Your WhatsApp number') + '">' : '<input name="t" type="email" inputmode="email" autocomplete="email" dir="ltr" placeholder="' + T('البريد الإلكتروني', 'Email address') + '">') +
          foot + '<button class="nj-go">' + T('أرسل رمز الدخول', 'Send the code') + '</button>' + gbtn + cancel;
        wire();
        var inp = f.querySelector('[name="t"]');
        if (val) inp.value = val;
        inp.focus();
        Array.prototype.forEach.call(f.querySelectorAll('.nj-tabs button'), function (b) { b.onclick = function () { ch = b.getAttribute('data-c'); step1(); }; });
        f.onsubmit = function (e) {
          e.preventDefault(); var v = inp.value.trim(); if (!v) { err(msg(ch === 'wa' ? 'phone' : 'email')); return; }
          var go = f.querySelector('.nj-go'); go.disabled = true; go.textContent = T('جارٍ الإرسال…', 'Sending…'); err('');
          apost({ action: 'start', channel: ch, target: v }).then(function (j) { ticket = j.ticket; to = j.to || v; step2(v); }, function (x) { go.disabled = false; go.textContent = T('أرسل رمز الدخول', 'Send the code'); err(msg(x.message)); });
        };
      }
      function step2(val) {
        f.innerHTML = head + '<p class="nj-sub">' + (ch === 'wa' ? T('أرسلنا رمزاً من 6 أرقام على واتساب إلى ', 'We sent a 6 digit code on WhatsApp to ') : T('أرسلنا رمزاً من 6 أرقام إلى ', 'We sent a 6 digit code to ')) + '<b dir="ltr">' + esc2(to) + '</b></p>' +
          '<input name="c" class="nj-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" dir="ltr" placeholder="••••••">' + foot +
          '<button class="nj-go">' + T('تأكيد', 'Confirm') + '</button><div style="display:flex;justify-content:space-between;gap:8px"><button type="button" class="nj-lk" data-a="back">' + T('تغيير ', 'Change ') + (ch === 'wa' ? T('الرقم', 'number') : T('البريد', 'email')) + '</button><button type="button" class="nj-lk" data-a="again" disabled></button></div>' + cancel;
        wire();
        var c = f.querySelector('[name="c"]'), again = f.querySelector('[data-a="again"]'), left = 45; c.focus();
        function tick() { if (left > 0) { again.disabled = true; again.textContent = T('إعادة الإرسال بعد ', 'Resend in ') + left-- + T(' ث', 's'); } else { again.disabled = false; again.textContent = T('أعد إرسال الرمز', 'Resend the code'); clearInterval(timer); timer = null; } }
        if (timer) clearInterval(timer); tick(); timer = setInterval(tick, 1000);
        f.querySelector('[data-a="back"]').onclick = function () { if (timer) clearInterval(timer); timer = null; step1(val); };
        again.onclick = function () { again.disabled = true; err(''); apost({ action: 'start', channel: ch, target: val }).then(function (j) { ticket = j.ticket; left = 45; if (timer) clearInterval(timer); tick(); timer = setInterval(tick, 1000); }, function (x) { again.disabled = false; err(msg(x.message)); }); };
        c.oninput = function () { c.value = c.value.replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); }).replace(/\D/g, '').slice(0, 6); if (c.value.length === 6) f.requestSubmit ? f.requestSubmit() : f.onsubmit(new Event('submit')); };
        f.onsubmit = function (e) {
          if (e && e.preventDefault) e.preventDefault(); if (c.value.length !== 6) { err(msg('wrong')); return; }
          var go = f.querySelector('.nj-go'); if (go.disabled) return; go.disabled = true; err('');
          apost({ action: 'verify', ticket: ticket, code: c.value }).then(function (j) {
            if (timer) clearInterval(timer); timer = null; setWho(j.customer);
            if (!j.customer.name) step3(j.customer); else done(j.customer);
          }, function (x) { go.disabled = false; c.value = ''; c.focus(); err(msg(x.message) + (x.message === 'wrong' && x.left > 0 ? T(' المحاولات المتبقية: ', ' Tries left: ') + x.left : '')); });
        };
      }
      function step3(cu) {
        f.innerHTML = '<h3>' + T('أهلاً بك', 'Welcome') + '</h3><p class="nj-sub">' + T('ما الاسم الذي تحب أن نناديك به؟ (اختياري)', 'What name should we call you? (optional)') + '</p>' +
          '<input name="n" autocomplete="name" dir="auto" maxlength="80" placeholder="' + T('الاسم', 'Name') + '">' + foot + '<button class="nj-go">' + T('حفظ', 'Save') + '</button><button type="button" class="nj-x2">' + T('تخطَّ', 'Skip') + '</button>';
        var n = f.querySelector('[name="n"]'); n.focus();
        f.querySelector('.nj-x2').onclick = function () { done(cu); };
        f.onsubmit = function (e) { e.preventDefault(); var v = n.value.trim(); if (!v) { done(cu); return; } apost({ action: 'name', name: v }).then(function (j) { cu.name = j.name || v; setWho(cu); done(cu); }, function () { done(cu); }); };
      }
      function done(cu) {
        f.innerHTML = '<div class="nj-ok"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#12B886" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div><h3 style="justify-content:center">' + T('تم تسجيل الدخول', 'You are signed in') + '</h3><p class="nj-sub" style="text-align:center">' + T('تجد طلباتك وحجوزاتك في صفحة «طلباتي».', 'Find your orders and bookings on the My orders page.') + '</p>';
        setTimeout(function () { close(cu); }, 900);
      }
      step1();
    });
  }
  najm.account = {
    enabled: acctOn,
    page: APAGE,
    me: function () {
      if (!acctOn) return Promise.resolve(null);
      if (!mePromise) mePromise = aget('me').then(function (j) { chans = j.channels || chans; return setWho(j.customer); }, function () { mePromise = null; return null; });
      return mePromise;
    },
    signIn: function () {
      if (!acctOn) return Promise.reject(new Error('OFF'));
      return najm.account.me().then(function (c) { return c || sheet(); });
    },
    signOut: function () { mePromise = null; return apost({ action: 'signout' }).then(function () { setWho(null); }, function () { setWho(null); }); },
    orders: function () { return acctOn ? aget('orders') : Promise.reject(new Error('OFF')); },
  };
  var acb = null;
  function paint() {
    var label = who ? (who.name || T('حسابي', 'My account')) : T('تسجيل الدخول', 'Sign in');
    if (acb) { acb.className = 'nj-acb' + (who ? ' in' : ''); acb.innerHTML = who && who.name ? esc2(who.name.trim().charAt(0)) : '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>'; acb.setAttribute('aria-label', label); acb.title = label; }
  }
  function openAccount(e) { if (e) e.preventDefault(); najm.account.signIn().then(function () { location.href = APAGE; }, function () {}); }
  if (acctOn && !lite) {
    var setupAcct = function () {
      var own = document.querySelectorAll('[data-najm-account]');
      if (own.length) Array.prototype.forEach.call(own, function (el) { el.hidden = false; if (el.tagName === 'A' && (!el.getAttribute('href') || el.getAttribute('href') === '#')) el.setAttribute('href', APAGE); });
      else { acb = document.createElement('button'); acb.type = 'button'; acb.onclick = openAccount; document.body.appendChild(acb); paint(); }
      document.addEventListener('click', function (e) { var a = e.target && e.target.closest && e.target.closest('[data-najm-account]'); if (a) openAccount(e); }, true);
      najm.account.me();
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setupAcct); else setupAcct();
  } else if (acctOn) najm.account.me();
  window.dispatchEvent(new Event('najm-account-ready'));

  // Product reviews: approved ones are read once per page; a new one waits for the owner's approval before it shows.
  var rvP = null;
  function rvLoad() { return rvP || (rvP = fetch('/api/reviews?slug=' + encodeURIComponent(slug)).then(function (r) { return r.ok ? r.json() : { reviews: [], summary: {} }; }).catch(function () { return { reviews: [], summary: {} }; })); }
  function rvStars(n) { n = Math.max(0, Math.min(5, Math.round(n))); return '\u2605\u2605\u2605\u2605\u2605'.slice(0, n) + '\u2606\u2606\u2606\u2606\u2606'.slice(0, 5 - n); }
  najm.reviews = {
    list: function (product) { return rvLoad().then(function (d) { var k = product ? nkey(product) : ''; return (d.reviews || []).filter(function (x) { return !k || x.key === k; }); }); },
    summary: function (product) { return rvLoad().then(function (d) { return (d.summary || {})[nkey(product)] || { count: 0, avg: 0 }; }); },
    add: function (rv) {
      rv = rv || {};
      return post('/api/reviews', { slug: slug, product: rv.product, name: rv.name, rating: rv.rating, body: rv.body || '', ref: rv.ref || '' })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || 'FAILED'); return j; }); });
    }
  };
  function rvPaint() {
    if (kind === 'system') return;
    var boxes = document.querySelectorAll('[data-najm-reviews]:not([data-najm-rv-on])'), marks = document.querySelectorAll('[data-najm-rating]:not([data-najm-rv-on])');
    if (!boxes.length && !marks.length) return;
    rvLoad().then(function (d) {
      Array.prototype.forEach.call(marks, function (el) {
        el.setAttribute('data-najm-rv-on', '1');
        var s = (d.summary || {})[nkey(el.getAttribute('data-najm-rating'))];
        if (s && s.count) { el.textContent = s.avg + ' \u2605 (' + s.count + ')'; el.hidden = false; } else el.hidden = true;
      });
      Array.prototype.forEach.call(boxes, function (host) {
        host.setAttribute('data-najm-rv-on', '1');
        var product = host.getAttribute('data-najm-reviews') || '', k = nkey(product); if (!k) return;
        var mk = function (tag, txt, css) { var e = document.createElement(tag); if (txt != null) e.textContent = txt; if (css) e.style.cssText = css; return e; };
        var wrap = mk('div', null, 'display:grid;gap:12px;text-align:start'); wrap.className = 'nj-rv';
        var rows = (d.reviews || []).filter(function (x) { return x.key === k; }), s = (d.summary || {})[k];
        wrap.appendChild(mk('div', s && s.count ? s.avg + ' ' + rvStars(s.avg) + ' \u00b7 ' + s.count + ' ' + T('\u062a\u0642\u064a\u064a\u0645', s.count === 1 ? 'review' : 'reviews') : T('\u0644\u0627 \u062a\u0642\u064a\u064a\u0645\u0627\u062a \u0628\u0639\u062f. \u0643\u0646 \u0623\u0648\u0644 \u0645\u0646 \u064a\u0642\u064a\u0651\u0645.', 'No reviews yet. Be the first.'), 'font-weight:700'));
        rows.slice(0, 12).forEach(function (r) {
          var it = mk('div', null, 'display:grid;gap:2px;padding-top:10px;border-top:1px solid rgba(128,128,128,.25)');
          it.appendChild(mk('div', rvStars(r.rating) + ' ' + r.name + (r.verified ? ' \u00b7 ' + T('\u0627\u0634\u062a\u0631\u0649 \u0627\u0644\u0645\u0646\u062a\u062c', 'Bought it') : ''), 'font-weight:600'));
          if (r.body) it.appendChild(mk('div', r.body, 'opacity:.85;white-space:pre-wrap;overflow-wrap:anywhere'));
          wrap.appendChild(it);
        });
        var f = mk('form', null, 'display:grid;gap:8px;padding-top:10px;border-top:1px solid rgba(128,128,128,.25)'), fcss = 'font:inherit;padding:10px 12px;border:1px solid rgba(128,128,128,.45);border-radius:10px;background:transparent;color:inherit;min-width:0;width:100%;box-sizing:border-box';
        var nm = mk('input', null, fcss); nm.required = true; nm.maxLength = 60; nm.dir = 'auto'; nm.placeholder = T('\u0627\u0633\u0645\u0643', 'Your name'); nm.setAttribute('aria-label', nm.placeholder);
        var rt = mk('select', null, fcss); rt.setAttribute('aria-label', T('\u0627\u0644\u062a\u0642\u064a\u064a\u0645', 'Rating'));
        [5, 4, 3, 2, 1].forEach(function (n) { var o = mk('option', rvStars(n) + ' ' + n); o.value = String(n); rt.appendChild(o); });
        var bd = mk('textarea', null, fcss + ';min-height:84px;resize:vertical'); bd.maxLength = 800; bd.dir = 'auto'; bd.placeholder = T('\u0631\u0623\u064a\u0643 \u0641\u064a \u0627\u0644\u0645\u0646\u062a\u062c', 'What do you think of it?'); bd.setAttribute('aria-label', bd.placeholder);
        var bt = mk('button', T('\u0623\u0631\u0633\u0644 \u062a\u0642\u064a\u064a\u0645\u0643', 'Send your review'), 'font:inherit;font-weight:700;padding:11px 16px;border-radius:10px;border:1px solid currentColor;background:transparent;color:inherit;cursor:pointer;justify-self:start'); bt.type = 'submit';
        var msg = mk('div', '', 'font-size:.92em'); msg.setAttribute('role', 'status');
        f.appendChild(nm); f.appendChild(rt); f.appendChild(bd); f.appendChild(bt); f.appendChild(msg);
        f.addEventListener('submit', function (e) {
          e.preventDefault(); if (bt.disabled) return; bt.disabled = true; msg.textContent = '';
          var ref = ''; try { ref = new URLSearchParams(location.search).get('ref') || ''; } catch (er) {}
          najm.reviews.add({ product: product, name: nm.value, rating: Number(rt.value), body: bd.value, ref: ref }).then(function () {
            f.reset(); msg.textContent = T('\u0634\u0643\u0631\u0627\u064b. \u064a\u0638\u0647\u0631 \u062a\u0642\u064a\u064a\u0645\u0643 \u0628\u0639\u062f \u0645\u0631\u0627\u062c\u0639\u0629 \u0627\u0644\u0645\u062a\u062c\u0631.', 'Thank you. Your review shows after the store checks it.');
          }).catch(function (er) {
            var c = er && er.message;
            msg.textContent = c === 'LINK' ? T('\u0627\u0643\u062a\u0628 \u0631\u0623\u064a\u0643 \u0628\u0644\u0627 \u0631\u0648\u0627\u0628\u0637.', 'Write your review without links.') : c === 'RATE' || c === 'LIMIT' ? T('\u0645\u062d\u0627\u0648\u0644\u0627\u062a \u0643\u062b\u064a\u0631\u0629. \u062c\u0631\u0651\u0628 \u0644\u0627\u062d\u0642\u0627\u064b.', 'Too many tries. Try later.') : c === 'TWICE' ? T('\u0633\u0628\u0642 \u0623\u0646 \u0642\u064a\u0651\u0645\u062a \u0647\u0630\u0627 \u0627\u0644\u0637\u0644\u0628.', 'You already reviewed this order.') : T('\u0644\u0645 \u064a\u064f\u0631\u0633\u0644. \u062c\u0631\u0651\u0628 \u0645\u0631\u0629 \u0623\u062e\u0631\u0649.', 'Not sent. Try again.');
          }).then(function () { bt.disabled = false; });
        });
        wrap.appendChild(f); host.textContent = ''; host.appendChild(wrap);
      });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', rvPaint); else rvPaint();
  najm.reviews.refresh = rvPaint;

  // Wishlist: kept on the visitor's device; the owner sees which products are wished for most (names only, no visitor data).
  var wkey = 'najm-wish-' + slug, wishes = [];
  try { wishes = JSON.parse(localStorage.getItem(wkey) || '[]'); if (!Array.isArray(wishes)) wishes = []; } catch (e) { wishes = []; }
  function wsave() { try { localStorage.setItem(wkey, JSON.stringify(wishes.slice(0, 200))); } catch (e) {} }
  function wid(x) { return String(x && typeof x === 'object' ? (x.id != null ? x.id : x.name) : x || '').slice(0, 120); }
  function wpaint() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-najm-wish]'), function (el) {
      var on = najm.wish.has(el.getAttribute('data-najm-wish') || el.getAttribute('data-name'));
      el.classList.toggle('najm-wished', on); el.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-najm-wish-count]'), function (el) { el.textContent = String(wishes.length); el.hidden = !wishes.length; });
    try { window.dispatchEvent(new CustomEvent('najm-wish', { detail: wishes.slice() })); } catch (e) {}
  }
  najm.wish = {
    list: function () { return wishes.slice(); },
    count: function () { return wishes.length; },
    has: function (x) { var id = wid(x); return wishes.some(function (w) { return w.id === id; }); },
    toggle: function (item) {
      var it = typeof item === 'object' && item ? item : { name: String(item || '') };
      var id = wid(it); if (!id) return false;
      var on = !najm.wish.has(id);
      if (on) wishes.unshift({ id: id, name: String(it.name || id).slice(0, 120), price: typeof it.price === 'number' ? it.price : Number(it.price) || null, image: typeof it.image === 'string' ? it.image.slice(0, 500) : null, at: Date.now() });
      else wishes = wishes.filter(function (w) { return w.id !== id; });
      wsave(); wpaint();
      try { post('/api/wish', { slug: slug, item: String(it.name || id).slice(0, 120), on: on }).catch(function () {}); } catch (e) {}
      return on;
    },
    clear: function () { wishes = []; wsave(); wpaint(); },
  };
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest && e.target.closest('[data-najm-wish]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    najm.wish.toggle({ id: b.getAttribute('data-najm-wish') || b.getAttribute('data-name'), name: b.getAttribute('data-name') || b.getAttribute('data-najm-wish'), price: b.getAttribute('data-price'), image: b.getAttribute('data-image') });
  }, true);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wpaint); else wpaint();

  // Management systems: PIN + database
  if (kind === 'system') {
    var key = 'najm-pin-' + slug;
    var pin = sessionStorage.getItem(key) || '';
    function call(op, collection, id, data) {
      return post('/api/db/' + slug, { pin: pin, op: op, collection: collection, id: id, data: data }).then(function (r) {
        return r.json().then(function (j) { if (r.status === 401) { sessionStorage.removeItem(key); lock(); throw new Error('PIN'); } if (j.error === 'INVALID') { var ie = new Error('INVALID:' + j.field + ':' + j.reason); ie.field = j.field; ie.reason = j.reason; throw ie; } if (j.error) throw new Error(j.error); if (j.result && j.result.error === 'forbidden') throw new Error('FORBIDDEN'); return j.result; });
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
      o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-labelledby', 'nj-pin-title');
      o.innerHTML = '<form><div style="font-size:30px" aria-hidden="true">★</div><b id="nj-pin-title" style="font-size:20px">' + esc2(bizName || T('السستم', 'System')) + '</b><label for="nj-pin-input" style="color:#6b6380;font-size:14px">' + T('اكتب رمز الدخول', 'Enter your PIN') + '</label><input id="nj-pin-input" type="password" inputmode="numeric" autocomplete="current-password" maxlength="12"><div class="e"></div><button type="submit">' + T('دخول', 'Unlock') + '</button></form>';
      document.body.appendChild(o);
      var held = new Map();
      function holdShell() {
        Array.prototype.forEach.call(document.body.children, function (child) {
          if (child === o || held.has(child) || /^(SCRIPT|STYLE|LINK|TEMPLATE)$/.test(child.tagName)) return;
          held.set(child, [child.hasAttribute('inert'), child.getAttribute('aria-hidden')]);
          child.setAttribute('inert', ''); child.setAttribute('aria-hidden', 'true');
        });
      }
      holdShell();
      var observer = typeof MutationObserver === 'function' ? new MutationObserver(holdShell) : null;
      if (observer) observer.observe(document.body, { childList: true });
      function releaseShell() {
        if (observer) observer.disconnect();
        held.forEach(function (was, child) {
          if (!was[0]) child.removeAttribute('inert');
          if (was[1] === null) child.removeAttribute('aria-hidden'); else child.setAttribute('aria-hidden', was[1]);
        });
        held.clear();
      }
      var f = o.querySelector('form'), i = o.querySelector('input'), er = o.querySelector('.e'); i.focus();
      var button = o.querySelector('button');
      er.setAttribute('role', 'status');
      f.onsubmit = function (e) {
        e.preventDefault(); if (button.disabled) return;
        var attempt = i.value.trim();
        button.disabled = true; er.textContent = '';
        post('/api/db/' + slug, { pin: attempt, op: 'check', collection: 'x' }).then(function (r) {
          if (r.ok) {
            pin = attempt;
            try { sessionStorage.setItem(key, pin); } catch (e) {}
            return who(r).then(function () { releaseShell(); o.remove(); ready(); });
          }
          if (r.status === 401) { er.textContent = (/^admin$/i.test(attempt) ? T('admin اسم صلاحية، مش رمز دخول افتراضي. استخدم الرمز اللي حدّده صاحب النظام.', 'admin is a role, not a default PIN. Use the PIN set by the system owner.') : T('الرمز غير صحيح. تأكّد من صاحب النظام.', 'Incorrect PIN. Check with the system owner.')); i.value = ''; }
          else if (r.status === 429) er.textContent = T('محاولات كثيرة. انتظر قليلاً قبل المحاولة مرة أخرى.', 'Too many attempts. Wait before trying again.');
          else er.textContent = T('تعذّر التحقّق الآن. جرّب مرة ثانية.', 'Unable to verify right now. Try again.');
        }).catch(function () { er.textContent = T('تعذّر الاتصال. تأكّد من الإنترنت وجرّب مرة ثانية.', 'Connection failed. Check your internet and try again.'); })
          .finally(function () { button.disabled = false; });
      };
    }
    if (pin) post('/api/db/' + slug, { pin: pin, op: 'check', collection: 'x' }).then(function (r) { if (r.ok) who(r).then(ready); else { try { sessionStorage.removeItem(key); } catch (e) {} lock(); } }).catch(function () { lock(); });
    else if (document.body) lock(); else document.addEventListener('DOMContentLoaded', lock);
  }
})();
