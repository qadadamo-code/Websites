/* Zaza Cuisine – ordering engine: cart, checkout (branch, delivery/pickup), loyalty, live quote from the server.
   Used on the home page (drawer), the table QR page (mode "table") and the reservation pre-order page (mode "preorder"). */
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const store = { get(k){ try{ return localStorage.getItem(k) }catch(e){ return null } }, set(k, v){ try{ localStorage.setItem(k, v) }catch(e){} } };
  const API = (document.querySelector('meta[name="zz-api"]') || {}).content || 'api/site.php';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  const fmt = n => Math.round(+n || 0).toLocaleString('en-US');
  const lang = () => document.documentElement.lang === 'en' ? 'en' : 'ar';
  const t = (ar, en) => lang() === 'en' ? en : ar;
  const N = (o, f) => o ? (lang() === 'en' ? (o[f + 'En'] || o[f + 'Ar']) : (o[f + 'Ar'] || o[f + 'En'])) || '' : '';

  async function api(a, body, q = '') {
    const opt = body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ lang: lang() }, body)) } : {};
    const r = await fetch(`${API}?a=${a}${q}`, Object.assign({ cache: 'no-store' }, opt));
    let j = null; try { j = await r.json(); } catch (e) {}
    if (!j) throw new Error(t('تعذّر الاتصال، جرّب تاني', 'Connection problem, please try again'));
    return j;
  }

  const Z = window.ZOrder = { data: null, ready: null, mode: 'web', cart: [], opts: {} };
  let itemsById = {}, quoteTimer = 0, lastQuote = null, step = 'cart', busy = false;
  const ck = () => Z.mode === 'table' ? 'zaza-cart-t-' + Z.opts.tableCode : Z.mode === 'preorder' ? 'zaza-cart-p-' + Z.opts.resKey : 'zaza-cart';
  const form = JSON.parse(store.get('zaza-checkout') || '{}');
  const saveForm = () => store.set('zaza-checkout', JSON.stringify({ name: form.name || '', phone: form.phone || '', email: form.email || '', address: form.address || '', area: form.area || '', branch: form.branch || '', type: form.type || '' }));

  Z.load = (q = '') => (Z.ready = api('boot', null, q).then(j => {
    Z.data = j; itemsById = {};
    j.menu.forEach(c => c.items.forEach(it => { it.cat = c.id; itemsById[it.id] = it; }));
    document.dispatchEvent(new CustomEvent('zaza:data', { detail: j }));
    return j;
  }));
  Z.item = id => itemsById[id];

  /* ---------------- cart ---------------- */
  function loadCart(){ try { Z.cart = (JSON.parse(store.get(ck()) || '[]') || []).filter(l => itemsById[l.id]); } catch (e) { Z.cart = []; } }
  function saveCart(){ store.set(ck(), JSON.stringify(Z.cart)); paintFab(); }
  const lineKey = (id, v) => id + ':' + (v || 1);
  const linePrice = l => { const it = itemsById[l.id]; return it ? (l.v === 2 && it.price2 ? it.price2 : it.price) : 0; };
  const cartCount = () => Z.cart.reduce((a, l) => a + l.qty, 0);
  const cartSub = () => Z.cart.reduce((a, l) => a + linePrice(l) * l.qty, 0);
  Z.add = (id, v = 1, btn) => {
    const it = itemsById[id]; if (!it) return;
    if (it.off) { toast(t('الصنف ده خلص النهارده', 'Sold out today')); return; }
    const k = lineKey(id, v), l = Z.cart.find(x => lineKey(x.id, x.v) === k);
    if (l) l.qty = Math.min(50, l.qty + 1); else Z.cart.push({ id, v, qty: 1, note: '' });
    saveCart(); bump();
    toast(`${t('اتضاف', 'Added')}: ${N(it, 'name')}`, true);
    if (btn) { btn.classList.add('added'); setTimeout(() => btn.classList.remove('added'), 900); }
    if ($('#zoDrawer.open')) render();
  };
  Z.qty = id => Z.cart.filter(l => l.id === id).reduce((a, l) => a + l.qty, 0);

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
    $('.zo-back', d).addEventListener('click', () => { step = step === 'details' ? 'cart' : 'cart'; render(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && d.classList.contains('open')) Z.close(); });
    const tw = document.createElement('div'); tw.className = 'zo-toast'; tw.id = 'zoToast'; document.body.appendChild(tw);
  }
  function paintFab(){
    const f = $('#zoFab'); if (!f) return;
    const n = cartCount();
    $('.zo-fab-n', f).textContent = n;
    $('.zo-fab-l', f).textContent = n ? `${t('السلة', 'Cart')} · ${fmt(cartSub())} EGP` : (Z.mode === 'web' ? t('اطلب أونلاين', 'Order online') : t('طلبك', 'Your order'));
    f.classList.toggle('has', n > 0);
  }
  function bump(){ const f = $('#zoFab'); if (!f) return; f.classList.remove('bump'); void f.offsetWidth; f.classList.add('bump'); }
  let toastT; function toast(msg, ok){ const el = $('#zoToast'); if (!el) return; el.textContent = msg; el.className = 'zo-toast on' + (ok ? ' ok' : ''); clearTimeout(toastT); toastT = setTimeout(() => el.className = 'zo-toast', 2200); }
  Z.toast = toast;
  Z.open = (s) => { shell(); if (s) step = s; else if (step === 'done') step = 'cart'; $('#zoDrawer').classList.add('open'); $('#zoDrawer').setAttribute('aria-hidden', 'false'); document.documentElement.classList.add('zo-lock'); render(); };
  Z.close = () => { $('#zoDrawer').classList.remove('open'); $('#zoDrawer').setAttribute('aria-hidden', 'true'); document.documentElement.classList.remove('zo-lock'); if (step === 'done') step = 'cart'; };

  /* ---------------- render ---------------- */
  function render(){
    const d = $('#zoDrawer'); if (!d) return;
    const body = $('.zo-body', d), foot = $('.zo-foot', d);
    $('.zo-back', d).style.visibility = step === 'details' ? 'visible' : 'hidden';
    const titles = { cart: Z.mode === 'table' ? t('طلبك على الترابيزة', 'Your table order') : Z.mode === 'preorder' ? t('طلبك المسبق', 'Your pre-order') : t('سلة الطلب', 'Your order'),
      details: Z.mode === 'web' ? t('بيانات الطلب', 'Checkout') : t('تأكيد الطلب', 'Confirm'), done: t('تم إرسال الطلب', 'Order placed') };
    $('.zo-title', d).textContent = titles[step];
    $('.zo-steps', d).innerHTML = step === 'done' ? '' : `<i class="${step === 'cart' ? 'on' : 'ok'}"></i><i class="${step === 'details' ? 'on' : ''}"></i><i></i>`;
    if (step === 'done') return;
    if (!Z.cart.length) {
      body.innerHTML = `<div class="zo-empty"><svg viewBox="0 0 24 24"><path d="M5 7h14l-1.3 11.1a2 2 0 0 1-2 1.9H8.3a2 2 0 0 1-2-1.9z"/><path d="M9 7V6a3 3 0 0 1 6 0v1"/></svg><p>${t('السلة لسه فاضية', 'Your cart is empty')}</p><span>${t('اختار من المنيو واضغط + على أي طبق', 'Pick from the menu and tap + on any dish')}</span></div>${recoHTML()}`;
      foot.innerHTML = `<button class="zo-btn ghost" type="button" data-close>${t('تصفّح المنيو', 'Browse the menu')}</button>`;
      bindReco(body); return;
    }
    step === 'cart' ? renderCart(body, foot) : renderDetails(body, foot);
  }
  function recoHTML(){
    const ids = (Z.data && Z.data.config.recommend || []).filter(id => itemsById[id] && !itemsById[id].off && !Z.cart.some(l => l.id === id)).slice(0, 4);
    if (!ids.length) return '';
    return `<div class="zo-reco"><h4>${t('ترشيحات الشيف', "Chef's recommendations")}</h4>${ids.map(id => { const it = itemsById[id];
      return `<button type="button" class="zo-reco-i" data-add="${esc(id)}">${it.image ? `<img src="${esc(it.image)}" alt="" loading="lazy">` : '<span class="ph"></span>'}<span><b>${esc(N(it, 'name'))}</b><small>${fmt(it.price)} EGP</small></span><i>+</i></button>`; }).join('')}</div>`;
  }
  function bindReco(root){ $$('[data-add]', root).forEach(b => b.addEventListener('click', () => { Z.add(b.dataset.add, 1); render(); })); }

  function renderCart(body, foot){
    body.innerHTML = `<ul class="zo-lines">${Z.cart.map((l, i) => { const it = itemsById[l.id];
      const vl = it.price2 ? `<em>${esc(l.v === 2 ? N(it, 'l2') : N(it, 'l1'))}</em>` : '';
      return `<li class="zo-line${it.off ? ' off' : ''}" data-i="${i}">
        <div class="zo-line-th">${it.image ? `<img src="${esc(it.image)}" alt="" loading="lazy">` : '<span class="ph"></span>'}</div>
        <div class="zo-line-b"><b>${esc(N(it, 'name'))} ${vl}</b><small>${fmt(linePrice(l))} EGP${it.off ? ' · ' + t('غير متاح الآن', 'unavailable now') : ''}</small>
          <input class="zo-note" maxlength="120" value="${esc(l.note)}" placeholder="${t('ملاحظة للمطبخ (اختياري)', 'Note for the kitchen (optional)')}"></div>
        <div class="zo-qty"><button type="button" data-q="1" aria-label="+">+</button><output>${l.qty}</output><button type="button" data-q="-1" aria-label="-">−</button></div>
      </li>`; }).join('')}</ul>${recoHTML()}`;
    $$('.zo-line', body).forEach(li => {
      const i = +li.dataset.i;
      $$('[data-q]', li).forEach(b => b.addEventListener('click', () => { const l = Z.cart[i]; l.qty += +b.dataset.q; if (l.qty <= 0) Z.cart.splice(i, 1); saveCart(); render(); }));
      $('.zo-note', li).addEventListener('input', e => { Z.cart[i].note = e.target.value; saveCart(); });
    });
    bindReco(body);
    foot.innerHTML = `<div class="zo-sum"><span>${t('المجموع', 'Subtotal')}</span><b>${fmt(cartSub())} EGP</b></div><button class="zo-btn" type="button" id="zoNext">${t('كمّل الطلب', 'Continue')}</button>`;
    $('#zoNext').addEventListener('click', () => { step = 'details'; render(); $('.zo-body').scrollTop = 0; });
  }

  function branchOpts(){
    const bs = Z.data.branches.filter(b => b.online);
    return bs.map(b => `<label class="zo-br${form.branch === b.id ? ' on' : ''}${b.busy ? ' busy' : ''}"><input type="radio" name="zoBranch" value="${esc(b.id)}" ${form.branch === b.id ? 'checked' : ''}>
      <b>${esc(N(b, 'name'))}</b><small>${esc(N(b, 'city'))} · ${b.delivery ? t('توصيل واستلام', 'Delivery & pickup') : t('استلام فقط', 'Pickup only')}</small>
      <small class="zo-br-eta">${t('التجهيز', 'Ready in')} ~${b.prepMin} ${t('دقيقة', 'min')}${b.delivery ? ` · ${t('توصيل', 'Delivery')} ${fmt(b.deliveryFee)} EGP` : ''}</small></label>`).join('');
  }

  function renderDetails(body, foot){
    const web = Z.mode === 'web', table = Z.mode === 'table', pre = Z.mode === 'preorder';
    if (web) {
      const bs = Z.data.branches.filter(b => b.online);
      if (!bs.some(b => b.id === form.branch)) form.branch = (bs[0] || {}).id || '';
      const br = bs.find(b => b.id === form.branch);
      if (!form.type || (form.type === 'delivery' && br && !br.delivery)) form.type = br && br.delivery ? 'delivery' : 'pickup';
    }
    const L = Z.data.loyalty;
    body.innerHTML = `<form class="zo-form" id="zoForm" novalidate autocomplete="on">
      ${web ? `<div class="zo-seg" role="radiogroup">
          <button type="button" data-type="delivery" class="${form.type === 'delivery' ? 'on' : ''}">${t('توصيل', 'Delivery')}</button>
          <button type="button" data-type="pickup" class="${form.type === 'pickup' ? 'on' : ''}">${t('استلام من الفرع', 'Pickup')}</button></div>
        <fieldset class="zo-fs"><legend>${t('اختار الفرع', 'Choose your branch')}</legend><div class="zo-brs">${branchOpts()}</div></fieldset>` : ''}
      ${table ? `<div class="zo-info">${t('الطلب هيوصل لترابيزة', 'This order goes to table')} <b>${esc(Z.opts.tableName || '')}</b> · ${esc(Z.opts.branchName || '')}</div>` : ''}
      ${pre ? `<div class="zo-info">${t('طلب مسبق لحجز', 'Pre-order for booking')} <b>${esc(Z.opts.resCode || '')}</b> · ${esc(Z.opts.resWhen || '')}</div>` : ''}
      <div class="zo-row">
        <label><span>${t('الاسم', 'Name')}${table ? ` <i>${t('(اختياري)', '(optional)')}</i>` : ''}</span><input name="name" value="${esc(form.name)}" autocomplete="name" ${table ? '' : 'required'}></label>
        <label><span>${t('الموبايل', 'Mobile')}${table ? ` <i>${t('(للنقاط والعروض)', '(for points & offers)')}</i>` : ''}</span><input name="phone" value="${esc(form.phone)}" inputmode="tel" autocomplete="tel" dir="ltr" ${table ? '' : 'required'}></label>
      </div>
      ${!table ? `<label><span>${t('الإيميل', 'Email')} <i>${t('(لرسالة التأكيد والفاتورة)', '(for confirmation & receipt)')}</i></span><input name="email" type="email" value="${esc(form.email)}" autocomplete="email" dir="ltr"></label>` : ''}
      <div class="zo-loyal" id="zoLoyal" hidden></div>
      ${web ? `<div class="zo-addr" ${form.type === 'delivery' ? '' : 'hidden'}>
          <label><span>${t('المنطقة', 'Area')}</span><input name="area" value="${esc(form.area)}" placeholder="${t('الزمالك، جاردن سيتي…', 'Zamalek, Garden City…')}"></label>
          <label><span>${t('العنوان بالتفصيل', 'Full address')}</span><textarea name="address" rows="2" placeholder="${t('الشارع، رقم العمارة، الدور، الشقة، علامة مميزة', 'Street, building, floor, flat, landmark')}">${esc(form.address)}</textarea></label></div>
        <div class="zo-row">
          <label><span>${t('ميعاد الطلب', 'When')}</span><select name="whenMode"><option value="">${t('في أسرع وقت', 'As soon as possible')}</option><option value="later">${t('ميعاد محدد النهارده', 'Schedule for today')}</option></select></label>
          <label class="zo-when" hidden><span>${t('الساعة', 'Time')}</span><input name="when" type="time"></label>
        </div>
        <label><span>${t('طريقة الدفع', 'Payment')}</span><select name="payment"><option value="cash">${t('كاش عند الاستلام', 'Cash on delivery / pickup')}</option><option value="card">${t('فيزا عند الاستلام', 'Card on delivery / pickup')}</option><option value="instapay">InstaPay</option></select></label>` : ''}
      ${pre ? `<div class="zo-row">
          <label><span>${t('امتى نجهّز الأكل؟', 'When should it be ready?')}</span><select name="whenMode"><option value="arrival">${t('على وصولي (ميعاد الحجز)', 'On my arrival (booking time)')}</option><option value="later">${t('ساعة محددة', 'A specific time')}</option></select></label>
          <label class="zo-when" hidden><span>${t('الساعة', 'Time')}</span><input name="when" type="time"></label></div>
        <label><span>${t('عدد الأشخاص', 'Guests')}</span><input name="guests" type="number" min="1" max="60" value="${esc(Z.opts.guests || 2)}"></label>` : ''}
      <label><span>${t('ملاحظات', 'Notes')} <i>${t('(حساسية، طلبات خاصة، مناسبة)', '(allergies, requests, occasion)')}</i></span><textarea name="notes" rows="2"></textarea></label>
      <div class="zo-coupon"><input name="coupon" placeholder="${t('كود خصم أو هدية', 'Promo or gift code')}" dir="ltr" autocapitalize="characters"><button type="button" class="zo-btn ghost sm" id="zoApply">${t('تطبيق', 'Apply')}</button></div>
      <p class="zo-cmsg" id="zoCmsg"></p>
      ${L.enabled && L.points.enabled ? `<label class="zo-check" id="zoPtsWrap" hidden><input type="checkbox" name="usePoints"> <span id="zoPtsL"></span></label>` : ''}
      <input name="website" tabindex="-1" autocomplete="off" class="zo-hp" aria-hidden="true">
      <p class="zo-err" id="zoErr" role="alert"></p>
    </form>`;
    foot.innerHTML = `<div class="zo-bill" id="zoBill"></div><button class="zo-btn" type="button" id="zoPlace">${t('تأكيد الطلب', 'Place order')}</button>`;
    const f = $('#zoForm');
    $$('[data-type]', f).forEach(b => b.addEventListener('click', () => {
      const br = Z.data.branches.find(x => x.id === form.branch);
      if (b.dataset.type === 'delivery' && br && !br.delivery) { const alt = Z.data.branches.find(x => x.online && x.delivery); if (alt) form.branch = alt.id; else return toast(t('مفيش فرع بيوصّل حاليًا', 'No branch is delivering right now')); }
      form.type = b.dataset.type; saveForm(); renderDetails(body, foot);
    }));
    $$('input[name=zoBranch]', f).forEach(r => r.addEventListener('change', () => {
      form.branch = r.value; const br = Z.data.branches.find(x => x.id === r.value);
      if (form.type === 'delivery' && br && !br.delivery) form.type = 'pickup';
      saveForm(); renderDetails(body, foot);
    }));
    const wm = f.whenMode; if (wm) wm.addEventListener('change', () => { $('.zo-when', f).hidden = wm.value !== 'later'; });
    ['name', 'phone', 'email', 'address', 'area'].forEach(n => f[n] && f[n].addEventListener('input', () => { form[n] = f[n].value; saveForm(); if (n === 'phone') quoteSoon(); }));
    $('#zoApply').addEventListener('click', () => quote(true));
    f.coupon.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); quote(true); } });
    if (f.usePoints) f.usePoints.addEventListener('change', () => quote());
    $('#zoPlace').addEventListener('click', place);
    quote();
  }

  function payload(){
    const f = $('#zoForm'); const v = n => f && f[n] ? f[n].value.trim() : '';
    const p = { items: Z.cart.map(l => ({ id: l.id, qty: l.qty, v: l.v, note: l.note })), phone: v('phone'), coupon: v('coupon').toUpperCase(), usePoints: !!(f && f.usePoints && f.usePoints.checked) };
    if (Z.mode === 'web') Object.assign(p, { branch: form.branch, type: form.type });
    if (Z.mode === 'table') p.tableCode = Z.opts.tableCode;
    if (Z.mode === 'preorder') p.resKey = Z.opts.resKey;
    return p;
  }
  function quoteSoon(){ clearTimeout(quoteTimer); quoteTimer = setTimeout(() => quote(), 450); }
  async function quote(showCoupon){
    const bill = $('#zoBill'); if (!bill) return;
    try {
      const q = lastQuote = await api('quote', payload());
      const row = (l, v, cls = '') => `<div class="zo-b ${cls}"><span>${l}</span><b>${v}</b></div>`;
      bill.innerHTML = row(t('المجموع', 'Subtotal'), fmt(q.subtotal) + ' EGP')
        + q.discounts.map(d => row(esc(lang() === 'en' ? d.labelEn : d.labelAr), '− ' + fmt(d.amount) + ' EGP', 'disc')).join('')
        + (q.service ? row(`${t('خدمة', 'Service')} ${q.servicePct}%`, fmt(q.service) + ' EGP') : '')
        + (q.vat ? row(`${t('ضريبة', 'VAT')} ${q.vatPct}%`, fmt(q.vat) + ' EGP') : '')
        + (q.delivery ? row(t('توصيل', 'Delivery'), fmt(q.delivery) + ' EGP') : '')
        + row(t('الإجمالي', 'Total'), fmt(q.total) + ' EGP', 'tot');
      const cm = $('#zoCmsg');
      if (cm) { const code = $('#zoForm').coupon.value.trim(); cm.textContent = code ? q.couponMsg : ''; cm.className = 'zo-cmsg ' + (q.couponOk ? 'ok' : (code ? 'bad' : '')); }
      paintLoyal(q.loyalty);
      if (q.unavailable && q.unavailable.length) $('#zoErr').textContent = t('غير متاح في الفرع ده الآن: ', 'Not available at this branch now: ') + q.unavailable.join('، ');
      else if ($('#zoErr').dataset.kind !== 'submit') $('#zoErr').textContent = '';
    } catch (e) { bill.innerHTML = `<div class="zo-b"><span>${t('المجموع', 'Subtotal')}</span><b>${fmt(cartSub())} EGP</b></div>`; }
  }
  function paintLoyal(L){
    const box = $('#zoLoyal'); if (!box) return;
    const cfg = Z.data.loyalty;
    if (!cfg.enabled || !L) { box.hidden = true; const w = $('#zoPtsWrap'); if (w) w.hidden = true; return; }
    box.hidden = false;
    const wv = cfg.welcome.type === 'fixed' ? fmt(cfg.welcome.value) + ' EGP' : cfg.welcome.value + '%';
    let h = '';
    if (L.isNew) h = `<b>${t('أهلاً بيك في Zaza 🤍', 'Welcome to Zaza')}</b><span>${t(`أول طلب ليك؟ بعد ما يوصلك هتاخد هدية خصم ${wv} على طلبك الجاي، وكل طلب بيكسبك نقاط.`, `First order? Once it is completed you get ${wv} off your next order, and every order earns points.`)}</span>`;
    else h = `<b>${t('أهلاً بعودتك', 'Welcome back')}${L.name ? ' ' + esc(L.name) : ''} ${L.tier ? `<em class="tier ${esc(L.tier.id)}">${esc(N(L.tier, 'name'))}</em>` : ''}</b><span>${t('رصيدك', 'Balance')}: ${fmt(L.points)} ${t('نقطة', 'pts')}${L.tier && L.tier.pct ? ` · ${t('خصم عضويتك', 'Member discount')} ${L.tier.pct}% ${t('مطبّق تلقائيًا', 'applied automatically')}` : ''}</span>`;
    if (L.rewards && L.rewards.length) h += `<div class="zo-gifts">${L.rewards.map(r => `<button type="button" data-gift="${esc(r.code)}">🎁 ${esc(r.code)} · ${r.type === 'fixed' ? fmt(r.value) + ' EGP' : r.value + '%'}</button>`).join('')}</div>`;
    box.innerHTML = h;
    $$('[data-gift]', box).forEach(b => b.addEventListener('click', () => { $('#zoForm').coupon.value = b.dataset.gift; quote(true); }));
    const w = $('#zoPtsWrap');
    if (w) { w.hidden = !(L.redeemable > 0); $('#zoPtsL').textContent = t(`استخدم نقاطك (${fmt(L.points)} نقطة = خصم حتى ${fmt(L.redeemable)} EGP)`, `Use my points (${fmt(L.points)} pts = up to ${fmt(L.redeemable)} EGP off)`); }
  }

  async function place(){
    if (busy) return;
    const f = $('#zoForm'), err = $('#zoErr'); err.dataset.kind = 'submit';
    const v = n => f[n] ? f[n].value.trim() : '';
    let bad = [];
    if (Z.mode !== 'table') { if (!v('name')) bad.push('name'); if (v('phone').replace(/\D/g, '').length < 10) bad.push('phone'); }
    if (Z.mode === 'web' && form.type === 'delivery' && v('address').length < 6) bad.push('address');
    if (v('email') && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v('email'))) bad.push('email');
    if (f.whenMode && f.whenMode.value === 'later' && !v('when')) bad.push('when');
    $$('.err', f).forEach(x => x.classList.remove('err')); bad.forEach(n => f[n] && f[n].classList.add('err'));
    if (bad.length) { err.textContent = t('من فضلك كمّل البيانات المطلوبة', 'Please complete the highlighted fields'); f[bad[0]] && f[bad[0]].focus(); return; }
    const p = Object.assign(payload(), { name: v('name'), email: v('email'), address: v('address'), area: v('area'), notes: v('notes'), website: v('website'),
      payment: v('payment') || 'cash', when: f.whenMode && f.whenMode.value === 'later' ? v('when') : (f.whenMode ? f.whenMode.value : ''), guests: f.guests ? +f.guests.value : undefined });
    busy = true; const btn = $('#zoPlace'); btn.disabled = true; btn.textContent = t('جاري الإرسال…', 'Sending…'); err.textContent = '';
    try {
      const r = await api('order', p);
      if (!r.ok) throw new Error(r.msg || t('حصلت مشكلة، جرّب تاني', 'Something went wrong'));
      Z.cart = []; saveCart(); saveForm(); step = 'done';
      const hist = JSON.parse(store.get('zaza-orders') || '[]'); hist.unshift({ no: r.no, track: r.track, at: Date.now() }); store.set('zaza-orders', JSON.stringify(hist.slice(0, 10)));
      done(r);
      document.dispatchEvent(new CustomEvent('zaza:ordered', { detail: r }));
    } catch (e) { err.textContent = e.message; }
    busy = false; if (btn.isConnected) { btn.disabled = false; btn.textContent = t('تأكيد الطلب', 'Place order'); }
  }
  function done(r){
    render();
    const body = $('.zo-body'), foot = $('.zo-foot');
    const cfg = Z.data.loyalty, wv = cfg.welcome.type === 'fixed' ? fmt(cfg.welcome.value) + ' EGP' : cfg.welcome.value + '%';
    body.innerHTML = `<div class="zo-done"><div class="zo-done-ring"><svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="24"/><path d="M15 27l7 7 15-16"/></svg></div>
      <h4>${t('شكرًا ليك! طلبك وصلنا', 'Thank you! Your order is in')}</h4>
      <p class="zo-done-no">${t('رقم الطلب', 'Order no.')} <b>#${esc(r.no)}</b></p>
      <p>${Z.mode === 'table' ? t('المطبخ استلم طلبك وهيوصل لترابيزتك. تقدر تتابعه من هنا.', 'The kitchen has your order, it will come to your table. Follow it here.')
        : Z.mode === 'preorder' ? t('هنجهّز طلبك على ميعاد حجزك. وصلتك رسالة بالتفاصيل.', 'We will have it ready for your booking. A confirmation is on its way.')
        : t(`الوقت المتوقع حوالي ${r.eta} دقيقة. هيوصلك تأكيد على الإيميل/واتساب، وتقدر تتابع حالة الطلب لحظة بلحظة.`, `Estimated time about ${r.eta} minutes. A confirmation is on its way and you can follow every step live.`)}</p>
      ${cfg.enabled && cfg.welcome.enabled ? `<div class="zo-done-gift">🎁 ${t(`أول طلب ليك؟ بعد ما يتم هتوصلك هدية خصم ${wv} على طلبك الجاي.`, `First order? Once completed, a ${wv} gift for your next order is yours.`)}</div>` : ''}
    </div>`;
    foot.innerHTML = `<a class="zo-btn" href="track.php?k=${esc(r.track)}">${t('تابع طلبك', 'Track your order')}</a>${r.wa ? `<a class="zo-btn ghost" href="${esc(r.wa)}" target="_blank" rel="noopener">${t('ابعت رقم الطلب على واتساب', 'Send it on WhatsApp')}</a>` : ''}`;
  }

  /* ---------------- standalone menu (table + pre-order pages) ---------------- */
  Z.renderMenu = (root) => {
    const cats = Z.data.menu; let cur = cats[0] && cats[0].id, q = '';
    root.innerHTML = `<div class="zm-top"><input class="zm-search" type="search" placeholder="${t('ابحث في المنيو…', 'Search the menu…')}"></div><div class="zm-tabs"></div><div class="zm-grid"></div>`;
    const tabs = $('.zm-tabs', root), grid = $('.zm-grid', root);
    const paint = () => {
      tabs.innerHTML = cats.map(c => `<button type="button" class="${c.id === cur && !q ? 'on' : ''}" data-c="${esc(c.id)}">${esc(N(c, 'name'))}</button>`).join('');
      $$('[data-c]', tabs).forEach(b => b.addEventListener('click', () => { cur = b.dataset.c; q = ''; $('.zm-search', root).value = ''; paint(); }));
      let list = [];
      if (q) cats.forEach(c => c.items.forEach(it => { if ((it.nameAr + ' ' + it.nameEn).toLowerCase().includes(q)) list.push(it); }));
      else list = (cats.find(c => c.id === cur) || { items: [] }).items;
      grid.innerHTML = list.map(it => Z.itemCard(it)).join('') || `<p class="zm-empty">${t('مفيش نتائج', 'No results')}</p>`;
      Z.bindAdd(grid);
    };
    $('.zm-search', root).addEventListener('input', e => { q = e.target.value.trim().toLowerCase(); paint(); });
    paint();
    document.addEventListener('zaza:lang', () => Z.renderMenu(root), { once: true });
  };
  Z.itemCard = it => `<article class="zm-i${it.off ? ' off' : ''}">
      <div class="zm-th">${it.image ? `<img src="${esc(it.image)}" alt="" loading="lazy">` : '<span class="ph"></span>'}${it.sig ? `<em>${t('مميز', 'Signature')}</em>` : ''}</div>
      <div class="zm-b"><b>${esc(N(it, 'name'))}</b>${N(it, 'desc') ? `<small>${esc(N(it, 'desc'))}</small>` : ''}
        <div class="zm-p">${it.was ? `<s>${fmt(it.was)}</s>` : ''}${it.price2 ? `<button type="button" class="zm-add v" data-id="${esc(it.id)}" data-v="1">${esc(N(it, 'l1'))} ${fmt(it.price)}</button><button type="button" class="zm-add v" data-id="${esc(it.id)}" data-v="2">${esc(N(it, 'l2'))} ${fmt(it.price2)}</button>`
          : `<span>${fmt(it.price)} <small>EGP</small></span><button type="button" class="zm-add" data-id="${esc(it.id)}" aria-label="${t('أضف', 'Add')}">${it.off ? t('خلص', 'Sold out') : '+'}</button>`}</div></div></article>`;
  Z.bindAdd = root => $$('.zm-add, .mi-add', root).forEach(b => b.addEventListener('click', e => { e.preventDefault(); Z.add(b.dataset.id, +(b.dataset.v || 1), b); }));

  /* ---------------- init ---------------- */
  Z.init = (opts = {}) => {
    Z.opts = opts; Z.mode = opts.mode || 'web';
    return (Z.ready || Z.load(opts.branch ? '&branch=' + encodeURIComponent(opts.branch) : '')).then(() => {
      shell(); loadCart(); paintFab();
      if (Z.mode === 'web' && Z.data.config.orders === false) $('#zoFab').hidden = true;
      document.addEventListener('zaza:lang', () => { paintFab(); if ($('#zoDrawer.open')) render(); });
    });
  };
})();
