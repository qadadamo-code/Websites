(() => {
  const D = window.MR, $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const html = document.documentElement;
  const store = { get(k, d) { try { return localStorage.getItem(k) ?? d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
  let lang = store.get('mr_lang', 'ar');
  let theme = store.get('mr_theme', 'light');
  const fmt = n => n.toLocaleString('en-US');

  const T = {
    en: {
      lang: 'ع', nav_rooms: 'Rooms', nav_lab: 'Light lab', nav_shop: 'Shop', nav_visit: 'Visit',
      hero_eye: 'Hurghada · Nasr Street', hero_t1: 'Furniture that makes a home', hero_t2: 'and light that finishes the story',
      hero_sub: 'Living, dining, bedrooms, kitchens and TV units, plus every chandelier and lamp you need for a warmer room.',
      hero_btn1: 'Browse pieces', hero_btn2: 'WhatsApp us', pull: 'Pull for light', st_day: 'Day', st_night: 'Night',
      intro: 'At Marosca we choose every piece to live with you for years: honest materials, clean craft, and designs made for Hurghada homes that love light and the sea.',
      s1: 'departments under one roof', s2: 'followers on Facebook', s3: 'delivery & measuring in Hurghada',
      rooms_k: 'Departments', rooms_t: 'Every room in your home has a corner here',
      lab_k: 'Light lab', lab_t: 'Same room, a whole new mood', lab_p: 'Pick a light colour and move the dimmer to see how the right bulb changes an entire room. Our team helps you choose chandeliers and lamps for every space.',
      lab_dim: 'Dimmer', lab_btn: 'Free lighting advice',
      shop_k: 'Showroom picks', shop_t: 'Pieces we love', shop_note: '* Prices and photos are samples. Full list and current prices at the showroom or on WhatsApp.',
      off_k: 'Friday deals', off_t: 'Up to 30% off, plus 10% for cash', off_p: 'On selected living-room and lighting pieces, for a limited time.', off_btn: 'Claim the offer', d: 'days', h: 'hrs', m: 'min',
      book_k: 'Home consultation', book_t: 'Send us your sizes, we send ideas', book_p: 'Tell us the room, the space and the style you like, and we send suggestions and prices on WhatsApp, or book a measuring visit in Hurghada.',
      st1: 'Pick the room and style', st2: 'Get ideas and prices', st3: 'Delivered and installed at home',
      f_room: 'Room', f_style: 'Style', sty1: 'Modern', sty2: 'Neo-classic', sty3: 'Coastal', f_size: 'Approx. area (m²)', f_name: 'Name', f_area: 'Area in Hurghada', f_send: 'Send on WhatsApp',
      v_k: 'Visit us', v_t: 'The showroom is waiting', v_addr: 'Nasr Street, next to B.TECH, Hurghada', v_hours: 'Daily, 11 am to 11 pm', v_btn: 'Book a visit', v_map: 'Open map',
      f_tag: 'Furniture & lighting · Hurghada', made: 'Designed & built by',
      cart_t: 'Inquiry list', cart_sum: 'Approx. total', cart_send: 'Send list on WhatsApp', empty: 'Your list is empty. Add pieces to ask about price and availability.',
      add: 'Add', added: 'Added', toast: 'Added to your list', egp: 'EGP', mb_wa: 'WhatsApp', mb_shop: 'Shop', mb_map: 'Map',
      marq: ['Living rooms', 'Dining', 'Bedrooms', 'Kitchens', 'TV units', 'Chandeliers', 'Lamps', 'Mirrors & decor'],
      wa: { hello: 'Hello Marosca, I would like to ask about your furniture.', lighting: 'Hello Marosca, I would like free lighting advice for my home.', offer: 'Hello Marosca, I would like to know more about the Friday deals.', visit: 'Hello Marosca, I would like to book a showroom visit.' }
    },
    ar: {
      lang: 'EN', add: 'أضف', added: 'اتضاف', toast: 'اتضاف لقائمتك', egp: 'ج.م', empty: 'القائمة فاضية. ضيف القطع اللي عايز تسأل على سعرها وتوفرها.',
      marq: ['ريسبشن', 'سفرة', 'غرف نوم', 'مطابخ', 'وحدات تلفزيون', 'نجف', 'أباجورات', 'مرايات وديكور'],
      wa: { hello: 'أهلاً ماروسكا، حابب أستفسر عن الأثاث.', lighting: 'أهلاً ماروسكا، حابب استشارة إضاءة مجانية لبيتي.', offer: 'أهلاً ماروسكا، حابب أعرف تفاصيل عروض الجمعة.', visit: 'أهلاً ماروسكا، حابب أحجز زيارة للمعرض.' }
    }
  };
  // keep the Arabic originals from the HTML
  $$('[data-i]').forEach(el => { const k = el.dataset.i; if (!(k in T.ar)) T.ar[k] = el.textContent; });
  const t = k => (T[lang][k] ?? T.ar[k] ?? k);
  const L = o => lang === 'ar' ? o.ar : o.en;

  const wa = msg => { const u = 'https://wa.me/' + D.whatsapp + '?text=' + encodeURIComponent(msg); window.open(u, '_blank', 'noopener'); };
  document.addEventListener('click', e => { const a = e.target.closest('.js-wa'); if (a) { e.preventDefault(); wa(t('wa')[a.dataset.msg] || t('wa').hello); } });

  /* ---------- i18n + theme ---------- */
  function applyLang() {
    html.lang = lang; html.dir = lang === 'ar' ? 'rtl' : 'ltr';
    $$('[data-i]').forEach(el => { const v = t(el.dataset.i); if (typeof v === 'string') el.textContent = v; });
    $('#fArea').placeholder = lang === 'ar' ? 'الدهار، السقالة، الكوثر…' : 'Dahar, Sakkala, El Kawther…';
    buildMarq(); buildRooms(); buildModes(); buildFilters(); buildGrid(); buildRoomSelect(); renderCart(); splitIntro();
    store.set('mr_lang', lang);
  }
  function applyTheme() { html.dataset.theme = theme; store.set('mr_theme', theme); }
  $('#langBtn').onclick = () => { lang = lang === 'ar' ? 'en' : 'ar'; applyLang(); };
  $('#themeBtn').onclick = () => { theme = theme === 'dark' ? 'light' : 'dark'; applyTheme(); };
  $('#burger').onclick = () => document.body.classList.toggle('menu-open');
  $$('#nav a').forEach(a => a.onclick = () => document.body.classList.remove('menu-open'));

  /* ---------- marquee ---------- */
  function buildMarq() { const items = t('marq').map(x => `<span>${x}</span>`).join(''); $('#marq').innerHTML = items + items + items + items; }

  /* ---------- rooms ---------- */
  function buildRooms() {
    $('#roomsTrack').innerHTML = D.rooms.map((r, i) => `<a class="room rv" href="#shop" data-room="${r.id}"><img src="assets/img/${r.img}" alt="" loading="lazy"><span class="room__go"><svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span><div class="room__b"><span class="room__n">0${i + 1}</span><h3>${L(r)}</h3><p>${lang === 'ar' ? r.dAr : r.dEn}</p></div></a>`).join('');
    $$('.room').forEach(el => el.onclick = () => { const f = el.dataset.room === 'lighting' ? 'lighting' : 'all'; setFilter(f); });
    observe();
  }

  /* ---------- light lab ---------- */
  let mode = 'warm';
  function buildModes() {
    const col = { warm: '#ffb45c', neutral: '#fff0cf', cool: '#bcd6ff' };
    $('#labModes').innerHTML = D.lightModes.map(m => `<button class="mode${m.id === mode ? ' on' : ''}" data-m="${m.id}" style="--c:${col[m.id]}"><i style="background:${col[m.id]}"></i><b>${L(m)}</b><small>${m.k}K</small></button>`).join('');
    $$('.mode').forEach(b => b.onclick = () => { mode = b.dataset.m; $$('.mode').forEach(x => x.classList.toggle('on', x === b)); paintLab(); });
    paintLab();
  }
  function paintLab() {
    const m = D.lightModes.find(x => x.id === mode), v = +$('#dim').value;
    $('#labTint').style.background = `radial-gradient(ellipse at 50% 30%, ${m.tint.replace(/[\d.]+\)$/, (+m.tint.match(/[\d.]+\)$/)[0].slice(0, -1) * 2.2).toFixed(2) + ')')}, ${m.tint} 60%)`;
    $('#labDark').style.opacity = ((100 - v) / 100 * 0.72).toFixed(2);
    $('#dimOut').textContent = v + '%'; $('#labK').textContent = m.k + 'K';
  }
  $('#dim').oninput = paintLab;

  /* ---------- shop ---------- */
  let filter = 'all';
  const cart = JSON.parse(store.get('mr_cart', '{}'));
  const color = {};
  function buildFilters() {
    $('#filters').innerHTML = D.cats.map(c => `<button data-f="${c.id}" class="${c.id === filter ? 'on' : ''}">${L(c)}</button>`).join('');
    $$('#filters button').forEach(b => b.onclick = () => setFilter(b.dataset.f));
  }
  function setFilter(f) { filter = f; $$('#filters button').forEach(b => b.classList.toggle('on', b.dataset.f === f)); $$('.card').forEach(c => c.classList.toggle('hide', f !== 'all' && c.dataset.cat !== f)); }
  function buildGrid() {
    $('#grid').innerHTML = D.products.map(p => {
      const off = p.old ? Math.round((1 - p.price / p.old) * 100) : 0;
      return `<article class="card rv" data-cat="${p.cat}" data-id="${p.id}">
        <div class="card__ph"><img src="assets/img/${p.img}" alt="${L(p)}" loading="lazy">${off ? `<span class="card__off">-${off}%</span>` : ''}</div>
        <div class="card__b"><h3>${L(p)}</h3><p class="card__m">${lang === 'ar' ? p.mAr : p.mEn}</p>
        <div class="sw">${p.colors.map((c, i) => `<button style="background:${c}" data-c="${i}" class="${(color[p.id] || 0) === i ? 'on' : ''}" aria-label="color"></button>`).join('')}</div>
        <div class="card__f"><div class="price">${p.old ? `<s>${fmt(p.old)}</s>` : ''}${fmt(p.price)}<small>${t('egp')}</small></div>
        <button class="add${cart[p.id] ? ' in' : ''}">${cart[p.id] ? '✓ ' + t('added') : '+ ' + t('add')}</button></div></div></article>`;
    }).join('');
    $$('.card').forEach(c => {
      const id = c.dataset.id;
      $$('.sw button', c).forEach(b => b.onclick = () => { color[id] = +b.dataset.c; $$('.sw button', c).forEach(x => x.classList.toggle('on', x === b)); });
      $('.add', c).onclick = () => { cart[id] = (cart[id] || 0) + 1; save(); toast(t('toast')); buildGrid(); };
    });
    setFilter(filter); observe();
  }
  function save() { store.set('mr_cart', JSON.stringify(cart)); renderCart(); }
  function renderCart() {
    const ids = Object.keys(cart).filter(k => cart[k] > 0);
    const n = ids.reduce((s, k) => s + cart[k], 0);
    $('#cartCount').textContent = n; $('#cartBtn').classList.toggle('has', n > 0);
    let sum = 0;
    $('#cartList').innerHTML = ids.length ? ids.map(id => { const p = D.products.find(x => x.id === id); sum += p.price * cart[id];
      return `<div class="ci"><img src="assets/img/${p.img}" alt=""><div><b>${L(p)}</b><small>${fmt(p.price)} ${t('egp')}</small></div><div class="qty"><button data-q="-1" data-id="${id}">−</button><span>${cart[id]}</span><button data-q="1" data-id="${id}">+</button></div></div>`; }).join('') : `<p class="empty">${t('empty')}</p>`;
    $('#cartSum').textContent = fmt(sum) + ' ' + t('egp');
    $$('.qty button').forEach(b => b.onclick = () => { cart[b.dataset.id] = Math.max(0, cart[b.dataset.id] + +b.dataset.q); if (!cart[b.dataset.id]) delete cart[b.dataset.id]; save(); buildGrid(); });
  }
  const drawer = $('#drawer'), veil = $('#veil');
  const openD = o => { drawer.classList.toggle('open', o); veil.classList.toggle('on', o); drawer.setAttribute('aria-hidden', !o); };
  $('#cartBtn').onclick = () => openD(true); $('#drawerX').onclick = veil.onclick = () => { openD(false); document.body.classList.remove('menu-open'); };
  $('#cartSend').onclick = () => {
    const ids = Object.keys(cart); if (!ids.length) return toast(t('empty'));
    const lines = ids.map(id => { const p = D.products.find(x => x.id === id); return `• ${L(p)} × ${cart[id]}`; });
    wa((lang === 'ar' ? 'أهلاً ماروسكا، حابب أستفسر عن القطع دي:\n' : 'Hello Marosca, I would like to ask about these pieces:\n') + lines.join('\n') + (lang === 'ar' ? '\nهل متوفرة؟ وإيه الأسعار والألوان؟' : '\nAre they available? Prices and colours?'));
  };
  let tt; function toast(m) { const el = $('#toast'); el.textContent = m; el.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => el.classList.remove('on'), 1800); }

  /* ---------- booking form ---------- */
  function buildRoomSelect() { $('#fRoom').innerHTML = D.rooms.map(r => `<option value="${r.id}">${L(r)}</option>`).join(''); }
  $$('#fStyle button').forEach(b => b.onclick = () => $$('#fStyle button').forEach(x => x.classList.toggle('on', x === b)));
  $('#bookForm').onsubmit = e => {
    e.preventDefault();
    const room = $('#fRoom').selectedOptions[0].textContent, style = $('#fStyle .on').textContent;
    const ar = `أهلاً ماروسكا، أنا ${$('#fName').value}\nعايز اقتراحات لـ: ${room}\nالستايل: ${style}\nالمساحة: ${$('#fSize').value} م²\nالمنطقة: ${$('#fArea').value || '-'}`;
    const en = `Hello Marosca, I'm ${$('#fName').value}\nI'd like ideas for: ${room}\nStyle: ${style}\nArea: ${$('#fSize').value} m²\nLocation: ${$('#fArea').value || '-'}`;
    wa(lang === 'ar' ? ar : en);
  };

  /* ---------- map ---------- */
  const q = encodeURIComponent(D.mapQuery);
  $('#mapFrame').src = 'https://www.google.com/maps?q=' + q + '&output=embed';
  $('#mapBtn').href = 'https://www.google.com/maps/search/?api=1&query=' + q;

  /* ---------- offer countdown: next Friday 23:59 ---------- */
  function tick() {
    const now = new Date(), end = new Date(now); end.setDate(now.getDate() + ((5 - now.getDay() + 7) % 7)); end.setHours(23, 59, 59, 0);
    let s = Math.max(0, (end - now) / 1000); const d = Math.floor(s / 86400); s -= d * 86400; const h = Math.floor(s / 3600); s -= h * 3600; const m = Math.floor(s / 60);
    const b = $$('#cd b'); b[0].textContent = d; b[1].textContent = String(h).padStart(2, '0'); b[2].textContent = String(m).padStart(2, '0');
  }
  tick(); setInterval(tick, 30000);

  /* ---------- intro word reveal ---------- */
  function splitIntro() { const el = $('#introTxt'); el.innerHTML = el.textContent.trim().split(/\s+/).map(w => `<span class="w">${w}</span> `).join(''); }

  /* ---------- hero: scroll / pull-cord switches the lights ---------- */
  const hero = $('#hero'), stick = $('.hero__stick'), pull = $('#pull');
  let manual = null; // manual override from the cord (0 / 1)
  function heroP() {
    const r = hero.getBoundingClientRect(), span = hero.offsetHeight - innerHeight;
    let p = Math.min(1, Math.max(0, -r.top / (span * 0.7)));
    if (manual !== null) p = Math.max(p, manual);
    stick.style.setProperty('--p', p.toFixed(3));
    $('#hdr').classList.toggle('solid', r.bottom < 80 || scrollY > hero.offsetHeight - innerHeight);
  }
  let sy = 0, dragging = false;
  const start = e => { dragging = true; sy = (e.touches ? e.touches[0] : e).clientY; pull.classList.add('drag'); };
  const move = e => { if (!dragging) return; const y = (e.touches ? e.touches[0] : e).clientY; const d = Math.max(0, Math.min(90, y - sy)); pull.style.setProperty('--pull', d + 'px'); if (e.cancelable) e.preventDefault(); };
  const end = () => { if (!dragging) return; dragging = false; pull.classList.remove('drag'); const d = parseFloat(pull.style.getPropertyValue('--pull')) || 0; pull.style.setProperty('--pull', '0px'); if (d > 25 || d === 0) toggleLights(); };
  function toggleLights() {
    const cur = parseFloat(getComputedStyle(stick).getPropertyValue('--p')) || 0; const target = cur > .5 ? 0 : 1;
    const from = cur, t0 = performance.now();
    if (target === 0 && hero.getBoundingClientRect().top < 0) { scrollTo({ top: 0, behavior: 'smooth' }); }
    manual = null;
    (function anim(n) { const k = Math.min(1, (n - t0) / 900), e = 1 - Math.pow(1 - k, 3), v = from + (target - from) * e; stick.style.setProperty('--p', v.toFixed(3)); if (k < 1) requestAnimationFrame(anim); else manual = target ? 1 : null; })(t0);
  }
  pull.addEventListener('mousedown', start); pull.addEventListener('touchstart', start, { passive: true });
  addEventListener('mousemove', move); addEventListener('touchmove', move, { passive: false });
  addEventListener('mouseup', end); addEventListener('touchend', end);
  pull.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleLights(); } });

  /* ---------- scroll effects ---------- */
  function onScroll() {
    heroP();
    const el = $('#introTxt'), r = el.getBoundingClientRect(), words = $$('.w', el);
    const k = Math.min(1, Math.max(0, (innerHeight * 0.85 - r.top) / (r.height + innerHeight * 0.35)));
    const n = Math.round(k * words.length); words.forEach((w, i) => w.classList.toggle('on', i < n));
  }
  addEventListener('scroll', () => requestAnimationFrame(onScroll), { passive: true }); addEventListener('resize', onScroll);

  /* ---------- reveal + counters ---------- */
  let io;
  function observe() {
    io = io || new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .12 });
    $$('.rv:not(.in)').forEach(el => io.observe(el));
  }
  const cio = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return; const el = e.target, to = +el.dataset.count, t0 = performance.now(); cio.unobserve(el);
    (function run(n) { const k = Math.min(1, (n - t0) / 1600), v = Math.round(to * (1 - Math.pow(1 - k, 3))); el.textContent = (el.dataset.plus !== undefined ? '+' : '') + fmt(v) + (el.dataset.pct !== undefined ? '%' : ''); if (k < 1) requestAnimationFrame(run); })(t0);
  }), { threshold: .5 });
  $$('[data-count]').forEach(el => cio.observe(el));
  $$('.sec-head, .lab__copy, .lab__stage, .offer__in, .book__copy, .form, .visit__copy, .visit__map, .stats').forEach(el => el.classList.add('rv'));

  applyTheme(); applyLang(); onScroll(); observe();
  const done = () => document.body.classList.add('loaded');
  const img = $('.hero__img.day'); if (img.complete) setTimeout(done, 400); else { img.onload = () => setTimeout(done, 300); setTimeout(done, 3500); }
})();
