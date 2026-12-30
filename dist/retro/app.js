/* Planet ON AIR · interactions */
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ls = { get(k, d) { try { const v = localStorage.getItem('pl-' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
             set(k, v) { try { localStorage.setItem('pl-' + k, JSON.stringify(v)); } catch (e) {} } };
const WA = 'https://wa.me/201203101104';

/* ================= language ================= */
let lang = ls.get('lang', 'ar');
const T = (ar, en) => lang === 'ar' ? ar : en;
function applyLang() {
  root.lang = lang; root.dir = lang === 'ar' ? 'rtl' : 'ltr';
  $$('[data-ar]').forEach(el => { el.innerHTML = el.dataset[lang]; });
  $('#langBtn').textContent = lang === 'ar' ? 'EN' : 'ع';
  document.title = T('Planet ON AIR · بلانيت كرييتيف ماركتينج', 'Planet ON AIR · Planet Creative Marketing');
  renderChannel(ch, true); renderRemote(); renderShelf(); renderTape(); renderStation(true); renderPresets(); buildTicker(); paintSecrets(); renderAsk();
}
$('#langBtn').addEventListener('click', () => { lang = lang === 'ar' ? 'en' : 'ar'; ls.set('lang', lang); sfx('click'); applyLang(); });

/* ================= theme ================= */
root.dataset.theme = ls.get('theme', 'night');
$('#themeBtn').addEventListener('click', () => { root.dataset.theme = root.dataset.theme === 'day' ? 'night' : 'day'; ls.set('theme', root.dataset.theme); sfx('click'); });

/* menu */
$('#burger').addEventListener('click', () => $('#nav').classList.toggle('open'));
$$('#nav a').forEach(a => a.addEventListener('click', () => $('#nav').classList.remove('open')));

/* ================= sound (synthesized, off by default) ================= */
let AC = null, soundOn = false;
function ac() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } if (AC && AC.state === 'suspended') AC.resume(); return AC; }
function tone(f, d = .08, type = 'square', v = .04, when = 0) {
  const c = ac(); if (!c) return; const t = c.currentTime + when;
  const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g).connect(c.destination); o.start(t); o.stop(t + d + .02);
}
function noise(d = .25, v = .05) {
  const c = ac(); if (!c) return; const n = c.sampleRate * d, b = c.createBuffer(1, n, c.sampleRate), x = b.getChannelData(0);
  for (let i = 0; i < n; i++) x[i] = Math.random() * 2 - 1;
  const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2400;
  s.buffer = b; g.gain.setValueAtTime(v, c.currentTime); g.gain.exponentialRampToValueAtTime(.0001, c.currentTime + d);
  s.connect(f).connect(g).connect(c.destination); s.start();
}
function sfx(k, n = 0) {
  if (!soundOn) return;
  switch (k) {
    case 'click': tone(1200, .03, 'triangle', .05); break;
    case 'zap': noise(.22, .07); tone(90, .12, 'sawtooth', .03); break;
    case 'clunk': tone(70, .14, 'square', .07); noise(.06, .05); break;
    case 'tick': tone(1500, .015, 'triangle', .025); break;
    case 'chime': [784, 988, 1175, 1568].forEach((f, i) => tone(f, .14, 'square', .03, i * .07)); break;
    case 'konami': [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, .09, 'square', .035, i * .06)); break;
    case 'boot': [220, 330, 440, 660].forEach((f, i) => tone(f, .1, 'sine', .04, i * .08)); break;
  }
}
const tSound = $('#tSound');
tSound.addEventListener('click', () => { soundOn = !soundOn; tSound.classList.toggle('on', soundOn); if (soundOn) { ac(); sfx('chime'); } });

/* ================= toast + secrets ================= */
const toastEl = $('#toast'); let toastT;
function toast(msg) { toastEl.textContent = msg; toastEl.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('show'), 2600); }
const SECRETS = {
  konami: ['كود كونامي: وضع VHS', 'Konami code: VHS mode'],
  test: ['القناة صفر: إشارة الاختبار', 'Channel zero: the test card'],
  fm: ['محطة 107.7 السرية', 'The hidden 107.7 station'],
  logo: ['الكوكب لفّ لفتين', 'The planet did a double spin'],
  word: ['كتبت planet', 'You typed planet'],
  saver: ['شاشة التوقف', 'The screensaver'],
  drag: ['سحبت الشريط بإيدك', 'Dragged a tape by hand'],
  phone: ['الموبايل الذكي على المكتب', 'The AI phone on the desk'],
};
const KEYS = Object.keys(SECRETS);
let got = new Set(ls.get('secrets', []).filter(k => KEYS.includes(k)));
function secret(k) {
  if (got.has(k)) return; got.add(k); ls.set('secrets', [...got]); paintSecrets(); sfx('chime');
  toast('★ ' + T('سر مكتشف', 'SECRET FOUND') + ' · ' + got.size + '/8 · ' + SECRETS[k][lang === 'ar' ? 0 : 1]);
}
function paintSecrets() {
  $('#fSec').textContent = got.size;
  $('#fDots').innerHTML = KEYS.map((k, i) => `<i class="${i < got.size ? 'on' : ''}"></i>`).join('');
  const found = [...got].map(k => SECRETS[k][lang === 'ar' ? 0 : 1]);
  $('#fTip').innerHTML = `<em>${T('اكتشفت', 'FOUND')}</em>${found.length ? found.join(' · ') : T('لسه ولا حاجة. دوّر في الموقع!', 'Nothing yet. Poke around!')}<em>${T('لسه مستخبي', 'STILL HIDDEN')}</em>${8 - found.length ? Array(8 - found.length).fill('???').join(' · ') : T('لقيتهم كلهم. احترام.', 'You found them all. Respect.')}`;
}

