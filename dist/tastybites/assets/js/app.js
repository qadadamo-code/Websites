/* Tasty Bites – home page */
(() => {
  const D = window.TB, $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const html = document.documentElement;
  const store = { get(k){ try{return localStorage.getItem(k)}catch(e){return null} }, set(k,v){ try{localStorage.setItem(k,v)}catch(e){} } };
  const isMobile = matchMedia('(max-width:760px)').matches;
  const weak = isMobile || (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
  const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const Z = window.ZOrder;
  let lang = store.get('tb-lang') || 'ar';
  const T = o => (o && typeof o === 'object') ? o[lang] : o;
  const L = (ar, en) => lang === 'en' ? en : ar;
  const CUR = () => L('ج.م', 'EGP');
  const IN = (o, f) => o ? (lang === 'en' ? (o[f + 'En'] || o[f + 'Ar']) : (o[f + 'Ar'] || o[f + 'En'])) || '' : '';
  const escH = x => String(x == null ? '' : x).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  const fmt = n => Math.round(+n || 0).toLocaleString('en-US');
  gsap.registerPlugin(ScrollTrigger);

  /* real cut-out plates (transparent PNG → webp) from the client's own menu photos */
  const CUT = { 'omelet-spinach':'omelet', 'omelet-sausage':'omelet2', 'granola':'granola', 'ft-banana':'ft-banana', 'ft-leche':'ft-leche', 'ft-cheesecake':'ft-cheesecake',
    'loaded-fries':'loaded', 'fingers':'fingers', 'mac-balls':'macballs', 'bombs':'bombs', 'sal-caesar':'caesar', 'sal-crispy':'crispy-salad', 'sal-fiesta':'fiesta',
    'pa-alfredo':'alfredo', 'pa-bolognese':'bolognese', 'pa-cajun':'cajun', 'pa-shrimp':'shrimp' };
  window.TB.CUT = CUT;
  const cutSrc = (id, big) => CUT[id] ? `assets/img/cut/${CUT[id]}${big ? '' : '-s'}.webp` : '';
  const HERO = ['ft-banana', 'pa-alfredo', 'mac-balls', 'sal-fiesta', 'ft-leche', 'pa-cajun', 'fingers', 'omelet-sausage', 'sal-crispy', 'pa-bolognese'];
  const SIGS = ['ft-banana', 'pa-alfredo', 'mac-balls', 'sal-crispy', 'sw-burger', 'ft-cheesecake', 'pa-cajun', 'fingers', 'omelet-spinach', 'pa-bolognese', 'wings', 'granola'];
  const FALLBACK = { 'ft-banana':['فرنش توست بالموز المكرمل','Caramelized Banana French Toast',180], 'pa-alfredo':['كريمي ألفريدو باستا','Creamy Alfredo Pasta',260], 'mac-balls':['كرات ماك أند تشيز','Mac & Cheese Balls',180], 'sal-fiesta':['سلطة لحم بقري','Beef Salad',260], 'ft-leche':['فرنش توست ديليتشي','French Toast de Leche',230], 'pa-cajun':['كريسبي كيجون باستا','Crispy Cajun Pasta',320], 'fingers':['تشكن تندر ستريبس','Chicken Tender Strips',180], 'omelet-sausage':['أومليت سجق أرمني','Armenian Sausage Omelet',230], 'sal-crispy':['سلطة كريسبي','Crispy Salad',240], 'pa-bolognese':['بولونيز باستا','Bolognese Pasta',190] };
  const itm = id => (Z && Z.data && Z.item(id)) || (FALLBACK[id] ? { id, nameAr: FALLBACK[id][0], nameEn: FALLBACK[id][1], price: FALLBACK[id][2] } : null);

  let BR = (D.branches || []).map(b => ({ id: b.id, cityAr: b.city.ar, cityEn: b.city.en, nameAr: b.name.ar, nameEn: b.name.en, addrAr: b.addr.ar, addrEn: b.addr.en, phone: b.phone, map: b.map, img: b.img, tagAr: b.tag.ar, tagEn: b.tag.en, open: '11:00', close: '01:00', reservations: true, online: true }));
  let CFG = null, acc = null;

  document.addEventListener('tb:data', e => {
    const j = e.detail; CFG = j.config || {};
    if (j.branches && j.branches.length) BR = j.branches;
    if (CFG.whatsapp) D.config.whatsapp = CFG.whatsapp;
    buildTM(); buildReel(); buildBranches(); buildExtras(); paintCircle(); paintLive(); paintReviews(); paintHeroTag(); paintWA();
    revealScan(); requestAnimationFrame(() => ScrollTrigger.refresh());
  });

  /* ---------- i18n ---------- */
  $$('[data-en]').forEach(el => el.dataset.ar = el.innerHTML);
  $$('[data-ph-en]').forEach(el => el.dataset.phAr = el.placeholder);
  function applyLang(){
    html.lang = lang; html.dir = lang === 'ar' ? 'rtl' : 'ltr';
    $$('[data-en]').forEach(el => el.innerHTML = lang === 'ar' ? el.dataset.ar : el.dataset.en);
    $$('[data-ph-en]').forEach(el => el.placeholder = lang === 'ar' ? el.dataset.phAr : el.dataset.phEn);
    document.title = lang === 'ar' ? 'تيستي بايتس | مكانك المفضل الجديد في مدينتي' : 'Tasty Bites | The tasty side of life';
    buildMarquee(); buildTM(); buildReel(); buildBranches(); buildExtras(); paintLive(); paintDep(); paintHeroTag(); paintWA();
    document.dispatchEvent(new CustomEvent('tb:lang', { detail: lang })); paintCircle(); paintReviews();
  }
  $('#langBtn').addEventListener('click', () => {
    lang = lang === 'ar' ? 'en' : 'ar'; store.set('tb-lang', lang); applyLang();
    requestAnimationFrame(() => { setupReel(); ScrollTrigger.refresh(); });
  });

  /* ---------- theme ---------- */
  const savedTheme = store.get('tb-theme'); if (savedTheme) html.dataset.theme = savedTheme;
  $('#themeBtn').addEventListener('click', () => { html.dataset.theme = html.dataset.theme === 'dark' ? 'light' : 'dark'; store.set('tb-theme', html.dataset.theme); });

  const waLink = msg => `https://wa.me/${D.config.whatsapp}?text=${encodeURIComponent(msg)}`;
  function paintWA(){
    $('#waFab').href = waLink(L('أهلًا تيستي بايتس، عندي سؤال', 'Hi Tasty Bites, I have a question'));
    $$('[data-wa-order]').forEach(a => a.href = waLink(L('أهلًا تيستي بايتس، عايز أطلب', 'Hi Tasty Bites, I would like to order')));
    $$('[data-talabat]').forEach(a => a.href = (CFG && CFG.talabat) || D.config.talabat);
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-wa-book]'); if (!b) return; e.preventDefault();
    const f = $('#bookForm'); const name = f && f.name ? f.name.value.trim() : '';
    const msg = name && f.date ? bookWA(f, BR[0]) : L(`أهلًا تيستي بايتس، عايز أحجز ترابيزة\nالتاريخ: \nالساعة: \nعدد الأفراد: `, `Hi Tasty Bites, I'd like to book a table\nDate: \nTime: \nGuests: `);
    window.open(waLink(msg), '_blank', 'noopener');
  });

  /* ---------- marquee ---------- */
  let marqueeTw;
  function buildMarquee(){
    const words = D.marquee[lang];
    const chunk = words.map(w => `<span>${w}</span><svg class="mq-fl" viewBox="0 0 24 24"><path d="M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3-1-3 0-6 1-9.5z"/></svg>`).join('');
    const tr = $('#ropeTrack'); tr.innerHTML = chunk + chunk;
    if (marqueeTw) marqueeTw.kill();
    gsap.set(tr, { x: 0 });
    const w = tr.scrollWidth / 2;
    marqueeTw = gsap.to(tr, { x: lang === 'ar' ? w : -w, duration: 42, ease: 'none', repeat: -1 });
  }

  /* ---------- hero: plates spin in one after another ---------- */
  let heroI = 0, heroTimer = 0;
  const stage = $('#plateStage');
  function heroPlates(){
    const box = $('.th-plates', stage);
    box.innerHTML = HERO.map((id, i) => `<img src="${cutSrc(id, !isMobile)}" alt="" class="th-plate${i ? '' : ' on'}" decoding="async"${i > 1 ? ' loading="lazy"' : ''}>`).join('');
    $('.th-dots', stage).innerHTML = HERO.map((_, i) => `<button type="button" aria-label="${i + 1}"${i ? '' : ' class="on"'}></button>`).join('');
    $$('.th-dots button', stage).forEach((b, i) => b.addEventListener('click', () => heroGo(i)));
    gsap.set($$('.th-plate', box).slice(1), { opacity: 0 });
    gsap.to(box, { y: -12, duration: 3, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    $('.th-tag', stage).addEventListener('click', () => { const id = HERO[heroI]; if (Z && Z.data) Z.dish(id); });
    stage.style.pointerEvents = 'auto';
    if (!reduce) heroTimer = setInterval(() => heroGo(heroI + 1), 3600);
  }
  function heroGo(n){
    const ps = $$('.th-plate', stage); n = (n + ps.length) % ps.length; if (n === heroI) return;
    const out = ps[heroI], inn = ps[n], dir = lang === 'ar' ? -1 : 1;
    gsap.to(out, { rotation: 140 * dir, xPercent: -45 * dir, scale: .6, opacity: 0, duration: .9, ease: 'power3.in' });
    gsap.fromTo(inn, { rotation: -160 * dir, xPercent: 55 * dir, scale: .55, opacity: 0 }, { rotation: 0, xPercent: 0, scale: 1, opacity: 1, duration: 1.25, ease: 'back.out(1.25)', delay: .35 });
    heroI = n; $$('.th-dots button', stage).forEach((b, i) => b.classList.toggle('on', i === n));
    const tag = $('.th-tag', stage); gsap.fromTo(tag, { scale: .4, rotation: -14, opacity: 0 }, { scale: 1, rotation: -6, opacity: 1, duration: .6, delay: .9, ease: 'back.out(2.4)' });
    setTimeout(paintHeroTag, 700);
  }
  function paintHeroTag(){
    const it = itm(HERO[heroI]); if (!it) return;
    $('.th-tag-n', stage).textContent = IN(it, 'name'); $('.th-tag-p', stage).textContent = fmt(it.price) + ' ' + CUR();
  }

  /* ---------- signature reel ---------- */
  function buildReel(){
    $('#reelTrack').innerHTML = SIGS.map((id, i) => {
      const it = itm(id); if (!it) return '';
      return `<article class="sig" data-dish="${id}"><span class="sig-n" dir="ltr">${String(i + 1).padStart(2, '0')}</span>
        <div class="sig-plate"><img src="${cutSrc(id, !isMobile)}" alt="${escH(IN(it, 'name'))}" loading="lazy" decoding="async"><div class="steam"><i></i><i></i><i></i><i></i><i></i></div></div>
        <h3>${escH(IN(it, 'name'))}</h3><p>${escH(IN(it, 'desc'))}</p>
        <div class="sig-f"><b>${fmt(it.price)} <small>${CUR()}</small></b><button type="button" class="sig-add" data-add="${id}" aria-label="${L('أضف', 'Add')}">+</button></div></article>`;
    }).join('');
    $$('#reelTrack .sig').forEach(c => c.addEventListener('click', e => { if (!Z || !Z.data) return; const a = e.target.closest('[data-add]'); if (a) Z.add(a.dataset.add, 1, a); else Z.dish(c.dataset.dish); }));
  }

  /* ---------- talabat-style menu ---------- */
  let tmQ = '', tmIO = null;
  const tags = it => (it.tags || []).filter(x => Z.TAGS[x]).slice(0, 2).map(x => `<em class="tg tg-${x}">${Z.t(...Z.TAGS[x])}</em>`).join('');
  const qtyHTML = it => { const q = Z.qty(it.id); return q ? `<span class="tc-step"><button type="button" data-dec="${it.id}" aria-label="-">${q === 1 ? '<svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/></svg>' : '−'}</button><b>${q}</b><button type="button" data-inc="${it.id}" aria-label="+">+</button></span>` : `<button type="button" class="tc-plus" data-inc="${it.id}" aria-label="${L('أضف', 'Add')}">+</button>`; };
  const card = it => {
    const price = it.price2 ? `${fmt(it.price)} / ${fmt(it.price2)}` : `${it.was ? `<s>${fmt(it.was)}</s> ` : ''}${fmt(it.price)}`;
    const img = it.image ? `<img src="${escH(it.image)}" alt="" loading="lazy" decoding="async" width="132" height="132">` : `<span class="tc-ph"><img src="assets/img/favicon.svg" alt=""></span>`;
    return `<article class="tc${it.off ? ' off' : ''}" data-dish="${escH(it.id)}"><div class="tc-b"><h4>${escH(IN(it, 'name'))}</h4><p>${escH(IN(it, 'desc'))}</p>
      <div class="tc-f"><b class="tc-p">${price} <small>${CUR()}</small></b>${tags(it)}${it.off ? `<em class="tg tg-off">${L('خلص النهارده', 'Sold out')}</em>` : ''}</div></div>
      <div class="tc-im">${img}<span class="tc-q" data-q="${escH(it.id)}">${it.off ? '' : qtyHTML(it)}</span></div></article>`;
  };
  const grouped = list => {
    if (!list.some(it => it.grpAr)) return `<div class="tm-grid">${list.map(card).join('')}</div>`;
    const gs = []; list.forEach(it => { const k = it.grpAr || ''; let g = gs.find(x => x.k === k); if (!g) gs.push(g = { k, it, list: [] }); g.list.push(it); });
    return gs.map(g => `${g.k ? `<h4 class="tm-grp">${escH(L(g.it.grpAr, g.it.grpEn || g.it.grpAr))}</h4>` : ''}<div class="tm-grid">${g.list.map(card).join('')}</div>`).join('');
  };
  function buildTM(){
    if (!Z || !Z.data) return;
    const cats = Z.data.menu, body = $('#tmBody');
    $('#tmCats').innerHTML = cats.map((c, i) => `<button type="button" data-cat="${c.id}"${i ? '' : ' class="on"'}>${escH(IN(c, 'name'))}</button>`).join('');
    const filt = it => Z.match(it, tmQ);
    const pop = Z.items().filter(it => !it.off && ((it.tags || []).includes('pop') || it.sig) && it.image).slice(0, 8);
    body.innerHTML = (tmQ ? '' : `<section class="tm-s tm-pop" data-c="_pop"><h3>${L('الأكثر طلبًا', 'Most ordered')} <small>🔥</small></h3><div class="tm-row">${pop.map(it => `<article class="tp" data-dish="${it.id}"><div class="tp-im"><img src="${escH(it.image)}" alt="" loading="lazy"><span class="tc-q" data-q="${it.id}">${qtyHTML(it)}</span></div><b>${escH(IN(it, 'name'))}</b><span>${fmt(it.price)} ${CUR()}</span></article>`).join('')}</div></section>`)
      + cats.map(c => { const list = c.items.filter(filt); if (!list.length) return '';
        return `<section class="tm-s" id="tm-${c.id}" data-c="${c.id}"><h3>${escH(IN(c, 'name'))} <small>${list.length}</small></h3>${IN(c, 'note') ? `<p class="tm-note">${escH(IN(c, 'note'))}</p>` : ''}${grouped(list)}</section>`; }).join('')
      || `<p class="zacc-empty">${L('مفيش أطباق بالبحث ده… جرّب كلمة تانية', 'No dishes found, try another word')}</p>`;
    spy(); offers(); paintStore();
  }
  function spy(){
    if (tmIO) tmIO.disconnect();
    tmIO = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; const id = e.target.dataset.c; const b = $(`#tmCats [data-cat="${id}"]`); if (!b) return;
      $$('#tmCats button').forEach(x => x.classList.toggle('on', x === b)); const nav = $('#tmCats'); nav.scrollTo({ left: b.offsetLeft - nav.clientWidth / 2 + b.clientWidth / 2, behavior: 'smooth' }); }), { rootMargin: '-35% 0px -60% 0px' });
    $$('#tmBody .tm-s[id]').forEach(s => tmIO.observe(s));
  }
  $('#tmCats').addEventListener('click', e => { const b = e.target.closest('[data-cat]'); if (!b) return; const s = $('#tm-' + b.dataset.cat); if (!s) return;
    const off = -($('.tm-sticky').offsetHeight + ($('#hdr').offsetHeight || 60) + 8); if (lenis) lenis.scrollTo(s, { offset: off }); else window.scrollTo({ top: s.getBoundingClientRect().top + scrollY + off, behavior: 'smooth' }); });
  $('#tmQ').addEventListener('input', e => { clearTimeout(e.target._t); e.target._t = setTimeout(() => { tmQ = e.target.value; buildTM(); }, 140); });
  $('#tmBody').addEventListener('click', e => {
    const inc = e.target.closest('[data-inc]'), dec = e.target.closest('[data-dec]');
    if (inc) { e.stopPropagation(); Z.add(inc.dataset.inc, 1, inc); return; }
    if (dec) { e.stopPropagation(); Z.dec(dec.dataset.dec); return; }
    const c = e.target.closest('[data-dish]'); if (c) Z.dish(c.dataset.dish);
  });
  document.addEventListener('tb:cart', () => { $$('[data-q]').forEach(s => { const it = Z.item(s.dataset.q); if (it && !it.off) s.innerHTML = qtyHTML(it); }); });
  function offers(){
    const box = $('#tmOffers'); const C = (Z.data && Z.data.coupons) || [];
    const list = C.filter(c => c.active !== false && c.public !== false).slice(0, 3);
    box.innerHTML = list.map(c => `<div class="tm-off"><b dir="ltr">${escH(c.code)}</b><span>${escH(IN(c, 'note') || IN(c, 'label') || (c.type === 'percent' ? L(`خصم ${c.value}%`, `${c.value}% off`) : L(`خصم ${c.value} جنيه`, `${c.value} EGP off`)))}</span></div>`).join('');
  }
  function paintStore(){
    const b = BR[0] || {}; const z = b.zones || [];
    if (z.length) { const e = z.map(x => x.eta).filter(Boolean), f = z.map(x => x.fee).filter(x => x != null); if (e.length) $('#tmEta').textContent = `${Math.min(...e)}–${Math.max(...e) + 15}`; if (f.length) $('#tmFee').textContent = fmt(Math.min(...f)); }
    const R = Z.data && Z.data.reviews; $('#tmRate').textContent = R && R.count >= 5 ? R.avg.toFixed(1) + ` (${R.count})` : L('جديد', 'New');
    const open = Z.isOpen(b); const el = $('#tmOpen'); el.className = 'tm-open' + (open ? ' on' : ''); el.textContent = open ? L('مفتوح دلوقتي', 'Open now') : L(`بيفتح ${b.open || '11:00'}`, `Opens ${b.open || '11:00'}`);
  }

  /* ---------- live status ---------- */
  const h12 = s => { const m = /^(\d{1,2}):(\d{2})/.exec(s || ''); if (!m) return s; let h = +m[1]; const ap = h >= 12 ? L('م', 'PM') : L('ص', 'AM'); h = h % 12 || 12; return `${h}${m[2] !== '00' ? ':' + m[2] : ''} ${ap}`; };
  function paintLive(){
    const chip = $('#openChip'); if (!chip || !Z) return;
    const b0 = BR[0] || {}; const open = Z.isOpen(b0);
    chip.classList.toggle('closed', !open);
    chip.querySelector('span').textContent = open ? L(`مفتوح دلوقتي · لحد ${h12(b0.close || '01:00')}`, `Open now · until ${h12(b0.close || '01:00')}`) : L(`مقفول دلوقتي · بنفتح ${h12(b0.open || '11:00')}`, `Closed now · opens ${h12(b0.open || '11:00')}`);
    const etas = BR.flatMap(b => (b.zones || []).map(z => z.eta)).filter(Boolean);
    if (etas.length) $('#dockEta').textContent = `${Math.min(...etas)}–${Math.max(...etas) + 15}`;
    if (Z.data) $('#dockRate').textContent = Z.items().length + '+';
  }

  /* ---------- visit card ---------- */
  function buildBranches(){
    $('#brGrid').innerHTML = BR.filter(b => b.active !== false).map(b => {
      const open = Z && Z.isOpen ? Z.isOpen(b) : true;
      return `<article class="vc"><span class="vc-st ${open ? 'on' : 'off'}">${open ? L('مفتوح دلوقتي', 'Open now') : L('مقفول دلوقتي', 'Closed now')}</span>
        <h3>${escH(IN(b, 'name'))}</h3><p>${escH(IN(b, 'addr'))}</p>
        <p class="vc-h"><svg><use href="#i-clock"/></svg><span>${escH(h12(b.open || '11:00'))} – ${escH(h12(b.close || '01:00'))}</span></p>
        <div class="vc-acts">${b.phone ? `<a href="tel:${escH(b.phone)}">${L('اتصل', 'Call')}</a>` : ''}<a href="#book">${L('احجز', 'Book')}</a><a href="#menu" data-order-open>${L('اطلب', 'Order')}</a></div></article>`;
    }).join('');
    const sel = $('#brSelect'), keep = sel.value;
    sel.innerHTML = BR.filter(b => b.reservations !== false && b.active !== false).map(b => `<option value="${escH(b.id)}">${escH(IN(b, 'name'))}</option>`).join('');
    if (keep && [...sel.options].some(o => o.value === keep)) sel.value = keep;
    $$('#brGrid [data-order-open]').forEach(bindOrder);
  }

  /* ---------- booking ---------- */
  let guests = 4, wantWait = false;
  $$('.stepper button').forEach(b => b.addEventListener('click', () => { guests = Math.max(1, Math.min(40, guests + +b.dataset.g)); $('#gOut').textContent = guests; paintDep(); }));
  const dIn = $('#bookForm [name=date]'); const today = new Date(); const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; dIn.min = iso(today); dIn.value = dIn.min;
  function buildExtras(){
    const box = $('#bkExtras'); if (!box) return;
    const ev = (CFG && CFG.events) || []; const on = $$('input:checked', box).map(x => x.value);
    box.innerHTML = ev.length ? `<span class="bk-l">${L('عندك مناسبة؟ نجهزلك', 'Celebrating? We can prepare')}</span><div class="bk-chips">${ev.map(e => `<label class="bk-chip"><input type="checkbox" value="${escH(e.id)}" ${on.includes(e.id) ? 'checked' : ''}><span>${escH(IN(e, 'name'))}${e.price ? ` · ${fmt(e.price)} ${CUR()}` : ''}</span></label>`).join('')}</div>` : '';
  }
  const depFor = g => { const d = CFG && CFG.deposit; if (!d || !d.enabled || g < (d.minGuests || 1)) return 0; return d.mode === 'per_guest' ? d.amount * g : d.amount; };
  function paintDep(){
    const el = $('#bkDep'); if (!el) return; const a = depFor(guests);
    el.hidden = !a; if (a) el.innerHTML = `<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18"/></svg><span>${L(`لتأكيد الحجز بنطلب عربون ${fmt(a)} جنيه بيتخصم من الفاتورة (InstaPay أو فودافون كاش).`, `To confirm, we ask for a ${fmt(a)} EGP deposit, deducted from your bill (InstaPay or Vodafone Cash).`)}</span>`;
  }
  const bookWA = (f, br) => L(`حجز طاولة – تيستي بايتس\nالاسم: ${f.name.value}\nالموبايل: ${f.phone.value}\nالفرع: ${IN(br, 'name')}\nالتاريخ: ${f.date.value}  الساعة: ${f.time.value}\nعدد الضيوف: ${guests}`, `Table reservation – Tasty Bites\nName: ${f.name.value}\nPhone: ${f.phone.value}\nBranch: ${IN(br, 'name')}\nDate: ${f.date.value}  Time: ${f.time.value}\nGuests: ${guests}`);
  const bf = $('#bookForm');
  bf.addEventListener('submit', async e => {
    e.preventDefault(); const f = bf; let ok = true; const msg = $('#fMsg');
    ['name', 'phone', 'date', 'time'].forEach(n => { const el = f[n]; const bad = !el.value.trim() || (n === 'phone' && el.value.replace(/\D/g, '').length < 10); el.classList.toggle('err', bad); if (bad) ok = false; });
    if (f.email.value.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.value.trim())) { f.email.classList.add('err'); ok = false; } else f.email.classList.remove('err');
    if (!ok) { msg.className = 'f-msg bad'; msg.textContent = L('من فضلك كمّل البيانات المطلوبة', 'Please complete the required fields'); return; }
    const br = BR.find(b => b.id === f.branch.value) || BR[0];
    const btn = f.querySelector('button[type=submit]'); btn.disabled = true; msg.className = 'f-msg'; msg.textContent = L('جاري إرسال الحجز…', 'Sending your booking…');
    try {
      const j = await Z.api('reserve', { branch: f.branch.value, name: f.name.value, phone: f.phone.value, email: f.email.value, date: f.date.value, time: f.time.value, guests,
        occasion: f.note.value, seating: f.seating.value, notes: f.notes.value, website: f.website.value, extras: $$('#bkExtras input:checked').map(x => x.value), waitlist: wantWait ? 1 : 0 });
      wantWait = false;
      if (!j.ok && j.full) {
        btn.disabled = false; msg.className = 'f-msg bad';
        msg.innerHTML = `${escH(j.msg)}<span class="bk-alts">${(j.alts || []).map(a => `<button type="button" data-alt="${escH(a)}" dir="ltr">${escH(a)}</button>`).join('')}${j.waitlist ? `<button type="button" class="w" data-wait>${L('سجّلني في قائمة الانتظار', 'Join the waitlist')}</button>` : ''}</span>`;
        $$('[data-alt]', msg).forEach(b => b.onclick = () => { f.time.value = b.dataset.alt; f.requestSubmit(); });
        const w = $('[data-wait]', msg); if (w) w.onclick = () => { wantWait = true; f.requestSubmit(); };
        return;
      }
      if (!j.ok) throw new Error(j.msg || 'error');
      bookingDone(f, br, j);
    } catch (err) {
      btn.disabled = false; msg.className = 'f-msg bad';
      msg.innerHTML = (err.message && err.message !== 'error' ? escH(err.message) : L('تعذّر الإرسال أونلاين.', 'Could not send online.')) + ` <a href="${waLink(bookWA(f, br))}" target="_blank" rel="noopener" style="text-decoration:underline">${L('احجز على واتساب', 'Book on WhatsApp')}</a>`;
    }
  });
  function bookingDone(f, br, j){
    const when = `${IN(br, 'name')} · <span dir="ltr">${escH(f.date.value)} · ${escH(f.time.value)}</span> · ${guests} ${L('أفراد', 'guests')}`;
    const box = document.createElement('div'); box.className = 'bk-done';
    const ring = `<div class="zo-done-ring"><svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="24"/><path d="M15 27l7 7 15-16"/></svg></div>`;
    if (j.status === 'waitlist') {
      box.innerHTML = `${ring}<h3>${L('اتسجلت في قائمة الانتظار', 'You are on the waitlist')}</h3><div class="code">${escH(j.code)}</div><p>${when}</p><p>${L('أول ما ترابيزة تفضى هنكلمك ونأكد معاك.', 'As soon as a table frees up we will call you to confirm.')}</p><a class="zo-btn ghost" href="${escH(j.manage)}">${L('تفاصيل الحجز', 'Booking details')}</a>`;
    } else if (j.status === 'awaiting_deposit' && j.deposit) {
      const pay = j.pay || (CFG && CFG.pay) || {};
      box.innerHTML = `${ring}<h3>${L('فاضل خطوة: العربون', 'One last step: the deposit')}</h3><div class="code">${escH(j.code)}</div><p>${when}</p>
        <div class="bk-pay"><p>${L(`حوّل ${fmt(j.deposit.amount)} جنيه (بيتخصم من الفاتورة) وارفع صورة التحويل، والكاشير هيأكد الحجز.`, `Transfer ${fmt(j.deposit.amount)} EGP (deducted from your bill) and upload the screenshot; the cashier will confirm.`)}</p>
          <div class="zo-seg">${pay.instapay ? `<button type="button" data-m="instapay" class="on">InstaPay</button>` : ''}${pay.vodafone ? `<button type="button" data-m="vodafone" class="${pay.instapay ? '' : 'on'}">Vodafone Cash</button>` : ''}</div>
          <div class="zo-paybox" data-pb></div>
          <label class="zo-upload"><input type="file" accept="image/*,application/pdf"><span>📎 ${L('ارفع صورة التحويل', 'Upload the transfer screenshot')}</span></label>
          <p class="f-msg" data-dm></p><button type="button" class="zo-btn" data-dep>${L('ابعت الإيصال', 'Send the receipt')}</button></div>
        <a class="zo-btn ghost" href="${escH(j.manage)}">${L('تفاصيل الحجز', 'Booking details')}</a>`;
      let method = pay.instapay ? 'instapay' : 'vodafone', token = '';
      const pb = () => { const p = method === 'instapay' ? pay.instapay : pay.vodafone; $('[data-pb]', box).innerHTML = p ? `<b dir="ltr">${escH(p.handle || p.number)}</b><span>${escH(p.name || '')}</span>${p.link ? `<a href="${escH(p.link)}" target="_blank" rel="noopener">${L('افتح InstaPay', 'Open InstaPay')}</a>` : ''}<button type="button" class="za-copy" data-copy="${escH(p.handle || p.number)}">${L('نسخ', 'Copy')}</button>` : ''; };
      setTimeout(() => {
        pb();
        box.addEventListener('click', ev => { const m = ev.target.closest('[data-m]'); if (m) { method = m.dataset.m; $$('[data-m]', box).forEach(x => x.classList.toggle('on', x === m)); pb(); } const c = ev.target.closest('[data-copy]'); if (c && window.ZAcc) ZAcc.copy(c.dataset.copy, c); });
        $('.zo-upload input', box).addEventListener('change', async ev => { const file = ev.target.files[0], l = $('.zo-upload span', box); if (!file) return; l.textContent = L('جاري الرفع…', 'Uploading…'); try { token = await Z.upload(file); l.textContent = '✓ ' + file.name; l.parentElement.classList.add('ok'); } catch (er) { l.textContent = er.message; } });
        $('[data-dep]', box).addEventListener('click', async ev => {
          const dm = $('[data-dm]', box); if (!token) { dm.className = 'f-msg bad'; dm.textContent = L('ارفع صورة التحويل الأول', 'Upload the screenshot first'); return; }
          ev.target.disabled = true;
          try { const r = await Z.api('res.deposit', { k: j.track, receipt: token, method }); if (!r.ok) throw new Error(r.msg); $('.bk-pay', box).innerHTML = `<p class="bk-ok">✓ ${L('وصل الإيصال! هنراجعه ونأكد الحجز خلال دقائق.', 'Receipt received! We will verify and confirm within minutes.')}</p>`; }
          catch (er) { dm.className = 'f-msg bad'; dm.textContent = er.message || 'Error'; ev.target.disabled = false; }
        });
      });
    } else {
      box.innerHTML = `${ring}<h3>${L('استلمنا طلب حجزك', 'Booking request received')}</h3><div class="code">${escH(j.code)}</div><p>${when}. ${j.status === 'confirmed' ? L('الحجز مؤكد ✓', 'Your booking is confirmed ✓') : L('هنأكد الحجز خلال دقائق، ووصلتك رسالة بالتفاصيل.', 'We will confirm within minutes; a message is on its way.')}</p>`;
    }
    box.insertAdjacentHTML('beforeend', `<p><b>${L('تحب نجهّز أكلك قبل ما توصل؟', 'Want your food ready when you arrive?')}</b></p><a class="zo-btn" href="${escH(j.preorder)}">${L('اطلب مسبقًا من المنيو', 'Pre-order from the menu')}</a>`);
    f.replaceChildren(box);
  }

  /* ---------- Tasty Bites Circle ---------- */
  function paintCircle(){
    const box = $('#circleTiers'); if (!box) return;
    const LY = Z && Z.data && Z.data.loyalty;
    const tiers = LY ? LY.tiers : [{ id:'silver', nameAr:'فضي', nameEn:'Silver', minOrders:1, pct:0 }, { id:'gold', nameAr:'ذهبي', nameEn:'Gold', minOrders:5, pct:5 }, { id:'black', nameAr:'بلاك', nameEn:'Black', minOrders:15, pct:10 }];
    box.innerHTML = tiers.map(t => `<div class="ct ${escH(t.id)}"><b>${escH(IN(t, 'name'))}</b><span class="pct">${t.pct ? t.pct + '%' : '★'}</span><small>${(t.perks || []).slice(0, 2).map(p => escH(L(p.ar, p.en))).join('<br>') || (t.pct ? L(`خصم دائم ${t.pct}%`, `${t.pct}% off always`) : L('نقاط وهدايا', 'Points and gifts'))}<br><i>${L(`من ${t.minOrders} طلب`, `From ${t.minOrders} order${t.minOrders > 1 ? 's' : ''}`)}</i></small></div>`).join('');
    if (LY) {
      const w = LY.welcome.type === 'fixed' ? LY.welcome.value + ' ' + CUR() : LY.welcome.value + '%';
      $('#circleRule').textContent = L(`كل ${LY.points.earnPer} جنيه = نقطة · كل ${LY.points.redeemPoints} نقطة = ${LY.points.redeemValue} جنيه خصم · هدية ${w} بعد أول طلب`, `1 point per ${LY.points.earnPer} EGP · ${LY.points.redeemPoints} points = ${LY.points.redeemValue} EGP off · ${w} gift after your first order`);
    }
    const j = $('#circleJoin span');
    if (acc) {
      const l = acc.loyalty || {};
      $('#zcPts').textContent = fmt(l.points); $('#zcName').textContent = acc.name; $('#zcTier').textContent = l.tier ? IN(l.tier, 'name') : L('عضو', 'Member');
      $('#zcard').className = 'zcard t-' + ((l.tier && l.tier.id) || 'silver');
      if (j) j.textContent = L('افتح حسابي وكارت العضوية', 'Open my account & card');
      $('#lookupForm').hidden = true; $('#lookupMsg').hidden = true;
    } else {
      if (j) j.textContent = L('انضم لنادي تيستي', 'Join the Tasty Club');
      $('#lookupForm').hidden = false; $('#lookupMsg').hidden = false;
    }
    const gb = $('.gift-band'); if (gb) gb.hidden = !(CFG && CFG.gift && CFG.gift.enabled);
  }
  document.addEventListener('tb:acc', e => {
    acc = e.detail; paintCircle();
    if (acc) { const f = $('#bookForm'); if (f && f.name && !f.name.value) { f.name.value = acc.name; f.phone.value = acc.phone; if (acc.email) f.email.value = acc.email; } }
  });
  const lk = $('#lookupForm');
  lk.addEventListener('submit', async e => {
    e.preventDefault(); const m = $('#lookupMsg'); m.textContent = L('لحظة…', 'One moment…');
    try {
      const j = await Z.api('loyalty', null, '&phone=' + encodeURIComponent(lk.phone.value));
      if (!j.ok) throw new Error(j.msg);
      $('#zcPts').textContent = fmt(j.points);
      $('#zcTier').textContent = j.tier ? IN(j.tier, 'name') : L('عضو جديد', 'New member');
      $('#zcName').textContent = j.name || L('ضيف تيستي بايتس', 'Tasty Bites guest');
      m.innerHTML = j.known ? L(`${j.orders} طلب · رصيدك يساوي خصم ${fmt(j.redeemable)} ج.م`, `${j.orders} orders · worth ${fmt(j.redeemable)} EGP off`)
        + (j.rewards.length ? `<div class="lookup-gifts">${j.rewards.map(g => `<span>🎁 ${escH(g.code)} · ${g.type === 'fixed' ? g.value + ' ' + CUR() : g.value + '%'}</span>`).join('')}</div>` : '')
        : L('الرقم ده لسه مش مسجل. اعمل حساب أو اطلب أول طلب ويتفتح لك الكارت.', 'Not registered yet. Create an account or place your first order to open your card.');
    } catch (err) { m.textContent = err.message || L('تعذّر البحث', 'Lookup failed'); }
  });
  $('#gcCheck').addEventListener('submit', e => { e.preventDefault(); const c = e.target.code.value.trim(); if (c && window.ZAcc) ZAcc.giftCheck(c, $('#gcOut')); });

  /* ---------- reviews ---------- */
  function paintReviews(){
    if (!window.ZAcc || !Z || !Z.data) return;
    ZAcc.renderReviews($('#reviews'));
    const p = CFG && CFG.reviewPoints; $('#rvPts').textContent = p ? L(`🎁 ${p} نقطة هدية على كل تقييم بعد مراجعته`, `🎁 ${p} bonus points for every approved review`) : '';
  }

  /* ---------- header / nav ---------- */
  const hdr = $('#hdr');
  let lastY = 0;
  ScrollTrigger.create({ start: 0, onUpdate: s => { const y = s.scroll(); hdr.classList.toggle('solid', y > 80); const down = y > lastY + 4, up = y < lastY - 4; if (document.body.classList.contains('nav-open') || y < 160) hdr.classList.remove('hide'); else if (down) hdr.classList.add('hide'); else if (up) hdr.classList.remove('hide'); if (down || up) lastY = y; } });
  ScrollTrigger.create({ trigger: '#signature', start: 'top 80%', onEnter: () => $('#waFab').classList.add('on'), onLeaveBack: () => $('#waFab').classList.remove('on') });
  $('#burger').addEventListener('click', () => document.body.classList.toggle('nav-open'));
  $$('#nav a').forEach(a => a.addEventListener('click', () => document.body.classList.remove('nav-open')));
  $('#yr').textContent = new Date().getFullYear();

  /* ---------- smooth scroll ---------- */
  let lenis;
  if (!weak && !reduce && window.Lenis) {
    lenis = new Lenis({ duration: 1.1, smoothWheel: true, prevent: n => !!(n.closest && n.closest('.zo-panel, .zd, .za-modal-box')) });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(t => lenis.raf(t * 1000)); gsap.ticker.lagSmoothing(0);
    const obs = new MutationObserver(() => html.classList.contains('zo-lock') ? lenis.stop() : lenis.start()); obs.observe(html, { attributes: true, attributeFilter: ['class'] });
  }
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]'); if (!a || a.hasAttribute('data-order-open')) return;
    const t = a.getAttribute('href').length > 1 && $(a.getAttribute('href')); if (!t) return;
    e.preventDefault(); if (lenis) lenis.scrollTo(t, { offset: -60 }); else t.scrollIntoView({ behavior: 'smooth' });
  });

  /* ---------- order buttons ---------- */
  function bindOrder(b){ if (b._zo) return; b._zo = 1; b.addEventListener('click', e => { e.preventDefault(); if (Z && Z.data && Z.cart && Z.cart.length) Z.open(); else { const m = $('#menu'); if (lenis) lenis.scrollTo(m, { offset: -60 }); else m.scrollIntoView({ behavior: 'smooth' }); } }); }

  /* ---------- lazy videos ---------- */
  const vids = $$('video[data-src]');
  const io = new IntersectionObserver(es => es.forEach(en => {
    const v = en.target;
    if (en.isIntersecting) {
      if (!v.src) { v.src = v.dataset.src; v.load(); }
      if (v.classList.contains('hero-video') && document.body.classList.contains('is-loading')) return;
      const p = v.play(); if (p) p.then(() => v.classList.add('on')).catch(() => {});
    } else if (v.src) v.pause();
  }), { rootMargin: '200px 200px' });

  /* ---------- book (flip menu) ---------- */
  document.addEventListener('click', e => { const b = e.target.closest('[data-book-open]'); if (!b) return; e.preventDefault(); if (window.TBBook) TBBook.open(); });

  /* ---------- signature reel: pinned horizontal scroll on desktop ---------- */
  let reelST;
  function setupReel(){
    if (reelST) { reelST.kill(); reelST = null; gsap.set('#reelTrack', { x: 0 }); }
    if (isMobile) return;
    const track = $('#reelTrack');
    const dist = () => Math.max(0, track.scrollWidth - innerWidth + 80);
    const dir = lang === 'ar' ? 1 : -1;
    const tw = gsap.to(track, { x: () => dir * dist(), ease: 'none' });
    reelST = ScrollTrigger.create({ trigger: '.reel-pin', start: 'top top', end: () => '+=' + dist(), pin: true, scrub: .6, animation: tw, invalidateOnRefresh: true, onUpdate: s => gsap.set('#reelBar', { scaleX: s.progress }) });
  }

  /* ---------- reveals ---------- */
  const RV_SEL = '.h2, .lead, .kicker, .tm-store, .fbt-book, .waf-steps li, .ph, .rv-head, .circle-ctas, .vc, .visit-map, .book-form';
  const rvIO = ('IntersectionObserver' in window) ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('rv-in'); rvIO.unobserve(e.target); } }), { rootMargin: '0px 0px -6% 0px' }) : null;
  function revealScan(){
    $$(RV_SEL).forEach(el => {
      if (el.dataset.rv) return; el.dataset.rv = '1';
      if (!rvIO || reduce) return;
      const r = el.getBoundingClientRect(); if (r.top < innerHeight && r.bottom > 0) return;
      el.classList.add('rv-pre'); rvIO.observe(el);
    });
  }
  let rvT = 0;
  addEventListener('scroll', () => { if (rvT) return; rvT = setTimeout(() => { rvT = 0; document.querySelectorAll('.rv-pre:not(.rv-in)').forEach(el => { if (el.getBoundingClientRect().top < innerHeight * .94) { el.classList.add('rv-in'); if (rvIO) rvIO.unobserve(el); } }); }, 120); }, { passive: true });
  function reveals(){
    revealScan();
    gsap.to('.th-word', { xPercent: lang === 'ar' ? 18 : -18, ease: 'none', scrollTrigger: { trigger: '.tb-hero', start: 'top top', end: 'bottom top', scrub: true } });
    gsap.to('.th-stage', { yPercent: 18, rotation: 8, ease: 'none', scrollTrigger: { trigger: '.tb-hero', start: 'top top', end: 'bottom top', scrub: true } });
    gsap.from('.fbt-plate', { y: 80, scale: .6, rotation: -40, opacity: 0, ease: 'back.out(1.6)', duration: 1.2, scrollTrigger: { trigger: '.fbt-book', start: 'top 75%' } });
    const bbs = $$('.ph-chat .bb');
    gsap.set(bbs, { opacity: 0, y: 16, scale: .96 });
    ScrollTrigger.create({ trigger: '.waf-phone', start: 'top 70%', once: true, onEnter: () => gsap.to(bbs, { opacity: 1, y: 0, scale: 1, duration: .45, stagger: .55, ease: 'back.out(1.8)' }) });
  }

  /* ---------- intro: the flame lights, the name burns in ---------- */
  function intro(){
    const I = $('#intro'); let done = false;
    const tl = gsap.timeline({ onComplete: finish });
    tl.fromTo('.intro-logo .lg-fl', { scale: 0, transformOrigin: '50% 100%', opacity: 0 }, { scale: 1, opacity: 1, duration: .9, ease: 'back.out(2.2)' })
      .fromTo('.intro-glow', { opacity: 0, scale: .4 }, { opacity: 1, scale: 1, duration: .9, ease: 'power2.out' }, '<')
      .fromTo('.intro-logo .lg-tx', { opacity: 0, filter: 'blur(10px)', y: 20 }, { opacity: 1, filter: 'blur(0px)', y: 0, duration: .8, ease: 'power3.out' }, '-=.35')
      .fromTo('.il-a', { opacity: 0, letterSpacing: '.5em' }, { opacity: 1, letterSpacing: '.16em', duration: .8, ease: 'power2.out' }, '-=.4')
      .fromTo('.il-b', { opacity: 0, y: 8 }, { opacity: .75, y: 0, duration: .5 }, '-=.45')
      .to({}, { duration: .35 });
    $('.intro-skip').addEventListener('click', () => tl.progress(1));
    function finish(){
      if (done) return; done = true;
      const out = gsap.timeline({ onComplete: () => { I.remove(); document.body.classList.remove('is-loading'); ScrollTrigger.refresh(); const hv = $('.hero-video'); if (hv && hv.src) { const pp = hv.play(); if (pp) pp.then(() => hv.classList.add('on')).catch(() => {}); } } });
      out.to('.intro-stage, .intro-line, .intro-skip', { opacity: 0, scale: 1.06, duration: .45, ease: 'power2.in' })
        .to('.intro-cur.l', { yPercent: -101, duration: .9, ease: 'power4.inOut' }, '-=.1')
        .to('.intro-cur.r', { yPercent: 101, duration: .9, ease: 'power4.inOut' }, '<')
        .from('.hdr', { opacity: 0, y: -12, duration: .6, clearProps: 'transform,opacity' }, '-=.45')
        .from('.hero-title .ln > span', { yPercent: 110, duration: 1, ease: 'power4.out', stagger: .12 }, '-=.6')
        .from('.th-plate.on', { rotation: -200, scale: .3, opacity: 0, duration: 1.4, ease: 'back.out(1.3)' }, '-=1')
        .from('.eyebrow, .hero-sub, .hero-ctas, .dock', { y: 26, opacity: 0, stagger: .07, duration: .8, ease: 'power3.out', clearProps: 'transform,opacity' }, '-=1');
    }
    setTimeout(() => { if (!done) tl.progress(1); }, 6000);
  }

  /* ---------- boot ---------- */
  heroPlates();
  applyLang();
  if (Z) Z.init({ mode: 'web' }).catch(() => { $('#tmBody').innerHTML = `<p class="zacc-empty">${L('تعذّر تحميل المنيو، حدّث الصفحة', 'Could not load the menu, please refresh')}</p>`; });
  $$('[data-order-open]').forEach(bindOrder);
  vids.forEach(v => io.observe(v));
  setupReel(); reveals(); paintDep();
  setInterval(() => { paintLive(); }, 60000);
  let seen = false; try { seen = !!sessionStorage.getItem('tb-intro'); } catch (e) {}
  if (reduce || seen) { $('#intro').remove(); document.body.classList.remove('is-loading'); } else { try { sessionStorage.setItem('tb-intro', '1'); } catch (e) {} intro(); }
  addEventListener('load', () => ScrollTrigger.refresh());
})();
