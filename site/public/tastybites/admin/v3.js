/* Tasty Bites control room v3: kitchen screen, quick ops + sold out, drivers, deposits, payment checks, reviews, members & referrals,
   gift cards, campaigns, payment settings, thermal receipt designer + printing, customer profile. Uses the helpers admin.js exposes on window.ZA. */
(() => {
  const Z = window.ZA; if (!Z) return;
  const { $, $$, api, qs, esc, fmt, money, dt, ago, toast, ok, fail, BR, chip, brSelect, modal, closeModal, formData, VIEWS } = Z;
  const can = s => Z.ME.sections.includes(s);
  const PAYL = { cash: 'كاش', card: 'فيزا عند الاستلام', cardOnDelivery: 'فيزا عند الاستلام', instapay: 'InstaPay', vodafone: 'Vodafone Cash', online: 'أونلاين' };
  const PST = { review: ['s-new', 'إيصال للمراجعة'], awaiting: ['s-cooking', 'لسه ماتحوّلش'], verified: ['s-done', 'الدفع مؤكد ✔'], rejected: ['s-cancelled', 'الإيصال مرفوض'], cod: ['', 'عند الاستلام'] };
  const receiptUrl = t => `api.php?a=receipt.file&t=${encodeURIComponent(t)}`;
  const receiptView = t => t ? (/\.pdf$/.test(t) ? `<a class="b" target="_blank" rel="noopener" href="${receiptUrl(t)}">📄 فتح الإيصال (PDF)</a>` : `<a href="${receiptUrl(t)}" target="_blank" rel="noopener"><img class="rcpt" src="${receiptUrl(t)}" alt="إيصال التحويل"></a>`) : '<p class="muted">لسه العميل مرفعش إيصال.</p>';
  let DRV = null, RCFG = null;
  const drivers = async () => DRV || (DRV = (await api('drivers')).rows);
  const rcfg = async () => RCFG || (RCFG = await api('receipt.cfg'));

  /* ================= hooks into admin.js ================= */
  const ZA3 = window.ZA3 = {};
  ZA3.orderExtras = async (o, m) => {
    const box = $('#v3Order', m);
    if (box && o.payment && !['cash', 'card', 'cardOnDelivery'].includes(o.payment)) {
      const p = PST[o.payStatus] || PST.awaiting;
      box.innerHTML = `<div class="card pay-card"><h3><span class="grow">💳 ${esc(PAYL[o.payment] || o.payment)}</span><span class="chip ${p[0]}">${p[1]}</span></h3>${receiptView(o.receipt)}
        ${o.payStatus !== 'verified' ? `<div class="row" style="margin-top:10px"><button class="b b-ok" data-pay="verify">✔ التحويل وصل</button>${o.payStatus !== 'rejected' ? '<button class="b b-bad" data-pay="reject">✕ مرفوض</button>' : ''}</div>` : ''}</div>`;
      $$('[data-pay]', box).forEach(b => b.onclick = async () => { try { const j = await api('order.pay', { id: o.id, verdict: b.dataset.pay }); toast(`${j.order.payStatus === 'verified' ? 'اتأكد الدفع' : 'اترفض الإيصال'}${j.wa ? `<br><a class="b b-sm b-wa" style="margin-top:6px" target="_blank" rel="noopener" href="${esc(j.wa)}">بلّغ العميل على واتساب</a>` : ''}`, '', '✔'); Z.openOrder(o.id, j.order); Z.refresh(); } catch (e) { fail(e); } });
    }
    const dr = $('#drvRow', m);
    if (dr) {
      try { const list = (await drivers()).filter(d => d.active && (!d.branch || d.branch === o.branch));
        dr.innerHTML = `<span>🛵</span><select id="drvSel" style="flex:1"><option value="">اختار الطيار…</option>${list.map(d => `<option value="${d.id}" ${d.id === o.driverId ? 'selected' : ''}>${esc(d.name)} · ${esc(d.phone)}${d.open ? ` (${d.open} طلب معاه)` : ''}</option>`).join('')}</select><button class="b b-sm b-main" type="button" id="drvGo">تعيين</button>${o.driver ? `<span class="chip">${esc(o.driver)}</span>` : ''}`;
        $('#drvGo', m).onclick = async () => { try { const j = await api('order.assign', { id: o.id, driverId: $('#drvSel', m).value }); DRV = null; toast(`اتعيّن الطيار${j.wa ? `<br><a class="b b-sm b-wa" style="margin-top:6px" target="_blank" rel="noopener" href="${esc(j.wa)}">ابعت الطلب للطيار على واتساب</a>` : ''}`, '', '✔'); Z.openOrder(o.id, j.order); } catch (e) { fail(e); } };
      } catch (e) { dr.innerHTML = '<span class="muted">الدليفري: مفيش صلاحية</span>'; }
    }
    $$('[data-print]', m).forEach(b => b.onclick = () => printOrder(o, b.dataset.print));
  };
  ZA3.resExtras = rows => {
    $$('[data-dep]').forEach(b => b.onclick = () => depositModal(rows.find(r => r.id === b.dataset.dep)));
    $$('[data-promote]').forEach(b => b.onclick = () => api('res.promote', { id: b.dataset.promote }).then(j => { ok(`اتنقل الحجز ${j.res.code} واتبعت للعميل ${j.res.status === 'awaiting_deposit' ? 'لينك العربون' : 'التأكيد'}`); VIEWS.res(true); }).catch(fail));
  };
  function depositModal(r) {
    const m = modal(`<h2>عربون حجز ${esc(r.code)}</h2><p>${esc(r.name)} · <span class="num">${esc(r.phone)}</span> · ${esc(BR(r.branch))} · <span class="num">${esc(r.date)} ${esc(r.time)}</span> · ${r.guests} أشخاص</p>
      <p>المبلغ: <b class="num">${fmt(r.deposit.amount)} EGP</b> عن طريق <b>${esc(PAYL[r.deposit.method] || r.deposit.method)}</b></p>${receiptView(r.deposit.receipt)}
      <div class="row" style="margin-top:14px"><button class="b b-ok" data-v="verify">✔ العربون وصل، أكّد الحجز</button><button class="b b-bad" data-v="reject">✕ الإيصال مش واضح / مرفوض</button></div>
      <p class="hint">التأكيد بيبعت للعميل رسالة تأكيد الحجز تلقائيًا، والرفض بيبعتله يرفع إيصال تاني.</p>`, true);
    $$('[data-v]', m).forEach(b => b.onclick = () => api('res.deposit', { id: r.id, verdict: b.dataset.v }).then(() => { closeModal(); ok(b.dataset.v === 'verify' ? 'الحجز اتأكد' : 'اتبعت للعميل يرفع إيصال تاني'); VIEWS.res(true); }).catch(fail));
  }

  /* ================= thermal receipt + kitchen ticket ================= */
  function receiptHTML(o, c, kind, meta) {
    const s = c.show || {}, w = +c.width || 80, L = c.lang || 'ar', b = meta.branches[o.branch] || {};
    const nm = l => L === 'en' ? (l.nameEn || l.nameAr) : L === 'both' ? `${l.nameAr}<br><i>${l.nameEn || ''}</i>` : l.nameAr;
    const T = (ar, en) => L === 'en' ? en : L === 'both' ? `${ar} / ${en}` : ar;
    const pick = k => L === 'en' ? c[k + 'En'] : c[k + 'Ar'];
    const lines = o.items.map(l => `<tr><td class="q">${l.qty}</td><td>${nm(l)}${s.addons !== false && l.ch ? `<div class="sub">↳ ${esc(L === 'en' ? l.ch.nameEn : l.ch.nameAr)}</div>` : ''}${s.addons !== false && (l.add || []).length ? `<div class="sub">+ ${l.add.map(a => esc(L === 'en' ? a.nameEn : a.nameAr)).join(', ')}</div>` : ''}${s.notes !== false && l.note ? `<div class="sub nt">* ${esc(l.note)}</div>` : ''}</td>${kind === 'kitchen' ? '' : `<td class="p">${fmt(l.price * l.qty)}</td>`}</tr>`).join('');
    const row = (k, v, cls = '') => `<div class="r ${cls}"><span>${k}</span><b>${v}</b></div>`;
    const css = `@page{size:${w}mm auto;margin:0}*{box-sizing:border-box}body{margin:0;width:${w}mm;padding:${w === 58 ? 2 : 4}mm;font:${c.fontSize || 12}px/1.45 'IBM Plex Sans Arabic',Tahoma,Arial,sans-serif;color:#000;direction:${L === 'en' ? 'ltr' : 'rtl'}}
      .c{text-align:center}.lg{width:${w === 58 ? 26 : 34}mm;margin:0 auto 2mm;display:block}h1{font-size:1.35em;margin:0;letter-spacing:.08em}.m{font-size:.92em}.hr{border-top:1px dashed #000;margin:2mm 0}
      table{width:100%;border-collapse:collapse}td{vertical-align:top;padding:1px 0}.q{width:7mm;font-weight:700}.p{text-align:end;white-space:nowrap}.sub{font-size:.85em}.nt{font-weight:700}
      .r{display:flex;justify-content:space-between;gap:4mm}.tot{font-size:1.25em;border-top:1px solid #000;margin-top:1mm;padding-top:1mm}.big{font-size:1.6em;font-weight:800;text-align:center}.al{border:2px solid #000;padding:1.5mm;font-weight:800;margin:2mm 0;text-align:center}
      .qr{width:22mm;height:22mm;margin:2mm auto 0;display:block}`;
    if (kind === 'kitchen') return `<!doctype html><html><head><meta charset="utf-8"><style>${css} body{font-size:${(+c.fontSize || 12) + 3}px}</style></head><body>
      <div class="big">#${esc(o.no)}</div><div class="c">${esc(T({ delivery: 'توصيل', pickup: 'استلام', dinein: 'صالة', preorder: 'مع الحجز' }[o.type] || o.type, o.type))}${o.table ? ' · ' + T('ترابيزة', 'Table') + ' ' + esc(o.table) : ''}</div>
      <div class="c m">${dt(o.at)}${o.when ? ' · ' + esc(o.when) : ''}</div><div class="hr"></div><table>${lines}</table>
      ${o.allergy ? `<div class="al">⚠ ${T('حساسية', 'ALLERGY')}: ${esc(o.allergy)}</div>` : ''}${o.notes ? `<div class="hr"></div><div class="nt">${esc(o.notes)}</div>` : ''}</body></html>`;
    const qrImg = s.qr !== false && window.qrcode && o.track ? (() => { const q = qrcode(0, 'M'); q.addData(meta.site + 'track.php?k=' + o.track); q.make(); return `<img class="qr" src="${q.createDataURL(4, 0)}" alt="">`; })() : '';
    return `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>
      <div class="c">${c.logo ? '<img class="lg" src="../assets/img/logo-navy.svg" alt="">' : ''}<h1>${esc(pick('header') || meta.brand)}</h1>
      ${s.branch !== false ? `<div class="m">${esc(L === 'en' ? b.nameEn : b.nameAr)}${b.phone ? ' · ' + esc(b.phone) : ''}</div>` : ''}${c.taxNo ? `<div class="m">${T('رقم ضريبي', 'Tax No')}: ${esc(c.taxNo)}</div>` : ''}
      ${pick('welcome') ? `<div class="m" style="margin-top:1mm">${esc(pick('welcome'))}</div>` : ''}</div><div class="hr"></div>
      ${s.no !== false ? row(T('رقم الطلب', 'Order'), '#' + esc(o.no)) : ''}${s.date !== false ? row(T('التاريخ', 'Date'), dt(o.at)) : ''}
      ${s.type !== false ? row(T('النوع', 'Type'), esc(T({ delivery: 'توصيل', pickup: 'استلام', dinein: 'صالة', preorder: 'مع الحجز' }[o.type] || o.type, o.type))) : ''}${s.table !== false && o.table ? row(T('ترابيزة', 'Table'), esc(o.table)) : ''}
      ${s.customer !== false && o.name ? row(T('العميل', 'Guest'), esc(o.name)) : ''}${s.phone !== false && o.phone ? row(T('موبايل', 'Mobile'), esc(o.phone)) : ''}${s.address !== false && o.address ? `<div class="m">${esc(o.address)}</div>` : ''}
      <div class="hr"></div><table>${lines}</table><div class="hr"></div>
      ${row(T('المجموع', 'Subtotal'), fmt(o.subtotal))}${s.discounts !== false ? (o.discounts || []).map(d => row(esc(L === 'en' ? (d.labelEn || d.labelAr) : d.labelAr), '−' + fmt(d.amount))).join('') : ''}
      ${s.service !== false && o.service ? row(T('خدمة', 'Service'), fmt(o.service)) : ''}${s.vat !== false && o.vat ? row(T('ضريبة', 'VAT'), fmt(o.vat)) : ''}${s.delivery !== false && o.delivery ? row(T('توصيل', 'Delivery'), fmt(o.delivery)) : ''}
      ${row(T('الإجمالي', 'TOTAL'), fmt(o.total) + ' EGP', 'tot')}${o.giftUsed ? row(T('كارت هدية', 'Gift card'), '−' + fmt(o.giftUsed)) + row(T('المطلوب', 'Due'), fmt(o.due) + ' EGP', 'tot') : ''}
      ${s.payment !== false ? row(T('الدفع', 'Payment'), esc(PAYL[o.payment] || o.payment || '')) : ''}${s.cashier !== false ? row(T('الكاشير', 'Cashier'), esc((Z.ME.me.name || ''))) : ''}
      ${s.notes !== false && o.notes ? `<div class="hr"></div><div class="m">${esc(o.notes)}</div>` : ''}${o.allergy ? `<div class="al">⚠ ${T('حساسية', 'Allergy')}: ${esc(o.allergy)}</div>` : ''}
      ${pick('promo') ? `<div class="hr"></div><div class="c m"><b>${esc(pick('promo'))}</b></div>` : ''}<div class="hr"></div><div class="c m" style="white-space:pre-line">${esc(pick('footer') || '')}</div>${qrImg}</body></html>`;
  }
  async function printOrder(o, kind) {
    try { const meta = await rcfg(); const html = receiptHTML(o, meta.cfg, kind, meta);
      let f = $('#printFrame'); if (!f) { f = document.createElement('iframe'); f.id = 'printFrame'; f.style.cssText = 'position:fixed;width:0;height:0;border:0;left:-9999px'; document.body.appendChild(f); }
      f.srcdoc = html; f.onload = () => setTimeout(() => { f.contentWindow.focus(); f.contentWindow.print(); }, 250);
    } catch (e) { fail(e); }
  }

  /* ================= kitchen screen ================= */
  let kBranch = '';
  VIEWS.kitchen = async (silent) => {
    const j = await api('kitchen'); const now = new Date(j.now).getTime();
    const rows = j.rows.filter(o => !kBranch || o.branch === kBranch);
    const late = o => { const m = (now - new Date(o.at)) / 60000; return m > (o.eta || 30) ? 'late' : m > (o.eta || 30) * .7 ? 'warn' : ''; };
    const next = { new: ['confirmed', 'استلام'], confirmed: ['cooking', 'ابدأ'], cooking: ['ready', 'جاهز ✔'], ready: null };
    const html = `<div class="toolbar">${Z.ME.me.branch ? '' : `<div class="seg"><button type="button" data-kb="" class="${!kBranch ? 'on' : ''}">كل الفروع</button>${Z.ME.branches.filter(b => b.active).map(b => `<button type="button" data-kb="${b.id}" class="${b.id === kBranch ? 'on' : ''}">${esc(b.nameAr)}</button>`).join('')}</div>`}
      <span class="grow"></span><span class="muted">بيتحدث تلقائيًا · الأحمر = متأخر</span><button class="b" id="kFull">⛶ ملء الشاشة</button></div>
      <div class="kds">${rows.map(o => { const mins = Math.round((now - new Date(o.at)) / 60000), n = next[o.status];
        return `<div class="kt ${late(o)} k-${o.status}"><div class="kt-h"><b>#${esc(o.no)}</b><span>${esc({ delivery: 'توصيل', pickup: 'استلام', dinein: 'صالة', preorder: 'مع الحجز' }[o.type] || o.type)}${o.table ? ' · ت ' + esc(o.table) : ''}</span><span class="num kt-t">${mins}′</span></div>
          ${Z.ME.me.branch ? '' : `<small class="muted">${esc(BR(o.branch))}${o.when ? ' · ' + esc(o.when) : ''}</small>`}
          ${o.allergy ? `<div class="allergy-flag">⚠️ ${esc(o.allergy)}</div>` : ''}
          <ul>${o.items.map(l => `<li><b class="num">${l.qty}×</b> ${esc(l.nameAr)}${l.ch ? `<small>↳ ${esc(l.ch)}</small>` : ''}${l.add.length ? `<small>+ ${l.add.map(esc).join('، ')}</small>` : ''}${l.note ? `<small class="nt">📝 ${esc(l.note)}</small>` : ''}</li>`).join('')}</ul>
          ${o.notes ? `<p class="nt">📝 ${esc(o.notes)}</p>` : ''}
          <div class="row">${chip(o.status)}<span class="grow"></span>${n ? `<button class="b b-main" data-kgo="${o.id}" data-s="${n[0]}">${n[1]}</button>` : '<span class="muted">مستني الاستلام</span>'}</div></div>`; }).join('') || '<div class="card empty">المطبخ فاضي دلوقتي ✔</div>'}</div>`;
    $('#view').innerHTML = html;
    $$('[data-kb]').forEach(b => b.onclick = () => { kBranch = b.dataset.kb; VIEWS.kitchen(); });
    $$('[data-kgo]').forEach(b => b.onclick = () => api('order.status', { id: b.dataset.kgo, status: b.dataset.s }).then(() => VIEWS.kitchen(true)).catch(fail));
    $('#kFull').onclick = () => { const v = $('#view'); (v.requestFullscreen || v.webkitRequestFullscreen || (() => {})).call(v); };
  };

  /* ================= quick operations + sold out today ================= */
  let soQ = '';
  VIEWS.soldout = async () => {
    const j = await api('soldout.list'); const mine = j.branch;
    const paint = () => {
      const rows = j.rows.filter(it => !soQ || (it.nameAr + it.cat).includes(soQ));
      $('#view').innerHTML = `<div class="grid g3">${j.branches.map(b => `<div class="card qb" data-qb="${b.id}"><h3><span class="grow">${esc(b.nameAr)}</span>${b.online ? '<span class="chip s-done">بيستقبل أونلاين</span>' : '<span class="chip s-cancelled">الأونلاين مقفول</span>'}</h3>
          <label class="chk"><input type="checkbox" data-k="online" ${b.online ? 'checked' : ''}> استقبال طلبات أونلاين</label>
          <label class="chk"><input type="checkbox" data-k="busy" ${b.busy ? 'checked' : ''}> زحمة دلوقتي (يظهر للعميل)</label>
          <div class="row" style="margin-top:6px"><span class="grow">وقت إضافي للتجهيز</span><div class="seg">${[0, 10, 20, 30, 45].map(n => `<button type="button" data-xp="${n}" class="${b.extraPrep === n ? 'on' : ''}">${n ? '+' + n : '0'}</button>`).join('')}</div></div></div>`).join('')}</div>
        <div class="card" style="margin-top:14px"><h3><span class="grow">⚡ خلص النهارده ${mine ? '· ' + esc(BR(mine)) : ''}</span><input type="search" id="soQ" placeholder="بحث عن صنف" value="${esc(soQ)}" style="width:220px"></h3>
          <p class="hint">${mine ? 'اقفل الصنف اللي خلص في فرعك بس، والفروع التانية مش بتتأثر.' : 'اقفل الصنف في فرع معين، أو في كل الفروع مرة واحدة.'} العميل بيشوفه "خلص النهارده" فورًا.</p>
          <div class="so-list">${rows.map(it => `<div class="so ${it.available ? '' : 'off'}">${it.image ? `<img src="../${esc(it.image)}" alt="" loading="lazy">` : '<span class="ph"></span>'}<div class="grow"><b>${esc(it.nameAr)}</b><small class="muted">${esc(it.cat)}</small></div>
            ${mine ? `<label class="sw" title="متاح في فرعي"><input type="checkbox" data-so="${it.id}" data-b="${mine}" ${it.offAt.includes(mine) ? '' : 'checked'}><span></span></label>`
              : `<div class="row so-br">${j.branches.map(b => `<label class="chk sm"><input type="checkbox" data-so="${it.id}" data-b="${b.id}" ${it.offAt.includes(b.id) || !it.available ? '' : 'checked'} ${it.available ? '' : 'disabled'}> ${esc(b.nameAr)}</label>`).join('')}<label class="sw" title="متاح في كل الفروع"><input type="checkbox" data-so="${it.id}" data-b="" ${it.available ? 'checked' : ''}><span></span></label></div>`}</div>`).join('')}</div></div>`;
      $$('[data-qb]').forEach(card => { const id = card.dataset.qb;
        $$('[data-k]', card).forEach(c => c.onchange = () => api('branch.quick', { id, [c.dataset.k]: c.checked }).then(r => { Object.assign(j.branches.find(b => b.id === id), r.row); ok('اتحدث'); paint(); }).catch(fail));
        $$('[data-xp]', card).forEach(c => c.onclick = () => api('branch.quick', { id, extraPrep: +c.dataset.xp }).then(r => { Object.assign(j.branches.find(b => b.id === id), r.row); ok('وقت التجهيز اتحدث على الموقع'); paint(); }).catch(fail)); });
      $$('[data-so]').forEach(c => c.onchange = () => api('item.soldout', { id: c.dataset.so, branch: c.dataset.b, off: !c.checked }).then(r => { Object.assign(j.rows.find(i => i.id === c.dataset.so), r); ok(c.checked ? 'الصنف رجع متاح' : 'اتعلّم خلص'); paint(); }).catch(fail));
      const q = $('#soQ'); q.oninput = () => { soQ = q.value.trim(); clearTimeout(q._t); q._t = setTimeout(() => { paint(); const n = $('#soQ'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); };
    };
    paint();
  };

  /* ================= drivers ================= */
  VIEWS.drivers = async () => {
    const j = await api('drivers'); DRV = j.rows;
    $('#view').innerHTML = `<div class="toolbar"><span class="grow hint">كل طيار ليه لينك خاص يفتحه على موبايله: يشوف الطلبات المتعينة له بالعنوان والمبلغ المطلوب، ويحدّث "في الطريق / وصل / اتسلم" بنفسه، والعميل بيشوف التحديث في صفحة التتبع.</span><button class="b b-main" id="dNew">+ طيار</button></div>
      <div class="tw"><table class="t"><thead><tr><th>الطيار</th><th>الفرع</th><th>معاه دلوقتي</th><th>وصّل النهارده</th><th>الحالة</th><th></th></tr></thead><tbody>${j.rows.map(d => `<tr><td><b>${esc(d.name)}</b><br><small class="num muted">${esc(d.phone)}</small></td><td>${d.branch ? esc(BR(d.branch)) : 'كل الفروع'}</td><td class="num">${d.open}</td><td class="num">${d.today}</td>
        <td>${d.active ? '<span class="chip s-done">شغال</span>' : '<span class="chip s-cancelled">موقوف</span>'}</td><td><div class="row"><a class="b b-sm b-wa" target="_blank" rel="noopener" href="https://wa.me/${esc(Z.waNum(d.phone))}?text=${encodeURIComponent('لينك طلباتك في Tasty Bites: ' + d.link)}">ابعت اللينك</a><button class="b b-sm" data-copy="${esc(d.link)}">نسخ اللينك</button><button class="b b-sm" data-d="${d.id}">تعديل</button></div></td></tr>`).join('') || '<tr><td colspan="6" class="empty">لسه مفيش طيارين</td></tr>'}</tbody></table></div>`;
    $$('[data-copy]').forEach(b => b.onclick = () => navigator.clipboard.writeText(b.dataset.copy).then(() => ok('اتنسخ')).catch(() => prompt('انسخ اللينك', b.dataset.copy)));
    $$('[data-d]').forEach(b => b.onclick = () => driverModal(j.rows.find(d => d.id === b.dataset.d)));
    $('#dNew').onclick = () => driverModal({ active: true, branch: Z.ME.me.branch });
  };
  function driverModal(d) {
    const m = modal(`<h2>${d.id ? 'طيار: ' + esc(d.name) : 'طيار جديد'}</h2><div class="grid g2" id="df"><label class="f">الاسم<input name="name" value="${esc(d.name || '')}"></label><label class="f">الموبايل<input name="phone" dir="ltr" value="${esc(d.phone || '')}"></label>
      <label class="f">الفرع${Z.ME.me.branch ? brSelect(d.branch, false) : `<select name="branch"><option value="">كل الفروع</option>${Z.ME.branches.map(b => `<option value="${b.id}" ${b.id === d.branch ? 'selected' : ''}>${esc(b.nameAr)}</option>`).join('')}</select>`}</label>
      <div class="row"><label class="chk"><input type="checkbox" name="active" ${d.active !== false ? 'checked' : ''}> شغال</label>${d.id ? '<label class="chk"><input type="checkbox" name="regen"> لينك جديد (القديم يقف)</label>' : ''}</div></div>
      <div class="row" style="margin-top:14px"><button class="b b-main" id="dSave">حفظ</button>${d.id ? '<button class="b b-bad" id="dDel">حذف</button>' : ''}</div>`, true);
    $('#dSave', m).onclick = () => api('driver.save', { row: Object.assign({ id: d.id }, formData($('#df', m))) }).then(() => { closeModal(); DRV = null; ok('اتحفظ'); VIEWS.drivers(); }).catch(fail);
    const del = $('#dDel', m); if (del) del.onclick = () => { if (!del.dataset.sure) { del.dataset.sure = 1; del.textContent = 'تأكيد الحذف'; return; } api('driver.delete', { id: d.id }).then(() => { closeModal(); DRV = null; VIEWS.drivers(); }).catch(fail); };
  }

  /* ================= reviews ================= */
  let rvSt = 'pending';
  const stars = n => '★★★★★'.slice(0, n) + '<span class="muted">' + '★★★★★'.slice(n) + '</span>';
  VIEWS.reviews = async () => {
    const j = await api('reviews', undefined, qs({ status: rvSt }));
    $('#view').innerHTML = `<div class="grid g3"><div class="stat acc"><small>مستني موافقة</small><b>${j.stats.pending}</b></div><div class="stat"><small>منشور</small><b>${j.stats.approved}</b></div><div class="stat"><small>متوسط التقييم</small><b>${j.stats.avg || '—'}</b><em>/ 5</em></div></div>
      <div class="toolbar" style="margin-top:14px"><div class="seg">${[['pending', 'مستني موافقة'], ['approved', 'منشور'], ['rejected', 'مرفوض'], ['', 'الكل']].map(s => `<button type="button" data-rv="${s[0]}" class="${rvSt === s[0] ? 'on' : ''}">${s[1]}</button>`).join('')}</div><span class="grow"></span><span class="hint">الموافقة بتنشر التقييم وبتدي العميل ${j.points} نقطة (مرة واحدة)</span></div>
      <div class="grid g2">${j.rows.map(r => `<div class="card rv"><div class="row"><b class="grow">${esc(r.name)} ${r.order ? '<span class="chip s-done">طلب مؤكد</span>' : ''}</b><span class="stars">${stars(r.rating)}</span></div>
        <small class="muted">${r.kind === 'dish' ? '🍽 ' + esc(r.itemName) : '🏛 تقييم المطعم'}${r.branch ? ' · ' + esc(BR(r.branch)) : ''} · ${dt(r.at)}${r.phone ? ' · <span class="num">' + esc(r.phone) + '</span>' : ''}</small>
        <p>${esc(r.text) || '<span class="muted">بدون تعليق</span>'}</p>
        <label class="f">رد Tasty Bites (بيظهر تحت التقييم)<input data-reply="${r.id}" value="${esc(r.reply || '')}" placeholder="شكرًا لذوقك…"></label>
        <div class="row" style="margin-top:8px">${r.status !== 'approved' ? `<button class="b b-sm b-ok" data-rs="${r.id}" data-v="approved">نشر ✔</button>` : '<span class="chip s-done">منشور</span>'}${r.status !== 'rejected' ? `<button class="b b-sm" data-rs="${r.id}" data-v="rejected">رفض</button>` : ''}<button class="b b-sm b-bad" data-rdel="${r.id}">حذف</button></div></div>`).join('') || '<div class="card empty">مفيش تقييمات هنا</div>'}</div>`;
    $$('[data-rv]').forEach(b => b.onclick = () => { rvSt = b.dataset.rv; VIEWS.reviews(); });
    $$('[data-rs]').forEach(b => b.onclick = () => api('review.update', { id: b.dataset.rs, status: b.dataset.v, reply: $(`[data-reply="${b.dataset.rs}"]`).value }).then(() => { ok(b.dataset.v === 'approved' ? 'اتنشر على الموقع' : 'اترفض'); VIEWS.reviews(); }).catch(fail));
    $$('[data-reply]').forEach(i => i.onchange = () => api('review.update', { id: i.dataset.reply, reply: i.value }).then(() => ok('اتحفظ الرد')).catch(fail));
    $$('[data-rdel]').forEach(b => b.onclick = () => { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'تأكيد'; return; } api('review.delete', { id: b.dataset.rdel }).then(() => VIEWS.reviews()).catch(fail); });
  };

  /* ================= members + referrals ================= */
  let mbQ = '';
  VIEWS.members = async () => {
    const j = await api('members', undefined, qs({ q: mbQ }));
    $('#view').innerHTML = `<div class="grid g3"><div class="stat acc"><small>أعضاء بحساب</small><b>${j.count}</b></div><div class="stat"><small>دعوات ناجحة</small><b>${j.referrals}</b></div><div class="stat"><small>هدية الدعوة</small><b>${j.cfg.pct}%</b><em>على أول طلب · والداعي ياخد ${j.cfg.referrerPoints} نقطة</em></div></div>
      <div class="card" style="margin-top:14px"><h3><span class="grow">🪪 الأعضاء</span><input type="search" id="mbQ" placeholder="بحث: اسم، موبايل، كود دعوة" value="${esc(mbQ)}" style="width:260px"></h3>
      <div class="tw" style="border:0"><table class="t"><thead><tr><th>العضو</th><th>كود الدعوة</th><th>دعاه</th><th>دعا</th><th>المستوى</th><th>طلبات / صرف</th><th>نقاط</th><th>عيد الميلاد</th><th></th></tr></thead><tbody>${j.rows.map(x => `<tr class="${x.blocked ? 'off' : ''}"><td><b>${esc(x.name)}</b><br><small class="num muted">${esc(x.phone)}${x.email ? ' · ' + esc(x.email) : ''}</small>${x.allergies ? `<br><small style="color:var(--bad)">⚠️ ${esc(x.allergies)}</small>` : ''}</td>
        <td class="num"><b>${esc(x.ref)}</b></td><td>${esc(x.referredBy) || '—'}</td><td class="num">${x.referredCount}</td><td>${x.tier ? `<span class="chip">${esc(x.tier)}</span>` : '—'}</td><td class="num">${x.orders} · ${fmt(x.spent)}</td><td class="num">${fmt(x.points)}</td><td class="num">${esc(x.birthday || '—')}</td>
        <td><div class="row"><button class="b b-sm" data-prof="${esc(x.phone)}">الملف</button><button class="b b-sm ${x.blocked ? 'b-ok' : 'b-bad'}" data-blk="${x.id}" data-v="${x.blocked ? 0 : 1}">${x.blocked ? 'فك الإيقاف' : 'إيقاف'}</button></div></td></tr>`).join('') || '<tr><td colspan="9" class="empty">لسه مفيش أعضاء</td></tr>'}</tbody></table></div></div>`;
    const q = $('#mbQ'); q.oninput = () => { mbQ = q.value; clearTimeout(q._t); q._t = setTimeout(async () => { await VIEWS.members(); const n = $('#mbQ'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 350); };
    $$('[data-blk]').forEach(b => b.onclick = () => api('member.block', { id: b.dataset.blk, blocked: b.dataset.v === '1' }).then(() => VIEWS.members()).catch(fail));
    bindProfiles();
  };
  /* customer profile (from members and loyalty) */
  function bindProfiles() { $$('[data-prof]').forEach(b => b.onclick = () => profile(b.dataset.prof)); }
  ZA3.bindProfiles = bindProfiles;
  async function profile(phone) {
    if (!can('loyalty')) return fail('ملف العميل محتاج صلاحية العملاء والولاء');
    try { const j = await api('customer.history', undefined, qs({ phone })); const c = j.customer;
      const m = modal(`<h2>${esc(c.name || phone)} <small class="muted num">${esc(phone)}</small> ${c.tier ? `<span class="chip">${esc(c.tier)}</span>` : ''}</h2>
        <div class="grid g4"><div class="stat"><small>طلبات</small><b>${c.orders || 0}</b></div><div class="stat"><small>صرف</small><b>${fmt(c.spent)}</b></div><div class="stat"><small>نقاط</small><b>${fmt(c.points)}</b></div><div class="stat"><small>زيارات</small><b>${c.visits || 0}</b></div></div>
        <div class="grid g2" style="margin-top:12px" id="pf"><label class="f">حساسية / ممنوعات<input name="allergies" value="${esc(c.allergies || (j.account || {}).allergies || '')}"></label><label class="f">عيد الميلاد<input type="date" name="birthday" value="${esc(c.birthday || (j.account || {}).birthday || '')}"></label>
          <label class="f" style="grid-column:1/-1">ملاحظات الإدارة (مش بتظهر للعميل)<input name="staffNotes" value="${esc(c.staffNotes || '')}" placeholder="بيحب الترابيزة اللي على النيل…"></label>
          <div class="row"><label class="chk"><input type="checkbox" name="vip" ${c.vip ? 'checked' : ''}> VIP</label><label class="chk"><input type="checkbox" name="optout" ${c.optout ? 'checked' : ''}> مايستقبلش حملات</label></div><button class="b b-main" id="pSave" type="button">حفظ</button></div>
        <div class="grid g2" style="margin-top:12px"><div class="card"><h3>المفضّل</h3>${Object.entries(j.fav).map(([n, q]) => `<div class="row"><span class="grow">${esc(n)}</span><b class="num">${q}</b></div>`).join('') || '<p class="muted">—</p>'}
          <hr class="s"><h3>هدايا متاحة</h3>${j.rewards.map(r => `<div class="num">${esc(r.code)} · ${r.type === 'fixed' ? fmt(r.value) + ' EGP' : r.value + '%'}</div>`).join('') || '<p class="muted">—</p>'}</div>
          <div class="card"><h3>آخر الطلبات</h3>${j.orders.map(o => `<div class="row"><a href="#orders/${o.id}" data-mclose class="num">#${esc(o.no)}</a><span class="grow muted num">${dt(o.at)}</span>${chip(o.status)}<b class="num">${fmt(o.total)}</b></div>`).join('') || '<p class="muted">—</p>'}
          <hr class="s"><h3>الحجوزات</h3>${j.res.map(r => `<div class="row num"><span class="grow">${esc(r.date)} ${esc(r.time)} · ${r.guests}</span>${chip(r.status)}</div>`).join('') || '<p class="muted">—</p>'}</div></div>`);
      $('#pSave', m).onclick = () => api('customer.save', Object.assign({ phone }, formData($('#pf', m)))).then(() => ok('اتحفظ')).catch(fail);
    } catch (e) { fail(e); }
  }

  /* ================= gift cards ================= */
  VIEWS.gifts = async () => {
    const j = await api('gifts'); const GS = { pending: ['s-new', 'مستني تأكيد الدفع'], active: ['s-done', 'مفعّل'], used: ['', 'اتصرف'], cancelled: ['s-cancelled', 'ملغي'] };
    $('#view').innerHTML = `<div class="toolbar"><span class="grow hint">العميل بيشتري الكارت من الموقع ويرفع إيصال التحويل. بعد ما تتأكد إن الفلوس وصلت، فعّل الكارت والمستلم بيوصله الكود على واتساب. الرصيد بيتخصم تلقائيًا لما يستخدمه في أي طلب.</span><button class="b b-main" id="gNew">+ كارت يدوي</button></div>
      <div class="tw"><table class="t"><thead><tr><th>الكود</th><th>القيمة / الرصيد</th><th>من</th><th>إلى</th><th>الإيصال</th><th>الحالة</th><th></th></tr></thead><tbody>${j.rows.map(g => `<tr><td class="num"><b>${esc(g.code)}</b><br><small class="muted">${dt(g.at)}${g.expires ? ' · لحد ' + esc(g.expires) : ''}</small></td><td class="num">${fmt(g.amount)} / <b>${fmt(g.balance)}</b></td>
        <td>${esc(g.fromName)}<br><small class="num muted">${esc(g.phone)}</small></td><td>${esc(g.toName)}<br><small class="num muted">${esc(g.toPhone)}</small>${g.message ? `<br><small class="muted">"${esc(g.message)}"</small>` : ''}</td>
        <td>${g.receipt ? `<a class="b b-sm" target="_blank" rel="noopener" href="${receiptUrl(g.receipt)}">عرض (${esc(PAYL[g.method] || g.method)})</a>` : '—'}</td><td><span class="chip ${(GS[g.status] || GS.pending)[0]}">${(GS[g.status] || GS.pending)[1]}</span></td>
        <td><div class="row">${g.status === 'pending' ? `<button class="b b-sm b-ok" data-g="${g.id}" data-do="activate">تفعيل</button>` : ''}${g.status !== 'cancelled' ? `<button class="b b-sm b-bad" data-g="${g.id}" data-do="cancel">إلغاء</button>` : `<button class="b b-sm" data-g="${g.id}" data-do="reactivate">إرجاع</button>`}</div></td></tr>`).join('') || '<tr><td colspan="7" class="empty">لسه مفيش كروت</td></tr>'}</tbody></table></div>`;
    $$('[data-g]').forEach(b => b.onclick = () => { if (b.dataset.do === 'cancel' && !b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'تأكيد'; return; }
      api('gift.update', { id: b.dataset.g, do: b.dataset.do }).then(r => { toast(`${b.dataset.do === 'activate' ? 'الكارت اتفعّل واتبعت للمستلم' : 'اتحدث'}${r.wa ? `<br><a class="b b-sm b-wa" style="margin-top:6px" target="_blank" rel="noopener" href="${esc(r.wa)}">بلّغ المشتري</a>` : ''}`, '', '✔'); VIEWS.gifts(); }).catch(fail); });
    $('#gNew').onclick = () => { const m = modal(`<h2>كارت هدية يدوي</h2><div class="grid g2" id="gf"><label class="f">القيمة EGP<input type="number" name="amount" value="1000"></label><label class="f">من (اسم)<input name="fromName" value="Tasty Bites"></label><label class="f">اسم المستلم<input name="toName"></label><label class="f">موبايل المستلم<input name="toPhone" dir="ltr"></label><label class="f" style="grid-column:1/-1">رسالة<input name="message"></label></div><button class="b b-main" id="gGo" style="margin-top:12px">إنشاء وإرسال</button>`, true);
      $('#gGo', m).onclick = () => api('gift.create', formData($('#gf', m))).then(r => { closeModal(); ok('اتعمل الكارت ' + r.row.code); VIEWS.gifts(); }).catch(fail); };
  };

  /* ================= campaigns ================= */
  VIEWS.campaigns = async () => {
    const j = await api('campaigns');
    $('#view').innerHTML = `<div class="grid g2"><div class="card" id="cf"><h3>📣 حملة جديدة</h3>
        <label class="f">اسم الحملة (داخلي)<input name="title" placeholder="عرض الويك إند"></label>
        <div class="grid g2"><label class="f">الشريحة<select name="segment"><option value="all">كل العملاء</option><option value="inactive">مختفيين من مدة</option><option value="new">عملاء جداد</option><option value="birthday">عيد ميلادهم الشهر ده</option><option value="tier">مستوى معيّن</option><option value="vip">صرفوا أكتر من مبلغ</option></select></label>
          <label class="f" data-for="inactive new">عدد الأيام<input type="number" name="days" value="30"></label>
          <label class="f" data-for="tier">المستوى<select name="tier">${j.tiers.map(t => `<option value="${t.id}">${esc(t.nameAr)}</option>`).join('')}</select></label>
          <label class="f" data-for="vip">أقل صرف EGP<input type="number" name="minSpent" value="3000"></label>
          <label class="f">الفرع${brSelect('', true)}</label></div>
        <label class="f">الرسالة بالعربي — {name} اسم العميل، {code} الكود، {site} الموقع<textarea name="msgAr" rows="4">أهلاً {name} 🤍 وحشتنا في Tasty Bites! خصم خاص ليك بالكود {code} على طلبك الجاي: {site}</textarea></label>
        <label class="f">الرسالة بالإنجليزي (اختياري)<textarea name="msgEn" rows="3" dir="ltr">Hello {name}, we miss you at Tasty Bites! Use code {code} for a special discount: {site}</textarea></label>
        <div class="row"><label class="chk"><input type="checkbox" name="withCoupon" checked> كود خصم شخصي لكل عميل</label><select name="cType" style="width:auto"><option value="percent">%</option><option value="fixed">EGP</option></select><input type="number" name="cValue" value="15" style="width:80px"><input type="number" name="cDays" value="14" style="width:80px" title="صالح (يوم)"><span class="muted">يوم</span></div>
        <label class="chk"><input type="checkbox" name="email" checked> ابعتها إيميل كمان للي عنده إيميل</label>
        <div class="row" style="margin-top:10px"><button class="b" id="cPrev" type="button">احسب العدد</button><button class="b b-main" id="cSend" type="button">إرسال الحملة</button><span id="cCount" class="muted"></span></div>
        <p class="hint">الرسايل بتتجهز في صفحة الرسائل بلينك واتساب جاهز لكل عميل (أو بتتبعت أوتوماتيك لو WhatsApp API متربط).</p></div>
      <div class="card"><h3>الحملات السابقة</h3>${j.rows.map(c => `<div class="row" style="padding:6px 0;border-bottom:1px solid var(--line)"><b class="grow">${esc(c.title || '—')}</b><span class="chip">${esc(c.segment)}</span><span class="num">${c.count} عميل</span><small class="muted num">${dt(c.at)}</small></div>`).join('') || '<p class="muted">—</p>'}</div></div>`;
    const f = $('#cf'), seg = $('[name=segment]', f);
    const showFor = () => $$('[data-for]', f).forEach(l => l.hidden = !l.dataset.for.split(' ').includes(seg.value)); seg.onchange = showFor; showFor();
    const body = () => { const d = formData(f); return Object.assign(d, { coupon: d.withCoupon ? { type: d.cType, value: +d.cValue, days: +d.cDays } : null }); };
    $('#cPrev').onclick = () => api('campaign.preview', body()).then(r => { $('#cCount').innerHTML = `هتوصل لـ <b>${r.count}</b> عميل`; }).catch(fail);
    $('#cSend').onclick = e => { const b = e.target; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'متأكد؟ اضغط تاني'; return; }
      api('campaign.send', body()).then(r => { ok(`الحملة اتجهزت لـ ${r.count} عميل · تابعها من صفحة الرسائل`); VIEWS.campaigns(); }).catch(fail); };
  };

  /* ================= payments, deposit, booking rules ================= */
  VIEWS.payments = async () => {
    const j = await api('payments.get'); const p = j.payments, d = j.deposit, bk = j.booking, rf = j.referral, rv = j.reviews, gc = j.giftcards;
    const ck = (n, v, l) => `<label class="chk"><input type="checkbox" name="${n}" ${v ? 'checked' : ''}> ${l}</label>`;
    $('#view').innerHTML = `<div class="grid g2" id="pyf">
      <div class="card"><h3>💳 طرق الدفع للعميل</h3>${ck('cash', p.cash, 'كاش عند الاستلام')}${ck('cardOnDelivery', p.cardOnDelivery, 'فيزا عند الاستلام (ماكينة مع الطيار / الكاشير)')}${ck('receiptRequired', p.receiptRequired, 'التحويل لازم معاه صورة إيصال')}
        <hr class="s">${ck('ip_enabled', p.instapay.enabled, '<b>InstaPay</b>')}<div class="grid g2"><label class="f">عنوان الدفع IPA<input name="ip_handle" dir="ltr" value="${esc(p.instapay.handle)}"></label><label class="f">باسم<input name="ip_name" value="${esc(p.instapay.name)}"></label><label class="f" style="grid-column:1/-1">لينك الدفع (اختياري)<input name="ip_link" dir="ltr" value="${esc(p.instapay.link || '')}" placeholder="https://ipn.eg/…"></label></div>
        <hr class="s">${ck('vf_enabled', p.vodafone.enabled, '<b>Vodafone Cash</b>')}<div class="grid g2"><label class="f">الرقم<input name="vf_number" dir="ltr" value="${esc(p.vodafone.number)}"></label><label class="f">باسم<input name="vf_name" value="${esc(p.vodafone.name)}"></label></div>
        <hr class="s">${ck('on_enabled', p.online.enabled, '<b>الدفع أونلاين بالفيزا</b> (بيتفعل لما مفاتيح بوابة الدفع تتحط)')}<div class="grid g2"><label class="f">البوابة<select name="on_provider">${['', 'paymob', 'fawry', 'kashier', 'geidea', 'stripe'].map(x => `<option ${x === p.online.provider ? 'selected' : ''} value="${x}">${x || '—'}</option>`).join('')}</select></label><label class="f">الوضع<select name="on_mode"><option value="test">تجربة</option><option value="live" ${p.online.mode === 'live' ? 'selected' : ''}>حقيقي</option></select></label>
          <label class="f">Public key<input name="on_publicKey" dir="ltr" value="${esc(p.online.publicKey)}"></label><label class="f">Secret key ${p.online.hasSecret ? '(محفوظ)' : ''}<input name="on_secretKey" dir="ltr" type="password" placeholder="${p.online.hasSecret ? '••••••' : ''}"></label></div></div>
      <div class="card"><h3>📅 الحجز والعربون</h3>${ck('d_enabled', d.enabled, 'الحجز أونلاين محتاج عربون')}<div class="grid g2"><label class="f">طريقة الحساب<select name="d_mode"><option value="per_guest">لكل شخص</option><option value="fixed" ${d.mode === 'fixed' ? 'selected' : ''}>مبلغ ثابت للحجز</option></select></label><label class="f">المبلغ EGP<input type="number" name="d_amount" value="${d.amount}"></label>
          <label class="f">من عدد أشخاص<input type="number" name="d_minGuests" value="${d.minGuests}"></label><label class="f">مهلة التحويل (دقيقة)<input type="number" name="d_holdMinutes" value="${d.holdMinutes}"></label></div>
        <hr class="s"><div class="grid g2"><label class="f">مدة الميعاد (دقيقة)<input type="number" name="b_slotMinutes" value="${bk.slotMinutes}"></label><label class="f">أقصى عدد أشخاص في نفس الميعاد<input type="number" name="b_slotCapacity" value="${bk.slotCapacity}"></label></div>${ck('b_waitlist', bk.waitlist, 'قائمة انتظار لما الميعاد يكمل')}
        <label class="f" style="margin-top:8px">إضافات المناسبات (كل سطر: عربي | English | السعر)<textarea name="b_events" rows="4">${esc(bk.events.map(e => `${e.nameAr} | ${e.nameEn} | ${e.price}`).join('\n'))}</textarea></label></div>
      <div class="card"><h3>🤝 الدعوات والتقييمات وكروت الهدايا</h3>${ck('r_enabled', rf.enabled, 'برنامج "ادعي صاحبك"')}<div class="grid g3"><label class="f">خصم أول طلب %<input type="number" name="r_pct" value="${rf.pct}"></label><label class="f">صالح (يوم)<input type="number" name="r_days" value="${rf.days}"></label><label class="f">نقاط للداعي<input type="number" name="r_referrerPoints" value="${rf.referrerPoints}"></label></div>
        <hr class="s">${ck('v_enabled', rv.enabled, 'التقييمات مفتوحة')}<label class="f">نقاط مكافأة لكل تقييم منشور<input type="number" name="v_points" value="${rv.points}"></label>
        <hr class="s">${ck('g_enabled', gc.enabled, 'بيع كروت الهدايا')}<div class="grid g3"><label class="f">القيم (بفاصلة)<input name="g_amounts" dir="ltr" value="${esc(gc.amounts.join(', '))}"></label><label class="f">أقل قيمة<input type="number" name="g_minCustom" value="${gc.minCustom}"></label><label class="f">صلاحية (يوم)<input type="number" name="g_days" value="${gc.days}"></label></div></div>
      <div class="card"><h3>📝 ملاحظات الطلب والحساسية</h3><label class="f">ملاحظات سريعة للطبق (كل سطر: عربي | English)<textarea name="chips" rows="6">${esc(j.notesChips.map(c => `${c.ar} | ${c.en}`).join('\n'))}</textarea></label>
        <label class="f">تنبيه الحساسية (عربي)<textarea name="allergyAr" rows="2">${esc(j.allergyAr)}</textarea></label><label class="f">تنبيه الحساسية (English)<textarea name="allergyEn" rows="2" dir="ltr">${esc(j.allergyEn)}</textarea></label></div>
      </div><button class="b b-main" id="pySave" style="margin-top:14px">حفظ</button>`;
    $('#pySave').onclick = () => { const x = formData($('#pyf')); const lines = t => t.split('\n').map(l => l.split('|').map(s => s.trim())).filter(l => l[0]);
      api('payments.save', {
        payments: { cash: x.cash, cardOnDelivery: x.cardOnDelivery, receiptRequired: x.receiptRequired, instapay: { enabled: x.ip_enabled, handle: x.ip_handle, name: x.ip_name, link: x.ip_link }, vodafone: { enabled: x.vf_enabled, number: x.vf_number, name: x.vf_name },
          online: { enabled: x.on_enabled, provider: x.on_provider, mode: x.on_mode, publicKey: x.on_publicKey, secretKey: x.on_secretKey } },
        deposit: { enabled: x.d_enabled, mode: x.d_mode, amount: x.d_amount, minGuests: x.d_minGuests, holdMinutes: x.d_holdMinutes },
        booking: { slotMinutes: x.b_slotMinutes, slotCapacity: x.b_slotCapacity, waitlist: x.b_waitlist, events: lines(x.b_events).map((l, i) => ({ id: (bk.events[i] || {}).id || '', nameAr: l[0], nameEn: l[1] || l[0], price: +l[2] || 0 })) },
        referral: { enabled: x.r_enabled, pct: x.r_pct, days: x.r_days, referrerPoints: x.r_referrerPoints }, reviews: { enabled: x.v_enabled, points: x.v_points },
        giftcards: { enabled: x.g_enabled, amounts: x.g_amounts.split(',').map(Number), minCustom: x.g_minCustom, days: x.g_days },
        notesChips: lines(x.chips).map(l => ({ ar: l[0], en: l[1] || l[0] })), allergyAr: x.allergyAr, allergyEn: x.allergyEn,
      }).then(() => ok('اتحفظ وظاهر على الموقع فورًا')).catch(fail); };
  };

  /* ================= thermal receipt designer ================= */
  VIEWS.receipt = async () => {
    const meta = await rcfg(); let c = JSON.parse(JSON.stringify(meta.cfg));
    const SH = { no: 'رقم الطلب', date: 'التاريخ والوقت', branch: 'اسم وتليفون الفرع', type: 'نوع الطلب', table: 'رقم الترابيزة', customer: 'اسم العميل', phone: 'موبايل العميل', address: 'العنوان', notes: 'الملاحظات', addons: 'الإضافات والاختيارات', discounts: 'الخصومات', service: 'الخدمة', vat: 'الضريبة', delivery: 'التوصيل', payment: 'طريقة الدفع', cashier: 'اسم الكاشير', qr: 'QR لتتبع الطلب' };
    const sample = { no: '1048', at: new Date().toISOString(), branch: Object.keys(meta.branches)[0], type: 'delivery', name: 'أحمد سامي', phone: '01000000000', address: 'الزمالك، 26 يوليو، عمارة 12', payment: 'instapay', track: 'demo',
      items: [{ qty: 2, nameAr: 'محشي مشكل', nameEn: 'Mixed mahshi', price: 260, add: [{ nameAr: 'رز زيادة', nameEn: 'Extra rice' }], note: 'بدون شطة' }, { qty: 1, nameAr: 'فطيرة Tasty Bites المشكلة', nameEn: 'Tasty Bites mixed feteer', price: 390, ch: { nameAr: 'عسل', nameEn: 'Honey' } }, { qty: 3, nameAr: 'ليمون نعناع', nameEn: 'Lemon mint', price: 75 }],
      subtotal: 1135, discounts: [{ labelAr: 'كود TASTY10', amount: 113 }], service: 0, vat: 143, delivery: 40, total: 1205, notes: 'الجرس بايظ، كلمني أول ما توصل', allergy: '' };
    $('#view').innerHTML = `<div class="rd"><div class="card" id="rcf"><h3>🧾 تصميم الفاتورة الحرارية</h3>
        <div class="grid g3"><label class="f">عرض الورق<select name="width"><option value="80">80 مم</option><option value="58" ${c.width == 58 ? 'selected' : ''}>58 مم</option></select></label><label class="f">حجم الخط<input type="number" name="fontSize" min="9" max="18" value="${c.fontSize}"></label>
          <label class="f">لغة الفاتورة<select name="lang"><option value="ar">عربي</option><option value="en" ${c.lang === 'en' ? 'selected' : ''}>English</option><option value="both" ${c.lang === 'both' ? 'selected' : ''}>الاتنين</option></select></label></div>
        <label class="chk"><input type="checkbox" name="logo" ${c.logo ? 'checked' : ''}> اللوجو في الأول</label>
        <div class="grid g2"><label class="f">العنوان<input name="headerAr" value="${esc(c.headerAr)}"></label><label class="f">Header<input name="headerEn" dir="ltr" value="${esc(c.headerEn)}"></label>
          <label class="f">رسالة الترحيب<input name="welcomeAr" value="${esc(c.welcomeAr)}"></label><label class="f">Welcome<input name="welcomeEn" dir="ltr" value="${esc(c.welcomeEn)}"></label>
          <label class="f">رسالة الختام<textarea name="footerAr" rows="2">${esc(c.footerAr)}</textarea></label><label class="f">Closing<textarea name="footerEn" rows="2" dir="ltr">${esc(c.footerEn)}</textarea></label>
          <label class="f">سطر عرض/دعاية<input name="promoAr" value="${esc(c.promoAr)}" placeholder="اطلب أونلاين وخد 10% بالكود…"></label><label class="f">Promo line<input name="promoEn" dir="ltr" value="${esc(c.promoEn)}"></label>
          <label class="f">الرقم الضريبي<input name="taxNo" dir="ltr" value="${esc(c.taxNo)}"></label></div>
        <div class="f" style="margin-top:8px">يظهر في الفاتورة:<div class="perm-grid">${Object.entries(SH).map(([k, l]) => `<label class="chk"><input type="checkbox" data-sh="${k}" ${c.show[k] !== false ? 'checked' : ''}> ${l}</label>`).join('')}</div></div>
        <div class="row" style="margin-top:12px">${can('receipt') ? '<button class="b b-main" id="rcSave">حفظ التصميم</button>' : ''}<button class="b" id="rcTest">🖨 طباعة تجربة</button><button class="b" id="rcKit">🍳 تجربة تيكت المطبخ</button></div></div>
      <div class="rd-prev"><div class="paper"><iframe id="rcPrev" title="معاينة الفاتورة"></iframe></div><p class="hint c">معاينة مباشرة بمقاس الورق الحقيقي</p></div></div>`;
    const read = () => { const d = formData($('#rcf')); Object.assign(c, { width: +d.width, fontSize: +d.fontSize, lang: d.lang, logo: d.logo, headerAr: d.headerAr, headerEn: d.headerEn, welcomeAr: d.welcomeAr, welcomeEn: d.welcomeEn, footerAr: d.footerAr, footerEn: d.footerEn, promoAr: d.promoAr, promoEn: d.promoEn, taxNo: d.taxNo });
      $$('[data-sh]').forEach(x => c.show[x.dataset.sh] = x.checked); };
    const prev = () => { read(); const f = $('#rcPrev'); f.style.width = (c.width === 58 ? 220 : 302) + 'px'; f.srcdoc = receiptHTML(sample, c, 'receipt', meta); f.onload = () => { try { f.style.height = f.contentDocument.body.scrollHeight + 30 + 'px'; } catch (e) {} }; };
    $$('#rcf input, #rcf select, #rcf textarea').forEach(el => el.addEventListener('input', () => { clearTimeout(el._t); el._t = setTimeout(prev, 150); }));
    prev();
    const sv = $('#rcSave'); if (sv) sv.onclick = () => { read(); api('receipt.save', { cfg: c }).then(r => { RCFG = null; ok('اتحفظ تصميم الفاتورة، وكل الفواتير هتطلع بيه'); }).catch(fail); };
    $('#rcTest').onclick = () => { read(); const keep = RCFG; RCFG = Object.assign({}, meta, { cfg: c }); printOrder(sample, 'receipt').then(() => { RCFG = keep; }); };
    $('#rcKit').onclick = () => { read(); const keep = RCFG; RCFG = Object.assign({}, meta, { cfg: c }); printOrder(Object.assign({}, sample, { allergy: 'فول سوداني' }), 'kitchen').then(() => { RCFG = keep; }); };
  };
})();