/* ================= boot ================= */
const boot = $('#boot');
function endBoot() { if (boot.classList.contains('out')) return; boot.classList.add('on'); setTimeout(() => { boot.classList.add('out'); $('#hero').classList.add('ready'); }, 420); }
if (sessionStorage.getItem('pl-booted') || reduce) { boot.classList.add('out'); requestAnimationFrame(() => $('#hero').classList.add('ready')); }
else {
  sessionStorage.setItem('pl-booted', 1);
  const lines = ['PLANET-OS v4.0  (c) Planet Creative Marketing', 'CRT warm-up ............ OK', 'Loading brand voice .... OK', 'Mounting cassettes ..... 8 tapes', 'Tuning Planet FM ....... 101.1 MHz', 'AI co-pilot ............ ONLINE', 'Broadcast ready. Going ON AIR_'];
  let li = 0, pct = 0; const log = $('#bootLog'), bar = $('#bootBar');
  const step = () => {
    if (boot.classList.contains('out')) return;
    if (li < lines.length) { log.textContent += lines[li++] + '\n'; }
    pct = Math.min(100, Math.round(li / lines.length * 100)); bar.style.width = pct + '%';
    if (li < lines.length) setTimeout(step, 180 + Math.random() * 160); else setTimeout(endBoot, 450);
  };
  setTimeout(step, 250);
  boot.addEventListener('click', endBoot);
  setTimeout(endBoot, 6000);
}

/* ================= hero: lamps, light, scan, vhs ================= */
const hero = $('#hero'), dark = $('#dark');
const glow = document.createElement('div'); glow.style.cssText = 'position:absolute;inset:0;pointer-events:none;mix-blend-mode:soft-light;z-index:1'; $('#desk').insertBefore(glow, dark);
const lamps = [{ el: $('#lampA'), x: .33, y: .38, c: '146,197,180', drag: false, ph: 0 }, { el: $('#lampB'), x: .7, y: .62, c: '255,184,107', drag: false, ph: 2 }];
let lightsOn = true, userMoved = false, t0 = performance.now();
function paintLight() {
  const r = hero.getBoundingClientRect(), R = Math.max(r.width, r.height) * .34;
  const masks = lamps.map(l => `radial-gradient(circle at ${l.x * 100}% ${l.y * 100}%, transparent 0, transparent ${R * .18}px, #000 ${R}px)`).join(',');
  dark.style.webkitMaskImage = dark.style.maskImage = lightsOn ? masks : 'none';
  dark.style.webkitMaskComposite = 'source-in'; dark.style.maskComposite = 'intersect';
  glow.style.background = lightsOn ? lamps.map(l => `radial-gradient(circle at ${l.x * 100}% ${l.y * 100}%, rgba(${l.c},.75), transparent ${R * .9}px)`).join(',') : 'none';
  lamps.forEach(l => { l.el.style.left = l.x * 100 + '%'; l.el.style.top = l.y * 100 + '%'; });
}
lamps.forEach(l => {
  l.el.addEventListener('pointerdown', e => { l.drag = true; userMoved = true; l.el.setPointerCapture(e.pointerId); $('#heroHint').classList.add('gone'); sfx('click'); });
  l.el.addEventListener('pointermove', e => { if (!l.drag) return; const r = hero.getBoundingClientRect(); l.x = Math.min(.98, Math.max(.02, (e.clientX - r.left) / r.width)); l.y = Math.min(.96, Math.max(.06, (e.clientY - r.top) / r.height)); paintLight(); });
  l.el.addEventListener('pointerup', () => { l.drag = false; });
  l.el.addEventListener('keydown', e => { const d = { ArrowLeft: [-.03, 0], ArrowRight: [.03, 0], ArrowUp: [0, -.03], ArrowDown: [0, .03] }[e.key]; if (d) { e.preventDefault(); userMoved = true; l.x += d[0]; l.y += d[1]; paintLight(); } });
});
let heroVisible = true;
new IntersectionObserver(([en]) => { heroVisible = en.isIntersecting; if (heroVisible) requestAnimationFrame(drift); }).observe(hero);
function drift(now) {
  if (!heroVisible) return;
  if (!userMoved && !reduce) {
    const t = (now - t0) / 1000;
    lamps[0].x = .34 + Math.sin(t * .35) * .1; lamps[0].y = .4 + Math.cos(t * .27) * .1;
    lamps[1].x = .68 + Math.cos(t * .31) * .1; lamps[1].y = .6 + Math.sin(t * .23) * .1;
    paintLight();
  }
  requestAnimationFrame(drift);
}
paintLight(); requestAnimationFrame(drift);
addEventListener('resize', paintLight);
$('#tLamps').addEventListener('click', e => { lightsOn = !lightsOn; e.currentTarget.classList.toggle('on', lightsOn); hero.classList.toggle('lights-off', !lightsOn); paintLight(); sfx('clunk'); });
$('#tVhs').addEventListener('click', e => { const on = document.body.classList.toggle('vhs'); e.currentTarget.classList.toggle('on', on); sfx('zap'); });
/* AI scan: a scanner bar sweeps the desk and redraws it as a blueprint */
let scanOn = false, scanAnim = null;
$('#tScan').addEventListener('click', e => {
  scanOn = !scanOn; e.currentTarget.classList.toggle('on', scanOn); sfx('zap');
  const sk = $('#deskSk'), bar = $('#scanbar'); cancelAnimationFrame(scanAnim);
  const from = scanOn ? 100 : 0, to = scanOn ? 0 : 100, st = performance.now(), D = reduce ? 1 : 1400;
  bar.style.opacity = 1;
  const f = now => { const k = Math.min(1, (now - st) / D), e2 = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2, p = from + (to - from) * e2;
    sk.style.clipPath = `inset(0 0 0 ${p}%)`; bar.style.left = p + '%';
    if (k < 1) scanAnim = requestAnimationFrame(f); else bar.style.opacity = 0; };
  scanAnim = requestAnimationFrame(f);
});
/* notes jump to the matching section */
const noteGo = { tv: '#onair', tapes: '#tapes', mic: '#fm', ai: '#onair', reel: '#wall', pol: '#wall' };
$$('.note').forEach(n => n.addEventListener('click', () => { sfx('click'); if (n.dataset.k === 'ai') setChannel(0); $(noteGo[n.dataset.k]).scrollIntoView({ behavior: 'smooth' }); }));
$('#phoneHit').addEventListener('click', () => { secret('phone'); openAsk(T('أهلاً يا إنسان 👋 أنا الموبايل الذكي اللي على المكتب. اسألني أي حاجة عن بلانيت.', 'Hello, human. I am the AI phone on the desk. Ask me anything about Planet.')); });
/* timecode */
const tc = $('#tc'), start = performance.now();
setInterval(() => { const s = (performance.now() - start) / 1000, f = Math.floor((s % 1) * 25), p = n => String(n).padStart(2, '0');
  tc.textContent = `REC ● ${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(Math.floor(s) % 60)}:${p(f)}`;
  $('#fTime').textContent = `${p(Math.floor(s / 60))}:${p(Math.floor(s) % 60)}`; }, 120);
