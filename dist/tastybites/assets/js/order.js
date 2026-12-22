/* Tasty Bites – ordering engine v3.
   Menu accordion + big dish sheet (choice, add-ons, notes, qty), cart, checkout (branch hours, zones, schedule, allergy,
   InstaPay / Vodafone Cash with receipt upload, gift cards, points), live quote from the server.
   Used on the home page, the reservation pre-order page (mode "preorder") and the table page (mode "table"). */
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const store = { get(k){ try{ return localStorage.getItem(k) }catch(e){ return null } }, set(k, v){ try{ localStorage.setItem(k, v) }catch(e){} } };
  const API = (document.querySelector('meta[name="zz-api"]') || {}).content || 'api/site.php';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  const fmt = n => Math.round(+n || 0).toLocaleString('en-US');
  const lang = () => document.documentElement.lang === 'en' ? 'en' : 'ar';
  const t = (ar, en) => lang() === 'en' ? en : ar;
  const CUR = () => t('ج.م', 'EGP');
  const N = (o, f) => o ? (lang() === 'en' ? (o[f + 'En'] || o[f + 'Ar']) : (o[f + 'Ar'] || o[f + 'En'])) || '' : '';
  const big = src => String(src || '').replace(/-s\.webp$/, '.webp');
  const TAGS = { sig: ['طبق تيستي بايتس', 'Tasty Bites signature'], pop: ['الأكثر طلبًا', 'Most loved'], veg: ['نباتي', 'Vegetarian'], spicy: ['حار', 'Spicy'], new: ['جديد', 'New'], share: ['للمشاركة', 'To share'] };
  const ICONS = {
    pot:'<path d="M4 11h16M5 11v4a5 5 0 0 0 5 5h4a5 5 0 0 0 5-5v-4M2 11h2M20 11h2M9 7c0-1 1-1 1-2M13 7c0-1 1-1 1-2"/>',
    fire:'<path d="M12 21c-4 0-6-3-6-6 0-4 4-6 4-10 3 2 4 4 4 6 1-1 1-2 1-3 2 2 3 4 3 7 0 3-2 6-6 6z"/>',
    bowl:'<path d="M3 11h18a9 9 0 0 1-18 0zM8 7c0-1 1-1 1-2M12 7c0-1 1-1 1-2M16 7c0-1 1-1 1-2"/>',
    plate:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4.5"/>',
    wave:'<path d="M2 14c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-2 4-2M2 19c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-2 4-2M12 3l3 6H9z"/>',
    layers:'<path d="M12 3l9 5-9 5-9-5zM3 13l9 5 9-5"/>',
    sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>',
    leaf:'<path d="M5 19C5 9 11 5 20 4c-1 9-5 15-15 15zM5 19l7-7"/>',
    star:'<path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z"/>',
    cup:'<path d="M5 8h12v6a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5zM17 10h2a2 2 0 0 1 0 4h-2M8 3v2M12 3v2"/>'
  };

  async function api(a, body, q = '') {
    const opt = body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ lang: lang() }, body)), credentials: 'same-origin' } : { credentials: 'same-origin' };
    const r = await fetch(`${API}?a=${a}${q}`, Object.assign({ cache: a === 'boot' ? 'default' : 'no-store' }, opt));
    let j = null; try { j = await r.json(); } catch (e) {}
    if (!j) throw new Error(t('تعذّر الاتصال، جرّب تاني', 'Connection problem, please try again'));
    return j;
  }
  async function upload(file) {
    const fd = new FormData(); fd.append('file', file);
    const r = await fetch(`${API}?a=upload&lang=${lang()}`, { method: 'POST', body: fd, credentials: 'same-origin' });
    const j = await r.json().catch(() => null); if (!j || !j.ok) throw new Error((j && j.msg) || t('تعذّر رفع الملف', 'Upload failed')); return j.token;
  }

  const Z = window.ZOrder = { data: null, ready: null, mode: 'web', cart: [], opts: {}, api, upload, esc, fmt, t, N, big, TAGS, ICONS };
  let itemsById = {}, quoteTimer = 0, lastQuote = null, step = 'cart', busy = false;
  const ck = () => Z.mode === 'table' ? 'tb-cart-t-' + Z.opts.tableCode : Z.mode === 'preorder' ? 'tb-cart-p-' + Z.opts.resKey : 'tb-cart3';
  const form = JSON.parse(store.get('tb-checkout') || '{}');
  const saveForm = () => store.set('tb-checkout', JSON.stringify({ name: form.name || '', phone: form.phone || '', email: form.email || '', address: form.address || '', area: form.area || '', branch: form.branch || '', type: form.type || '', zone: form.zone || '', payment: form.payment || '', allergy: form.allergy || '' }));

  Z.load = (q = '') => (Z.ready = api('boot', null, q).then(j => {
    Z.data = j; itemsById = {};
    j.menu.forEach(c => c.items.forEach(it => { it.cat = c.id; itemsById[it.id] = it; }));
    document.dispatchEvent(new CustomEvent('tb:data', { detail: j }));
    return j;
  }));
  Z.item = id => itemsById[id];
  Z.items = () => Object.values(itemsById);

  /* ---------------- hours ---------------- */
  const mins = s => { const m = /^(\d{1,2}):(\d{2})/.exec(s || ''); return m ? (+m[1] * 60 + +m[2]) % 1440 : -1; };
  Z.isOpen = (b, d = new Date()) => { const o = mins(b.open), c = mins(b.close); if (o < 0 || c < 0 || o === c) return true; const n = d.getHours() * 60 + d.getMinutes(); return o < c ? (n >= o && n < c) : (n >= o || n < c); };
  Z.hours = b => b.open && b.close ? `${b.open} – ${b.close}` : '';

  /* ---------------- cart ---------------- */
  const lineKey = l => [l.id, l.v || 1, (l.add || []).slice().sort().join('+'), l.ch || '', (l.note || '').trim()].join('|');
  function loadCart(){ try { Z.cart = (JSON.parse(store.get(ck()) || '[]') || []).filter(l => itemsById[l.id]).map(l => Object.assign({ add: [], ch: '', note: '' }, l)); } catch (e) { Z.cart = []; } }
  function saveCart(){ store.set(ck(), JSON.stringify(Z.cart)); paintFab(); document.dispatchEvent(new CustomEvent('tb:cart')); }
  const basePrice = (it, v) => v === 2 && it.price2 ? it.price2 : it.price;
  const addSum = (it, add) => (it.addons || []).filter(a => (add || []).includes(a.id)).reduce((s, a) => s + a.price, 0);
  const linePrice = l => { const it = itemsById[l.id]; return it ? basePrice(it, l.v) + addSum(it, l.add) : 0; };
  const cartCount = () => Z.cart.reduce((a, l) => a + l.qty, 0);
  const cartSub = () => Z.cart.reduce((a, l) => a + linePrice(l) * l.qty, 0);
  const needsSheet = it => !!(it.price2 || (it.addons && it.addons.length) || (it.choice && it.choice.opts && it.choice.opts.length));
  Z.addLine = (line, btn) => {
    const it = itemsById[line.id]; if (!it) return;
    if (it.off) { toast(t('الصنف ده خلص النهارده', 'Sold out today')); return; }
    line = Object.assign({ v: 1, qty: 1, add: [], ch: '', note: '' }, line);
    if (it.choice && it.choice.opts && !line.ch) line.ch = it.choice.opts[0].id;
    const k = lineKey(line), ex = Z.cart.find(x => lineKey(x) === k);
    if (ex) ex.qty = Math.min(50, ex.qty + line.qty); else Z.cart.push(line);
    saveCart(); bump(); toast(`${t('اتضاف للسلة', 'Added')}: ${N(it, 'name')}`, true);
    if (btn) { btn.classList.add('added'); setTimeout(() => btn.classList.remove('added'), 900); }
    if ($('#zoDrawer.open')) render();
  };
  Z.add = (id, v = 1, btn) => { const it = itemsById[id]; if (!it) return; if (needsSheet(it) && !btn?.dataset?.direct) return Z.dish(id); Z.addLine({ id, v }, btn); };
  Z.qty = id => Z.cart.filter(l => l.id === id).reduce((a, l) => a + l.qty, 0);
  Z.dec = id => { for (let i = Z.cart.length - 1; i >= 0; i--) if (Z.cart[i].id === id) { if (Z.cart[i].qty > 1) Z.cart[i].qty--; else Z.cart.splice(i, 1); saveCart(); if ($('#zoDrawer.open')) render(); return; } };
  Z.count = () => cartCount(); Z.sub = () => cartSub();

  /* ---------------- smart search ---------------- */
  const norm = s => String(s || '').toLowerCase().replace(/[ً-ْـ]/g, '').replace(/[أإآا]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
  const SYN = { 'حار': 'spicy', 'سبايسي': 'spicy', 'spicy': 'spicy', 'نباتي': 'veg', 'فيجن': 'veg', 'veg': 'veg', 'vegetarian': 'veg', 'جديد': 'new', 'new': 'new', 'مشاركه': 'share', 'share': 'share', 'مميز': 'sig', 'signature': 'sig', 'الاكثر': 'pop', 'popular': 'pop' };
  Z.match = (it, q) => {
    const n = norm(q).trim(); if (!n) return true;
    const hay = norm([it.nameAr, it.nameEn, it.descAr, it.descEn].join(' '));
    return n.split(/\s+/).every(w => hay.includes(w) || (SYN[w] && (it.tags || []).includes(SYN[w])));
  };

  /* ---------------- UI shell ---------------- */
  function shell(){
    if ($('#zoDrawer')) return;
    const fab = document.createElement('button');
    fab.className = 'zo-fab'; fab.id = 'zoFab'; fab.type = 'button';
    fab.innerHTML = `<svg viewBox="0 0 24 24"><path d="M5 7h14l-1.3 11.1a2 2 0 0 1-2 1.9H8.3a2 2 0 0 1-2-1.9z"/><path d="M9 7V6a3 3 0 0 1 6 0v1"/></svg><span class="zo-fab-l"></span><b class="zo-fab-n">0</b>`;
    fab.addEventListener('click', () => Z.open());
    document.body.appendChild(fab);
    const d = document.createElement('div');
    d.id = 'zoDrawer'; d.className = 'zo-drawer'; d.setAttribute('aria-hidden', 'true');
    d.innerHTML = `<div class="zo-scrim" data-close></div><aside class="zo-panel" role="dialog" aria-modal="true"><header class="zo-head"><button class="zo-back" type="button" aria-label="Back">‹</button><h3 class="zo-title"></h3><button class="zo-x" type="button" data-close aria-label="Close">✕</button></header><div class="zo-steps"></div><div class="zo-body"></div><footer class="zo-foot"></footer></aside>`;
    document.body.appendChild(d);
    d.addEventListener('click', e => { if (e.target.closest('[data-close]')) Z.close(); });
    $('.zo-back', d).addEventListener('click', () => { step = 'cart'; render(); });
    document.addEventListener('keydown', e => { if (e.key !== 'Escape') return; if ($('#zdSheet.open')) closeDish(); else if (d.classList.contains('open')) Z.close(); });
    const tw = document.createElement('div'); tw.className = 'zo-toast'; tw.id = 'zoToast'; tw.setAttribute('role', 'status'); document.body.appendChild(tw);
  }
  function paintFab(){
    const f = $('#zoFab'); if (!f) return;
    const n = cartCount();
    $('.zo-fab-n', f).textContent = n;
    $('.zo-fab-l', f).textContent = n ? `${t('السلة', 'Cart')} · ${fmt(cartSub())} ${CUR()}` : (Z.mode === 'web' ? t('اطلب أونلاين', 'Order online') : t('طلبك', 'Your order'));
    f.classList.toggle('has', n > 0);
  }
  function bump(){ const f = $('#zoFab'); if (!f) return; f.classList.remove('bump'); void f.offsetWidth; f.classList.add('bump'); }
  let toastT; function toast(msg, ok){ const el = $('#zoToast'); if (!el) return; el.textContent = msg; el.className = 'zo-toast on' + (ok ? ' ok' : ''); clearTimeout(toastT); toastT = setTimeout(() => el.className = 'zo-toast', 2400); }
  Z.toast = toast;
  const lock = on => document.documentElement.classList.toggle('zo-lock', on || !!$('#zoDrawer.open') || !!$('#zdSheet.open') || !!$('.za-modal.open'));
  Z.lock = lock;
  Z.open = (s) => { shell(); if (s) step = s; else if (step === 'done') step = 'cart'; $('#zoDrawer').classList.add('open'); $('#zoDrawer').setAttribute('aria-hidden', 'false'); lock(true); render(); };
  Z.close = () => { $('#zoDrawer').classList.remove('open'); $('#zoDrawer').setAttribute('aria-hidden', 'true'); lock(false); if (step === 'done') step = 'cart'; };

  /* ================= dish sheet ================= */
  function dishReviews(id){ const R = (Z.data && Z.data.reviews && Z.data.reviews.rows) || []; return R.filter(r => r.kind === 'dish' && r.item === id).slice(0, 3); }
  const stars = (n, cls = '') => `<span class="zd-stars ${cls}" aria-label="${n}/5">${'★★★★★'.slice(0, Math.round(n))}<i>${'★★★★★'.slice(Math.round(n))}</i></span>`;
  Z.stars = stars;
  Z.dish = (id, preset) => {
    const it = itemsById[id]; if (!it) return; shell();
    let sh = $('#zdSheet');
    if (!sh) { sh = document.createElement('div'); sh.id = 'zdSheet'; sh.className = 'zd'; sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true'); document.body.appendChild(sh);
      sh.addEventListener('click', e => { if (e.target === sh || e.target.closest('[data-zdclose]')) closeDish(); }); }
    const st = Object.assign({ v: 1, qty: 1, add: [], ch: it.choice && it.choice.opts ? it.choice.opts[0].id : '', note: '' }, preset || {});
    const chips = (Z.data && Z.data.config.notesChips) || [];
    const cfg = Z.data ? Z.data.config : {};
    const total = () => (basePrice(it, st.v) + addSum(it, st.add)) * st.qty;
    const paint = () => {
      const revs = dishReviews(id);
      sh.innerHTML = `<div class="zd-card">
        <button class="zd-x" type="button" data-zdclose aria-label="${t('إغلاق', 'Close')}">✕</button>
        <div class="zd-media">${it.image ? `<img src="${esc(big(it.image))}" alt="${esc(N(it, 'name'))}" decoding="async">` : `<svg viewBox="0 0 24 24">${ICONS.plate}</svg>`}
          <div class="zd-tags">${(it.tags || []).filter(x => TAGS[x]).map(x => `<span class="tg tg-${x}">${t(...TAGS[x])}</span>`).join('')}</div></div>
        <div class="zd-body">
          <div class="zd-head"><h3>${esc(N(it, 'name'))}</h3><div class="zd-alt">${esc(lang() === 'ar' ? it.nameEn : it.nameAr)}</div>
            ${it.rating ? `<div class="zd-rate">${stars(it.rating)} <b>${it.rating}</b> <small>(${it.ratingN})</small></div>` : ''}</div>
          ${N(it, 'desc') ? `<p class="zd-desc">${esc(N(it, 'desc'))}</p>` : ''}
          ${it.price2 ? `<div class="zd-sec"><h4>${t('الحجم', 'Size')}</h4><div class="zd-seg">${[1, 2].map(v => `<button type="button" data-v="${v}" class="${st.v === v ? 'on' : ''}"><b>${esc(v === 1 ? (N(it, 'l1') || t('عادي', 'Regular')) : N(it, 'l2'))}</b><small>${fmt(basePrice(it, v))} ${CUR()}</small></button>`).join('')}</div></div>` : ''}
          ${it.choice && it.choice.opts ? `<div class="zd-sec"><h4>${esc(N(it.choice, 'name'))} <em>${t('إجباري', 'Required')}</em></h4><div class="zd-opts">${it.choice.opts.map(o => `<label class="zd-opt"><input type="radio" name="zdCh" value="${esc(o.id)}" ${st.ch === o.id ? 'checked' : ''}><span>${esc(N(o, 'name'))}</span></label>`).join('')}</div></div>` : ''}
          ${it.addons && it.addons.length ? `<div class="zd-sec"><h4>${t('إضافات', 'Add-ons')} <em>${t('اختياري', 'Optional')}</em></h4><div class="zd-opts">${it.addons.map(a => `<label class="zd-opt chk"><input type="checkbox" value="${esc(a.id)}" ${st.add.includes(a.id) ? 'checked' : ''}><span>${esc(N(a, 'name'))}</span><b>+${fmt(a.price)}</b></label>`).join('')}</div></div>` : ''}
          <div class="zd-sec"><h4>${t('ملاحظات للمطبخ', 'Notes for the kitchen')}</h4>
            ${chips.length ? `<div class="zd-chips">${chips.map(c => `<button type="button" data-chip="${esc(lang() === 'en' ? c.en : c.ar)}" class="${st.note.includes(lang() === 'en' ? c.en : c.ar) ? 'on' : ''}">${esc(lang() === 'en' ? c.en : c.ar)}</button>`).join('')}</div>` : ''}
            <textarea class="zd-note" rows="2" maxlength="160" placeholder="${t('أي طلب خاص للطبق ده…', 'Anything special for this dish…')}">${esc(st.note)}</textarea></div>
          <p class="zd-allergy"><svg viewBox="0 0 24 24"><path d="M12 3l10 18H2zM12 10v5M12 18v.5"/></svg>${esc(lang() === 'en' ? cfg.allergyEn || '' : cfg.allergyAr || '')}</p>
          ${revs.length ? `<div class="zd-sec zd-revs"><h4>${t('آراء الضيوف', 'Guest reviews')}</h4>${revs.map(r => `<blockquote>${stars(r.rating, 'sm')}<p>${esc(r.text)}</p><cite>${esc(r.name)}${r.verified ? ' · ' + t('طلب مؤكد', 'verified order') : ''}</cite></blockquote>`).join('')}</div>` : ''}
        </div>
        <div class="zd-foot">${it.off ? `<div class="zd-off">${t('الطبق ده خلص النهارده، جرّب طبق تاني 🤍', 'Sold out today, try another dish')}</div>` : `
          <div class="zd-qty"><button type="button" data-q="-1" aria-label="-">−</button><output>${st.qty}</output><button type="button" data-q="1" aria-label="+">+</button></div>
          <button class="zd-add" type="button"><span>${preset && preset._edit !== undefined ? t('حفظ التعديل', 'Update') : t('أضف للسلة', 'Add to cart')}</span><b>${fmt(total())} ${CUR()}</b></button>`}</div></div>`;
      $$('[data-v]', sh).forEach(b => b.onclick = () => { st.v = +b.dataset.v; paint(); });
      $$('input[name=zdCh]', sh).forEach(r => r.onchange = () => { st.ch = r.value; });
      $$('.zd-opt.chk input', sh).forEach(c => c.onchange = () => { st.add = $$('.zd-opt.chk input:checked', sh).map(x => x.value); $('.zd-add b', sh).textContent = fmt(total()) + ' ' + CUR(); });
      $$('[data-chip]', sh).forEach(b => b.onclick = () => { const c = b.dataset.chip, ta = $('.zd-note', sh); let parts = ta.value.split('،').map(s => s.trim()).filter(Boolean);
        parts = parts.includes(c) ? parts.filter(p => p !== c) : parts.concat(c); ta.value = parts.join('، '); st.note = ta.value; b.classList.toggle('on'); });
      const ta = $('.zd-note', sh); ta.oninput = () => { st.note = ta.value; };
      $$('[data-q]', sh).forEach(b => b.onclick = () => { st.qty = Math.max(1, Math.min(50, st.qty + +b.dataset.q)); $('.zd-qty output', sh).textContent = st.qty; $('.zd-add b', sh).textContent = fmt(total()) + ' ' + CUR(); });
      const addB = $('.zd-add', sh); if (addB) addB.onclick = () => {
        const line = { id, v: st.v, qty: st.qty, add: st.add.slice(), ch: st.ch, note: st.note.trim() };
        if (preset && preset._edit !== undefined) { Z.cart.splice(preset._edit, 1); }
        closeDish(); Z.addLine(line);
      };
    };
    paint();
    requestAnimationFrame(() => { sh.classList.add('open'); lock(true); });
    document.addEventListener('tb:lang', paint, { once: true });
  };
  function closeDish(){ const sh = $('#zdSheet'); if (!sh) return; sh.classList.remove('open'); lock(false); }
  Z.closeDish = closeDish;

  /* ================= menu: vertical accordion with dotted leaders ================= */
  Z.menuAccordion = (root, o = {}) => {
    const cats = Z.data.menu; let q = '', open = o.open === undefined ? (cats[0] && cats[0].id) : o.open;
    root.classList.add('zacc-root');
    root.innerHTML = `<div class="zacc-top"><label class="zacc-search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input type="search" placeholder="${t('ابحث: برجر، باستا، حار، فرنش توست…', 'Search: burger, pasta, spicy, french toast…')}" aria-label="${t('بحث في المنيو', 'Search the menu')}"></label>
      <div class="zacc-filters">${['sig', 'pop', 'veg', 'spicy', 'share'].map(x => `<button type="button" data-tf="${x}">${t(...TAGS[x])}</button>`).join('')}</div></div>
      <p class="zacc-allergy"><svg viewBox="0 0 24 24"><path d="M12 3l10 18H2zM12 10v5M12 18v.5"/></svg><span>${esc(lang() === 'en' ? Z.data.config.allergyEn || '' : Z.data.config.allergyAr || '')}</span></p>
      <div class="zacc"></div>`;
    const box = $('.zacc', root), input = $('.zacc-search input', root); let tf = '';
    const row = it => {
      const price = it.price2 ? `${fmt(it.price)} <i>/</i> ${fmt(it.price2)}` : `${it.was ? `<s>${fmt(it.was)}</s> ` : ''}${fmt(it.price)}`;
      return `<button type="button" class="zr${it.off ? ' off' : ''}" data-dish="${esc(it.id)}">
        <span class="zr-th">${it.image ? `<img src="${esc(it.image)}" alt="" loading="lazy" decoding="async" width="72" height="72">` : '<i></i>'}</span>
        <span class="zr-b"><span class="zr-l"><b class="zr-n">${esc(N(it, 'name'))}</b><span class="zr-dots" aria-hidden="true"></span><b class="zr-p">${price} <small>${CUR()}</small></b></span>
          <span class="zr-d">${esc(N(it, 'desc'))}</span>
          <span class="zr-m">${(it.tags || []).filter(x => TAGS[x]).slice(0, 2).map(x => `<em class="tg tg-${x}">${t(...TAGS[x])}</em>`).join('')}${it.rating ? `<em class="zr-r">★ ${it.rating}</em>` : ''}${it.off ? `<em class="tg tg-off">${t('خلص النهارده', 'Sold out today')}</em>` : ''}${Z.qty(it.id) ? `<em class="zr-q">${Z.qty(it.id)} ${t('في السلة', 'in cart')}</em>` : ''}</span></span>
        <span class="zr-plus" aria-hidden="true">+</span></button>`;
    };
    const paint = () => {
      const filt = it => Z.match(it, q) && (!tf || (it.tags || []).includes(tf));
      const searching = !!(q || tf);
      box.innerHTML = cats.map(c => {
        const list = c.items.filter(filt); if (searching && !list.length) return '';
        const isOpen = searching || open === c.id;
        const from = Math.min(...c.items.map(i => i.price));
        return `<section class="zacc-c${isOpen ? ' open' : ''}" data-c="${esc(c.id)}">
          <h3><button type="button" class="zacc-h" aria-expanded="${isOpen}" aria-controls="zp-${esc(c.id)}"><span class="zacc-ic"><svg viewBox="0 0 24 24">${ICONS[c.icon] || ICONS.plate}</svg></span>
            <span class="zacc-t"><b>${esc(N(c, 'name'))}</b><small>${searching ? list.length : c.items.length} ${t('طبق', 'dishes')} · ${t('من', 'from')} ${fmt(from)} ${CUR()}</small></span><span class="zacc-ch" aria-hidden="true"></span></button></h3>
          <div class="zacc-p" id="zp-${esc(c.id)}" role="region"><div class="zacc-in">${N(c, 'note') ? `<p class="zacc-note">${esc(N(c, 'note'))}</p>` : ''}${list.map(row).join('')}</div></div></section>`;
      }).join('') || `<p class="zacc-empty">${t('مفيش أطباق بالبحث ده… جرّب كلمة تانية', 'No dishes found, try another word')}</p>`;
      $$('.zacc-h', box).forEach(h => h.onclick = () => { const c = h.closest('.zacc-c'), id = c.dataset.c, was = c.classList.contains('open');
        if (q || tf) { c.classList.toggle('open'); h.setAttribute('aria-expanded', !was); return; }
        $$('.zacc-c.open', box).forEach(x => { x.classList.remove('open'); $('.zacc-h', x).setAttribute('aria-expanded', 'false'); });
        open = was ? '' : id; if (!was) { c.classList.add('open'); h.setAttribute('aria-expanded', 'true'); if (o.onOpen) setTimeout(() => o.onOpen(c), 320); } });
      $$('[data-dish]', box).forEach(b => b.onclick = () => Z.dish(b.dataset.dish));
    };
    input.addEventListener('input', () => { q = input.value; clearTimeout(input._t); input._t = setTimeout(paint, 120); });
    $$('[data-tf]', root).forEach(b => b.onclick = () => { tf = tf === b.dataset.tf ? '' : b.dataset.tf; $$('[data-tf]', root).forEach(x => x.classList.toggle('on', x.dataset.tf === tf)); paint(); });
    paint();
    const onCart = () => paint(); document.addEventListener('tb:cart', onCart);
    return { repaint: paint, openCat: id => { open = id; q = ''; tf = ''; input.value = ''; paint(); } };
  };
  Z.renderMenu = root => Z.menuAccordion(root);
  Z.bindAdd = root => $$('.zm-add, .mi-add, [data-add-id]', root).forEach(b => b.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); Z.add(b.dataset.id || b.dataset.addId, +(b.dataset.v || 1), b); }));

  /* ================= drawer ================= */
  function render(){
    const d = $('#zoDrawer'); if (!d) return;
    const body = $('.zo-body', d), foot = $('.zo-foot', d);
    $('.zo-back', d).style.visibility = step === 'details' ? 'visible' : 'hidden';
    const titles = { cart: Z.mode === 'table' ? t('طلبك على الترابيزة', 'Your table order') : Z.mode === 'preorder' ? t('طلبك المسبق', 'Your pre-order') : t('سلة الطلب', 'Your order'),
      details: Z.mode === 'web' ? t('إتمام الطلب', 'Checkout') : t('تأكيد الطلب', 'Confirm'), done: t('تم إرسال الطلب', 'Order placed') };
    $('.zo-title', d).textContent = titles[step];
    $('.zo-steps', d).innerHTML = step === 'done' ? '' : `<i class="${step === 'cart' ? 'on' : 'ok'}"></i><i class="${step === 'details' ? 'on' : ''}"></i><i></i>`;
    if (step === 'done') return;
    if (!Z.cart.length) {
      body.innerHTML = `<div class="zo-empty"><svg viewBox="0 0 24 24"><path d="M5 7h14l-1.3 11.1a2 2 0 0 1-2 1.9H8.3a2 2 0 0 1-2-1.9z"/><path d="M9 7V6a3 3 0 0 1 6 0v1"/></svg><p>${t('السلة لسه فاضية', 'Your cart is empty')}</p><span>${t('اختار من المنيو واضغط على أي طبق', 'Pick from the menu and tap any dish')}</span></div>${recoHTML('reco')}`;
      foot.innerHTML = `<button class="zo-btn ghost" type="button" data-close data-goto-menu>${t('تصفّح المنيو', 'Browse the menu')}</button>`;
      const gm = $('[data-goto-menu]', foot); if (gm && Z.mode === 'web') gm.addEventListener('click', () => { const m = $('#menu'); if (m) setTimeout(() => m.scrollIntoView({ behavior: 'smooth' }), 200); });
      bindReco(body); return;
    }
    step === 'cart' ? renderCart(body, foot) : renderDetails(body, foot);
  }
  function recoHTML(kind){
    let ids = [];
    if (kind === 'upsell') { const cats = (Z.data.config.upsell || []); const inCart = new Set(Z.cart.map(l => itemsById[l.id] && itemsById[l.id].cat));
      cats.filter(c => !inCart.has(c)).forEach(c => { const cat = Z.data.menu.find(x => x.id === c); if (cat) ids.push(...cat.items.filter(i => !i.off).sort((a, b) => (b.sig || (b.tags || []).includes('pop')) - (a.sig || (a.tags || []).includes('pop'))).slice(0, 3).map(i => i.id)); }); }
    else ids = (Z.data && Z.data.config.recommend || []).filter(id => itemsById[id] && !itemsById[id].off && !Z.cart.some(l => l.id === id));
    ids = ids.slice(0, kind === 'upsell' ? 6 : 4);
    if (!ids.length) return '';
    return `<div class="zo-reco"><h4>${kind === 'upsell' ? t('تكمّلها بحاجة حلوة أو مشروب؟', 'Finish with a dessert or a drink?') : t('ترشيحات الشيف', "Chef's recommendations")}</h4><div class="zo-reco-row">${ids.map(id => { const it = itemsById[id];
      return `<button type="button" class="zo-reco-i" data-dish="${esc(id)}">${it.image ? `<img src="${esc(it.image)}" alt="" loading="lazy">` : '<span class="ph"></span>'}<span><b>${esc(N(it, 'name'))}</b><small>${fmt(it.price)} ${CUR()}</small></span><i>+</i></button>`; }).join('')}</div></div>`;
  }
  function bindReco(root){ $$('.zo-reco [data-dish]', root).forEach(b => b.addEventListener('click', () => { const it = itemsById[b.dataset.dish]; if (needsSheet(it)) Z.dish(it.id); else { Z.addLine({ id: it.id }); render(); } })); }

  function lineMeta(l){
    const it = itemsById[l.id]; const bits = [];
    if (it.price2) bits.push(l.v === 2 ? N(it, 'l2') : (N(it, 'l1') || ''));
    if (l.ch && it.choice) { const o = it.choice.opts.find(x => x.id === l.ch); if (o) bits.push(N(o, 'name')); }
    (it.addons || []).filter(a => (l.add || []).includes(a.id)).forEach(a => bits.push('+ ' + N(a, 'name')));
    return bits.filter(Boolean).join(' · ');
  }
  function renderCart(body, foot){
    body.innerHTML = `<ul class="zo-lines">${Z.cart.map((l, i) => { const it = itemsById[l.id], meta = lineMeta(l);
      return `<li class="zo-line${it.off ? ' off' : ''}" data-i="${i}">
        <button type="button" class="zo-line-th" data-edit aria-label="${t('تعديل', 'Edit')}">${it.image ? `<img src="${esc(it.image)}" alt="" loading="lazy">` : '<span class="ph"></span>'}</button>
        <div class="zo-line-b"><b>${esc(N(it, 'name'))}</b>${meta ? `<em>${esc(meta)}</em>` : ''}${l.note ? `<small class="zo-line-n">📝 ${esc(l.note)}</small>` : ''}
          <small>${fmt(linePrice(l))} ${CUR()}${it.off ? ' · ' + t('غير متاح الآن', 'unavailable now') : ''} · <button type="button" class="zo-link" data-edit>${t('تعديل', 'Edit')}</button></small></div>
        <div class="zo-qty"><button type="button" data-q="1" aria-label="+">+</button><output>${l.qty}</output><button type="button" data-q="-1" aria-label="-">−</button></div>
      </li>`; }).join('')}</ul>${Z.mode === 'web' || Z.mode === 'preorder' ? recoHTML('upsell') : ''}`;
    $$('.zo-line', body).forEach(li => {
      const i = +li.dataset.i;
      $$('[data-q]', li).forEach(b => b.addEventListener('click', () => { const l = Z.cart[i]; l.qty += +b.dataset.q; if (l.qty <= 0) Z.cart.splice(i, 1); saveCart(); render(); }));
      $$('[data-edit]', li).forEach(b => b.addEventListener('click', () => { const l = Z.cart[i]; Z.dish(l.id, { v: l.v, qty: l.qty, add: (l.add || []).slice(), ch: l.ch, note: l.note, _edit: i }); }));
    });
    bindReco(body);
    foot.innerHTML = `<div class="zo-sum"><span>${t('المجموع', 'Subtotal')} · ${cartCount()} ${t('صنف', 'items')}</span><b>${fmt(cartSub())} ${CUR()}</b></div><button class="zo-btn" type="button" id="zoNext">${t('كمّل الطلب', 'Continue to checkout')}</button>`;
    $('#zoNext').addEventListener('click', () => { step = 'details'; render(); $('.zo-body').scrollTop = 0; });
  }

  /* ---------------- checkout ---------------- */
  const acc = () => (window.ZAcc && ZAcc.acc) || null;
  let receipt = { token: '', name: '' };
  function branchOpts(){
    return Z.data.branches.filter(b => b.online).map(b => { const op = Z.isOpen(b);
      return `<label class="zo-br${form.branch === b.id ? ' on' : ''}${b.busy ? ' busy' : ''}${op ? '' : ' closed'}"><input type="radio" name="zoBranch" value="${esc(b.id)}" ${form.branch === b.id ? 'checked' : ''}>
      <b>${esc(N(b, 'name'))} <span class="zo-open ${op ? 'on' : ''}">${op ? t('مفتوح', 'Open') : t('مقفول', 'Closed')}</span>${b.busy ? `<span class="zo-open busy">${t('زحمة', 'Busy')}</span>` : ''}</b>
      <small>${esc(N(b, 'city'))} · ${b.delivery ? t('توصيل واستلام', 'Delivery & pickup') : t('استلام فقط', 'Pickup only')}</small>
      <small class="zo-br-eta">${t('التجهيز', 'Ready in')} ~${b.prepMin} ${t('دقيقة', 'min')} · ${esc(Z.hours(b))}</small></label>`; }).join('');
  }
  function payOpts(){
    const P = Z.data.config.pay || {}; const out = [];
    if (P.cash !== false) out.push(['cash', '💵', t('كاش عند الاستلام', 'Cash on delivery'), '']);
    if (P.cardOnDelivery) out.push(['card', '💳', t('فيزا عند الاستلام', 'Card on delivery'), t('ماكينة مع الطيار أو في الفرع', 'POS with the driver or at the branch')]);
    if (P.instapay) out.push(['instapay', '⚡', 'InstaPay', t('حوّل وارفع صورة التحويل', 'Transfer and upload the screenshot')]);
    if (P.vodafone) out.push(['vodafone', '📱', 'Vodafone Cash', t('حوّل وارفع صورة التحويل', 'Transfer and upload the screenshot')]);
    if (P.online) out.push(['online', '🌐', t('ادفع أونلاين بالفيزا', 'Pay online by card'), '']);
    if (!out.some(o => o[0] === form.payment)) form.payment = out[0] ? out[0][0] : 'cash';
    return out.map(o => `<label class="zo-pay${form.payment === o[0] ? ' on' : ''}"><input type="radio" name="zoPay" value="${o[0]}" ${form.payment === o[0] ? 'checked' : ''}><span class="ic">${o[1]}</span><span><b>${o[2]}</b>${o[3] ? `<small>${o[3]}</small>` : ''}</span></label>`).join('');
  }
  function payBox(){
    const P = Z.data.config.pay || {}; const m = form.payment;
    if (m !== 'instapay' && m !== 'vodafone') return '';
    const v = m === 'instapay' ? P.instapay : P.vodafone; if (!v) return '';
    const val = m === 'instapay' ? v.handle : v.number;
    return `<div class="zo-paybox"><p>${t('حوّل المبلغ المطلوب على', 'Transfer the amount due to')}</p>
      <div class="zo-copy"><b dir="ltr">${esc(val)}</b><button type="button" data-copy="${esc(val)}">${t('نسخ', 'Copy')}</button></div><small>${t('باسم', 'Name')}: ${esc(v.name)}${m === 'instapay' && v.link ? ` · <a href="${esc(v.link)}" target="_blank" rel="noopener">${t('افتح InstaPay', 'Open InstaPay')}</a>` : ''}</small>
      <label class="zo-upload${receipt.token ? ' done' : ''}"><input type="file" accept="image/*,application/pdf" hidden><span>${receipt.token ? '✔ ' + esc(receipt.name || t('اترفع الإيصال', 'Receipt uploaded')) : t('ارفع صورة التحويل', 'Upload the transfer screenshot')}</span></label>
      <small class="zo-hint">${t('المطعم بيأكد التحويل وبيبدأ التجهيز على طول.', 'The branch confirms the transfer and starts preparing right away.')}</small></div>`;
  }
  function renderDetails(body, foot){
    const web = Z.mode === 'web', table = Z.mode === 'table', pre = Z.mode === 'preorder';
    const A = acc();
    if (A) { if (!form.name) form.name = A.name; if (!form.phone) form.phone = A.phone; if (!form.email) form.email = A.email || ''; if (!form.allergy && A.allergies) form.allergy = A.allergies; }
    let br = null;
    if (web) {
      const bs = Z.data.branches.filter(b => b.online);
      if (!bs.some(b => b.id === form.branch)) form.branch = ((bs.find(b => Z.isOpen(b)) || bs[0]) || {}).id || '';
      br = bs.find(b => b.id === form.branch);
      if (!form.type || (form.type === 'delivery' && br && !br.delivery)) form.type = br && br.delivery ? 'delivery' : 'pickup';
      if (form.type === 'delivery' && br && br.zones && br.zones.length && !br.zones.some(z => z.id === form.zone)) form.zone = '';
    }
    const closed = web && br && !Z.isOpen(br);
    const zones = web && form.type === 'delivery' && br && br.zones && br.zones.length ? br.zones : null;
    const L = Z.data.loyalty, cfg = Z.data.config;
    body.innerHTML = `<form class="zo-form" id="zoForm" novalidate autocomplete="on">
      ${web ? `<div class="zo-seg" role="radiogroup">
          <button type="button" data-type="delivery" class="${form.type === 'delivery' ? 'on' : ''}">${t('توصيل', 'Delivery')}</button>
          <button type="button" data-type="pickup" class="${form.type === 'pickup' ? 'on' : ''}">${t('استلام من الفرع', 'Pickup')}</button></div>
        <fieldset class="zo-fs"><legend>${t('اختار الفرع', 'Choose your branch')}</legend><div class="zo-brs">${branchOpts()}</div></fieldset>
        ${closed ? `<div class="zo-info warn">${t(`الفرع مقفول دلوقتي، بيفتح الساعة ${br.open}. حدد ميعاد وهنجهّز طلبك عليه.`, `This branch is closed now and opens at ${br.open}. Pick a time and we'll have it ready.`)}</div>` : ''}` : ''}
      ${table ? `<div class="zo-info">${t('الطلب هيوصل لترابيزة', 'This order goes to table')} <b>${esc(Z.opts.tableName || '')}</b> · ${esc(Z.opts.branchName || '')}</div>` : ''}
      ${pre ? `<div class="zo-info">${t('طلب مسبق لحجز', 'Pre-order for booking')} <b>${esc(Z.opts.resCode || '')}</b> · ${esc(Z.opts.resWhen || '')}</div>` : ''}
      ${A ? `<div class="zo-acc">👤 ${t('مسجل كـ', 'Signed in as')} <b>${esc(A.name)}</b> · ${A.loyalty && A.loyalty.tier ? esc(N(A.loyalty.tier, 'name')) + ' · ' : ''}${fmt(A.loyalty ? A.loyalty.points : 0)} ${t('نقطة', 'pts')}</div>`
        : (web ? `<button type="button" class="zo-acc-cta" data-acc-open>${t('عندك حساب؟ سجّل دخول عشان بياناتك تتملى لوحدها وتكسب نقاط', 'Have an account? Sign in to auto-fill and earn points')}</button>` : '')}
      <div class="zo-row">
        <label><span>${t('الاسم', 'Name')}${table ? ` <i>${t('(اختياري)', '(optional)')}</i>` : ''}</span><input name="name" value="${esc(form.name)}" autocomplete="name" ${table ? '' : 'required'}></label>
        <label><span>${t('الموبايل', 'Mobile')}${table ? ` <i>${t('(للنقاط والعروض)', '(for points & offers)')}</i>` : ''}</span><input name="phone" value="${esc(form.phone)}" inputmode="tel" autocomplete="tel" dir="ltr" ${table ? '' : 'required'}></label>
      </div>
      ${!table ? `<label><span>${t('الإيميل', 'Email')} <i>${t('(لرسالة التأكيد)', '(for your confirmation)')}</i></span><input name="email" type="email" value="${esc(form.email)}" autocomplete="email" dir="ltr"></label>` : ''}
      <div class="zo-loyal" id="zoLoyal" hidden></div>
      ${web ? `<div class="zo-addr" ${form.type === 'delivery' ? '' : 'hidden'}>
          ${zones ? `<label><span>${t('منطقة التوصيل', 'Delivery area')}</span><select name="zone" required><option value="">${t('اختار منطقتك…', 'Choose your area…')}</option>${zones.map(z => `<option value="${esc(z.id)}" ${form.zone === z.id ? 'selected' : ''}>${esc(N(z, 'name'))} · ${fmt(z.fee)} ${CUR()} · ~${z.eta} ${t('د', 'min')}</option>`).join('')}</select></label>` : `<label><span>${t('المنطقة', 'Area')}</span><input name="area" value="${esc(form.area)}" placeholder="${t('الزمالك، جاردن سيتي…', 'Zamalek, Garden City…')}"></label>`}
          ${A && A.addresses && A.addresses.length ? `<div class="zo-saved">${A.addresses.map((a, i) => `<button type="button" data-addr="${i}">${esc(a.label || t('عنوان', 'Address'))}</button>`).join('')}</div>` : ''}
          <label><span>${t('العنوان بالتفصيل', 'Full address')}</span><textarea name="address" rows="2" placeholder="${t('الشارع، رقم العمارة، الدور، الشقة، علامة مميزة', 'Street, building, floor, flat, landmark')}">${esc(form.address)}</textarea></label></div>
        <div class="zo-row">
          <label><span>${t('ميعاد الطلب', 'When')}</span><select name="whenMode">${closed ? '' : `<option value="">${t('في أسرع وقت', 'As soon as possible')}</option>`}<option value="later" ${closed ? 'selected' : ''}>${t('حدد ميعاد', 'Schedule a time')}</option></select></label>
          <label class="zo-when" ${closed ? '' : 'hidden'}><span>${t('الساعة', 'Time')}</span><input name="when" type="time" value="${closed && br ? br.open : ''}"></label>
        </div>` : ''}
      ${pre ? `<div class="zo-row">
          <label><span>${t('امتى نجهّز الأكل؟', 'When should it be ready?')}</span><select name="whenMode"><option value="arrival">${t('على وصولي (ميعاد الحجز)', 'On my arrival (booking time)')}</option><option value="later">${t('ساعة محددة', 'A specific time')}</option></select></label>
          <label class="zo-when" hidden><span>${t('الساعة', 'Time')}</span><input name="when" type="time"></label></div>
        <label><span>${t('عدد الأشخاص', 'Guests')}</span><input name="guests" type="number" min="1" max="60" value="${esc(Z.opts.guests || 2)}"></label>` : ''}
      <div class="zo-allergy"><svg viewBox="0 0 24 24"><path d="M12 3l10 18H2zM12 10v5M12 18v.5"/></svg><div><b>${t('حساسية من أي أكل؟', 'Any food allergy?')}</b><span>${esc(lang() === 'en' ? cfg.allergyEn : cfg.allergyAr)}</span>
        <input name="allergy" value="${esc(form.allergy || '')}" maxlength="160" placeholder="${t('مثلاً: فول سوداني، جلوتين، سمسم، لاكتوز…', 'e.g. peanuts, gluten, sesame, lactose…')}"></div></div>
      <label><span>${t('ملاحظات على الطلب كله', 'Notes for the whole order')}</span><textarea name="notes" rows="2" maxlength="400" placeholder="${t('مناسبة، طريقة التغليف، الجرس، أي طلب خاص…', 'Occasion, packing, doorbell, any request…')}"></textarea></label>
      ${web ? `<fieldset class="zo-fs"><legend>${t('طريقة الدفع', 'Payment')}</legend><div class="zo-pays">${payOpts()}</div><div id="zoPayBox">${payBox()}</div></fieldset>` : ''}
      <div class="zo-coupon"><input name="coupon" placeholder="${t('كود خصم أو هدية', 'Promo or reward code')}" dir="ltr" autocapitalize="characters"><button type="button" class="zo-btn ghost sm" id="zoApply">${t('تطبيق', 'Apply')}</button></div>
      <p class="zo-cmsg" id="zoCmsg"></p>
      ${cfg.gift && cfg.gift.enabled && !table ? `<details class="zo-gift"><summary>🎁 ${t('معاك كارت هدية تيستي بايتس؟', 'Have a Tasty Bites gift card?')}</summary><div class="zo-coupon"><input name="gift" placeholder="GC-XXXX-XXXX" dir="ltr" autocapitalize="characters"><button type="button" class="zo-btn ghost sm" id="zoGift">${t('استخدم', 'Use')}</button></div><p class="zo-cmsg" id="zoGmsg"></p></details>` : ''}
      ${L.enabled && L.points.enabled ? `<label class="zo-check" id="zoPtsWrap" hidden><input type="checkbox" name="usePoints"> <span id="zoPtsL"></span></label>` : ''}
      <input name="website" tabindex="-1" autocomplete="off" class="zo-hp" aria-hidden="true">
      <p class="zo-err" id="zoErr" role="alert"></p>
    </form>`;
    foot.innerHTML = `<div class="zo-bill" id="zoBill"></div><button class="zo-btn" type="button" id="zoPlace">${t('تأكيد الطلب', 'Place order')}</button>`;
    const f = $('#zoForm');
    $$('[data-type]', f).forEach(b => b.addEventListener('click', () => {
      const b0 = Z.data.branches.find(x => x.id === form.branch);
      if (b.dataset.type === 'delivery' && b0 && !b0.delivery) { const alt = Z.data.branches.find(x => x.online && x.delivery); if (alt) form.branch = alt.id; else return toast(t('مفيش فرع بيوصّل حاليًا', 'No branch is delivering right now')); }
      form.type = b.dataset.type; saveForm(); renderDetails(body, foot);
    }));
    $$('input[name=zoBranch]', f).forEach(r => r.addEventListener('change', () => {
      form.branch = r.value; const b0 = Z.data.branches.find(x => x.id === r.value);
      if (form.type === 'delivery' && b0 && !b0.delivery) form.type = 'pickup';
      form.zone = ''; saveForm(); renderDetails(body, foot);
    }));
    $$('input[name=zoPay]', f).forEach(r => r.addEventListener('change', () => { form.payment = r.value; saveForm(); $$('.zo-pay', f).forEach(l => l.classList.toggle('on', l.contains(r))); $('#zoPayBox').innerHTML = payBox(); bindPayBox(); }));
    const bindPayBox = () => {
      const c = $('[data-copy]', f); if (c) c.onclick = () => { (navigator.clipboard ? navigator.clipboard.writeText(c.dataset.copy) : Promise.reject()).then(() => toast(t('اتنسخ', 'Copied'), true)).catch(() => {}); };
      const up = $('.zo-upload input', f); if (up) up.onchange = async () => { const file = up.files[0]; if (!file) return; const lab = up.closest('.zo-upload'); lab.querySelector('span').textContent = t('جاري الرفع…', 'Uploading…');
        try { receipt = { token: await upload(file), name: file.name }; lab.classList.add('done'); lab.querySelector('span').textContent = '✔ ' + file.name; } catch (e) { lab.querySelector('span').textContent = e.message; } };
    };
    bindPayBox();
    const wm = f.whenMode; if (wm) wm.addEventListener('change', () => { $('.zo-when', f).hidden = wm.value !== 'later'; });
    ['name', 'phone', 'email', 'address', 'area', 'allergy'].forEach(n => f[n] && f[n].addEventListener('input', () => { form[n] = f[n].value; saveForm(); if (n === 'phone') quoteSoon(); }));
    if (f.zone) f.zone.addEventListener('change', () => { form.zone = f.zone.value; saveForm(); quote(); });
    $$('[data-addr]', f).forEach(b => b.addEventListener('click', () => { const a = A.addresses[+b.dataset.addr]; f.address.value = form.address = a.text; if (a.zone && f.zone) { f.zone.value = form.zone = a.zone; } saveForm(); quote(); }));
    const ao = $('[data-acc-open]', f); if (ao) ao.addEventListener('click', () => window.ZAcc && ZAcc.open('login'));
    $('#zoApply').addEventListener('click', () => quote(true));
    f.coupon.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); quote(true); } });
    const gb = $('#zoGift'); if (gb) gb.addEventListener('click', () => quote(true));
    if (f.usePoints) f.usePoints.addEventListener('change', () => quote());
    $('#zoPlace').addEventListener('click', place);
    quote();
  }

  function payload(){
    const f = $('#zoForm'); const v = n => f && f[n] ? f[n].value.trim() : '';
    const p = { items: Z.cart.map(l => ({ id: l.id, qty: l.qty, v: l.v, note: l.note, add: l.add || [], ch: l.ch || '' })), phone: v('phone'), coupon: v('coupon').toUpperCase(), gift: v('gift').toUpperCase(), usePoints: !!(f && f.usePoints && f.usePoints.checked) };
    if (Z.mode === 'web') Object.assign(p, { branch: form.branch, type: form.type, zone: form.type === 'delivery' ? (v('zone') || '') : '' });
    if (Z.mode === 'table') p.tableCode = Z.opts.tableCode;
    if (Z.mode === 'preorder') p.resKey = Z.opts.resKey;
    return p;
  }
  function quoteSoon(){ clearTimeout(quoteTimer); quoteTimer = setTimeout(() => quote(), 450); }
  async function quote(){
    const bill = $('#zoBill'); if (!bill) return;
    try {
      const q = lastQuote = await api('quote', payload());
      const row = (l, v, cls = '') => `<div class="zo-b ${cls}"><span>${l}</span><b>${v}</b></div>`;
      bill.innerHTML = row(t('المجموع', 'Subtotal'), fmt(q.subtotal) + ' ' + CUR())
        + q.discounts.map(d => row(esc(lang() === 'en' ? d.labelEn : d.labelAr), '− ' + fmt(d.amount) + ' ' + CUR(), 'disc')).join('')
        + (q.service ? row(`${t('خدمة', 'Service')} ${q.servicePct}%`, fmt(q.service) + ' ' + CUR()) : '')
        + (q.vat ? row(`${t('ضريبة', 'VAT')} ${q.vatPct}%`, fmt(q.vat) + ' ' + CUR()) : '')
        + (q.delivery ? row(t('توصيل', 'Delivery'), fmt(q.delivery) + ' ' + CUR()) : '')
        + row(t('الإجمالي', 'Total'), fmt(q.total) + ' ' + CUR(), 'tot')
        + (q.giftUsed ? row(`🎁 ${t('كارت الهدية', 'Gift card')}`, '− ' + fmt(q.giftUsed) + ' ' + CUR(), 'disc') + row(t('المطلوب منك', 'You pay'), fmt(q.due) + ' ' + CUR(), 'tot') : '');
      const f = $('#zoForm');
      const cm = $('#zoCmsg'); if (cm) { const code = f.coupon.value.trim(); cm.textContent = code ? q.couponMsg : ''; cm.className = 'zo-cmsg ' + (q.couponOk ? 'ok' : (code ? 'bad' : '')); }
      const gm = $('#zoGmsg'); if (gm && f.gift) { const g = f.gift.value.trim(); gm.textContent = g ? (q.giftUsed ? t(`اتخصم ${fmt(q.giftUsed)} ${CUR()} من الكارت`, `${fmt(q.giftUsed)} ${CUR()} from the card`) : q.giftMsg) : ''; gm.className = 'zo-cmsg ' + (q.giftUsed ? 'ok' : (g ? 'bad' : '')); }
      paintLoyal(q.loyalty);
      const err = $('#zoErr');
      if (q.unavailable && q.unavailable.length) err.textContent = t('غير متاح في الفرع ده الآن: ', 'Not available at this branch now: ') + q.unavailable.join('، ');
      else if (q.zone && q.subtotal < q.zone.min) err.textContent = t(`أقل طلب للمنطقة دي ${fmt(q.zone.min)} ${CUR()}`, `Minimum order for this area is ${fmt(q.zone.min)} ${CUR()}`);
      else if (err.dataset.kind !== 'submit') err.textContent = '';
    } catch (e) { bill.innerHTML = `<div class="zo-b"><span>${t('المجموع', 'Subtotal')}</span><b>${fmt(cartSub())} ${CUR()}</b></div>`; }
  }
  function paintLoyal(L){
    const box = $('#zoLoyal'); if (!box) return;
    const cfg = Z.data.loyalty;
    if (!cfg.enabled || !L) { box.hidden = true; const w = $('#zoPtsWrap'); if (w) w.hidden = true; return; }
    box.hidden = false;
    const wv = cfg.welcome.type === 'fixed' ? fmt(cfg.welcome.value) + ' ' + CUR() : cfg.welcome.value + '%';
    let h = '';
    if (L.isNew) h = `<b>${t('أهلاً بيك في تيستي بايتس 🤍', 'Welcome to Tasty Bites')}</b><span>${t(`أول طلب ليك؟ بعد ما يوصلك هتاخد هدية خصم ${wv} على طلبك الجاي، وكل طلب بيكسبك نقاط.`, `First order? Once it is completed you get ${wv} off your next order, and every order earns points.`)}</span>`;
    else h = `<b>${t('أهلاً بعودتك', 'Welcome back')} ${L.tier ? `<em class="tier ${esc(L.tier.id)}">${esc(N(L.tier, 'name'))}</em>` : ''}</b><span>${t('رصيدك', 'Balance')}: ${fmt(L.points)} ${t('نقطة', 'pts')}${L.tier && L.tier.pct ? ` · ${t('خصم عضويتك', 'Member discount')} ${L.tier.pct}% ${t('مطبّق تلقائيًا', 'applied automatically')}` : ''}</span>`;
    if (L.rewards && L.rewards.length) h += `<div class="zo-gifts">${L.rewards.map(r => `<button type="button" data-gift="${esc(r.code)}">🎁 ${esc(r.code)} · ${r.type === 'fixed' ? fmt(r.value) + ' ' + CUR() : r.value + '%'}</button>`).join('')}</div>`;
    box.innerHTML = h;
    $$('[data-gift]', box).forEach(b => b.addEventListener('click', () => { $('#zoForm').coupon.value = b.dataset.gift; quote(); }));
    const w = $('#zoPtsWrap');
    if (w) { w.hidden = !(L.redeemable > 0); $('#zoPtsL').textContent = t(`استخدم نقاطك (${fmt(L.points)} نقطة = خصم حتى ${fmt(L.redeemable)} ج.م)`, `Use my points (${fmt(L.points)} pts = up to ${fmt(L.redeemable)} ${CUR()} off)`); }
  }

  async function place(){
    if (busy) return;
    const f = $('#zoForm'), err = $('#zoErr'); err.dataset.kind = 'submit';
    const v = n => f[n] ? f[n].value.trim() : '';
    let bad = [];
    if (Z.mode !== 'table') { if (!v('name')) bad.push('name'); if (v('phone').replace(/\D/g, '').length < 10) bad.push('phone'); }
    if (Z.mode === 'web' && form.type === 'delivery') { if (v('address').length < 6) bad.push('address'); if (f.zone && !v('zone')) bad.push('zone'); }
    if (v('email') && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v('email'))) bad.push('email');
    if (f.whenMode && f.whenMode.value === 'later' && !v('when')) bad.push('when');
    $$('.err', f).forEach(x => x.classList.remove('err')); bad.forEach(n => f[n] && f[n].classList.add('err'));
    if (bad.length) { err.textContent = t('من فضلك كمّل البيانات المطلوبة', 'Please complete the highlighted fields'); f[bad[0]] && f[bad[0]].focus(); return; }
    const P = Z.data.config.pay || {};
    if (Z.mode === 'web' && ['instapay', 'vodafone'].includes(form.payment) && !receipt.token && P.receiptRequired !== false) {
      err.textContent = t('ارفع صورة التحويل الأول، أو اختار الدفع عند الاستلام', 'Upload the transfer screenshot first, or choose pay on delivery'); const u = $('.zo-upload', f); if (u) u.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
    const p = Object.assign(payload(), { name: v('name'), email: v('email'), address: v('address'), area: f.zone && f.zone.value ? f.zone.options[f.zone.selectedIndex].text.split(' · ')[0] : v('area'), notes: v('notes'), allergy: v('allergy'), website: v('website'),
      payment: Z.mode === 'web' ? form.payment : 'cash', receipt: receipt.token, when: f.whenMode && f.whenMode.value === 'later' ? v('when') : (f.whenMode ? f.whenMode.value : ''), guests: f.guests ? +f.guests.value : undefined });
    busy = true; const btn = $('#zoPlace'); btn.disabled = true; btn.textContent = t('جاري الإرسال…', 'Sending…'); err.textContent = '';
    try {
      const r = await api('order', p);
      if (!r.ok) { if (r.closed && f.whenMode) { f.whenMode.value = 'later'; $('.zo-when', f).hidden = false; } throw new Error(r.msg || t('حصلت مشكلة، جرّب تاني', 'Something went wrong')); }
      Z.cart = []; saveCart(); saveForm(); step = 'done'; receipt = { token: '', name: '' };
      const hist = JSON.parse(store.get('tb-orders') || '[]'); hist.unshift({ no: r.no, track: r.track, at: Date.now() }); store.set('tb-orders', JSON.stringify(hist.slice(0, 10)));
      done(r);
      document.dispatchEvent(new CustomEvent('tb:ordered', { detail: r }));
    } catch (e) { err.textContent = e.message; }
    busy = false; if (btn.isConnected) { btn.disabled = false; btn.textContent = t('تأكيد الطلب', 'Place order'); }
  }
  function done(r){
    render();
    const body = $('.zo-body'), foot = $('.zo-foot');
    const cfg = Z.data.loyalty, wv = cfg.welcome.type === 'fixed' ? fmt(cfg.welcome.value) + ' ' + CUR() : cfg.welcome.value + '%';
    body.innerHTML = `<div class="zo-done"><div class="zo-done-ring"><svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="24"/><path d="M15 27l7 7 15-16"/></svg></div>
      <h4>${t('شكرًا ليك! طلبك وصلنا', 'Thank you! Your order is in')}</h4>
      <p class="zo-done-no">${t('رقم الطلب', 'Order no.')} <b>#${esc(r.no)}</b></p>
      <p>${Z.mode === 'table' ? t('المطبخ استلم طلبك وهيوصل لترابيزتك.', 'The kitchen has your order, it will come to your table.')
        : Z.mode === 'preorder' ? t('هنجهّز طلبك على ميعاد حجزك. وصلتك رسالة بالتفاصيل.', 'We will have it ready for your booking. A confirmation is on its way.')
        : r.when ? t(`هنجهّز طلبك على الساعة ${r.when}. هيوصلك تأكيد، وتقدر تتابع حالة الطلب لحظة بلحظة.`, `We'll have it ready for ${r.when}. A confirmation is on its way and you can follow every step live.`)
        : t(`الوقت المتوقع حوالي ${r.eta} دقيقة. هيوصلك تأكيد، وتقدر تتابع حالة الطلب لحظة بلحظة.`, `Estimated time about ${r.eta} minutes. A confirmation is on its way and you can follow every step live.`)}</p>
      ${r.payStatus === 'review' ? `<div class="zo-info">${t('استلمنا صورة التحويل، والفرع هيأكدها خلال دقايق.', 'We received your transfer screenshot; the branch will confirm it in minutes.')}</div>` : ''}
      ${cfg.enabled && cfg.welcome.enabled ? `<div class="zo-done-gift">🎁 ${t(`أول طلب ليك؟ بعد ما يتم هتوصلك هدية خصم ${wv} على طلبك الجاي.`, `First order? Once completed, a ${wv} gift for your next order is yours.`)}</div>` : ''}
      ${!acc() && Z.mode === 'web' ? `<button type="button" class="zo-acc-cta" data-acc-open>${t('اعمل حساب في ثانية: تتابع طلباتك، تعيد الطلب بضغطة، وتجمع نقاط', 'Create an account in a second: track orders, reorder in one tap and collect points')}</button>` : ''}
    </div>`;
    const ao = $('[data-acc-open]', body); if (ao) ao.addEventListener('click', () => window.ZAcc && ZAcc.open('register'));
    foot.innerHTML = `<a class="zo-btn" href="track.php?k=${esc(r.track)}">${t('تابع طلبك', 'Track your order')}</a>${r.wa ? `<a class="zo-btn ghost" href="${esc(r.wa)}" target="_blank" rel="noopener">${t('ابعت رقم الطلب على واتساب', 'Send it on WhatsApp')}</a>` : ''}`;
  }

  /* reorder from history (account page) */
  Z.reorder = items => {
    let n = 0;
    (items || []).forEach(l => { if (itemsById[l.id] && !itemsById[l.id].off) { Z.cart.push({ id: l.id, v: l.v || 1, qty: l.qty || 1, add: l.add || [], ch: l.ch || '', note: l.note || '' }); n++; } });
    const merged = []; Z.cart.forEach(l => { const ex = merged.find(x => lineKey(x) === lineKey(l)); if (ex) ex.qty += l.qty; else merged.push(l); }); Z.cart = merged;
    saveCart(); if (n) Z.open('cart'); else toast(t('الأصناف دي مش متاحة دلوقتي', 'These dishes are not available right now'));
  };

  /* ---------------- init ---------------- */
  Z.init = (opts = {}) => {
    Z.opts = opts; Z.mode = opts.mode || 'web';
    return (Z.ready || Z.load(opts.branch ? '&branch=' + encodeURIComponent(opts.branch) : '')).then(() => {
      shell(); loadCart(); paintFab();
      if (Z.mode === 'web' && Z.data.config.orders === false) $('#zoFab').hidden = true;
      document.addEventListener('tb:lang', () => { paintFab(); if ($('#zoDrawer.open')) render(); });
    });
  };
})();
