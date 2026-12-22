/* Tasty Bites – the menu as a real book: 3D page turns, plates rise off the paper, add to the basket from the page */
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const html = document.documentElement, Z = window.ZOrder;
  const root = $('#fb'), bookEl = $('#fbBook');
  if (!root || !Z) return;
  const L = (ar, en) => html.lang === 'en' ? en : ar;
  const N = (o, f) => o ? (html.lang === 'en' ? (o[f + 'En'] || o[f + 'Ar']) : (o[f + 'Ar'] || o[f + 'En'])) || '' : '';
  const esc = x => String(x == null ? '' : x).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  const fmt = n => Math.round(+n || 0).toLocaleString('en-US');
  const CUT = () => (window.TB && window.TB.CUT) || {};
  const SW = ['sw1', 'sw2', 'sw3'];

  let pages = [], leaves = [], n = 0, spread = true, built = '', busy = false;

  /* ---------- pages ---------- */
  function plan(){
    const cats = Z.data.menu; const cut = CUT();
    pages = [{ t: 'cover' }, { t: 'index' }];
    cats.forEach(c => {
      const has = it => !!(cut[it.id] || it.image);
      const A = c.items.filter(has).sort((a, b) => !!cut[b.id] - !!cut[a.id]), B = c.items.filter(it => !has(it));
      const P = Math.ceil(c.items.length / 4);
      if (!A.length) { for (let i = 0; i < c.items.length; i += 6) pages.push({ t: 'list', c, items: c.items.slice(i, i + 6), first: i === 0 }); return; }
      const feat = A.slice(0, P), rest = B.concat(A.slice(P));
      feat.forEach((f, k) => pages.push({ t: 'dish', c, items: [f].concat(rest.splice(0, 3)), first: k === 0 }));
      while (rest.length) pages.push({ t: 'list', c, items: rest.splice(0, 6), first: false });
    });
    if (spread && pages.length % 2 === 1) pages.push({ t: 'notes' });
    pages.push({ t: 'back' });
    if (spread && pages.length % 2 === 1) pages.splice(pages.length - 1, 0, { t: 'notes' });
  }
  const foot = i => `<footer class="pg-f"><span>${L('الجانب اللذيذ من الحياة', 'THE TASTY SIDE OF LIFE')}</span><b dir="ltr">${i}</b></footer>`;
  const addBtn = (id, big) => `<button type="button" class="${big ? 'pg-add' : 'pg-mini'}" data-add="${esc(id)}" aria-label="${L('أضف للسلة', 'Add to basket')}">${big ? `<span>+</span>${L('أضف للسلة', 'Add to basket')}` : '+'}</button>`;
  function pageHTML(p, i){
    if (p.t === 'cover') return `<div class="pg pg-cover"><div class="pc-frame"><img src="assets/img/logo.svg" alt="Tasty Bites"><b>${L('المنيو', 'MENU')}</b><small>${L('الجانب اللذيذ من الحياة', 'THE TASTY SIDE OF LIFE')}</small><em>${L('اسحب أو دوس عشان تفتح', 'Swipe or tap to open')}</em></div></div>`;
    if (p.t === 'back') return `<div class="pg pg-cover pg-backc"><div class="pc-frame"><img src="assets/img/logo.svg" alt=""><small>${L('كرافت زون B3 · مدينتي', 'Craft Zone B3 · Madinaty')}</small><small>${L('كل يوم 11 ص – 1 ص', 'Daily 11 AM – 1 AM')} · <span dir="ltr">0120 310 1104</span></small><em>${L('بالهنا والشفا', 'Enjoy every bite')}</em></div></div>`;
    if (p.t === 'notes') return `<div class="pg pg-notes"><div class="pn-in"><img src="assets/img/cut/sw2-s.webp" alt="" class="pn-plate"><p>${L('الطعم اللي هيبقى مكانك المفضل.', 'The taste that becomes your favourite spot.')}</p></div>${foot(i)}</div>`;
    if (p.t === 'index') {
      const cats = Z.data.menu;
      const rows = cats.map(c => { const at = pages.findIndex(x => x.c && x.c.id === c.id && x.first); return `<li><button type="button" data-goto="${at}"><span>${esc(N(c, 'name'))}</span><i></i><b dir="ltr">${at}</b></button></li>`; }).join('');
      return `<div class="pg pg-index"><h2>${L('أهلًا بيك', 'Welcome')}</h2><p class="pi-lead">${L('قلّب الصفحات، ودوس على أي طبق عشان تشوف تفاصيله، أو ضيفه للسلة على طول.', 'Turn the pages, tap any dish for details, or add it straight to your basket.')}</p><ol class="pi-list">${rows}</ol>${foot(i)}</div>`;
    }
    if (p.t === 'list') return `<div class="pg pg-listpage">
      <header class="pg-h"><span>${esc(N(p.c, 'name'))}${p.first ? '' : ` <i>${L('تابع', 'cont.')}</i>`}</span><img src="assets/img/favicon.svg" alt=""></header>
      <ul class="pg-biglist">${p.items.map(it => `<li data-dish="${esc(it.id)}"><div><b>${esc(N(it, 'name'))}</b><span>${esc(N(it, 'desc'))}</span></div><em dir="ltr">${fmt(it.price)}</em>${it.off ? '' : addBtn(it.id)}</li>`).join('')}</ul>
      ${foot(i)}</div>`;
    const f = p.items[0], cut = CUT()[f.id];
    const src = cut ? `assets/img/cut/${cut}-s.webp` : f.image ? f.image : '';
    const plate = src ? `<div class="pg-plate ${cut ? 'cut' : 'photo'}"><img src="${esc(src)}" alt="" loading="lazy" decoding="async"></div>` : `<div class="pg-plate none"><img src="assets/img/favicon.svg" alt=""></div>`;
    return `<div class="pg pg-dish">
      <header class="pg-h"><span>${esc(N(p.c, 'name'))}${p.first ? '' : ` <i>${L('تابع', 'cont.')}</i>`}</span><img src="assets/img/favicon.svg" alt=""></header>
      <div class="pg-hero" data-dish="${esc(f.id)}">${plate}<div class="steam"><i></i><i></i><i></i><i></i><i></i></div><span class="pg-price"><b>${fmt(f.price)}</b><small>${L('ج.م', 'EGP')}</small></span></div>
      <h3 class="pg-name" data-dish="${esc(f.id)}">${esc(N(f, 'name'))}</h3><p class="pg-desc">${esc(N(f, 'desc'))}</p>
      ${f.off ? `<span class="pg-off">${L('خلص النهارده', 'Sold out today')}</span>` : addBtn(f.id, true)}
      <ul class="pg-list">${p.items.slice(1).map(it => `<li data-dish="${esc(it.id)}"><span class="pl-n">${esc(N(it, 'name'))}</span><i></i><b dir="ltr">${fmt(it.price)}</b>${it.off ? '' : addBtn(it.id)}</li>`).join('')}</ul>
      ${foot(i)}</div>`;
  }

  /* ---------- build ---------- */
  function build(){
    spread = innerWidth >= 900;
    const key = html.lang + (spread ? 's' : 'm') + Z.data.v;
    if (key === built) return size(); built = key;
    plan();
    const rtl = html.dir === 'rtl';
    bookEl.className = 'fb-book ' + (spread ? 'spread' : 'single') + (rtl ? ' rtl' : '');
    let h = '';
    if (spread) { for (let k = 0; k < pages.length; k += 2) h += leaf(pageHTML(pages[k], k), pageHTML(pages[k + 1] || { t: 'notes' }, k + 1)); }
    else pages.forEach((p, k) => { h += leaf(pageHTML(p, k), `<div class="pg pg-paper"></div>`); });
    bookEl.innerHTML = h + `<div class="fb-fold" aria-hidden="true"></div>`;
    leaves = $$('.leaf', bookEl);
    n = Math.min(n, leaves.length - (spread ? 0 : 1));
    $('#fbTabs').innerHTML = Z.data.menu.map(c => `<button type="button" data-goto="${pages.findIndex(x => x.c && x.c.id === c.id && x.first)}">${esc(N(c, 'name'))}</button>`).join('');
    size(); paint(false);
  }
  const leaf = (front, back) => `<div class="leaf"><div class="face front">${front}<span class="shade"></span></div><div class="face back">${back}<span class="shade"></span></div></div>`;
  function size(){
    const topH = 140, availH = innerHeight - topH, availW = innerWidth - (spread ? 120 : 24);
    let ph = Math.min(availH, spread ? 700 : 760), pw = ph * .7;
    const cols = spread ? 2 : 1; if (pw * cols > availW) { pw = availW / cols; ph = pw / .7; }
    bookEl.style.setProperty('--pw', pw + 'px'); bookEl.style.setProperty('--ph', ph + 'px');
  }

  /* ---------- state ---------- */
  function visible(){ return spread ? [2 * n - 1, 2 * n] : [n]; }
  function paint(anim = true){
    const total = leaves.length;
    leaves.forEach((lf, k) => {
      const flipped = k < n;
      lf.classList.toggle('flipped', flipped);
      lf.style.zIndex = flipped ? k + 1 : total - k + 1;
      if (!anim) { lf.style.transition = 'none'; requestAnimationFrame(() => requestAnimationFrame(() => lf.style.transition = '')); }
    });
    if (spread) bookEl.dataset.pos = n === 0 ? 'closed' : n >= total ? 'end' : 'open'; else bookEl.dataset.pos = 'open';
    const vis = visible();
    $$('.pg', bookEl).forEach(pg => pg.classList.remove('live'));
    setTimeout(() => {
      leaves.forEach((lf, k) => {
        if (spread) { if (k === n - 1) $('.back .pg', lf).classList.add('live'); if (k === n) $('.front .pg', lf).classList.add('live'); }
        else if (k === n) $('.front .pg', lf).classList.add('live');
      });
    }, anim ? 520 : 60);
    const shown = vis.filter(x => x >= 0 && x < pages.length).map(x => x);
    $('#fbPg').textContent = `${(shown[0] || 0) + 1}${shown[1] !== undefined ? '–' + (shown[1] + 1) : ''} / ${pages.length}`;
    const curPage = pages[shown[shown.length - 1]] || pages[shown[0]];
    $$('#fbTabs button').forEach(b => { const p = pages[+b.dataset.goto]; b.classList.toggle('on', !!(curPage && curPage.c && p && p.c && p.c.id === curPage.c.id)); });
    $('.fb-prev', root).disabled = n <= 0; $('.fb-next', root).disabled = n >= leaves.length - (spread ? 0 : 1);
    paintCart();
  }
  function go(d){
    const max = leaves.length - (spread ? 0 : 1); const t = Math.max(0, Math.min(max, n + d)); if (t === n || busy) return;
    const lf = leaves[d > 0 ? n : n - 1]; lf.style.zIndex = 999; lf.classList.add('turning'); setTimeout(() => lf.classList.remove('turning'), 950);
    n = t; paint();
  }
  function jump(page){
    if (page < 0) return;
    const target = spread ? Math.ceil(page / 2) : page; if (target === n) return;
    const step = target > n ? 1 : -1; busy = true; let left = Math.abs(target - n);
    const tick = () => { busy = false; go(step); busy = true; if (--left > 0) setTimeout(tick, 110); else setTimeout(() => busy = false, 300); };
    tick();
  }

  /* ---------- open / close ---------- */
  function open(){
    if (!Z.data) { Z.ready && Z.ready.then(open); return; }
    build(); root.classList.add('on'); root.setAttribute('aria-hidden', 'false'); Z.lock(true);
    if (n === 0 && spread) setTimeout(() => { if (n === 0) go(1); }, 700);
  }
  function close(){ root.classList.remove('on'); root.setAttribute('aria-hidden', 'true'); Z.lock(false); }
  window.TBBook = { open, close };

  /* ---------- input ---------- */
  const fwd = () => html.dir === 'rtl' ? -1 : 1;
  $('.fb-next', root).addEventListener('click', () => go(1));
  $('.fb-prev', root).addEventListener('click', () => go(-1));
  root.addEventListener('click', e => {
    if (e.target.closest('[data-fb-close]')) return close();
    const g = e.target.closest('[data-goto]'); if (g) return jump(+g.dataset.goto);
    const a = e.target.closest('[data-add]'); if (a) { e.stopPropagation(); a.classList.add('pop'); setTimeout(() => a.classList.remove('pop'), 500); return Z.add(a.dataset.add, 1, a); }
    if (moved) return;
    const d = e.target.closest('[data-dish]'); if (d) return Z.dish(d.dataset.dish);
    const pg = e.target.closest('.leaf'); if (!pg) return;
    const r = bookEl.getBoundingClientRect(), x = (e.clientX - r.left) / r.width;
    const forward = fwd() > 0 ? x > .5 : x < .5; go(forward ? 1 : -1);
  });
  $('#fbCart').addEventListener('click', () => { close(); Z.open(); });
  document.addEventListener('keydown', e => {
    if (!root.classList.contains('on') || $('#zdSheet.open')) return;
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowRight') go(fwd()); if (e.key === 'ArrowLeft') go(-fwd());
  });
  let sx = 0, sy = 0, dragging = false, moved = false;
  bookEl.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; sx = e.clientX; sy = e.clientY; dragging = true; moved = false; });
  addEventListener('pointermove', e => { if (!dragging) return; if (Math.abs(e.clientX - sx) > 12) moved = true; });
  addEventListener('pointerup', e => {
    if (!dragging) return; dragging = false;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) { go((dx < 0 ? 1 : -1) * fwd()); setTimeout(() => moved = false, 50); }
    else moved = false;
  });

  /* ---------- cart badge ---------- */
  function paintCart(){ const b = $('#fbCart b'); if (b && Z.count) b.textContent = Z.count(); }
  document.addEventListener('tb:cart', paintCart);
  document.addEventListener('tb:lang', () => { if (Z.data) { built = ''; if (root.classList.contains('on')) build(); } });
  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (root.classList.contains('on')) build(); else built = ''; }, 200); });
})();