/* hero title glitch now and then */
setInterval(() => { if (document.hidden || reduce) return; const h = $('#heroTitle'); h.classList.remove('zap'); void h.offsetWidth; h.classList.add('zap'); }, 5200);

/* ================= ticker ================= */
function buildTicker() {
  const items = lang === 'ar'
    ? ['على الهوا الآن', 'تسويق', 'إدارة منصات السوشيال', 'براندنج وهوية', 'إنتاج فيديو بالذكاء الاصطناعي', 'مواقع وتطبيقات', 'أنظمة ERP و CRM', 'حملات إعلانية', '+370 براند', 'بلانيت كرييتيف ماركتينج']
    : ['Live now', 'Marketing', 'Social media management', 'Branding & identity', 'AI video production', 'Websites & apps', 'ERP & CRM systems', 'Ad campaigns', '370+ brands', 'Planet Creative Marketing'];
  const html = items.map(t => `<span>${t}</span>`).join('');
  $('#ticker').innerHTML = html + html;
}

/* ================= ON AIR: channels ================= */
const CH = [
  { v: 'a/v/ai0.mp4', ar: ['إنتاج بالذكاء الاصطناعي', 'فيديوهات وصور إعلانية بالذكاء الاصطناعي بجودة سينما، أسرع وأوفر من التصوير التقليدي، ومن غير ما نتنازل عن الحِرفة.', ['فيديو AI', 'صور منتجات', 'موشن جرافيك', 'فويس أوفر']], en: ['AI production', 'Cinema-grade ad films and visuals made with AI: faster and leaner than a classic shoot, with no shortcut on craft.', ['AI video', 'Product visuals', 'Motion graphics', 'Voice-over']] },
  { v: 'a/v/ai1.mp4', ar: ['إعلانات بتتشاف', 'نكتب الفكرة، نعمل الستوري بورد، ننتج الإعلان ونطلّعه على كل منصة بالمقاس الصح.', ['فكرة وسكريبت', 'ستوري بورد', 'إنتاج', 'نسخ لكل منصة']], en: ['Ads people watch', 'We write the idea, board it, produce the spot and cut it for every platform.', ['Idea & script', 'Storyboard', 'Production', 'Platform cuts']] },
  { v: 'a/v/ai2.mp4', ar: ['محتوى وسوشيال ميديا', 'خطة محتوى شهرية، تصميمات وريلز، نشر ومتابعة ورد على الجمهور. حساباتك شغالة كل يوم.', ['خطة شهرية', 'ريلز', 'كاروسيل', 'إدارة الصفحات']], en: ['Content & social', 'A monthly plan, designs and reels, posting, community replies. Your accounts stay alive every day.', ['Monthly plan', 'Reels', 'Carousels', 'Page management']] },
  { v: 'a/v/ai3.mp4', ar: ['حملات أداء', 'إعلانات ممولة على ميتا وجوجل وتيك توك، بنقيس كل جنيه ونحسّن كل أسبوع لحد ما تجيب نتيجة.', ['ميتا', 'جوجل', 'تيك توك', 'تقارير أسبوعية']], en: ['Performance ads', 'Paid campaigns on Meta, Google and TikTok. We track every pound and optimise weekly until it pays.', ['Meta', 'Google', 'TikTok', 'Weekly reports']] },
  { v: 'a/v/w05.mp4', ar: ['براندنج وهوية', 'اسم، لوجو، ألوان، خطوط ودليل استخدام. هوية تتعرف من بعيد وتعيش سنين.', ['لوجو', 'دليل الهوية', 'تغليف', 'ستيشنري']], en: ['Branding & identity', 'Name, logo, colours, type and a usage guide. An identity people spot from afar and that lasts for years.', ['Logo', 'Brand guide', 'Packaging', 'Stationery']] },
  { v: 'a/v/w02.mp4', ar: ['مواقع وتطبيقات', 'مواقع ومتاجر وتطبيقات عربي وإنجليزي، سريعة وجميلة ولوحة تحكم تعدّل منها بنفسك.', ['مواقع', 'متاجر', 'تطبيقات', 'لوحة تحكم']], en: ['Websites & apps', 'Arabic and English sites, stores and apps: fast, beautiful, with a dashboard you edit yourself.', ['Websites', 'Stores', 'Apps', 'Dashboard']] },
  { v: 'a/v/w07.mp4', ar: ['تصوير وإنتاج', 'تصوير منتجات وأكل وفيديو للبراند، استوديو كامل وفريق من أول الفكرة لحد المونتاج.', ['تصوير منتجات', 'فيديو براند', 'مونتاج', 'تلوين']], en: ['Photo & video shoots', 'Product, food and brand shoots: a full studio crew from idea to final edit.', ['Product shoots', 'Brand film', 'Editing', 'Colour']] },
  { v: 'a/v/w00.mp4', ar: ['إعلانات خارجية', 'بيلبوردات وشاشات مولات ومحطات. نصمم ونجهز الملفات وننسق مع الأماكن.', ['بيلبورد', 'شاشات ديجيتال', 'مولات', 'مطارات ومحطات']], en: ['Outdoor & DOOH', 'Billboards, mall screens and stations. We design, prep the files and coordinate placements.', ['Billboards', 'Digital screens', 'Malls', 'Airports & stations']] },
];
let ch = 0; const seen = new Set(ls.get('chs', []));
const tvVid = $('#tvVid'), tvScreen = $('#tvScreen'), osd = $('#osd');
const nc = $('#tvNoise'), nctx = nc.getContext('2d'); nc.width = 160; nc.height = 120;
let noiseUntil = 0;
function drawNoise() {
  const img = nctx.createImageData(160, 120), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const v = Math.random() * 255 | 0; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
  nctx.putImageData(img, 0, 0);
  if (performance.now() < noiseUntil) requestAnimationFrame(drawNoise); else tvScreen.classList.remove('zap');
}
function zap(ms = 380) { noiseUntil = performance.now() + ms; tvScreen.classList.add('zap'); drawNoise(); sfx('zap'); }
let osdT;
function setChannel(n, quiet) {
  const N = CH.length;
  if (n === -1) { /* channel zero: test card */
    ch = -1; zap(); $('#testcard').hidden = false; tvVid.pause(); osd.textContent = 'CH 00'; osd.classList.add('show');
    renderChannel(-1); secret('test'); return;
  }
  ch = ((n % N) + N) % N; $('#testcard').hidden = true;
  if (!quiet) zap();
  setTimeout(() => { tvVid.src = CH[ch].v; tvVid.play().catch(() => {}); }, quiet ? 0 : 200);
  osd.textContent = 'CH ' + String(ch + 1).padStart(2, '0'); osd.classList.add('show'); clearTimeout(osdT); osdT = setTimeout(() => osd.classList.remove('show'), 2200);
  seen.add(ch); ls.set('chs', [...seen]); $('#fCh').textContent = seen.size;
  renderChannel(ch); renderRemote();
}
function renderChannel(n, noAnim) {
  const g = $('.guide-now');
  if (n === -1) { $('#chNo').textContent = 'CH 00 · TEST'; $('#chTitle').textContent = T('إشارة اختبار', 'Test signal'); $('#chText').textContent = T('لقيت القناة المستخبية. مافيش بث هنا… غير إن فريق بلانيت شغال ٢٤ ساعة.', 'You found the hidden channel. Nothing on air here, except a Planet team that never switches off.'); $('#chTags').innerHTML = ''; }
  else { const c = CH[n][lang]; $('#chNo').textContent = 'CH ' + String(n + 1).padStart(2, '0'); $('#chTitle').textContent = c[0]; $('#chText').textContent = c[1]; $('#chTags').innerHTML = c[2].map(t => `<li>${t}</li>`).join(''); }
  if (!noAnim) { g.classList.remove('swap'); void g.offsetWidth; g.classList.add('swap'); }
}
function renderRemote() {
  $('#remote').innerHTML = CH.map((c, i) => `<li><button class="${i === ch ? 'on' : ''}" data-i="${i}">${String(i + 1).padStart(2, '0')}<small>${c[lang][0].split(' ')[0]}</small></button></li>`).join('');
  $$('#remote button').forEach(b => b.addEventListener('click', () => { sfx('click'); setChannel(+b.dataset.i); }));
}
let knobRot = 0, knobClicks = 0, knobT;
$('#knobCh').addEventListener('click', e => { knobRot += 45; e.currentTarget.style.transform = `rotate(${knobRot}deg)`; sfx('clunk');
  /* three fast turns past the last channel lands on channel zero */
  knobClicks++; clearTimeout(knobT); knobT = setTimeout(() => knobClicks = 0, 900);
  if (knobClicks >= 5) { knobClicks = 0; setChannel(-1); return; }
  setChannel(ch + 1); });
