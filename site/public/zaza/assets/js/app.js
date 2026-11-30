/* Zaza Cuisine – home page v3 */
(() => {
  const D = window.ZAZA, $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const html = document.documentElement;
  const store = { get(k){ try{return localStorage.getItem(k)}catch(e){return null} }, set(k,v){ try{localStorage.setItem(k,v)}catch(e){} } };
  const isMobile = matchMedia('(max-width:760px)').matches;
  const weak = isMobile || (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
  const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const Z = window.ZOrder;
  let lang = store.get('zaza-lang') || 'ar';
  const T = o => (o && typeof o === 'object') ? o[lang] : o;
  const L = (ar, en) => lang === 'en' ? en : ar;
  const IN = (o, f) => o ? (lang === 'en' ? (o[f + 'En'] || o[f + 'Ar']) : (o[f + 'Ar'] || o[f + 'En'])) || '' : '';
  const escH = x => String(x == null ? '' : x).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  const fmt = n => Math.round(+n || 0).toLocaleString('en-US');
  gsap.registerPlugin(ScrollTrigger);

  // fallback branches from data.js until live data arrives
  let BR = (D.branches || []).map(b => ({ id: b.id, cityAr: b.city && b.city.ar, cityEn: b.city && b.city.en, nameAr: b.name.ar, nameEn: b.name.en, addrAr: b.addr.ar, addrEn: b.addr.en, phone: b.phone, map: b.map, img: b.img, tagAr: b.tag && b.tag.ar, tagEn: b.tag && b.tag.en, active: true, reservations: true, open: '08:00', close: '04:00', gallery: [] }));
  let CFG = null, acc = null;

  document.addEventListener('zaza:data', e => {
    const j = e.detail; CFG = j.config || {};
    if (j.branches && j.branches.length) BR = j.branches;
    if (CFG.whatsapp) D.config.whatsapp = CFG.whatsapp;
    buildMenu(); buildBranches(); buildExtras(); paintCircle(); paintLive(); paintReviews();
    revealScan(); requestAnimationFrame(() => ScrollTrigger.refresh());
  });

  /* ---------- i18n ---------- */
  $$('[data-en]').forEach(el => el.dataset.ar = el.innerHTML);
  $$('[data-ph-en]').forEach(el => el.dataset.phAr = el.placeholder);
  function applyLang(){
    html.lang = lang; html.dir = lang === 'ar' ? 'rtl' : 'ltr';
    $$('[data-en]').forEach(el => el.innerHTML = lang === 'ar' ? el.dataset.ar : el.dataset.en);
    $$('[data-ph-en]').forEach(el => el.placeholder = lang === 'ar' ? el.dataset.phAr : el.dataset.phEn);
    document.title = lang === 'ar' ? 'Zaza Cuisine | مطبخ مصري بروح Zaza – منذ 2015' : 'Zaza Cuisine | The Egyptian table, served with passion';
    buildMarquee(); menuUI = null; buildMenu(); buildBranches(); buildExtras(); paintLive(); paintDep();
    document.dispatchEvent(new CustomEvent('zaza:lang', { detail: lang })); paintCircle(); paintReviews();
    $('#waFab').href = waLink(L('أهلاً Zaza، حابب أستفسر', 'Hello Zaza, I have a question'));
  }
  $('#langBtn').addEventListener('click', () => {
    lang = lang === 'ar' ? 'en' : 'ar'; store.set('zaza-lang', lang); applyLang();
    requestAnimationFrame(() => { setupReel(); ScrollTrigger.refresh(); });
  });

  /* ---------- theme ---------- */
  const savedTheme = store.get('zaza-theme'); if (savedTheme) html.dataset.theme = savedTheme;
  $('#themeBtn').addEventListener('click', () => { html.dataset.theme = html.dataset.theme === 'dark' ? 'light' : 'dark'; store.set('zaza-theme', html.dataset.theme); });

  const waLink = msg => `https://wa.me/${D.config.whatsapp}?text=${encodeURIComponent(msg)}`;

  /* ---------- marquee ---------- */
  let marqueeTw;
  function buildMarquee(){
    const words = lang === 'ar'
      ? ['ملوخية بالتقلية','طواجن النحاس','ميكس جريل على الفحم','حمام محشي','أطول فطيرة في مصر','كنافة على الفحم','فتة بالموزة','فطار مصري']
      : ['Molokhia & tasha','Copper-pot tagines','Charcoal mixed grill','Stuffed pigeon','Longest feteer in Egypt','Konafa on coal','Veal shank fattah','Egyptian breakfast'];
    const chunk = words.map(w => `<span>${w}</span>`).join('');
    const tr = $('#ropeTrack'); tr.innerHTML = chunk + chunk;
    if (marqueeTw) marqueeTw.kill();
    gsap.set(tr, { x: 0 });
    const w = tr.scrollWidth / 2;
    marqueeTw = gsap.to(tr, { x: lang === 'ar' ? w : -w, duration: 38, ease: 'none', repeat: -1 });
  }

  /* ---------- menu (accordion + dish sheet from order.js) ---------- */
  let menuUI = null;
  function buildMenu(){
    if (!Z || !Z.data || menuUI) return;
    menuUI = Z.menuAccordion($('#menuAcc'), { onOpen: c => { const top = c.getBoundingClientRect().top; if (top < 70 || top > innerHeight * .6) { if (lenis) lenis.scrollTo(c, { offset: -90 }); else c.scrollIntoView({ behavior: 'smooth', block: 'start' }); } ScrollTrigger.refresh(); } });
    ScrollTrigger.refresh();
  }

  /* ---------- live status (hero chip + dock) ---------- */
  function paintLive(){
    const chip = $('#openChip'); if (!chip || !Z) return;
    const act = BR.filter(b => b.active !== false && b.id !== 'kuwait');
    const anyOpen = act.some(b => Z.isOpen(b));
    const b0 = act[0] || {};
    chip.classList.toggle('closed', !anyOpen);
    chip.querySelector('span').textContent = anyOpen ? L(`مفتوح الآن · لحد ${b0.close || '04:00'}`, `Open now · until ${b0.close || '04:00'}`) : L(`مقفول دلوقتي · نفتح ${b0.open || '08:00'}`, `Closed now · opens ${b0.open || '08:00'}`);
    const etas = act.flatMap(b => (b.zones || []).map(z => z.eta)).filter(Boolean);
    if (etas.length) $('#dockEta').textContent = `${Math.min(...etas)}–${Math.max(...etas)}`;
    const R = Z.data && Z.data.reviews; if (R && R.count >= 5) $('#dockRate').textContent = R.avg.toFixed(1) + '★';
  }

  /* ---------- branches ---------- */
  const img = (p, big) => `assets/img/${big ? String(p).replace(/-s$/, '') : p}.webp`;
  function buildBranches(){
    $('#brGrid').innerHTML = BR.map(b => {
      const open = Z && b.active !== false ? Z.isOpen(b) : false, gal = (b.gallery || []).filter(Boolean);
      const st = b.active === false ? `<span class="br-st soon">${L('قريبًا', 'Coming soon')}</span>` : b.busy ? `<span class="br-st busy">${L('زحمة دلوقتي', 'Busy now')}</span>` : `<span class="br-st ${open ? 'on' : 'off'}"><i></i>${open ? L('مفتوح الآن', 'Open now') : L('مقفول الآن', 'Closed now')}</span>`;
      return `<article class="br${b.id === 'kuwait' ? ' kw' : ''}${b.active === false ? ' off' : ''}">
        <div class="br-img"><img src="${img(b.img || 'hero-s')}" alt="${escH(IN(b, 'name'))}" loading="lazy" decoding="async">${IN(b, 'tag') ? `<span class="br-tag">${escH(IN(b, 'tag'))}</span>` : ''}${st}
          ${gal.length > 1 ? `<button type="button" class="br-gal" data-gal="${escH(b.id)}" aria-label="Gallery"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 16 5-5 4 4 3-3 6 6"/></svg>${gal.length}</button>` : ''}</div>
        <div class="br-b"><span class="br-city">${escH(IN(b, 'city'))}</span><h3>${escH(IN(b, 'name'))}</h3><p>${escH(IN(b, 'addr'))}</p>
          ${b.open && b.active !== false ? `<p class="br-h"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg><span dir="ltr">${escH(b.open)} – ${escH(b.close)}</span></p>` : ''}
          <div class="br-acts">
            ${b.map ? `<a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(b.map)}" target="_blank" rel="noopener">${L('الخريطة', 'Map')}</a>` : ''}
            ${b.phone ? `<a href="tel:${escH(b.phone)}">${L('اتصل', 'Call')}</a>` : ''}
            ${b.reservations ? `<a href="#book" data-book="${escH(b.id)}">${L('احجز هنا', 'Book here')}</a>` : ''}
            ${b.online ? `<a href="#menu" data-order-open>${L('اطلب', 'Order')}</a>` : ''}
          </div></div>
      </article>`;
    }).join('');
    $('#soonList').innerHTML = (D.soon || []).map(s => `<span>${T(s)}</span>`).join('');
    const sel = $('#brSelect'), keep = sel.value;
    sel.innerHTML = BR.filter(b => b.reservations && b.active !== false).map(b => `<option value="${escH(b.id)}">${escH(IN(b, 'name'))} – ${escH(IN(b, 'city'))}</option>`).join('');
    if (keep && [...sel.options].some(o => o.value === keep)) sel.value = keep;
    $$('[data-book]').forEach(a => a.addEventListener('click', () => { sel.value = a.dataset.book; }));
    $$('#brGrid [data-order-open]').forEach(bindOrder);
    $$('[data-gal]').forEach(g => g.addEventListener('click', () => gallery(BR.find(b => b.id === g.dataset.gal))));
  }
  function gallery(b){
    if (!b || !window.ZAcc) return; let i = 0; const g = b.gallery;
    const m = ZAcc.modal(`<div class="gal"><img src="${img(g[0], true)}" alt=""><button type="button" class="gal-n p" aria-label="prev">‹</button><button type="button" class="gal-n n" aria-label="next">›</button><div class="gal-cap"><b>${escH(IN(b, 'name'))}</b><span>${escH(IN(b, 'addr'))}</span></div><div class="gal-dots">${g.map((_, k) => `<i class="${k ? '' : 'on'}"></i>`).join('')}</div></div>`, 'za-gal');
    const show = d => { i = (i + d + g.length) % g.length; const im = $('.gal img', m); im.style.opacity = 0; setTimeout(() => { im.src = img(g[i], true); im.onload = () => im.style.opacity = 1; }, 160); $$('.gal-dots i', m).forEach((x, k) => x.classList.toggle('on', k === i)); };
    $('.gal-n.p', m).onclick = () => show(-1); $('.gal-n.n', m).onclick = () => show(1);
    let sx = 0; m.addEventListener('touchstart', e => sx = e.touches[0].clientX, { passive: true }); m.addEventListener('touchend', e => { const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 40) show(dx < 0 ? 1 : -1); });
  }

  /* ---------- booking ---------- */
  let guests = 4, wantWait = false;
  $$('.stepper button').forEach(b => b.addEventListener('click', () => { guests = Math.max(1, Math.min(40, guests + +b.dataset.g)); $('#gOut').textContent = guests; paintDep(); }));
  const dIn = $('#bookForm [name=date]'); const today = new Date(); const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; dIn.min = iso(today); dIn.value = dIn.min;
  function buildExtras(){
    const box = $('#bkExtras'); if (!box) return;
    const ev = (CFG && CFG.events) || []; const on = $$('input:checked', box).map(x => x.value);
    box.innerHTML = ev.length ? `<span class="bk-l">${L('عندك مناسبة؟ نجهزلك', 'Celebrating? We can prepare')}</span><div class="bk-chips">${ev.map(e => `<label class="bk-chip"><input type="checkbox" value="${escH(e.id)}" ${on.includes(e.id) ? 'checked' : ''}><span>${escH(IN(e, 'name'))}${e.price ? ` · ${fmt(e.price)} EGP` : ''}</span></label>`).join('')}</div>` : '';
  }
  const depFor = g => { const d = CFG && CFG.deposit; if (!d || !d.enabled || g < (d.minGuests || 1)) return 0; return d.mode === 'per_guest' ? d.amount * g : d.amount; };
  function paintDep(){
    const el = $('#bkDep'); if (!el) return; const a = depFor(guests);
    el.hidden = !a; if (a) el.innerHTML = `<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18"/></svg><span>${L(`لتأكيد الحجز بنطلب عربون ${fmt(a)} جنيه بيتخصم من الفاتورة (InstaPay أو فودافون كاش).`, `To confirm, we ask for a ${fmt(a)} EGP deposit, deducted from your bill (InstaPay or Vodafone Cash).`)}</span>`;
  }
  const bookWA = (f, br) => L(`حجز طاولة – Zaza\nالاسم: ${f.name.value}\nالموبايل: ${f.phone.value}\nالفرع: ${IN(br, 'name')}\nالتاريخ: ${f.date.value}  الساعة: ${f.time.value}\nعدد الضيوف: ${guests}`, `Table reservation – Zaza\nName: ${f.name.value}\nPhone: ${f.phone.value}\nBranch: ${IN(br, 'name')}\nDate: ${f.date.value}  Time: ${f.time.value}\nGuests: ${guests}`);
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

  /* ---------- Zaza Circle ---------- */
  function paintCircle(){
    const box = $('#circleTiers'); if (!box) return;
    const LY = Z && Z.data && Z.data.loyalty;
    const tiers = LY ? LY.tiers : [{ id:'silver', nameAr:'فضي', nameEn:'Silver', minOrders:1, pct:0 }, { id:'gold', nameAr:'ذهبي', nameEn:'Gold', minOrders:5, pct:5 }, { id:'black', nameAr:'بلاك', nameEn:'Black', minOrders:15, pct:10 }];
    box.innerHTML = tiers.map(t => `<div class="ct ${escH(t.id)}"><b>${escH(IN(t, 'name'))}</b><span class="pct">${t.pct ? t.pct + '%' : '★'}</span><small>${(t.perks || []).slice(0, 2).map(p => escH(L(p.ar, p.en))).join('<br>') || (t.pct ? L(`خصم دائم ${t.pct}%`, `${t.pct}% off always`) : L('نقاط وهدايا', 'Points and gifts'))}<br><i>${L(`من ${t.minOrders} طلب`, `From ${t.minOrders} order${t.minOrders > 1 ? 's' : ''}`)}</i></small></div>`).join('');
    if (LY) {
      const w = LY.welcome.type === 'fixed' ? LY.welcome.value + ' EGP' : LY.welcome.value + '%';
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
      if (j) j.textContent = L('انضم لدائرة Zaza', 'Join the Zaza Circle');
      $('#lookupForm').hidden = false; $('#lookupMsg').hidden = false;
    }
    const gb = $('.gift-band'); if (gb) gb.hidden = !(CFG && CFG.gift && CFG.gift.enabled);
  }
  document.addEventListener('zaza:acc', e => {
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
      $('#zcName').textContent = j.name || L('ضيف Zaza', 'Zaza guest');
      m.innerHTML = j.known ? L(`${j.orders} طلب · رصيدك يساوي خصم ${fmt(j.redeemable)} EGP`, `${j.orders} orders · worth ${fmt(j.redeemable)} EGP off`)
        + (j.rewards.length ? `<div class="lookup-gifts">${j.rewards.map(g => `<span>🎁 ${escH(g.code)} · ${g.type === 'fixed' ? g.value + ' EGP' : g.value + '%'}</span>`).join('')}</div>` : '')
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
  ScrollTrigger.create({ start: 80, onUpdate: s => hdr.classList.toggle('solid', s.scroll() > 80) });
  ScrollTrigger.create({ trigger: '#story', start: 'top 80%', onEnter: () => $('#waFab').classList.add('on'), onLeaveBack: () => $('#waFab').classList.remove('on') });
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

  /* ---------- reel ---------- */
  let reelST;
  function setupReel(){
    if (reelST) { reelST.kill(); reelST = null; gsap.set('#reelTrack', { x: 0 }); }
    if (isMobile) return;
    const track = $('#reelTrack');
    const dist = () => Math.max(0, track.scrollWidth - innerWidth);
    const dir = lang === 'ar' ? 1 : -1;
    const tw = gsap.to(track, { x: () => dir * dist(), ease: 'none' });
    reelST = ScrollTrigger.create({ trigger: '.reel-pin', start: 'top top', end: () => '+=' + dist(), pin: true, scrub: .6, animation: tw, invalidateOnRefresh: true, onUpdate: s => gsap.set('#reelBar', { scaleX: s.progress }) });
  }

  /* ---------- reveals (IntersectionObserver: never leaves content hidden, even when layout shifts on iOS) ---------- */
  const RV_SEL = '.h2, .lead, .kicker, .story-pills, .chap-price, .book-form, .soon, .morning-price, .rv-head, .circle-ctas, .br';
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
  addEventListener('scroll', () => { if (rvT) return; rvT = setTimeout(() => { rvT = 0; document.querySelectorAll('.rv-pre:not(.rv-in)').forEach(el => { if (el.getBoundingClientRect().top < innerHeight * .94) { el.classList.add('rv-in'); rvIO.unobserve(el); } }); }, 120); }, { passive: true });
  function reveals(){
    revealScan();
    gsap.to('.morning-img img', { yPercent: -14, ease: 'none', scrollTrigger: { trigger: '.morning', start: 'top bottom', end: 'bottom top', scrub: true } });
    gsap.to('.hero-in', { yPercent: -14, opacity: .15, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'center center', end: 'bottom top', scrub: true } });
    const ss = $$('.story-mark .z-strand');
    gsap.from(ss, { scale: 0, opacity: 0, stagger: { each: .03 }, ease: 'back.out(2)', scrollTrigger: { trigger: '.story', start: 'top 75%', end: 'center center', scrub: 1 } });
    gsap.from('.story-mark .z-l, .story-mark .z-l2, .story-mark .z-est, .story-mark .z-k', { y: 40, opacity: 0, stagger: .05, scrollTrigger: { trigger: '.story', start: 'top 60%', end: 'center center', scrub: 1 } });
  }

  /* ---------- intro: gold ring draws, logo comes into focus, curtains part ---------- */
  function intro(){
    const I = $('#intro'); let done = false;
    const tl = gsap.timeline({ onComplete: finish });
    tl.set('.intro-logo svg *', { opacity: 1 })
      .fromTo('.ir-a', { strokeDashoffset: 604 }, { strokeDashoffset: 0, duration: 1.1, ease: 'power2.inOut' })
      .fromTo('.ir-b', { strokeDashoffset: 553 }, { strokeDashoffset: 0, duration: 1, ease: 'power2.inOut' }, '-=.85')
      .fromTo('.intro-logo', { opacity: 0, scale: .88, filter: 'blur(14px)' }, { opacity: 1, scale: 1, filter: 'blur(0px)', duration: 1, ease: 'power3.out' }, '-=.9')
      .fromTo('.il-a', { opacity: 0, letterSpacing: '.6em' }, { opacity: 1, letterSpacing: '.32em', duration: .8, ease: 'power2.out' }, '-=.5')
      .fromTo('.il-b', { opacity: 0, y: 8 }, { opacity: .7, y: 0, duration: .5 }, '-=.45')
      .to({}, { duration: .35 });
    $('.intro-skip').addEventListener('click', () => tl.progress(1));
    function finish(){
      if (done) return; done = true;
      const out = gsap.timeline({ onComplete: () => { I.remove(); document.body.classList.remove('is-loading'); ScrollTrigger.refresh(); const hv = $('.hero-video'); if (hv.src) hv.play().then(() => hv.classList.add('on')).catch(() => {}); } });
      out.to('.intro-stage, .intro-line, .intro-skip', { opacity: 0, scale: 1.04, duration: .45, ease: 'power2.in' })
        .to('.intro-cur.l', { xPercent: -101, duration: .9, ease: 'power4.inOut' }, '-=.1')
        .to('.intro-cur.r', { xPercent: 101, duration: .9, ease: 'power4.inOut' }, '<')
        .from('.hdr', { opacity: 0, y: -12, duration: .6, clearProps: 'transform,opacity' }, '-=.45')
        .from('.hero-poster img', { scale: 1.12, duration: 1.6, ease: 'power2.out' }, '-=.9')
        .from('.hero-title .ln > span', { yPercent: 110, duration: 1, ease: 'power4.out', stagger: .12 }, '-=1.4')
        .from('.eyebrow, .hero-sub, .hero-ctas, .dock', { y: 26, opacity: 0, stagger: .07, duration: .8, ease: 'power3.out', clearProps: 'transform,opacity' }, '-=.8');
    }
    setTimeout(() => { if (!done) tl.progress(1); }, 6000);
  }

  /* ---------- boot ---------- */
  applyLang();
  if (Z) Z.init({ mode: 'web' }).catch(() => { $('#menuAcc').innerHTML = `<p class="zacc-empty">${L('تعذّر تحميل المنيو، حدّث الصفحة', 'Could not load the menu, please refresh')}</p>`; });
  $$('[data-order-open]').forEach(bindOrder);
  vids.forEach(v => io.observe(v));
  setupReel(); reveals(); paintDep();
  setInterval(() => { paintLive(); }, 60000);
  let seen = false; try { seen = !!sessionStorage.getItem('zaza-intro'); } catch (e) {}
  if (reduce || seen) { $('#intro').remove(); document.body.classList.remove('is-loading'); } else { try { sessionStorage.setItem('zaza-intro', '1'); } catch (e) {} intro(); }
  addEventListener('load', () => ScrollTrigger.refresh());
})();
