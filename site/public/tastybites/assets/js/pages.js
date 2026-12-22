/* Tasty Bites – customer sub-pages: live order tracking, table QR (order + call the waiter), pre-order for a booking, booking details. */
window.ZPage = (() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const Q = new URLSearchParams(location.search);
  const lang = () => document.documentElement.lang === 'en' ? 'en' : 'ar';
  const t = (ar, en) => lang() === 'en' ? en : ar;
  const CUR = () => t('ج.م', 'EGP');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  const fmt = n => Math.round(+n || 0).toLocaleString('en-US');
  const hm = iso => { if (!iso) return ''; const d = new Date(iso); return d.toLocaleTimeString(lang() === 'en' ? 'en-GB' : 'en-GB', { hour: '2-digit', minute: '2-digit' }); };
  const N = (o, f) => o ? (lang() === 'en' ? o[f + 'En'] || o[f + 'Ar'] : o[f + 'Ar'] || o[f + 'En']) || '' : '';
  const get = async (a, q) => { const r = await fetch(`api/site.php?a=${a}&lang=${lang()}&${q}`, { cache: 'no-store' }); return r.json(); };
  const post = async (a, b) => { const r = await fetch(`api/site.php?a=${a}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ lang: lang() }, b)) }); return r.json(); };
  const ICON = { new: '✓', confirmed: '✓', cooking: '🔥', ready: '🛎', out: '🛵', arriving: '📍', done: '★' };
  const sub = (ar, en) => { const s = $('#zpSub'); s.dataset.ar = ar; s.dataset.en = en; s.textContent = t(ar, en); };
  const onLang = fn => document.addEventListener('tb:lang', fn);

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
      ${payNote(o)}
      ${o.allergy ? `<section class="zp-card zp-allergy">⚠️ ${t('حساسية مبلّغة للمطبخ', 'Allergy shared with the kitchen')}: <b>${esc(o.allergy)}</b></section>` : ''}
      ${o.status === 'done' && !o.reviewed && window.ZAcc ? `<section class="zp-card zp-rate"><div><b>${t('إيه رأيك في طلبك؟', 'How was your order?')}</b><span>${t('تقييمك بيساعدنا نتحسن، وبيكسبك نقاط.', 'Your review helps us improve and earns you points.')}</span></div><button type="button" class="zo-btn sm" data-rate>★ ${t('قيّم', 'Rate')}</button></section>` : ''}
      <section class="zp-card"><h3 style="margin-bottom:6px">${t('تفاصيل الطلب', 'Order details')}</h3>
        <div class="zp-lines">${o.items.map(l => `<div><span>${l.qty}× ${esc(lang() === 'en' ? l.nameEn : l.nameAr)}${l.ch && l.ch.nameAr ? ` · ${esc(N(l.ch, 'name'))}` : ''}${(l.add || []).length ? ` <small style="color:var(--acc)">+ ${esc(l.add.map(a => N(a, 'name')).join('، '))}</small>` : ''}${l.note ? ` <small style="color:var(--tx-3)">(${esc(l.note)})</small>` : ''}</span><span>${fmt(l.price * l.qty)}</span></div>`).join('')}</div>
        <div class="zp-tot"><div><span>${t('المجموع', 'Subtotal')}</span><b>${fmt(o.subtotal)}</b></div>
          ${o.discounts.map(d => `<div style="color:#3fa66b"><span>${esc(lang() === 'en' ? d.labelEn : d.labelAr)}</span><b>− ${fmt(d.amount)}</b></div>`).join('')}
          ${o.service ? `<div><span>${t('خدمة', 'Service')}</span><b>${fmt(o.service)}</b></div>` : ''}${o.vat ? `<div><span>${t('ضريبة', 'VAT')}</span><b>${fmt(o.vat)}</b></div>` : ''}
          ${o.delivery ? `<div><span>${t('توصيل', 'Delivery')}</span><b>${fmt(o.delivery)}</b></div>` : ''}
          <div class="t"><span>${t('الإجمالي', 'Total')}</span><b>${fmt(o.total)} ${CUR()}</b></div></div>
        <div class="zp-acts">${o.branch && o.branch.phone ? `<a class="zo-btn ghost" href="tel:${esc(o.branch.phone)}">${t('اتصل بالفرع', 'Call the branch')}</a>` : ''}<a class="zo-btn" href="./#menu">${t('اطلب تاني', 'Order again')}</a></div></section>`;
  }
  const PM = { cash: ['كاش عند الاستلام', 'Cash on delivery'], card: ['فيزا عند الاستلام', 'Card on delivery'], instapay: ['InstaPay', 'InstaPay'], vodafone: ['Vodafone Cash', 'Vodafone Cash'], online: ['أونلاين', 'Online'] };
  function payNote(o){
    const m = PM[o.payment] || PM.cash, st = o.payStatus;
    const s = st === 'review' ? t('بنراجع إيصال التحويل…', 'Checking your transfer…') : st === 'verified' ? t('تم تأكيد الدفع ✓', 'Payment confirmed ✓') : st === 'rejected' ? t('التحويل ما اتأكدش، الفرع هيكلمك', 'Transfer not confirmed, the branch will call you') : '';
    return `<section class="zp-card zp-pay s-${esc(st || 'none')}"><span>${t('الدفع', 'Payment')}: <b>${esc(t(m[0], m[1]))}</b>${o.giftUsed ? ` · ${t('كارت هدية', 'Gift card')} −${fmt(o.giftUsed)}` : ''}</span>${s ? `<em>${s}</em>` : ''}${o.due !== o.total ? `<b class="zp-due">${t('المطلوب', 'Due')}: ${fmt(o.due)} ${CUR()}</b>` : ''}</section>`;
  }
  function track(){
    const box = $('#trk'), k = Q.get('k');
    if (!k) {
      let hist = []; try { hist = JSON.parse(localStorage.getItem('tb-orders') || '[]'); } catch (e) {}
      const paint = () => { box.innerHTML = `<section class="zp-card"><h3>${t('طلباتك الأخيرة', 'Your recent orders')}</h3>${hist.length ? hist.map(h => `<a class="zp-mini" href="track.php?k=${esc(h.track)}"><b>#${esc(h.no)}</b><span class="badge">${t('تتبّع', 'Track')}</span></a>`).join('') : `<p style="color:var(--tx-2);margin-top:8px">${t('مفيش طلبات محفوظة على الجهاز ده. افتح لينك التتبع اللي وصلك في الرسالة.', 'No orders saved on this device. Open the tracking link from your confirmation message.')}</p>`}</section>`; };
      paint(); onLang(paint); return;
    }
    let last = null, timer;
    const load = async () => {
      try { const j = await get('track', 'k=' + encodeURIComponent(k)); if (!j.ok) { box.innerHTML = `<section class="zp-card">${esc(j.msg)}</section>`; return; }
        const changed = last && last.status !== j.order.status; last = j.order; box.innerHTML = orderCard(last); bindRate();
        if (changed && navigator.vibrate) navigator.vibrate(120);
        if (['done', 'cancelled'].includes(last.status)) clearInterval(timer);
      } catch (e) {}
    };
    load(); timer = setInterval(load, 10000);
    const bindRate = () => { const b = $('[data-rate]', box); if (b) b.addEventListener('click', () => ZAcc.review({ k, onDone: () => { last.reviewed = true; box.innerHTML = orderCard(last); } })); };
    onLang(() => { if (last) { box.innerHTML = orderCard(last); bindRate(); } });
  }

  /* ---------- table QR: service calls only, with live staff acknowledgement ---------- */
  function table(){
    const box = $('#tbl'), code = (Q.get('t') || '').toLowerCase();
    let info = null, msg = '', billOpen = false;
    const K = { waiter: ['🙋', 'نادي الويتر', 'Call the waiter'], bill: ['🧾', 'الحساب', 'The bill'], water: ['💧', 'مياه', 'Water'], napkins: ['🧻', 'مناديل', 'Napkins'], cutlery: ['🍴', 'أدوات أكل', 'Cutlery'], clean: ['✨', 'تنظيف الترابيزة', 'Clean the table'], other: ['💬', 'طلب تاني', 'Something else'] };
    const active = kind => info.calls.find(c => c.kind === kind && c.status !== 'done');
    const stTxt = c => c.status === 'ack' ? t(`جاي حالًا${c.by ? ' · ' + c.by : ''} ✋`, `On the way${c.by ? ' · ' + c.by : ''} ✋`) : c.status === 'done' ? t('تم ✓', 'Done ✓') : t('وصل الطلب… مستنيين حد يأكد', 'Sent… waiting for staff');
    const paint = () => {
      if (!info) return;
      sub(`${info.branch.nameAr} · ترابيزة ${info.table.name}`, `${info.branch.nameEn} · Table ${info.table.name}`);
      const kinds = (info.kinds || Object.keys(K)).filter(k => K[k] && k !== 'other');
      const live = info.calls.filter(c => c.status !== 'done' || (c.doneAt && Date.now() - new Date(c.doneAt) < 120000));
      box.innerHTML = `<section class="zp-hero"><div class="zp-ring"></div><p>${t('أهلاً بيك في', 'Welcome to')} Tasty Bites ${esc(N(info.branch, 'name'))}</p><div class="big">${t('ترابيزة', 'Table')} ${esc(info.table.name)}</div><p>${t('محتاج حاجة؟ اضغط والويتر هيأكد إنه جايلك.', 'Need anything? Tap and your waiter confirms they are coming.')}</p></section>
        ${live.length ? `<section class="zp-card tq-live">${live.map(c => `<div class="tq-row s-${esc(c.status)}"><span class="tq-i">${(K[c.kind] || K.other)[0]}</span><div><b>${esc(t((K[c.kind] || K.other)[1], (K[c.kind] || K.other)[2]))}${c.note ? ` · <small>${esc(c.note)}</small>` : ''}</b><span>${stTxt(c)}</span></div>${c.status === 'open' ? `<button type="button" class="tq-x" data-cancel="${esc(c.id)}">${t('إلغاء', 'Cancel')}</button>` : c.status === 'ack' ? '<i class="tq-pulse"></i>' : ''}</div>`).join('')}</section>` : ''}
        <section class="zp-card"><h3 style="margin-bottom:12px">${t('محتاج إيه؟', 'What do you need?')}</h3>
          <div class="calls">${kinds.map(k => `<button type="button" data-kind="${k}" class="${active(k) ? (active(k).status === 'ack' ? 'ack' : 'sent') : ''}"><span>${K[k][0]}</span>${t(K[k][1], K[k][2])}</button>`).join('')}</div>
          <div id="billPay" ${billOpen ? '' : 'hidden'} style="margin-top:14px"><p style="color:var(--tx-2);margin-bottom:8px">${t('هتدفع إزاي؟', 'How will you pay?')}</p><div class="zp-seg">${[['cash', 'كاش', 'Cash'], ['card', 'فيزا', 'Card'], ['instapay', 'InstaPay', 'InstaPay']].map(p => `<button type="button" data-pay="${p[0]}">${t(p[1], p[2])}</button>`).join('')}</div></div>
          <div class="tq-other"><input id="callNote" maxlength="160" placeholder="${t('طلب تاني؟ مثلاً: كرسي أطفال، شطة…', 'Something else? e.g. high chair, chili…')}"><button type="button" class="zo-btn sm" id="callOther">${t('ابعت', 'Send')}</button></div>
          <p id="callMsg" class="tq-msg">${esc(msg)}</p></section>
        ${info.orders.length ? `<section class="zp-card"><h3 style="margin-bottom:6px">${t('طلبات الترابيزة', 'Table orders')}</h3>${info.orders.map(o => `<a class="zp-mini" href="track.php?k=${esc(o.track)}"><span><b>#${esc(o.no)}</b> · ${fmt(o.total)} ${CUR()}</span><span class="badge">${esc(lang() === 'en' ? o.statusEn : o.statusAr)}</span></a>`).join('')}</section>` : ''}
        <section class="zp-card tq-foot"><a class="zo-btn ghost" href="./#menu">${t('شوف المنيو', 'See the menu')}</a>${window.ZAcc ? `<button type="button" class="zo-btn ghost" data-rate>★ ${t('قيّم زيارتك', 'Rate your visit')}</button>` : ''}</section>`;
      $$('[data-kind]', box).forEach(b => b.addEventListener('click', () => { if (b.dataset.kind === 'bill' && !active('bill')) { billOpen = true; $('#billPay').hidden = false; return; } if (!active(b.dataset.kind)) send(b.dataset.kind); }));
      $$('[data-pay]', box).forEach(b => b.addEventListener('click', () => { billOpen = false; send('bill', { pay: b.dataset.pay }); }));
      $('#callOther').addEventListener('click', () => { const n = $('#callNote').value.trim(); if (n) send('other', { note: n }); });
      $$('[data-cancel]', box).forEach(b => b.addEventListener('click', async () => { await post('call.cancel', { tableCode: code, id: b.dataset.cancel }); await load(); paint(); }));
      const r = $('[data-rate]', box); if (r) r.addEventListener('click', () => ZAcc.review({ branch: info.branch.id }));
    };
    const send = async (kind, extra = {}) => {
      const j = await post('call', Object.assign({ tableCode: code, kind }, extra));
      msg = j.ok ? (j.dup ? t('طلبك وصل قبل كده، استنى ثواني 🙏', 'Already requested, one moment') : t('وصل! هيظهر لك هنا أول ما الويتر يأكد.', 'Sent! You will see here when your waiter confirms.')) : (j.msg || '');
      if (navigator.vibrate) navigator.vibrate(40);
      await load(); paint();
    };
    let lastAck = '';
    const load = async () => {
      const j = await get('table', 't=' + encodeURIComponent(code));
      if (!j.ok) { box.innerHTML = `<section class="zp-card">${esc(j.msg)}</section>`; return false; }
      info = j;
      const acks = j.calls.filter(c => c.status === 'ack').map(c => c.id).join();
      if (lastAck !== '' && acks && acks !== lastAck && navigator.vibrate) navigator.vibrate([80, 60, 80]);
      lastAck = acks || '-';
      return true;
    };
    load().then(ok => ok && paint());
    setInterval(() => { if (document.hidden) return; load().then(ok => ok && paint()); }, 8000);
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
    document.addEventListener('tb:ordered', () => get('res', 'k=' + encodeURIComponent(k)).then(j => { if (j.ok) { res = j.res; paint(); } }));
    onLang(() => res && paint());
  }

  /* ---------- booking details ---------- */
  function reservation(){
    const box = $('#rsv'), k = Q.get('k'); let r = null, method = 'instapay', token = '';
    const depCard = () => {
      const d = r.deposit; if (!d) return '';
      if (r.status !== 'awaiting_deposit') return `<section class="zp-card zp-pay s-${d.status === 'verified' ? 'verified' : 'none'}"><span>${t('العربون', 'Deposit')}: <b>${fmt(d.amount)} ${CUR()}</b></span><em>${d.status === 'verified' ? t('مدفوع ✓ وبيتخصم من الفاتورة', 'Paid ✓, deducted from your bill') : d.status === 'review' ? t('بنراجع الإيصال…', 'Checking your receipt…') : ''}</em></section>`;
      if (d.status === 'review') return `<section class="zp-card zp-pay s-review"><span>${t('العربون', 'Deposit')}: <b>${fmt(d.amount)} ${CUR()}</b></span><em>${t('وصل الإيصال، الكاشير بيراجعه وهيأكد الحجز.', 'Receipt received; the cashier is verifying it.')}</em></section>`;
      const P = r.pay || {}; if (!P.instapay) method = 'vodafone';
      const v = method === 'instapay' ? P.instapay : P.vodafone, val = v ? (v.handle || v.number) : '';
      return `<section class="zp-card zp-dep"><h3>${t('ادفع العربون لتأكيد الحجز', 'Pay the deposit to confirm')}</h3><p>${t(`${fmt(d.amount)} جنيه بيتخصم من الفاتورة. حوّل وارفع صورة التحويل.`, `${fmt(d.amount)} EGP, deducted from your bill. Transfer and upload the screenshot.`)}</p>
        <div class="zo-seg">${P.instapay ? `<button type="button" data-m="instapay" class="${method === 'instapay' ? 'on' : ''}">InstaPay</button>` : ''}${P.vodafone ? `<button type="button" data-m="vodafone" class="${method === 'vodafone' ? 'on' : ''}">Vodafone Cash</button>` : ''}</div>
        ${v ? `<div class="zo-copy"><b dir="ltr">${esc(val)}</b><button type="button" data-copy="${esc(val)}">${t('نسخ', 'Copy')}</button></div><small style="color:var(--tx-3)">${t('باسم', 'Name')}: ${esc(v.name || '')}${v.link ? ` · <a href="${esc(v.link)}" target="_blank" rel="noopener" style="color:var(--acc)">${t('افتح InstaPay', 'Open InstaPay')}</a>` : ''}</small>` : ''}
        <label class="zo-upload${token ? ' done' : ''}"><input type="file" accept="image/*,application/pdf"><span>${token ? '✓ ' + t('اترفع الإيصال', 'Receipt uploaded') : '📎 ' + t('ارفع صورة التحويل', 'Upload the transfer screenshot')}</span></label>
        <p class="tq-msg" id="depMsg"></p><button type="button" class="zo-btn" id="depSend">${t('ابعت الإيصال', 'Send the receipt')}</button></section>`;
    };
    const bindDep = () => {
      $$('[data-m]', box).forEach(b => b.addEventListener('click', () => { method = b.dataset.m; paint(); }));
      $$('[data-copy]', box).forEach(b => b.addEventListener('click', () => { try { navigator.clipboard.writeText(b.dataset.copy); b.textContent = '✓'; } catch (e) {} }));
      const up = $('.zp-dep .zo-upload input', box); if (up) up.addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return; const l = up.nextElementSibling; l.textContent = t('جاري الرفع…', 'Uploading…'); try { token = await ZOrder.upload(f); paint(); } catch (er) { l.textContent = er.message; } });
      const sb = $('#depSend'); if (sb) sb.addEventListener('click', async () => {
        if (!token) { $('#depMsg').textContent = t('ارفع صورة التحويل الأول', 'Upload the screenshot first'); return; }
        sb.disabled = true; const j = await post('res.deposit', { k, receipt: token, method });
        if (j.ok) { r.deposit.status = 'review'; paint(); } else { $('#depMsg').textContent = j.msg || 'Error'; sb.disabled = false; }
      });
    };
    const ST = { awaiting_deposit: ['مستني العربون', 'Awaiting deposit'], waitlist: ['في قائمة الانتظار', 'On the waitlist'], pending: ['بانتظار التأكيد', 'Awaiting confirmation'], confirmed: ['مؤكد', 'Confirmed'], seated: ['أهلاً بيك، إنت في المطعم', 'Seated'], done: ['تمت الزيارة', 'Completed'], cancelled: ['ملغي', 'Cancelled'], noshow: ['لم يحضر', 'No-show'] };
    const paint = () => {
      box.innerHTML = `<section class="zp-hero"><div class="zp-ring"></div><p>${t('كود الحجز', 'Booking code')}</p><div class="big">${esc(r.code)}</div><h2>${esc(t(...ST[r.status] || [r.status, r.status]))}</h2>
        <p>${esc(N(r.branch, 'name'))} · ${esc(r.date)} · ${esc(r.time)} · ${r.guests} ${t('أشخاص', 'guests')}${r.table ? ' · ' + t('ترابيزة ', 'Table ') + esc(r.table) : ''}</p></section>
        ${depCard()}
        ${r.extras && r.extras.length ? `<section class="zp-card"><b>${t('هنجهزلك', 'We will prepare')}:</b> ${r.extras.map(x => esc(N(x, 'name'))).join(' · ')}</section>` : ''}
        <section class="zp-card"><div class="zp-acts">
          ${['pending', 'confirmed'].includes(r.status) ? `<a class="zo-btn" href="preorder.php?k=${esc(k)}">${r.order ? t('تابع/زوّد طلبك المسبق', 'Your pre-order') : t('اطلب مسبقًا من المنيو', 'Pre-order from the menu')}</a>` : ''}
          ${r.branch.map ? `<a class="zo-btn ghost" target="_blank" rel="noopener" href="https://www.google.com/maps?q=${esc(r.branch.map)}">${t('الموقع على الخريطة', 'Directions')}</a>` : ''}
          ${r.branch.phone ? `<a class="zo-btn ghost" href="tel:${esc(r.branch.phone)}">${t('اتصل بالفرع', 'Call the branch')}</a>` : ''}
          ${['pending', 'confirmed', 'awaiting_deposit', 'waitlist'].includes(r.status) ? `<button type="button" class="zo-btn ghost" id="rCancel" style="color:#d0463b">${t('إلغاء الحجز', 'Cancel booking')}</button>` : ''}</div><p id="rMsg" style="margin-top:10px;color:var(--tx-2)"></p></section>`;
      bindDep();
      const c = $('#rCancel');
      if (c) c.addEventListener('click', async () => {
        if (c.dataset.sure !== '1') { c.dataset.sure = '1'; c.textContent = t('اضغط تاني للتأكيد', 'Tap again to confirm'); return; }
        const j = await post('rescancel', { k }); if (j.ok) { r.status = 'cancelled'; paint(); } else $('#rMsg').textContent = j.msg;
      });
    };
    get('res', 'k=' + encodeURIComponent(k || '')).then(j => { if (!j.ok) { box.innerHTML = `<section class="zp-card">${esc(j.msg)}</section>`; return; } r = j.res; paint(); });
    onLang(() => r && paint());
  }
  /* ---------- driver page (link from the dashboard) ---------- */
  function driver(){
    const box = $('#drv'), k = Q.get('k'); let rows = [], name = '';
    const NEXT = { ready: ['out', 'استلمت وخرجت', 'Picked up'], confirmed: ['out', 'استلمت وخرجت', 'Picked up'], cooking: ['out', 'استلمت وخرجت', 'Picked up'], out: ['arriving', 'وصلت قريب', 'Arriving'], arriving: ['done', 'تم التسليم', 'Delivered'] };
    const PMs = { cash: 'كاش', card: 'فيزا', instapay: 'InstaPay', vodafone: 'Vodafone Cash', online: 'Online' };
    const paint = () => {
      sub(name, name);
      box.innerHTML = rows.length ? rows.map(o => { const nx = NEXT[o.status]; const maps = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent((o.address || '') + ' ' + (o.area || ''));
        return `<section class="zp-card dv ${o.status === 'done' ? 'off' : ''}"><div class="dv-h"><b dir="ltr">#${esc(o.no)}</b><span class="badge">${esc(t(...({ ready: ['جاهز', 'Ready'], out: ['معاك', 'With you'], arriving: ['قربت', 'Arriving'], done: ['اتسلم', 'Delivered'], cooking: ['بيتطبخ', 'Cooking'], confirmed: ['مؤكد', 'Confirmed'], new: ['جديد', 'New'] }[o.status] || [o.status, o.status])))}</span></div>
          <p><b>${esc(o.name)}</b> · <a href="tel:${esc(o.phone)}" dir="ltr">${esc(o.phone)}</a></p><p>${esc(o.address)}${o.area ? ' · ' + esc(o.area) : ''}</p>${o.notes ? `<p style="color:var(--tx-3)">📝 ${esc(o.notes)}</p>` : ''}
          <p class="dv-items">${esc(o.items.join(' · '))}</p>
          <div class="dv-pay ${o.paid ? 'ok' : ''}">${o.paid ? t('مدفوع ✓', 'Paid ✓') : t(`حصّل ${fmt(o.due)} جنيه`, `Collect ${fmt(o.due)} ${CUR()}`)} · ${esc(PMs[o.payment] || o.payment)}</div>
          <div class="zp-acts"><a class="zo-btn ghost" target="_blank" rel="noopener" href="${maps}">${t('الخريطة', 'Map')}</a><a class="zo-btn ghost" href="https://wa.me/${esc(String(o.phone).replace(/^0/, '20'))}" target="_blank" rel="noopener">WhatsApp</a>${nx ? `<button type="button" class="zo-btn" data-st="${nx[0]}" data-id="${esc(o.id)}">${t(nx[1], nx[2])}</button>` : ''}</div></section>`; }).join('')
        : `<section class="zp-card">${t('مفيش طلبات معاك دلوقتي.', 'No orders assigned to you right now.')}</section>`;
      $$('[data-st]', box).forEach(b => b.addEventListener('click', async () => { b.disabled = true; const j = await post('drv.status', { k, id: b.dataset.id, status: b.dataset.st }); if (!j.ok) b.textContent = j.msg || 'Error'; setTimeout(load, j.ok ? 0 : 1500); }));
    };
    const load = async () => { const j = await get('drv', 'k=' + encodeURIComponent(k || '')); if (!j.ok) { box.innerHTML = `<section class="zp-card">${esc(j.msg)}</section>`; return; } rows = j.rows; name = j.driver.name; paint(); };
    load(); setInterval(() => { if (!document.hidden) load(); }, 20000); onLang(() => paint());
  }
  return { track, table, preorder, reservation, driver };
})();