$('#knobPrev').addEventListener('click', e => { knobRot -= 45; e.currentTarget.style.transform = `rotate(${knobRot}deg)`; sfx('clunk'); setChannel(ch <= 0 ? -1 : ch - 1); });
let tvVisible = false;
new IntersectionObserver(([en]) => { tvVisible = en.isIntersecting; if (tvVisible) { if (!tvVid.src) setChannel(0, true); else if (ch >= 0) tvVid.play().catch(() => {}); } else tvVid.pause(); }, { threshold: .25 }).observe($('#tvset'));
$('#fCh').textContent = seen.size;

/* ================= TV wall ================= */
const WALL = [ /* x,y,w,h in % of the wall picture, from the keyed screens */
  [14.17, 13.61, 11.99, 16.6], [34.08, 14.39, 11.99, 16.73], [53.27, 13.67, 11.45, 15.69], [72.89, 13.48, 12.65, 17.71],
  [11.85, 38.74, 12.86, 17.84], [32.85, 39.39, 12.61, 17.77], [52.65, 37.7, 13.7, 18.82], [73.84, 39.78, 12.9, 18.1],
  [10.32, 66.02, 13.52, 19.01], [32.81, 66.93, 12.79, 18.16], [52.62, 65.82, 14.06, 19.6], [74.45, 66.41, 13.66, 19.01]];
const WM = [
  ['v', 'w01', 'إعلان محطة أتوبيس ليلي', 'Night bus-shelter ad'], ['i', 'm03', 'منيو ديجيتال لمطعم', 'Digital restaurant menu'], ['v', 'w03', 'سوشيال لمطعم على السطح', 'Rooftop restaurant social'], ['i', 'm09', 'سوشيال لمشروب طاقة', 'Energy drink social'],
  ['i', 'm08', 'بوستر في المترو', 'Metro poster'], ['v', 'w04', 'شاشات مول', 'Mall screens'], ['i', 'm05', 'هوية بلانيت', 'Planet identity'], ['v', 'w06', 'عرض موقع ونظام لعميل', 'Website & system pitch'],
  ['i', 'm13', 'واجهة محل وحملة افتتاح', 'Shopfront launch campaign'], ['v', 'w08', 'شاشة في المطار', 'Airport screen'], ['i', 'm17', 'كاتالوج أكل', 'Food catalogue'], ['v', 'w11', 'استوديو بلانيت', 'Planet studio']];
