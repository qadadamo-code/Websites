/* Kajo & Bon promo engine (mirror of apply_promos() in inc/phase3.php). Shared by the POS and the website.
   lines: [{pid, cat, qty, total}] ; offers: public offers ; returns [{id, name, name_en, times, discount}] */
(function (g) {
  var KINDS = { bundle: 1, bxgy: 1, mix: 1 };
  function match(sel, c) {
    if (!sel) return false;
    if (sel.pid) return c.pid === +sel.pid;
    if (sel.pids && sel.pids.length) return sel.pids.map(Number).indexOf(c.pid) >= 0;
    if (sel.cat) return c.cat === +sel.cat;
    return false;
  }
  function apply(lines, offers) {
    var pool = [];
    lines.forEach(function (l) { if (l.pid && l.qty > 0) pool.push({ pid: +l.pid, cat: +(l.cat || 0), left: +l.qty, unit: l.total / l.qty }); });
    function take(sel, qty, order, dry) {
      var idx = [];
      pool.forEach(function (c, k) { if (c.left > 1e-9 && match(sel, c)) idx.push(k); });
      idx.sort(function (a, b) { return order === 'cheap' ? pool[a].unit - pool[b].unit : pool[b].unit - pool[a].unit; });
      var have = 0; idx.forEach(function (k) { have += pool[k].left; });
      if (have + 1e-9 < qty) return null;
      var value = 0, need = qty;
      for (var i = 0; i < idx.length && need > 1e-9; i++) { var k = idx[i], t = Math.min(need, pool[k].left); value += t * pool[k].unit; if (!dry) pool[k].left -= t; need -= t; }
      return value;
    }
    var res = [];
    (offers || []).forEach(function (o) {
      if (!KINDS[o.kind]) return;
      var r = o.rules || {}, max = Math.max(1, +(r.max || 50)), times = 0, disc = 0;
      for (var n = 0; n < max; n++) {
        if (o.kind === 'bundle') {
          var items = r.items || [], ok = items.length > 0;
          items.forEach(function (it) { if (ok && take({ pid: it.pid }, +it.qty, 'cheap', true) === null) ok = false; });
          if (!ok) break;
          var normal = 0; items.forEach(function (it) { normal += take({ pid: it.pid }, +it.qty, 'cheap', false); });
          disc += Math.max(0, normal - o.value * 100);
        } else if (o.kind === 'bxgy') {
          var bq = +((r.buy || {}).qty || 0), gq = +((r.get || {}).qty || 0);
          if (bq <= 0 || gq <= 0) break;
          var snap = pool.map(function (c) { return Object.assign({}, c); });
          var gv = take(r.get, gq, 'cheap', false);
          if (gv === null || take(r.buy, bq, 'dear', false) === null) { pool = snap; break; }
          disc += gv * Math.min(100, o.value) / 100;
        } else {
          var nq = +(r.qty || 0);
          if (nq <= 0) break;
          var v = take(r.pool || {}, nq, 'dear', false);
          if (v === null) break;
          disc += r.pct ? v * Math.min(100, o.value) / 100 : Math.max(0, v - o.value * 100);
        }
        times++;
      }
      if (times && disc > 0) res.push({ id: o.id, name: o.name, name_en: o.name_en, times: times, discount: Math.round(disc) });
    });
    return res;
  }
  g.KJPromo = { apply: apply, isPromo: function (o) { return !!KINDS[o.kind]; } };
})(window);
