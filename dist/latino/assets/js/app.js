(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const CFG = window.LT_CONFIG, T = window.LT_I18N, SIG = window.LT_SIG, ST = window.LT_STUDIO, MOODS = window.LT_MOODS,
    CATS = window.LT_CATS, MENU = window.LT_MENU;
  const root = document.documentElement;
  let lang = root.lang === 'en' ? 'en' : 'ar';
  const L = () => (lang === 'en' ? 1 : 0);
  const t = k => T[lang][k] ?? k;
  const tx = a => (Array.isArray(a) ? a[L()] : a);
  const fmt = n => Math.round(n).toLocaleString('en-US');
  const store = { get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  const plus = '<svg><use href="#i-plus"/></svg>';
  const CAT_ICO = { sweet: 'd-crepe', savory: 'd-crepe', hot: 'd-cup', cold: 'd-cup', fresh: 'd-straw', shake: 'd-cup', dessert: 'd-whisk', studio: 'd-crepe' };
  const thumb = it => it.img ? `<img src="assets/img/${it.img}-s.webp" alt="" loading="lazy">` : `<svg><use href="#${CAT_ICO[it.c] || 'd-crepe'}"/></svg>`;

  /* ---------- theme + lang ---------- */
  $('#themeBtn').onclick = () => { const n = root.dataset.theme === 'light' ? 'dark' : 'light'; root.dataset.theme = n; try { localStorage.setItem('lt-theme', n); } catch (e) {} };
  $('#langBtn').onclick = () => { lang = lang === 'ar' ? 'en' : 'ar'; try { localStorage.setItem('lt-lang', lang); } catch (e) {} applyLang(); };
  function applyLang() {
    root.lang = lang; root.dir = lang === 'en' ? 'ltr' : 'rtl';
    $('#langBtn span').textContent = lang === 'en' ? 'ع' : 'EN';
    $$('[data-i]').forEach(el => { const v = T[lang][el.dataset.i]; if (v != null) el.textContent = v; });
    $$('[data-ph]').forEach(el => el.placeholder = t(el.dataset.ph));
    document.title = lang === 'en' ? 'Latino Cafe & Crepe | Crêpes · Coffee · Delivery' : 'لاتينو كافيه آند كريب | Latino Cafe & Crepe';
    $('#iHours').textContent = tx(CFG.hours); $('#iAddr').textContent = tx(CFG.address);
    $('#iPhone').textContent = CFG.phone; $('#iPhone').href = 'https://wa.me/' + CFG.whatsapp;
    $('#waFloat').href = $('#waBtn').href = 'https://wa.me/' + CFG.whatsapp;
    $('#dFee').textContent = CFG.delivery; $('#dFree').textContent = CFG.freeOver;
    $('#wSsid').textContent = CFG.wifi.ssid;
    $('#yr').textContent = new Date().getFullYear();
    renderTicker(); renderSig(); renderStudio(); renderMoods(); renderTabs(); renderMenu(); renderCart(); picado(); pillPos();
  }

  /* ---------- header / nav ---------- */
  const hdr = $('#hdr');
  const onScroll = () => hdr.classList.toggle('solid', scrollY > innerHeight * 0.5);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  $('#navBtn').onclick = () => document.body.classList.toggle('nav-open');
  $$('#nav a').forEach(a => a.addEventListener('click', () => document.body.classList.remove('nav-open')));

  /* ---------- intro ---------- */
  let introDone = false;
  const endIntro = () => { if (introDone) return; introDone = true; $('#intro').classList.add('out'); document.body.classList.add('ready'); };
  addEventListener('load', () => setTimeout(endIntro, 1500));
  setTimeout(endIntro, 4200);

  /* ---------- ticker ---------- */
  function renderTicker() {
    const w = lang === 'en'
      ? ['Nutella crêpe', 'Spanish latte', 'Crêpe Latino', 'Churros', 'Free Wi‑Fi', 'Passion mojito', 'Lotus crunch', 'Delivery', 'Four cheese']
      : ['كريب نوتيلا', 'سبانيش لاتيه', 'كريب لاتينو', 'تشوروز', 'واي فاي مجاني', 'موهيتو باشون', 'لوتس كرانش', 'توصيل لحد البيت', 'فور تشيز'];
    const h = w.map(x => `<span>${x}</span>`).join('');
    $('#ticker').innerHTML = h + h;
  }

  /* ---------- papel picado ---------- */
  const PIC = ['#F07A1A', '#F7B500', '#E23B3B', '#3FA34D', '#2E9CCA', '#D9468C'];
  function picado() {
    $$('.picado').forEach((el, k) => {
      const W = 1440, n = innerWidth < 760 ? 9 : 16, fw = W / n;
      let flags = '';
      for (let i = 0; i < n; i++) {
        const x = i * fw + fw * .1, w = fw * .8, sag = Math.sin((i + .5) / n * Math.PI) * 16, y = 6 + sag, h = 56;
        const c = PIC[(i + k) % PIC.length];
        let zig = ''; const zz = 6; for (let j = zz; j >= 0; j--) zig += ` L${(x + w * j / zz).toFixed(1)} ${(y + h - (j % 2 ? 6 : 0)).toFixed(1)}`;
        flags += `<g class="fl" style="animation-delay:${(-i * .37).toFixed(2)}s"><path d="M${x.toFixed(1)} ${y.toFixed(1)} H${(x + w).toFixed(1)} V${(y + h - 6).toFixed(1)}${zig} Z" fill="${c}" mask="url(#pm${k})" opacity=".92"/></g>`;
      }
      const holes = `<rect width="${W}" height="100" fill="#fff"/>` + Array.from({ length: n }, (_, i) => {
        const cx = i * fw + fw / 2, cy = 30 + Math.sin((i + .5) / n * Math.PI) * 16;
        return `<circle cx="${cx}" cy="${cy}" r="${fw * .09}" fill="#000"/><path d="M${cx - fw * .22} ${cy + 14} l${fw * .07} -7 ${fw * .07} 7 -${fw * .07} 7z M${cx + fw * .08} ${cy + 14} l${fw * .07} -7 ${fw * .07} 7 -${fw * .07} 7z M${cx - fw * .07} ${cy - 15} l${fw * .07} -6 ${fw * .07} 6 -${fw * .07} 6z" fill="#000"/>`;
      }).join('');
      let string = 'M0 6'; for (let i = 0; i <= 24; i++) { const xx = i / 24 * W; string += ` L${xx.toFixed(0)} ${(6 + Math.sin(i / 24 * Math.PI) * 16).toFixed(1)}`; }
      el.innerHTML = `<svg viewBox="0 0 ${W} 100" preserveAspectRatio="none"><defs><mask id="pm${k}">${holes}</mask></defs><path d="${string}" stroke="rgba(243,238,228,.5)" stroke-width="1.5" fill="none"/>${flags}</svg>`;
    });
  }
  let rzT; addEventListener('resize', () => { clearTimeout(rzT); rzT = setTimeout(picado, 200); });

  /* ---------- signatures ---------- */
  function renderSig() {
    $('#sigGrid').innerHTML = SIG.map((s, i) => `<article class="sg rv${i === 0 ? ' feat' : ''}" data-id="${s.id}">
      <div class="sg-img"><img src="assets/img/${s.img}${i === 0 ? '' : '-s'}.webp" alt="${tx(s.n)}" loading="lazy"><span class="sg-tag">${tx(s.tag)}</span><span class="sg-no">0${i + 1}</span></div>
      <div class="sg-body"><h3>${tx(s.n)}</h3><p>${tx(s.d)}</p>
      <div class="sg-foot"><b class="price"><em>${fmt(s.p)}</em> <small>${t('cur')}</small></b><button class="add" aria-label="+" data-add="${s.id}">${plus}</button></div></div></article>`).join('');
    $$('#sigGrid .sg').forEach(c => c.onclick = e => { if (e.target.closest('.add')) return; openSheet(c.dataset.id); });
    observe();
  }

  /* ---------- crepe studio ---------- */
  const SLOTS = [[36, 36], [64, 40], [40, 64], [63, 63]];
  let sx = store.get('lt-st', null) || { type: 'sweet', sauce: 'nutella', tops: ['strawberry', 'banana'], fold: 'open' };
  const plate = $('#plate');
  function stPrice() {
    const sauce = ST.sauces[sx.type].find(s => s.id === sx.sauce);
    return ST.basePrice[sx.type] + (sauce ? sauce.p : 0) + sx.tops.reduce((a, id) => a + (ST.toppings[sx.type].find(x => x.id === id)?.p || 0), 0);
  }
  function pillPos() {
    const seg = $('#stType'), on = seg.querySelector('.on'), pill = seg.querySelector('.seg-pill');
    if (!on) return;
    pill.style.left = on.offsetLeft + 'px'; pill.style.width = on.offsetWidth + 'px';
  }
  function renderStudio(anim) {
    $$('#stType button').forEach(b => b.classList.toggle('on', b.dataset.t === sx.type));
    pillPos();
    $('#stSauces').innerHTML = ST.sauces[sx.type].map(s => `<button data-s="${s.id}" class="${s.id === sx.sauce ? 'on' : ''}"><i style="--c:${s.c}"></i>${tx(s.n)} <small>+${s.p}</small></button>`).join('');
    $('#stTops').innerHTML = ST.toppings[sx.type].map(s => `<button data-p="${s.id}" class="${sx.tops.includes(s.id) ? 'on' : ''}"><img src="assets/img/i-${s.id}.webp" alt="">${tx(s.n)} <small>+${s.p}</small></button>`).join('');
    $$('#stFold button').forEach(b => b.classList.toggle('on', b.dataset.f === sx.fold));
    $$('#stSauces button').forEach(b => b.onclick = () => { sx.sauce = sx.sauce === b.dataset.s ? null : b.dataset.s; drawStudio(true); renderStudio(); });
    $$('#stTops button').forEach(b => b.onclick = () => {
      const id = b.dataset.p, i = sx.tops.indexOf(id);
      if (i > -1) sx.tops.splice(i, 1); else { if (sx.tops.length >= 4) { toast(t('maxTop')); return; } sx.tops.push(id); }
      drawStudio(); renderStudio();
    });
    const sauce = ST.sauces[sx.type].find(s => s.id === sx.sauce);
    $('#stSummary').textContent = [t('base'), sauce ? tx(sauce.n) : null, ...sx.tops.map(id => tx(ST.toppings[sx.type].find(x => x.id === id).n))].filter(Boolean).join(' · ');
    const pe = $('#stPrice'), np = fmt(stPrice());
    if (pe.textContent !== np) { pe.textContent = np; const b = $('.st-price'); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); }
    store.set('lt-st', sx);
  }
  let shown = [];
  function drawStudio(redrizzle) {
    const sauce = ST.sauces[sx.type].find(s => s.id === sx.sauce);
    const dz = $('#drizzle');
    if (sauce) { dz.style.setProperty('--sauce', sauce.c); if (redrizzle || !dz.classList.contains('on')) { dz.classList.remove('on'); void dz.offsetWidth; dz.classList.add('on'); } }
    else dz.classList.remove('on');
    const tops = $('#tops');
    // remove deselected
    shown = shown.filter(s => { if (!sx.tops.includes(s.id)) { s.el.remove(); return false; } return true; });
    sx.tops.forEach((id, i) => {
      let s = shown.find(x => x.id === id);
      if (!s) { const el = document.createElement('div'); el.className = 'tp'; el.innerHTML = `<img src="assets/img/i-${id}.webp" alt="">`; el.style.setProperty('--r', (Math.random() * 60 - 30).toFixed(0) + 'deg'); tops.appendChild(el); s = { id, el }; shown.push(s); }
      const [x, y] = SLOTS[i]; s.el.style.left = x + '%'; s.el.style.top = y + '%';
    });
    plate.classList.remove('f-tri', 'f-roll'); if (sx.fold !== 'open') plate.classList.add('f-' + sx.fold);
  }
  $$('#stType button').forEach(b => b.onclick = () => {
    if (sx.type === b.dataset.t) return;
    sx.type = b.dataset.t; sx.sauce = ST.sauces[sx.type][0].id; sx.tops = [ST.toppings[sx.type][0].id];
    $('#tops').innerHTML = ''; shown = []; drawStudio(true); renderStudio();
  });
  $$('#stFold button').forEach(b => b.onclick = () => { sx.fold = b.dataset.f; drawStudio(); renderStudio(); });
  $('#stReset').onclick = () => { sx = { type: sx.type, sauce: null, tops: [], fold: 'open' }; $('#tops').innerHTML = ''; shown = []; drawStudio(); renderStudio(); };
  $('#stAdd').onclick = () => {
    const sauce = ST.sauces[sx.type].find(s => s.id === sx.sauce);
    const parts = i => [sauce ? sauce.n[i] : null, ...sx.tops.map(id => ST.toppings[sx.type].find(x => x.id === id).n[i]), [T.ar['f' + cap(sx.fold)], T.en['f' + cap(sx.fold)]][i]].filter(Boolean).join('، ');
    const key = 'st-' + sx.type + '-' + (sx.sauce || '0') + '-' + sx.tops.slice().sort().join('.') + '-' + sx.fold;
    addCart({ key, id: key, c: 'studio', n: [sx.type === 'sweet' ? 'كريب حلو على مزاجك' : 'كريب حادق على مزاجك', sx.type === 'sweet' ? 'Custom sweet crêpe' : 'Custom savoury crêpe'], d: [parts(0), parts(1)], p: stPrice() });
    plate.animate([{ transform: getComputedStyle(plate).transform }, { transform: 'scale(.92) rotate(-6deg)' }, { transform: getComputedStyle(plate).transform }], { duration: 500, easing: 'ease-out' });
  };
  const cap = s => s[0].toUpperCase() + s.slice(1);

  /* ---------- coffee bar ---------- */
  let moodId = store.get('lt-mood', 'wake');
  function renderMoods() {
    $('#moods').innerHTML = MOODS.map(m => `<button class="mood ${m.id === moodId ? 'on' : ''}" data-m="${m.id}"><em>${m.ico}</em>${tx(m.n)}</button>`).join('');
    $$('#moods .mood').forEach(b => b.onclick = () => { moodId = b.dataset.m; store.set('lt-mood', moodId); renderMoods(); pour(true); });
    pour(false);
  }
  function pour(anim) {
    const m = MOODS.find(x => x.id === moodId) || MOODS[0], d = m.drink, img = $('#pourImg');
    const apply = () => {
      img.src = `assets/img/${d.img}.webp`; img.alt = tx(d.n);
      $('#pourName').textContent = tx(d.n); $('#pourDesc').textContent = tx(d.d);
      $('#pourPrice').textContent = fmt(d.p); $('#pourTemp').textContent = d.temp === 'hot' ? '♨ ' + t('hot') : '❄ ' + t('cold');
      $('#mCaf').style.width = '0'; $('#mSw').style.width = '0';
      requestAnimationFrame(() => setTimeout(() => { $('#mCaf').style.width = d.caf + '%'; $('#mSw').style.width = d.sw + '%'; img.classList.remove('swap'); }, 60));
    };
    if (anim) { img.classList.add('swap'); setTimeout(apply, 300); } else apply();
    $('#pourAdd').onclick = () => addById(d.id);
  }

  /* ---------- wifi ---------- */
  let wifiShown = false;
  $('#wBtn').onclick = () => {
    const p = $('#wPass');
    if (!wifiShown) { wifiShown = true; p.textContent = CFG.wifi.pass; p.classList.remove('blur'); $('#wBtn').textContent = t('copy'); $('#wBtn').dataset.i = 'copy'; }
    else { try { navigator.clipboard.writeText(CFG.wifi.pass); } catch (e) {} toast(t('copied')); }
  };

  /* ---------- menu ---------- */
  let cat = 'all', q = '';
  function renderTabs() {
    $('#tabs').innerHTML = `<button data-c="all" class="${cat === 'all' ? 'on' : ''}">${lang === 'en' ? 'All' : 'الكل'}</button>` + CATS.map(c => `<button data-c="${c.id}" class="${c.id === cat ? 'on' : ''}">${tx(c.n)}</button>`).join('');
    $$('#tabs button').forEach(b => b.onclick = () => { cat = b.dataset.c; renderTabs(); renderMenu(); });
  }
  function renderMenu() {
    const qq = q.trim().toLowerCase();
    const list = MENU.filter(m => (cat === 'all' || m.c === cat) && (!qq || (m.n[0] + ' ' + m.n[1] + ' ' + m.d[0] + ' ' + m.d[1]).toLowerCase().includes(qq)));
    if (!list.length) { $('#menuList').innerHTML = `<p class="no-res">${t('noRes')}</p>`; return; }
    $('#menuList').innerHTML = CATS.filter(c => list.some(m => m.c === c.id)).map(c => `<div class="menu-cat"><h3>${tx(c.n)}</h3><div class="menu-grid">${list.filter(m => m.c === c.id).map(m => `<div class="mi" data-id="${m.id}"><div class="mi-img">${thumb(m)}</div><div class="mi-txt"><b>${tx(m.n)}</b><small>${tx(m.d)}</small></div><span class="mi-dots"></span><b class="price"><em>${fmt(m.p)}</em> <small>${t('cur')}</small></b><button class="add" aria-label="+" data-add="${m.id}">${plus}</button></div>`).join('')}</div></div>`).join('');
    $$('#menuList .mi').forEach(r => r.onclick = e => { if (e.target.closest('.add')) return; openSheet(r.dataset.id); });
  }
  $('#q').addEventListener('input', e => { q = e.target.value; renderMenu(); });

  /* ---------- sheet ---------- */
  let shItem = null, shQty = 1;
  const findItem = id => MENU.find(m => m.id === id) || SIG.find(s => s.id === id);
  function openSheet(id) {
    const m = MENU.find(x => x.id === id) || findItem(id); if (!m) return;
    const s = SIG.find(x => x.id === id);
    shItem = m; shQty = 1;
    $('#shImgWrap').innerHTML = m.img ? `<img src="assets/img/${m.img}.webp" alt="">` : `<svg><use href="#${CAT_ICO[m.c] || 'd-crepe'}"/></svg>`;
    $('#shName').textContent = tx(m.n); $('#shDesc').textContent = tx(s ? s.d : m.d);
    $('#shQty').textContent = 1; $('#shPrice').textContent = fmt(m.p);
    $('#sheet').classList.add('on'); $('#scrim').classList.add('on');
  }
  function closeSheet() { $('#sheet').classList.remove('on'); if (!$('#drawer').classList.contains('on')) $('#scrim').classList.remove('on'); }
  $('#shClose').onclick = closeSheet;
  $('#sheet').onclick = e => { if (e.target.id === 'sheet') closeSheet(); };
  $('#shMinus').onclick = () => { shQty = Math.max(1, shQty - 1); $('#shQty').textContent = shQty; $('#shPrice').textContent = fmt(shItem.p * shQty); };
  $('#shPlus').onclick = () => { shQty = Math.min(20, shQty + 1); $('#shQty').textContent = shQty; $('#shPrice').textContent = fmt(shItem.p * shQty); };
  $('#shAdd').onclick = () => { addById(shItem.id, shQty); closeSheet(); };
  $('#shAdd svg').innerHTML = '<use href="#i-plus"/>';

  /* ---------- cart ---------- */
  let cart = store.get('lt-cart', []);
  const tableParam = new URLSearchParams(location.search).get('table');
  let oType = tableParam ? 'table' : store.get('lt-otype', 'del');
  if (tableParam) { $('#tableBanner').hidden = false; $('#tableNo').textContent = tableParam; $('#fTable').value = tableParam; setTimeout(() => $('#tableBanner').hidden = true, 6000); }
  function addById(id, qty = 1) {
    const m = MENU.find(x => x.id === id) || SIG.find(x => x.id === id); if (!m) return;
    addCart({ key: id, id, c: m.c, img: m.img, n: m.n, d: m.d, p: m.p }, qty);
  }
  function addCart(it, qty = 1) {
    const ex = cart.find(c => c.key === it.key);
    if (ex) ex.q += qty; else cart.push({ ...it, q: qty });
    saveCart(); toast(t('added'));
    const b = $('#cartBtn'); b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump');
  }
  function saveCart() { store.set('lt-cart', cart); renderCart(); }
  function totals() {
    const sub = cart.reduce((a, c) => a + c.p * c.q, 0);
    const del = oType === 'del' && sub > 0 && sub < CFG.freeOver ? CFG.delivery : 0;
    return { sub, del, tot: sub + del };
  }
  function renderCart() {
    const n = cart.reduce((a, c) => a + c.q, 0);
    const cc = $('#cartCount'); cc.textContent = n; cc.classList.toggle('on', n > 0);
    $('#drList').innerHTML = cart.length ? cart.map((c, i) => `<div class="dr-item"><div class="mi-img">${thumb(c)}</div><div class="t"><b>${tx(c.n)}</b>${c.c === 'studio' ? `<small>${tx(c.d)}</small>` : ''}<em>${fmt(c.p * c.q)} ${t('cur')}</em></div><div class="stepper"><button data-m="${i}">−</button><b>${c.q}</b><button data-p="${i}">+</button></div></div>`).join('') : `<p class="dr-empty">${t('empty')}</p>`;
    $$('#drList [data-m]').forEach(b => b.onclick = () => { const c = cart[+b.dataset.m]; c.q--; if (c.q <= 0) cart.splice(+b.dataset.m, 1); saveCart(); });
    $$('#drList [data-p]').forEach(b => b.onclick = () => { cart[+b.dataset.p].q++; saveCart(); });
    $('#drFoot').style.display = cart.length ? '' : 'none';
    $$('#oType button').forEach(b => b.classList.toggle('on', b.dataset.o === oType));
    $('#fAddr').hidden = oType !== 'del'; $('#fTable').hidden = oType !== 'table';
    const { sub, del, tot } = totals();
    $('#drSub').textContent = fmt(sub) + ' ' + t('cur'); $('#drDel').textContent = oType === 'del' ? (del ? fmt(del) + ' ' + t('cur') : t('freeDel')) : '—';
    $('#drTot').textContent = fmt(tot) + ' ' + t('cur');
    $('#drNote').textContent = oType === 'del' && sub > 0 && sub < CFG.freeOver ? t('freeLeft').replace('{n}', fmt(CFG.freeOver - sub)) : '';
  }
  $$('#oType button').forEach(b => b.onclick = () => { oType = b.dataset.o; store.set('lt-otype', oType); renderCart(); });
  const openDrawer = () => { $('#drawer').classList.add('on'); $('#scrim').classList.add('on'); };
  const closeDrawer = () => { $('#drawer').classList.remove('on'); $('#scrim').classList.remove('on'); closeSheet(); };
  $('#cartBtn').onclick = openDrawer; $('#drClose').onclick = closeDrawer; $('#scrim').onclick = closeDrawer;
  $('#drClear').onclick = () => { cart = []; saveCart(); };
  $('#drSend').onclick = () => {
    if (!cart.length) return;
    const { sub, del, tot } = totals(), ar = lang === 'ar';
    let msg = ar ? 'أهلاً لاتينو 👋 عايز أطلب:\n' : 'Hi Latino 👋 I’d like to order:\n';
    cart.forEach(c => { msg += `• ${c.q} × ${tx(c.n)}${c.c === 'studio' ? ' (' + tx(c.d) + ')' : ''} = ${fmt(c.p * c.q)} ${t('cur')}\n`; });
    msg += `\n${t('subtotal')}: ${fmt(sub)} ${t('cur')}`;
    if (oType === 'del') msg += `\n${t('deliveryL')}: ${del ? fmt(del) + ' ' + t('cur') : t('freeDel')}`;
    msg += `\n${t('total')}: ${fmt(tot)} ${t('cur')}\n\n${t(oType === 'del' ? 'oDel' : oType === 'pick' ? 'oPick' : 'oTable')}`;
    const nm = $('#fName').value.trim(), ad = $('#fAddr').value.trim(), tb = $('#fTable').value.trim();
    if (nm) msg += `\n${t('name')}: ${nm}`;
    if (oType === 'del' && ad) msg += `\n${t('addr')}: ${ad}`;
    if (oType === 'table' && tb) msg += `\n${t('tableNo')}: ${tb}`;
    open('https://wa.me/' + CFG.whatsapp + '?text=' + encodeURIComponent(msg), '_blank');
  };
  document.addEventListener('click', e => { const b = e.target.closest('[data-add]'); if (b) { e.stopPropagation(); addById(b.dataset.add); } });
  addEventListener('keydown', e => { if (e.key === 'Escape') closeDrawer(); });

  /* ---------- toast ---------- */
  let tT; function toast(m) { const el = $('#toast'); el.textContent = m; el.classList.add('on'); clearTimeout(tT); tT = setTimeout(() => el.classList.remove('on'), 1800); }

  /* ---------- reveal ---------- */
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .12 }) : null;
  function observe() { $$('.rv:not(.in), .doodle:not(.in)').forEach(el => io ? io.observe(el) : el.classList.add('in')); }
  $$('.sec-head, .st-stage, .st-panel, .pour, .perk, .visit-card, .moods').forEach(el => el.classList.add('rv'));
  // studio: drop toppings when it scrolls into view
  if (io) { const so = new IntersectionObserver(es => { if (es[0].isIntersecting) { drawStudio(true); so.disconnect(); } }, { threshold: .3 }); so.observe($('#plate')); } else drawStudio(true);

  /* ---------- hero scroll sequence ---------- */
  const canvas = $('#seq'), ctx = canvas.getContext('2d');
  const isM = matchMedia('(max-width:760px)').matches;
  const FR = CFG.frames || 0, frames = []; let curF = -1;
  function size() { const r = canvas.getBoundingClientRect(); canvas.width = r.width * Math.min(devicePixelRatio, 2); canvas.height = r.height * Math.min(devicePixelRatio, 2); curF = -1; draw(); }
  function drawImg(img) {
    const cw = canvas.width, ch = canvas.height, ir = img.width / img.height, cr = cw / ch;
    let w, h; if (ir > cr) { h = ch; w = h * ir; } else { w = cw; h = w / ir; }
    const x = isM ? (cw - w) / 2 : cw - w;
    ctx.drawImage(img, x, (ch - h) / 2, w, h);
  }
  function heroP() { const hero = $('#hero'), r = hero.getBoundingClientRect(); return Math.min(1, Math.max(0, -r.top / (hero.offsetHeight - innerHeight))); }
  function draw() {
    const p = heroP();
    $('#pmFill').style.strokeDashoffset = 148 * (1 - p);
    if (!FR) return;
    let i = Math.round(p * (FR - 1));
    while (i > 0 && !(frames[i] && frames[i].complete && frames[i].naturalWidth)) i--;
    if (i === curF || !frames[i] || !frames[i].naturalWidth) return;
    curF = i; drawImg(frames[i]); $('#seqPoster').style.opacity = 0;
  }
  if (FR) {
    for (let i = 0; i < FR; i++) {
      const img = new Image(); img.decoding = 'async';
      img.src = `assets/seq/${isM ? 'm' : 'd'}/${String(i + 1).padStart(3, '0')}.webp`;
      img.onload = () => { if (i === 0) size(); };
      frames.push(img);
    }
    addEventListener('resize', size);
  }
  let ticking = false;
  addEventListener('scroll', () => { if (ticking) return; ticking = true; requestAnimationFrame(() => { draw(); ticking = false; }); }, { passive: true });

  applyLang();
  observe();
  draw();
})();