const wallS = $('#wallScreens'), cap = $('#wallCap');
WALL.forEach((r, i) => {
  const [k, f, ar, en] = WM[i], d = document.createElement('div'); d.className = 'scr';
  d.style.cssText = `left:${r[0] - .4}%;top:${r[1] - .4}%;width:${r[2] + .8}%;height:${r[3] + .8}%`;
  d.innerHTML = k === 'v' ? `<video src="a/v/${f}.mp4" muted playsinline loop preload="none"></video>` : `<img src="a/w/${f}.webp" alt="" loading="lazy">`;
  d.dataset.i = i; wallS.appendChild(d);
  const hot = document.createElement('button'); hot.className = 'hot'; hot.style.cssText = d.style.cssText; hot.setAttribute('aria-label', en);
  $('#wallbox').appendChild(hot);
  hot.addEventListener('mouseenter', () => { d.classList.add('hov'); cap.textContent = (lang === 'ar' ? ar : en); cap.classList.add('show'); sfx('tick'); });
  hot.addEventListener('mouseleave', () => cap.classList.remove('show'));
  hot.addEventListener('click', () => openModal(k, f, lang === 'ar' ? ar : en));
});
new IntersectionObserver(([en]) => { $$('#wallScreens video').forEach(v => en.isIntersecting ? (v.preload = 'auto', v.play().catch(() => {})) : v.pause()); }, { threshold: .15 }).observe($('#wallbox'));
/* stats count-up */
new IntersectionObserver((es, o) => es.forEach(e => { if (!e.isIntersecting) return; o.disconnect();
  $$('#stats b').forEach(b => { const N = +b.dataset.count, st = performance.now(); const f = now => { const k = Math.min(1, (now - st) / 1600); b.textContent = Math.round(N * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); }); }), { threshold: .4 }).observe($('#stats'));
/* modal */
function openModal(k, f, c) {
  const m = $('#modal'), v = $('#mVid'), im = $('#mImg'); m.hidden = false; sfx('zap');
  if (k === 'v') { v.hidden = false; im.hidden = true; v.src = `a/v/${f}.mp4`; v.play().catch(() => {}); } else { v.hidden = true; im.hidden = false; im.src = `a/w/${f}.webp`; v.pause(); }
  $('#mCap').textContent = c;
}
function closeModal() { $('#modal').hidden = true; $('#mVid').pause(); }
$('#mX').addEventListener('click', closeModal); $('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });

/* ================= tapes ================= */
const TAPES = [
  { h: 0, c: '#92C5B4', d: '60', ar: ['استراتيجية التسويق', 'نفهم السوق والمنافسين والجمهور، ونطلع بخطة واضحة بأرقام وأهداف.', ['تحليل السوق والمنافسين', 'رسم شخصية العميل', 'الرسالة والتموضع', 'خطة ٩٠ يوم']], en: ['Marketing strategy', 'We read the market, competitors and audience, then hand you a clear plan with numbers and goals.', ['Market & competitor audit', 'Customer personas', 'Message & positioning', '90-day plan']] },
  { h: 140, c: '#ffb86b', d: '90', ar: ['إدارة السوشيال ميديا', 'محتوى كل يوم بصوت البراند، ونرد على الناس ونبني مجتمع حوالين اسمك.', ['خطة محتوى شهرية', 'تصميمات وريلز', 'نشر وجدولة', 'رد على الرسايل والكومنتات']], en: ['Social media management', 'Daily content in your brand voice; we answer people and grow a community around your name.', ['Monthly content plan', 'Designs & reels', 'Posting & scheduling', 'Replies to DMs & comments']] },
  { h: 230, c: '#8b7cf6', d: '45', ar: ['براندنج وهوية بصرية', 'هوية كاملة من الاسم للوجو للألوان والخطوط، ودليل استخدام يحميها.', ['اسم وشعار', 'لوجو ونظام ألوان', 'دليل الهوية', 'تغليف ومطبوعات']], en: ['Branding & visual identity', 'A complete identity from name to logo, colours and type, with a guide that protects it.', ['Naming & tagline', 'Logo & colour system', 'Brand guide', 'Packaging & print']] },
  { h: 300, c: '#ff6f8e', d: '30', ar: ['إنتاج فيديو بالذكاء الاصطناعي', 'إعلانات وريلز بالذكاء الاصطناعي بجودة عالية وتكلفة أقل، ومراجعة إنسانية لكل فريم.', ['فكرة وسكريبت', 'صور وفيديو AI', 'فويس أوفر', 'مونتاج وموسيقى']], en: ['AI video production', 'High-end AI ads and reels at a lower cost, with a human check on every frame.', ['Idea & script', 'AI images & video', 'Voice-over', 'Edit & music']] },
  { h: 40, c: '#ffe15a', d: '60', ar: ['حملات إعلانية ممولة', 'نطلق ونقيس ونحسّن حملاتك على ميتا وجوجل وتيك توك.', ['اختيار الجمهور', 'كريتيف للحملة', 'متابعة يومية', 'تقرير أسبوعي']], en: ['Paid ad campaigns', 'We launch, measure and optimise your campaigns on Meta, Google and TikTok.', ['Audience targeting', 'Campaign creative', 'Daily monitoring', 'Weekly report']] },
  { h: 190, c: '#6ec1ff', d: '90', ar: ['مواقع ومتاجر إلكترونية', 'مواقع عربي وإنجليزي بوضع نهار وليل، ومتاجر بلوحة تحكم.', ['تصميم وتطوير', 'متجر وسلة', 'لوحة تحكم', 'سرعة و SEO']], en: ['Websites & online stores', 'Arabic and English sites with day and night modes, and stores with a dashboard.', ['Design & build', 'Store & cart', 'Dashboard', 'Speed & SEO']] },
  { h: 100, c: '#9be27a', d: '120', ar: ['تطبيقات وأنظمة', 'تطبيقات موبايل وأنظمة ERP و CRM ونقاط بيع مفصلة على شغلك.', ['تطبيقات موبايل', 'ERP و CRM', 'نقاط بيع', 'تقارير وداشبورد']], en: ['Apps & systems', 'Mobile apps, ERP, CRM and POS systems built around how you work.', ['Mobile apps', 'ERP & CRM', 'Point of sale', 'Reports & dashboards']] },
  { h: 260, c: '#c9b8ff', d: '45', ar: ['تصوير منتجات وأكل', 'تصوير احترافي لمنتجاتك ومنيوك بإضاءة استوديو.', ['تصوير منتجات', 'تصوير أكل', 'تصوير لايف ستايل', 'تعديل وريتاتش']], en: ['Product & food photography', 'Professional studio-lit shoots of your products and menu.', ['Product shots', 'Food shots', 'Lifestyle shots', 'Retouching']] },
];
let tape = -1;
const SHORT = { ar: ['الاستراتيجية', 'السوشيال ميديا', 'البراندنج', 'فيديو AI', 'الإعلانات الممولة', 'المواقع والمتاجر', 'التطبيقات والأنظمة', 'التصوير'], en: ['Strategy', 'Social media', 'Branding', 'AI video', 'Paid ads', 'Web & stores', 'Apps & systems', 'Photography'] };
function renderShelf() {
  $('#shelf').innerHTML = TAPES.map((t, i) => `<div class="cas ${i === tape ? 'used' : ''}" data-i="${i}" style="--h:${t.h}deg;--c:${t.c}" tabindex="0" role="button" aria-label="${t[lang][0]}">
    <img src="a/cassette.webp" alt="" draggable="false" loading="lazy"><div class="lbl"><b>${SHORT[lang][i]}</b><small>SIDE A · C-${t.d}</small></div></div>`).join('');
  $$('.cas').forEach(bindTape);
}
function renderTape() {
  const info = $('#tapeInfo');
  if (tape < 0) { $('#tiTitle').innerHTML = $('#tiTitle').dataset[lang]; $('#tiText').innerHTML = $('#tiText').dataset[lang]; $('#tiTracks').innerHTML = ''; $('#tiCta').hidden = true; $('#bbLcdTxt').textContent = 'PLANET · INSERT TAPE · '; return; }
  const t = TAPES[tape][lang];
  $('#tiTitle').textContent = t[0]; $('#tiText').textContent = t[1]; $('#tiTracks').innerHTML = t[2].map(x => `<li>${x}</li>`).join('');
  const cta = $('#tiCta'); cta.hidden = false; cta.href = WA + '?text=' + encodeURIComponent(T('أهلاً بلانيت، مهتم بخدمة: ', 'Hi Planet, I am interested in: ') + t[0]);
  $('#bbTapeLbl').textContent = TAPES[tape].en[0].toUpperCase();
  $('#bbLcdTxt').textContent = 'NOW PLAYING · ' + TAPES[tape].en[0].toUpperCase() + ' · PLANET FM STEREO · ';
  info.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 450, easing: 'cubic-bezier(.2,.8,.2,1)' });
}
const bb = $('#boombox'); let vuT;
function insertTape(i) {
  bb.classList.remove('loaded', 'playing'); sfx('clunk');
  setTimeout(() => { tape = i; renderShelf(); renderTape(); bb.classList.add('loaded'); setTimeout(() => play(true), 450); }, 220);
}
function play(on) {
  if (on && tape < 0) return; bb.classList.toggle('playing', on); clearInterval(vuT);
  const bars = $$('.bb-vu i');
  if (on) { sfx('click'); vuT = setInterval(() => bars.forEach((b, k) => b.style.height = (15 + Math.random() * (85 - k * 5)) + '%'), 120); }
  else bars.forEach(b => b.style.height = '15%');
}
$('#bbPlay').addEventListener('click', () => play(!bb.classList.contains('playing')));
$('#bbStop').addEventListener('click', () => { play(false); bb.classList.remove('loaded'); sfx('clunk'); setTimeout(() => { tape = -1; renderShelf(); renderTape(); }, 300); });
function bindTape(el) {
  const i = +el.dataset.i; let sx, sy, moved = false, down = false;
  el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); insertTape(i); bb.scrollIntoView({ behavior: 'smooth', block: 'center' }); } });
  el.addEventListener('pointerdown', e => { down = true; moved = false; sx = e.clientX; sy = e.clientY; el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', e => {
    if (!down) return; const dx = e.clientX - sx, dy = e.clientY - sy;
    if (!moved && Math.hypot(dx, dy) > 8) { moved = true; el.classList.add('dragging'); }
    if (moved) { el.style.transform = `translate(${dx}px,${dy}px) rotate(${dx / 30}deg) scale(1.08)`; const r = bb.getBoundingClientRect(); bb.classList.toggle('drop', e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom); }
  });
  el.addEventListener('pointerup', e => {
    if (!down) return; down = false; el.classList.remove('dragging'); el.style.transform = '';
    if (!moved) { insertTape(i); if (innerWidth < 1020) bb.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    if (bb.classList.contains('drop')) { bb.classList.remove('drop'); insertTape(i); secret('drag'); }
  });
}

