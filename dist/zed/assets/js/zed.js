/* ZED International · sample site by Planet Creative Marketing */
(() => {
const WA = '201203101104';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
let LANG = localStorage.getItem('zed-lang') || 'ar';
const T = o => (o && typeof o === 'object') ? (o[LANG] ?? o.ar) : o;
const wa = msg => `https://wa.me/${WA}?text=${encodeURIComponent(msg)}`;

/* ---------- data ---------- */
const DEST = [
  { id:'schengen', code:'CDG', city:{ar:'باريس',en:'Paris'}, name:{ar:'شنجن',en:'Schengen'}, img:'paris',
    sub:{ar:'فرنسا، إيطاليا، ألمانيا، إسبانيا و29 دولة بتأشيرة واحدة.',en:'France, Italy, Germany, Spain and 29 countries on one visa.'},
    why:['tour','family','biz'] },
  { id:'usa', code:'JFK', city:{ar:'نيويورك',en:'New York'}, name:{ar:'أمريكا B1/B2',en:'USA B1/B2'}, img:'nyc',
    sub:{ar:'DS-160، حجز الموعد، والتحضير للمقابلة سؤال بسؤال.',en:'DS-160, appointment booking and interview prep, question by question.'},
    why:['tour','family','biz'] },
  { id:'d7', code:'LIS', city:{ar:'لشبونة',en:'Lisbon'}, name:{ar:'البرتغال D7',en:'Portugal D7'}, img:'lisbon',
    sub:{ar:'إقامة بالدخل الثابت: نرتّب إثبات الدخل والسكن والأوراق الداعمة.',en:'Residence on passive income: we prepare income, housing and supporting papers.'},
    why:['live'] },
  { id:'de', code:'BER', city:{ar:'برلين',en:'Berlin'}, name:{ar:'فرصة ألمانيا',en:'Germany Opportunity Card'}, img:'berlin',
    sub:{ar:'كارت الفرصة للبحث عن شغل في ألمانيا: النقاط، المعادلة، والتمويل.',en:'The Chancenkarte to look for work in Germany: points, recognition and funds.'},
    why:['work'] },
  { id:'ru', code:'SVO', city:{ar:'موسكو',en:'Moscow'}, name:{ar:'روسيا',en:'Russia'}, img:'moscow',
    sub:{ar:'من موسكو لسانت بطرسبرج: الدعوة، الاستمارة، والتأمين.',en:'From Moscow to St. Petersburg: invitation, form and insurance.'},
    why:['tour','biz'] },
  { id:'ev', code:'EVN', city:{ar:'يريفان',en:'Yerevan'}, name:{ar:'تأشيرات إلكترونية',en:'E-visas'}, img:'evisa',
    sub:{ar:'تأشيرات أونلاين لدول كتير: بنقدّم ونتابع لحد ما توصلك على الإيميل.',en:'Online visas for many countries: we apply and follow up until it lands in your inbox.'},
    why:['tour'] },
];
const EXTRA_SVC = [
  { id:'eg', img:'pyramids', name:{ar:'تأشيرة مصر',en:'Egyptian Visa'}, sub:{ar:'جايلك ضيف من بره؟ بنخلّص تأشيرته عشان يركّز في رحلته.',en:'Visiting Egypt? We handle the visa so you can focus on the trip.'} },
  { id:'trips', img:'santorini', name:{ar:'رحلات حول العالم',en:'Trips worldwide'}, sub:{ar:'من ويك إند قريب لجولة في كذا دولة، على ميزانيتك وستايلك.',en:'From a weekend away to a multi-country tour, on your budget and style.'} },
];
const WHY = {
  tour:{ar:'سياحة',en:'Tourism'}, family:{ar:'زيارة أهل',en:'Family visit'}, biz:{ar:'شغل / بيزنس',en:'Business'},
  live:{ar:'إقامة',en:'Residence'}, work:{ar:'بحث عن شغل',en:'Job search'}
};
const D = (ar,en) => ({ar,en});
const BASE = [
  D('جواز سفر ساري 6 شهور على الأقل بعد الرجوع، وفيه صفحتين فاضيين','Passport valid 6+ months after return, with 2 blank pages'),
  D('الجوازات القديمة لو فيها تأشيرات','Old passports with previous visas'),
  D('صورتين حديثتين خلفية بيضا','2 recent photos, white background'),
];
const DOCS = {
  schengen:{ base:[...BASE,
      D('كشف حساب بنكي آخر 6 شهور مختوم','Stamped bank statement, last 6 months'),
      D('خطاب من جهة العمل (HR) أو سجل تجاري','Employer HR letter or commercial register'),
      D('حجز طيران مبدئي ذهاب وعودة','Return flight reservation'),
      D('تأمين سفر بتغطية 30,000 يورو','Travel insurance covering €30,000'),
      D('صورة البطاقة الشخصية','National ID copy')],
    tour:[D('حجز فندق لكل الليالي','Hotel booking for every night')],
    family:[D('دعوة من القريب + صورة إقامته أو جوازه','Invitation from your relative + their residence or passport')],
    biz:[D('دعوة من الشركة في أوروبا','Invitation from the European company'), D('خطاب من شركتك بسبب السفر','Letter from your company stating the trip')] },
  usa:{ base:[...BASE.slice(0,2),
      D('صورة 5×5 سم خلفية بيضا','Photo 5×5 cm, white background'),
      D('تأكيد استمارة DS-160','DS-160 confirmation page'),
      D('إيصال دفع رسوم الفيزا','Visa fee receipt'),
      D('تأكيد ميعاد المقابلة','Interview appointment confirmation'),
      D('إثبات روابط في مصر: شغل، أملاك، أسرة','Proof of ties in Egypt: job, property, family'),
      D('كشف حساب بنكي','Bank statement')],
    tour:[D('خط سير الرحلة','Trip itinerary')],
    family:[D('دعوة وبيانات القريب في أمريكا','Invitation and details of your relative in the US')],
    biz:[D('دعوة من الشركة الأمريكية أو المعرض','Invitation from the US company or trade show')] },
  d7:{ base:[...BASE,
      D('إثبات دخل ثابت (معاش، إيجار، أرباح)','Proof of passive income (pension, rent, dividends)'),
      D('رقم ضريبي برتغالي NIF','Portuguese tax number (NIF)'),
      D('حساب بنكي في البرتغال','Portuguese bank account'),
      D('عقد سكن في البرتغال لمدة سنة','12-month housing contract in Portugal'),
      D('فيش جنائي موثّق','Certified criminal record'),
      D('تأمين صحي','Health insurance')], live:[] },
  de:{ base:[...BASE,
      D('شهادة جامعية أو مهنية معادلة في ألمانيا','Degree or vocational qualification recognised in Germany'),
      D('إثبات لغة: ألماني A1 أو إنجليزي B2','Language proof: German A1 or English B2'),
      D('إثبات تمويل (حساب مغلق أو كفالة)','Proof of funds (blocked account or sponsorship)'),
      D('سيرة ذاتية بالشكل الألماني','CV in German format'),
      D('خطاب دوافع','Motivation letter'),
      D('تأمين صحي','Health insurance')], work:[] },
  ru:{ base:[...BASE,
      D('دعوة أو فاوتشر سياحي معتمد','Official invitation or tourist voucher'),
      D('استمارة التأشيرة','Visa application form'),
      D('تأمين صحي ساري في روسيا','Health insurance valid in Russia')],
    tour:[D('حجز فندق','Hotel booking')], biz:[D('دعوة من شركة روسية','Invitation from a Russian company')] },
  ev:{ base:[
      D('صورة واضحة لصفحة الجواز','Clear scan of the passport page'),
      D('صورة شخصية حديثة','Recent personal photo'),
      D('حجز فندق','Hotel booking'),
      D('تذكرة عودة','Return ticket')], tour:[] },
};
const JOURNEY = [
  {t:D('مكالمة تعارف','Intro call'), d:D('نفهم رايح فين وليه وإمتى، ونقولك بصراحة لو الوقت مناسب أو لأ.','We learn where, why and when, and tell you honestly if the timing works.'), tag:'Day 1'},
  {t:D('مراجعة الملف','File review'), d:D('مستشار يراجع كل ورقة ويحدد نقاط الضعف قبل ما السفارة تشوفها.','A consultant checks every paper and flags weak points before the embassy sees them.'), tag:'Day 1–3'},
  {t:D('تجهيز الأوراق والحجوزات','Papers & bookings'), d:D('ترجمة، حجوزات طيران وفندق مبدئية، وتأمين السفر، كله مظبوط على شروط السفارة.','Translations, provisional flight and hotel bookings, and travel insurance, all to the embassy\'s rules.'), tag:'Week 1'},
  {t:D('الموعد والمقابلة','Appointment & interview'), d:D('نحجزلك الموعد، ونعمل معاك بروفة للمقابلة بالأسئلة اللي بتتسأل فعلًا.','We book your appointment and rehearse the interview with the questions really asked.'), tag:'Week 2+'},
  {t:D('القرار والسفر','Decision & take-off'), d:D('أول ما التأشيرة تطلع نأكد الطيران والفندق، ونفضل معاك على واتساب لحد ما ترجع.','Once the visa is out we confirm flight and hotel, and stay with you on WhatsApp until you\'re back.'), tag:'GO'},
];
const WHYC = [
  {n:'01', t:D('صراحة قبل أي حاجة','Honesty first'), d:D('مش هنقولك «مضمون 100%». هنقولك فرصتك الحقيقية وإزاي نقوّيها.','We won\'t say "100% guaranteed". We\'ll tell you your real chances and how to raise them.')},
  {n:'02', t:D('مستشار واحد لملفك','One consultant, one file'), d:D('نفس الشخص من أول مكالمة لحد القرار. مش هتعيد حكايتك كل مرة.','The same person from the first call to the decision. No repeating your story.')},
  {n:'03', t:D('مراجعة سطر بسطر','Line-by-line review'), d:D('التواريخ، الأرقام، والأسماء متطابقة في كل ورقة. التفاصيل الصغيرة هي اللي بترفض.','Dates, figures and names match on every paper. Small details are what get files refused.')},
  {n:'04', t:D('مكتب حقيقي في المعادي','A real office in Maadi'), d:D('تقدر تيجي تقعد مع مستشارك وش لوش، أو نخلّص كل حاجة أونلاين.','Sit with your consultant face to face, or do everything online.')},
];
const TRIPS = [
  {img:'santorini', c:D('اليونان · سانتوريني','Greece · Santorini'), t:D('صيف الجزر','Island summer'), n:D('7 ليالي','7 nights')},
  {img:'paris', c:D('فرنسا · باريس','France · Paris'), t:D('أول مرة أوروبا','First time in Europe'), n:D('6 ليالي','6 nights')},
  {img:'armenia', c:D('أرمينيا · يريفان','Armenia · Yerevan'), t:D('رأس السنة في الجبال','New Year in the mountains'), n:D('5 ليالي','5 nights')},
  {img:'moscow', c:D('روسيا · موسكو','Russia · Moscow'), t:D('موسكو وسانت بطرسبرج','Moscow & St. Petersburg'), n:D('8 ليالي','8 nights')},
  {img:'lisbon', c:D('البرتغال · لشبونة','Portugal · Lisbon'), t:D('لشبونة وبورتو','Lisbon & Porto'), n:D('7 ليالي','7 nights')},
  {img:'nyc', c:D('أمريكا · نيويورك','USA · New York'), t:D('المدينة اللي مبتنامش','The city that never sleeps'), n:D('9 ليالي','9 nights')},
  {img:'dahab', c:D('مصر · دهب','Egypt · Dahab'), t:D('هروب قريب','A close escape'), n:D('3 ليالي','3 nights')},
];
const FAQ = [
  {q:D('هل بتضمنوا التأشيرة؟','Do you guarantee the visa?'), a:D('لا، ومحدش يقدر يضمنها. القرار للسفارة لوحدها. اللي بنعمله إننا نقدّم أقوى ملف ممكن، ونقولك بصراحة لو في حاجة محتاجة تتقوّى قبل التقديم.','No, and no one honestly can: the decision is the embassy\'s alone. We submit the strongest possible file and tell you frankly if something needs strengthening first.')},
  {q:D('لازم آجي المكتب؟','Do I have to come to the office?'), a:D('مش لازم. ممكن نخلّص المراجعة والتجهيز كله أونلاين على واتساب، وتيجي بس لو حابب تقعد مع المستشار أو تسلّم أوراق أصل.','No. Review and preparation can be done fully online on WhatsApp; come in only if you\'d like to meet your consultant or hand over originals.')},
  {q:D('اترفضت قبل كده، أقدر أقدّم تاني؟','I was refused before. Can I apply again?'), a:D('أيوه. بنقرا خطاب الرفض كويس، نفهم السبب، ونصلّحه في الملف الجديد بدل ما نكرّر نفس الغلطة.','Yes. We read the refusal letter closely, understand the reason and fix it in the new file instead of repeating the mistake.')},
  {q:D('إمتى أبدأ أجهّز لسفرية الصيف؟','When should I start for a summer trip?'), a:D('من 2 لـ 3 شهور قبل السفر. مواعيد سفارات أوروبا بتخلص بدري جدًا في الموسم.','Two to three months before. European embassy appointments run out very early in season.')},
  {q:D('بتحجزوا طيران وفندق كمان؟','Do you book flights and hotels too?'), a:D('أيوه. بنعمل حجوزات مبدئية للتقديم، ولما التأشيرة تطلع نأكد الحجز النهائي بأفضل سعر متاح.','Yes. We make provisional bookings for the application, then confirm the final booking at the best available price once the visa is out.')},
];

/* ---------- i18n for static text ---------- */
function applyLang() {
  document.documentElement.lang = LANG;
  document.documentElement.dir = LANG === 'ar' ? 'rtl' : 'ltr';
  $$('[data-en]').forEach(el => {
    if (el.dataset.ar === undefined) el.dataset.ar = el.innerHTML;
    el.innerHTML = LANG === 'en' ? el.dataset.en : el.dataset.ar;
  });
  $('#langBtn').textContent = LANG === 'ar' ? 'EN' : 'ع';
  document.title = LANG === 'ar' ? 'ZED International | تأشيرات · طيران · رحلات' : 'ZED International | Visas · Flights · Trips';
  renderAll();
}
$('#langBtn').addEventListener('click', () => { LANG = LANG === 'ar' ? 'en' : 'ar'; localStorage.setItem('zed-lang', LANG); applyLang(); });

/* ---------- theme ---------- */
const root = document.documentElement;
root.dataset.theme = localStorage.getItem('zed-theme') || 'night';
$('#themeBtn').addEventListener('click', () => {
  root.dataset.theme = root.dataset.theme === 'night' ? 'day' : 'night';
  localStorage.setItem('zed-theme', root.dataset.theme);
});

/* ---------- boarding pass ---------- */
let passIdx = 0, passTimer;
function renderPass() {
  const box = $('#passPick');
  box.innerHTML = DEST.map((d, i) => `<button role="tab" class="${i === passIdx ? 'on' : ''}" data-i="${i}">${d.code}</button>`).join('');
  setPass(passIdx, false);
}
function setPass(i, anim = true) {
  passIdx = i; const d = DEST[i];
  const card = $('#pass');
  if (anim) { card.classList.remove('flip'); void card.offsetWidth; card.classList.add('flip'); }
  $('#pCode').textContent = d.code;
  $('#pCity').textContent = T(d.city);
  $('#pVisa').textContent = T(d.name);
  const w = d.why[0];
  $('#pDocs').textContent = DOCS[d.id].base.length + (DOCS[d.id][w] || []).length;
  $$('#passPick button').forEach((b, k) => b.classList.toggle('on', k === i));
  $('#introCode') && ($('#introCode').textContent = d.code);
}
$('#passPick').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  clearInterval(passTimer); setPass(+b.dataset.i);
});
$('#passGo').addEventListener('click', () => { ck.dest = DEST[passIdx].id; ck.why = DEST[passIdx].why[0]; ck.have = new Set(); renderCheck(); });
function autoPass() { passTimer = setInterval(() => setPass((passIdx + 1) % DEST.length), 3800); }

