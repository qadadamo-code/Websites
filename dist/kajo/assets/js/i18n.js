/* Kajo & Bon: English for the POS, the admin dashboard and the customer display.
   Arabic stays the source. When localStorage.kjLang === 'en' this file loads the dictionary
   (i18n-en.js) and translates what is shown on screen: text, placeholders, titles and dialogs.
   It never changes what the user types or what is saved, so data stays as entered. */
(function () {
  var on = false;
  try { on = localStorage.kjLang === 'en'; } catch (e) { }
  var me = document.currentScript;
  var base = me ? me.src.replace(/i18n\.js.*$/, '') : '';
  var ver = me && /\?v=([^&]+)/.exec(me.src);

  window.kjLang = function (to) {
    try { localStorage.kjLang = to || (on ? 'ar' : 'en'); } catch (e) { }
    location.reload();
  };
  window.kjIsEn = on;
  if (!on) return;

  var H = document.documentElement;
  H.lang = 'en'; H.dir = 'ltr'; H.classList.add('kj-en', 'kj-tr');
  var st = document.createElement('style');
  st.textContent = 'html.kj-tr body{visibility:hidden}';
  document.head.appendChild(st);
  // dictionary must be ready before the body is parsed, so load it synchronously
  document.write('<script src="' + base + 'i18n-en.js' + (ver ? '?v=' + ver[1] : '') + '"><\/script>');

  var AR = /[\u0600-\u06FF]/;
  var SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, CODE: 1, PRE: 1, NOSCRIPT: 1 };
  var cache = Object.create(null);
  var SEP = /(\s*[,،·:|\/=←→«»()\[\]؛؟?!…+—{}]+\s*|\s+[-–]\s+|\.(?=\s|$)\s*|\n\s*|\s*(?<![A-Za-z0-9.,])\d[\d.,]*%?\s*)/;
  // longest run of words that the dictionary knows, left to right
  function greedy(q) {
    var w = q.split(/\s+/), out = [], i = 0;
    while (i < w.length) {
      if (!AR.test(w[i])) { out.push(w[i]); i++; continue; }
      var hit = null, k;
      for (k = Math.min(w.length, i + 10); k > i; k--) {
        var y = look(w.slice(i, k).join(' '));
        if (y !== null) { hit = y; break; }
      }
      if (hit === null) return q; // only whole pieces, never half-Arabic text
      out.push(hit); i = k;
    }
    return out.join(' ');
  }

  function look(s) {
    var D = window.KJ_EN || {};
    if (D[s] !== undefined) return D[s];
    var t = s.replace(/[\s:.،؟?!…»«()]+$/, '').replace(/^[\s«(]+/, '');
    if (t !== s && D[t] !== undefined) return s.replace(t, D[t]);
    return null;
  }
  function tr(str) {
    if (!str || !AR.test(str)) return str;
    if (cache[str] !== undefined) return cache[str];
    var lead = str.match(/^\s*/)[0], trail = str.match(/\s*$/)[0], core = str.trim();
    var r = look(core);
    if (r === null) {
      r = core.split(SEP).map(function (p) {
        if (!AR.test(p)) return p;
        var q = p.trim(), y = look(q);
        if (y !== null) return p.replace(q, y);
        return p.replace(q, greedy(q));
      }).join('');
    }
    if (!/[\u0621-\u064A\u0660-\u06FF]/.test(r.replace(/[،؛؟]/g, ''))) r = r.replace(/،/g, ',').replace(/؛/g, ';').replace(/؟/g, '?');
    r = lead + r + trail;
    cache[str] = r;
    return r;
  }
  window.kjT = tr;

  var ATTR = ['placeholder', 'title', 'aria-label', 'alt', 'data-confirm'];
  function skip(el) {
    for (var n = el; n && n.nodeType === 1; n = n.parentNode) {
      if (SKIP[n.nodeName] || n.isContentEditable || (n.hasAttribute && n.hasAttribute('data-no-tr'))) return true;
    }
    return false;
  }
  function doEl(el) {
    for (var i = 0; i < ATTR.length; i++) {
      var v = el.getAttribute(ATTR[i]);
      if (v && AR.test(v)) { var t = tr(v); if (t !== v) el.setAttribute(ATTR[i], t); }
    }
    if (el.nodeName === 'INPUT' && /^(submit|button|reset)$/i.test(el.type) && AR.test(el.value)) { var u = tr(el.value); if (u !== el.value) el.value = u; }
  }
  function walk(root) {
    if (root.nodeType === 3) {
      if (AR.test(root.nodeValue) && !skip(root.parentNode)) { var n = tr(root.nodeValue); if (n !== root.nodeValue) root.nodeValue = n; }
      return;
    }
    if (root.nodeType !== 1 || skip(root)) return;
    doEl(root);
    var w = document.createTreeWalker(root, 5, null), node;
    while ((node = w.nextNode())) {
      if (node.nodeType === 1) { if (SKIP[node.nodeName]) continue; doEl(node); }
      else if (AR.test(node.nodeValue) && !skip(node.parentNode)) { var t = tr(node.nodeValue); if (t !== node.nodeValue) node.nodeValue = t; }
    }
  }

  // changes made by the page are queued and translated in one pass a moment later,
  // so a page that rewrites its own text can never lock up in a loop with us
  var q = [], timer = 0, rounds = 0;
  function flush() {
    timer = 0; var list = q; q = [];
    if (++rounds > 400) return; // safety valve, reset every second
    for (var i = 0; i < list.length; i++) if (list[i].isConnected !== false) walk(list[i]);
  }
  setInterval(function () { rounds = 0; }, 1000);
  function start() {
    if (document.title) document.title = tr(document.title);
    walk(document.body);
    H.classList.remove('kj-tr');
    new MutationObserver(function (ms) {
      for (var i = 0; i < ms.length; i++) {
        var m = ms[i];
        if (m.type === 'childList') { for (var j = 0; j < m.addedNodes.length; j++) q.push(m.addedNodes[j]); }
        else q.push(m.target);
      }
      if (!timer) timer = setTimeout(flush, 0);
    }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTR });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  setTimeout(function () { H.classList.remove('kj-tr'); }, 2500);

  ['alert', 'confirm', 'prompt'].forEach(function (k) {
    var f = window[k];
    window[k] = function (msg) { var a = [].slice.call(arguments); a[0] = tr(String(msg == null ? '' : msg)); return f.apply(window, a); };
  });
})();