/* ================= Planet FM (tuner after 21st's FM Radio Tuner) ================= */
const STATIONS = [
  { f: 89.5, ar: ['١ · نسمعك', 'أول خطوة: جلسة نفهم فيها البراند والهدف والجمهور. مفيش أي تصميم قبل ما نفهم.'], en: ['1 · We listen', 'Step one: a session to understand the brand, the goal and the audience. No design before we understand.'] },
  { f: 93.7, ar: ['٢ · نخطط', 'خطة واضحة: رسايل، قنوات، ميزانية، ومواعيد. كل حاجة مكتوبة ومتفق عليها.'], en: ['2 · We plan', 'A clear plan: messages, channels, budget and dates. Everything written down and agreed.'] },
  { f: 97.3, ar: ['٣ · ننتج بالـAI والحِرفة', 'فريقنا بيصمم ويصور وينتج، والذكاء الاصطناعي بيسرّع الشغل ويوفر في التكلفة.'], en: ['3 · We make it, AI + craft', 'Our team designs, shoots and produces; AI speeds it up and trims the cost.'] },
  { f: 101.1, ar: ['٤ · نطلع على الهوا', 'نطلق الحملة ونتابعها يوم بيوم على كل منصة.'], en: ['4 · We go on air', 'We launch the campaign and run it day by day on every platform.'] },
  { f: 104.5, ar: ['٥ · نقيس ونحسّن', 'تقارير بالأرقام، ونعدّل اللي محتاج يتعدل لحد ما النتيجة تبان.'], en: ['5 · We measure & improve', 'Reports with real numbers; we adjust what needs adjusting until results show.'] },
  { f: 107.7, secret: 1, ar: ['محطة سرية · ستوديو بلانيت', 'إنت لقيت المحطة اللي بنسمعها وإحنا شغالين بالليل. ابعتلنا كلمة "107.7" على واتساب وهنعرف إنك من الناس الفضولية الحلوة.'], en: ['Secret station · Planet studio', 'You found the station we play on late nights. Send "107.7" on WhatsApp and we will know you are one of the curious ones.'] },
];
const MIN = 87.5, MAX = 108, UNIT = 120; /* px per MHz */
let freq = 87.9, vis = freq, vel = 0, tgt = freq, dragging = false, springing = false, lastSt = null;
const dial = $('#dial'), ticks = $('#ticks');
function drawTicks() {
  const W = dial.clientWidth, c = W / 2; let h = '';
  const a = Math.max(MIN, vis - c / UNIT - .3), b = Math.min(MAX, vis + c / UNIT + .3);
  for (let t = Math.ceil(a * 10); t <= Math.floor(b * 10); t++) {
    const v = t / 10, x = c + (v - vis) * UNIT, M = t % 10 === 0, st = STATIONS.some(s => Math.abs(s.f - v) < .05 && !s.secret);
    h += `<i class="${M ? 'M' : ''}${st ? ' st' : ''}" style="left:${x}px"></i>`;
    if (M) h += `<span style="left:${x}px">${Math.round(v)}</span>`;
  }
  ticks.innerHTML = h;
}
const DIG = { 0: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'], 1: ['.#.', '##.', '.#.', '.#.', '.#.', '.#.', '###'], 2: ['.###.', '#...#', '....#', '.###.', '#....', '#....', '#####'], 3: ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'], 4: ['...##', '..#.#', '.#..#', '#...#', '#####', '....#', '....#'], 5: ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'], 6: ['.###.', '#....', '####.', '#...#', '#...#', '#...#', '.###.'], 7: ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'], 8: ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'], 9: ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.'], '.': ['.', '.', '.', '.', '.', '.', '#'] };
const fd = $('#fmDigits'), fx = fd.getContext('2d');
function drawDigits(txt) {
  fx.clearRect(0, 0, 300, 70); const p = 9; let x = 300; fx.fillStyle = '#183a44';
  const chars = txt.split('').reverse();
  chars.forEach(chr => { const g = DIG[chr]; if (!g) return; const w = g[0].length; x -= w * p;
    g.forEach((row, r) => { for (let k = 0; k < row.length; k++) if (row[k] === '#') fx.fillRect(x + k * p, 6 + r * p, p - 1, p - 1); }); x -= p; });
}
function nearest() { let best = null, d = 9; STATIONS.forEach(s => { const dd = Math.abs(s.f - freq); if (dd < d) { d = dd; best = s; } }); return { s: best, d }; }
function renderStation(force) {
  const { s, d } = nearest(), el = $('#station'), lvl = d < .08 ? 4 : d < .2 ? 3 : d < .35 ? 2 : d < .6 ? 1 : 0;
  $('#fmSig').className = 'sig l' + lvl;
  const on = d < .2 ? s : null;
  el.classList.toggle('static', !on);
  $('#stFreq').textContent = freq.toFixed(1) + ' MHz' + (on ? ' · ON AIR' : ' · ' + T('تشويش…', 'static…'));
  if (on !== lastSt || force) {
    lastSt = on;
    if (on) { $('#stTitle').textContent = on[lang][0]; $('#stText').textContent = on[lang][1]; if (on.secret) secret('fm'); }
    else { $('#stTitle').textContent = T('ششششش…', 'Kshhhhh…'); $('#stText').textContent = T('حرّك المؤشر لحد ما تلقط محطة. فيه ٥ محطات بتحكي طريقة شغلنا… وواحدة مستخبية.', 'Move the needle until you catch a station. Five of them tell how we work… and one is hidden.'); }
    renderPresets();
  }
  drawDigits(freq.toFixed(1)); $('#tuner').setAttribute('aria-valuenow', freq.toFixed(1));
}
function renderPresets() {
  $('#presets').innerHTML = STATIONS.filter(s => !s.secret).map(s => `<button data-f="${s.f}" class="${lastSt === s ? 'on' : ''}">${s.f.toFixed(1)}</button>`).join('');
  $$('#presets button').forEach(b => b.addEventListener('click', () => tuneTo(+b.dataset.f)));
}
function setFreq(v, snap) { const nv = Math.min(MAX, Math.max(MIN, v)); const r = Math.round(nv * 10) / 10; if (r !== freq) { freq = r; sfx('tick'); renderStation(); } if (snap) tuneTo(r); }
function tuneTo(v) { tgt = Math.min(MAX, Math.max(MIN, v)); freq = Math.round(tgt * 10) / 10; renderStation(); if (!springing) { springing = true; let lt = performance.now(); const tick = now => { const dt = Math.min(.032, (now - lt) / 1000); lt = now; for (let i = 0; i < 6; i++) { const a = (-420 * (vis - tgt) - 36 * vel) / .7; vel += a * dt / 6; vis += vel * dt / 6; } drawTicks(); if (Math.abs(vis - tgt) < .0005 && Math.abs(vel) < .001) { vis = tgt; drawTicks(); springing = false; return; } requestAnimationFrame(tick); }; requestAnimationFrame(tick); } }
let dx0 = 0, f0 = 0;
dial.addEventListener('pointerdown', e => { dragging = true; dx0 = e.clientX; f0 = vis; dial.setPointerCapture(e.pointerId); ac(); });
dial.addEventListener('pointermove', e => { if (!dragging) return; vis = Math.min(MAX, Math.max(MIN, f0 - (e.clientX - dx0) / UNIT)); tgt = vis; drawTicks(); setFreq(vis); });
dial.addEventListener('pointerup', () => { if (!dragging) return; dragging = false; const { s, d } = nearest(); tuneTo(d < .25 ? s.f : freq); });
dial.addEventListener('wheel', e => { e.preventDefault(); tuneTo(freq + (e.deltaY + e.deltaX > 0 ? .1 : -.1)); }, { passive: false });
$('#tuner').addEventListener('keydown', e => { const m = e.shiftKey ? 1 : .1; if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); tuneTo(freq + m); } if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); tuneTo(freq - m); } });
addEventListener('resize', drawTicks);
new IntersectionObserver((es, o) => es.forEach(e => { if (e.isIntersecting) { o.disconnect(); setTimeout(() => tuneTo(89.5), 400); } }), { threshold: .4 }).observe($('#tuner'));

