/* Najm chat window for any website. One line of code:
   <script src="https://asknajm.com/najm-widget.js" data-id="CHANNEL-ID" defer></script>
   Optional: data-color="#0F766E" data-side="left|right" data-title="..." data-lang="ar|en"
   The visitor's messages go to the owner's inbox in Najm; the assistant answers, and a team member can take over. */
(function () {
  var me = document.currentScript; if (!me) return;
  var id = me.getAttribute('data-id') || '';
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) || window.__najmWidget) return;
  window.__najmWidget = 1;
  var base = ''; try { base = new URL(me.src).origin; } catch (e) { return; }
  var api = base + '/api/inbox/widget/' + id;
  var lang = (me.getAttribute('data-lang') || document.documentElement.lang || '').toLowerCase();
  var isAr = lang ? lang.indexOf('ar') === 0 : (document.documentElement.dir === 'rtl');
  function T(a, e) { return isAr ? a : e; }
  var color = /^#[0-9a-fA-F]{6}$/.test(me.getAttribute('data-color') || '') ? me.getAttribute('data-color') : '#1F2937';
  var side = me.getAttribute('data-side') === 'left' || (me.getAttribute('data-side') !== 'right' && isAr) ? 'left' : 'right';
  var title = (me.getAttribute('data-title') || '').slice(0, 60);

  var vid = '';
  try {
    var vk = 'nj_w_' + id; vid = localStorage.getItem(vk) || '';
    var fresh = !/^[A-Za-z0-9_-]{20,64}$/.test(vid);
    if (fresh) {
      vid = ''; var rb = new Uint8Array(24); (window.crypto || window.msCrypto).getRandomValues(rb);
      for (var i = 0; i < rb.length; i++) vid += 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'.charAt(rb[i] % 64);
      localStorage.setItem(vk, vid);
    }
  } catch (e) { return; } // no storage, no conversation to come back to: stay out of the page
  var restored = !!fresh, lastId = 0, seen = {}, pollT = null, activeAt = 0, busy = false, started = false;

  var host = document.createElement('div'); host.setAttribute('data-najm-widget', '');
  var root = host.attachShadow ? host.attachShadow({ mode: 'open' }) : host;
  var css = document.createElement('style');
  css.textContent =
    ':host{all:initial}*{box-sizing:border-box}' +
    '.f{position:fixed;bottom:20px;' + side + ':20px;z-index:2147483600;width:56px;height:56px;border-radius:50%;border:0;cursor:pointer;background:' + color + ';color:#fff;box-shadow:0 10px 28px rgba(0,0,0,.25);display:grid;place-items:center}' +
    '.f:focus-visible,.x:focus-visible,.s:focus-visible{outline:3px solid rgba(59,130,246,.6);outline-offset:2px}' +
    '.p{position:fixed;bottom:88px;' + side + ':20px;z-index:2147483600;width:min(370px,calc(100vw - 32px));height:min(540px,calc(100vh - 120px));background:#fff;color:#111827;border-radius:18px;box-shadow:0 24px 70px rgba(0,0,0,.28);display:none;flex-direction:column;overflow:hidden;font-family:"IBM Plex Sans Arabic","Inter Tight",system-ui,-apple-system,"Segoe UI",sans-serif;direction:' + (isAr ? 'rtl' : 'ltr') + '}' +
    '.p.on{display:flex}.h{padding:14px 16px;background:' + color + ';color:#fff;display:flex;align-items:center;gap:10px}.h b{font-size:15px;font-weight:600}.h small{display:block;opacity:.8;font-size:12px;margin-top:2px}' +
    '.x{margin-inline-start:auto;background:none;border:0;color:#fff;font-size:24px;line-height:1;cursor:pointer;padding:2px 6px}' +
    '.m{flex:1;overflow:auto;padding:14px;display:flex;flex-direction:column;gap:8px;background:#F9FAFB}' +
    '.b{max-width:85%;padding:9px 12px;border-radius:14px;font-size:14px;line-height:1.65;white-space:pre-wrap;overflow-wrap:anywhere}' +
    '.b.u{align-self:flex-end;background:' + color + ';color:#fff}.b.a{align-self:flex-start;background:#fff;border:1px solid #E5E7EB}.b.n{align-self:center;background:none;color:#6B7280;font-size:12.5px;text-align:center}' +
    '.i{display:flex;gap:8px;padding:10px;border-top:1px solid #E5E7EB;background:#fff}' +
    '.i input{flex:1;min-width:0;border:1px solid #D1D5DB;border-radius:12px;padding:10px 12px;font:inherit;font-size:16px;outline:none;color:#111827;background:#fff}.i input:focus{border-color:' + color + '}' +
    '.s{border:0;border-radius:12px;background:' + color + ';color:#fff;font:inherit;font-size:14px;font-weight:600;padding:0 14px;cursor:pointer}.s[disabled]{opacity:.55;cursor:default}' +
    '@media(max-width:480px){.p{bottom:0;' + side + ':0;width:100vw;height:100dvh;border-radius:0}}' +
    '@media(prefers-reduced-motion:no-preference){.p.on{animation:u .18s ease-out}@keyframes u{from{opacity:0;transform:translateY(10px)}}}';
  root.appendChild(css);

  var fab = document.createElement('button'); fab.className = 'f'; fab.type = 'button'; fab.setAttribute('aria-label', T('افتح المحادثة', 'Open chat'));
  fab.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>';
  var p = document.createElement('div'); p.className = 'p'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', T('محادثة', 'Chat'));
  var hd = document.createElement('div'); hd.className = 'h';
  var hw = document.createElement('div'), hb = document.createElement('b'), hs = document.createElement('small');
  hb.textContent = title || T('تحدث معنا', 'Chat with us'); hs.textContent = T('نرد عليك هنا', 'We answer you here');
  hw.appendChild(hb); hw.appendChild(hs);
  var x = document.createElement('button'); x.className = 'x'; x.type = 'button'; x.setAttribute('aria-label', T('إغلاق', 'Close')); x.textContent = '×';
  hd.appendChild(hw); hd.appendChild(x);
  var ms = document.createElement('div'); ms.className = 'm'; ms.setAttribute('aria-live', 'polite');
  var form = document.createElement('form'); form.className = 'i';
  var inp = document.createElement('input'); inp.setAttribute('dir', 'auto'); inp.maxLength = 1200; inp.placeholder = T('اكتب رسالتك…', 'Write your message…'); inp.setAttribute('aria-label', T('رسالتك', 'Your message'));
  var sb = document.createElement('button'); sb.className = 's'; sb.textContent = T('أرسل', 'Send');
  form.appendChild(inp); form.appendChild(sb);
  p.appendChild(hd); p.appendChild(ms); p.appendChild(form);
  root.appendChild(fab); root.appendChild(p);
  (document.body || document.documentElement).appendChild(host);

  function add(cls, text) { var d = document.createElement('div'); d.className = 'b ' + cls; d.textContent = text; ms.appendChild(d); ms.scrollTop = ms.scrollHeight; return d; }
  function take(j, all) {
    for (var k = 0; k < j.msgs.length; k++) {
      var m = j.msgs[k]; if (seen[m.id]) continue; seen[m.id] = 1; if (m.id > lastId) lastId = m.id;
      if (!all && m.by !== 'agent' && m.by !== 'system') continue;
      add(m.by === 'customer' ? 'u' : 'a', m.body); started = true;
    }
  }
  function feed(after, cb) { fetch(api + '?vid=' + vid + '&after=' + after, { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (j && j.msgs) cb(j); }).catch(function () {}); }
  function poll() {
    if (pollT) return;
    pollT = setInterval(function () {
      if (Date.now() - activeAt > 15 * 60000) { clearInterval(pollT); pollT = null; return; }
      if (!p.classList.contains('on') || document.hidden) return;
      feed(lastId, function (j) { take(j, false); });
    }, 6000);
  }
  fab.onclick = function () {
    var on = p.classList.toggle('on'); fab.setAttribute('aria-expanded', on ? 'true' : 'false');
    if (!on) return;
    if (!title && !hb.getAttribute('data-set')) {
      hb.setAttribute('data-set', '1');
      fetch(api + '?config=1').then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (j && j.name) hb.textContent = String(j.name).slice(0, 60); }).catch(function () {});
    }
    if (!restored) { restored = true; feed(-1, function (j) { if (j.msgs.length && !started) { ms.textContent = ''; take(j, true); activeAt = Date.now(); poll(); } }); }
    if (!ms.children.length) add('a', T('أهلاً بك. كيف نساعدك؟', 'Hello. How can we help?'));
    inp.focus();
  };
  x.onclick = function () { p.classList.remove('on'); fab.setAttribute('aria-expanded', 'false'); fab.focus(); };
  p.addEventListener('keydown', function (e) { if (e.key === 'Escape') x.onclick(); });
  form.onsubmit = function (e) {
    e.preventDefault(); var q = inp.value.trim(); if (!q || busy) return;
    inp.value = ''; busy = true; sb.disabled = true; started = true; restored = true; activeAt = Date.now();
    add('u', q); var d = add('a', '…');
    fetch(api, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ vid: vid, text: q }) }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, status: r.status, j: j }; }); }).then(function (r) {
      if (!r.ok) { d.className = 'b n'; d.textContent = r.status === 429 ? T('رسائل كثيرة في وقت قصير. حاول بعد قليل.', 'Too many messages. Please try again shortly.') : T('لم تصل الرسالة. حاول مرة أخرى.', 'The message did not go through. Please try again.'); return; }
      if (r.j.reply) d.textContent = r.j.reply;
      else { d.className = 'b n'; d.textContent = T('وصلت رسالتك، وسيرد عليك أحد أفراد الفريق هنا.', 'Your message arrived. A team member will answer you here.'); }
      poll();
    }).catch(function () { d.className = 'b n'; d.textContent = T('لم تصل الرسالة. تحقق من الاتصال وحاول مرة أخرى.', 'The message did not go through. Check your connection and try again.'); })
      .then(function () { busy = false; sb.disabled = false; ms.scrollTop = ms.scrollHeight; });
  };
})();