/* ---------- ticker ---------- */
function renderTicker() {
  const cities = [['CDG',D('باريس','Paris')],['JFK',D('نيويورك','New York')],['LIS',D('لشبونة','Lisbon')],['BER',D('برلين','Berlin')],['SVO',D('موسكو','Moscow')],['EVN',D('يريفان','Yerevan')],['FCO',D('روما','Rome')],['MAD',D('مدريد','Madrid')],['JTR',D('سانتوريني','Santorini')],['AMS',D('أمستردام','Amsterdam')],['IST',D('إسطنبول','Istanbul')],['DXB',D('دبي','Dubai')]];
  const one = cities.map(([c, n]) => `<span><b>${c}</b>${T(n)}<i>✈</i></span>`).join('');
  $('#ticker').innerHTML = one + one;
}

/* ---------- services ---------- */
function renderSvc() {
  const all = [...DEST.map(d => ({...d, cta:true})), ...EXTRA_SVC];
  $('#svcGrid').innerHTML = all.map((s, i) => `
    <article class="svc__card reveal" style="--d:${(i % 4) * 70}ms">
      <img src="assets/img/${s.img}.webp" alt="" loading="lazy">
      <div class="svc__in">
        ${s.code ? `<span class="svc__code">${s.code}</span>` : ''}
        <h3>${T(s.name)}</h3>
        <p>${T(s.sub)}</p>
        <a href="${s.cta ? '#check' : wa((LANG==='ar'?'أهلًا ZED، عايز أعرف أكتر عن: ':'Hi ZED, I\'d like to know more about: ') + T(s.name))}" ${s.cta ? `data-ck="${s.id}"` : 'target="_blank" rel="noopener"'} class="svc__go">${s.cta ? T(D('اعرف أوراقك','Check papers')) : T(D('اسأل مستشار','Ask a consultant'))}<svg><use href="#i-arrow"/></svg></a>
      </div>
    </article>`).join('');
  $$('#svcGrid [data-ck]').forEach(a => a.addEventListener('click', () => {
    const d = DEST.find(x => x.id === a.dataset.ck); ck.dest = d.id; ck.why = d.why[0]; ck.have = new Set(); renderCheck();
  }));
}

