/* Tasty Bites — control room (single page). Talks to api.php; polls every few seconds for new orders, bookings and waiter calls. */
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const CSRF = document.body.dataset.csrf;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  const fmt = n => Math.round(+n || 0).toLocaleString('en-US');
  const money = n => `<span class="num">${fmt(n)}</span> <small class="muted">EGP</small>`;
  const tm = iso => iso ? new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '';
  const dt = iso => iso ? new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
  const ago = iso => { const m = Math.round((Date.now() - new Date(iso)) / 60000); return m < 1 ? 'دلوقتي' : m < 60 ? `من ${m} د` : m < 1440 ? `من ${Math.floor(m / 60)} س` : dt(iso); };
  const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  let ME = null, view = 'dash', viewArgs = {}, pollT = 0, seenIds = new Set(), first = true;

  async function api(a, body, q = '') {
    const opt = body !== undefined ? { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF': CSRF }, body: JSON.stringify(body) } : {};
    const r = await fetch(`api.php?a=${a}${q}`, Object.assign({ cache: 'no-store', credentials: 'same-origin' }, opt));
    let j; try { j = await r.json(); } catch (e) { throw new Error('خطأ في الاتصال بالسيرفر'); }
    if (j.auth === false) { location.reload(); throw new Error(j.msg); }
    if (!j.ok && j.msg) throw new Error(j.msg);
    return j;
  }
  const qs = o => Object.entries(o).filter(([, v]) => v !== '' && v != null).map(([k, v]) => `&${k}=${encodeURIComponent(v)}`).join('');
  function toast(msg, kind = '', title = '') {
    const el = document.createElement('div'); el.className = 'toast ' + kind;
    el.innerHTML = `<div class="grow">${title ? `<b>${title}</b>` : ''}${msg}</div><button type="button">✕</button>`;
    $('button', el).onclick = () => el.remove();
    $('#toasts').prepend(el); setTimeout(() => el.remove(), kind === 'alert' ? 15000 : 4500);
    return el;
  }
  const ok = m => toast(esc(m), '', '✔');
  const fail = e => toast(esc(e.message || e), '', '⚠️');
  const BR = id => (ME.branches.find(b => b.id === id) || {}).nameAr || id;
  const ST = (s) => (ME.statuses[s] || [s])[0];
  const TY = t => (ME.types[t] || [t])[0];
  const chip = (s, label) => `<span class="chip s-${esc(s)}">${esc(label || ST(s))}</span>`;
  const brSelect = (val = '', all = true, name = 'branch') => ME.me.branch ? `<input type="hidden" name="${name}" value="${esc(ME.me.branch)}"><span class="chip">${esc(BR(ME.me.branch))}</span>`
    : `<select name="${name}">${all ? '<option value="">كل الفروع</option>' : ''}${ME.branches.map(b => `<option value="${b.id}" ${b.id === val ? 'selected' : ''}>${esc(b.nameAr)}</option>`).join('')}</select>`;

  /* ---------- sound + desktop notifications ---------- */
  let soundOn = localStorage.getItem('zz-sound') !== '0', actx;
  function beep(kind = 'order') {
    if (!soundOn) return;
    try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); const notes = kind === 'call' ? [880, 660, 880, 660] : [660, 880, 1100];
      notes.forEach((f, i) => { const o = actx.createOscillator(), g = actx.createGain(); o.type = 'sine'; o.frequency.value = f; o.connect(g); g.connect(actx.destination);
        const t0 = actx.currentTime + i * .18; g.gain.setValueAtTime(.0001, t0); g.gain.exponentialRampToValueAtTime(.25, t0 + .02); g.gain.exponentialRampToValueAtTime(.0001, t0 + .16); o.start(t0); o.stop(t0 + .17); });
    } catch (e) {}
  }
  function desk(title, body) { try { if ('Notification' in window && Notification.permission === 'granted' && document.hidden) new Notification(title, { body, icon: '../assets/img/logo-navy.svg' }); } catch (e) {} }
  const paintSound = () => { $('#soundBtn span').textContent = soundOn ? 'الصوت شغال' : 'الصوت مقفول'; };
  $('#soundBtn').onclick = () => { soundOn = !soundOn; localStorage.setItem('zz-sound', soundOn ? '1' : '0'); paintSound(); if (soundOn) beep(); if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); };
  $('#themeBtn').onclick = () => { const h = document.documentElement; h.dataset.theme = h.dataset.theme === 'light' ? 'dark' : 'light'; localStorage.setItem('zz-admin-theme', h.dataset.theme); };
  $('#burger').onclick = () => document.body.classList.toggle('nav'); $('#scrim').onclick = () => document.body.classList.remove('nav');
  document.addEventListener('click', () => { if (actx && actx.state === 'suspended') actx.resume(); }, { once: true });

  /* ---------- nav ---------- */
  const NAV = { dash: ['📊', 'الرئيسية'], orders: ['🧾', 'الطلبات'], res: ['📅', 'الحجوزات'], tables: ['🪑', 'الترابيزات و QR'], menu: ['🍽', 'المنيو والأسعار'], branches: ['📍', 'الفروع'],
    offers: ['🏷', 'العروض والكوبونات'], loyalty: ['💎', 'الولاء والعملاء'], messages: ['✉️', 'الرسائل'], reports: ['📈', 'التقارير'], users: ['👥', 'المستخدمين والصلاحيات'], settings: ['⚙️', 'الإعدادات'],
    kitchen: ['👨‍🍳', 'شاشة المطبخ'], soldout: ['⚡', 'التشغيل السريع'], drivers: ['🛵', 'الدليفري'], members: ['🪪', 'الأعضاء والإحالات'], reviews: ['⭐', 'التقييمات'], gifts: ['🎁', 'كروت الهدايا'], campaigns: ['📣', 'الحملات'], payments: ['💳', 'الدفع والعربون'], receipt: ['🧾', 'تصميم الفاتورة'] };
  const NAV_ORDER = ['dash', 'orders', 'kitchen', 'res', 'tables', 'soldout', 'drivers', 'menu', 'branches', 'offers', 'loyalty', 'members', 'reviews', 'gifts', 'campaigns', 'messages', 'reports', 'payments', 'receipt', 'users', 'settings'];
  const SECS = () => NAV_ORDER.filter(s => ME.sections.includes(s));
  function nav() {
    $('#nav').innerHTML = SECS().map(s => `<a href="#${s}" data-v="${s}" class="${s === view ? 'on' : ''}"><i>${NAV[s][0]}</i><span>${NAV[s][1]}</span><b class="pill" id="pill-${s}" hidden></b></a>`).join('');
  }
  function route() {
    const h = location.hash.slice(1) || 'dash'; const [v, arg] = h.split('/');
    if (v === 'password') { passwordModal(); return; }
    view = SECS().includes(v) ? v : (SECS()[0] || 'dash'); viewArgs = { arg };
    $$('#nav a').forEach(a => a.classList.toggle('on', a.dataset.v === view));
    $('#title').textContent = NAV[view][1]; document.body.classList.remove('nav');
    $('#view').innerHTML = '<div class="loading">جاري التحميل…</div>';
    (VIEWS[view] || VIEWS.dash)().catch(fail);
  }
  addEventListener('hashchange', route);

  /* ---------- modal ---------- */
  function modal(html, sm) { $('#modalBody').innerHTML = html; $('.modal-card').classList.toggle('sm', !!sm); $('#modal').hidden = false; return $('#modalBody'); }
  function closeModal() { $('#modal').hidden = true; $('#modalBody').innerHTML = ''; if (location.hash === '#password') history.replaceState(null, '', '#' + view); }
  $('#modal').addEventListener('click', e => { if (e.target.id === 'modal' || e.target.closest('[data-mclose]')) closeModal(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#modal').hidden) closeModal(); });
  const formData = root => { const o = {}; $$('[name]', root).forEach(el => { if (el.type === 'checkbox') { if (el.dataset.multi) { o[el.name] = o[el.name] || []; if (el.checked) o[el.name].push(el.value); } else o[el.name] = el.checked; } else if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; } else o[el.name] = el.value; }); return o; };

  /* ---------- live poll ---------- */
  async function poll() {
    clearTimeout(pollT);
    try {
      const j = await api('poll');
      const fresh = [];
      j.orders.forEach(o => { if (!seenIds.has('o' + o.id)) { seenIds.add('o' + o.id); if (!first) fresh.push(['order', o]); } });
      j.calls.forEach(c => { if (c.status === 'open' && !seenIds.has('c' + c.id)) { seenIds.add('c' + c.id); if (!first) fresh.push(['call', c]); } });
      j.res.forEach(r => { if (!seenIds.has('r' + r.id)) { seenIds.add('r' + r.id); if (!first) fresh.push(['res', r]); } });
      fresh.forEach(([k, x]) => {
        if (k === 'order') { beep('order'); const t = `طلب جديد #${x.no}`; desk(t, `${BR(x.branch)} · ${TY(x.type)} · ${fmt(x.total)} EGP`);
          const el = toast(`${esc(BR(x.branch))} · ${esc(TY(x.type))}${x.table ? ' · ترابيزة ' + esc(x.table) : ''}<br>${esc(x.name)} · <b class="num" style="display:inline">${fmt(x.total)} EGP</b>`, 'alert', '🔔 ' + t); el.style.cursor = 'pointer'; el.onclick = e => { if (e.target.tagName !== 'BUTTON') { openOrder(x.id); el.remove(); } }; }
        if (k === 'call') { beep('call'); const L = { waiter: 'بينادي الويتر', bill: 'طالب الحساب', water: 'طالب مياه', napkins: 'طالب مناديل', clean: 'طالب تنظيف', cutlery: 'طالب أدوات أكل', other: 'طلب خاص' }[x.kind] || 'نداء';
          desk(`ترابيزة ${x.table} ${L}`, BR(x.branch)); toast(`${esc(BR(x.branch))}${x.note ? ' · ' + esc(x.note) : ''}${x.pay ? ' · الدفع: ' + esc(x.pay) : ''}`, 'alert', `🙋 ترابيزة ${esc(x.table)} ${L}`); }
        if (k === 'res') { beep('order'); desk(`حجز جديد ${x.code}`, `${BR(x.branch)} · ${x.date} ${x.time}`); toast(`${esc(x.name)} · ${esc(BR(x.branch))} · ${x.date} ${x.time} · ${x.guests} أشخاص`, 'alert', '📅 حجز جديد ' + esc(x.code)); }
      });
      const setPill = (id, n, red) => { const p = $('#pill-' + id); if (!p) return; p.hidden = !n; p.textContent = n; p.classList.toggle('red', !!red); };
      setPill('orders', j.orders.length || j.active, j.orders.length > 0);
      setPill('tables', j.calls.filter(c => c.status === 'open').length, true);
      setPill('res', j.res.length, j.res.length > 0);
      setPill('messages', j.pendingWA, false);
      if (j.badges) { setPill('reviews', j.badges.reviews, true); setPill('gifts', j.badges.gifts, true); if (j.badges.deposits) setPill('res', j.res.length + j.badges.deposits, true); }
      if (view === 'kitchen' && $('#modal').hidden && !first) VIEWS.kitchen(true).catch(() => {});
      $('#live').innerHTML = `<i class="dot"></i><span>مباشر · ${tm(j.now)} · ${j.active} طلب شغال</span>`;
      if (fresh.length && ['dash', 'orders', 'tables', 'res'].includes(view) && $('#modal').hidden) VIEWS[view](true).catch(() => {});
      else if (!fresh.length && view === 'tables' && $('#modal').hidden && !first) VIEWS.tables(true).catch(() => {});
      first = false;
    } catch (e) {}
    pollT = setTimeout(poll, document.hidden ? 15000 : 7000);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });

  /* =============== VIEWS =============== */
  const VIEWS = {};

  VIEWS.dash = async () => {
    const d = await api('dash');
    const maxH = Math.max(1, ...d.hours);
    $('#view').innerHTML = `
      <div class="grid g4">
        <div class="stat acc"><small>مبيعات النهارده</small><b>${fmt(d.tot.sales)}</b><em>EGP · متوسط الطلب ${fmt(d.tot.avg)}</em></div>
        <div class="stat"><small>طلبات النهارده</small><b>${d.tot.orders}</b><em>أونلاين ${d.tot.online} · ترابيزات ${d.tot.table} · مسبق ${d.tot.pre}</em></div>
        <div class="stat"><small>طلبات شغالة الآن</small><b>${d.tot.active}</b><em><a href="#orders">افتح لوحة الطلبات ←</a></em></div>
        <div class="stat"><small>حجوزات النهارده</small><b>${d.resToday}</b><em>عملاء البرنامج ${fmt(d.customers)} · جدد اليوم ${d.newCustomers}</em></div>
      </div>
      <div class="grid g2" style="margin-top:14px">
        <div class="card"><h3>المبيعات حسب الساعة</h3><div class="bars">${d.hours.map((v, h) => `<i style="height:${(v / maxH) * 100}%" data-v="${h}:00 · ${fmt(v)}"></i>`).join('')}</div><div class="row muted" style="justify-content:space-between;direction:ltr"><span>00:00</span><span>12:00</span><span>23:00</span></div></div>
        <div class="card"><h3>الفروع النهارده</h3>${d.branches.map(b => `<div class="hbar"><b>${esc(b.name)}</b><span style="width:${Math.max(2, b.sales / Math.max(1, ...d.branches.map(x => x.sales)) * 100)}%"></span><span class="num">${fmt(b.sales)} · ${b.orders} طلب${b.active ? ` · <b style="color:var(--acc)">${b.active} شغال</b>` : ''}</span></div>`).join('') || '<p class="empty">—</p>'}</div>
      </div>
      <div class="grid g2" style="margin-top:14px">
        <div class="card"><h3><span class="grow">الحجوزات الجاية</span><a class="b b-sm" href="#res">كل الحجوزات</a></h3>${d.upcoming.length ? `<table class="t"><tbody>${d.upcoming.map(r => `<tr><td class="num">${esc(r.date.slice(5))} · ${esc(r.time)}</td><td>${esc(r.name)}<br><small class="muted">${esc(BR(r.branch))} · ${r.guests} أشخاص</small></td><td>${chip(r.status, { pending: 'بانتظار التأكيد', confirmed: 'مؤكد' }[r.status])}</td></tr>`).join('')}</tbody></table>` : '<p class="empty">مفيش حجوزات قريبة</p>'}</div>
        <div class="card"><h3>الأكثر طلبًا النهارده</h3>${Object.keys(d.top).length ? Object.entries(d.top).map(([n, q]) => `<div class="row" style="padding:6px 0;border-bottom:1px solid var(--line)"><span class="grow">${esc(n)}</span><b class="num">${q}</b></div>`).join('') : '<p class="empty">لسه مفيش طلبات النهارده</p>'}</div>
      </div>
      <div class="note" style="margin-top:14px">💡 سيب الصفحة دي مفتوحة على جهاز الكاشير أو التابلت: أي طلب جديد أو حجز أو نداء ويتر بيظهر فورًا بصوت تنبيه. اضغط 🔔 تحت في القائمة عشان تفعّل الصوت وإشعارات الجهاز.</div>`;
  };

  /* ---------- orders ---------- */
  let oFilter = { branch: '', status: 'active', q: '', from: '', to: '', type: '', mode: 'board' };
  VIEWS.orders = async (silent) => {
    if (viewArgs.arg && !silent) { const id = viewArgs.arg; viewArgs.arg = ''; setTimeout(() => openOrder(id), 50); }
    const j = await api('orders', undefined, qs(Object.assign({}, oFilter, { mode: '' })));
    const v = $('#view');
    if (!silent || !$('#oTools')) v.innerHTML = `<div class="toolbar" id="oTools">
        <div class="seg">${[['board', 'لوحة المطبخ'], ['list', 'قائمة']].map(m => `<button type="button" data-mode="${m[0]}" class="${oFilter.mode === m[0] ? 'on' : ''}">${m[1]}</button>`).join('')}</div>
        ${brSelect(oFilter.branch)}
        <select name="status"><option value="active">الطلبات الشغالة</option><option value="">كل الحالات</option>${Object.keys(ME.statuses).map(s => `<option value="${s}">${ST(s)}</option>`).join('')}</select>
        <select name="type"><option value="">كل الأنواع</option>${Object.keys(ME.types).map(t => `<option value="${t}">${TY(t)}</option>`).join('')}</select>
        <input type="date" name="from" title="من"><input type="date" name="to" title="إلى">
        <input type="search" name="q" placeholder="بحث: رقم، اسم، موبايل، ترابيزة">
      </div><div id="oBody"></div>`;
    const tools = $('#oTools');
    $$('[name]', tools).forEach(el => { if (el.name in oFilter) el.value = oFilter[el.name]; el.oninput = () => { oFilter[el.name] = el.value; clearTimeout(el._t); el._t = setTimeout(() => VIEWS.orders(true), el.type === 'search' ? 350 : 0); }; });
    $$('[data-mode]', tools).forEach(b => b.onclick = () => { oFilter.mode = b.dataset.mode; $$('[data-mode]', tools).forEach(x => x.classList.toggle('on', x === b)); VIEWS.orders(true); });
    const body = $('#oBody'), rows = j.rows;
    const age = o => Math.round((Date.now() - new Date(o.at)) / 60000);
    const card = o => `<div class="oc ${o.seen ? '' : 'unseen'}" data-id="${o.id}">
        <div class="oc-h"><b>#${esc(o.no)}</b><span class="grow"></span>${chip(o.status)}</div>
        <div class="oc-meta"><span>📍 ${esc(BR(o.branch))}</span><span>${esc(TY(o.type))}${o.table ? ' · ترابيزة ' + esc(o.table) : ''}</span><span class="${!['done', 'cancelled'].includes(o.status) && age(o) > (o.eta || 40) ? 'late' : ''}">⏱ ${ago(o.at)}</span>${o.when && o.when !== 'arrival' ? `<span>🕒 ${esc(o.when)}</span>` : o.when === 'arrival' ? '<span>🕒 على الوصول</span>' : ''}</div>
        <div class="oc-items">${o.items.slice(0, 4).map(l => `${l.qty}× ${esc(l.nameAr)}${l.note ? ` <i class="muted">(${esc(l.note)})</i>` : ''}`).join('<br>')}${o.items.length > 4 ? `<br><span class="muted">+${o.items.length - 4} أصناف</span>` : ''}</div>
        <div class="oc-f"><span class="grow">${fmt(o.total)} EGP</span>${nextBtn(o)}</div></div>`;
    if (!rows.length) body.innerHTML = '<div class="card empty">مفيش طلبات بالفلتر ده</div>';
    else if (oFilter.mode === 'board') {
      const cols = [['new', 'جديد'], ['confirmed', 'مؤكد'], ['cooking', 'في المطبخ'], ['ready', 'جاهز / في الطريق']];
      const colOf = s => ['out', 'arriving'].includes(s) ? 'ready' : s;
      const shown = rows.filter(o => !['done', 'cancelled'].includes(o.status));
      body.innerHTML = (shown.length ? `<div class="board">${cols.map(([s, l]) => { const list = shown.filter(o => colOf(o.status) === s); return `<div class="col"><h4>${l}<span class="pill">${list.length}</span></h4>${list.map(card).join('') || '<p class="muted" style="padding:10px">—</p>'}</div>`; }).join('')}</div>` : '<div class="card empty">مفيش طلبات شغالة دلوقتي ✔</div>')
        + (rows.length > shown.length ? `<p class="muted" style="margin-top:8px">${rows.length - shown.length} طلب مكتمل/ملغي في الفلتر ده، شوفهم من وضع "قائمة".</p>` : '');
    } else {
      body.innerHTML = `<div class="tw"><table class="t"><thead><tr><th>رقم</th><th>الوقت</th><th>الفرع</th><th>النوع</th><th>العميل</th><th>الإجمالي</th><th>الحالة</th><th></th></tr></thead><tbody>${rows.map(o => `<tr data-id="${o.id}" style="cursor:pointer"><td class="num"><b>#${esc(o.no)}</b></td><td class="num">${dt(o.at)}</td><td>${esc(BR(o.branch))}</td><td>${esc(TY(o.type))}${o.table ? ' · ' + esc(o.table) : ''}</td><td>${esc(o.name)}<br><small class="muted num">${esc(o.phone)}</small></td><td>${money(o.total)}</td><td>${chip(o.status)}</td><td>${nextBtn(o)}</td></tr>`).join('')}</tbody></table></div><p class="muted" style="margin-top:8px">${j.count} طلب</p>`;
    }
    $$('[data-id]', body).forEach(el => el.addEventListener('click', e => { if (e.target.closest('[data-next]')) return; openOrder(el.dataset.id, rows.find(o => o.id === el.dataset.id)); }));
    $$('[data-next]', body).forEach(b => b.addEventListener('click', e => { e.stopPropagation(); setStatus(b.dataset.next, b.dataset.s); }));
  };
  const FLOW = t => t === 'delivery' ? ['new', 'confirmed', 'cooking', 'ready', 'out', 'arriving', 'done'] : ['new', 'confirmed', 'cooking', 'ready', 'done'];
  const DONE_L = { delivery: 'تم التوصيل', pickup: 'تم الاستلام', dinein: 'تم التقديم', preorder: 'تم التقديم' };
  const SL = (s, t) => s === 'done' ? DONE_L[t] : ST(s);
  function nextBtn(o) {
    if (['done', 'cancelled'].includes(o.status)) return '';
    const f = FLOW(o.type), n = f[f.indexOf(o.status) + 1]; if (!n) return '';
    const label = { confirmed: 'تأكيد', cooking: 'للمطبخ', ready: 'جاهز', out: 'مع الدليفري', arriving: 'على وصول', done: DONE_L[o.type] }[n];
    return `<button type="button" class="b b-sm b-main" data-next="${o.id}" data-s="${n}">${label} ←</button>`;
  }
  async function setStatus(id, s, extra = {}) {
    if (s === 'cooking' && extra.run === undefined) { const r = window.prompt('رقم التشغيل في المطبخ (اختياري)', ''); if (r === null) return; extra.run = r.trim(); }
    try {
      const j = await api('order.status', Object.assign({ id, status: s }, extra));
      let msg = `طلب #${j.order.no}: ${SL(s, j.order.type)}`;
      if (j.loyalty && (j.loyalty.points || j.loyalty.reward)) msg += ` · العميل كسب ${j.loyalty.points} نقطة${j.loyalty.reward ? ' + هدية ' + j.loyalty.reward : ''}`;
      const el = toast(esc(msg) + (j.wa ? `<br><a class="b b-sm b-wa" style="margin-top:6px" target="_blank" rel="noopener" href="${esc(j.wa)}">ابعت التحديث للعميل على واتساب</a>` : ''), '', '✔');
      if (!$('#modal').hidden && $('#odBox')) openOrder(id, j.order); else VIEWS[view](true);
      return j;
    } catch (e) { fail(e); }
  }

  async function openOrder(id, o) {
    if (!o) { const j = await api('orders', undefined, qs({ status: '', q: '' })); o = j.rows.find(x => x.id === id); if (!o) return fail('الطلب مش موجود أو مش ضمن فرعك'); }
    if (!o.seen) api('seen', { kind: 'orders', ids: [o.id] }).catch(() => {});
    const f = FLOW(o.type), cur = f.indexOf(o.status);
    const m = modal(`<div id="odBox"><h2>طلب #${esc(o.no)} ${chip(o.status, SL(o.status, o.type))}</h2>
      <div class="flow no-print">${f.map((s, i) => `<button type="button" class="b ${i === cur ? 'cur' : i < cur ? 'past' : ''}" data-s="${s}">${i + 1}. ${SL(s, o.type)}</button>`).join('')}</div>
      ${o.type === 'delivery' ? `<div class="row no-print" style="margin-top:10px" id="drvRow"></div>` : ''}
      <hr class="s">
      <div class="od">
        <div><h3 style="margin-bottom:8px">الأصناف</h3><div class="od-lines">${o.items.map((l, i) => `<div class="od-line"><input type="number" min="0" max="50" value="${l.qty}" data-qi="${i}" class="no-print"><span><b>${esc(l.nameAr)}</b>${l.ch ? `<br><small>↳ ${esc(l.ch.nameAr)}</small>` : ''}${(l.add || []).length ? `<br><small>+ ${l.add.map(a => esc(a.nameAr)).join('، ')}</small>` : ''}${l.note ? `<br><small style="color:var(--acc)">📝 ${esc(l.note)}</small>` : ''}</span><span class="num">${fmt(l.price * l.qty)}</span></div>`).join('')}</div>
          <div class="od-tot"><div><span>المجموع</span><b class="num">${fmt(o.subtotal)}</b></div>${(o.discounts || []).map(d => `<div style="color:var(--ok)"><span>${esc(d.labelAr)}</span><b class="num">− ${fmt(d.amount)}</b></div>`).join('')}
            ${o.service ? `<div><span>خدمة</span><b class="num">${fmt(o.service)}</b></div>` : ''}${o.vat ? `<div><span>ضريبة</span><b class="num">${fmt(o.vat)}</b></div>` : ''}${o.delivery ? `<div><span>توصيل</span><b class="num">${fmt(o.delivery)}</b></div>` : ''}
            <div class="t"><span>الإجمالي</span><b class="num">${fmt(o.total)} EGP</b></div></div>
          <div class="card no-print" style="margin-top:12px"><h3>خصم من الإدارة / تعديل</h3><div class="row" ${ME.sections.includes('discount') ? '' : 'hidden'}><select name="mType" style="width:auto"><option value="fixed">مبلغ EGP</option><option value="percent">نسبة %</option></select><input name="mValue" type="number" min="0" placeholder="القيمة" style="width:110px"><input name="mReason" placeholder="السبب (اختياري)" style="flex:1;min-width:140px"></div>
            <div class="row" style="margin-top:8px"><button type="button" class="b b-main" id="saveOrder">حفظ التعديلات</button><span class="muted">تعديل الكميات بيعيد حساب الخدمة والضريبة تلقائيًا</span></div></div>
        </div>
        <div><div class="card"><dl class="kv"><dt>الفرع</dt><dd>${esc(BR(o.branch))}</dd><dt>النوع</dt><dd>${esc(TY(o.type))}${o.table ? ' · ترابيزة <b>' + esc(o.table) + '</b>' : ''}</dd><dt>الوقت</dt><dd class="num">${dt(o.at)}</dd>
            ${o.when ? `<dt>الميعاد</dt><dd>${o.when === 'arrival' ? 'على وصول العميل (ميعاد الحجز)' : esc(o.when)}</dd>` : ''}${o.guests ? `<dt>الأشخاص</dt><dd>${o.guests}</dd>` : ''}
            <dt>العميل</dt><dd>${esc(o.name)}</dd>${o.phone ? `<dt>الموبايل</dt><dd><a class="num" href="tel:${esc(o.phone)}">${esc(o.phone)}</a></dd>` : ''}${o.email ? `<dt>الإيميل</dt><dd class="num">${esc(o.email)}</dd>` : ''}
            ${o.address ? `<dt>العنوان</dt><dd>${esc(o.area ? o.area + ' · ' : '')}${esc(o.address)}</dd>` : ''}<dt>الدفع</dt><dd>${{ cash: 'كاش', card: 'فيزا عند الاستلام', cardOnDelivery: 'فيزا عند الاستلام', instapay: 'InstaPay', vodafone: 'Vodafone Cash', online: 'أونلاين' }[o.payment] || '—'}</dd>${o.giftUsed ? `<dt>كارت هدية</dt><dd class="num">${esc(o.gift || '')} − ${fmt(o.giftUsed)}</dd><dt>المطلوب</dt><dd class="num"><b>${fmt(o.due)}</b></dd>` : ''}${o.zone ? `<dt>المنطقة</dt><dd>${esc(o.zone)}</dd>` : ''}
            ${o.coupon ? `<dt>الكود</dt><dd class="num">${esc(o.coupon)}</dd>` : ''}${o.pointsUsed ? `<dt>نقاط</dt><dd>${o.pointsUsed}</dd>` : ''}${o.notes ? `<dt>ملاحظات</dt><dd style="color:var(--acc)">${esc(o.notes)}</dd>` : ''}</dl></div>${o.allergy ? `<div class="allergy-flag">⚠️ حساسية: ${esc(o.allergy)}</div>` : ''}<div id="v3Order"></div>
          <label class="f no-print" style="margin-top:10px">رسالة للعميل تظهر في صفحة التتبع<input name="staffNote" value="${esc(o.staffNote || '')}" placeholder="مثلاً: الطلب هيتأخر 10 دقايق"></label>
          <label class="f no-print" style="margin-top:8px">الوقت المتوقع (دقيقة)<input name="eta" type="number" min="0" value="${o.eta || ''}"></label>
          <div class="row no-print" style="margin-top:10px">${o.phone ? `<a class="b b-wa" target="_blank" rel="noopener" href="https://wa.me/${esc(waNum(o.phone))}?text=${encodeURIComponent(`أهلاً ${o.name}، بخصوص طلبك من Tasty Bites رقم #${o.no}: `)}">واتساب العميل</a>` : ''}<a class="b" href="../track.php?k=${esc(o.track)}" target="_blank" rel="noopener">صفحة التتبع</a><button class="b" type="button" data-print="receipt">🖨 فاتورة</button><button class="b" type="button" data-print="kitchen">🍳 تيكت المطبخ</button>${o.status !== 'cancelled' ? '<button class="b b-bad" type="button" id="cancelOrder">إلغاء الطلب</button>' : ''}</div>
          <h3 style="margin-top:14px">مسار الطلب</h3>${o.run ? `<p class="muted">رقم التشغيل: <b class="num">${esc(o.run)}</b></p>` : ''}<ol class="tl">${(o.history || []).map((h, i, a) => { const t0 = i ? new Date(a[i - 1].at) : new Date(o.at), dm = Math.max(0, Math.round((new Date(h.at) - t0) / 60000)); return `<li class="${h.s === 'cancelled' ? 'x' : ''}"><b>${SL(h.s, o.type)}</b><span class="num">${dt(h.at)}</span><small>${esc(h.by || '')}${i ? ` · +${dm} د` : ''}</small></li>`; }).join('')}</ol>
        </div></div></div>`);
    $$('.flow [data-s]', m).forEach(b => b.onclick = () => setStatus(o.id, b.dataset.s));
    if (window.ZA3) window.ZA3.orderExtras(o, m);
    const co = $('#cancelOrder', m); if (co) co.onclick = () => { if (co.dataset.sure) setStatus(o.id, 'cancelled'); else { co.dataset.sure = 1; co.textContent = 'اضغط تاني للتأكيد'; } };
    $('#saveOrder', m).onclick = async () => {
      try {
        const body = { id: o.id, qty: $$('[data-qi]', m).map(i => +i.value), staffNote: $('[name=staffNote]', m).value, eta: $('[name=eta]', m).value };
        const mv = +$('[name=mValue]', m).value; if (mv > 0) body.manual = { type: $('[name=mType]', m).value, value: mv, reason: $('[name=mReason]', m).value };
        const j = await api('order.update', body); ok('اتحفظ'); openOrder(o.id, j.order); VIEWS[view](true);
      } catch (e) { fail(e); }
    };
  }
  const waNum = p => { const d = String(p).replace(/\D/g, ''); return d.length === 11 && d[0] === '0' ? '2' + d : d; };

  /* ---------- reservations ---------- */
  let rFilter = { branch: '', status: 'upcoming', date: '', q: '' };
  const RS = { awaiting_deposit: 'مستني العربون', waitlist: 'قائمة انتظار', pending: 'بانتظار التأكيد', confirmed: 'مؤكد', seated: 'في المطعم', done: 'تمت الزيارة', cancelled: 'ملغي', noshow: 'لم يحضر' };
  VIEWS.res = async (silent) => {
    const j = await api('res', undefined, qs(rFilter));
    if (!silent || !$('#rTools')) $('#view').innerHTML = `<div class="toolbar" id="rTools">${brSelect(rFilter.branch)}
        <select name="status"><option value="upcoming">الجاية</option><option value="">الكل</option>${Object.entries(RS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
        <input type="date" name="date"><input type="search" name="q" placeholder="بحث: كود، اسم، موبايل"><button class="b b-main" type="button" id="newRes">+ حجز يدوي</button></div><div id="rBody"></div>`;
    const tools = $('#rTools');
    $$('[name]', tools).forEach(el => { if (el.name in rFilter) el.value = rFilter[el.name]; el.oninput = () => { rFilter[el.name] = el.value; clearTimeout(el._t); el._t = setTimeout(() => VIEWS.res(true), 300); }; });
    $('#newRes').onclick = newResModal;
    const unseen = j.rows.filter(r => !r.seen).map(r => r.id); if (unseen.length) api('seen', { kind: 'res', ids: unseen }).catch(() => {});
    $('#rBody').innerHTML = j.rows.length ? `<div class="tw"><table class="t"><thead><tr><th>الميعاد</th><th>العميل</th><th>الفرع</th><th>أشخاص</th><th>الترابيزة</th><th>طلب مسبق</th><th>الحالة</th><th></th></tr></thead><tbody>${j.rows.map(r => `<tr>
        <td class="num"><b>${esc(r.date)}</b><br>${esc(r.time)}</td><td>${esc(r.name)} ${r.seen ? '' : '<span class="chip s-new">جديد</span>'}<br><small class="muted num">${esc(r.phone)} · ${esc(r.code)}</small>${r.occasion ? `<br><small style="color:var(--acc)">🎉 ${esc(r.occasion)}</small>` : ''}${r.notes ? `<br><small class="muted">📝 ${esc(r.notes)}</small>` : ''}${r.seating ? `<br><small class="muted">🪑 ${esc({ indoor: 'داخلي', outdoor: 'خارجي', view: 'إطلالة', private: 'مكان هادي' }[r.seating] || r.seating)}</small>` : ''}</td>
        <td>${esc(BR(r.branch))}</td><td class="num">${r.guests}</td><td><input data-tbl="${r.id}" value="${esc(r.table || '')}" placeholder="—" style="width:70px;min-height:34px"></td>
        <td>${r.order ? `<a href="#orders/${r.order.id}" class="chip s-${r.order.status}">#${esc(r.order.no)} · ${fmt(r.order.total)}</a>` : '<span class="muted">—</span>'}</td>
        <td>${chip(r.status, RS[r.status])}${r.deposit ? `<br><small class="dep dep-${esc(r.deposit.status)}">عربون ${fmt(r.deposit.amount)} · ${{ awaiting: 'لسه ماتحوّلش', review: 'إيصال للمراجعة', verified: 'مؤكد ✔', rejected: 'مرفوض' }[r.deposit.status] || ''}</small>` : ''}${(r.extras || []).length ? `<br><small style="color:var(--acc)">✨ ${r.extras.map(e => esc(e.nameAr)).join('، ')}</small>` : ''}</td>
        <td><div class="row">${r.deposit && r.deposit.status === 'review' ? `<button class="b b-sm b-main" data-dep="${r.id}">مراجعة العربون</button>` : ''}${r.status === 'waitlist' ? `<button class="b b-sm b-ok" data-promote="${r.id}">ترابيزة فضيت</button>` : ''}${r.status === 'pending' ? `<button class="b b-sm b-ok" data-rs="${r.id}" data-v="confirmed">تأكيد</button>` : ''}${r.status === 'confirmed' ? `<button class="b b-sm b-ok" data-rs="${r.id}" data-v="seated">وصل</button>` : ''}${r.status === 'seated' ? `<button class="b b-sm" data-rs="${r.id}" data-v="done">انتهت</button>` : ''}
          ${['pending', 'confirmed', 'awaiting_deposit', 'waitlist'].includes(r.status) ? `<button class="b b-sm" data-rs="${r.id}" data-v="noshow">لم يحضر</button><button class="b b-sm b-bad" data-rs="${r.id}" data-v="cancelled">إلغاء</button>` : ''}
          <a class="b b-sm b-wa" target="_blank" rel="noopener" href="https://wa.me/${esc(waNum(r.phone))}?text=${encodeURIComponent(`أهلاً ${r.name}، بخصوص حجزك في Tasty Bites يوم ${r.date} الساعة ${r.time}: `)}">واتساب</a></div></td></tr>`).join('')}</tbody></table></div>` : '<div class="card empty">مفيش حجوزات بالفلتر ده</div>';
    $$('[data-rs]').forEach(b => b.onclick = async () => {
      try { const x = await api('res.update', { id: b.dataset.rs, status: b.dataset.v });
        const el = toast(`حجز ${esc(x.res.code)}: ${RS[x.res.status]}${x.res.status === 'confirmed' ? '<br>اتسجلت رسالة التأكيد + لينك الطلب المسبق للعميل' : ''}${x.res.status === 'confirmed' ? `<br><a class="b b-sm b-wa" style="margin-top:6px" target="_blank" rel="noopener" href="${esc(x.wa)}">ابعت التأكيد على واتساب</a>` : ''}`, '', '✔');
        VIEWS.res(true); } catch (e) { fail(e); }
    });
    if (window.ZA3) window.ZA3.resExtras(j.rows);
    $$('[data-tbl]').forEach(i => i.onchange = () => api('res.update', { id: i.dataset.tbl, table: i.value }).then(() => ok('اتحفظ رقم الترابيزة')).catch(fail));
  };
  function newResModal() {
    const m = modal(`<h2>حجز يدوي (تليفون / حضوري)</h2><div class="grid g2" id="nr">
      <label class="f">الفرع${brSelect('', false)}</label><label class="f">الاسم<input name="name"></label>
      <label class="f">الموبايل<input name="phone" dir="ltr"></label><label class="f">الإيميل (اختياري)<input name="email" dir="ltr"></label>
      <label class="f">التاريخ<input type="date" name="date" value="${today()}"></label><label class="f">الساعة<input type="time" name="time" value="20:00"></label>
      <label class="f">عدد الأشخاص<input type="number" name="guests" value="4" min="1"></label><label class="f">المناسبة<input name="occasion"></label>
      <label class="f" style="grid-column:1/-1">ملاحظات<input name="notes"></label></div><div class="row" style="margin-top:14px"><button class="b b-main" id="nrSave">حفظ الحجز</button><span class="muted">العميل هيوصله رسالة الاستلام ولينك الطلب المسبق</span></div>`, true);
    $('#nrSave', m).onclick = async () => { try { const d = formData($('#nr', m)); const j = await api('res.create', d); ok('اتسجل الحجز ' + j.res.code); closeModal(); VIEWS.res(); } catch (e) { fail(e); } };
  }

  /* ---------- tables + calls ---------- */
  let tBranch = '';
  VIEWS.tables = async (silent) => {
    const j = await api('tables');
    const brs = ME.me.branch ? [ME.me.branch] : [...new Set(j.tables.map(t => t.branch))];
    if (!tBranch || !brs.includes(tBranch)) tBranch = brs[0] || (ME.branches[0] || {}).id;
    const calls = j.calls.filter(c => c.status !== 'done');
    const unseen = calls.filter(c => !c.seen).map(c => c.id); if (unseen.length) api('seen', { kind: 'calls', ids: unseen }).catch(() => {});
    const KL = { waiter: ['🙋', 'نداء ويتر'], bill: ['🧾', 'طلب الحساب'], water: ['💧', 'مياه'], napkins: ['🧻', 'مناديل'], clean: ['🧹', 'تنظيف'], cutlery: ['🍴', 'أدوات أكل'], other: ['💬', 'طلب خاص'] };
    const list = j.tables.filter(t => t.branch === tBranch);
    $('#view').innerHTML = `
      <div class="card" style="margin-bottom:14px"><h3><span class="grow">🔔 نداءات الويتر المفتوحة</span><span class="muted">بتتحدث تلقائيًا</span></h3>
        <div class="calls-list">${calls.length ? calls.map(c => `<div class="call ${c.status}"><span class="big">${KL[c.kind][0]}</span><div class="grow"><b>ترابيزة ${esc(c.table)} · ${KL[c.kind][1]}</b><br><small class="muted">${esc(BR(c.branch))} · ${ago(c.at)}${c.note ? ' · ' + esc(c.note) : ''}${c.pay ? ' · الدفع: ' + esc({ cash: 'كاش', card: 'فيزا', instapay: 'InstaPay' }[c.pay]) : ''}</small></div>
          ${c.status === 'open' ? `<button class="b b-sm b-main" data-call="${c.id}" data-v="ack">جاي حالًا ✋</button>` : `<span class="chip s-confirmed">العميل شايف: جاي حالًا · ${esc((c.by || '').split(' (')[0])}</span>`}<button class="b b-sm b-ok" data-call="${c.id}" data-v="done">تم</button></div>`).join('') : '<p class="muted">مفيش نداءات دلوقتي ✔</p>'}</div></div>
      <div class="toolbar">${ME.me.branch ? `<span class="chip">${esc(BR(tBranch))}</span>` : `<div class="seg">${brs.map(b => `<button type="button" data-tb="${b}" class="${b === tBranch ? 'on' : ''}">${esc(BR(b))}</button>`).join('')}</div>`}
        <span class="grow"></span><button class="b" id="addT">+ ترابيزة</button><button class="b" id="bulkT">+ مجموعة ترابيزات</button><button class="b b-main" id="printQR">🖨 طباعة كروت QR</button></div>
      <div class="tgrid">${list.map(t => { const act = j.active[t.id] || [], call = calls.find(c => c.tableId === t.id);
        return `<div class="tc ${act.length ? 'busy' : ''} ${call ? 'call' : ''} ${t.active ? '' : 'off'}"><div class="row"><b>${esc(t.name)}</b><span class="grow"></span><small class="muted">${t.seats} كراسي${t.zone ? ' · ' + esc({ indoor: 'داخلي', outdoor: 'خارجي' }[t.zone] || t.zone) : ''}</small></div>
          ${act.length ? act.map(o => `<a href="#orders/${o.id}" class="chip s-${o.status}">#${esc(o.no)} · ${ST(o.status)}</a>`).join('') : `<small class="muted">${t.active ? 'فاضية' : 'متوقفة'}</small>`}
          <div class="acts"><button class="b b-sm" data-qr="${t.id}">QR</button><button class="b b-sm" data-edit="${t.id}">تعديل</button></div></div>`; }).join('') || '<p class="muted">مفيش ترابيزات للفرع ده. اضغط "+ مجموعة ترابيزات".</p>'}</div>
      <p class="hint" style="margin-top:12px">كل ترابيزة ليها QR بكود سري خاص بيها. الزبون يمسحه → يطلب خدمة بضغطة (ويتر، مياه، مناديل، أدوات أكل، تنظيف، الحساب). أول ما تضغط "جاي حالًا" العميل بيشوفها على موبايله فورًا. لو كارت اتسرق أو اتصور، اعمل "كود جديد" والقديم يقف فورًا.</p>`;
    $$('[data-tb]').forEach(b => b.onclick = () => { tBranch = b.dataset.tb; VIEWS.tables(); });
    $$('[data-call]').forEach(b => b.onclick = () => api('call.update', { id: b.dataset.call, status: b.dataset.v }).then(() => VIEWS.tables(true)).catch(fail));
    const tbl = id => j.tables.find(t => t.id === id);
    $$('[data-edit]').forEach(b => b.onclick = () => tableModal(tbl(b.dataset.edit)));
    $$('[data-qr]').forEach(b => b.onclick = () => qrSheet([tbl(b.dataset.qr)]));
    $('#addT').onclick = () => tableModal({ branch: tBranch, seats: 4, active: true });
    $('#bulkT').onclick = () => { const m = modal(`<h2>إضافة مجموعة ترابيزات · ${esc(BR(tBranch))}</h2><label class="f">العدد<input type="number" id="bulkN" value="10" min="1" max="200"></label><p class="hint">بتتضاف بأرقام بعد آخر رقم موجود، وكل واحدة بكود QR خاص.</p><button class="b b-main" id="bulkGo" style="margin-top:10px">إضافة</button>`, true);
      $('#bulkGo', m).onclick = () => api('table.bulk', { branch: tBranch, count: +$('#bulkN', m).value }).then(() => { closeModal(); ok('اتضافت'); VIEWS.tables(); }).catch(fail); };
    $('#printQR').onclick = () => qrSheet(list.filter(t => t.active));
  };
  function tableModal(t) {
    const m = modal(`<h2>${t.id ? 'تعديل ترابيزة ' + esc(t.name) : 'ترابيزة جديدة'}</h2><div class="grid g2" id="tf">
      <label class="f">الفرع${brSelect(t.branch, false)}</label><label class="f">الرقم / الاسم<input name="name" value="${esc(t.name || '')}"></label>
      <label class="f">عدد الكراسي<input type="number" name="seats" value="${t.seats || 4}"></label><label class="f">المكان<select name="zone"><option value="">—</option><option value="indoor" ${t.zone === 'indoor' ? 'selected' : ''}>داخلي</option><option value="outdoor" ${t.zone === 'outdoor' ? 'selected' : ''}>خارجي / تراس</option></select></label>
      <label class="chk"><input type="checkbox" name="active" ${t.active !== false ? 'checked' : ''}> شغالة (الـ QR بيفتح)</label></div>
      <div class="row" style="margin-top:14px"><button class="b b-main" id="tSave">حفظ</button>${t.id ? `<button class="b" id="tRegen">كود QR جديد</button><button class="b b-bad" id="tDel">حذف</button>` : ''}</div>`, true);
    $('#tSave', m).onclick = () => api('table.save', { row: Object.assign({ id: t.id }, formData($('#tf', m))) }).then(() => { closeModal(); ok('اتحفظ'); VIEWS.tables(); }).catch(fail);
    if (t.id) {
      $('#tRegen', m).onclick = () => api('table.regen', { id: t.id }).then(() => { closeModal(); ok('اتعمل كود جديد، اطبع الكارت تاني'); VIEWS.tables(); }).catch(fail);
      $('#tDel', m).onclick = e => { if (!e.target.dataset.sure) { e.target.dataset.sure = 1; e.target.textContent = 'تأكيد الحذف'; return; } api('table.delete', { id: t.id }).then(() => { closeModal(); VIEWS.tables(); }).catch(fail); };
    }
  }
  function qrSheet(list) {
    if (!list.length) return fail('مفيش ترابيزات');
    const url = t => ME.site + 'table.php?t=' + t.code;
    const img = t => { const q = qrcode(0, 'M'); q.addData(url(t)); q.make(); return q.createDataURL(6, 2); };
    modal(`<div class="row no-print" style="margin-bottom:12px"><h2 class="grow" style="margin:0">كروت QR · ${esc(BR(list[0].branch))}</h2><button class="b b-main" onclick="window.print()">🖨 طباعة</button></div>
      <div class="qr-sheet">${list.map(t => `<div class="qr-card"><img class="lg" src="../assets/img/logo-navy.svg" alt=""><small>TASTY BITES · ${esc(BR(t.branch))}</small><img class="qr" src="${img(t)}" alt="QR"><div class="tn">ترابيزة ${esc(t.name)}</div><small>امسح الكود: المنيو · اطلب · نادي الويتر<br>Scan to order · call your waiter</small><a class="no-print" href="${esc(url(t))}" target="_blank" rel="noopener" style="font-size:11px;color:#a8612f">تجربة اللينك</a></div>`).join('')}</div>`);
  }

  /* ---------- menu ---------- */
  let mCat = '', mQ = '';
  VIEWS.menu = async () => {
    const j = await api('menu'); const branchOnly = !!ME.me.branch;
    if (!mCat || !j.cats.some(c => c.id === mCat)) mCat = (j.cats[0] || {}).id;
    const paint = () => {
      const items = j.items.filter(it => mQ ? (it.nameAr + ' ' + it.nameEn).toLowerCase().includes(mQ.toLowerCase()) : it.cat === mCat);
      $('#view').innerHTML = `<div class="toolbar"><select id="mCat">${j.cats.map(c => `<option value="${c.id}" ${c.id === mCat ? 'selected' : ''}>${esc(c.nameAr)} (${j.items.filter(i => i.cat === c.id).length})${c.visible ? '' : ' · مخفي'}</option>`).join('')}</select>
        <input type="search" id="mQ" placeholder="بحث في كل المنيو" value="${esc(mQ)}"><span class="grow"></span>${branchOnly ? '' : `<button class="b" id="catEdit">تعديل القسم</button><button class="b" id="catNew">+ قسم</button><button class="b b-main" id="itNew">+ صنف</button>`}</div>
        ${branchOnly ? `<div class="note" style="margin-bottom:12px">كمدير فرع ${esc(BR(ME.me.branch))}: تقدر توقف أي صنف خلص عندك في فرعك بس (الفروع التانية مش بتتأثر). الأسعار والأصناف بيعدلها المدير العام.</div>` : ''}
        <div class="card" style="padding:0">${items.map(it => { const offHere = branchOnly && (it.offAt || []).includes(ME.me.branch);
          return `<div class="mrow ${(it.available && it.visible && !offHere) ? '' : 'off'}">${it.image ? `<img src="../${esc(it.image)}" alt="" loading="lazy">` : '<span class="ph"></span>'}
            <div class="nm"><b>${esc(it.nameAr)} ${it.signature ? '<span class="chip">مميز</span>' : ''}${it.chef ? '<span class="chip">ترشيح الشيف</span>' : ''}${it.sale ? '<span class="chip s-cooking">عرض</span>' : ''}</b><small>${esc(it.nameEn)}${(it.offAt || []).length && !branchOnly ? ' · متوقف في: ' + it.offAt.map(BR).join('، ') : ''}</small></div>
            <div class="pr">${it.sale ? `<s class="muted">${fmt(it.price)}</s> ${fmt(it.sale)}` : fmt(it.price)}${it.price2 ? ` / ${fmt(it.price2)}` : ''}</div>
            <div class="row">${branchOnly ? `<label class="sw" title="متاح في فرعي"><input type="checkbox" data-here="${it.id}" ${offHere ? '' : 'checked'}><span></span></label>` : `<label class="sw" title="متاح"><input type="checkbox" data-av="${it.id}" ${it.available ? 'checked' : ''}><span></span></label><button class="b b-sm" data-it="${it.id}">تعديل</button>`}</div></div>`; }).join('') || '<p class="empty">مفيش أصناف</p>'}</div>`;
      $('#mCat').onchange = e => { mCat = e.target.value; mQ = ''; paint(); };
      $('#mQ').oninput = e => { mQ = e.target.value; clearTimeout(e.target._t); e.target._t = setTimeout(() => { paint(); const q = $('#mQ'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }, 300); };
      $$('[data-av]').forEach(c => c.onchange = () => api('item.save', { row: { id: c.dataset.av, available: c.checked } }).then(r => { Object.assign(j.items.find(i => i.id === r.row.id), r.row); ok(c.checked ? 'الصنف متاح' : 'الصنف اتوقف في كل الفروع'); paint(); }).catch(fail));
      $$('[data-here]').forEach(c => c.onchange = () => api('item.save', { row: { id: c.dataset.here, offHere: !c.checked } }).then(r => { Object.assign(j.items.find(i => i.id === r.row.id), r.row); ok(c.checked ? 'متاح في فرعك' : 'اتوقف في فرعك'); paint(); }).catch(fail));
      $$('[data-it]').forEach(b => b.onclick = () => itemModal(j.items.find(i => i.id === b.dataset.it), j));
      if (!branchOnly) {
        $('#itNew').onclick = () => itemModal({ cat: mCat, available: true, visible: true }, j);
        $('#catNew').onclick = () => catModal({}, j);
        $('#catEdit').onclick = () => catModal(j.cats.find(c => c.id === mCat), j);
      }
    };
    paint();
  };
  function itemModal(it, j) {
    const m = modal(`<h2>${it.id ? 'تعديل: ' + esc(it.nameAr) : 'صنف جديد'}</h2><div class="grid g2" id="itf">
      <label class="f">الاسم بالعربي<input name="nameAr" value="${esc(it.nameAr || '')}"></label><label class="f">الاسم بالإنجليزي<input name="nameEn" value="${esc(it.nameEn || '')}" dir="ltr"></label>
      <label class="f">الوصف بالعربي<textarea name="descAr">${esc(it.descAr || '')}</textarea></label><label class="f">الوصف بالإنجليزي<textarea name="descEn" dir="ltr">${esc(it.descEn || '')}</textarea></label>
      <label class="f">القسم<select name="cat">${j.cats.map(c => `<option value="${c.id}" ${c.id === it.cat ? 'selected' : ''}>${esc(c.nameAr)}</option>`).join('')}</select></label>
      <label class="f">السعر EGP<input type="number" name="price" value="${it.price || ''}" min="0"></label>
      <label class="f">سعر ثاني (مثلاً رول) — اختياري<input type="number" name="price2" value="${it.price2 || ''}" min="0"></label><label class="f">اسم السعر الثاني<input name="price2Ar" value="${esc(it.price2Ar || '')}" placeholder="رول"></label>
      <label class="f">سعر العرض (اختياري)<input type="number" name="sale" value="${it.sale || ''}" min="0"></label>
      <div class="row"><label class="f" style="flex:1">العرض من<input type="date" name="saleFrom" value="${esc(it.saleFrom || '')}"></label><label class="f" style="flex:1">إلى<input type="date" name="saleTo" value="${esc(it.saleTo || '')}"></label></div>
      <div class="f" style="grid-column:1/-1">الصورة<div class="row"><img id="itImg" src="${it.image ? '../' + esc(it.image) : ''}" style="width:72px;height:72px;border-radius:12px;object-fit:cover;background:var(--bg2)" alt=""><input type="hidden" name="image" value="${esc(it.image || '')}"><input type="file" id="itFile" accept="image/jpeg,image/png,image/webp" style="flex:1"></div></div>
      <div class="row" style="grid-column:1/-1"><label class="chk"><input type="checkbox" name="available" ${it.available !== false ? 'checked' : ''}> متاح للطلب</label><label class="chk"><input type="checkbox" name="visible" ${it.visible !== false ? 'checked' : ''}> ظاهر في المنيو</label><label class="chk"><input type="checkbox" name="signature" ${it.signature ? 'checked' : ''}> طبق مميز</label><label class="chk"><input type="checkbox" name="chef" ${it.chef ? 'checked' : ''}> ترشيح الشيف</label></div>
      <label class="f">تاجات (مفصولة بفاصلة)<input name="tags" value="${esc((it.tags || []).join(', '))}" placeholder="sig, pop, veg, spicy, new, share"></label><div class="hint" style="align-self:end">sig طبق Tasty Bites المميز · pop الأكثر طلبًا · veg نباتي · spicy حار · new جديد · share للمشاركة</div>
      <label class="f">الإضافات (كل سطر: عربي | English | السعر)<textarea name="addonsText" rows="4" dir="auto">${esc((it.addons || []).map(a => `${a.nameAr} | ${a.nameEn} | ${a.price}`).join('\n'))}</textarea></label>
      <label class="f">اختيار إجباري (أول سطر: العنوان | Title، وبعده سطر لكل اختيار)<textarea name="choiceText" rows="4" dir="auto">${esc(it.choice ? [`${it.choice.nameAr} | ${it.choice.nameEn}`].concat(it.choice.opts.map(o => `${o.nameAr} | ${o.nameEn}`)).join('\n') : '')}</textarea></label>
      <div class="f" style="grid-column:1/-1">متوقف في الفروع دي فقط:<div class="row">${ME.branches.map(b => `<label class="chk"><input type="checkbox" name="offAt" data-multi="1" value="${b.id}" ${(it.offAt || []).includes(b.id) ? 'checked' : ''}> ${esc(b.nameAr)}</label>`).join('')}</div></div>
    </div><div class="row" style="margin-top:14px"><button class="b b-main" id="itSave">حفظ</button>${it.id ? '<button class="b b-bad" id="itDel">حذف الصنف</button>' : ''}</div>`);
    $('#itFile', m).onchange = async e => {
      const f = e.target.files[0]; if (!f) return; const fd = new FormData(); fd.append('file', f);
      try { const r = await fetch('api.php?a=upload', { method: 'POST', headers: { 'X-CSRF': CSRF }, body: fd }); const x = await r.json(); if (!x.ok) throw new Error(x.msg); $('[name=image]', m).value = x.url; $('#itImg', m).src = '../' + x.url; ok('اترفعت الصورة'); } catch (err) { fail(err); }
    };
    $('#itSave', m).onclick = () => { const d = formData($('#itf', m)); d.offAt = d.offAt || []; if (d.price2 && !d.price2Ar) d.price2Ar = 'رول'; if (d.price2) { d.priceLabelAr = d.priceLabelAr || 'فطيرة'; }
      api('item.save', { row: Object.assign({ id: it.id }, d) }).then(() => { closeModal(); ok('اتحفظ الصنف، والتعديل ظاهر على الموقع فورًا'); VIEWS.menu(); }).catch(fail); };
    const del = $('#itDel', m); if (del) del.onclick = () => { if (!del.dataset.sure) { del.dataset.sure = 1; del.textContent = 'تأكيد الحذف'; return; } api('item.delete', { id: it.id }).then(() => { closeModal(); VIEWS.menu(); }).catch(fail); };
  }
  function catModal(c, j) {
    const m = modal(`<h2>${c.id ? 'تعديل قسم' : 'قسم جديد'}</h2><div class="grid g2" id="cf"><label class="f">الاسم بالعربي<input name="nameAr" value="${esc(c.nameAr || '')}"></label><label class="f">الاسم بالإنجليزي<input name="nameEn" value="${esc(c.nameEn || '')}"></label>
      <label class="f">ملاحظة بالعربي<input name="noteAr" value="${esc(c.noteAr || '')}"></label><label class="f">ملاحظة بالإنجليزي<input name="noteEn" value="${esc(c.noteEn || '')}"></label>
      <label class="f">الترتيب<input type="number" name="order" value="${c.order || ''}"></label><label class="chk"><input type="checkbox" name="visible" ${c.visible !== false ? 'checked' : ''}> ظاهر</label></div><button class="b b-main" id="cSave" style="margin-top:14px">حفظ</button>`, true);
    $('#cSave', m).onclick = () => api('cat.save', { row: Object.assign({ id: c.id }, formData($('#cf', m))) }).then(r => { mCat = r.row.id; closeModal(); ok('اتحفظ'); VIEWS.menu(); }).catch(fail);
  }

  /* ---------- branches ---------- */
  VIEWS.branches = async () => {
    const j = await api('branches');
    $('#view').innerHTML = `<div class="toolbar"><span class="grow hint">من هنا تفتح/تقفل الطلب أونلاين لكل فرع، التوصيل والاستلام، رسوم التوصيل، الحد الأدنى، وقت التجهيز، وإيميل الفرع اللي بتوصله إشعارات الطلبات.</span><button class="b b-main" id="brNew">+ فرع</button></div>
      <div class="grid g2">${j.rows.map(b => `<div class="card"><h3><span class="grow">${esc(b.nameAr)} <small class="muted">${esc(b.cityAr)}</small></span>${b.active ? '<span class="chip s-done">نشط</span>' : '<span class="chip s-cancelled">متوقف</span>'}</h3>
        <div class="row" style="gap:6px">${b.online ? '<span class="chip">طلب أونلاين</span>' : ''}${b.delivery ? '<span class="chip">توصيل</span>' : ''}${b.pickup ? '<span class="chip">استلام</span>' : ''}${b.reservations ? '<span class="chip">حجز</span>' : ''}${b.dinein ? '<span class="chip">QR ترابيزات</span>' : ''}${b.busy ? '<span class="chip s-new">مزدحم</span>' : ''}</div>
        <p class="muted" style="margin:8px 0">${esc(b.addrAr)} · <span class="num">${esc(b.phone || '')}</span></p><p class="muted">توصيل ${fmt(b.deliveryFee)} EGP · أقل طلب ${fmt(b.minOrder)} · تجهيز ${b.prepMin} د</p>
        <button class="b b-sm" data-br="${b.id}" style="margin-top:10px">تعديل</button></div>`).join('')}</div>`;
    $$('[data-br]').forEach(x => x.onclick = () => branchModal(j.rows.find(b => b.id === x.dataset.br)));
    $('#brNew').onclick = () => branchModal({ active: false, pickup: true, reservations: true, dinein: true, prepMin: 35 });
  };
  function branchModal(b) {
    const ck = (n, l) => `<label class="chk"><input type="checkbox" name="${n}" ${b[n] ? 'checked' : ''}> ${l}</label>`;
    const m = modal(`<h2>${b.id ? 'فرع ' + esc(b.nameAr) : 'فرع جديد'}</h2><div class="grid g2" id="bf">
      <label class="f">الاسم بالعربي<input name="nameAr" value="${esc(b.nameAr || '')}"></label><label class="f">الاسم بالإنجليزي<input name="nameEn" value="${esc(b.nameEn || '')}"></label>
      <label class="f">المدينة بالعربي<input name="cityAr" value="${esc(b.cityAr || '')}"></label><label class="f">المدينة بالإنجليزي<input name="cityEn" value="${esc(b.cityEn || '')}"></label>
      <label class="f">العنوان بالعربي<input name="addrAr" value="${esc(b.addrAr || '')}"></label><label class="f">العنوان بالإنجليزي<input name="addrEn" value="${esc(b.addrEn || '')}"></label>
      <label class="f">تليفون الفرع<input name="phone" dir="ltr" value="${esc(b.phone || '')}"></label><label class="f">واتساب الفرع (اختياري)<input name="whatsapp" dir="ltr" value="${esc(b.whatsapp || '')}"></label>
      <label class="f">إيميل إشعارات الفرع<input name="email" dir="ltr" value="${esc(b.email || '')}"></label><label class="f">إحداثيات الخريطة (lat,lng)<input name="map" dir="ltr" value="${esc(b.map || '')}"></label>
      <label class="f">رسوم التوصيل EGP<input type="number" name="deliveryFee" value="${b.deliveryFee || 0}"></label><label class="f">أقل طلب توصيل EGP<input type="number" name="minOrder" value="${b.minOrder || 0}"></label>
      <label class="f">وقت التجهيز (دقيقة)<input type="number" name="prepMin" value="${b.prepMin || 35}"></label><div class="row"><label class="f" style="flex:1">يفتح<input type="time" name="open" value="${esc(b.open || '08:00')}"></label><label class="f" style="flex:1">يقفل<input type="time" name="close" value="${esc(b.close || '04:00')}"></label></div>
      <label class="f">وقت إضافي وقت الزحمة (دقيقة)<input type="number" name="extraPrep" value="${b.extraPrep || 0}" min="0"></label><div></div>
      <label class="f" style="grid-column:1/-1">مناطق التوصيل (كل سطر: المنطقة | Area | الرسوم | أقل طلب | الوقت بالدقيقة)<textarea name="zonesText" rows="5" dir="auto">${esc((b.zones || []).map(z => `${z.nameAr} | ${z.nameEn} | ${z.fee} | ${z.min} | ${z.eta}`).join('\n'))}</textarea></label>
      <div class="row" style="grid-column:1/-1">${ck('active', 'الفرع نشط')}${ck('online', 'يستقبل طلبات أونلاين')}${ck('delivery', 'توصيل')}${ck('pickup', 'استلام')}${ck('reservations', 'حجز ترابيزات')}${ck('dinein', 'QR الترابيزات')}${ck('busy', 'مزدحم الآن (يظهر للعميل)')}</div></div>
      <button class="b b-main" id="bSave" style="margin-top:14px">حفظ</button>`);
    $('#bSave', m).onclick = () => api('branch.save', { row: Object.assign({ id: b.id }, formData($('#bf', m))) }).then(() => { closeModal(); ok('اتحفظ الفرع'); boot(true); VIEWS.branches(); }).catch(fail);
  }

  /* ---------- offers ---------- */
  VIEWS.offers = async () => {
    const j = await api('coupons');
    $('#view').innerHTML = `<div class="toolbar"><span class="grow hint">كوبونات عامة أو خاصة بفرع/نوع طلب، بحد أدنى وأقصى، وبفترة صلاحية. خصم الصنف نفسه (سعر عرض) من صفحة المنيو. هدايا الولاء الشخصية بتتعمل تلقائيًا وتظهر في صفحة الولاء.</span><button class="b b-main" id="cpNew">+ كوبون</button></div>
      <div class="tw"><table class="t"><thead><tr><th>الكود</th><th>الخصم</th><th>الشروط</th><th>الصلاحية</th><th>الاستخدام</th><th>الحالة</th><th></th></tr></thead><tbody>${j.rows.map(c => `<tr><td class="num"><b>${esc(c.code)}</b>${c.public ? ' <span class="chip">ظاهر في الموقع</span>' : ''}<br><small class="muted">${esc(c.noteAr || '')}</small></td>
        <td class="num">${c.type === 'fixed' ? fmt(c.value) + ' EGP' : c.value + '%'}${c.max ? `<br><small class="muted">حد أقصى ${fmt(c.max)}</small>` : ''}</td>
        <td><small>${c.min ? 'أقل طلب ' + fmt(c.min) + '<br>' : ''}${c.firstOrder ? 'أول طلب فقط<br>' : ''}${(c.branches || []).length ? 'فروع: ' + c.branches.map(BR).join('، ') + '<br>' : ''}${(c.types || []).length ? c.types.map(TY).join('، ') : ''}</small></td>
        <td class="num"><small>${esc(c.from || '—')} → ${esc(c.to || '∞')}</small></td><td class="num">${c.uses || 0}${c.limit ? ' / ' + c.limit : ''}</td><td>${c.active ? '<span class="chip s-done">مفعّل</span>' : '<span class="chip s-cancelled">متوقف</span>'}</td><td><button class="b b-sm" data-cp="${c.id}">تعديل</button></td></tr>`).join('') || '<tr><td colspan="7" class="empty">مفيش كوبونات</td></tr>'}</tbody></table></div>`;
    $$('[data-cp]').forEach(b => b.onclick = () => couponModal(j.rows.find(c => c.id === b.dataset.cp)));
    $('#cpNew').onclick = () => couponModal({ type: 'percent', active: true });
  };
  function couponModal(c) {
    const m = modal(`<h2>${c.id ? 'كوبون ' + esc(c.code) : 'كوبون جديد'}</h2><div class="grid g2" id="cpf">
      <label class="f">الكود (إنجليزي)<input name="code" dir="ltr" value="${esc(c.code || '')}" style="text-transform:uppercase"></label>
      <div class="row"><label class="f" style="flex:1">النوع<select name="type"><option value="percent" ${c.type !== 'fixed' ? 'selected' : ''}>نسبة %</option><option value="fixed" ${c.type === 'fixed' ? 'selected' : ''}>مبلغ EGP</option></select></label><label class="f" style="flex:1">القيمة<input type="number" name="value" value="${c.value || ''}"></label></div>
      <label class="f">أقل طلب EGP<input type="number" name="min" value="${c.min || 0}"></label><label class="f">أقصى خصم EGP (0 = بدون)<input type="number" name="max" value="${c.max || 0}"></label>
      <label class="f">من<input type="date" name="from" value="${esc(c.from || '')}"></label><label class="f">إلى<input type="date" name="to" value="${esc(c.to || '')}"></label>
      <label class="f">عدد مرات الاستخدام (0 = مفتوح)<input type="number" name="limit" value="${c.limit || 0}"></label><div></div>
      <label class="f">وصف بالعربي (يظهر للعميل)<input name="noteAr" value="${esc(c.noteAr || '')}"></label><label class="f">وصف بالإنجليزي<input name="noteEn" value="${esc(c.noteEn || '')}"></label>
      <div class="f" style="grid-column:1/-1">الفروع (فاضي = كل الفروع)<div class="row">${ME.branches.map(b => `<label class="chk"><input type="checkbox" data-multi="1" name="branches" value="${b.id}" ${(c.branches || []).includes(b.id) ? 'checked' : ''}> ${esc(b.nameAr)}</label>`).join('')}</div></div>
      <div class="f" style="grid-column:1/-1">نوع الطلب (فاضي = الكل)<div class="row">${Object.keys(ME.types).map(t => `<label class="chk"><input type="checkbox" data-multi="1" name="types" value="${t}" ${(c.types || []).includes(t) ? 'checked' : ''}> ${TY(t)}</label>`).join('')}</div></div>
      <div class="row" style="grid-column:1/-1"><label class="chk"><input type="checkbox" name="active" ${c.active !== false ? 'checked' : ''}> مفعّل</label><label class="chk"><input type="checkbox" name="public" ${c.public ? 'checked' : ''}> يظهر في الموقع</label><label class="chk"><input type="checkbox" name="firstOrder" ${c.firstOrder ? 'checked' : ''}> لأول طلب فقط</label></div></div>
      <div class="row" style="margin-top:14px"><button class="b b-main" id="cpSave">حفظ</button>${c.id ? '<button class="b b-bad" id="cpDel">حذف</button>' : ''}</div>`);
    $('#cpSave', m).onclick = () => { const d = formData($('#cpf', m)); d.branches = d.branches || []; d.types = d.types || []; api('coupon.save', { row: Object.assign({ id: c.id }, d) }).then(() => { closeModal(); ok('اتحفظ الكوبون'); VIEWS.offers(); }).catch(fail); };
    const del = $('#cpDel', m); if (del) del.onclick = () => { if (!del.dataset.sure) { del.dataset.sure = 1; del.textContent = 'تأكيد الحذف'; return; } api('coupon.delete', { id: c.id }).then(() => { closeModal(); VIEWS.offers(); }).catch(fail); };
  }

  /* ---------- loyalty ---------- */
  let cQ = '';
  VIEWS.loyalty = async () => {
    const j = await api('customers', undefined, qs({ q: cQ })); const L = j.cfg, canEdit = !ME.me.branch;
    $('#view').innerHTML = `
      ${canEdit ? `<div class="card" id="lf"><h3><span class="grow">💎 برنامج الولاء "دائرة Tasty Bites"</span><label class="chk"><input type="checkbox" name="enabled" ${L.enabled ? 'checked' : ''}> البرنامج شغال</label></h3>
        <div class="grid g3">
          <div class="card" style="background:var(--bg2)"><h3>🎁 هدية أول طلب</h3><label class="chk"><input type="checkbox" name="w_enabled" ${L.welcome.enabled ? 'checked' : ''}> مفعّلة</label>
            <div class="row" style="margin-top:8px"><select name="w_type" style="width:auto"><option value="percent" ${L.welcome.type !== 'fixed' ? 'selected' : ''}>%</option><option value="fixed" ${L.welcome.type === 'fixed' ? 'selected' : ''}>EGP</option></select><input type="number" name="w_value" value="${L.welcome.value}" style="width:90px"></div>
            <label class="f" style="margin-top:8px">صالحة (يوم)<input type="number" name="w_days" value="${L.welcome.days}"></label><label class="f">أقل طلب لاستخدامها<input type="number" name="w_min" value="${L.welcome.min}"></label>
            <p class="hint">بعد ما أول طلب للعميل يتقفل "تم"، بيتعمل له كود شخصي مربوط برقمه، ويوصله في رسالة الشكر.</p></div>
          <div class="card" style="background:var(--bg2)"><h3>⭐ النقاط</h3><label class="chk"><input type="checkbox" name="p_enabled" ${L.points.enabled ? 'checked' : ''}> مفعّلة</label>
            <label class="f" style="margin-top:8px">كل كام جنيه = نقطة<input type="number" name="p_earnPer" value="${L.points.earnPer}"></label>
            <div class="row"><label class="f" style="flex:1">كل (نقطة)<input type="number" name="p_redeemPoints" value="${L.points.redeemPoints}"></label><label class="f" style="flex:1">= خصم EGP<input type="number" name="p_redeemValue" value="${L.points.redeemValue}"></label></div>
            <label class="f">أقل رصيد للاستبدال<input type="number" name="p_minRedeem" value="${L.points.minRedeem}"></label></div>
          <div class="card" style="background:var(--bg2)"><h3>🏅 المستويات</h3><div class="tiers" id="tiers">${L.tiers.map((t, i) => `<div class="tier-row" data-ti="${i}"><label class="f">الاسم<input name="nameAr" value="${esc(t.nameAr)}"></label><label class="f">EN<input name="nameEn" value="${esc(t.nameEn)}"></label><label class="f">من طلب<input type="number" name="minOrders" value="${t.minOrders}"></label><label class="f">أو صرف<input type="number" name="minSpent" value="${t.minSpent}"></label><label class="f">خصم %<input type="number" name="pct" value="${t.pct}"></label><input type="hidden" name="id" value="${esc(t.id)}"><button class="b b-sm" data-rmt="${i}">✕</button></div>`).join('')}</div><button class="b b-sm" id="addTier" style="margin-top:8px">+ مستوى</button><p class="hint">خصم المستوى بيتطبق تلقائيًا على كل طلب للعميل.</p></div>
        </div><button class="b b-main" id="lSave" style="margin-top:12px">حفظ إعدادات الولاء</button></div>` : ''}
      <div class="card" style="margin-top:14px"><h3><span class="grow">👥 العملاء (${j.count})</span><input type="search" id="cQ" placeholder="بحث: اسم، موبايل، إيميل" value="${esc(cQ)}" style="width:260px"></h3>
        <div class="tw" style="border:0"><table class="t"><thead><tr><th>العميل</th><th>المستوى</th><th>طلبات</th><th>إجمالي الصرف</th><th>النقاط</th><th>هدايا متاحة</th><th>آخر زيارة</th><th></th></tr></thead><tbody>${j.rows.map(c => `<tr><td><b>${esc(c.name || '—')}</b><br><small class="muted num">${esc(c.phone)}${c.email ? ' · ' + esc(c.email) : ''}</small></td>
          <td>${c.tier ? `<span class="chip">${esc(c.tier)}</span>` : '<span class="muted">جديد</span>'}</td><td class="num">${c.orders || 0}</td><td>${money(c.spent)}</td><td class="num"><b>${fmt(c.points)}</b></td>
          <td class="num"><small>${c.rewards.map(r => esc(r.code) + ' (' + (r.type === 'fixed' ? fmt(r.value) + ' EGP' : r.value + '%') + ')').join('<br>') || '—'}</small></td><td class="num"><small>${dt(c.last)}</small></td>
          <td><div class="row"><button class="b b-sm" data-prof="${esc(c.phone)}">الملف</button><button class="b b-sm" data-pts="${esc(c.phone)}">± نقاط</button><button class="b b-sm b-main" data-gift="${esc(c.phone)}">🎁 هدية</button></div></td></tr>`).join('') || '<tr><td colspan="8" class="empty">لسه مفيش عملاء</td></tr>'}</tbody></table></div></div>`;
    const q = $('#cQ'); q.oninput = () => { cQ = q.value; clearTimeout(q._t); q._t = setTimeout(async () => { await VIEWS.loyalty(); const n = $('#cQ'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 350); };
    if (window.ZA3) window.ZA3.bindProfiles();
    $$('[data-pts]').forEach(b => b.onclick = () => { const m = modal(`<h2>تعديل نقاط ${esc(b.dataset.pts)}</h2><label class="f">عدد النقاط (+ إضافة / − خصم)<input type="number" id="pd" value="100"></label><label class="f" style="margin-top:8px">السبب<input id="pw" placeholder="تعويض، عيد ميلاد…"></label><button class="b b-main" id="pGo" style="margin-top:12px">حفظ</button>`, true);
      $('#pGo', m).onclick = () => api('customer.points', { phone: b.dataset.pts, delta: +$('#pd', m).value, why: $('#pw', m).value }).then(r => { closeModal(); ok('الرصيد الجديد ' + r.points); VIEWS.loyalty(); }).catch(fail); });
    $$('[data-gift]').forEach(b => b.onclick = () => { const m = modal(`<h2>هدية للعميل ${esc(b.dataset.gift)}</h2><div class="grid g2"><label class="f">النوع<select id="gt"><option value="percent">نسبة %</option><option value="fixed">مبلغ EGP</option></select></label><label class="f">القيمة<input type="number" id="gv" value="15"></label><label class="f">صالحة (يوم)<input type="number" id="gd" value="30"></label><label class="f">أقل طلب<input type="number" id="gm" value="0"></label></div><p class="hint">بيتعمل كود شخصي مربوط برقم العميل، ويتبعت له على الإيميل، ويتجهز له رسالة واتساب.</p><button class="b b-main" id="gGo" style="margin-top:12px">إنشاء الهدية</button>`, true);
      $('#gGo', m).onclick = () => api('customer.gift', { phone: b.dataset.gift, type: $('#gt', m).value, value: +$('#gv', m).value, days: +$('#gd', m).value, min: +$('#gm', m).value })
        .then(r => { modal(`<h2>🎁 الهدية جاهزة</h2><p>الكود: <b class="num" style="font-size:22px">${esc(r.code)}</b></p><a class="b b-wa" style="margin-top:12px" target="_blank" rel="noopener" href="${esc(r.wa)}">ابعتها للعميل على واتساب</a>`, true); VIEWS.loyalty(); }).catch(fail); });
    if (canEdit) {
      const tiersBox = $('#tiers');
      $('#addTier').onclick = () => { tiersBox.insertAdjacentHTML('beforeend', `<div class="tier-row"><label class="f">الاسم<input name="nameAr"></label><label class="f">EN<input name="nameEn"></label><label class="f">من طلب<input type="number" name="minOrders" value="10"></label><label class="f">أو صرف<input type="number" name="minSpent" value="0"></label><label class="f">خصم %<input type="number" name="pct" value="5"></label><input type="hidden" name="id" value=""><button class="b b-sm" data-rmt>✕</button></div>`); bindRm(); };
      const bindRm = () => $$('[data-rmt]', tiersBox).forEach(b => b.onclick = () => b.closest('.tier-row').remove()); bindRm();
      $('#lSave').onclick = () => { const f = $('#lf'), v = n => $(`[name=${n}]`, f), cfg = { enabled: v('enabled').checked,
          welcome: { enabled: v('w_enabled').checked, type: v('w_type').value, value: +v('w_value').value, days: +v('w_days').value, min: +v('w_min').value },
          points: { enabled: v('p_enabled').checked, earnPer: +v('p_earnPer').value, redeemPoints: +v('p_redeemPoints').value, redeemValue: +v('p_redeemValue').value, minRedeem: +v('p_minRedeem').value },
          tiers: $$('.tier-row', tiersBox).map(r => formData(r)).filter(t => t.nameAr) };
        api('loyalty.save', { cfg }).then(() => ok('اتحفظت إعدادات الولاء وظاهرة على الموقع')).catch(fail); };
    }
  };

  /* ---------- messages ---------- */
  let mSt = '';
  VIEWS.messages = async () => {
    const j = await api('outbox', undefined, qs({ status: mSt })); const canEdit = !ME.me.branch;
    const STL = { sent: ['s-done', 'اتبعتت'], pending: ['s-new', 'جاهزة للإرسال'], failed: ['s-cancelled', 'فشل'], off: ['s-cancelled', 'الإيميل مقفول'] };
    $('#view').innerHTML = `<div class="note" style="margin-bottom:14px"><b>إزاي الرسائل شغالة؟</b><br>✉️ <b>الإيميل حقيقي</b>: بيتبعت أوتوماتيك من السيرفر لما العميل يكتب إيميله (تأكيد الطلب، الحجز، الشكر والهدية، التذكير) وفيه زرار ${j.mail.enabled ? '<span class="chip s-done">مفعّل</span>' : '<span class="chip s-cancelled">مقفول</span>'}.<br>
      💬 <b>واتساب</b>: ${j.wa.enabled && j.wa.url ? 'متوصل بـ WhatsApp API ورسائله بتتبعت أوتوماتيك.' : 'لحد ما نربط WhatsApp Business API (محتاج حساب Meta Business ورقم معتمد)، كل رسالة بتتجهز هنا بلينك جاهز: ضغطة واحدة تفتح واتساب برسالة مكتوبة للعميل، وتعلّمها "اتبعتت". أول ما تتربط الـ API من الإعدادات، نفس الرسائل بتتبعت لوحدها.'}</div>
      <div class="toolbar"><div class="seg">${[['', 'الكل'], ['pending', 'واتساب جاهزة للإرسال'], ['sent', 'اتبعتت'], ['failed', 'فشلت']].map(s => `<button type="button" data-mst="${s[0]}" class="${mSt === s[0] ? 'on' : ''}">${s[1]}</button>`).join('')}</div><span class="grow"></span>${canEdit ? '<button class="b" id="tplBtn">✏️ نصوص الرسائل</button><button class="b" id="testMail">إيميل تجربة</button>' : ''}</div>
      <div class="grid g2">${j.rows.map(x => `<div class="msg"><div class="row"><span>${x.channel === 'email' ? '✉️' : '💬'}</span><b class="grow">${esc(x.name || '')} <small class="muted num">${esc(x.to)}</small></b><span class="chip ${STL[x.status][0]}">${STL[x.status][1]}</span></div>
        <small class="muted">${esc(j.templates[x.tpl] ? j.templates[x.tpl].titleAr : x.tpl)} · ${dt(x.at)}</small><pre>${esc(x.body)}</pre>
        ${x.channel === 'whatsapp' && x.status === 'pending' ? `<div class="row"><a class="b b-sm b-wa" target="_blank" rel="noopener" href="${esc(x.wa)}" data-wa="${x.id}">إرسال على واتساب</a><button class="b b-sm" data-mk="${x.id}">علّمها اتبعتت</button></div>` : ''}</div>`).join('') || '<div class="card empty">مفيش رسائل</div>'}</div>`;
    $$('[data-mst]').forEach(b => b.onclick = () => { mSt = b.dataset.mst; VIEWS.messages(); });
    const mark = id => api('outbox.mark', { id }).then(() => VIEWS.messages()).catch(fail);
    $$('[data-mk]').forEach(b => b.onclick = () => mark(b.dataset.mk));
    $$('[data-wa]').forEach(a => a.addEventListener('click', () => setTimeout(() => mark(a.dataset.wa), 800)));
    if (canEdit) {
      $('#testMail').onclick = () => { const m = modal(`<h2>إيميل تجربة</h2><label class="f">ابعت لـ<input id="tm" dir="ltr" type="email"></label><button class="b b-main" id="tmGo" style="margin-top:12px">إرسال</button>`, true); $('#tmGo', m).onclick = () => api('mail.test', { to: $('#tm', m).value }).then(r => ok(r.msg)).catch(fail); };
      $('#tplBtn').onclick = () => tplModal(j.templates);
    }
  };
  function tplModal(T) {
    const keys = Object.keys(T); let k = keys[0];
    const m = modal(`<h2>نصوص الرسائل للعملاء</h2><p class="hint">المتغيرات: {name} {no} {branch} {items} {total} {track} {status} {date} {time} {guests} {code} {preorder} {manage} {reward} {rewardValue} {points} {balance}</p>
      <div class="row" style="margin:10px 0"><select id="tk">${keys.map(x => `<option value="${x}">${esc(T[x].titleAr)}</option>`).join('')}</select></div><div id="tbox"></div>`);
    const paint = () => { const t = T[k]; $('#tbox', m).innerHTML = `<div class="grid g2" id="tf"><label class="f">العنوان عربي<input name="subjectAr" value="${esc(t.subjectAr)}"></label><label class="f">العنوان إنجليزي<input name="subjectEn" value="${esc(t.subjectEn)}" dir="ltr"></label>
        <label class="f">النص عربي<textarea name="bodyAr" rows="9">${esc(t.bodyAr)}</textarea></label><label class="f">النص إنجليزي<textarea name="bodyEn" rows="9" dir="ltr">${esc(t.bodyEn)}</textarea></label>
        <div class="row"><label class="chk"><input type="checkbox" name="enabled" ${t.enabled !== false ? 'checked' : ''}> مفعّلة</label><label class="chk"><input type="checkbox" name="channels" data-multi="1" value="email" ${(t.channels || []).includes('email') ? 'checked' : ''}> إيميل</label><label class="chk"><input type="checkbox" name="channels" data-multi="1" value="whatsapp" ${(t.channels || []).includes('whatsapp') ? 'checked' : ''}> واتساب</label></div></div><button class="b b-main" id="tSave" style="margin-top:12px">حفظ الرسالة</button>`;
      $('#tSave', m).onclick = () => { const d = formData($('#tf', m)); d.channels = d.channels || []; api('template.save', { key: k, row: d }).then(r => { T[k] = Object.assign(T[k], r.row); ok('اتحفظت'); }).catch(fail); }; };
    $('#tk', m).onchange = e => { k = e.target.value; paint(); }; paint();
  }

  /* ---------- reports ---------- */
  let rpFrom = '', rpTo = '';
  VIEWS.reports = async () => {
    const j = await api('reports', undefined, qs({ from: rpFrom, to: rpTo })); rpFrom = j.from; rpTo = j.to;
    const days = Object.entries(j.days), maxD = Math.max(1, ...days.map(d => d[1])), maxI = Math.max(1, ...Object.values(j.items).map(i => i.sales));
    $('#view').innerHTML = `<div class="toolbar"><label class="f">من<input type="date" id="rf" value="${j.from}"></label><label class="f">إلى<input type="date" id="rt" value="${j.to}"></label><span class="grow"></span><a class="b" href="api.php?a=reports&csv=1&from=${j.from}&to=${j.to}">⬇ تنزيل Excel (CSV)</a></div>
      <div class="grid g4"><div class="stat acc"><small>المبيعات</small><b>${fmt(j.sales)}</b><em>EGP</em></div><div class="stat"><small>عدد الطلبات</small><b>${j.orders}</b></div><div class="stat"><small>متوسط الطلب</small><b>${fmt(j.avg)}</b></div><div class="stat"><small>إجمالي الخصومات</small><b>${fmt(j.discounts)}</b></div></div>
      <div class="card" style="margin-top:14px"><h3>المبيعات اليومية</h3>${days.length ? `<div class="bars">${days.map(([d, v]) => `<i style="height:${v / maxD * 100}%" data-v="${d} · ${fmt(v)}"></i>`).join('')}</div>` : '<p class="empty">مفيش مبيعات في الفترة دي</p>'}</div>
      <div class="grid g2" style="margin-top:14px"><div class="card"><h3>حسب الفرع</h3>${j.branches.map(b => `<div class="hbar"><b>${esc(b.name)}</b><span style="width:${b.sales / Math.max(1, ...j.branches.map(x => x.sales)) * 100}%"></span><span class="num">${fmt(b.sales)} · ${b.orders}</span></div>`).join('') || '<p class="muted">—</p>'}
        <hr class="s"><h3>حسب نوع الطلب</h3>${Object.entries(j.types).map(([t, n]) => `<div class="row" style="padding:4px 0"><span class="grow">${TY(t)}</span><b class="num">${n}</b></div>`).join('') || '<p class="muted">—</p>'}</div>
        <div class="card"><h3>الأصناف الأكثر مبيعًا</h3>${Object.entries(j.items).map(([n, v]) => `<div class="hbar"><b>${esc(n)}</b><span style="width:${v.sales / maxI * 100}%"></span><span class="num">${fmt(v.sales)} · ${v.qty}</span></div>`).join('') || '<p class="muted">—</p>'}</div></div>`;
    $('#rf').onchange = e => { rpFrom = e.target.value; VIEWS.reports(); }; $('#rt').onchange = e => { rpTo = e.target.value; VIEWS.reports(); };
  };

  /* ---------- users ---------- */
  VIEWS.users = async () => {
    const j = await api('users');
    $('#view').innerHTML = `<div class="toolbar"><span class="grow hint">${Object.entries(ME.roles).map(([k, r]) => `<b>${r[0]}</b>: ${r[1]}`).join(' · ')}</span><button class="b b-main" id="uNew">+ مستخدم</button></div>
      <div class="tw"><table class="t"><thead><tr><th>الاسم</th><th>اسم الدخول</th><th>الصلاحية</th><th>الفرع</th><th>الحالة</th><th></th></tr></thead><tbody>${j.rows.map(x => `<tr><td>${esc(x.name)}</td><td class="num">${esc(x.user)}</td><td>${esc((ME.roles[x.role] || [x.role])[0])}<br><small class="muted">${(x.perms || []).length} صلاحية</small></td><td>${x.branch ? esc(BR(x.branch)) : 'كل الفروع'}</td><td>${x.active ? '<span class="chip s-done">نشط</span>' : '<span class="chip s-cancelled">موقوف</span>'}</td><td><button class="b b-sm" data-u="${x.id}">تعديل</button></td></tr>`).join('')}</tbody></table></div>`;
    $$('[data-u]').forEach(b => b.onclick = () => userModal(j.rows.find(x => x.id === b.dataset.u)));
    $('#uNew').onclick = () => userModal({ role: 'staff', active: true });
  };
  function userModal(x) {
    const m = modal(`<h2>${x.id ? 'مستخدم ' + esc(x.user) : 'مستخدم جديد'}</h2><div class="grid g2" id="uf">
      <label class="f">الاسم<input name="name" value="${esc(x.name || '')}"></label><label class="f">اسم الدخول (إنجليزي)<input name="user" dir="ltr" value="${esc(x.user || '')}"></label>
      <label class="f">الصلاحية<select name="role">${Object.entries(ME.roles).map(([k, r]) => `<option value="${k}" ${k === x.role ? 'selected' : ''}>${r[0]}</option>`).join('')}</select></label>
      <label class="f">الفرع (لمدير الفرع والموظف)<select name="branch"><option value="">—</option>${ME.branches.map(b => `<option value="${b.id}" ${b.id === x.branch ? 'selected' : ''}>${esc(b.nameAr)}</option>`).join('')}</select></label>
      <label class="f">${x.id ? 'كلمة مرور جديدة (اختياري)' : 'كلمة المرور'}<input name="pass" type="text" dir="ltr" autocomplete="new-password"></label><label class="chk"><input type="checkbox" name="active" ${x.active !== false ? 'checked' : ''}> نشط</label></div>
      <div class="perms"><div class="row"><b class="grow">الصلاحيات (اختار اللي يقدر يعمله بالظبط)</b>${Object.keys(ME.presets).map(k => `<button type="button" class="b b-sm" data-preset="${k}">${esc(ME.roles[k][0])}</button>`).join('')}<button type="button" class="b b-sm" data-preset="">مسح</button></div>
        <div class="perm-grid">${Object.entries(ME.perms).map(([k, l]) => `<label class="chk"><input type="checkbox" name="perms" data-multi="1" value="${k}" ${(x.perms || ME.presets[x.role] || []).includes(k) ? 'checked' : ''}> ${esc(l)}</label>`).join('')}</div></div>
      <div class="row" style="margin-top:14px"><button class="b b-main" id="uSave">حفظ</button>${x.id && x.id !== ME.me.id ? '<button class="b b-bad" id="uDel">حذف</button>' : ''}</div>`);
    const setP = list => $$('[name=perms]', m).forEach(c => c.checked = list.includes(c.value));
    $$('[data-preset]', m).forEach(b => b.onclick = () => setP(b.dataset.preset ? ME.presets[b.dataset.preset] : []));
    $('[name=role]', m).onchange = e => setP(ME.presets[e.target.value] || []);
    $('#uSave', m).onclick = () => api('user.save', { row: Object.assign({ id: x.id, perms: $$('[name=perms]', m).filter(c => c.checked).map(c => c.value) }, formData($('#uf', m))) }).then(() => { closeModal(); ok('اتحفظ'); VIEWS.users(); }).catch(fail);
    const del = $('#uDel', m); if (del) del.onclick = () => { if (!del.dataset.sure) { del.dataset.sure = 1; del.textContent = 'تأكيد'; return; } api('user.delete', { id: x.id }).then(() => { closeModal(); VIEWS.users(); }).catch(fail); };
  }
  function passwordModal() {
    const m = modal(`<h2>تغيير كلمة المرور</h2><label class="f">الحالية<input type="password" id="po" dir="ltr"></label><label class="f" style="margin-top:8px">الجديدة (8+ حروف وأرقام)<input type="password" id="pn" dir="ltr"></label><button class="b b-main" id="pGo" style="margin-top:12px">حفظ</button>`, true);
    $('#pGo', m).onclick = () => api('password', { old: $('#po', m).value, new: $('#pn', m).value }).then(() => { closeModal(); ok('اتغيرت كلمة المرور'); }).catch(fail);
  }

  /* ---------- settings ---------- */
  VIEWS.settings = async () => {
    const j = await api('settings'); const s = j.settings, c = s.charges || {}, ml = s.mail || {}, wa = s.wa || {};
    const ns = s.notifyStatuses || ['confirmed', 'cooking', 'ready', 'out', 'arriving', 'cancelled'];
    $('#view').innerHTML = `<div class="grid g2" id="sf">
      <div class="card"><h3>الخدمات على الموقع</h3><div class="grid">
        <label class="chk"><input type="checkbox" name="ordersEnabled" ${s.ordersEnabled ? 'checked' : ''}> الطلب أونلاين (توصيل/استلام)</label>
        <label class="chk"><input type="checkbox" name="reservationsEnabled" ${s.reservationsEnabled ? 'checked' : ''}> الحجز أونلاين</label>
        <label class="chk"><input type="checkbox" name="tableOrdering" ${s.tableOrdering ? 'checked' : ''}> الطلب من QR الترابيزة</label>
        <label class="chk"><input type="checkbox" name="autoConfirm" ${s.autoConfirm ? 'checked' : ''}> تأكيد الحجوزات تلقائيًا</label>
        <label class="f">تذكير العميل قبل الحجز بـ (ساعة)<input type="number" step="0.5" name="reminderHours" value="${s.reminderHours || 3}"></label>
        <label class="f">شريط إعلان أعلى الموقع (عربي)<input name="announceAr" value="${esc(s.announceAr || '')}"></label></div></div>
      <div class="card"><h3>الخدمة والضريبة</h3><div class="grid g2"><label class="f">خدمة %<input type="number" name="c_service" value="${c.service ?? 12}"></label><label class="f">ضريبة القيمة المضافة %<input type="number" name="c_vat" value="${c.vat ?? 14}"></label></div>
        <div class="f" style="margin-top:10px">الخدمة بتتحسب على:<div class="row">${Object.keys(ME.types).map(t => `<label class="chk"><input type="checkbox" data-multi="1" name="c_types" value="${t}" ${(c.serviceTypes || []).includes(t) ? 'checked' : ''}> ${TY(t)}</label>`).join('')}</div></div>
        <div class="f" style="margin-top:10px">ابعت للعميل رسالة تحديث عند:<div class="row">${['confirmed', 'cooking', 'ready', 'out', 'arriving', 'cancelled'].map(x => `<label class="chk"><input type="checkbox" data-multi="1" name="ns" value="${x}" ${ns.includes(x) ? 'checked' : ''}> ${ST(x)}</label>`).join('')}</div></div></div>
      <div class="card"><h3>بيانات التواصل</h3><div class="grid g2"><label class="f">اسم البراند<input name="brand" value="${esc(s.brand || '')}"></label><label class="f">الخط الساخن<input name="hotline" dir="ltr" value="${esc(s.hotline || '')}"></label>
        <label class="f">واتساب<input name="whatsapp" dir="ltr" value="${esc(s.whatsapp || '')}"></label><label class="f">الإيميل<input name="email" dir="ltr" value="${esc(s.email || '')}"></label>
        <label class="f">Instagram<input name="instagram" dir="ltr" value="${esc(s.instagram || '')}"></label><label class="f">Facebook<input name="facebook" dir="ltr" value="${esc(s.facebook || '')}"></label></div></div>
      <div class="card"><h3>✉️ الإيميل (حقيقي من السيرفر)</h3><div class="grid g2"><label class="chk" style="grid-column:1/-1"><input type="checkbox" name="m_enabled" ${ml.enabled ? 'checked' : ''}> إرسال الإيميلات للعملاء والإدارة</label>
        <label class="f">المرسل From (اختياري)<input name="m_from" dir="ltr" value="${esc(ml.from || '')}" placeholder="no-reply@domain"></label><label class="f">الرد Reply-To<input name="m_replyTo" dir="ltr" value="${esc(ml.replyTo || '')}"></label>
        <label class="f" style="grid-column:1/-1">إيميل الإدارة لإشعار كل طلب/حجز (لو الفرع مالوش إيميل)<input name="m_notify" dir="ltr" value="${esc(ml.notify || '')}"></label></div></div>
      <div class="card"><h3>💬 WhatsApp API (اختياري)</h3><p class="hint">لما يتربط مزود WhatsApp Business API، الرسائل بتتبعت أوتوماتيك. السيستم بيبعت POST فيه {to, text} للـ URL ده بالتوكن.</p><div class="grid g2" style="margin-top:8px">
        <label class="chk" style="grid-column:1/-1"><input type="checkbox" name="w_enabled" ${wa.enabled ? 'checked' : ''}> مفعّل</label><label class="f" style="grid-column:1/-1">Endpoint URL<input name="w_url" dir="ltr" value="${esc(wa.url || '')}" placeholder="https://…"></label>
        <label class="f">Token ${wa.hasToken ? '(محفوظ)' : ''}<input name="w_token" dir="ltr" type="password" placeholder="${wa.hasToken ? '••••••' : ''}"></label><label class="f">رقم المرسل<input name="w_from" dir="ltr" value="${esc(wa.from || '')}"></label></div></div>
      <div class="card"><h3>سجل النشاط</h3><div style="max-height:260px;overflow:auto">${j.log.map(l => `<div class="row" style="font-size:12.5px;padding:4px 0;border-bottom:1px solid var(--line)"><span class="num muted">${dt(l.at)}</span><span class="grow">${esc(l.what)}</span><span class="muted">${esc(l.who)}</span></div>`).join('')}</div>
        ${ME.me.role === 'owner' ? '<hr class="s"><button class="b b-bad" id="demoClear" type="button">مسح بيانات العرض التجريبية</button><p class="hint">بيمسح الطلبات والحجوزات والعملاء التجريبيين اللي متعلمين "demo" بس.</p>' : ''}</div>
      </div><button class="b b-main" id="sSave" style="margin-top:14px">حفظ الإعدادات</button>`;
    $('#sSave').onclick = () => { const d = formData($('#sf'));
      const row = { brand: d.brand, hotline: d.hotline, whatsapp: d.whatsapp, email: d.email, instagram: d.instagram, facebook: d.facebook, announceAr: d.announceAr,
        ordersEnabled: d.ordersEnabled, reservationsEnabled: d.reservationsEnabled, tableOrdering: d.tableOrdering, autoConfirm: d.autoConfirm, reminderHours: d.reminderHours,
        charges: { service: d.c_service, vat: d.c_vat, serviceTypes: d.c_types || [] }, notifyStatuses: d.ns || [],
        mail: { enabled: d.m_enabled, from: d.m_from, replyTo: d.m_replyTo, notify: d.m_notify }, wa: { enabled: d.w_enabled, url: d.w_url, token: d.w_token, from: d.w_from } };
      api('settings.save', { row }).then(() => ok('اتحفظت الإعدادات')).catch(fail); };
    const dc = $('#demoClear'); if (dc) dc.onclick = () => { if (!dc.dataset.sure) { dc.dataset.sure = 1; dc.textContent = 'متأكد؟ اضغط تاني'; return; } api('demo.clear', {}).then(() => { ok('اتمسحت البيانات التجريبية'); VIEWS.settings(); }).catch(fail); };
  };

  /* ---------- v3 bridge: admin-v3.js adds kitchen, deposits, drivers, reviews, gifts, campaigns, receipt designer… ---------- */
  window.ZA = { $, $$, api, qs, esc, fmt, money, tm, dt, ago, today, toast, ok, fail, BR, ST, TY, chip, brSelect, modal, closeModal, formData, VIEWS, NAV, openOrder, waNum, CSRF,
    get ME() { return ME; }, get view() { return view; }, refresh: () => VIEWS[view](true) };
  /* ---------- boot ---------- */
  async function boot(again) {
    const j = await api('me'); ME = j;
    if (!again) { nav(); paintSound(); route(); poll(); }
  }
  boot().catch(e => { $('#view').innerHTML = `<div class="card empty">${esc(e.message)}</div>`; });
})();