/* logos */
const LOGOS = ['wakeelak', 'qidra', 'alzaytouna', 'unitedinvestment', 'gms', 'terhal', 'mavirealty', 'uber', 'alashi', 'alshawa', 'aljamalla', 'fly29', 'jagal', 'lorya', 'tadawa', 'value', 'westeros', 'best-one', 'seha-practo', 'implant-gate', 'tablia', 'healthy-choice', 'palestine-drinks', 'busla', 'ipp', 'platfarm', 'tulip-online', 'nexa'];
$('#logoTrack').innerHTML = [...LOGOS, ...LOGOS].map(l => `<img src="a/logos/${l}.webp" alt="${l}" loading="lazy">`).join('');

/* ================= assistant ================= */
const QA = [
  [['بتعملوا إيه بالظبط؟', 'What exactly do you do?'], ['إحنا وكالة تسويق متكاملة: استراتيجية، إدارة سوشيال ميديا، براندنج، إنتاج فيديو وصور بالذكاء الاصطناعي وبالتصوير، حملات ممولة، مواقع وتطبيقات وأنظمة.', 'We are a full marketing agency: strategy, social media, branding, AI and on-set video and photo, paid campaigns, websites, apps and systems.']],
  [['نبدأ إزاي؟', 'How do we start?'], ['ابعتلنا على واتساب نبذة عن البراند وهدفك، ونحدد مكالمة قصيرة نفهم فيها كل حاجة، وبعدها نبعتلك خطة وعرض سعر.', 'Message us on WhatsApp with a short note on your brand and goal. We book a short call, then send you a plan and a quote.']],
  [['بتستخدموا AI في الشغل؟', 'Do you use AI?'], ['أيوه، في الفيديو والصور والأفكار والتحليل. بيخلّي الشغل أسرع وأوفر، وكل فريم بيعدّي على عين بشرية قبل ما يطلع.', 'Yes, for video, images, ideas and analysis. It makes work faster and leaner, and every frame passes a human eye before it ships.']],
  [['انتو فين؟', 'Where are you?'], ['مقرنا في القاهرة الجديدة، وبنشتغل مع عملاء في مصر والخليج وأوروبا.', 'We are based in New Cairo and work with clients across Egypt, the Gulf and Europe.']],
  [['عايز أكلم حد', 'I want to talk to someone'], ['تمام! <a href="' + WA + '" target="_blank" rel="noopener">اضغط هنا وكلّمنا على واتساب</a> أو ابعت على info@theplanetco.com.', 'Sure! <a href="' + WA + '" target="_blank" rel="noopener">Tap here to chat on WhatsApp</a> or email info@theplanetco.com.']],
];
const askP = $('#askPanel'), apBody = $('#apBody');
function say(html, me) { const m = document.createElement('div'); m.className = 'msg' + (me ? ' me' : ''); m.innerHTML = html; apBody.appendChild(m); apBody.scrollTop = 1e6; return m; }
function renderAsk() { $('#apQs').innerHTML = QA.map((q, i) => `<button data-i="${i}">${q[0][lang === 'ar' ? 0 : 1]}</button>`).join(''); $$('#apQs button').forEach(b => b.addEventListener('click', () => {
  const q = QA[+b.dataset.i]; say(q[0][lang === 'ar' ? 0 : 1], true); const t = say('<span class="typing"><i></i><i></i><i></i></span>'); setTimeout(() => { t.innerHTML = q[1][lang === 'ar' ? 0 : 1]; apBody.scrollTop = 1e6; sfx('tick'); }, 700); })); }