/* ---------- checker ---------- */
const ck = { dest:'schengen', why:'tour', have:new Set() };
function docsFor() { const x = DOCS[ck.dest]; return [...x.base, ...(x[ck.why] || [])]; }
function renderCheck() {
  const d = DEST.find(x => x.id === ck.dest);
  if (!d.why.includes(ck.why)) ck.why = d.why[0];
  $('#ckDest').innerHTML = DEST.map(x => `<button class="${x.id === ck.dest ? 'on' : ''}" data-d="${x.id}"><b>${x.code}</b>${T(x.name)}</button>`).join('');
  $('#ckWhy').innerHTML = d.why.map(w => `<button class="${w === ck.why ? 'on' : ''}" data-w="${w}">${T(WHY[w])}</button>`).join('');
  const docs = docsFor();
  $('#ckTitle').textContent = `${T(d.name)} · ${T(WHY[ck.why])}`;
  $('#ckDocs').innerHTML = docs.map((x, i) => `<li><label><input type="checkbox" data-i="${i}" ${ck.have.has(i) ? 'checked' : ''}><span class="box"><svg><use href="#i-check"/></svg></span><span>${T(x)}</span></label></li>`).join('');
  updCheck();
}
function updCheck() {
  const docs = docsFor(), n = docs.length, h = ck.have.size, pct = Math.round(h / n * 100);
  $('#ckPct').textContent = pct + '%';
  const c = 2 * Math.PI * 19; $('#ckRingV').style.strokeDasharray = c; $('#ckRingV').style.strokeDashoffset = c * (1 - h / n);
  const miss = n - h;
  $('#ckMissing').innerHTML = miss === 0 ? T(D('ملفك شكله كامل. خلّي مستشار يراجعه قبل التقديم.','Your file looks complete. Let a consultant review it before you apply.'))
    : T(D(`ناقصك <b>${miss}</b> من <b>${n}</b>. ابعت القائمة ومستشار يقولك تجيبهم إزاي.`, `You're missing <b>${miss}</b> of <b>${n}</b>. Send the list and a consultant will tell you how to get them.`));
  const d = DEST.find(x => x.id === ck.dest);
  const have = docs.filter((_, i) => ck.have.has(i)).map(x => '✔ ' + T(x));
  const need = docs.filter((_, i) => !ck.have.has(i)).map(x => '✘ ' + T(x));
  const msg = (LANG === 'ar' ? `أهلًا ZED، عايز أقدّم على: ${T(d.name)} (${T(WHY[ck.why])})\n\nمعايا:\n` : `Hi ZED, I want to apply for: ${T(d.name)} (${T(WHY[ck.why])})\n\nI have:\n`) + (have.join('\n') || '-') + (LANG === 'ar' ? '\n\nناقصني:\n' : '\n\nMissing:\n') + (need.join('\n') || '-');
  $('#ckSend').href = wa(msg);
}
$('#ckDest').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; ck.dest = b.dataset.d; ck.have = new Set(); renderCheck(); });
$('#ckWhy').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; ck.why = b.dataset.w; ck.have = new Set(); renderCheck(); });
$('#ckDocs').addEventListener('change', e => { const i = +e.target.dataset.i; e.target.checked ? ck.have.add(i) : ck.have.delete(i); updCheck(); });

