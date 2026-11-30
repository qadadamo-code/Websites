/* Zaza – customer sub-pages: live order tracking, table QR (order + call the waiter), pre-order for a booking, booking details. */
window.ZPage = (() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const Q = new URLSearchParams(location.search);
  const lang = () => document.documentElement.lang === 'en' ? 'en' : 'ar';
  const t = (ar, en) => lang() === 'en' ? en : ar;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  const fmt = n => Math.round(+n || 0).toLocaleString('en-US');
  const hm = iso => { if (!iso) return ''; const d = new Date(iso); return d.toLocaleTimeString(lang() === 'en' ? 'en-GB' : 'en-GB', { hour: '2-digit', minute: '2-digit' }); };
  const N = (o, f) => o ? (lang() === 'en' ? o[f + 'En'] || o[f + 'Ar'] : o[f + 'Ar'] || o[f + 'En']) || '' : '';
  const get = async (a, q) => { const r = await fetch(`api/site.php?a=${a}&lang=${lang()}&${q}`, { cache: 'no-store' }); return r.json(); };
  const post = async (a, b) => { const r = await fetch(`api/site.php?a=${a}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ lang: lang() }, b)) }); return r.json(); };
  const ICON = { new: '✓', confirmed: '✓', cooking: '🔥', ready: '🛎', out: '🛵', arriving: '📍', done: '★' };
  const sub = (ar, en) => { const s = $('#zpSub'); s.dataset.ar = ar; s.dataset.en = en; s.textContent = t(ar, en); };
  const onLang = fn => document.addEventListener('zaza:lang', fn);

  /* ---------- track ---------- */
  function orderCard(o){
    const curIdx = o.steps.findIndex(s => s.s === o.status);
    const cancelled = o.status === 'cancelled';
    return `<section class="zp-hero"><div class="zp-ring"></div>
        <p>${t('طلب رقم', 'Order no.')}</p><div class="big">#${esc(o.no)}</div>
        <h2>${cancelled ? t('تم إلغاء الطلب', 'Order cancelled') : esc(lang() === 'en' ? o.statusEn : o.statusAr)}</h2>
        <p>${esc(N(o.branch, 'name'))} · ${esc(lang() === 'en' ? o.typeEn : o.typeAr)}${o.table ? ' · ' + t('ترابيزة ', 'Table ') + esc(o.table) : ''}${!cancelled && o.status !== 'done' && o.eta ? ' · ' + t('الوقت المتوقع', 'ETA') + ' ~' + o.eta + ' ' + t('دقيقة', 'min') : ''}</p></section>
      ${cancelled ? '' : `<section class="zp-card"><ol class="trk">${o.steps.map((s, i) => `<li class="${i <= curIdx ? 'ok' : ''} ${i === curIdx && o.status !== 'done' ? 'cur' : ''}"><span class="dot">${i <= curIdx ? (ICON[s.s] || '✓') : i + 1}</span><b>${esc(lang() === 'en' ? s.en : s.ar)}</b><time>${hm(s.at)}</time></li>`).join('')}</ol>
        ${o.driver ? `<p class="badge">${t('الدليفري', 'Driver')}: ${esc(o.driver)} ${o.driverPhone ? `<a href="tel:${esc(o.driverPhone)}" dir="ltr">${esc(o.driverPhone)}</a>` : ''}</p>` : ''}
        ${o.staffNote ? `<p style="margin-top:10px;color:var(--tx-2)">💬 ${esc(o.staffNote)}</p>` : ''}</section>`}
      <section class="zp-card"><h3 style="margin-bottom:6px">${t('تفاصيل الطلب', 'Order details')}</h3>
        <div class="zp-lines">${o.items.map(l => `<div><span>${l.qty}× ${esc(lang() === 'en' ? l.nameEn : l.nameAr)}${l.note ? ` <small style="color:var(--tx-3)">(${esc(l.note)})</small>` : ''}</span><span>${fmt(l.price * l.qty)}</span></div>`).join('')}</div>
        <div class="zp-tot"><div><span>${t('المجموع', 'Subtotal')}</span><b>${fmt(o.subtotal)}</b></div>
          ${o.discounts.map(d => `<div style="color:#3fa66b"><span>${esc(lang() === 'en' ? d.labelEn : d.labelAr)}</span><b>− ${fmt(d.amount)}</b></div>`).join('')}
          ${o.service ? `<div><span>${t('خدمة', 'Service')}</span><b>${fmt(o.service)}</b></div>` : ''}${o.vat ? `<div><span>${t('ضريبة', 'VAT')}</span><b>${fmt(o.vat)}</b></div>` : ''}
          ${o.delivery ? `<div><span>${t('توصيل', 'Delivery')}</span><b>${fmt(o.delivery)}</b></div>` : ''}
          <div class="t"><span>${t('الإجمالي', 'Total')}</span><b>${fmt(o.total)} EGP</b></div></div>
        <div class="zp-acts">${o.branch && o.branch.phone ? `<a class="zo-btn ghost" href="tel:${esc(o.branch.phone)}">${t('اتصل بالفرع', 'Call the branch')}</a>` : ''}<a class="zo-btn" href="./#menu">${t('اطلب تاني', 'Order again')}</a></div></section>`;
  }
  function track(){
    const box = $('#trk'), k = Q.get('k');
    if (!k) {
      let hist = []; try { hist = JSON.parse(localStorage.getItem('zaza-orders') || '[]'); } catch (e) {}
      const paint = () => { box.innerHTML = `<section class="zp-card"><h3>${t('طلباتك الأخيرة', 'Your recent orders')}</h3>${hist.length ? hist.map(h => `<a class="zp-mini" href="track.php?k=${esc(h.track)}"><b>#${esc(h.no)}</b><span class="badge">${t('تتبّع', 'Track')}</span></a>`).join('') : `<p style="color:var(--tx-2);margin-top:8px">${t('مفيش طلبات محفوظة على الجهاز ده. افتح لينك التتبع اللي وصلك في الرسالة.', 'No orders saved on this device. Open the tracking link from your confirmation message.')}</p>`}</section>`; };
      paint(); onLang(paint); return;
    }
    let last = null, timer;
    const load = async () => {
      try { const j = await get('track', 'k=' + encodeURIComponent(k)); if (!j.ok) { box.innerHTML = `<section class="zp-card">${esc(j.msg)}</section>`; return; }
        const changed = last && last.status !== j.order.status; last = j.order; box.innerHTML = orderCard(last);
        if (changed && navigator.vibrate) navigator.vibrate(120);
        if (['done', 'cancelled'].includes(last.status)) clearInterval(timer);
      } catch (e) {}
    };
    load(); timer = setInterval(load, 10000);
    onLang(() => last && (box.innerHTML = orderCard(last)));
  }

  /* ---------- table QR ---------- */
  function table(){
    const box = $('#tbl'), code = (Q.get('t') || '').toLowerCase();
    let info = null, tab = 'menu';
    const KINDS = [['waiter', '🙋', 'نادي الويتر', 'Call waiter'], ['bill', '🧾', 'الحساب', 'The bill'], ['water', '💧', 'مياه', 'Water'], ['napkins', '🧻', 'مناديل', 'Napkins']];
    const paint = () => {
      if (!info) return;
      sub(`${info.branch.nameAr} · ترابيزة ${info.table.name}`, `${info.branch.nameEn} · Table ${info.table.name}`);
      box.innerHTML = `<section class="zp-hero"><div class="zp-ring"></div><p>${t('أهلاً بيك في', 'Welcome to')} Zaza ${esc(N(info.branch, 'name'))}</p><div class="big">${t('ترابيزة', 'Table')} ${esc(info.table.name)}</div><p>${t('اطلب من المنيو والطلب يوصل المطبخ على طول، أو نادي الويتر بضغطة.', 'Order from the menu straight to the kitchen, or call your waiter in one tap.')}</p></section>
        <div class="zp-seg"><button type="button" data-tab="menu" class="${tab === 'menu' ? 'on' : ''}">${t('المنيو', 'Menu')}</button><button type="button" data-tab="service" class="${tab === 'service' ? 'on' : ''}">${t('الخدمة', 'Service')}</button><button type="button" data-tab="orders" class="${tab === 'orders' ? 'on' : ''}">${t('طلباتي', 'My orders')} ${info.orders.length ? `(${info.orders.length})` : ''}</button></div>
        <div id="tabBody"></div>`;
      $$('[data-tab]', box).forEach(b => b.addEventListener('click', () => { tab = b.dataset.tab; paint(); }));
      const tb = $('#tabBody');
      if (tab === 'menu') { if (!info.ordering) tb.innerHTML = `<section class="zp-card">${t('الطلب من الترابيزة متوقف دلوقتي، الويتر هياخد طلبك.', 'Table ordering is paused, your waiter will take your order.')}</section>`; else ZOrder.renderMenu(tb); }
      if (tab === 'service') {
        tb.innerHTML = `<section class="zp-card"><h3 style="margin-bottom:12px">${t('محتاج حاجة؟', 'Need something?')}</h3><div class="calls">${KINDS.map(k => `<button type="button" data-kind="${k[0]}" class="${info.calls.some(c => c.kind === k[0]) ? 'sent' : ''}"><span>${k[1]}</span>${t(k[2], k[3])}</button>`).join('')}</div>
          <div id="billPay" hidden style="margin-top:14px"><p style="color:var(--tx-2);margin-bottom:8px">${t('هتدفع إزاي؟', 'How will you pay?')}</p><div class="zp-seg">${[['cash', 'كاش', 'Cash'], ['card', 'فيزا', 'Card'], ['instapay', 'InstaPay', 'InstaPay']].map(p => `<button type="button" data-pay="${p[0]}">${t(p[1], p[2])}</button>`).join('')}</div></div>
          <label style="display:grid;gap:6px;margin-top:14px;color:var(--tx-2);font-size:13.5px">${t('طلب تاني؟', 'Something else?')}<div class="zo-coupon"><input id="callNote" placeholder="${t('مثلاً: كرسي أطفال، شطة…', 'e.g. high chair, chili…')}" style="height:48px;border-radius:14px;border:1px solid var(--line);background:var(--card);padding:0 14px;color:var(--tx)"><button type="button" class="zo-btn sm" id="callOther">${t('ابعت', 'Send')}</button></div></label>
          <p id="callMsg" style="margin-top:10px;color:#3fa66b"></p></section>`;
        const send = async (kind, extra = {}) => {
          const j = await post('call', Object.assign({ tableCode: code, kind }, extra));
          $('#callMsg').textContent = j.ok ? (j.dup ? t('طلبك وصل قبل كده، الويتر في الطريق 🙏', 'Already requested, your waiter is on the way') : t('تمام! الويتر جايلك حالًا 🙏', 'Done! Your waiter is coming')) : (j.msg || '');
          if (j.ok) { info.calls.push({ kind, status: 'open' }); $$(`[data-kind="${kind}"]`, tb).forEach(b => b.classList.add('sent')); }
        };
        $$('[data-kind]', tb).forEach(b => b.addEventListener('click', () => { if (b.dataset.kind === 'bill') { $('#billPay').hidden = false; return; } send(b.dataset.kind); }));
        $$('[data-pay]', tb).forEach(b => b.addEventListener('click', () => { $$('[data-pay]', tb).forEach(x => x.classList.toggle('on', x === b)); send('bill', { pay: b.dataset.pay }); }));
        $('#callOther').addEventListener('click', () => { const n = $('#callNote').value.trim(); if (n) send('other', { note: n }); });
      }
      if (tab === 'orders') tb.innerHTML = `<section class="zp-card">${info.orders.length ? info.orders.map(o => `<a class="zp-mini" href="track.php?k=${esc(o.track)}"><span><b>#${esc(o.no)}</b> · ${fmt(o.total)} EGP</span><span class="badge">${esc(lang() === 'en' ? o.statusEn : o.statusAr)}</span></a>`).join('') : `<p style="color:var(--tx-2)">${t('لسه مطلبتش حاجة من الترابيزة دي.', 'No orders from this table yet.')}</p>`}</section>`;
    };
    const load = async () => {
      const j = await get('table', 't=' + encodeURIComponent(code));
      if (!j.ok) { box.innerHTML = `<section class="zp-card">${esc(j.msg)}</section>`; return false; }
      info = j; return true;
    };
    load().then(ok => { if (!ok) return; return ZOrder.init({ mode: 'table', tableCode: code, branch: info.branch.id, tableName: info.table.name, branchName: N(info.branch, 'name') }).then(paint); });
    document.addEventListener('zaza:ordered', () => { load().then(() => { tab = 'orders'; }); });
    setInterval(() => { if (tab === 'orders' || tab === 'service') load().then(ok => ok && tab === 'orders' && paint()); }, 15000);
    onLang(() => { paint(); });
  }

  /* ---------- pre-order for a booking ---------- */
  function preorder(){
    const box = $('#pre'), k = Q.get('k'); let res = null;
    const paint = () => {
      const r = res; const when = `${r.date} · ${r.time}`;
      box.innerHTML = `<section class="zp-hero"><div class="zp-ring"></div><p>${t('حجزك', 'Your booking')} ${esc(r.code)} · ${esc(N(r.branch, 'name'))}</p><div class="big">${esc(r.time)}</div><h2>${esc(r.date)} · ${r.guests} ${t('أشخاص', 'guests')}</h2>
        <p>${r.order ? t('عندك طلب مسبق بالفعل، تقدر تتابعه أو تضيف طلب تاني.', 'You already have a pre-order. Track it or add another.') : t('اختار أطباقك دلوقتي، حدد امتى نجهّزها، وهنستقبلك والسفرة جاهزة.', 'Choose your dishes now, set the time, and find your table served on arrival.')}</p>
        ${r.order ? `<div class="zp-acts"><a class="zo-btn" href="track.php?k=${esc(r.order.track)}">${t('تابع طلبك المسبق', 'Track your pre-order')} #${esc(r.order.no)}</a></div>` : ''}</section><div id="preMenu"></div>`;
      ZOrder.opts.resWhen = when;
      ZOrder.renderMenu($('#preMenu'));
    };
    get('res', 'k=' + encodeURIComponent(k || '')).then(j => {
      if (!j.ok) { box.innerHTML = `<section class="zp-card">${esc(j.msg)}</section>`; return; }
      res = j.res;
      if (['cancelled', 'noshow', 'done'].includes(res.status)) { box.innerHTML = `<section class="zp-card">${t('الحجز ده مش متاح للطلب المسبق.', 'This booking can no longer take a pre-order.')}</section>`; return; }
      ZOrder.init({ mode: 'preorder', resKey: k, branch: res.branch.id, resCode: res.code, guests: res.guests }).then(() => { paint(); if (Q.get('open')) ZOrder.open(); });
    });
    document.addEventListener('zaza:ordered', () => get('res', 'k=' + encodeURIComponent(k)).then(j => { if (j.ok) { res = j.res; paint(); } }));
    onLang(() => res && paint());
  }

  /* ---------- booking details ---------- */
  function reservation(){
    const box = $('#rsv'), k = Q.get('k'); let r = null;
    const ST = { pending: ['بانتظار التأكيد', 'Awaiting confirmation'], confirmed: ['مؤكد', 'Confirmed'], seated: ['أهلاً بيك، إنت في المطعم', 'Seated'], done: ['تمت الزيارة', 'Completed'], cancelled: ['ملغي', 'Cancelled'], noshow: ['لم يحضر', 'No-show'] };
    const paint = () => {
      box.innerHTML = `<section class="zp-hero"><div class="zp-ring"></div><p>${t('كود الحجز', 'Booking code')}</p><div class="big">${esc(r.code)}</div><h2>${esc(t(...ST[r.status] || [r.status, r.status]))}</h2>
        <p>${esc(N(r.branch, 'name'))} · ${esc(r.date)} · ${esc(r.time)} · ${r.guests} ${t('أشخاص', 'guests')}${r.table ? ' · ' + t('ترابيزة ', 'Table ') + esc(r.table) : ''}</p></section>
        <section class="zp-card"><div class="zp-acts">
          ${['pending', 'confirmed'].includes(r.status) ? `<a class="zo-btn" href="preorder.php?k=${esc(k)}">${r.order ? t('تابع/زوّد طلبك المسبق', 'Your pre-order') : t('اطلب مسبقًا من المنيو', 'Pre-order from the menu')}</a>` : ''}
          ${r.branch.map ? `<a class="zo-btn ghost" target="_blank" rel="noopener" href="https://www.google.com/maps?q=${esc(r.branch.map)}">${t('الموقع على الخريطة', 'Directions')}</a>` : ''}
          ${r.branch.phone ? `<a class="zo-btn ghost" href="tel:${esc(r.branch.phone)}">${t('اتصل بالفرع', 'Call the branch')}</a>` : ''}
          ${['pending', 'confirmed'].includes(r.status) ? `<button type="button" class="zo-btn ghost" id="rCancel" style="color:#d0463b">${t('إلغاء الحجز', 'Cancel booking')}</button>` : ''}</div><p id="rMsg" style="margin-top:10px;color:var(--tx-2)"></p></section>`;
      const c = $('#rCancel');
      if (c) c.addEventListener('click', async () => {
        if (c.dataset.sure !== '1') { c.dataset.sure = '1'; c.textContent = t('اضغط تاني للتأكيد', 'Tap again to confirm'); return; }
        const j = await post('rescancel', { k }); if (j.ok) { r.status = 'cancelled'; paint(); } else $('#rMsg').textContent = j.msg;
      });
    };
    get('res', 'k=' + encodeURIComponent(k || '')).then(j => { if (!j.ok) { box.innerHTML = `<section class="zp-card">${esc(j.msg)}</section>`; return; } r = j.res; paint(); });
    onLang(() => r && paint());
  }
  return { track, table, preorder, reservation };
})();