function openAsk(first) { askP.hidden = false; if (!apBody.children.length || first) say(first || T('أهلاً بيك في بث بلانيت! اختار سؤال من تحت.', 'Welcome to the Planet broadcast! Pick a question below.')); }
$('#askBtn').addEventListener('click', () => { if (askP.hidden) openAsk(); else askP.hidden = true; sfx('click'); });
$('#askX').addEventListener('click', () => askP.hidden = true);

/* ================= secrets: keys, logo, idle saver ================= */
const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a']; let kp = 0, typed = '';
addEventListener('keydown', e => {
  if (e.key === 'Escape') { closeModal(); askP.hidden = true; }
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  kp = k === KONAMI[kp] ? kp + 1 : (k === KONAMI[0] ? 1 : 0);
  if (kp === KONAMI.length) { kp = 0; document.body.classList.toggle('vhs'); $('#tVhs').classList.toggle('on', document.body.classList.contains('vhs')); sfx('konami'); secret('konami'); }
  if (/^[a-z]$/.test(k) && !/input|textarea/i.test(document.activeElement.tagName)) { typed = (typed + k).slice(-6); if (typed === 'planet') { secret('word'); planetWall(); } }
});
function planetWall() { $$('.scr').forEach((s, i) => setTimeout(() => { s.classList.add('p-logo'); s.dataset.old = s.innerHTML; s.innerHTML = '<img src="a/planet-mark-light.webp" alt="" style="object-fit:contain;padding:18%">'; sfx('tick'); }, i * 90)); $('#wall').scrollIntoView({ behavior: 'smooth' });
  setTimeout(() => $$('.scr').forEach(s => { s.innerHTML = s.dataset.old; s.classList.remove('p-logo'); const v = s.querySelector('video'); if (v) v.play().catch(() => {}); }), 6500); }
let logoClicks = 0, logoT;
$('#brand').addEventListener('click', e => { logoClicks++; clearTimeout(logoT); logoT = setTimeout(() => logoClicks = 0, 1200);
  if (logoClicks >= 5) { e.preventDefault(); logoClicks = 0; const b = $('#brand'); b.classList.remove('spin'); void b.offsetWidth; b.classList.add('spin'); setTimeout(() => b.classList.remove('spin'), 900); secret('logo'); } });
/* idle → bouncing logo screensaver */
let idleT, saverOn = false, sx = 40, sy = 40, vx = 2.2, vy = 1.8, hue = 0;
const saver = $('#saver'), sl = $('#saverLogo');
function resetIdle() { if (saverOn) stopSaver(); clearTimeout(idleT); idleT = setTimeout(startSaver, 45000); }
function startSaver() { if (!document.hasFocus() || reduce) return resetIdle(); saverOn = true; saver.hidden = false; secret('saver'); const f = () => { if (!saverOn) return; const W = innerWidth - sl.offsetWidth, H = innerHeight - sl.offsetHeight; sx += vx; sy += vy;
  if (sx < 0 || sx > W) { vx *= -1; hue += 70; sl.style.filter = `drop-shadow(0 0 0 #fff) hue-rotate(${hue}deg) sepia(.4) saturate(3)`; } if (sy < 0 || sy > H) { vy *= -1; hue += 70; sl.style.filter = `hue-rotate(${hue}deg) sepia(.4) saturate(3)`; }
  sl.style.transform = `translate(${sx}px,${sy}px)`; requestAnimationFrame(f); }; f(); }
function stopSaver() { saverOn = false; saver.hidden = true; }
['pointermove', 'pointerdown', 'keydown', 'scroll', 'touchstart'].forEach(ev => addEventListener(ev, resetIdle, { passive: true }));
resetIdle();

/* ================= reveal + nav highlight ================= */
$$('.sec-head, .onair-grid, .deck-wrap, .fm-grid, .shelf, .end-card').forEach(el => el.classList.add('reveal'));
const ro = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); ro.unobserve(e.target); } }), { rootMargin: '0px 0px -12% 0px' });
$$('.reveal').forEach(el => ro.observe(el));
const navMap = new Map($$('#nav a').map(a => [a.getAttribute('href').slice(1), a]));
new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { $$('#nav a').forEach(a => a.classList.remove('on')); const a = navMap.get(e.target.id); if (a) a.classList.add('on'); } }), { rootMargin: '-45% 0px -50% 0px' }).observe && ['onair', 'wall', 'tapes', 'fm', 'contact'].forEach(id => new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { $$('#nav a').forEach(a => a.classList.remove('on')); navMap.get(id).classList.add('on'); } }), { rootMargin: '-45% 0px -50% 0px' }).observe($('#' + id)));

/* ================= go ================= */
applyLang();
drawTicks();
})();