/* ---------- journey ---------- */
function renderJourney() {
  $('#jrList').innerHTML = JOURNEY.map((s, i) => `
    <li class="jr__step reveal">
      <div class="stub"><span class="stub__n">0${i + 1}</span><span class="stub__tag" dir="ltr">${s.tag}</span></div>
      <div class="jr__txt"><h3>${T(s.t)}</h3><p>${T(s.d)}</p></div>
    </li>`).join('');
}
const jrPath = $('#jrPath');
function journeyScroll() {
  const box = $('.jr'); if (!box) return;
  const r = box.getBoundingClientRect(), vh = innerHeight;
  const p = Math.min(1, Math.max(0, (vh * .55 - r.top) / r.height));
  const L = jrPath.getTotalLength();
  jrPath.style.strokeDasharray = L; jrPath.style.strokeDashoffset = L * (1 - p);
  const pt = jrPath.getPointAtLength(L * p), pt2 = jrPath.getPointAtLength(Math.min(L, L * p + 2));
  const svg = jrPath.ownerSVGElement.getBoundingClientRect();
  const x = svg.left - r.left + pt.x / 100 * svg.width, y = svg.top - r.top + pt.y / 1000 * svg.height;
  const ang = Math.atan2((pt2.y - pt.y) / 1000 * svg.height, (pt2.x - pt.x) / 100 * svg.width) * 180 / Math.PI + 90;
  $('#jrPlane').style.transform = `translate(${x}px, ${y}px) translate(-50%,-50%) rotate(${ang}deg)`;
  $$('.jr__step').forEach(s => { const b = s.getBoundingClientRect(); s.classList.toggle('lit', b.top < vh * .6); });
}

