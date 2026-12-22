/* Tasty Bites – customer accounts v3: sign in / register (with referral), member card, invite link,
   my orders (reorder, track, review), bookings, profile (addresses, allergies, birthday, password),
   review modal, gift card purchase, reviews section. Depends on order.js (window.ZOrder). */
(() => {
  const Z = window.ZOrder; if (!Z) return;
  const { api, upload, esc, fmt, t, N } = Z;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const store = { get(k){ try{ return localStorage.getItem(k) }catch(e){ return null } }, set(k, v){ try{ localStorage.setItem(k, v) }catch(e){} } };
  const A = window.ZAcc = { acc: null, orders: [], res: [], ready: null };
  let tab = 'login', view = 'card', busy = false;

  const qref = new URLSearchParams(location.search).get('ref');
  if (qref && /^[A-Za-z0-9]{4,12}$/.test(qref)) store.set('tb-ref', qref.toUpperCase());
  const lock = () => document.documentElement.classList.toggle('zo-lock', !!$('#zoDrawer.open') || !!$('#zdSheet.open') || !!$('.za-modal.open') || !!$('#zaDrawer.open'));
  const stars = (n, cls = '') => `<span class="za-stars ${cls}" aria-label="${n}/5">${[1,2,3,4,5].map(i => `<i class="${i <= Math.round(n) ? 'on' : ''}">★</i>`).join('')}</span>`;
  const siteUrl = () => location.origin + location.pathname.replace(/[^/]*$/, '');
  const date = s => { try { return new Date(s).toLocaleDateString(document.documentElement.lang === 'en' ? 'en-GB' : 'ar-EG-u-nu-latn', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return String(s).slice(0, 10); } };
  const branchName = id => { const b = ((Z.data && Z.data.branches) || []).find(x => x.id === id); return b ? N(b, 'name') : ''; };

  A.me = () => (A.ready = api('acc.me').then(j => { A.acc = j.acc || null; A.orders = j.orders || []; A.res = j.res || []; paintHeader(); document.dispatchEvent(new CustomEvent('tb:acc', { detail: A.acc })); return A.acc; }).catch(() => null));

  /* ---------------- header button ---------------- */
  function paintHeader() {
    $$('[data-acc-btn]').forEach(b => {
      const a = A.acc;
      b.classList.toggle('in', !!a);
      const lab = b.querySelector('span');
      if (lab) lab.textContent = a ? a.name.split(' ')[0] : t('حسابي', 'Account');
    });
  }

  /* ---------------- drawer ---------------- */
  function shell() {
    if ($('#zaDrawer')) return;
    const d = document.createElement('div');
    d.id = 'zaDrawer'; d.className = 'zo-drawer za-drawer'; d.setAttribute('aria-hidden', 'true');
    d.innerHTML = `<div class="zo-scrim" data-close></div><aside class="zo-panel" role="dialog" aria-modal="true"><header class="zo-head"><span class="zo-back" aria-hidden="true" style="visibility:hidden"></span><h3 class="zo-title"></h3><button class="zo-x" type="button" data-close aria-label="Close">✕</button></header><div class="zo-body za-body"></div></aside>`;
    document.body.appendChild(d);
    d.addEventListener('click', e => { if (e.target.closest('[data-close]')) A.close(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && d.classList.contains('open') && !$('.za-modal.open')) A.close(); });
  }
  A.open = async (s) => {
    shell(); if (s === 'login' || s === 'register') tab = s;
    const d = $('#zaDrawer'); d.classList.add('open'); d.setAttribute('aria-hidden', 'false'); lock();
    if (A.ready) await A.ready; render();
  };
  A.close = () => { const d = $('#zaDrawer'); if (!d) return; d.classList.remove('open'); d.setAttribute('aria-hidden', 'true'); lock(); };

  function render() {
    const d = $('#zaDrawer'); if (!d) return;
    $('.zo-title', d).textContent = A.acc ? t('حسابي في تيستي بايتس', 'My Tasty Bites account') : t('دائرة تيستي بايتس', 'The Tasty Bites Circle');
    const body = $('.za-body', d);
    body.innerHTML = A.acc ? signedIn() : signedOut();
    (A.acc ? bindIn : bindOut)(body);
    body.scrollTop = 0;
  }

  /* ----- signed out ----- */
  function signedOut() {
    const ref = store.get('tb-ref') || '', cfg = (Z.data && Z.data.config) || {}, rf = cfg.referral || {};
    const perks = [
      [t('نقاط على كل طلب تتحول لخصم', 'Points on every order that turn into discounts')],
      [t('كارت عضوية فضي ثم ذهبي ثم أسود', 'A Silver, then Gold, then Black member card')],
      [t('اطلب تاني بضغطة واحدة من طلباتك القديمة', 'Reorder past meals in one tap')],
      rf.enabled ? [t(`ادعُ صحابك: ${fmt(rf.pct)}% خصم على أول طلب ليهم و${fmt(rf.points)} نقطة ليك`, `Invite friends: ${fmt(rf.pct)}% off their first order and ${fmt(rf.points)} points for you`)] : null
    ].filter(Boolean);
    return `<div class="za-hero"><div class="za-hero-mark">Z</div><p>${t('سجّل مرة واحدة واستمتع بمزايا الأعضاء', 'Join once and enjoy member perks')}</p><ul>${perks.map(p => `<li>${esc(p[0])}</li>`).join('')}</ul></div>
      <div class="zo-seg za-tabs" role="tablist"><button type="button" data-tab="login" class="${tab === 'login' ? 'on' : ''}">${t('تسجيل الدخول', 'Sign in')}</button><button type="button" data-tab="register" class="${tab === 'register' ? 'on' : ''}">${t('حساب جديد', 'Create account')}</button></div>
      ${tab === 'login' ? `<form class="zo-form za-form" data-f="login" novalidate>
        <label><span>${t('رقم الموبايل أو الإيميل', 'Mobile or email')}</span><input name="login" autocomplete="username" required inputmode="email" dir="ltr"></label>
        <label><span>${t('كلمة المرور', 'Password')}</span><input name="pass" type="password" autocomplete="current-password" required dir="ltr"></label>
        <p class="za-msg" role="alert"></p><button class="zo-btn" type="submit">${t('دخول', 'Sign in')}</button>
        <p class="za-mini">${t('نسيت كلمة المرور؟ كلّمنا على واتساب ونساعدك.', 'Forgot your password? Message us on WhatsApp and we will help.')}</p></form>`
      : `<form class="zo-form za-form" data-f="register" novalidate>
        ${ref ? `<div class="za-refnote">🎁 ${t(`اتدعيت من صاحبك! هتاخد ${fmt(rf.pct || 10)}% خصم على أول طلب`, `You were invited! You get ${fmt(rf.pct || 10)}% off your first order`)}</div>` : ''}
        <label><span>${t('الاسم', 'Name')}</span><input name="name" autocomplete="name" required></label>
        <label><span>${t('رقم الموبايل', 'Mobile')}</span><input name="phone" type="tel" inputmode="tel" autocomplete="tel" required dir="ltr"></label>
        <label><span>${t('الإيميل', 'Email')} <i>${t('(اختياري)', '(optional)')}</i></span><input name="email" type="email" autocomplete="email" dir="ltr"></label>
        <label><span>${t('كلمة المرور', 'Password')} <i>${t('6 حروف أو أرقام على الأقل', 'At least 6 characters')}</i></span><input name="pass" type="password" autocomplete="new-password" required minlength="6" dir="ltr"></label>
        <label><span>${t('كود الدعوة', 'Referral code')} <i>${t('(اختياري)', '(optional)')}</i></span><input name="ref" value="${esc(ref)}" dir="ltr" autocapitalize="characters"></label>
        <input class="zo-hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
        <p class="za-msg" role="alert"></p><button class="zo-btn" type="submit">${t('إنشاء الحساب', 'Create my account')}</button></form>`}`;
  }
  function bindOut(body) {
    $$('[data-tab]', body).forEach(b => b.addEventListener('click', () => { tab = b.dataset.tab; render(); }));
    const f = $('form', body); if (!f) return;
    if (tab === 'register') { const ck = JSON.parse(store.get('tb-checkout') || '{}'); if (ck.name) f.name.value = ck.name; if (ck.phone) f.phone.value = ck.phone; if (ck.email) f.email.value = ck.email; }
    f.addEventListener('submit', async e => {
      e.preventDefault(); if (busy) return;
      const msg = $('.za-msg', f), btn = $('button[type=submit]', f), data = Object.fromEntries(new FormData(f));
      if (data.website) return;
      busy = true; btn.disabled = true; msg.textContent = '';
      try {
        const j = await api(f.dataset.f === 'login' ? 'acc.login' : 'acc.register', data);
        if (!j.ok) throw new Error(j.msg || t('حصلت مشكلة', 'Something went wrong'));
        if (f.dataset.f === 'register') store.set('tb-ref', '');
        await A.me(); view = 'card'; render();
        Z.toast && Z.toast(t(`أهلًا ${A.acc ? A.acc.name.split(' ')[0] : ''}! 🎉`, `Welcome ${A.acc ? A.acc.name.split(' ')[0] : ''}! 🎉`), true);
      } catch (err) { msg.textContent = err.message; }
      busy = false; btn.disabled = false;
    });
  }

  /* ----- signed in ----- */
  function card() {
    const a = A.acc, L = a.loyalty || {}, tier = L.tier || { id: 'silver', nameAr: 'فضي', nameEn: 'Silver' }, nx = L.next;
    const pct = nx ? Math.max(4, Math.min(100, Math.round((L.orders / nx.minOrders) * 100))) : 100;
    return `<div class="za-card t-${esc(tier.id)}">
        <div class="za-card-top"><span class="za-card-logo">${t('تيستي بايتس', 'Tasty Bites')}</span><span class="za-card-tier">${t('عضو ' + esc(tier.nameAr), esc(tier.nameEn) + ' member')}</span></div>
        <div class="za-card-name">${esc(a.name)}</div>
        <div class="za-card-row"><span><small>${t('نقاطك', 'Points')}</small><b>${fmt(L.points)}</b></span><span><small>${t('طلباتك', 'Orders')}</small><b>${fmt(L.orders)}</b></span><span><small>${t('رصيد الخصم', 'Redeemable')}</small><b>${fmt(L.redeemable)} <i>${t('ج.م', 'EGP')}</i></b></span></div>
        <div class="za-card-no" dir="ltr">${esc(a.ref)} · ${t('عضو منذ', 'since')} ${esc(String(a.since).slice(0, 7))}</div>
      </div>
      <div class="za-prog"><div class="za-prog-bar"><i style="width:${pct}%"></i></div><p>${nx ? t(`فاضل ${fmt(nx.need)} طلب وتوصل للمستوى ${esc(nx.nameAr)}`, `${fmt(nx.need)} more orders to reach ${esc(nx.nameEn)}`) : t('إنت في أعلى مستوى، شكرًا لحبك لـ تيستي بايتس', 'You are at the top tier. Thank you for loving Tasty Bites')}</p></div>
      ${(L.perks || []).length ? `<ul class="za-perks">${L.perks.map(p => `<li>${esc(t(p.ar, p.en))}</li>`).join('')}</ul>` : ''}
      ${(L.rewards || []).length ? `<div class="za-rewards"><h4>${t('هداياك', 'Your rewards')}</h4>${L.rewards.map(r => `<div class="za-rw"><b dir="ltr">${esc(r.code)}</b><span>${esc(t(r.noteAr || '', r.noteEn || r.noteAr || ''))}</span><button type="button" class="za-copy" data-copy="${esc(r.code)}">${t('نسخ', 'Copy')}</button></div>`).join('')}</div>` : ''}`;
  }
  function invite() {
    const a = A.acc, rf = ((Z.data && Z.data.config) || {}).referral || {};
    if (!rf.enabled) return '';
    const link = siteUrl() + '?ref=' + encodeURIComponent(a.ref);
    const msg = t(`جرّب تيستي بايتس! سجّل من اللينك ده وخد ${fmt(rf.pct)}% خصم على أول طلب: ${link}`, `Try Tasty Bites! Sign up with this link and get ${fmt(rf.pct)}% off your first order: ${link}`);
    return `<div class="za-invite"><div><h4>${t('ادعُ صحابك', 'Invite your friends')}</h4><p>${t(`صاحبك ياخد ${fmt(rf.pct)}% خصم على أول طلب، وإنت تاخد ${fmt(rf.points)} نقطة لما يطلب.`, `Your friend gets ${fmt(rf.pct)}% off their first order and you get ${fmt(rf.points)} points when they order.`)}</p>
      ${a.referred ? `<small>${t(`دعيت ${fmt(a.referred)} لحد دلوقتي`, `${fmt(a.referred)} friends joined so far`)}</small>` : ''}</div>
      <div class="za-invite-row"><input readonly value="${esc(link)}" dir="ltr" aria-label="link"><button type="button" class="za-copy" data-copy="${esc(link)}">${t('نسخ', 'Copy')}</button><a class="za-wa" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(msg)}" aria-label="WhatsApp">WhatsApp</a></div></div>`;
  }
  function ordersView() {
    if (!A.orders.length) return `<div class="za-empty">${t('لسه مفيش طلبات. المنيو مستنيك!', 'No orders yet. The menu is waiting!')}<button type="button" class="zo-btn sm" data-goto-menu>${t('افتح المنيو', 'Open the menu')}</button></div>`;
    return `<ul class="za-list">${A.orders.map((o, i) => `<li class="za-o">
      <div class="za-o-h"><b dir="ltr">#${esc(o.no)}</b><span class="za-st s-${esc(o.status)}">${esc(t(o.statusAr, o.statusEn))}</span></div>
      <p>${esc(o.items.map(l => `${l.qty}× ${t(l.nameAr, l.nameEn)}`).join('، '))}</p>
      <div class="za-o-f"><small>${esc(date(o.at))} · ${esc(branchName(o.branch))}</small><b>${fmt(o.total)} ${t('ج.م', 'EGP')}</b></div>
      <div class="za-o-a"><button type="button" class="zo-btn sm" data-reorder="${i}">↻ ${t('اطلب تاني', 'Reorder')}</button><a class="zo-btn sm ghost" href="track.php?k=${esc(o.track)}">${t('تتبع', 'Track')}</a>${o.status === 'done' && !o.reviewed ? `<button type="button" class="zo-btn sm ghost" data-rate="${i}">★ ${t('قيّم', 'Rate')}</button>` : ''}</div></li>`).join('')}</ul>`;
  }
  const RST = { pending: ['في انتظار التأكيد', 'Awaiting confirmation'], confirmed: ['مؤكد', 'Confirmed'], awaiting_deposit: ['مستني العربون', 'Awaiting deposit'], waitlist: ['قائمة الانتظار', 'Waitlist'], seated: ['وصلت', 'Seated'], done: ['تمت', 'Completed'], cancelled: ['ملغي', 'Cancelled'], noshow: ['لم يحضر', 'No-show'] };
  function resView() {
    if (!A.res.length) return `<div class="za-empty">${t('مفيش حجوزات لسه.', 'No bookings yet.')}<a class="zo-btn sm" href="#book" data-close>${t('احجز ترابيزة', 'Book a table')}</a></div>`;
    return `<ul class="za-list">${A.res.map(r => `<li class="za-o"><div class="za-o-h"><b dir="ltr">${esc(r.code)}</b><span class="za-st s-${esc(r.status)}">${esc(t(...(RST[r.status] || [r.status, r.status])))}</span></div>
      <p>${esc(branchName(r.branch))} · <span dir="ltr">${esc(r.date)} ${esc(r.time)}</span> · ${fmt(r.guests)} ${t('أفراد', 'guests')}</p>
      <div class="za-o-a"><a class="zo-btn sm ghost" href="reservation.php?k=${esc(r.track)}">${r.status === 'awaiting_deposit' ? t('ادفع العربون', 'Pay the deposit') : t('تفاصيل الحجز', 'Booking details')}</a></div></li>`).join('')}</ul>`;
  }
  function profileView() {
    const a = A.acc, ad = a.addresses || [];
    return `<form class="zo-form za-form" data-f="profile" novalidate>
      <label><span>${t('الاسم', 'Name')}</span><input name="name" value="${esc(a.name)}" required></label>
      <label><span>${t('الموبايل', 'Mobile')}</span><input value="${esc(a.phone)}" disabled dir="ltr"></label>
      <label><span>${t('الإيميل', 'Email')}</span><input name="email" type="email" value="${esc(a.email)}" dir="ltr"></label>
      <label><span>${t('عيد ميلادك', 'Birthday')} <i>${t('عشان هديتك', 'for your gift')}</i></span><input name="birthday" type="date" value="${esc(a.birthday)}" dir="ltr"></label>
      <label><span>${t('حساسية من أكل معيّن؟', 'Any food allergies?')} <i>${t('هتظهر للمطبخ في كل طلب', 'shown to the kitchen on every order')}</i></span><input name="allergies" value="${esc(a.allergies)}" placeholder="${t('مثلًا: مكسرات، لاكتوز', 'e.g. nuts, lactose')}"></label>
      <fieldset class="za-addr"><legend>${t('عناويني', 'My addresses')}</legend>
        <div class="za-addr-list">${ad.map((x, i) => addrRow(x, i)).join('')}</div>
        ${ad.length < 6 ? `<button type="button" class="zo-btn sm ghost" data-add-addr>+ ${t('عنوان جديد', 'Add address')}</button>` : ''}</fieldset>
      <details class="za-pass"><summary>${t('تغيير كلمة المرور', 'Change password')}</summary>
        <label><span>${t('الحالية', 'Current')}</span><input name="pass" type="password" autocomplete="current-password" dir="ltr"></label>
        <label><span>${t('الجديدة', 'New')}</span><input name="newPass" type="password" autocomplete="new-password" dir="ltr" minlength="6"></label></details>
      <p class="za-msg" role="alert"></p>
      <button class="zo-btn" type="submit">${t('حفظ', 'Save')}</button>
      <button class="zo-btn ghost" type="button" data-logout>${t('تسجيل الخروج', 'Sign out')}</button></form>`;
  }
  const addrRow = (x, i) => `<div class="za-addr-r" data-i="${i}"><input data-k="label" value="${esc(x.label || '')}" placeholder="${t('البيت / الشغل', 'Home / Work')}"><textarea data-k="text" rows="2" placeholder="${t('العنوان بالتفصيل', 'Full address')}">${esc(x.text || '')}</textarea><button type="button" data-del-addr aria-label="remove">✕</button></div>`;

  function signedIn() {
    const views = [['card', t('العضوية', 'Membership')], ['orders', t('طلباتي', 'Orders')], ['res', t('حجوزاتي', 'Bookings')], ['profile', t('بياناتي', 'Profile')]];
    return `<div class="zo-seg za-tabs za-tabs4">${views.map(([k, l]) => `<button type="button" data-view="${k}" class="${view === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="za-view">${view === 'card' ? card() + invite() : view === 'orders' ? ordersView() : view === 'res' ? resView() : profileView()}</div>`;
  }
  function bindIn(body) {
    $$('[data-view]', body).forEach(b => b.addEventListener('click', () => { view = b.dataset.view; render(); }));
    $$('[data-copy]', body).forEach(b => b.addEventListener('click', () => copy(b.dataset.copy, b)));
    $$('[data-reorder]', body).forEach(b => b.addEventListener('click', () => { const o = A.orders[+b.dataset.reorder]; A.close(); Z.reorder(o.items); }));
    $$('[data-rate]', body).forEach(b => b.addEventListener('click', () => { const o = A.orders[+b.dataset.rate]; A.review({ k: o.track, branch: o.branch, onDone: () => { o.reviewed = true; render(); } }); }));
    const gm = $('[data-goto-menu]', body); if (gm) gm.addEventListener('click', () => { A.close(); const m = $('#menu'); if (m) m.scrollIntoView({ behavior: 'smooth' }); });
    $$('a[data-close]', body).forEach(x => x.addEventListener('click', () => A.close()));
    const f = $('form[data-f=profile]', body); if (!f) return;
    const list = $('.za-addr-list', f);
    f.addEventListener('click', e => {
      if (e.target.closest('[data-add-addr]')) { list.insertAdjacentHTML('beforeend', addrRow({}, list.children.length)); if (list.children.length >= 6) e.target.closest('[data-add-addr]').remove(); }
      if (e.target.closest('[data-del-addr]')) e.target.closest('.za-addr-r').remove();
      if (e.target.closest('[data-logout]')) logout();
    });
    f.addEventListener('submit', async e => {
      e.preventDefault(); if (busy) return;
      const msg = $('.za-msg', f), btn = $('button[type=submit]', f), d = Object.fromEntries(new FormData(f));
      d.addresses = $$('.za-addr-r', f).map(r => ({ label: $('[data-k=label]', r).value, text: $('[data-k=text]', r).value }));
      if (!d.newPass) { delete d.newPass; delete d.pass; }
      busy = true; btn.disabled = true; msg.textContent = '';
      try { const j = await api('acc.save', d); if (!j.ok) throw new Error(j.msg); A.acc = j.acc; paintHeader(); Z.toast && Z.toast(t('اتحفظ ✓', 'Saved ✓'), true); render(); }
      catch (err) { msg.textContent = err.message || t('حصلت مشكلة', 'Something went wrong'); }
      busy = false; btn.disabled = false;
    });
  }
  async function logout() { await api('acc.logout', {}).catch(() => {}); A.acc = null; A.orders = []; A.res = []; paintHeader(); tab = 'login'; render(); document.dispatchEvent(new CustomEvent('tb:acc', { detail: null })); }
  function copy(text, btn) {
    const done = () => { if (btn) { const o = btn.textContent; btn.textContent = '✓'; setTimeout(() => btn.textContent = o, 1400); } };
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, done); else { const i = document.createElement('textarea'); i.value = text; document.body.appendChild(i); i.select(); try { document.execCommand('copy'); } catch (e) {} i.remove(); done(); }
  }
  A.copy = copy;

  /* ---------------- generic modal ---------------- */
  function modal(html, cls = '') {
    const m = document.createElement('div');
    m.className = 'za-modal ' + cls;
    m.innerHTML = `<div class="za-modal-scrim" data-mclose></div><div class="za-modal-box" role="dialog" aria-modal="true"><button class="zo-x za-modal-x" type="button" data-mclose aria-label="Close">✕</button>${html}</div>`;
    document.body.appendChild(m);
    requestAnimationFrame(() => { m.classList.add('open'); lock(); });
    const close = () => { m.classList.remove('open'); setTimeout(() => { m.remove(); lock(); }, 350); document.removeEventListener('keydown', key); };
    const key = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', key);
    m.addEventListener('click', e => { if (e.target.closest('[data-mclose]')) close(); });
    m.close = close; return m;
  }
  A.modal = modal;

  /* ---------------- review ---------------- */
  A.review = (o = {}) => {
    const cfg = (Z.data && Z.data.config) || {}, pts = cfg.reviewPoints || 0, it = o.item ? Z.item(o.item) : null;
    let rating = 0;
    const m = modal(`<h3 class="za-m-t">${it ? t('قيّم الطبق', 'Rate this dish') : t('قيّم تجربتك مع تيستي بايتس', 'Rate your Tasty Bites experience')}</h3>
      ${it ? `<p class="za-m-s">${esc(N(it, 'name'))}</p>` : ''}
      ${pts ? `<p class="za-m-gift">🎁 ${t(`تاخد ${fmt(pts)} نقطة هدية بعد مراجعة تقييمك`, `Get ${fmt(pts)} bonus points once your review is approved`)}</p>` : ''}
      <div class="za-rate" role="radiogroup">${[1,2,3,4,5].map(i => `<button type="button" data-r="${i}" aria-label="${i}">★</button>`).join('')}</div>
      <form class="zo-form za-form" novalidate>
        <label><span>${t('رأيك', 'Your review')}</span><textarea name="text" rows="3" maxlength="600" placeholder="${t('إيه اللي عجبك؟ وإيه اللي نحسّنه؟', 'What did you love? What could be better?')}"></textarea></label>
        ${A.acc || o.k ? '' : `<label><span>${t('اسمك', 'Your name')}</span><input name="name"></label><label><span>${t('موبايلك', 'Mobile')} <i>${t('عشان النقاط', 'for the points')}</i></span><input name="phone" type="tel" dir="ltr"></label>`}
        <input class="zo-hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
        <p class="za-msg" role="alert"></p><button class="zo-btn" type="submit">${t('ابعت التقييم', 'Send review')}</button></form>`, 'za-review');
    const rb = $$('[data-r]', m);
    rb.forEach(b => b.addEventListener('click', () => { rating = +b.dataset.r; rb.forEach(x => x.classList.toggle('on', +x.dataset.r <= rating)); }));
    const f = $('form', m);
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const msg = $('.za-msg', f), btn = $('button[type=submit]', f);
      if (!rating) { msg.textContent = t('اختار عدد النجوم', 'Choose a star rating'); return; }
      btn.disabled = true;
      try {
        const j = await api('review', Object.assign(Object.fromEntries(new FormData(f)), { rating, kind: it ? 'dish' : 'place', item: o.item || '', k: o.k || '', branch: o.branch || '' }));
        if (!j.ok) throw new Error(j.msg);
        $('.za-modal-box', m).innerHTML = `<div class="za-thanks"><div class="za-thanks-i">✓</div><h3>${t('شكرًا على رأيك!', 'Thank you!')}</h3><p>${j.points ? t(`هنراجع التقييم ونضيف ${fmt(j.points)} نقطة لحسابك.`, `We will review it and add ${fmt(j.points)} points to your account.`) : t('رأيك بيفرق معانا جدًا.', 'Your feedback means a lot to us.')}</p><button class="zo-btn" type="button" data-mclose>${t('تمام', 'Done')}</button></div>`;
        o.onDone && o.onDone();
      } catch (err) { msg.textContent = err.message || t('حصلت مشكلة', 'Something went wrong'); btn.disabled = false; }
    });
  };

  /* ---------------- gift cards ---------------- */
  A.gift = () => {
    const cfg = (Z.data && Z.data.config) || {}, g = cfg.gift || {}, pay = cfg.pay || {};
    if (!g.enabled) return;
    const amounts = (g.amounts || [500, 1000, 2000]);
    let amount = amounts[1] || amounts[0], method = pay.instapay ? 'instapay' : 'vodafone', token = '';
    const a = A.acc || {};
    const payBox = () => method === 'instapay' && pay.instapay ? `<b dir="ltr">${esc(pay.instapay.handle)}</b><span>${esc(pay.instapay.name || '')}</span>${pay.instapay.link ? `<a href="${esc(pay.instapay.link)}" target="_blank" rel="noopener">${t('افتح InstaPay', 'Open InstaPay')}</a>` : ''}<button type="button" class="za-copy" data-copy="${esc(pay.instapay.handle)}">${t('نسخ', 'Copy')}</button>`
      : pay.vodafone ? `<b dir="ltr">${esc(pay.vodafone.number)}</b><span>${esc(pay.vodafone.name || '')}</span><button type="button" class="za-copy" data-copy="${esc(pay.vodafone.number)}">${t('نسخ', 'Copy')}</button>` : '';
    const m = modal(`<div class="za-gc-art"><span>${t('تيستي بايتس', 'Tasty Bites')}</span><b>${t('كارت هدية', 'Gift card')}</b><output data-amt>${fmt(amount)}</output></div>
      <h3 class="za-m-t">${t('هادي حد بتحبه بعزومة من تيستي بايتس', 'Treat someone to a Tasty Bites meal')}</h3>
      <form class="zo-form za-form" novalidate>
        <div class="za-amts">${amounts.map(v => `<button type="button" data-amt-v="${v}" class="${v === amount ? 'on' : ''}">${fmt(v)}</button>`).join('')}<label class="za-amt-c"><input name="custom" type="number" inputmode="numeric" min="${g.min || 200}" placeholder="${t('مبلغ تاني', 'Other')}" dir="ltr"></label></div>
        <div class="za-2"><label><span>${t('اسمك', 'Your name')}</span><input name="fromName" value="${esc(a.name || '')}" required></label><label><span>${t('موبايلك', 'Your mobile')}</span><input name="phone" type="tel" value="${esc(a.phone || '')}" dir="ltr" required></label></div>
        <div class="za-2"><label><span>${t('اسم اللي هتهاديه', 'Recipient name')}</span><input name="toName" required></label><label><span>${t('موبايله', 'Recipient mobile')}</span><input name="toPhone" type="tel" dir="ltr" required></label></div>
        <label><span>${t('رسالة على الكارت', 'Card message')} <i>${t('(اختياري)', '(optional)')}</i></span><textarea name="message" rows="2" maxlength="300"></textarea></label>
        <div class="zo-seg" data-gm>${pay.instapay ? `<button type="button" data-m="instapay" class="${method === 'instapay' ? 'on' : ''}">InstaPay</button>` : ''}${pay.vodafone ? `<button type="button" data-m="vodafone" class="${method === 'vodafone' ? 'on' : ''}">Vodafone Cash</button>` : ''}</div>
        <div class="zo-paybox" data-pb>${payBox()}</div>
        <label class="zo-upload"><input type="file" accept="image/*,application/pdf" data-up><span data-up-l>📎 ${t('ارفع صورة التحويل', 'Upload the transfer screenshot')}</span></label>
        <input class="zo-hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
        <p class="za-mini">${t('هنراجع التحويل ونبعت الكارت على واتساب للشخص اللي هتهاديه.', 'We verify the transfer and send the card to the recipient on WhatsApp.')}</p>
        <p class="za-msg" role="alert"></p><button class="zo-btn" type="submit">${t('اشتري الكارت', 'Buy the card')} · <span data-amt>${fmt(amount)}</span> ${t('ج.م', 'EGP')}</button></form>`, 'za-gift');
    const paint = () => $$('[data-amt]', m).forEach(x => x.textContent = fmt(amount));
    m.addEventListener('click', e => {
      const b = e.target.closest('[data-amt-v]'); if (b) { amount = +b.dataset.amtV; $('[name=custom]', m).value = ''; $$('[data-amt-v]', m).forEach(x => x.classList.toggle('on', x === b)); paint(); }
      const mm = e.target.closest('[data-m]'); if (mm) { method = mm.dataset.m; $$('[data-m]', m).forEach(x => x.classList.toggle('on', x === mm)); $('[data-pb]', m).innerHTML = payBox(); }
      const c = e.target.closest('[data-copy]'); if (c) copy(c.dataset.copy, c);
    });
    $('[name=custom]', m).addEventListener('input', e => { const v = +e.target.value; if (v > 0) { amount = v; $$('[data-amt-v]', m).forEach(x => x.classList.remove('on')); paint(); } });
    $('[data-up]', m).addEventListener('change', async e => {
      const file = e.target.files[0], l = $('[data-up-l]', m); if (!file) return;
      l.textContent = t('جاري الرفع…', 'Uploading…'); token = '';
      try { token = await upload(file); l.textContent = '✓ ' + file.name; l.parentElement.classList.add('ok'); } catch (err) { l.textContent = err.message; l.parentElement.classList.remove('ok'); }
    });
    const f = $('form', m);
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const msg = $('.za-msg', f), btn = $('button[type=submit]', f), d = Object.fromEntries(new FormData(f));
      if (!token) { msg.textContent = t('ارفع صورة التحويل الأول', 'Upload the transfer screenshot first'); return; }
      btn.disabled = true; msg.textContent = '';
      try {
        const j = await api('gift.buy', Object.assign(d, { amount, method, receipt: token }));
        if (!j.ok) throw new Error(j.msg);
        $('.za-modal-box', m).innerHTML = `<div class="za-thanks"><div class="za-thanks-i">🎁</div><h3>${t('وصلنا طلبك!', 'Request received!')}</h3><p>${t('أول ما نراجع التحويل هنبعت الكارت على واتساب، وهيوصلك تأكيد.', 'Once we verify the transfer we will send the card on WhatsApp and confirm with you.')}</p><button class="zo-btn" type="button" data-mclose>${t('تمام', 'Done')}</button></div>`;
      } catch (err) { msg.textContent = err.message || t('حصلت مشكلة', 'Something went wrong'); btn.disabled = false; }
    });
  };
  A.giftCheck = async (code, out) => {
    try { const j = await api('gift.check', null, '&code=' + encodeURIComponent(code)); out.textContent = j.ok ? t(`الرصيد: ${fmt(j.balance)} جنيه${j.expires ? ' · صالح لحد ' + j.expires : ''}`, `Balance: ${fmt(j.balance)} EGP${j.expires ? ' · valid until ' + j.expires : ''}`) : (j.msg || ''); }
    catch (e) { out.textContent = e.message; }
  };

  /* ---------------- reviews section ---------------- */
  A.renderReviews = (root) => {
    if (!root || !Z.data) return;
    const R = Z.data.reviews || { rows: [], avg: 0, count: 0 };
    const rows = R.rows.filter(r => r.text).slice(0, 12);
    const head = $('[data-rv-sum]', root);
    if (head) head.innerHTML = R.count ? `<b>${R.avg.toFixed(1)}</b>${stars(R.avg)}<span>${t(`من ${fmt(R.count)} تقييم`, `from ${fmt(R.count)} reviews`)}</span>` : `<span>${t('كن أول من يقيّم تيستي بايتس', 'Be the first to review Tasty Bites')}</span>`;
    const track = $('[data-rv-track]', root); if (!track) return;
    track.innerHTML = rows.length ? rows.map(r => {
      const it = r.item ? Z.item(r.item) : null;
      return `<figure class="rv-c">${stars(r.rating)}<blockquote>${esc(r.text)}</blockquote>${r.reply ? `<p class="rv-reply"><b>${t('تيستي بايتس', 'Tasty Bites')}:</b> ${esc(r.reply)}</p>` : ''}<figcaption><b>${esc(r.name)}</b>${r.verified ? `<span class="rv-v">✓ ${t('طلب موثّق', 'Verified order')}</span>` : ''}<small>${esc(it ? N(it, 'name') : branchName(r.branch))}</small></figcaption></figure>`;
    }).join('') : `<div class="rv-empty"><span class="rv-empty-s">★★★★★</span><h3>${t('رأيك يهمنا', 'Your opinion matters')}</h3><p>${t('جربت تيستي بايتس؟ قولنا رأيك في الأكل والخدمة، والتقييمات بتظهر هنا بعد مراجعتها.', 'Tried Tasty Bites? Tell us about the food and service. Reviews appear here once approved.')}</p></div>`;
    root.classList.toggle('rv-has', !!rows.length);
  };

  /* ---------------- boot ---------------- */
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-acc-btn]'); if (b) { e.preventDefault(); A.open(); }
    const g = e.target.closest('[data-gift-open]'); if (g) { e.preventDefault(); (Z.ready || Promise.resolve()).then(() => A.gift()); }
    const r = e.target.closest('[data-review-open]'); if (r) { e.preventDefault(); (Z.ready || Promise.resolve()).then(() => A.review({ item: r.dataset.reviewOpen || '' })); }
  });
  document.addEventListener('tb:lang', () => { paintHeader(); if ($('#zaDrawer.open')) render(); });
  A.me();
})();