/* ---------- why ---------- */
function renderWhy() {
  $('#whyCards').innerHTML = WHYC.map(c => `<div class="wcard reveal"><span>${c.n}</span><h3>${T(c.t)}</h3><p>${T(c.d)}</p></div>`).join('');
}

/* ---------- trips ---------- */
function renderTrips() {
  $('#trips-row').innerHTML = TRIPS.map(t => `
    <article class="trip">
      <img src="assets/img/${t.img}.webp" alt="" loading="lazy">
      <div class="trip__in">
        <small>${T(t.c)}</small>
        <h3>${T(t.t)}</h3>
        <div class="trip__tags"><span>${T(t.n)}</span><span>${T(D('تأشيرة','Visa'))}</span><span>${T(D('طيران','Flight'))}</span><span>${T(D('فندق','Hotel'))}</span></div>
        <a href="${wa((LANG==='ar'?'أهلًا ZED، عايز عرض رحلة: ':'Hi ZED, I\'d like an offer for: ') + T(t.c) + ' · ' + T(t.t))}" target="_blank" rel="noopener">${T(D('اطلب العرض','Get the offer'))}<svg><use href="#i-arrow"/></svg></a>
      </div>
    </article>`).join('');
}
const row = $('#trips-row');
const step = dir => row.scrollBy({ left: dir * (row.querySelector('.trip')?.offsetWidth + 20) * (LANG === 'ar' ? -1 : 1), behavior:'smooth' });
$('#tripNext').addEventListener('click', () => step(1));
$('#tripPrev').addEventListener('click', () => step(-1));

/* ---------- faq ---------- */
function renderFaq() {
  $('#faqList').innerHTML = FAQ.map((f, i) => `<details class="qa" ${i === 0 ? 'open' : ''}><summary>${T(f.q)}<svg><use href="#i-plus"/></svg></summary><p>${T(f.a)}</p></details>`).join('');
}

/* ---------- form ---------- */
function renderForm() {
  const v = $('#fDest').value;
  $('#fDest').innerHTML = [...DEST.map(d => `<option value="${d.id}">${T(d.name)}</option>`), `<option value="trip">${T(D('رحلة سياحية','A holiday trip'))}</option>`, `<option value="group">${T(D('رحلة جماعية / شركة','Group / company trip'))}</option>`, `<option value="ofd">${T(D('يوم الملف المفتوح','Open File Day'))}</option>`].join('');
  if (v) $('#fDest').value = v;
  const w = $('#fWhen').value;
  $('#fWhen').innerHTML = [D('خلال شهر','Within a month'), D('خلال 3 شهور','Within 3 months'), D('الصيف الجاي','Next summer'), D('لسه بفكّر','Just exploring')].map((x, i) => `<option value="${i}">${T(x)}</option>`).join('');
  if (w) $('#fWhen').value = w;
}
$$('[data-group]').forEach(a => a.addEventListener('click', () => { $('#fDest').value = 'group'; }));
$$('[data-ofd]').forEach(a => a.addEventListener('click', () => { $('#fDest').value = 'ofd'; }));
$('#leadForm').addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target, name = f.name.value.trim(), phone = f.phone.value.replace(/[^\d+]/g, '');
  const err = $('#fErr');
  if (name.length < 2 || phone.length < 10) { err.hidden = false; err.textContent = T(D('اكتب اسمك ورقم واتساب صحيح.','Please enter your name and a valid WhatsApp number.')); return; }
  err.hidden = true;
  const msg = (LANG === 'ar' ? 'طلب مراجعة ملف مجانية من الموقع' : 'Free file review request from the website') + `\n${T(D('الاسم','Name'))}: ${name}\n${T(D('الرقم','Phone'))}: ${phone}\n${T(D('الوجهة','Destination'))}: ${f.dest.selectedOptions[0].text}\n${T(D('الموعد','When'))}: ${f.when.selectedOptions[0].text}` + (f.note.value.trim() ? `\n${T(D('ملاحظة','Note'))}: ${f.note.value.trim()}` : '');
  open(wa(msg), '_blank');
});

/* ---------- render ---------- */
function renderAll() {
  renderPass(); renderTicker(); renderSvc(); renderCheck(); renderJourney(); renderWhy(); renderTrips(); renderFaq(); renderForm();
  $('#heroWa').href = wa(LANG === 'ar' ? 'أهلًا ZED، عايز أتكلم مع مستشار.' : 'Hi ZED, I\'d like to talk to a consultant.');
  $('#drawerNav').innerHTML = $('#navLinks').innerHTML;
  observe(); journeyScroll();
}

/* ---------- reveal ---------- */
const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold:.12, rootMargin:'0px 0px -6% 0px' });
function observe() { $$('.reveal:not(.in)').forEach(el => io.observe(el)); }

/* ---------- nav / scroll ---------- */
let lastY = 0, ticking = false;
addEventListener('scroll', () => {
  if (ticking) return; ticking = true;
  requestAnimationFrame(() => {
    const y = scrollY;
    $('#nav').classList.toggle('solid', y > 40);
    $('#nav').classList.toggle('hide', y > lastY && y > 500 && !document.body.classList.contains('menu'));
    $('#fab').classList.toggle('show', y > 600);
    lastY = y; journeyScroll(); ticking = false;
  });
}, { passive:true });
addEventListener('resize', journeyScroll);
$('#burger').addEventListener('click', () => document.body.classList.toggle('menu'));
$('#drawer').addEventListener('click', e => { if (e.target.closest('a') || e.target.id === 'drawer') document.body.classList.remove('menu'); });

/* ---------- intro ---------- */
function intro() {
  const el = $('#intro'), path = $('#introPath'), plane = $('#introPlane');
  const done = () => { el.classList.add('out'); document.body.classList.remove('is-loading'); setTimeout(() => el.remove(), 900); };
  if (sessionStorage.getItem('zed-intro') || matchMedia('(prefers-reduced-motion: reduce)').matches) { el.remove(); document.body.classList.remove('is-loading'); return; }
  sessionStorage.setItem('zed-intro', 1);
  $('#introSkip').addEventListener('click', done);
  const L = path.getTotalLength(); path.style.strokeDasharray = L; path.style.strokeDashoffset = L;
  const t0 = performance.now(), dur = 1700;
  const svg = path.ownerSVGElement;
  (function f(t) {
    const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3);
    path.style.strokeDashoffset = L * (1 - e);
    const r = svg.getBoundingClientRect(), a = path.getPointAtLength(L * e), b = path.getPointAtLength(Math.min(L, L * e + 1));
    const sx = r.width / 1000, sy = r.height / 400;
    const ang = Math.atan2((b.y - a.y) * sy, (b.x - a.x) * sx) * 180 / Math.PI + 90;
    plane.style.transform = `translate(${r.left + a.x * sx}px, ${r.top + a.y * sy}px) translate(-50%,-50%) rotate(${ang}deg)`;
    if (p < 1) requestAnimationFrame(f); else { el.classList.add('land'); setTimeout(done, 1100); }
  })(t0);
}

applyLang();
intro();
autoPass();
const v = $('#heroVid'); if (v) v.addEventListener('error', () => v.remove(), true);
})();
