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
  renderChannel(ch, true); renderRemote(); renderShelf(); renderTape(); renderStation(true); renderPresets(); buildTicker(); paintSecrets(); renderAsk(); renderCine(); if (mkRender) mkRender(); if (bookRender) bookRender(); if (sitesRender) sitesRender(); if (feedRender) feedRender(); if (liveRender) liveRender(); if (offerPaint) offerPaint();
}
$('#langBtn').addEventListener('click', e => { anim(e.currentTarget, 'flipx', 500); lang = lang === 'ar' ? 'en' : 'ar'; ls.set('lang', lang); sfx('click'); applyLang(); });

/* ================= theme ================= */
root.dataset.theme = ls.get('theme', 'night');
$('#themeBtn').addEventListener('click', e => { anim(e.currentTarget, 'twirl', 700); root.dataset.theme = root.dataset.theme === 'day' ? 'night' : 'day'; ls.set('theme', root.dataset.theme); sfx('click'); });

/* menu */
$('#burger').addEventListener('click', () => $('#nav').classList.toggle('open'));
$$('#nav a').forEach(a => a.addEventListener('click', () => $('#nav').classList.remove('open')));

/* ================= sound (synthesized, off by default) ================= */
let AC = null, soundOn = ls.get('sound', true);
let MG = null, vol = +ls.get('vol', .8), fxVol = +ls.get('fxVol', 1);
function OUT() { const c = ac(); if (!MG) { MG = c.createGain(); MG.gain.value = vol; MG.connect(c.destination); } return MG; }
function ac() { try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch (e) {}
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } if (AC && AC.state === 'suspended') AC.resume(); return AC; }
function tone(f, d = .08, type = 'square', v = .04, when = 0) {
  const c = ac(); if (!c) return; const t = c.currentTime + when;
  const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g).connect(OUT()); o.start(t); o.stop(t + d + .02);
}
function noise(d = .25, v = .05) {
  const c = ac(); if (!c) return; const n = c.sampleRate * d, b = c.createBuffer(1, n, c.sampleRate), x = b.getChannelData(0);
  for (let i = 0; i < n; i++) x[i] = Math.random() * 2 - 1;
  const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2400;
  s.buffer = b; g.gain.setValueAtTime(v, c.currentTime); g.gain.exponentialRampToValueAtTime(.0001, c.currentTime + d);
  s.connect(f).connect(g).connect(OUT()); s.start();
}
function kick(w) { const c = ac(); if (!c) return; const t = c.currentTime + w, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(40, t + .15); g.gain.setValueAtTime(.18, t); g.gain.exponentialRampToValueAtTime(.001, t + .2); o.connect(g).connect(OUT()); o.start(t); o.stop(t + .22); }
function burst(w, d, v, type, fq) { const c = ac(); if (!c) return; const t = c.currentTime + w, n = c.sampleRate * d, b = c.createBuffer(1, n, c.sampleRate), x = b.getChannelData(0); for (let i = 0; i < n; i++) x[i] = Math.random() * 2 - 1;
  const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(); f.type = type; f.frequency.value = fq; s.buffer = b; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); s.connect(f).connect(g).connect(OUT()); s.start(t); }
const snare = w => burst(w, .14, .08, 'bandpass', 1800), hat = w => burst(w, .04, .03, 'highpass', 7000);
/* recorded sound effects (ElevenLabs), with the synth as fallback until they load */
const SFX = { tvOn: 'tvon', tvOff: 'tvoff', detent: 'knob', tshh: 'static', doorOpen: 'deckopen', tape: 'deckin', radio: 'tune', projector: 'power', power: 'power', phone: 'phone' };
const SVOL = { tshh: .35, detent: .9, radio: .45, tape: .7 };
const BUF = {};
function loadS(n) { if (n in BUF) return; BUF[n] = null; const c = ac(); if (!c) { delete BUF[n]; return; }
  fetch('a/sfx/' + n + '.mp3').then(r => r.arrayBuffer()).then(b => new Promise((ok, no) => c.decodeAudioData(b, ok, no))).then(d => BUF[n] = d).catch(() => {}); }
function playS(n, v = .6, loop = false) { const c = ac(), b = BUF[n]; if (!c || !b) return null;
  const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.loop = loop; if (!loop) s.playbackRate.value = .9 + Math.random() * .2; g.gain.value = v * fxVol; s.connect(g); g.connect(OUT()); s.start(); return { s, g }; }
addEventListener('pointerdown', () => { if (soundOn) { [...new Set(Object.values(SFX)), 'projector'].forEach(loadS); ac(); setTimeout(() => { try { tvAudio(); } catch (e) {} }, 60); } }, { once: true, capture: true });
function sfx(k, n = 0) {
  if (!soundOn) return;
  const sm = SFX[k]; if (sm) { if (BUF[sm]) { playS(sm, SVOL[k] || .6); return; } loadS(sm); }
  switch (k) {
    case 'click': tone(1200, .03, 'triangle', .05); break;
    case 'zap': noise(.22, .07); tone(90, .12, 'sawtooth', .03); break;
    case 'clunk': tone(70, .14, 'square', .07); noise(.06, .05); break;
    case 'tick': tone(1500, .015, 'triangle', .025); break;
    case 'detent': for (let i = 0; i < 3; i++) { tone(1900 - i * 200, .012, 'square', .035, i * .05); noise(.02, .04); } tone(90, .08, 'square', .05, .14); break;
    case 'tshh': noise(1, .045); tone(15600, 1, 'sine', .004); break;
    case 'chime': [784, 988, 1175, 1568].forEach((f, i) => tone(f, .14, 'square', .03, i * .07)); break;
    case 'konami': [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, .09, 'square', .035, i * .06)); break;
    case 'switch': tone(2400, .012, 'square', .05); noise(.03, .06); break;
    case 'tvOn': tone(60, .5, 'sine', .08); tone(15000, .35, 'sine', .015); noise(.35, .06); break;
    case 'tvOff': tone(900, .25, 'sine', .04); tone(60, .2, 'sine', .06); break;
    case 'break': noise(.5, .16); for (let i = 0; i < 14; i++) tone(2500 + Math.random() * 5000, .05 + Math.random() * .1, 'triangle', .03, Math.random() * .35); tone(120, .2, 'sawtooth', .06); break;
    case 'tape': tone(180, .05, 'square', .05); tone(140, .05, 'square', .05, .12); break;
    case 'mic': [1046, 1046, 1318].forEach((f, i) => tone(f, .12, 'sine', .05, i * .35)); tone(2600, .6, 'sine', .008, 1.1); break;
    case 'radio': noise(.5, .05); [523, 659, 784, 880, 784, 659, 523, 659, 784].forEach((f, i) => { tone(f, .2, 'triangle', .045, .5 + i * .22); tone(f / 2, .2, 'sine', .03, .5 + i * .22); }); break;
    case 'rewind': for (let i = 0; i < 18; i++) tone(300 + i * 60, .04, 'sawtooth', .015, i * .05); tone(80, .12, 'square', .06, 1); break;
    case 'projector': for (let i = 0; i < 44; i++) { tone(220, .012, 'square', .03, i * .045); } noise(2, .015); break;
    case 'beat': for (let b = 0; b < 8; b++) { const t = b * .3; kick(t); if (b % 2) { snare(t); } hat(t + .15); } [392, 466, 523, 466].forEach((f, i) => tone(f, .25, 'triangle', .03, i * .6)); break;
    case 'doorOpen': tone(320, .05, 'square', .04); noise(.12, .05); tone(180, .08, 'triangle', .04, .05); break;
    case 'eject': tone(260, .04, 'square', .06); noise(.2, .06); tone(520, .06, 'triangle', .03, .08); break;
    case 'paper': noise(.18, .05); break;
    case 'shutter': noise(.05, .1); tone(1800, .03, 'square', .03, .05); for (let i = 0; i < 10; i++) tone(500, .02, 'sawtooth', .02, .12 + i * .04); break;
    case 'boot': [220, 330, 440, 660].forEach((f, i) => tone(f, .1, 'sine', .04, i * .08)); break;
  }
}
const tSound = $('#tSound');
tSound.classList.toggle('on', soundOn);
tSound.addEventListener('click', () => { soundOn = !soundOn; if (!soundOn) { radStop(); tvAudioStop(); tvVid.muted = true; } else setTimeout(() => tvAudio(), 50); ls.set('sound', soundOn); tSound.classList.toggle('on', soundOn); if (soundOn) { ac(); sfx('chime'); } });

/* ================= toast + secrets ================= */
const toastEl = $('#toast'); let toastT;
function toast(msg) { toastEl.textContent = msg; toastEl.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('show'), 2600); }
const SECRETS = {
  konami: ['رمز كونامي: وضع VHS', 'Konami code: VHS mode'],
  test: ['القناة صفر: إشارة الاختبار', 'Channel zero: the test card'],
  fm: ['محطة 107.7 السرية', 'The hidden 107.7 station'],
  logo: ['دار الكوكب دورتين', 'The planet did a double spin'],
  word: ['كتبتَ planet', 'You typed planet'],
  saver: ['شاشة التوقف', 'The screensaver'],
  drag: ['سحبتَ الشريط بيدك', 'Dragged a tape by hand'],
  phone: ['الهاتف الذكي على المكتب', 'The AI phone on the desk'],
  bulb: ['كسرتَ المصباح', 'You broke the bulb'],
  reels: ['شاهدتَ ثلاث بكرات في السينما', 'Watched three reels in the cinema'],
  mixtape: ['سجّلتَ شريطك الخاص', 'Recorded your own tape'],
};
const KEYS = Object.keys(SECRETS);
let got = new Set(ls.get('secrets', []).filter(k => KEYS.includes(k)));
function secret(k) {
  if (got.has(k)) return; got.add(k); ls.set('secrets', [...got]); paintSecrets(); sfx('chime');
  toast('★ ' + T('سرٌّ مكتشَف', 'SECRET FOUND') + ' · ' + got.size + '/' + KEYS.length + ' · ' + SECRETS[k][lang === 'ar' ? 0 : 1]);
}
function paintSecrets() {
  $('#fSec').textContent = got.size; $('#fTot').textContent = KEYS.length;
  $('#fDots').innerHTML = KEYS.map((k, i) => `<i class="${i < got.size ? 'on' : ''}"></i>`).join('');
  const found = [...got].map(k => SECRETS[k][lang === 'ar' ? 0 : 1]);
  $('#fTip').innerHTML = `<em>${T('اكتشفت', 'FOUND')}</em>${found.length ? found.join(' · ') : T('لا شيء بعد. استكشف الموقع!', 'Nothing yet. Poke around!')}<em>${T('ما زال مخفيًا', 'STILL HIDDEN')}</em>${KEYS.length - found.length ? Array(KEYS.length - found.length).fill('???').join(' · ') : T('وجدتها كلها. أحسنت.', 'You found them all. Respect.')}`;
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
    if (li < lines.length) { log.textContent = lines[li++]; }
    pct = Math.min(100, Math.round(li / lines.length * 100)); bar.style.width = pct + '%'; $$('#bootSig i').forEach((b, k) => b.classList.toggle('on', pct >= (k + 1) * 20));
    if (li < lines.length) setTimeout(step, 180 + Math.random() * 160); else setTimeout(endBoot, 450);
  };
  setTimeout(step, 1100);
  boot.addEventListener('click', () => { ac(); sfx('power'); endBoot(); });
  setTimeout(endBoot, 6000);
}

/* ================= hero: a living desk ================= */
const hero = $('#hero'), stage = $('#stage'), dark = $('#dark'), glow = $('#glow'), objs = $('#objs');
const LAYOUT = {
  d: { img: 'a/studio.webp', sk: 'a/studio-sk.webp', W: 2400, H: 1340, pre: 's-', studio: 1,
    o: { mic: [456, 566, 776, 870], tv: [28, 744, 568, 1140], mixer: [380, 890, 1800, 1280], deck: [1656, 696, 2068, 1076], tapes: [1500, 984, 1684, 1104],
      vhs: [1716, 1072, 2004, 1176], reel: [1936, 904, 2112, 1100], radio: [2092, 910, 2396, 1164], phone: [2020, 1130, 2212, 1208], onair: [1872, 76, 2212, 208] },
    screen: [[5.7, 59.6], [18.7, 59.6], [18.5, 78.8], [5.9, 78.8]], prog: [34.8, 20.9, 65.2, 54.7] },
  m: { img: 'a/studio-m.webp', sk: 'a/studio-sk-m.webp', W: 840, H: 1505, pre: 'sm-', studio: 1,
    o: { mic: [252, 833, 406, 1071], tv: [0, 952, 260, 1159], mixer: [0, 1155, 616, 1456], deck: [538, 946, 840, 1232], tapes: [459, 1229, 595, 1323],
      vhs: [582, 1291, 787, 1375], reel: [731, 1131, 840, 1267], radio: [767, 1176, 840, 1327], phone: [725, 1355, 840, 1418], onair: [259, 63, 581, 171] },
    screen: [[0, 66.2], [19.7, 66.2], [20.3, 76.4], [0, 76.5]], prog: [10, 27.4, 90, 54.7] }
};
const OBJ_TXT = {
  tv: ['التلفاز', 'إعلانات تُشاهَد. انقر لتغيير القناة.', 'Ads people watch. Click to change channel.', '#onair', 'افتح البث', 'Open the broadcast', 'TV'],
  tapes: ['الأشرطة', 'محتوى يُسمَع ويُعاد. اختر شريطك.', 'Content on repeat. Pick your tape.', '#tapes', 'مكتبة الأشرطة', 'Tape library', 'Tapes'],
  mic: ['الميكروفون', 'صوت علامتك التجارية على الهواء.', 'Your brand voice, live on air.', '#fm', 'استمع إلى بلانيت FM', 'Tune into Planet FM', 'Mic'],
  radio: ['الراديو', 'نلتقط إشارة السوق قبل الجميع.', 'We catch the market signal first.', '#fm', 'اضبط الموجة', 'Tune in', 'Radio'],
  vhs: ['شريط الفيديو', 'أرشيف من أعمالنا المرئية. وضع VHS', 'An archive of our films. VHS mode', '#wall', 'غرفة التحكم', 'Control room', 'VHS'],
  reel: ['بكرة الفيلم', 'إنتاج سينمائي بالذكاء الاصطناعي.', 'Cinema-grade AI production.', '#cinema', 'شغّل جهاز العرض', 'Run the projector', 'Reel'],
  walkman: ['الووكمان', 'إيقاع علامتك في أذن جمهورك.', 'Your brand rhythm in their ears.', '#tapes', 'الأشرطة', 'Tapes', 'Walkman'],
  phone: ['الهاتف الذكي', 'مساعد بلانيت الذكي جاهز لأسئلتك.', 'Planet AI assistant is ready.', '', '', '', 'Phone'],
  notes: ['الملاحظات', '', '', '#contact', 'اكتب لنا', 'Write to us', 'Notes'],
  pantone: ['دليل الألوان', 'ألوان الهوية تغيّر ضوء المكتب.', 'Brand colours tint the desk light.', '', '', '', 'Pantone'],
  pol: ['الصور الفورية', 'تصوير وحملات. انقر لتظهر صورة جديدة.', 'Shoots & campaigns. Click for a fresh print.', '#wall', 'كل الأعمال', 'All the work', 'Polaroids'],
  mixer: ['طاولة الميكسر', 'نوزّع رسالتك على كل قناة بالمقدار الصحيح.', 'We mix your message across every channel.', '#fm', 'اضبط الموجة', 'Tune in', 'Mixer'],
  deck: ['مسجّل البكرات', 'كل حملة تُسجَّل وتُقاس قبل أن تُذاع.', 'Every campaign is recorded and measured before it airs.', '#tapes', 'مكتبة الأشرطة', 'Tape library', 'Tape deck'],
  onair: ['لافتة على الهواء', 'انقر لإطفاء أضواء الاستوديو وإضاءتها.', 'Click to switch the studio lights.', '', '', '', 'On air sign'],
  lamp: ['المصباح', 'انقر للإطفاء والإضاءة، واسحبه لتحريك الضوء.', 'Click to switch, drag to move the light.', '', '', '', 'Lamp']
};
const ERA_LAY = {"50s":{"d":{"o":{"tv":[24,745,570,1138],"mic":[658,750,800,883],"mixer":[438,875,1767,1340],"gramo":[1654,692,1978,1109,"deck"],"records":[1433,988,1708,1114,"tapes"],"paper":[1757,1126,2118,1234,"vhs"],"reel":[1941,911,2114,1102],"radio":[2090,881,2391,1167],"phone":[2077,1062,2317,1213],"onair":[1872,76,2212,208]},"screen":[[5.2,60.3],[18.75,60.3],[18.75,79],[5.2,79]]},"m":{"o":{"tv":[0,964,261,1198],"mic":[270,980,400,1090],"mixer":[0,1171,632,1501],"records":[439,1243,618,1335,"tapes"],"gramo":[679,812,840,1029,"deck"],"radio":[594,1073,784,1284],"phone":[717,1213,840,1339],"paper":[608,1323,839,1429,"vhs"],"onair":[259,63,581,171]},"screen":[[0,67.8],[19,67.8],[19,77.1],[0,77.1]]}},"70s":{"d":{"o":{"tv":[24,745,573,1145],"mic":[617,750,767,875],"mixer":[437,888,1844,1340],"reels":[1661,700,2069,1078,"deck"],"cassettes":[1506,994,1683,1112,"tapes"],"films":[1740,1035,2008,1181,"vhs"],"reel":[1946,912,2114,1104],"radio":[2097,917,2399,1167],"phone":[1994,1072,2323,1218],"onair":[1872,76,2212,208]},"screen":[[5.9,60.3],[20.1,60.3],[20.1,80.2],[5.9,80.2]]},"m":{"o":{"tv":[0,965,259,1172],"mic":[260,970,400,1090],"reels":[538,959,840,1230,"deck"],"mixer":[0,1168,633,1505],"cassettes":[463,1242,598,1340,"tapes"],"films":[587,1309,793,1390,"vhs"],"reel":[712,1228,840,1356],"phone":[739,1375,840,1435],"onair":[259,63,581,171]},"screen":[[1.2,66.4],[20.2,66.4],[20.2,77.1],[1.2,77.1]]}},"80s":{"d":{"o":{"tv":[35,748,570,1171],"mic":[625,750,775,875],"mixer":[595,894,1804,1340],"cassettes":[1515,995,1695,1115,"tapes"],"boombox":[1671,696,2243,1094,"radio"],"camcorder":[1866,993,2227,1152,"reel"],"vhs":[1751,1102,2041,1206],"brick":[2264,831,2363,1211,"phone"],"onair":[1872,76,2212,208]},"screen":[[5.5,60.3],[18.75,60.3],[18.75,74.6],[5.5,74.6]]},"m":{"o":{"tv":[0,963,260,1200],"mic":[270,980,400,1090],"boombox":[538,937,835,1234,"radio"],"mixer":[0,1164,632,1505],"cassettes":[461,1242,598,1339,"tapes"],"vhs":[587,1307,791,1391],"walkman":[604,1176,758,1298,"deck"],"brick":[776,1126,837,1331,"phone"],"camcorder":[735,695,840,862,"reel"],"onair":[259,63,581,171]},"screen":[[0,67.8],[26.2,67.8],[26.2,76.4],[0,76.4]]}},"2000s":{"d":{"o":{"tv":[21,747,544,1151],"mic":[573,781,778,1136],"pc":[763,841,1501,1214,"mixer"],"cds":[1500,988,1695,1109,"tapes"],"dvd":[1663,896,1971,1078,"deck"],"dvdcase":[1726,1079,2026,1180,"vhs"],"radio":[2020,866,2289,1031],"digicam":[1980,1007,2132,1114,"reel"],"flip":[2197,931,2355,1209,"phone"],"onair":[1872,76,2212,208]},"screen":[[6.6,59.7],[19.8,59.7],[19.8,79],[6.6,79]]},"m":{"o":{"tv":[0,896,266,1165],"mic":[270,960,400,1080],"cds":[463,1050,614,1154,"tapes"],"dvd":[626,1038,831,1163,"deck"],"pc":[0,1177,615,1505,"mixer"],"digicam":[636,1213,759,1304,"reel"],"flip":[773,1159,836,1332,"phone"],"dvdcase":[584,1293,789,1376,"vhs"],"onair":[259,63,581,171]},"screen":[[2.4,61.8],[26.2,61.8],[26.2,72.4],[2.4,72.4]]}},"now":{"d":{"o":{"tv":[17,704,576,1157],"mic":[600,742,767,875],"iface":[630,1024,933,1169,"deck"],"laptop":[997,830,1403,1213,"mixer"],"buds":[1483,1027,1595,1113,"tapes"],"tablet":[1625,1086,2023,1201,"vhs"],"cam":[2000,988,2174,1126,"reel"],"speaker":[2234,937,2364,1159,"radio"],"phone":[2027,1141,2201,1211],"ring":[1894,367,2280,1117,"onair"],"onair":[1872,76,2212,208]},"screen":[[1.75,55.4],[23.6,52.8],[23.25,77.1],[2.1,83.4]]},"m":{"o":{"tv":[0,958,255,1267],"mic":[270,980,400,1090],"buds":[449,1022,511,1091,"tapes"],"cam":[578,1031,688,1125,"reel"],"ring":[703,956,839,1211,"onair"],"speaker":[596,1166,670,1306,"radio"],"laptop":[275,1146,565,1405,"mixer"],"iface":[94,1287,258,1381,"deck"],"tablet":[688,1185,837,1320,"vhs"],"phone":[597,1326,832,1415],"onair":[259,63,581,171]},"screen":[[1.2,65.1],[28.6,65.1],[28.6,81.1],[1.2,81.1]]}},"future":{"d":{"o":{"tv":[47,750,547,1140],"mic":[658,742,783,867],"mixer":[595,985,1808,1340],"crystals":[1503,993,1644,1107,"tapes"],"holo":[1665,701,2069,1080,"deck"],"glasses":[1772,1083,2030,1180,"vhs"],"reel":[1947,912,2138,1103],"orb":[2148,937,2346,1134,"radio"],"phone":[2027,1140,2211,1207],"onair":[1872,76,2212,208]},"screen":[[2.1,57.8],[22.6,57.8],[22.6,82.1],[2.1,82.1]]},"m":{"o":{"tv":[12,966,250,1197],"mic":[280,960,400,1090],"holo":[583,939,820,1200,"deck"],"mixer":[148,1165,632,1505],"glasses":[13,1286,193,1375,"vhs"],"crystals":[602,1238,707,1357,"tapes"],"drone":[695,1216,832,1282,"reel"],"phone":[685,1349,837,1428],"onair":[259,63,581,171]},"screen":[[1.2,64.5],[28.6,64.5],[28.6,77.7],[1.2,77.7]]}}};
const MXP = {"50s":{"d":{"k":"key","f":[[63.13,93.548,1.58,6.452,0.0,17.213,30.0],[65.764,93.548,1.806,6.452,18.852,19.672,30.0],[68.774,93.548,1.881,6.452,40.164,20.492,30.0]],"s":[89.014,72.043,3.311,21.505,62.295,36.066,100.0]},"m":{"k":"key","f":[[49.209,71.818,2.69,6.667,0.0,19.54,61.111],[53.639,71.818,2.848,6.97,21.839,20.69,63.889],[58.544,72.121,2.69,6.364,44.828,19.54,58.333]],"s":[83.703,61.818,4.272,10.909,66.667,31.034,100.0]}},"70s":{"d":{"k":"fader","f":[[58.564,66.15,1.706,5.752,0.0,19.355,72.222],[61.62,66.15,1.706,5.752,20.968,19.355,72.222],[64.748,66.15,1.706,5.752,41.935,19.355,72.222]],"s":[85.501,59.292,3.127,7.965,62.903,35.484,100.0]},"m":{"k":"fader","f":[[51.185,71.81,3.16,6.231,0.0,21.053,47.727],[56.24,71.81,3.318,6.231,23.158,22.105,47.727],[61.769,71.81,3.002,6.231,47.368,20.0,47.727]],"s":[83.886,62.315,4.265,13.056,69.474,28.421,100.0]}},"80s":{"d":{"k":"fader","f":[[60.877,74.888,1.489,5.381,0.0,18.367,63.158],[63.854,74.888,1.572,5.605,20.408,19.388,65.789],[66.998,74.888,1.572,5.381,41.837,19.388,63.158]],"s":[88.337,67.713,2.812,8.52,63.265,34.694,100.0]},"m":{"k":"fader","f":[[51.424,71.554,2.69,5.279,0.0,20.238,47.368],[56.804,71.554,2.69,5.279,22.619,20.238,47.368],[62.025,71.848,2.69,5.572,45.238,20.238,50.0]],"s":[84.019,63.05,3.956,11.144,67.857,29.762,100.0]}},"future":{"d":{"k":"fader","f":[[55.647,77.183,1.731,7.042,0.0,17.949,62.5],[58.945,77.183,1.731,7.042,19.658,17.949,62.5],[62.325,77.183,1.731,7.042,39.316,17.949,62.5]],"s":[85.573,63.662,3.792,11.268,58.974,39.316,100.0]},"m":{"k":"fader","f":[[36.777,71.176,4.339,6.471,0.0,24.138,52.381],[43.595,71.176,3.306,6.471,26.437,18.391,52.381],[50.62,71.176,3.306,6.471,47.126,18.391,52.381]],"s":[79.132,62.353,5.372,12.353,67.816,29.885,100.0]}}}; /* moving parts of each mixer: [x,y,w,h in % of the mixer, sprite x, w, h in % of the sprite] */
const DOOR = {"80s":{"d":{"boombox":[36,44,26,29,"b"],"camcorder":[46,25,44,55,"t"]},"m":{"boombox":[41,44,30,23,"b"],"camcorder":[30,45,66,42,"t"]}},"now":{"d":{"cam":[84,30,14,40,"r"]},"m":{"cam":[86,30,12,40,"r"]}},"2000s":{"d":{"digicam":[88,15,11,60,"r"]},"m":{"digicam":[88,20,11,55,"r"]}}}; /* the door of a device: [x,y,w,h in % of its picture, hinge side] */
const TVSCR = {"50s":{"d":[21.4,16.5,78.4,83.0],"m":[0.0,26.1,67.0,97.0]},"70s":{"d":[22.4,15.5,78.7,79.0],"m":[0.4,29.0,64.5,99.5]},"80s":{"d":[18.3,14.9,77.9,77.5],"m":[0.0,21.9,65.8,89.0]},"2000s":{"d":[27.0,12.6,87.4,77.7],"m":[10.5,15.2,83.8,79.6]},"now":{"d":[2.0,1.8,99.1,91.8],"m":[0.0,1.0,97.6,98.4]},"future":{"d":[3.6,2.8,97.0,86.4],"m":[0.0,0.0,99.6,88.7]}}; /* bbox of each TV's glass in % of the TV picture */
const ERA_TXT = {"50s":{"tv":["تلفاز الخمسينات","1950s TV","أول إعلان مرئي في البيت. انقر لتغيير القناة.","The first ads in the living room. Click to change channel."],"mic":["ميكروفون الإذاعة","Radio mic","صوت المذيع كان أقوى وسيلة تسويق. انقر لتتحدث مع نجم.","The announcer voice sold everything. Click to talk to Najm."],"mixer":["لوحة البث","Broadcast desk","من هنا تُوزَّع الرسالة على الأثير.","Where the message went out on air."],"gramo":["الجرامافون","Gramophone","الإعلان الغنائي يبدأ من أسطوانة.","The jingle started on a record."],"records":["الأسطوانات","Records","أغاني الإعلانات التي حفظها الناس.","Jingles people knew by heart."],"paper":["الجريدة","Newspaper","إعلان الصفحة الكاملة كان ذروة الحملة.","A full-page ad was the big campaign."],"reel":["بكرة الفيلم","Film reel","إعلانات السينما قبل الفيلم.","Cinema ads before the feature."],"radio":["الراديو الخشبي","Valve radio","العائلة كلها تسمع البرنامج المموَّل.","The whole family heard the sponsored show."],"phone":["الهاتف الدوّار","Rotary phone","الحجز كان مكالمة عبر عاملة الهاتف.","Bookings went through the operator."],"onair":["لافتة على الهواء","On air sign","انقر لإطفاء أضواء الاستوديو وإضاءتها.","Click to switch the studio lights."]},"70s":{"tv":["التلفاز الملوّن","Colour TV","الإعلان صار بالألوان. انقر لتغيير القناة.","Ads went colour. Click to change channel."],"mic":["ميكروفون الاستوديو","Studio mic","برامج الحوار والإعلانات المسموعة.","Talk shows and radio spots."],"mixer":["طاولة الميكسر","Mixing desk","نوزّع رسالتك على كل قناة بالمقدار الصحيح.","We mix your message across every channel."],"reels":["مسجّل البكرات","Reel-to-reel","كل إعلان يُسجَّل ويُقصّ بالمقص.","Every spot was recorded and cut by hand."],"cassettes":["الكاسيت","Cassettes","الإعلان صار يُنسخ ويُوزَّع باليد.","Spots copied and handed around."],"films":["أفلام 8 ملم","8mm films","أول فيديو للشركات والمناسبات.","The first company films."],"reel":["بكرة الفيلم","Film reel","إنتاج سينمائي للحملات الكبرى.","Cinema production for big campaigns."],"radio":["راديو الترانزستور","Transistor radio","الإذاعة في الجيب وفي السيارة.","Radio in your pocket and your car."],"phone":["هاتف الأزرار","Push-button phone","خط ساخن للطلبات والحجوزات.","A hotline for orders and bookings."],"onair":["لافتة على الهواء","On air sign","انقر لإطفاء أضواء الاستوديو وإضاءتها.","Click to switch the studio lights."]},"80s":{"tv":["التلفاز والفيديو","TV and VCR","عصر الإعلان التلفزيوني الذهبي. انقر لتغيير القناة.","The golden age of TV ads. Click to change channel."],"mic":["ميكروفون الاستوديو","Studio mic","صوت علامتك في كل إذاعة.","Your brand voice on every station."],"mixer":["طاولة الميكسر","Mixing desk","نوزّع رسالتك على كل قناة بالمقدار الصحيح.","We mix your message across every channel."],"cassettes":["الكاسيت","Cassettes","أشرطة الإعلانات والأغاني.","Tapes of jingles and hits."],"boombox":["المسجّل الكبير","Boombox","الإعلان يمشي في الشارع.","Ads took to the street."],"camcorder":["كاميرا الفيديو","Camcorder","كل شركة صار لها فيلمها.","Every company got its own film."],"vhs":["شريط VHS","VHS tape","أرشيف أعمالنا المرئية. وضع VHS","An archive of our films. VHS mode"],"brick":["الهاتف المحمول الأول","Brick phone","أول هاتف يخرج من المكتب.","The first phone that left the office."],"walkman":["الووكمان","Walkman","الإيقاع في أذن جمهورك.","The beat in their ears."],"onair":["لافتة على الهواء","On air sign","انقر لإطفاء أضواء الاستوديو وإضاءتها.","Click to switch the studio lights."]},"2000s":{"tv":["شاشة الكمبيوتر","CRT monitor","أول موقع للشركة وأول بريد إلكتروني. انقر لتغيير القناة.","The first company website and email. Click to change channel."],"mic":["ميكروفون المكتب","Desk mic","البث يبدأ على الإنترنت.","Broadcasting moves online."],"pc":["الكمبيوتر المكتبي","Desktop PC","التصميم والمونتاج صارا رقميين.","Design and editing went digital."],"cds":["الأقراص المدمجة","CDs","الكتالوج والعرض التقديمي على قرص.","Catalogues and decks on a disc."],"dvd":["مشغّل DVD","DVD player","فيلم الشركة على قرص لامع.","The company film on a shiny disc."],"dvdcase":["علبة DVD","DVD case","أرشيف أعمالنا المرئية. وضع VHS","An archive of our films. VHS mode"],"radio":["الراديو","Radio","إذاعات FM تملأ المدينة.","FM stations everywhere."],"digicam":["الكاميرا الرقمية","Digital camera","صور المنتجات بلا أفلام.","Product shots without film."],"flip":["الهاتف القلّاب","Flip phone","أول رسائل SMS التسويقية.","The first marketing text messages."],"onair":["لافتة على الهواء","On air sign","انقر لإطفاء أضواء الاستوديو وإضاءتها.","Click to switch the studio lights."]},"now":{"tv":["شاشة المحتوى","Content monitor","الإعلانات القصيرة والريلز. انقر لتغيير القناة.","Short ads and reels. Click to change channel."],"mic":["ميكروفون البودكاست","Podcast mic","صوت علامتك في البودكاست. انقر لتتحدث مع نجم.","Your brand on podcasts. Click to talk to Najm."],"iface":["واجهة الصوت","Audio interface","تسجيل نظيف لكل إعلان.","Clean recording for every spot."],"laptop":["اللابتوب","Laptop","المونتاج والحملات والتقارير في جهاز واحد.","Editing, campaigns and reports in one machine."],"buds":["السماعات اللاسلكية","Wireless earbuds","الجمهور يسمع في كل مكان.","Your audience listens everywhere."],"tablet":["الجهاز اللوحي","Tablet","لوحة النتائج والتحليلات. وضع VHS","Results dashboard. VHS mode"],"cam":["الكاميرا","Camera","تصوير المحتوى والمنتجات.","Content and product shoots."],"speaker":["السماعة الذكية","Smart speaker","الإعلان المسموع في البيت.","Audio ads at home."],"phone":["الهاتف الذكي","Smartphone","مساعد بلانيت الذكي جاهز لأسئلتك.","Planet AI assistant is ready."],"ring":["الإضاءة الدائرية","Ring light","انقر لإطفاء الإضاءة وتشغيلها.","Click to switch the light."],"onair":["لافتة على الهواء","On air sign","انقر لإطفاء أضواء الاستوديو وإضاءتها.","Click to switch the studio lights."]},"future":{"tv":["الشاشة الهولوغرامية","Holo panel","إعلانات ثلاثية الأبعاد في الهواء. انقر لتغيير القناة.","3D ads in mid-air. Click to change channel."],"mic":["كرة الصوت","Voice orb","تحدّث مع نجم مباشرة.","Talk to Najm directly."],"mixer":["منصة البث","Broadcast deck","حملة واحدة تتكيّف مع كل شاشة.","One campaign that adapts to every screen."],"crystals":["بلورات البيانات","Data crystals","أرشيف الحملات في بلورة.","Campaign archives in a crystal."],"holo":["جهاز الهولوغرام","Hologram projector","منتجك يظهر أمام العميل.","Your product appears in front of the client."],"glasses":["نظارة الواقع المعزز","AR glasses","الإعلان داخل نظارة العميل. وضع VHS","Ads inside their glasses. VHS mode"],"reel":["البكرة","Reel","إنتاج سينمائي بالذكاء الاصطناعي.","Cinema-grade AI production."],"orb":["مساعد الذكاء الاصطناعي","AI orb","يلتقط إشارة السوق قبل الجميع.","Catches the market signal first."],"phone":["الهاتف الزجاجي","Glass phone","مساعد بلانيت الذكي جاهز لأسئلتك.","Planet AI assistant is ready."],"drone":["طائرة التصوير","Drone","لقطات جوية لكل حملة.","Aerial shots for every campaign."],"onair":["لافتة على الهواء","On air sign","انقر لإطفاء أضواء الاستوديو وإضاءتها.","Click to switch the studio lights."]}};
const NOTES_AR = ['فكرة جيدة + تنفيذ متقن = نتيجة', 'الجمهور أولًا، ثم التصميم', 'قِس كل شيء. حسّن كل أسبوع', 'هوية واحدة على كل الشاشات', 'الذكاء الاصطناعي يسرّع، والإنسان يقرر'];
const NOTES_EN = ['Good idea + sharp craft = results', 'Audience first, then design', 'Measure everything. Improve weekly', 'One identity on every screen', 'AI speeds it up, people decide'];
const POL_IMGS = ['m02', 'm03', 'm05', 'm08', 'm09', 'm13', 'm17', 'm21', 'm04', 'm12'];
const LIGHTS = [['255,196,120', 'warm'], ['146,197,180', 'mint'], ['150,170,255', 'cool'], ['255,140,170', 'rose']];
let L = null, lay = null, lampOn = true, lampBroken = false, lightIdx = 0, lampPos = null, beam = null;

function stageFit() {
  const r = hero.getBoundingClientRect(), ar = L.W / L.H;
  let w = r.width, h = w / ar; if (h < r.height) { h = r.height; w = h * ar; }
  stage.style.width = w + 'px'; stage.style.height = h + 'px';
  stage.style.left = (r.width - w) / 2 + 'px'; stage.style.top = (r.height - h) / 2 + 'px';
  if (L.prog) { const ox = (r.width - w) / 2, oy = (r.height - h) / 2, [a, b2, c, d2] = L.prog;
    hero.style.setProperty('--pcx', ox + w * (a + c) / 200 + 'px'); hero.style.setProperty('--pcy', oy + h * (b2 + d2) / 200 + 'px'); hero.style.setProperty('--pw', w * (c - a) / 100 + 'px'); hero.style.setProperty('--ph', h * (d2 - b2) / 100 + 'px'); }
  paintLight();
}
let deskKey = '';
const eraCur = () => root.dataset.era || ls.get('era', 'now');
function buildDesk() {
  const want = innerWidth / innerHeight < .9 ? 'm' : 'd', era = eraCur(), key = want + era; if (key === deskKey) { stageFit(); return; }
  deskKey = key; lay = want; L = LAYOUT[lay]; tvOn = false; tvCh = 0;
  const EL = ERA_LAY[era] && ERA_LAY[era][lay];
  if (EL) L = Object.assign({}, L, { img: `a/era/${era}/${lay}.webp?v=44`, sk: `a/era/${era}/${lay}-sk.webp?v=44`, o: EL.o, screen: EL.screen, era });
  hero.dataset.scene = EL ? era : '';
  $('#deskBase').src = L.img; $('#deskSk').src = L.sk;
  objs.innerHTML = ''; $$('.tvscreen', stage).forEach(e => e.remove()); $('#progmon') && $('#progmon').remove(); $('#sparks').innerHTML = '';
  for (const [n, [x0, y0, x1, y1, act]] of Object.entries(L.o)) {
    const k = act || n, b = document.createElement('button'), et = L.era && ERA_TXT[L.era][n];
    b.className = 'obj o-' + k + (n !== k ? ' o-' + n : ''); b.dataset.k = k; b.dataset.n = n; b.setAttribute('aria-label', et ? et[1] : OBJ_TXT[k][6]);
    b.style.cssText = `left:${x0 / L.W * 100}%;top:${y0 / L.H * 100}%;width:${(x1 - x0) / L.W * 100}%;height:${(y1 - y0) / L.H * 100}%`;
    b.innerHTML = `<img src="${L.era ? `a/era/${L.era}/${lay}-${n}.webp?v=44` : `a/obj/${L.pre}${k}.webp`}" alt="" draggable="false">`;
    objs.appendChild(b);
  }
  /* TV screen: lives inside the TV itself and is cut by the real shape of its glass (a mask made from the TV picture) */
  const sc = document.createElement('div'); sc.className = 'tvscreen'; sc.id = 'heroTv';
  const tvO = $('.o-tv', objs), TB = L.era && TVSCR[L.era] && TVSCR[L.era][lay];
  if (tvO && TB) { const mk = `url(a/era/${L.era}/${lay}-tvmask.png?v=44)`; sc.classList.add('in-tv'); sc.style.webkitMaskImage = sc.style.maskImage = mk;
    sc.innerHTML = `<div class="tvin" style="left:${TB[0]}%;top:${TB[1]}%;width:${TB[2] - TB[0]}%;height:${TB[3] - TB[1]}%"><video muted playsinline loop preload="none"></video><canvas></canvas><b class="osd"></b></div><i class="tvglass"></i>`;
    tvO.appendChild(sc); }
  else { sc.style.clipPath = 'polygon(' + L.screen.map(p => p[0] + '% ' + p[1] + '%').join(',') + ')';
    const xs = L.screen.map(p => p[0]), ys = L.screen.map(p => p[1]);
    sc.innerHTML = `<div class="tvin" style="left:${Math.min(...xs)}%;top:${Math.min(...ys)}%;width:${Math.max(...xs) - Math.min(...xs)}%;height:${Math.max(...ys) - Math.min(...ys)}%"><video muted playsinline loop preload="none"></video><canvas></canvas><b class="osd"></b></div>`;
    stage.insertBefore(sc, $('#sparks')); }
  if (L.prog) { const [px0, py0, px1, py1] = L.prog, pm = document.createElement('div'); pm.className = 'progmon'; pm.id = 'progmon';
    pm.style.cssText = `left:${px0}%;top:${py0}%;width:${px1 - px0}%;height:${py1 - py0}%`; pm.innerHTML = '<video muted playsinline loop preload="none"></video><i></i>';
    stage.insertBefore(pm, objs); }
  if (L.studio) { lampPos = null; hero.classList.add('studio'); wireObjs(); stageFit(); return; }
  /* the lamp */
  const lp = document.createElement('button'); lp.className = 'obj o-lamp'; lp.dataset.k = 'lamp'; lp.setAttribute('aria-label', 'Lamp');
  lp.innerHTML = '<img src="a/obj/lamp.webp" alt="" draggable="false"><i class="bulb"></i>';
  lp.style.cssText = `left:${L.lamp[0]}%;top:${L.lamp[1]}%;width:${L.lamp[2]}%`;
  objs.appendChild(lp);
  lampPos = { x: L.lamp[0] / 100, y: L.lamp[1] / 100 };
  wireObjs(); stageFit();
}
/* light: a pool of light thrown by the lamp shade */
function paintLight() {
  if (!L) return;
  if (L.studio) { dark.style.webkitMaskImage = dark.style.maskImage = 'none'; glow.style.opacity = 0; dark.style.opacity = lampOn ? 0 : .78;
    hero.classList.toggle('lights-off', !lampOn); $$('.o-onair').forEach(s => s.classList.toggle('lit', lampOn)); return; }
  const lp = $('.o-lamp'); if (!lp) return;
  const sw = stage.offsetWidth, sh = stage.offsetHeight;
  const lw = lp.offsetWidth, lh = lp.offsetHeight;
  const sx = lampPos.x * sw + lw * .78, sy = lampPos.y * sh + lh * .58; /* shade mouth */
  const px = sx + L.beam[0] * sw, py = sy + L.beam[1] * sh;
  beam = { px, py };
  const R = Math.max(sw, sh) * (lay === 'm' ? .5 : .36), c = LIGHTS[lightIdx][0];
  if (lampOn && !lampBroken) {
    const m = `radial-gradient(ellipse ${R}px ${R * .82}px at ${px}px ${py}px, transparent 0, transparent 18%, rgba(0,0,0,.6) 55%, #000 90%)`;
    dark.style.webkitMaskImage = dark.style.maskImage = m;
    dark.style.opacity = .82;
    glow.style.background = `radial-gradient(ellipse ${R * .9}px ${R * .7}px at ${px}px ${py}px, rgba(${c},.34), rgba(${c},.1) 50%, transparent 72%), radial-gradient(circle ${lw * .22}px at ${sx}px ${sy}px, rgba(${c},.85), transparent)`;
    glow.style.opacity = 1;
  } else {
    dark.style.webkitMaskImage = dark.style.maskImage = 'none'; dark.style.opacity = .88; glow.style.opacity = 0;
  }
  hero.classList.toggle('lights-off', !lampOn || lampBroken);
}
/* bubble next to an object */
const bub = $('#bubble'); let bubT;
function bubble(el, title, text, href, label) {
  const r = el.getBoundingClientRect(), hr = hero.getBoundingClientRect();
  bub.querySelector('b').textContent = title; bub.querySelector('span').textContent = text || '';
  const a = bub.querySelector('a'); a.hidden = !href; if (href) { a.href = href; a.textContent = label + (lang === 'ar' ? ' ←' : ' →'); }
  bub.hidden = false; bub.classList.remove('in'); void bub.offsetWidth; bub.classList.add('in');
  const bw = bub.offsetWidth, bh = bub.offsetHeight;
  let x = r.left - hr.left + r.width / 2 - bw / 2, y = r.bottom - hr.top + 10;
  if (y + bh > hr.height - 70) y = r.top - hr.top - bh - 10;
  x = Math.max(12, Math.min(hr.width - bw - 12, x)); y = Math.max(76, Math.min(hr.height - bh - 12, y));
  bub.style.left = x + 'px'; bub.style.top = y + 'px';
  clearTimeout(bubT); bubT = setTimeout(() => bub.hidden = true, 4200);
}
function info(el, k, extra) { const t = OBJ_TXT[k], et = L && L.era && el.dataset.n && ERA_TXT[L.era][el.dataset.n];
  if (et) bubble(el, T(et[0], et[1]), extra || T(et[2], et[3]), t[3], T(t[4], t[5])); else bubble(el, T(t[0], t[6]), extra || T(t[1], t[2]), t[3], T(t[4], t[5])); }
function anim(el, cls, ms) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); setTimeout(() => el.classList.remove(cls), ms); }
function fxBox(el) { const f = document.createElement('div'); f.className = 'fxbox'; f.style.cssText = `left:${el.style.left};top:${el.style.top};width:${el.style.width};height:${el.offsetHeight / stage.offsetHeight * 100}%`; $('#sparks').appendChild(f); return f; }
function rings(el, color) { return; /* no circles on tap: the device itself answers */
  el = fxBox(el); setTimeout(() => el.remove(), 1500);
  const r = document.createElement('i'); r.className = 'ring'; if (color) r.style.borderColor = color; el.appendChild(r);
  setTimeout(() => r.remove(), 1400);
}
/* TV */
let tvOn = false, tvCh = 0, tvNoiseRAF = 0;
const TV_CH = ['a/v/ai0.mp4', 'a/v/ai1.mp4', 'a/v/ai2.mp4', 'a/v/ai3.mp4', 'a/v/w02.mp4', 'a/v/w05.mp4'];
function tvStatic(ms) {
  const cv = $('#heroTv canvas'), x = cv.getContext('2d'); cv.width = 160; cv.height = 100; cv.style.opacity = 1;
  const end = performance.now() + ms; cancelAnimationFrame(tvNoiseRAF);
  const f = now => { const d = x.createImageData(160, 100); for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } x.putImageData(d, 0, 0);
    if (now < end) tvNoiseRAF = requestAnimationFrame(f); else cv.style.opacity = 0; };
  tvNoiseRAF = requestAnimationFrame(f);
}
let tvDialRot = 0;
function tvDial(el) { let d = el.querySelector('.tv-dial'); if (!d) { d = document.createElement('i'); d.className = 'tv-dial'; d.innerHTML = '<b></b>' + Array.from({ length: 12 }, (_, i) => `<s style="--a:${i * 30}deg">${i + 1}</s>`).join(''); el.appendChild(d); }
  tvDialRot += 30; d.style.setProperty('--r', tvDialRot + 'deg'); d.classList.add('show'); sfx('detent'); clearTimeout(d._t); d._t = setTimeout(() => d.classList.remove('show'), 1800); }
function tvClick(el) {
  const sc = $('#heroTv'), v = sc.querySelector('video'), osd = sc.querySelector('.osd');
  if (!tvOn) { tvOn = true; sc.classList.add('on'); sfx('tvOn'); } else { tvCh = (tvCh + 1) % (TV_CH.length + 1); sfx('zap'); }
  anim(el, 'kick', 400);
  if (tvCh === TV_CH.length) { tvOn = false; tvCh = 0; sc.classList.remove('on'); v.pause(); sfx('tvOff'); osd.textContent = ''; info(el, 'tv', T('أُطفئ التلفاز. انقر لتشغيله من جديد.', 'TV off. Click to switch it on again.')); return; }
  tvStatic(380); v.src = TV_CH[tvCh]; v.play().catch(() => {});
  osd.textContent = 'CH ' + String(tvCh + 1).padStart(2, '0');
  anim(osd, 'show', 1600);
  info(el, 'tv', T('القناة ' + (tvCh + 1) + ' من ' + TV_CH.length + '. انقر للقناة التالية.', 'Channel ' + (tvCh + 1) + ' of ' + TV_CH.length + '. Click for the next one.'));
}
/* lamp: click to switch, many quick clicks break the bulb, drag to move */
let lampClicks = [], lampDrag = null;
function lampClick(el) {
  if (lampBroken) { sfx('switch'); info(el, 'lamp', T('المصباح محترق. نستبدله الآن…', 'The bulb is gone. Replacing it…')); return; }
  const now = performance.now(); lampClicks = lampClicks.filter(t => now - t < 2200); lampClicks.push(now);
  if (lampClicks.length >= 5) { breakBulb(el); lampClicks = []; return; }
  if (lampOn) { lightIdx = (lightIdx + 1) % (LIGHTS.length + 1); if (lightIdx === LIGHTS.length) { lightIdx = 0; lampOn = false; } }
  else lampOn = true;
  sfx('switch'); el.classList.toggle('off', !lampOn); el.style.setProperty('--lc', 'rgb(' + LIGHTS[lightIdx][0] + ')');
  paintLight();
  if (lampClicks.length >= 3) info(el, 'lamp', T('بهدوء… المصباح لا يحتمل كل هذا.', 'Easy… the bulb cannot take much more.'));
  else info(el, 'lamp', lampOn ? T('ضوء ' + ['دافئ', 'نعناعي', 'بارد', 'وردي'][lightIdx] + '. انقر للتالي.', ['Warm', 'Mint', 'Cool', 'Rose'][lightIdx] + ' light. Click for the next.') : T('أُطفئ المصباح.', 'Lamp off.'));
}
function breakBulb(el) {
  lampBroken = true; sfx('break'); el.classList.add('broken'); anim(el, 'shake', 600);
  const sp = document.createElement('div'); sp.className = 'fxbox'; sp.style.cssText = 'left:0;top:0;width:100%;height:100%'; $('#sparks').appendChild(sp);
  const sx = beam ? lampPos.x * stage.offsetWidth + el.offsetWidth * .78 : 0, sy = lampPos.y * stage.offsetHeight + el.offsetHeight * .58;
  for (let i = 0; i < 26; i++) { const s = document.createElement('i'); const a = Math.random() * Math.PI * 2, d = 40 + Math.random() * 140;
    s.style.cssText = `left:${sx}px;top:${sy}px;--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d}px;--d:${.4 + Math.random() * .6}s;${i % 3 ? '' : 'width:7px;height:2px;background:#cfe;'}`; sp.appendChild(s); }
  let f = 0; const fl = setInterval(() => { lampOn = f % 2 === 0; paintLight(); if (++f > 7) { clearInterval(fl); lampOn = false; paintLight(); } }, 70);
  bubble(el, T('انكسر المصباح!', 'The bulb broke!'), T('لا بأس، فريقنا يستبدله خلال ثوانٍ.', 'No worries, our crew is replacing it.'));
  secret('bulb');
  setTimeout(() => { lampBroken = false; lampOn = true; el.classList.remove('broken'); sp.remove(); sfx('switch'); paintLight(); bubble(el, T('مصباح جديد', 'New bulb'), T('عاد الضوء. هذه هي سرعة الدعم لدينا.', 'Light is back. That is our support speed.')); }, 4200);
}
/* other objects */
let noteI = 0, polN = 0, polImgs = [];
/* hero devices do their real job: radios play stations, decks and tapes play shows, VHS plays our films, cameras take a shot */
const HP = { cur: [], el: null, kind: '', st: 0, tape: 0, tok: 0 };
const HP_ST = [883, 919, 951, 987, 1023, 1059, 895, 937, 973, 1011, 1045];
function hpChip(txt, el) { let c = $('#hpChip'); if (!c) { c = document.createElement('div'); c.id = 'hpChip'; c.className = 'hp-chip'; c.innerHTML = '<i class="hp-eq"><b></b><b></b><b></b></i><span></span><button type="button" aria-label="Stop">✕</button>'; hero.appendChild(c);
    c.querySelector('button').addEventListener('click', e => { e.stopPropagation(); if (c.dataset.mx && window.mixOff) window.mixOff(); hpStop(); sfx('click'); }); }
  delete c.dataset.mx;
  c.querySelector('span').textContent = txt; c.hidden = false; c.classList.remove('in'); void c.offsetWidth; c.classList.add('in'); }
function hpStop() { HP.tok++; HP.cur.forEach(p => radFade(p, .5)); HP.cur = []; if (HP.el) HP.el.classList.remove('hp-on', 'rolling', 'playing', 'beat'); $$('.reeling', objs).forEach(r => r.classList.remove('reeling')); HP.el = null; HP.kind = ''; window.__hpOn = false; const c = $('#hpChip'); if (c) c.hidden = true; }
function hpSeq(names, gap, tok, done) { const next = i => { if (tok !== HP.tok || i >= names.length) { if (tok === HP.tok && done) done(); return; }
    loadR(names[i]).then(b => { if (tok !== HP.tok) return; if (!b) return next(i + 1); const p = radPlay(b, .95, false); if (!p) return; HP.cur.push(p); p.s.onended = () => setTimeout(() => next(i + 1), gap); }); }; next(0); }
function hpStart(el, kind) { hpStop(); try { radStop(); } catch (e) {} if (!soundOn) tSound.click(); ac(); HP.el = el; HP.kind = kind; window.__hpOn = true; el.classList.add('hp-on'); return ++HP.tok; }
function hpRadio(el) { const tok = hpStart(el, 'radio'), n = HP_ST[HP.st++ % HP_ST.length], pr = PROG[n] || ['', '', ''];
  el.classList.add('playing'); rings(el);
  hpChip(`FM ${(n / 10).toFixed(1)} · ${T(pr[1], pr[2])}${PROG_L[pr[0]] ? ' · ' + T(PROG_L[pr[0]][0], PROG_L[pr[0]][1]) : ''}`, el);
  fxLoad(FXV.fm).then(f => { if (tok !== HP.tok) return; const fp = f && radPlay(f, .5, false, Math.random() * 2); if (fp) HP.cur.push(fp);
    loadR('rd/bed-' + n).then(b => { if (tok !== HP.tok || !b) return; HP.cur.push(radPlay(b, .3, true)); });
    setTimeout(() => hpSeq(['rd/' + lang + '-' + n, 'rd/' + lang + '-' + n + '-a', 'rd/' + lang + '-' + n + '-b'], 500, tok, () => { if (HP.el === el) hpRadio(el); }), 1200); }); }
function hpDeck(el) { const tok = hpStart(el, 'deck'), e = L && L.era ? L.era : 'now';
  el.classList.add('rolling'); spinReels(el, 600000); sfx('tape');
  hpChip(T('على الشريط: ', 'On tape: ') + T({ '50s': 'برنامج الخمسينات', '70s': 'برنامج السبعينات', '80s': 'برنامج الثمانينات', '2000s': 'برنامج الألفينات', now: 'برنامج اليوم', future: 'برنامج المستقبل' }[e] || '', { '50s': 'The 1950s show', '70s': 'The 1970s show', '80s': 'The 1980s show', '2000s': 'The 2000s show', now: 'Today’s show', future: 'The future show' }[e] || ''), el);
  setTimeout(() => hpSeq(['tp/era-' + e], 0, tok, () => { if (HP.el === el) { hpStop(); sfx('clunk'); } }), 700); }
function hpTape(el) { const i = HP.tape++ % 8, tok = hpStart(el, 'tapes'); anim(el, 'shuffle', 900); sfx('clunk'); setTimeout(() => sfx('tape'), 250);
  hpChip(T('الشريط ', 'Tape ') + (i + 1) + ' · ' + SHORT[lang][i], el);
  setTimeout(() => hpSeq(['tp/' + lang + '-' + i], 0, tok, () => { if (HP.el === el) hpStop(); }), 900); }
let hpV = 0;
function hpVhs(el) { hpStop(); anim(el, 'eject', 1500); sfx('rewind'); const ids = [...CV]; const id = ids[hpV++ % ids.length];
  document.body.classList.add('vhs'); setTimeout(() => openModal('L', { video: 'a/cv/' + id + '.mp4', cover: 'a/cv/' + id + '.jpg' }, T('من أرشيف أعمالنا', 'From our work archive')), 700);
  const off = () => { if ($('#modal').hidden) { document.body.classList.remove('vhs'); $('#tVhs').classList.remove('on'); } else setTimeout(off, 600); }; setTimeout(off, 1500); }
function hpShot(el) { const f = document.createElement('div'); f.className = 'hp-flash'; hero.appendChild(f); setTimeout(() => f.remove(), 700); ACT.pol(el); bub.hidden = true; }
const ACT = {
  tv: tvClick, lamp: lampClick,
  onair: el => { lampOn = !lampOn; sfx('switch'); paintLight(); info(el, 'onair', lampOn ? T('أضواء الاستوديو تعمل. نحن على الهواء.', 'Studio lights on. We are on air.') : T('أُطفئت الأضواء. الشاشات وحدها تعمل.', 'Lights off. Only the monitors glow.')); },
  mixer: el => { if (!mixMove(el)) { sfx('detent'); setTimeout(() => sfx('detent'), 160); }
    if (!window.mixTap) return; hpStop(); const t = window.mixTap(); hpChip(T('على الهواء: ', 'On air: ') + t, el); const c = $('#hpChip'); c.dataset.mx = '1'; },
  deck: el => { if (HP.el === el) { hpStop(); sfx('clunk'); return; } hpDeck(el); },
  tapes: el => hpTape(el),
  mic: el => { el.classList.add('live'); rings(el, '#ff5a6e'); setTimeout(() => rings(el, '#ff5a6e'), 350); sfx('mic'); if (window.najmCall) window.najmCall(); else info(el, 'mic'); setTimeout(() => el.classList.remove('live'), 2400); },
  radio: el => hpRadio(el),
  vhs: el => hpVhs(el),
  reel: el => { if (el.classList.contains('has-reels')) { spinReels(el, 2600); sfx('projector'); } else hpShot(el); },
  walkman: el => { if (HP.el === el) { hpStop(); return; } hpDeck(el); },
  phone: el => { anim(el, 'ringing', 950); secret('phone'); setTimeout(phoneOpen, 650); },
  notes: el => { const t = (lang === 'ar' ? NOTES_AR : NOTES_EN)[noteI++ % NOTES_AR.length]; const fb = fxBox(el), p = document.createElement('i'); p.className = 'peel'; fb.appendChild(p); setTimeout(() => fb.remove(), 1200); sfx('paper'); info(el, 'notes', '« ' + t + ' »'); },
  pantone: el => { anim(el, 'fan', 900); sfx('click'); lightIdx = (lightIdx + 1) % LIGHTS.length; lampOn = true; $('.o-lamp').classList.remove('off'); $('.o-lamp').style.setProperty('--lc', 'rgb(' + LIGHTS[lightIdx][0] + ')'); paintLight(); info(el, 'pantone'); },
  pol: el => { sfx('shutter'); const im = POL_IMGS[polN++ % POL_IMGS.length]; const p = document.createElement('span'); p.className = 'print'; p.style.setProperty('--r', (Math.random() * 24 - 12) + 'deg'); p.style.setProperty('--x', (-40 - Math.random() * 60) + '%'); p.style.setProperty('--y', (-50 - Math.random() * 40) + '%');
    p.innerHTML = `<img src="a/w/${im}.webp" alt="">`; const fb = fxBox(el); fb.appendChild(p); polImgs.push(fb); if (polImgs.length > 3) { const o = polImgs.shift(); o.classList.add('gone'); setTimeout(() => o.remove(), 600); } info(el, 'pol'); }
};
function wireObjs() {
  $$('.obj', objs).forEach(el => {
    const k = el.dataset.k;
    if (k === 'lamp') {
      el.addEventListener('pointerdown', e => { lampDrag = { x: e.clientX, y: e.clientY, px: lampPos.x, py: lampPos.y, moved: false }; el.setPointerCapture(e.pointerId); });
      el.addEventListener('pointermove', e => { if (!lampDrag) return; const dx = e.clientX - lampDrag.x, dy = e.clientY - lampDrag.y;
        if (!lampDrag.moved && Math.hypot(dx, dy) < 6) return; lampDrag.moved = true; el.classList.add('dragging');
        lampPos.x = Math.max(-.05, Math.min(.85, lampDrag.px + dx / stage.offsetWidth)); lampPos.y = Math.max(0, Math.min(.85, lampDrag.py + dy / stage.offsetHeight));
        el.style.left = lampPos.x * 100 + '%'; el.style.top = lampPos.y * 100 + '%'; paintLight(); });
      el.addEventListener('pointerup', () => { const d = lampDrag; lampDrag = null; el.classList.remove('dragging'); if (d && !d.moved) { ac(); lampClick(el); } else if (d) { sfx('click'); $('#heroHint').classList.add('gone'); } });
      el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); lampClick(el); } });
      return;
    }
    makeDrag(el, () => { ac(); anim(el, 'pressed', 160); doorTap(el); $('#heroHint').classList.add('gone'); ACT[k](el); eraSnd(k === 'phone' ? 'call' : k === 'deck' ? 'dev' : ''); });
  });
  buildWall(); addReels(); tvFollow(); micBoom(); mixParts(); doors();
}
/* real reels: the round parts of tape decks and film reels turn when played */
const SPINR = {"70s":{"d":{"reels":[[33.1,26.8,20.1],[77.2,26.1,20.0]]},"m":{"reels":[[31.7,31.8,22.2],[80.5,33.2,21.3]]}}};
const REELF = {"50s":{"d":[56.39,48.61,43.93]},"70s":{"d":[58.81,48.54,45.24],"m":[50.94,48.54,39.58]},"future":{"d":[51.23,49.14,39.79]}}; /* film reel face: hub x,y and radius in % of the reel picture; a/era/<e>/<lay>-reelface.webp spins on it */
function addReels() { const F = L.era && REELF[L.era] && REELF[L.era][lay], fe = $('.obj[data-n="reel"]', objs), fb = L.o && L.o.reel;
  if (F && fe && fb) { const bw = fb[2] - fb[0], bh = fb[3] - fb[1], [x, y, r] = F, rp = r / 100 * bw, yp = y / 100 * bh, sp = document.createElement('i'); sp.className = 'reel-spin rf';
    sp.style.cssText = `left:${x - r}%;top:${(yp - rp) / bh * 100}%;width:${2 * r}%`; sp.innerHTML = `<img src="a/era/${L.era}/${lay}-reelface.webp?v=44" alt="" draggable="false">`; fe.appendChild(sp); fe.classList.add('has-reels'); }
  const R = L.era && SPINR[L.era] && SPINR[L.era][lay]; if (!R) return;
  for (const [n, cs] of Object.entries(R)) { const el = $(`.obj[data-n="${n}"]`, objs); const box = L.o[n]; if (!el || !box) continue; const bw = box[2] - box[0], bh = box[3] - box[1];
    cs.forEach(([x, y, r], i) => { const rp = r / 100 * bw, yp = y / 100 * bh, sp = document.createElement('i'); sp.className = 'reel-spin'; sp.style.setProperty('--d', (i % 2 ? 1.1 : .9) + 's');
      sp.style.cssText += `left:${x - r}%;top:${(yp - rp) / bh * 100}%;width:${2 * r}%`;
      sp.innerHTML = `<img src="a/era/${L.era}/${lay}-${n}.webp?v=44" alt="" draggable="false" style="width:${100 / (2 * r) * 100}%;left:${-(x - r) / (2 * r) * 100}%;top:${-(yp - rp) / (2 * rp) * 100}%">`;
      el.appendChild(sp); }); el.classList.add('has-reels'); } }
function spinReels(el, ms) { if (!el || !el.classList.contains('has-reels')) return; el.classList.add('reeling'); clearTimeout(el._rt); el._rt = setTimeout(() => el.classList.remove('reeling'), ms || 4000);
  if (el._spin) return; const sp = $$('.reel-spin', el); if (!sp.length) return; el._spin = 1; let v = 0, a = el._ang || 0, last = performance.now();
  const step = t => { const dt = Math.min(.05, (t - last) / 1000), on = el.classList.contains('reeling') && el.isConnected; last = t;
    v = on ? Math.min(1, v + dt * 1.4) : Math.max(0, v - dt * .9); a += v * 300 * dt;
    sp.forEach((s, i) => { s.style.transform = `rotate(${(a * (i ? 1.12 : 1)).toFixed(2)}deg)`; });
    if (on || v > 0) requestAnimationFrame(step); else { el._spin = 0; el._ang = a; } };
  requestAnimationFrame(step); }
function tvFollow() { const t = $('.o-tv', objs), sc = $('#heroTv'); if (!t || !sc || sc.classList.contains('in-tv')) return; const hx = parseFloat(t.style.left), hy = parseFloat(t.style.top);
  t.addEventListener('objmove', () => { sc.style.transform = `translate(${(parseFloat(t.style.left) - hx) / 100 * stage.offsetWidth}px,${(parseFloat(t.style.top) - hy) / 100 * stage.offsetHeight}px)`; }); }
/* the phone on the desk opens its own screen, dressed for the era: rotary dial, brick LCD, flip phone, smartphone, hologram */
const PH_IC = { /* line icons, drawn in the phone's own colour */
  wa: '<svg viewBox="0 0 24 24"><path d="M4 20l1.2-3.6A8 8 0 1 1 8 19z"/><path d="M9 9.5c.3 2.4 2.6 4.6 5 5l1.2-1.3-2-1-.8.8c-1-.4-1.8-1.2-2.2-2.2l.8-.8-1-2z"/></svg>',
  call: '<svg viewBox="0 0 24 24"><path d="M6 3h3l1.5 4-2 1.5a11 11 0 0 0 7 7l1.5-2 4 1.5v3a2 2 0 0 1-2 2A17 17 0 0 1 4 5a2 2 0 0 1 2-2z"/></svg>',
  work: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="13" rx="2"/><path d="M10 9l5 2.5-5 2.5z"/></svg>',
  najm: '<svg viewBox="0 0 24 24"><path d="M12 3l2.2 5.6L20 9.5l-4.5 3.8L17 19l-5-3.2L7 19l1.5-5.7L4 9.5l5.8-.9z"/></svg>',
  radio: '<svg viewBox="0 0 24 24"><rect x="3" y="8" width="18" height="12" rx="2"/><path d="M7 8l9-4"/><circle cx="15" cy="14" r="3"/><path d="M6 12h4M6 15h4"/></svg>',
  book: '<svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/></svg>' };
const PH_APPS = [['wa', 'واتساب', 'WhatsApp'], ['call', 'اتصل بنا', 'Call us'], ['work', 'أعمالنا', 'Our work'], ['najm', 'اسأل نجم', 'Ask Najm'], ['radio', 'الراديو', 'Radio'], ['book', 'احجز موعدًا', 'Book a call']];
function phoneOpen() { let p = $('#phoneScr'); if (!p) { p = document.createElement('div'); p.id = 'phoneScr'; p.className = 'phone-scr'; p.setAttribute('role', 'dialog'); document.body.appendChild(p);
    p.addEventListener('click', e => { if (e.target === p) phoneClose(); const b = e.target.closest('[data-app]'); if (b) phoneApp(b.dataset.app, b); if (e.target.closest('.ph-x')) phoneClose(); }); }
  const era = eraCur(), clock = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  p.dataset.era = era; p.hidden = false;
  p.innerHTML = `<div class="ph-body"><button class="ph-x" aria-label="Close">×</button><div class="ph-top"><span>${clock}</span><b>PLANET</b><span>${era === 'future' ? '∞' : era === 'now' ? '5G' : era === '2000s' ? 'Ylll' : ''}</span></div>
    <div class="ph-scr"><p class="ph-card">${T('دليل هاتف الاستوديو', 'Studio phone directory')}</p><div class="ph-msg" id="phMsg">${T('اختر ما تريد', 'Pick what you need')}</div><div class="ph-apps">${PH_APPS.map(([k, a, e], i) => `<button data-app="${k}" style="--i:${i}"><i class="ph-ic ph-${k}">${PH_IC[k]}</i><b class="ph-no">${i + 1}</b><span>${T(a, e)}</span><em class="ph-go" aria-hidden="true">›</em></button>`).join('')}</div></div>
    <div class="ph-keys">${era === '50s' || era === '70s' ? '<i class="ph-dial"></i>' : '<i></i><i></i><i></i>'}</div></div>`;
  requestAnimationFrame(() => p.classList.add('open')); }
function phoneClose() { const p = $('#phoneScr'); if (!p) return; p.classList.remove('open'); setTimeout(() => { p.hidden = true; }, 300); sfx('click'); }
function phoneApp(k, b) { sfx(eraCur() === '50s' || eraCur() === '70s' ? 'detent' : 'click'); const dial = $('#phoneScr .ph-dial'); if (dial) { dial.style.setProperty('--r', (60 + PH_APPS.findIndex(a => a[0] === k) * 40) + 'deg'); dial.classList.remove('spin'); void dial.offsetWidth; dial.classList.add('spin'); }
  b.classList.add('hit'); const msg = $('#phMsg');
  const go = id => setTimeout(() => { phoneClose(); const s = document.getElementById(id); if (s) s.scrollIntoView({ behavior: 'smooth' }); }, 700);
  if (k === 'wa') { msg.textContent = T('جارٍ فتح واتساب…', 'Opening WhatsApp…'); setTimeout(() => window.open(WA + '?text=' + encodeURIComponent(T('مرحبًا بلانيت، وصلت إليكم من هاتف الاستوديو', 'Hello Planet, I reached you from the studio phone')), '_blank', 'noopener'), 600); }
  else if (k === 'call') { msg.textContent = T('يرنّ… 01203101104', 'Ringing… 01203101104'); eraSnd('call'); setTimeout(() => { location.href = 'tel:+201203101104'; }, 1400); }
  else if (k === 'work') { msg.textContent = T('إلى أعمالنا', 'To our work'); go('wall'); }
  else if (k === 'radio') { msg.textContent = T('إلى الراديو', 'To the radio'); go('fm'); }
  else if (k === 'book') { msg.textContent = T('إلى الحجز', 'To booking'); go('book'); }
  else { msg.textContent = T('نجم على الخط', 'Najm on the line'); setTimeout(() => { phoneClose(); openAsk(T('مرحبًا، أنا نجم. اسألني عن أي شيء يخص بلانيت.', 'Hi, I am Najm. Ask me anything about Planet.')); }, 500); } }
/* every device on the desk can be picked up: mouse drags at once, a finger holds for a moment first so the page still scrolls */
function makeDrag(el, onTap) {
  /* mouse: drag after 8 px. finger: hold 0.3 s then drag (touch events, so iOS never steals it for scrolling); a short tap = the device's action */
  let d = null, holdT, lastTouch = 0;
  const begin = (x, y, touch) => { const r = el.getBoundingClientRect(), sr = stage.getBoundingClientRect();
    d = { x, y, l: (r.left - sr.left) / sr.width, t: (r.top - sr.top) / sr.height, sw: sr.width, sh: sr.height, on: false, moved: false, touch, t0: Date.now() }; };
  const fixed = !el.classList.contains('o-mic'); /* devices stay where they stand; only the mic head is picked up */
  const lift = () => { if (!d || d.on || fixed) return; d.on = true; el.classList.add('dragging'); sfx('click'); if (navigator.vibrate) navigator.vibrate(12); };
  const move = (x, y) => { const dx = x - d.x, dy = y - d.y;
    let nl = (d.l + dx / d.sw) * 100, nt = (d.t + dy / d.sh) * 100; if (el._constrain) [nl, nt] = el._constrain(nl, nt); el.style.left = nl + '%'; el.style.top = nt + '%'; el.style.setProperty('--tilt', Math.max(-8, Math.min(8, dx / 30)) + 'deg'); el.dispatchEvent(new Event('objmove')); };
  const finish = tap => { clearTimeout(holdT); if (!d) return; const w = d; d = null; el.classList.remove('dragging'); el.style.setProperty('--tilt', '0deg');
    if (w.on && w.moved) { el.classList.add('moved', 'landed'); setTimeout(() => el.classList.remove('landed'), 400); sfx('clunk'); el.dispatchEvent(new Event('objmove')); }
    else if (tap && !w.moved) onTap(); };
  /* finger */
  el.addEventListener('touchstart', e => { if (e.touches.length > 1) { d = null; return; } lastTouch = Date.now(); const t = e.touches[0]; begin(t.clientX, t.clientY, true);
    clearTimeout(holdT); holdT = setTimeout(lift, 300); }, { passive: true });
  el.addEventListener('touchmove', e => { if (!d) return; const t = e.touches[0], dist = Math.hypot(t.clientX - d.x, t.clientY - d.y);
    if (!d.on) { const dx = Math.abs(t.clientX - d.x), dy = Math.abs(t.clientY - d.y); if (dist > 8 && dx > dy * 1.2) { clearTimeout(holdT); lift(); } else { if (dist > 10) { clearTimeout(holdT); d = null; } return; } } /* sideways swipe = drag, up/down before the hold = page scroll */
    e.preventDefault(); if (dist > 4) d.moved = true; if (d.moved) move(t.clientX, t.clientY); }, { passive: false });
  el.addEventListener('touchend', e => { lastTouch = Date.now(); if (!d) return; e.preventDefault(); finish(true); }, { passive: false });
  el.addEventListener('touchcancel', () => finish(false));
  /* mouse / pen */
  el.addEventListener('pointerdown', e => { if (e.pointerType === 'touch' || Date.now() - lastTouch < 800 || e.button > 0) return; begin(e.clientX, e.clientY, false); d.id = e.pointerId; });
  el.addEventListener('pointermove', e => { if (!d || d.touch || fixed || e.pointerId !== d.id) return;
    if (!d.on) { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8) return; lift(); d.moved = true; try { el.setPointerCapture(d.id); } catch (er) {} }
    move(e.clientX, e.clientY); });
  el.addEventListener('pointerup', e => { if (d && !d.touch) finish(true); });
  el.addEventListener('pointercancel', () => { if (d && !d.touch) finish(false); });
  el.addEventListener('click', e => { if (e.detail === 0 && !d) onTap(); }); /* keyboard / screen readers */
  el.addEventListener('contextmenu', e => e.preventDefault());
  el.addEventListener('dragstart', e => e.preventDefault());
}
/* the boom arm stays clamped to the wall; only the mic head is picked up, and it can go no further than the arm reaches */
const MIC_BOOM = {"50s":{"d":[[418,567,747,779],[451,573],[734,683],[727,754]],"m":[[102,813,356,977],[114,819],[335,964],[335,980]]},"70s":{"d":[[418,568,712,886],[445,578],[682,745],[682,750]],"m":[[95,811,355,968],[110,818],[327,965],[327,970]]},"80s":{"d":[[436,568,735,751],[450,578],[687,748],[689,750]],"m":[[96,819,356,992],[108,828],[325,989],[325,992]]},"2000s":{"m":[[102,809,354,962],[111,818],[327,959],[327,965]]},"now":{"d":[[432,572,712,737],[449,578],[683,734],[683,750]],"m":[[93,818,356,974],[110,823],[335,971],[335,980]]},"future":{"d":[[438,576,707,742],[449,578],[700,682],[700,742]],"m":[[97,818,357,952],[113,824],[350,947],[350,960]]}};

/* mixer parts: the faders slide, the keys press, the switches flip; the console itself never moves */
function mixParts() { const m = $('.o-mixer', objs), P = L.era && MXP[L.era] && MXP[L.era][lay]; if (!m || !P) return;
  const src = `a/era/${L.era}/${lay}-mxparts.webp?v=44`;
  const part = (b, cls) => { const d = document.createElement('i'); d.className = 'mxp ' + cls;
    d.style.cssText = `left:${b[0]}%;top:${b[1]}%;width:${b[2]}%;height:${b[3]}%;background-image:url(${src});background-size:${100 / b[5] * 100}% ${100 / b[6] * 100}%;background-position:${b[5] >= 100 ? 0 : b[4] / (100 - b[5]) * 100}% 0`;
    m.appendChild(d); return d; };
  P.f.forEach(b => part(b, P.k === 'key' ? 'mx-key' : 'mx-fad')); part(P.s, 'mx-sw'); m.dataset.mk = P.k; partFilter(m); }
function partFilter(o) { const f = getComputedStyle(o.querySelector('img')).filter.replace(/drop-shadow\((?:[^()]|\([^()]*\))*\)/g, '').trim(); o.style.setProperty('--bf', f && f !== 'none' ? f : 'none'); }
function mixMove(el) { const fs = $$('.mx-fad', el), ks = $$('.mx-key', el), sw = $('.mx-sw', el);
  fs.forEach((f, i) => setTimeout(() => { const up = -(25 + Math.random() * 110); f.style.transform = `translateY(${f.dataset.up === '1' ? 0 : up}%)`; f.dataset.up = f.dataset.up === '1' ? '0' : '1'; sfx('detent'); }, i * 120));
  ks.forEach((k, i) => setTimeout(() => { k.classList.add('down'); sfx('click'); setTimeout(() => k.classList.remove('down'), 260); }, i * 140));
  if (sw) setTimeout(() => { sw.classList.toggle('off'); sfx('click'); }, (fs.length || ks.length) * 120 + 80);
  return fs.length + ks.length > 0; }

/* doors: the cassette door of the stereo and the side door of a camera swing open on their hinge */
function doors() { const D = L.era && DOOR[L.era] && DOOR[L.era][lay]; if (!D) return;
  for (const [n, b] of Object.entries(D)) { const o = $('.o-' + n, objs); if (!o) continue; const src = o.querySelector('img').getAttribute('src');
    const cav = document.createElement('i'), d = document.createElement('i'); cav.className = 'dv-cav'; d.className = 'dv-door h-' + b[4];
    cav.style.cssText = d.style.cssText = `left:${b[0]}%;top:${b[1]}%;width:${b[2]}%;height:${b[3]}%`;
    d.style.backgroundImage = `url(${src})`; d.style.backgroundSize = `${10000 / b[2]}% ${10000 / b[3]}%`; d.style.backgroundPosition = `${b[0] / (100 - b[2]) * 100}% ${b[1] / (100 - b[3]) * 100}%`;
    o.append(cav, d); partFilter(o); } }
function doorTap(el) { const d = $('.dv-door', el); if (!d) return; d.classList.toggle('open'); sfx(d.classList.contains('open') ? 'clunk' : 'click'); }
function micBoom() { const m = $('.o-mic', objs), B = L.era && MIC_BOOM[L.era] && MIC_BOOM[L.era][lay]; if (!m || !B) return;
  const [[x0, y0, x1, y1], [jx, jy], [tx, ty], [hx, hy]] = B, hb = L.o.mic, W = L.W, H = L.H, hw = hb[2] - hb[0], hh = hb[3] - hb[1];
  { const rd = document.createElement('i'); rd.className = 'mic-rod'; rd.style.cssText = `left:${(tx - hb[0]) / hw * 100}%;top:${(ty - hb[1] - 4) / hh * 100}%;height:${(hy - ty + 10) / hh * 100 + 14}%;width:${(lay === 'd' ? 9 : 6) / hw * 100}%`; m.appendChild(rd); } /* the rod always reaches into the head's mount: no gap between arm and head */
  const bm = document.createElement('i'); bm.className = 'mic-boom'; bm.setAttribute('aria-hidden', 'true');
  bm.style.cssText = `left:${x0 / W * 100}%;top:${y0 / H * 100}%;width:${(x1 - x0) / W * 100}%;height:${(y1 - y0) / H * 100}%;transform-origin:${(jx - x0) / (x1 - x0) * 100}% ${(jy - y0) / (y1 - y0) * 100}%`;
  bm.innerHTML = `<img src="a/era/${L.era}/${lay}-boom.webp?v=44" alt="" draggable="false">`; objs.insertBefore(bm, m);
  /* the upright post stays where it is; only the arm and the head move */
  const pst = document.createElement('i'); pst.className = 'mic-boom mic-post'; pst.setAttribute('aria-hidden', 'true');
  pst.style.cssText = `left:${x0 / W * 100}%;top:${y0 / H * 100}%;width:${(x1 - x0) / W * 100}%;height:${(y1 - y0) / H * 100}%`;
  pst.innerHTML = `<img src="a/era/${L.era}/${lay}-post.webp?v=44" alt="" draggable="false">`; objs.insertBefore(pst, bm);
  /* a hub where the arm meets the upright post, so the post never looks cut at the top */
  const hub = document.createElement('i'); hub.className = 'mic-hub'; const hr = lay === 'd' ? 11 : 9; hub.style.cssText = `left:${(jx - hr) / W * 100}%;top:${(jy - hr) / H * 100}%;width:${2 * hr / W * 100}%;height:${2 * hr / H * 100}%`; objs.insertBefore(hub, m);
  const L0 = Math.hypot(tx - jx, ty - jy), a0 = Math.atan2(ty - jy, tx - jx), ox = tx - hb[0], oy = ty - hb[1];
  /* where the arm holds the head, in layout px, for a head box whose top-left is at l%,t% */
  m._constrain = (l, t) => { let ax = l / 100 * W + ox, ay = t / 100 * H + oy, vx = ax - jx, vy = ay - jy, d = Math.hypot(vx, vy);
    const lo = L0 * .5, r = Math.max(lo, Math.min(L0, d)), a = a0 + Math.max(-.55, Math.min(.6, Math.atan2(vy, vx) - a0)); ax = jx + Math.cos(a) * r; ay = jy + Math.sin(a) * r;
    return [(ax - ox) / W * 100, (ay - oy) / H * 100]; };
  const draw = () => { const ax = parseFloat(m.style.left) / 100 * W + ox, ay = parseFloat(m.style.top) / 100 * H + oy, vx = ax - jx, vy = ay - jy;
    const sc = Math.min(1, Math.hypot(vx, vy) / L0), da = Math.atan2(vy, vx) - a0;
    bm.style.transform = `rotate(${da}rad) rotate(${a0}rad) scaleX(${sc}) rotate(${-a0}rad)`; };
  m.addEventListener('objmove', draw); draw(); }
/* (old) svg boom, unused */
function micArm() { const m = $('.o-mic', objs); if (!m) return; let svg = $('#micArm'); if (svg) svg.remove();
  svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.id = 'micArm'; svg.setAttribute('class', 'mic-arm'); objs.insertBefore(svg, objs.firstChild);
  const home = { x: parseFloat(m.style.left) + parseFloat(m.style.width) * .5, y: parseFloat(m.style.top) };
  const anchor = { x: home.x - parseFloat(m.style.width) * .9, y: Math.max(1, home.y - parseFloat(m.style.height) * 1.6) };
  const draw = () => { const W = stage.offsetWidth, H = stage.offsetHeight; svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    if (!m.classList.contains('moved')) { svg.innerHTML = ''; return; }
    const ax = anchor.x / 100 * W, ay = anchor.y / 100 * H, mx = (parseFloat(m.style.left) + parseFloat(m.style.width) * .5) / 100 * W, my = parseFloat(m.style.top) / 100 * H + 6;
    const len = Math.hypot(mx - ax, my - ay), ex = (ax + mx) / 2 + (my - ay) * .18, ey = Math.min(ay, my) - Math.min(140, len * .22);
    svg.innerHTML = `<path d="M${ax} ${ay} L${ex} ${ey} L${mx} ${my}" class="arm-b"/><path d="M${ax} ${ay} L${ex} ${ey} L${mx} ${my}" class="arm-f"/><circle cx="${ax}" cy="${ay}" r="7" class="arm-j"/><circle cx="${ex}" cy="${ey}" r="6" class="arm-j"/><path d="M${ax} ${ay} L${(ax + ex) / 2 + 8} ${(ay + ey) / 2 + 10} L${ex} ${ey}" class="arm-s"/><path d="M${ex} ${ey} L${(ex + mx) / 2 + 8} ${(ey + my) / 2 + 10} L${mx} ${my}" class="arm-s"/>`; };
  m.addEventListener('objmove', draw); addEventListener('resize', draw); draw(); }
/* the screens on the back wall: tap one and it shows something, then it switches itself off */
const WALLS = {"50s":{"d":[[1801,269,2011,573],[2056,498,2299,754],[2061,245,2306,496],[115,498,360,744],[112,248,355,493],[419,285,597,575],[1812,589,1988,838],[1665,705,1843,901],[1578,279,1763,435],[1400,129,1567,265],[832,129,999,265],[1589,129,1754,265],[644,129,809,265],[648,291,811,425],[1214,129,1375,262],[1025,129,1186,262],[1589,449,1750,578],[650,449,811,578],[1399,761,1560,888],[841,761,1001,888],[1028,762,1187,888],[2060,758,2164,890]],"m":[[436,264,581,385],[264,264,409,385],[91,264,236,385],[609,265,754,384],[435,857,579,968],[0,764,59,848]]},"70s":{"d":[[137,596,344,759],[2080,250,2295,406],[413,274,601,439],[1704,716,1879,883],[1577,278,1762,435],[1395,118,1575,278],[1205,118,1385,276],[1576,438,1760,591],[826,118,1006,274],[643,434,821,590],[135,265,330,400],[1815,274,1998,417],[1898,720,2059,881],[1814,436,1996,570],[418,438,601,571],[1396,747,1570,880],[834,750,1009,881],[1021,750,1195,881],[1209,750,1384,880],[646,127,809,246],[1594,127,1756,246],[649,288,811,406],[1082,439,1201,586],[2075,672,2276,758],[1203,293,1319,437],[963,294,1079,437],[1323,294,1438,437],[845,294,960,437],[1442,441,1556,584],[1323,441,1437,584],[1204,588,1318,731],[965,588,1081,728],[1038,136,1173,240],[1835,612,1972,702],[1446,298,1554,411],[1444,618,1554,726],[693,613,800,708],[846,588,961,671],[141,433,239,476],[2090,434,2187,477]],"m":[[248,255,414,403],[605,255,772,384],[69,255,235,384],[427,255,592,384],[608,855,761,961],[446,865,572,937]]},"80s":{"d":[[126,252,342,429],[417,273,612,435],[1597,116,1779,272],[1407,116,1588,272],[1216,116,1397,272],[1595,277,1776,432],[1594,437,1775,590],[1217,750,1393,894],[422,436,606,569],[147,603,339,730],[2123,272,2299,395],[1835,444,2005,564],[1033,125,1196,244],[1853,295,2002,406],[1418,762,1559,874],[667,134,809,242],[857,134,1000,241],[672,455,813,557],[863,763,997,868],[671,295,805,399],[1850,613,1987,693],[702,613,806,692]],"m":[[90,272,225,376],[622,272,749,376],[268,272,396,375],[445,272,572,373],[446,865,569,938]]},"2000s":{"d":[[2075,249,2294,429],[125,253,340,431],[136,594,354,760],[1805,274,1998,438],[413,275,602,437],[1801,595,1991,752],[1803,436,1994,591],[636,119,821,278],[1391,119,1574,278],[825,119,1008,278],[1804,751,1987,910],[417,436,604,591],[1014,119,1194,278],[1205,119,1384,278],[1576,279,1759,434],[1582,119,1763,275],[640,280,823,434],[1572,746,1753,899],[423,596,604,749],[1575,439,1757,590],[643,439,825,590],[645,594,827,744],[1574,594,1755,744],[1392,747,1567,897],[855,773,987,865],[1226,768,1360,843]],"m":[[424,249,592,404],[71,249,239,404],[247,249,415,404],[602,251,767,398],[597,836,765,977],[424,835,590,977]]},"now":{"d":[[1935,410,2229,730],[1583,122,1759,428],[1579,598,1754,883],[121,603,358,733],[646,439,824,588],[990,312,1113,527],[859,312,981,527],[829,746,1013,883],[1582,444,1756,580],[1393,751,1568,882],[863,538,980,706],[887,133,1005,268],[1838,698,1967,817],[993,538,1111,657]],"m":[[602,851,770,978],[426,851,593,978],[603,273,771,398],[250,272,412,390],[72,273,234,390],[428,273,590,389],[133,858,235,968],[252,887,326,970]]},"future":{"d":[[1579,281,1763,437],[639,281,822,435],[642,439,824,590],[1586,119,1770,253],[631,120,815,253],[1397,119,1578,253],[824,120,1004,253],[1208,119,1385,253],[1016,120,1193,253],[1393,747,1569,877],[1206,748,1382,877],[833,748,1009,877],[1020,748,1195,877],[1586,444,1755,564],[650,600,818,719],[655,742,790,872]],"m":[[425,846,592,963],[611,270,779,381],[61,270,229,381],[431,270,592,381],[249,270,409,381],[607,852,764,958]]}};
const WALLM = {"50s":[[0,268,62,385],[92,268,235,385],[265,268,405,385],[438,268,578,385],[610,268,750,385],[785,268,840,385],[0,415,60,535],[785,415,840,535],[0,565,60,680],[785,565,840,680],[0,710,60,820],[785,710,840,820],[105,858,242,965],[268,858,408,965],[435,858,578,965],[605,858,745,965],[785,858,840,965]],"70s":[[0,268,40,375],[90,268,218,375],[268,268,395,375],[445,268,572,375],[624,268,752,375],[800,268,840,375],[0,425,42,505],[800,425,840,505],[0,570,42,665],[800,570,840,665],[0,715,42,810],[800,715,840,810],[0,860,42,948],[95,860,218,948],[270,860,395,948],[445,860,572,948],[620,860,750,948],[800,860,840,948],[0,1005,42,1095],[95,1005,200,1095],[265,1005,395,1095],[445,1005,572,1095],[620,1005,750,1095],[800,1005,840,1095]],"80s":[[0,272,40,372],[92,272,218,372],[268,272,395,372],[448,272,572,372],[624,272,750,372],[800,272,840,372],[0,425,40,505],[800,425,840,505],[0,575,40,665],[800,575,840,665],[0,718,40,800],[800,718,840,800],[0,862,40,950],[95,862,220,950],[272,862,398,950],[445,862,572,950],[622,862,748,950],[800,862,840,950],[95,1008,185,1095],[272,1008,395,1095],[448,1008,572,1095],[620,1008,748,1095],[798,1008,840,1095]],"2000s":[[0,270,42,370],[92,270,222,370],[268,270,395,370],[445,270,572,370],[618,270,748,370],[798,270,840,370],[0,420,45,525],[795,420,840,525],[0,570,45,670],[795,570,840,670],[0,712,45,805],[795,712,840,805],[0,856,45,948],[95,856,222,948],[268,856,395,948],[445,856,572,948],[615,856,745,948],[795,856,840,948]],"now":[[0,270,58,395],[70,270,235,395],[248,270,415,395],[428,270,592,395],[603,270,770,395],[782,270,840,395],[0,418,58,540],[782,418,840,540],[0,562,58,685],[782,562,840,685],[0,708,58,830],[782,708,840,830],[0,852,58,975],[72,852,238,975],[248,852,415,975],[428,852,592,975],[603,852,770,975],[782,852,840,975],[0,995,58,1095],[72,995,238,1095],[248,995,415,1095],[428,995,540,1095]],"future":[[60,268,230,382],[248,268,410,382],[430,268,592,382],[610,268,780,382],[0,412,58,528],[782,412,840,528],[0,563,58,677],[782,563,840,677],[0,712,58,820],[782,712,840,820],[75,850,236,958],[252,850,412,958],[428,850,588,958],[605,850,765,958],[80,1005,235,1095],[252,1005,410,1095],[430,1005,588,1095],[608,1005,765,1095]]};
Object.keys(WALLM).forEach(e => { if (WALLS[e]) WALLS[e].m = WALLM[e]; });
const WALL_ADS = { ar: ['بلانيت كرييتيف ماركتينج', 'علامتك على الهواء', 'تسويق · محتوى · مواقع', '+370 علامة تجارية', 'احجز استشارتك الآن', 'روحٌ كلاسيكية. عقلٌ ذكي.', 'إدارة الصفحات', 'هوية بصرية', 'مواقع وتطبيقات', 'إعلانات ممولة', 'تصوير المنتجات', 'نجم: مساعدك الذكي'], en: ['Planet Creative Marketing', 'Your brand, on air', 'Marketing · content · web', '370+ brands', 'Book your consult now', 'Classic soul. Smart mind.', 'Page management', 'Brand identity', 'Websites and apps', 'Paid ads', 'Product shoots', 'Najm, your AI assistant'] };
const WALL_LOGOS = ['alashi', 'aljamalla', 'alshawa'];
const WALL_CLIPS = ['ai0', 'ai1', 'ai2', 'ai3', 'w00', 'w01', 'w02', 'w03', 'w04', 'w05', 'w06', 'w07', 'w08', 'w09', 'w10', 'w11'];
let wallLogos = null, wallNums = [], wallDeck = [], wallTick = 0, wallSeen = false;
/* every screen on the wall shows something different: one deck of logos, works, numbers, slogans and clips, dealt without repeats */
function wallItems() { const it = [];
  (wallLogos || WALL_LOGOS).forEach(l => it.push(['logo', l])); for (let i = 0; i < 60; i++) it.push(['work', i]);
  WALL_ADS.ar.forEach((_, i) => it.push(['ad', i])); wallNums.forEach((_, i) => it.push(['num', i])); WALL_CLIPS.forEach(v => it.push(['clip', v]));
  for (let i = it.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [it[i], it[j]] = [it[j], it[i]]; } return it; }
function wallNext() { const w = $('#heroWall'), clips = w ? w.querySelectorAll('video').length : 0;
  for (let n = 0; n < 200; n++) { if (!wallDeck.length) wallDeck = wallItems(); const x = wallDeck.pop();
    if (x[0] === 'clip' && clips >= 2) continue; if (w && w.querySelector(`[data-item="${x.join(':')}"]`)) continue; return x; }
  return ['ad', 0]; }
function wallHtml(x) { const [k, v] = x;
  if (k === 'logo') return `<img class="ws-logo" src="a/logos/${escH(v)}.webp" alt="">`;
  if (k === 'work') return `<img src="a/wt/${v}.webp" alt="">`;
  if (k === 'clip') return `<video src="a/v/${v}.mp4" muted playsinline autoplay loop></video>`;
  if (k === 'num') { const n = wallNums[v]; return n ? `<b class="ws-num"><small>${escH(n[0])}</small>${nf(n[1])}<small>${T('وصول', 'reach')}</small></b>` : `<b class="ws-num">370+<small>${T('علامة تجارية', 'brands')}</small></b>`; }
  return `<b class="ws-ad">${escH(WALL_ADS[lang][v] || WALL_ADS[lang][0])}</b>`; }
function wallShow(b, x, quiet) { if (!quiet) sfx(Math.random() < .5 ? 'zap' : 'tshh');
  b.dataset.item = x.join(':'); b.dataset.k = x[0];
  b.innerHTML = `<span class="ws-in">${wallHtml(x)}</span><i class="ws-snow"></i>`; b.classList.add('on');
  const v = b.querySelector('video'); if (v) v.play().catch(() => {}); }
function buildWall() { const old = $('#heroWall'); if (old) old.remove(); clearInterval(wallTick); if (!L || !L.era || !WALLS[L.era]) return;
  const w = document.createElement('div'); w.id = 'heroWall'; w.className = 'hwall'; stage.insertBefore(w, objs);
  const bs = (WALLS[L.era][lay] || []).map(([x0, y0, x1, y1], i) => { const b = document.createElement('button'); b.className = 'wscr'; b.setAttribute('aria-label', T('شاشة', 'Screen') + ' ' + (i + 1));
    b.style.cssText = `left:${x0 / L.W * 100}%;top:${y0 / L.H * 100}%;width:${(x1 - x0) / L.W * 100}%;height:${(y1 - y0) / L.H * 100}%`;
    b.addEventListener('click', () => { ac(); wallShow(b, wallNext()); }); w.appendChild(b); return b; });
  const fill = () => bs.forEach((b, i) => setTimeout(() => { if (b.isConnected) wallShow(b, wallNext(), true); }, 60 * i));
  if (!wallLogos) fetch('a/logos/list.json').then(r => r.ok ? r.json() : null).then(x => { wallLogos = x || WALL_LOGOS; wallDeck = []; fill(); }).catch(() => { wallLogos = WALL_LOGOS; fill(); });
  else fill();
  /* one screen changes channel every few seconds, only while the hero is on screen */
  wallTick = setInterval(() => { if (!bs.length || document.hidden || root.dataset.motion === 'still' || stage.getBoundingClientRect().bottom < 0) return;
    const b = bs[Math.floor(Math.random() * bs.length)]; if (b.isConnected) wallShow(b, wallNext(), true); }, 2600);
  if (!wallSeen) { wallSeen = true; setTimeout(() => { try { planetFeed().then(d => { if (d && d.insights) { wallNums = d.insights.slice(0, 8).map(x => [x.client, x.reach]); wallDeck = []; } }); } catch (e) {} }, 1500); } }
/* each era's devices have their own sounds */
function eraSnd(kind) { if (!kind || !L || !L.era || !soundOn) return; const n = 'sfx/era/' + L.era + '-' + kind; loadR(n).then(b => { if (b) { const p = radPlay(b, .7, false); if (p) setTimeout(() => { try { p.s.stop(); } catch (e) {} }, 4500); } }); }
addEventListener('resize', buildDesk);
new MutationObserver(() => { const was = deskKey; buildDesk(); if (deskKey !== was && was) { eraSnd('dev'); dispatchEvent(new Event('resize')); } }).observe(root, { attributes: true, attributeFilter: ['data-era'] });
buildDesk();
document.fonts && document.fonts.ready.then(paintLight);
$('#deskBase').addEventListener('load', stageFit);
$('#tVhs').addEventListener('click', e => { const on = document.body.classList.toggle('vhs'); e.currentTarget.classList.toggle('on', on); sfx('zap'); });
/* AI scan: a scanner bar sweeps the desk and redraws it as a blueprint */
let scanOn = false, scanAnim = null;
$('#tScan').addEventListener('click', e => {
  scanOn = !scanOn; e.currentTarget.classList.toggle('on', scanOn); sfx('zap'); objs.classList.toggle('scanned', scanOn);
  const sk = $('#deskSk'), bar = $('#scanbar'); cancelAnimationFrame(scanAnim);
  const from = scanOn ? 100 : 0, to = scanOn ? 0 : 100, st = performance.now(), D = reduce ? 1 : 1400;
  bar.style.opacity = 1;
  const f = now => { const k = Math.min(1, (now - st) / D), e2 = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2, p = from + (to - from) * e2;
    sk.style.clipPath = `inset(0 0 0 ${p}%)`; bar.style.left = p + '%';
    if (k < 1) scanAnim = requestAnimationFrame(f); else bar.style.opacity = 0; };
  scanAnim = requestAnimationFrame(f);
});
/* timecode */
const tc = $('#tc'), start = performance.now();
setInterval(() => { const s = (performance.now() - start) / 1000, f = Math.floor((s % 1) * 25), p = n => String(n).padStart(2, '0');
  tc.textContent = `REC ● ${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(Math.floor(s) % 60)}:${p(f)}`;
  $('#fTime').textContent = `${p(Math.floor(s / 60))}:${p(Math.floor(s) % 60)}`; }, 120);
/* hero title glitch now and then */
setInterval(() => { if (document.hidden || reduce) return; const h = $('#heroTitle'); h.classList.remove('zap'); void h.offsetWidth; h.classList.add('zap'); }, 5200);

/* ================= ticker ================= */
const TICK = {
  ar: { tip: ['نصيحة: انشر في الوقت الذي يتصفّح فيه جمهورك، لا في وقت فراغك', 'نصيحة: أول 3 ثوانٍ من الفيديو تقرر إن كان سيُشاهَد', 'نصيحة: ردّك على التعليقات خلال ساعة يضاعف التفاعل', 'نصيحة: صورة منتج حقيقية تبيع أكثر من صورة مثالية', 'نصيحة: إعلان واحد واضح أفضل من خمسة مزدحمة', 'نصيحة: اجعل زر واتساب على بُعد لمسة واحدة'],
    fact: ['رقم اليوم: +370 علامة تجارية عملت معنا', 'رقم اليوم: الفيديو القصير يحقق أعلى وصول على إنستغرام', 'رقم اليوم: موقعك يجب أن يفتح في أقل من 3 ثوانٍ', 'رقم اليوم: 8 خدمات تحت سقف واحد'],
    svc: ['خدماتنا: استراتيجية التسويق', 'خدماتنا: إدارة منصات التواصل', 'خدماتنا: الهوية البصرية', 'خدماتنا: فيديو بالذكاء الاصطناعي', 'خدماتنا: الحملات الممولة', 'خدماتنا: المواقع والمتاجر', 'خدماتنا: أنظمة ERP و CRM', 'خدماتنا: تصوير المنتجات'],
    cta: ['احجز استشارة مجانية عبر واتساب', 'بلانيت كرييتيف ماركتينج · على الهواء الآن'] ,
    tag: { tip: 'نصيحة', fact: 'رقم', svc: 'خدمة', cta: 'على الهواء', live: 'عاجل', new: 'جديد' } },
  en: { tip: ['Tip: post when your audience scrolls, not when you are free', 'Tip: the first 3 seconds decide if a video is watched', 'Tip: answering comments within an hour doubles engagement', 'Tip: a real product photo sells more than a perfect one', 'Tip: one clear ad beats five crowded ones', 'Tip: keep WhatsApp one tap away'],
    fact: ['Number of the day: 370+ brands worked with us', 'Number of the day: short video gets the highest reach on Instagram', 'Number of the day: your site should open in under 3 seconds', 'Number of the day: 8 services under one roof'],
    svc: ['Services: marketing strategy', 'Services: social media management', 'Services: branding', 'Services: AI video', 'Services: paid campaigns', 'Services: websites & stores', 'Services: ERP & CRM systems', 'Services: product photography'],
    cta: ['Book a free consult on WhatsApp', 'Planet Creative Marketing · on air now'],
    tag: { tip: 'Tip', fact: 'Data', svc: 'Service', cta: 'On air', live: 'Breaking', new: 'New' } } };
let tickLive = [];
function buildTicker() {
  const P = TICK[lang], rows = [];
  if (customTicker && customTicker[lang].length) customTicker[lang].forEach(t => rows.push(['cta', t]));
  const pools = ['live', 'tip', 'svc', 'fact', 'new', 'cta'].map(k => (k === 'live' || k === 'new' ? tickLive.filter(x => x[0] === k).map(x => x[1]) : P[k].slice().sort(() => Math.random() - .5)).map(t => [k, t]));
  for (let i = 0; rows.length < 40 && pools.some(p => p.length); i++) { const p = pools[i % pools.length]; if (p.length) rows.push(p.shift()); }
  const html = rows.map(([k, t]) => `<span class="tk-${k}"><b class="tk">${escH(P.tag[k])}</b>${escH(t)}</span>`).join('');
  const tr = $('#ticker'); tr.innerHTML = html + html; tr.style.setProperty('--tkd', Math.max(60, rows.length * 7) + 's');
}

/* ================= Planet CRM live feed: one fetch for TV, wall, cinema, radio, guide ================= */
const FEED_URL = 'https://crm.theplanetco.com/api/public/site-feed';
let feedP = null;
/* light copies of CRM work (the originals are 13-81 MB and stay black on phones): a/cv/<id>.mp4 (first 20 s) + <id>.jpg */
const CV = new Set(["C0AC6DZ1D4N-1795703616.770739-F0CN2KNE38Q", "hub-ch-mxraq4vtp3u449-sn-mxyl7ufx-9we2cb-0", "hub-ch-mxraq4vtp3u449-sn-my05hh0m-dt22fp-0", "hub-ch-mxraq4vtp3u449-sn-my1mafhf-igwqr0-0", "hub-ch-mxraq4vtp3u449-sn-my5ohw9j-0p2x5l-0", "hub-ch-mxraq4vtp3u449-sn-my5pasgz-bwkwow-0", "hub-sl-C0950DH021Z-sn-mxyqmfw0-jfmhun-0", "hub-sl-C0952EX71HU-sn-mxolib47-7hz3b8-0", "hub-sl-C0952EX71HU-sn-mxopdy9f-ucd72s-0", "hub-sl-C0957JC33B6-sn-mxq2l8og-4l5ucf-0", "hub-sl-C0957JC33B6-sn-mxq4p97f-t33pad-0", "hub-sl-C0957JC33B6-sn-mxvrj0cx-evlrf1-0", "hub-sl-C0957JC33B6-sn-my1c8jjo-z4xmz8-0", "hub-sl-C095U1QBY2U-sn-mxoq0kx7-agzm2t-0", "hub-sl-C095U1QBY2U-sn-mxrfge31-gxaora-0", "hub-sl-C09LH5ASURJ-sn-mxlugokl-wgcn9c-0", "hub-sl-C0A6915DXHN-sn-mxvsxg6u-atabg0-0", "hub-sl-C0A6915DXHN-sn-mxx7iwnh-htxn68-0", "hub-sl-C0A71NC5PU1-sn-mxolbj0s-u0c5so-0", "hub-sl-C0A71NC5PU1-sn-mxomx1tl-bevfko-0", "hub-sl-C0AJFRNU86N-sn-mxwzq3a4-6pqrcu-0", "hub-sl-C0AJFRNU86N-sn-mxxb9pea-vappnh-0", "hub-sl-C0AJFRNU86N-sn-mxxceek9-uwqiop-0", "hub-sl-C0AJFRNU86N-sn-my71veky-vvnuad-0", "hub-sl-C0AK9U5F508-sn-mx62wxu4-mw3t00-0", "hub-sl-C0AK9U5F508-sn-mxon1g0s-xf29uw-0", "hub-sl-C0AK9U5F508-sn-mxq5qrf4-n82jal-0", "hub-sl-C0AK9U5F508-sn-mxvv3npr-j62a02-0", "hub-sl-C0AKNA46318-sn-mxype9p7-zxpnfy-0", "hub-sl-C0AKNA46318-sn-mxzxcadb-tiis00-0", "hub-sl-C0AKNA46318-sn-my5omn97-zcqmp5-0", "hub-sl-C0AKNA46318-sn-my5rf2mi-i7oyvq-0", "hub-sl-C0AKNA46318-sn-my5srm6e-rkvkmj-0", "hub-sl-C0AKNA46318-sn-my9ue58v-h859fp-0", "hub-sl-C0AN9P03P8F-sn-mxvm1cyj-3szwqe-0", "hub-sl-C0AN9P03P8F-sn-my1f26ch-xho2r7-0", "hub-sl-C0BC3JENCV7-sn-mx61vntf-jnluzc-0", "hub-sl-C0BC3JENCV7-sn-mxvxzo0j-gqhs9i-0", "hub-sl-C0BC3JENCV7-sn-mxx8enbx-xpgaym-0", "hub-sl-C0BC3JENCV7-sn-my1d8det-qh1xbb-0", "hub-sl-C0BMDU22K5X-sn-mxls5msz-6jkv3y-0", "hub-sl-C0BMDU22K5X-sn-mxlv64vd-b2g29y-0", "hub-sl-C0BMDU22K5X-sn-mxvnbr5c-l1nvy6-0", "hub-sl-C0BMDU22K5X-sn-my0yzb7k-y9m0p3-0", "hub-sl-C0BMNN051LK-sn-mxyflerp-w1o5bq-0", "hub-sl-C0BMNN051LK-sn-mxygl6em-5699ze-0", "hub-sl-C0BMNN051LK-sn-mxyn5v4q-0xqdq6-0", "hub-sl-C0CGKA9RN91-sn-mxrc8lbx-5q7arw-0", "hub-sl-C0CGKA9RN91-sn-mxygkez1-mzvn2v-0", "hub-sl-C0CGKA9RN91-sn-mxyhn5bb-5z4ol6-0", "hub-sl-C0CGKA9RN91-sn-mxyi1v36-hz4app-0", "hub-sl-C0CHV2BHZ34-sn-mxnbqvyq-nlo4hq-0", "hub-sl-C0CHV2BHZ34-sn-mxnc4e2c-ebxa66-0", "hub-sl-C0CHV2BHZ34-sn-mxrlmq69-7ef05e-0", "hub-sl-C0CHV2BHZ34-sn-mxzzgwzm-fjlcfd-0", "hub-sl-C0CL0PRRWSD-sn-my1qn1ps-gq8t2v-0", "hub-sl-C0CL0PRRWSD-sn-my5p8684-de3mma-0", "hub-sl-C0CL0PRRWSD-sn-my5rhcyu-cw1vq1-0", "hub-sl-C0CL0PRRWSD-sn-my5rhice-8xsws8-0", "hub-sl-C0CL0PRRWSD-sn-my8ekimi-y32mgv-0"]), CVORIG = {};
const cvLocal = d => { if (d && d.works) d.works.forEach(w => { if (!CV.has(w.id)) return; const k = 'a/cv/' + w.id;
  if (w.cover) { CVORIG[k + '.jpg'] = w.cover; w.cover = k + '.jpg'; } if (w.kind === 'video' && w.video) { CVORIG[k + '.mp4'] = w.video; w.video = k + '.mp4'; } }); return d; };
/* a missing light copy falls back to the CRM original */
document.addEventListener('error', e => { const t = e.target; if (!t || !/^(VIDEO|IMG|SOURCE)$/.test(t.tagName)) return; const src = t.getAttribute('src') || '', m = src.match(/a\/cv\/[^?#]+/); if (m && CVORIG[m[0]]) t.src = CVORIG[m[0]];
  const po = t.getAttribute && t.getAttribute('poster'), pm = po && po.match(/a\/cv\/[^?#]+/); if (pm && CVORIG[pm[0]] && t.tagName === 'VIDEO' && !m) t.poster = CVORIG[pm[0]]; }, true);
const planetFeed = () => feedP || (feedP = fetch(FEED_URL, { cache: 'no-store' }).then(r => r.ok ? r.json() : Promise.reject()).catch(() => fetch('a/feed-snap.json').then(r => r.json())).then(cvLocal).catch(() => null));
const escH = x => String(x == null ? '' : x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeU = u => /^(https:\/\/|a\/cv\/)/.test(u || '') ? escH(u) : '';
const nf = n => n == null ? '' : Math.round(n).toLocaleString('en-US');
const agoT = d => { const n = Math.round((Date.now() - new Date(d + 'T12:00:00')) / 864e5); return n <= 0 ? T('اليوم', 'today') : n === 1 ? T('أمس', 'yesterday') : n === 2 ? T('قبل يومين', '2 days ago') : n <= 10 ? T(`قبل ${n} أيام`, `${n} days ago`) : T(`قبل ${n} يومًا`, `${n} days ago`); };
const upT = c => !(c > 0) ? '' : c >= 1000 ? ` (×${Math.round(1 + c / 100)})` : ` (+${Math.round(c * 10) / 10}%)`;
const ckey = x => String(x || '').toLowerCase().replace(/^(al|el)[- ]?/, '').replace(/[^a-z]/g, '')
  .replace(/^zayt/, 'zait').replace(/^qidr/, 'qedr').replace(/^shawa(?!w)/, 'shaww').replace(/^hnaif/, 'hanif').replace(/^belalhanif/, 'hanif').slice(0, 5);
/* public names: some CRM «brand» fields hold the owner's name, so these brands get their own Arabic name */
const AR_FIX = { lorya: 'لوريا', tadaw: 'تداوي', fly: 'فلاي 29', hanif: 'حنيف للسياحة والسفر', mavir: 'مافي العقارية', impla: 'إمبلانت جيت', maest: 'مايسترو', smart: 'سمارتيفا', bjewe: 'بي جويلد', tasty: 'تيستي بايتس', gms: 'جي إم إس', shaww: 'الشوَّا' };
const EN_FIX = { 'Hnaif Travel': 'Hanif Travel', 'Dantel Curtain': 'Dantel Curtains', 'Shawwa Restaurant': 'Al Shawwa' };
const IND_EN = { 'طبي / عيادات': 'Medical clinics', 'تجاري / براند': 'Commercial brand', 'مطاعم وكافيهات': 'Restaurants & cafés', 'عقارات': 'Real estate', 'الأغذية والمشروبات': 'Food & beverage', 'سياحة وسفر': 'Travel & tourism', 'خدمات مهنية': 'Professional services', 'طبي / صحي': 'Healthcare', 'طب أسنان': 'Dentistry', 'تجاري / خدمات': 'Commercial services', 'تكنولوجيا': 'Technology', 'الستائر والديكور': 'Curtains & décor', 'الامن والحماية': 'Security services', 'تنظيف الملابس والسجاد والمفروشات': 'Laundry & dry cleaning', 'حوكمة الشركات والخدمات المؤسسية': 'Corporate services', 'البرمجة والتطوير': 'Software development', 'مطعم': 'Restaurant', 'ستائر وديكورات': 'Curtains & décor', 'براند - هوم ميد': 'Home-made brand', 'فيديوهات أنيميشن ذكاء صناعي': 'AI animation videos', 'مطاعم': 'Restaurants', 'تطبيق تاكسي': 'Taxi app', 'الأمن السيبراني': 'Cybersecurity', 'تطبيق توصيل': 'Delivery app', 'العطور والزهور والهدايا': 'Perfume, flowers & gifts', 'أكل منزلي': 'Home cooking', 'معرض موبايلات': 'Mobile phone store', 'فساتين زفاف وسهرة وخياطة': 'Bridal & evening wear' };
const IND_AR = { 'Retail – Fashion & Accessories': 'أزياء وإكسسوارات', FMCG: 'سلع استهلاكية سريعة', Radiology: 'أشعة وتشخيص', 'Beauty Lounge': 'صالون تجميل' };
const CLOGO = new Set(['cl-001','cl-002','cl-003','cl-004','cl-005','cl-006','cl-007','cl-008','cl-009','cl-011','cl-012','cl-013','cl-014','cl-015','cl-016','cl-017','cl-018','cl-new-1786863445023','cl-new-1788162381520','cl-new-1789027452997','cl-new-1789028129640','cl-new-1789632548920','cl-new-1789970833788','cl-new-1790148215838','cl-new-1790575814644','cl-new-1794204396527','cl-new-1794725482974','cl-new-1795336778189','cl-new-1797489638641','cl-new-1798132495523','cl-sched-alashi','cl-sched-ananas','cl-sched-gms','cl-sched-qedra','cl-sched-scanalyze','cl-sched-unitedinvestment','cl-sched-wakeelak']);
const logoOf = c => c && CLOGO.has(c.id) ? `a/clogos/${c.id}.webp` : (c && /^https:\/\//.test(c.logoUrl || '') ? c.logoUrl : '');
const indOf = c => { const i = (c && c.industry) || ''; return lang === 'ar' ? (IND_AR[i] || i) : (IND_EN[i] || i); };
const crmClient = (d, n) => { const k = ckey(n); return ((d && d.clients) || []).find(c => ckey(c.name) === k); };
const pubName = (c, fallback) => { if (!c) return fallback || ''; const k = ckey(c.name); return lang === 'ar' ? (AR_FIX[k] || c.brand || c.name) : (EN_FIX[c.name] || c.name); };

/* ================= ON AIR: channels ================= */
const CH = [
  { v: 'a/v/ai0.mp4', ar: ['إنتاج بالذكاء الاصطناعي', 'فيديوهات وصور إعلانية بالذكاء الاصطناعي بجودة سينمائية، أسرع وأقل تكلفة من التصوير التقليدي، دون التنازل عن الإتقان.', ['فيديو بالذكاء الاصطناعي', 'صور المنتجات', 'الرسوم المتحركة', 'التعليق الصوتي']], en: ['AI production', 'Cinema-grade ad films and visuals made with AI: faster and leaner than a classic shoot, with no shortcut on craft.', ['AI video', 'Product visuals', 'Motion graphics', 'Voice-over']] },
  { v: 'a/v/ai1.mp4', ar: ['إعلانات تُشاهَد', 'نكتب الفكرة، ونرسم القصة المصورة، وننتج الإعلان ونجهّزه لكل منصة بمقاسها الصحيح.', ['الفكرة والنص', 'القصة المصورة', 'الإنتاج', 'نسخة لكل منصة']], en: ['Ads people watch', 'We write the idea, board it, produce the spot and cut it for every platform.', ['Idea & script', 'Storyboard', 'Production', 'Platform cuts']] },
  { v: 'a/v/ai2.mp4', ar: ['المحتوى ومنصات التواصل', 'خطة محتوى شهرية، وتصاميم ومقاطع قصيرة، ونشر ومتابعة وتفاعل مع الجمهور. حساباتك نشطة كل يوم.', ['خطة شهرية', 'مقاطع قصيرة', 'منشورات متعددة', 'إدارة الصفحات']], en: ['Content & social', 'A monthly plan, designs and reels, posting, community replies. Your accounts stay alive every day.', ['Monthly plan', 'Reels', 'Carousels', 'Page management']] },
  { v: 'a/v/ai3.mp4', ar: ['حملات أداء', 'إعلانات ممولة على ميتا وجوجل وتيك توك، نقيس كل جنيه ونحسّن الأداء أسبوعيًا حتى تتحقق النتائج.', ['ميتا', 'جوجل', 'تيك توك', 'تقارير أسبوعية']], en: ['Performance ads', 'Paid campaigns on Meta, Google and TikTok. We track every pound and optimise weekly until it pays.', ['Meta', 'Google', 'TikTok', 'Weekly reports']] },
  { v: 'a/v/w05.mp4', ar: ['الهوية البصرية', 'اسم، وشعار، وألوان، وخطوط، ودليل استخدام. هوية تُعرَف من بعيد وتدوم سنوات.', ['الشعار', 'دليل الهوية', 'التغليف', 'المطبوعات']], en: ['Branding & identity', 'Name, logo, colours, type and a usage guide. An identity people spot from afar and that lasts for years.', ['Logo', 'Brand guide', 'Packaging', 'Stationery']] },
  { v: 'a/v/w02.mp4', ar: ['مواقع وتطبيقات', 'مواقع ومتاجر وتطبيقات بالعربية والإنجليزية، سريعة وأنيقة، مع لوحة تحكم تعدّل منها بنفسك.', ['مواقع', 'متاجر', 'تطبيقات', 'لوحة تحكم']], en: ['Websites & apps', 'Arabic and English sites, stores and apps: fast, beautiful, with a dashboard you edit yourself.', ['Websites', 'Stores', 'Apps', 'Dashboard']] },
  { v: 'a/v/w07.mp4', ar: ['تصوير وإنتاج', 'تصوير المنتجات والأطعمة وأفلام العلامة، باستوديو متكامل وفريق يرافقك من الفكرة حتى المونتاج.', ['تصوير المنتجات', 'فيلم العلامة', 'المونتاج', 'معالجة الألوان']], en: ['Photo & video shoots', 'Product, food and brand shoots: a full studio crew from idea to final edit.', ['Product shoots', 'Brand film', 'Editing', 'Colour']] },
  { v: 'a/v/w00.mp4', ar: ['إعلانات خارجية', 'لوحات طرقية وشاشات المراكز التجارية والمحطات. نصمم ونجهّز الملفات وننسّق مع مواقع العرض.', ['لوحات طرقية', 'شاشات رقمية', 'مراكز تجارية', 'مطارات ومحطات']], en: ['Outdoor & DOOH', 'Billboards, mall screens and stations. We design, prep the files and coordinate placements.', ['Billboards', 'Digital screens', 'Malls', 'Airports & stations']] },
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
function zap(ms = 380) { noiseUntil = performance.now() + ms; tvScreen.classList.add('zap'); drawNoise(); if (ms < 1000) sfx('zap'); }
let osdT, swapT;
function setChannel(n, quiet) {
  const N = CH.length;
  if (n === -1) { /* channel zero: test card */
    ch = -1; zap(); tvAudioStop(); $('#testcard').hidden = false; tvVid.pause(); osd.textContent = 'CH 00'; osd.classList.add('show');
    renderChannel(-1); secret('test'); return;
  }
  if (ch >= 0 && tvVid.currentSrc && !isNaN(tvVid.currentTime)) TVPOS['v' + ch] = tvVid.currentTime;
  ch = ((n % N) + N) % N; $('#testcard').hidden = true;
  tvAudioStop(); if (!quiet) { zap(1000); if (Math.random() < .35) sfx('tshh'); else fxLoad(FXV.fm).then(b => { if (b && soundOn) radPlay(b, .3, false, Math.random() * b.duration * .3, .85 + Math.random() * .35); }); tvVid.pause(); }
  clearTimeout(swapT); swapT = setTimeout(() => { tvVid.poster = CH[ch].poster || ''; tvVid.classList.toggle('logo', !!CH[ch].logo); if (CH[ch].v) { const at = TVPOS['v' + ch]; tvVid.src = CH[ch].v; if (at) tvVid.addEventListener('loadedmetadata', () => { try { tvVid.currentTime = at % (tvVid.duration || 1e9); } catch (e) {} }, { once: true }); tvVid.play().catch(() => {}); } else { tvVid.removeAttribute('src'); tvVid.load(); } tvAudio(); }, quiet ? 0 : 900);
  osd.textContent = 'CH ' + String(ch + 1).padStart(2, '0') + (CH[ch].live ? ' · LIVE' : ''); osd.classList.add('show'); clearTimeout(osdT); osdT = setTimeout(() => osd.classList.remove('show'), 2200);
  seen.add(ch); ls.set('chs', [...seen]); $('#fCh').textContent = seen.size;
  renderChannel(ch); renderRemote();
}
function renderChannel(n, noAnim) {
  const g = $('.guide-now');
  if (n === -1) { $('#chNo').textContent = 'CH 00 · TEST'; $('#chTitle').textContent = T('إشارة اختبار', 'Test signal'); $('#chText').textContent = T('وجدتَ القناة المخفية. لا بث هنا… سوى أن فريق بلانيت يعمل على مدار 24 ساعة.', 'You found the hidden channel. Nothing on air here, except a Planet team that never switches off.'); $('#chTags').innerHTML = ''; }
  else { const c = CH[n][lang]; $('#chNo').textContent = 'CH ' + String(n + 1).padStart(2, '0'); $('#chTitle').textContent = c[0]; $('#chText').textContent = c[1]; $('#chTags').innerHTML = c[2].map(t => `<li>${escH(t)}</li>`).join('') + (CH[n].file ? `<li class="ch-file"><button type="button" data-f="${escH(CH[n].file)}">${T('ملف العميل', 'Client file')}</button></li>` : ''); }
  if (!noAnim) { g.classList.remove('swap'); void g.offsetWidth; g.classList.add('swap'); }
}
function renderRemote() {
  /* services first, then the live client channels, each under its own heading */
  const rmB = (c, i) => `<li><button class="${i === ch ? 'on' : ''}${c.live ? ' live' : ''}" data-i="${i}">${String(i + 1).padStart(2, '0')}<small>${escH(c.live ? c[lang][0] : c[lang][0].split(' ')[0])}</small>${c.news ? '<i class="rm-news">NEWS</i>' : ''}</button></li>`;
  const svc = CH.map((c, i) => [c, i]).filter(([c]) => !c.live), lv = CH.map((c, i) => [c, i]).filter(([c]) => c.live);
  $('#remote').innerHTML = `<li class="rm-h">${lang === 'ar' ? 'خدماتنا' : 'Our services'}</li>` + svc.map(([c, i]) => rmB(c, i)).join('')
    + (lv.length ? `<li class="rm-h">${lang === 'ar' ? 'من أعمال عملائنا' : 'From our clients'}</li>` + lv.map(([c, i]) => rmB(c, i)).join('') : '');
  $$('#remote button').forEach(b => b.addEventListener('click', () => { sfx('click'); lastTouch = Date.now(); setChannel(+b.dataset.i); }));
  const on = $('#remote button.on'); if (on) { const r = $('#remote'); r.scrollTop = on.offsetTop - r.offsetTop - r.clientHeight / 2 + on.offsetHeight / 2; }
}
$('#chTags').addEventListener('click', e => { const b = e.target.closest('.ch-file button'); if (b && window.openClientFile) { sfx('click'); lastTouch = Date.now(); window.openClientFile(b.dataset.f); } });
let knobRot = 0, knobClicks = 0, knobT, lastTouch = 0;
const knobHit = el => { el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit'); setTimeout(() => el.classList.remove('hit'), 180); };
$('#knobCh').addEventListener('click', e => { knobHit(e.currentTarget); knobRot += 45; e.currentTarget.style.transform = `rotate(${knobRot}deg)`; sfx('detent'); lastTouch = Date.now();
  /* three fast turns past the last channel lands on channel zero */
  knobClicks++; clearTimeout(knobT); knobT = setTimeout(() => knobClicks = 0, 900);
  if (knobClicks >= 5) { knobClicks = 0; setChannel(-1); return; }
  setChannel(ch + 1); });
$('#knobPrev').addEventListener('click', e => { knobHit(e.currentTarget); knobRot -= 45; e.currentTarget.style.transform = `rotate(${knobRot}deg)`; sfx('detent'); lastTouch = Date.now(); setChannel(ch <= 0 ? -1 : ch - 1); });
let tvVisible = false;
/* sound on the TV: client videos keep their own audio; the silent service clips get a presenter and a bed */
const TV_BED = ['1023', '883', '987', '1059', '919', '951', '973', '1011'], TVA = { bed: null, vo: null, key: '', talking: false, at: 0 };
const TVPOS = {};
function tvAudioStop() { if (TVA.key && AC) { const now = AC.currentTime; TVPOS[TVA.key] = { vo: TVA.vo ? now - TVA.vo.t0 : (TVPOS[TVA.key] || {}).done ? -1 : 0, bed: TVA.bed ? now - TVA.bed.t0 : 0, done: !TVA.vo && TVA.bed ? 1 : 0 }; } radFade(TVA.bed); radFade(TVA.vo); TVA.bed = TVA.vo = null; TVA.key = ''; TVA.talking = false; }
function tvAudio() { tvAudioStop(); TVA.at = Date.now(); const n = ch; if (n < 0 || !soundOn || !tvVisible || !CH[n]) { tvVid.muted = true; return; }
  if (CH[n].live) { tvVid.muted = false; tvVid.volume = 1; tvVid.play().catch(() => { tvVid.muted = true; tvVid.play().catch(() => {}); }); return; }
  tvVid.muted = true; if (n >= TV_BED.length) return; const key = n + lang; TVA.key = key;
  Promise.all([loadR('rd/bed-' + TV_BED[n]), loadR('rd/tv-' + lang + '-' + n)]).then(([bb, vb]) => { if (TVA.key !== key || ch !== n || !soundOn || !tvVisible) return;
    const P = TVPOS[key], said = P && (P.done || P.vo < 0); TVA.bed = radPlay(bb, vb && !said ? .18 : .35, true, P ? P.bed : Math.random() * (bb ? bb.duration : 0)); if (vb && !said) { TVA.vo = radPlay(vb, .95, false, P ? P.vo : 0); if (TVA.vo) { TVA.talking = true; TVA.vo.s.onended = () => { if (TVA.key !== key) return; TVA.vo = null; TVA.talking = false; if (TVA.bed && AC) TVA.bed.g.gain.linearRampToValueAtTime(.35, AC.currentTime + 1); }; } } }); }
/* the dial turns by itself every few seconds: detent clicks, one second of static, next channel */
setInterval(() => { if (!tvVisible || document.hidden || Date.now() - lastTouch < 15000 || ch < 0 || root.dataset.motion === 'still') return;
  if (TVA.talking || (soundOn && !tvVid.muted && Date.now() - TVA.at < 19000)) return;
  knobRot += 45; knobHit($('#knobCh')); $('#knobCh').style.transform = `rotate(${knobRot}deg)`; sfx('detent'); setChannel(ch + 1); }, 9000);
new IntersectionObserver(([en]) => { tvVisible = en.isIntersecting; if (tvVisible) { if (!tvVid.src) setChannel(0, true); else if (ch >= 0) { tvVid.play().catch(() => {}); tvAudio(); } } else { tvVid.pause(); tvAudioStop(); } }, { threshold: .25 }).observe($('#tvset'));
$('#fCh').textContent = seen.size;

/* ================= TV wall ================= */
const WALL = [ /* x,y,w,h in % of the wall picture, from the keyed screens */
  [14.17, 13.61, 11.99, 16.6], [34.08, 14.39, 11.99, 16.73], [53.27, 13.67, 11.45, 15.69], [72.89, 13.48, 12.65, 17.71],
  [11.85, 38.74, 12.86, 17.84], [32.85, 39.39, 12.61, 17.77], [52.65, 37.7, 13.7, 18.82], [73.84, 39.78, 12.9, 18.1],
  [10.32, 66.02, 13.52, 19.01], [32.81, 66.93, 12.79, 18.16], [52.62, 65.82, 14.06, 19.6], [74.45, 66.41, 13.66, 19.01]];
const WM = [
  ['v', 'w01', 'إعلان في محطة حافلات ليلًا', 'Night bus-shelter ad'], ['i', 'm03', 'قائمة طعام رقمية لمطعم', 'Digital restaurant menu'], ['v', 'w03', 'محتوى تواصل لمطعم على السطح', 'Rooftop restaurant social'], ['i', 'm09', 'محتوى تواصل لمشروب طاقة', 'Energy drink social'],
  ['i', 'm08', 'ملصق في المترو', 'Metro poster'], ['v', 'w04', 'شاشات مركز تجاري', 'Mall screens'], ['i', 'm05', 'هوية بلانيت', 'Planet identity'], ['v', 'w06', 'عرض موقع ونظام لعميل', 'Website & system pitch'],
  ['i', 'm13', 'واجهة متجر وحملة افتتاح', 'Shopfront launch campaign'], ['v', 'w08', 'شاشة في المطار', 'Airport screen'], ['i', 'm17', 'كتالوج أطعمة', 'Food catalogue'], ['v', 'w11', 'استوديو بلانيت', 'Planet studio']];
const wallS = $('#wallScreens'), cap = $('#wallCap');
WALL.forEach((r, i) => {
  const [k, f, ar, en] = WM[i], d = document.createElement('div'); d.className = 'scr';
  d.style.cssText = `left:${r[0] - .4}%;top:${r[1] - .4}%;width:${r[2] + .8}%;height:${r[3] + .8}%`;
  d.innerHTML = k === 'v' ? `<video src="a/v/${f}.mp4" muted playsinline loop preload="none"></video>` : `<img src="a/w/${f}.webp" alt="" loading="lazy">`;
  d.dataset.i = i; wallS.appendChild(d);
  const hot = document.createElement('button'); hot.className = 'hot'; hot.style.cssText = d.style.cssText; hot.setAttribute('aria-label', en);
  $('#wallbox').appendChild(hot);
  hot.addEventListener('mouseenter', () => { const m = WM[i]; d.classList.add('hov'); cap.textContent = (lang === 'ar' ? m[2] : m[3]); cap.classList.add('show'); sfx('tick'); });
  hot.addEventListener('mouseleave', () => cap.classList.remove('show'));
  hot.addEventListener('click', () => { const m = WM[i]; openModal(m[0], m[1], lang === 'ar' ? m[2] : m[3]); });
});
new IntersectionObserver(([en]) => { $$('#wallScreens video').forEach(v => en.isIntersecting ? (v.preload = 'auto', v.play().catch(() => {})) : v.pause()); }, { threshold: .15 }).observe($('#wallbox'));
/* stats count-up */
new IntersectionObserver((es, o) => es.forEach(e => { if (!e.isIntersecting) return; o.disconnect();
  $$('#stats b').forEach(b => { const N = +b.dataset.count, st = performance.now(); const f = now => { const k = Math.min(1, (now - st) / 1600); b.textContent = Math.round(N * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); }); }), { threshold: .4 }).observe($('#stats'));
/* modal */
function openModal(k, f, c) {
  const m = $('#modal'), v = $('#mVid'), im = $('#mImg'); m.hidden = false; sfx('zap');
  if (k === 'L') { if (f.video) { v.hidden = false; im.hidden = true; v.src = f.video; v.muted = !soundOn; v.play().catch(() => {}); } else { v.pause(); v.removeAttribute('src'); v.hidden = true; im.hidden = false; im.src = f.cover; } }
  else if (k === 'v') { v.hidden = false; im.hidden = true; v.src = `a/v/${f}.mp4`; v.play().catch(() => {}); } else { v.hidden = true; im.hidden = false; im.src = `a/w/${f}.webp`; v.pause(); }
  $('#mCap').textContent = c; fitModal();
}
function fitModal() { const box = $('.m-tv'), v = $('#mVid'), im = $('#mImg'); if (!box) return; box.style.removeProperty('--ar');
  const set = (w, h) => { if (w && h) box.style.setProperty('--ar', w / h); };
  if (!v.hidden) { if (v.videoWidth) set(v.videoWidth, v.videoHeight); else v.addEventListener('loadedmetadata', () => set(v.videoWidth, v.videoHeight), { once: true }); }
  else { if (im.complete && im.naturalWidth) set(im.naturalWidth, im.naturalHeight); else im.addEventListener('load', () => set(im.naturalWidth, im.naturalHeight), { once: true }); } }
function closeModal() { $('#modal').hidden = true; $('#mVid').pause(); }
$('#mX').addEventListener('click', closeModal); $('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });

/* ================= tapes ================= */
const TAPES = [
  { h: 0, c: '#92C5B4', d: '60', ar: ['استراتيجية التسويق', 'ندرس السوق والمنافسين والجمهور، ونقدّم خطة واضحة بأرقام وأهداف.', ['تحليل السوق والمنافسين', 'بناء شخصية العميل', 'الرسالة والتموضع', 'خطة 90 يومًا']], en: ['Marketing strategy', 'We read the market, competitors and audience, then hand you a clear plan with numbers and goals.', ['Market & competitor audit', 'Customer personas', 'Message & positioning', '90-day plan']] },
  { h: 140, c: '#ffb86b', d: '90', ar: ['إدارة منصات التواصل', 'محتوى يومي بصوت علامتك، وتفاعل مع جمهورك، وبناء مجتمع حول اسمك.', ['خطة محتوى شهرية', 'تصاميم ومقاطع قصيرة', 'النشر والجدولة', 'الرد على الرسائل والتعليقات']], en: ['Social media management', 'Daily content in your brand voice; we answer people and grow a community around your name.', ['Monthly content plan', 'Designs & reels', 'Posting & scheduling', 'Replies to DMs & comments']] },
  { h: 230, c: '#8b7cf6', d: '45', ar: ['الهوية البصرية', 'هوية متكاملة من الاسم إلى الشعار والألوان والخطوط، مع دليل استخدام يحميها.', ['الاسم والعبارة', 'الشعار ونظام الألوان', 'دليل الهوية', 'تغليف ومطبوعات']], en: ['Branding & visual identity', 'A complete identity from name to logo, colours and type, with a guide that protects it.', ['Naming & tagline', 'Logo & colour system', 'Brand guide', 'Packaging & print']] },
  { h: 300, c: '#ff6f8e', d: '30', ar: ['إنتاج فيديو بالذكاء الاصطناعي', 'إعلانات ومقاطع قصيرة بالذكاء الاصطناعي بجودة عالية وتكلفة أقل، مع مراجعة بشرية لكل إطار.', ['الفكرة والنص', 'صور وفيديو بالذكاء الاصطناعي', 'التعليق الصوتي', 'المونتاج والموسيقى']], en: ['AI video production', 'High-end AI ads and reels at a lower cost, with a human check on every frame.', ['Idea & script', 'AI images & video', 'Voice-over', 'Edit & music']] },
  { h: 40, c: '#ffe15a', d: '60', ar: ['حملات إعلانية ممولة', 'نطلق حملاتك ونقيسها ونحسّنها على ميتا وجوجل وتيك توك.', ['استهداف الجمهور', 'المحتوى الإبداعي', 'متابعة يومية', 'تقرير أسبوعي']], en: ['Paid ad campaigns', 'We launch, measure and optimise your campaigns on Meta, Google and TikTok.', ['Audience targeting', 'Campaign creative', 'Daily monitoring', 'Weekly report']] },
  { h: 190, c: '#6ec1ff', d: '90', ar: ['مواقع ومتاجر إلكترونية', 'مواقع بالعربية والإنجليزية بوضعَي النهار والليل، ومتاجر بلوحة تحكم.', ['تصميم وتطوير', 'المتجر والسلة', 'لوحة التحكم', 'السرعة وتحسين الظهور']], en: ['Websites & online stores', 'Arabic and English sites with day and night modes, and stores with a dashboard.', ['Design & build', 'Store & cart', 'Dashboard', 'Speed & SEO']] },
  { h: 100, c: '#9be27a', d: '120', ar: ['تطبيقات وأنظمة', 'تطبيقات للهاتف وأنظمة ERP وCRM ونقاط بيع مصممة وفق طبيعة عملك.', ['تطبيقات الهاتف', 'ERP وCRM', 'نقاط البيع', 'التقارير ولوحات المؤشرات']], en: ['Apps & systems', 'Mobile apps, ERP, CRM and POS systems built around how you work.', ['Mobile apps', 'ERP & CRM', 'Point of sale', 'Reports & dashboards']] },
  { h: 260, c: '#c9b8ff', d: '45', ar: ['تصوير المنتجات والأطعمة', 'تصوير احترافي لمنتجاتك وقائمة طعامك بإضاءة الاستوديو.', ['المنتجات', 'الأطعمة', 'نمط الحياة', 'التعديل والتنقيح']], en: ['Product & food photography', 'Professional studio-lit shoots of your products and menu.', ['Product shots', 'Food shots', 'Lifestyle shots', 'Retouching']] },
];
let customTicker = null, offerPaint = null;
let liveRender = null, tape = -1, mkRender = null, bookRender = null, sitesRender = null, feedRender = null;
const SHORT = { ar: ['الاستراتيجية', 'منصات التواصل', 'الهوية', 'فيديو ذكي', 'الإعلانات الممولة', 'المواقع والمتاجر', 'التطبيقات والأنظمة', 'التصوير'], en: ['Strategy', 'Social media', 'Branding', 'AI video', 'Paid ads', 'Web & stores', 'Apps & systems', 'Photography'] };
function renderShelf() {
  $('#shelf').innerHTML = TAPES.map((t, i) => `<div class="cas ${i === tape ? 'used' : ''}" data-i="${i}" style="--h:${t.h}deg;--c:${t.c}" tabindex="0" role="button" aria-label="${t[lang][0]}">
    <img src="${med().img}" alt="" draggable="false" loading="lazy"><div class="lbl"><b>${SHORT[lang][i]}</b><small>SIDE A · C-${t.d}</small></div></div>`).join('');
  $$('.cas').forEach(bindTape);
}
function renderTape() {
  const info = $('#tapeInfo');
  if (tape < 0) { $('#tiTitle').innerHTML = $('#tiTitle').dataset[lang]; $('#tiText').innerHTML = $('#tiText').dataset[lang]; $('#tiTracks').innerHTML = ''; $('#tiCta').hidden = true; $('#bbLcdTxt').textContent = 'PLANET · ' + (med().put[1]).toUpperCase() + ' · '; tpCard(); return; }
  const t = TAPES[tape][lang];
  $('#tiTitle').textContent = t[0]; $('#tiText').textContent = t[1]; $('#tiTracks').innerHTML = t[2].map(x => `<li>${x}</li>`).join('');
  const cta = $('#tiCta'); cta.hidden = false; cta.href = WA + '?text=' + encodeURIComponent(T('مرحبًا بلانيت، أنا مهتم بخدمة: ', 'Hi Planet, I am interested in: ') + t[0]);
  $('#bbLcdTxt').textContent = 'NOW PLAYING · ' + TAPES[tape].en[0].toUpperCase() + ' · PLANET FM STEREO · ';
  tpCard(); tpTick(true); if (TP.st === 'play' && TP.key !== lang + '-' + tape) { TP.st = 'pause'; tpStart(false); }
  info.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 450, easing: 'cubic-bezier(.2,.8,.2,1)' });
}
/* ================= the cassette deck ================= */
const deck = $('#deck'), door = $('#dkDoor'), slot = $('#dkSlot');
const bb = deck; let busy = false, cnt = 0, cntT = 0, needleT = 0;
const casHTML = i => `<div class="cas-in" style="--h:${TAPES[i].h}deg;--c:${TAPES[i].c}"><img src="${med().img}" alt="" draggable="false"><i class="hub h1"></i><i class="hub h2"></i><i class="spool s1"></i><i class="spool s2"></i><div class="lbl"><b>${SHORT[lang][i]}</b><small>SIDE A · C-${TAPES[i].d}</small></div></div>`;
const wait = ms => new Promise(r => setTimeout(r, ms));
function doorOpen(on) { door.classList.toggle('open', on); sfx(on ? 'doorOpen' : 'clunk'); return wait(on ? 380 : 320); }
function flyTape(i, from, to, ms, rot = 0) {
  const f = document.createElement('div'); f.className = 'fly'; f.innerHTML = casHTML(i);
  Object.assign(f.style, { left: from.left + 'px', top: from.top + 'px', width: from.width + 'px', height: from.height + 'px', transform: `rotate(${rot}deg)` });
  document.body.appendChild(f);
  const a = f.animate([{ left: from.left + 'px', top: from.top + 'px', width: from.width + 'px', height: from.height + 'px', transform: `rotate(${rot}deg)` },
    { left: to.left + 'px', top: to.top + 'px', width: to.width + 'px', height: to.height + 'px', transform: 'rotate(0deg)' }], { duration: ms, easing: 'cubic-bezier(.5,0,.2,1)', fill: 'forwards' });
  return a.finished.then(() => f);
}
async function insertTape(i, fromEl, rot = 0) {
  if (busy) return; busy = true; ac();
  if (tape >= 0) await ejectTape(true);
  deck.scrollIntoView && deck.getBoundingClientRect().top < 0 && deck.scrollIntoView({ behavior: 'smooth', block: 'center' });
  await doorOpen(true);
  const src = (fromEl || $(`.cas[data-i="${i}"]`)).getBoundingClientRect();
  const sr = slot.getBoundingClientRect();
  const above = { left: sr.left, top: sr.top - sr.height * .9, width: sr.width, height: sr.height };
  tape = i; renderShelf();
  const f = await flyTape(i, src, above, 620, rot);
  sfx('tape');
  const dropTo = slot.getBoundingClientRect();
  await f.animate([{ top: above.top + 'px' }, { top: dropTo.top + 'px' }], { duration: 260, easing: 'cubic-bezier(.6,0,.9,.6)', fill: 'forwards' }).finished;
  slot.innerHTML = casHTML(i); f.remove(); sfx('clunk');
  await wait(120); await doorOpen(false);
  renderTape(); busy = false; play(true);
}
async function ejectTape(swap) {
  if (tape < 0) return; play(false); tpStop(); sfx('eject');
  await doorOpen(true);
  const c = slot.querySelector('.cas-in'); c && c.classList.add('popped'); await wait(330);
  const i = tape, sr = slot.getBoundingClientRect(), home = $(`.cas[data-i="${i}"]`);
  slot.innerHTML = ''; tape = -1;
  const target = home ? home.getBoundingClientRect() : { left: sr.left, top: sr.top - 200, width: sr.width, height: sr.height };
  const f = await flyTape(i, { left: sr.left, top: sr.top - sr.height * .35, width: sr.width, height: sr.height }, target, swap ? 420 : 640);
  f.remove(); renderShelf();
  if (!swap) { await doorOpen(false); renderTape(); }
}
/* ================= v34: each era plays its own medium, on its own devices ================= */
const CAS = { img: 'a/cassette.webp', dk: 'STEREO CASSETTE DECK', tag: '⏏ EJECT · SIDE A', put: ['ضع شريطًا في المسجّل', 'Put a tape in the deck'], drag: ['اسحب أي شريط إلى المسجّل، أو انقر عليه.', 'Drag any tape beside it into the player, or just tap it.'], mk: ['سجّل <em>شريطك</em> الخاص', 'Record <em>your own</em> tape'], send: ['سجّل الشريط وأرسله', 'Record and send the tape'], lib: ['مكتبة <em>الأشرطة</em>: اختر خدمتك وشغّلها', 'The <em>tape</em> library: pick a service and press play'] };
const MED = {
  '50s': { img: 'a/era/50s/media.webp', dk: 'HI-FI RECORD PLAYER · 45 RPM', tag: '⏏ LIFT LID · SIDE A', put: ['ضع أسطوانة على الجهاز', 'Put a record on the player'], drag: ['اسحب أي أسطوانة إلى الجهاز، أو انقر عليها.', 'Drag any record onto the player, or just tap it.'], mk: ['اطبع <em>أسطوانتك</em> الخاصة', 'Press <em>your own</em> record'], send: ['اطبع الأسطوانة وأرسلها', 'Press and send the record'], lib: ['مكتبة <em>الأسطوانات</em>: اختر خدمتك وشغّلها', 'The <em>record</em> library: pick a service and play it'] },
  '70s': CAS,
  '80s': { ...CAS, img: 'a/era/80s/media.webp', dk: 'CHROME DOUBLE DECK · TYPE II', tag: '⏏ EJECT · CHROME' },
  '2000s': { img: 'a/era/2000s/media.webp', dk: 'CD PLAYER · 40s ANTI-SKIP', tag: '⏏ OPEN / CLOSE', put: ['ضع قرصًا في المشغّل', 'Put a CD in the player'], drag: ['اسحب أي قرص إلى المشغّل، أو انقر عليه.', 'Drag any CD into the player, or just tap it.'], mk: ['انسخ <em>قرصك</em> الخاص', 'Burn <em>your own</em> CD'], send: ['انسخ القرص وأرسله', 'Burn and send the CD'], lib: ['مكتبة <em>الأقراص</em>: اختر خدمتك وشغّلها', 'The <em>CD</em> library: pick a service and press play'] },
  now: { img: 'a/era/now/media.webp', dk: 'SMART SPEAKER · TAP-TO-PLAY', tag: '⏏ RELEASE CARD', put: ['ضع بطاقة على السماعة', 'Tap a card on the speaker'], drag: ['اسحب أي بطاقة إلى السماعة، أو انقر عليها.', 'Drag any card onto the speaker, or just tap it.'], mk: ['صمّم <em>بطاقتك</em> الخاصة', 'Design <em>your own</em> card'], send: ['احفظ البطاقة وأرسلها', 'Save and send the card'], lib: ['مكتبة <em>البطاقات</em>: اختر خدمتك وشغّلها', 'The <em>card</em> library: pick a service and play it'] },
  future: { img: 'a/era/future/media.webp', dk: 'MEMORY CRYSTAL READER', tag: '⏏ RELEASE CRYSTAL', put: ['أدخل بلّورة في القارئ', 'Slot a crystal into the reader'], drag: ['اسحب أي بلّورة إلى القارئ، أو انقر عليها.', 'Drag any crystal into the reader, or just tap it.'], mk: ['اصنع <em>بلّورتك</em> الخاصة', 'Forge <em>your own</em> crystal'], send: ['احفظ البلّورة وأرسلها', 'Store and send the crystal'], lib: ['مكتبة <em>البلّورات</em>: اختر خدمتك وشغّلها', 'The <em>crystal</em> library: pick a service and play it'] }
};
const med = () => MED[eraCur()] || CAS;
function eraMedia() {
  const e = eraCur(), m = med(), setT = (el, pair) => { if (!el) return; el.dataset.ar = pair[0]; el.dataset.en = pair[1]; el.innerHTML = pair[lang === 'ar' ? 0 : 1]; };
  const tv = $('.tv-body'); if (tv) tv.src = e === '70s' ? 'a/tv.webp' : 'a/era/' + e + '/tv.webp';
  const pj = $('.pj-img'); if (pj) pj.src = e === '50s' ? 'a/obj/proj.webp' : 'a/era/' + e + '/proj.webp';
  const b = $('.dk-brand'); if (b) b.innerHTML = '<b>PLANET</b> ' + m.dk;
  const tg = $('.dk-tag'); if (tg) tg.textContent = m.tag;
  setT($('#tapes .sec-head h2'), m.lib); setT($('#mkTape .mk-head h3'), m.mk); setT($('#mkSend span'), m.send);
  const tt = $('#tiTitle'), tx = $('#tiText'); if (tt) { tt.dataset.ar = m.put[0]; tt.dataset.en = m.put[1]; } if (tx) { tx.dataset.ar = m.drag[0]; tx.dataset.en = m.drag[1]; }
  const mi = $('#mkCas img'); if (mi) mi.src = m.img;
  if (typeof renderShelf === 'function') { renderShelf(); if (tape >= 0 && slot) slot.innerHTML = casHTML(tape); renderTape(); }
}
new MutationObserver(eraMedia).observe(root, { attributes: true, attributeFilter: ['data-era'] });
/* tape music: a small sequencer per service, through a warm "tape" filter */
let seq = null;
const SCALES = [[0, 3, 7, 10], [0, 4, 7, 11], [0, 3, 7, 12], [0, 5, 7, 10]];
function startMusic(i) {
  const c = ac(); if (!c || !soundOn) return; stopMusic();
  const out = c.createGain(); out.gain.value = .0001; out.gain.exponentialRampToValueAtTime(.9, c.currentTime + .4);
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200;
  const an = c.createAnalyser(); an.fftSize = 256; out.connect(lp).connect(an).connect(OUT());
  const wow = c.createOscillator(), wg = c.createGain(); wow.frequency.value = .6; wg.gain.value = 6; wow.connect(wg); wow.start();
  const bpm = 84 + (i * 7) % 30, step = 60 / bpm / 2, root = 110 * Math.pow(2, ((i * 5) % 12) / 12), sc = SCALES[i % 4];
  const prog = [0, 5, 3, 4].map(d => [0, 2, 3, 5, 7, 8, 10][d % 7]);
  const n = (f, t, d, type, v, det) => { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f; if (det) wg.connect(o.detune);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .015); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g).connect(out); o.start(t); o.stop(t + d + .05); };
  const nz = (t, d, v, type, fq) => { const len = c.sampleRate * d, b = c.createBuffer(1, len, c.sampleRate), x = b.getChannelData(0); for (let k = 0; k < len; k++) x[k] = Math.random() * 2 - 1;
    const s = c.createBufferSource(), g = c.createGain(), fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = fq; s.buffer = b; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); s.connect(fl).connect(g).connect(out); s.start(t); };
  let k = 0, next = c.currentTime + .1;
  const tick = () => {
    while (next < c.currentTime + .15) {
      const bar = Math.floor(k / 16) % 4, s16 = k % 16, ch = root * Math.pow(2, prog[bar] / 12);
      if (s16 % 8 === 0 || s16 === 10) { const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(140, next); o.frequency.exponentialRampToValueAtTime(42, next + .14); g.gain.setValueAtTime(.5, next); g.gain.exponentialRampToValueAtTime(.001, next + .2); o.connect(g).connect(out); o.start(next); o.stop(next + .22); }
      if (s16 === 4 || s16 === 12) nz(next, .16, .22, 'bandpass', 1700);
      if (s16 % 2 === 0) nz(next, .035, .07, 'highpass', 7500);
      if (s16 % 4 === 0) n(ch / 2, next, step * 3.5, 'triangle', .22);
      if (s16 === 0) sc.forEach(iv => n(ch * Math.pow(2, iv / 12), next, step * 14, 'sawtooth', .025, true));
      if (s16 % 2 === 1 && Math.random() > .35) n(ch * 2 * Math.pow(2, sc[(k * 3 + bar) % 4] / 12), next, step * 1.6, 'square', .035, true);
      next += step; k++;
    }
  };
  tick(); const iv = setInterval(tick, 25);
  const hiss = c.createBufferSource(), hb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), hx = hb.getChannelData(0); for (let q = 0; q < hx.length; q++) hx[q] = (Math.random() * 2 - 1) * .012;
  hiss.buffer = hb; hiss.loop = true; hiss.connect(out); hiss.start();
  seq = { iv, out, an, wow, hiss };
}
function stopMusic() { if (!seq) return; const c = ac(), s = seq; seq = null; clearInterval(s.iv); try { s.out.gain.cancelScheduledValues(c.currentTime); s.out.gain.setValueAtTime(s.out.gain.value, c.currentTime); s.out.gain.exponentialRampToValueAtTime(.0001, c.currentTime + .25); } catch (e) {} setTimeout(() => { try { s.wow.stop(); s.hiss.stop(); s.out.disconnect(); } catch (e) {} }, 400); }
/* ================= tape player: ElevenLabs shows with era sound ================= */
const FMT = ['pod', 'radio', 'details', 'video', 'news', 'pod', 'details', 'video'];
const FMT_L = { pod: ['بودكاست', 'Podcast'], radio: ['برنامج إذاعي', 'Radio show'], details: ['تفاصيل الخدمة', 'Service details'], video: ['فيديو بتعليق صوتي', 'Video with voice-over'], news: ['نشرة أخبار', 'News bulletin'] };
const FMT_BED = { pod: 'talk', radio: 'talk', details: 'talk', video: 'film', news: 'news' };
const HOSTS = {
  pod: { ar: ['خالد', 'غزلان'], en: ['Jack', 'Lauren'] }, radio: { ar: ['سارة'], en: ['Alex'] }, news: { ar: ['عمران'], en: ['Bryan'] },
  details: { ar: ['سمير', 'غزلان'], en: ['Ryan', 'Lauren'] }, video: { ar: ['محمد'], en: ['Hank'] }
};
const TURNS = { 'ar-0': [0, 9.62, 19.47, 23.63], 'ar-5': [0, 8.73, 18.43, 22.74], 'en-0': [0, 9.62, 20.52, 24.94], 'en-5': [0, 7.29, 16.1, 19.14] };
const TVID = { 3: 'a/v/ai0.mp4', 7: 'a/v/w07.mp4' };
const ERA_L = { now: ['صوت اليوم', 'Today'], '50s': ['إذاعة الخمسينات', '1950s radio'], '70s': ['كاسيت السبعينات', '1970s cassette'], '2000s': ['رقمي الألفينات', '2000s digital'], '80s': ['ستيريو الثمانينات', '1980s stereo'], future: ['بثّ المستقبل', 'Future broadcast'] };
const TB = {};
function tbuf(n) {
  if (TB[n]) return TB[n]; const c = ac(); if (!c) return Promise.reject();
  return TB[n] = fetch('a/tp/' + n + '.mp3').then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); })
    .then(b => new Promise((ok, no) => c.decodeAudioData(b, ok, no))).catch(e => { delete TB[n]; throw e; });
}
const TP = { st: 'idle', off: 0, t0: 0, dur: 0, key: '', nodes: null, an: null, vol: +ls.get('tvol', .9), tok: 0 };
const eraNow = () => root.dataset.era || 'now';
function noiseBuf(c, kind) {
  const len = c.sampleRate * 2, b = c.createBuffer(1, len, c.sampleRate), x = b.getChannelData(0);
  for (let k = 0; k < len; k++) x[k] = kind === 'crackle' ? (Math.random() < .0009 ? (Math.random() * 2 - 1) * .9 : (Math.random() * 2 - 1) * .015) : (Math.random() * 2 - 1);
  return b;
}
/* the chain a voice and its music go through: each era colours the sound, speech stays clear */
function eraChain(c, era, out) {
  const head = c.createGain(), cmp = c.createDynamicsCompressor(), extra = [];
  cmp.threshold.value = -20; cmp.ratio.value = 3.2; cmp.attack.value = .006; cmp.release.value = .2;
  const f = (type, fq, q, g) => { const n = c.createBiquadFilter(); n.type = type; n.frequency.value = fq; if (q) n.Q.value = q; if (g != null) n.gain.value = g; return n; };
  let chain;
  if (era === '50s') chain = [f('highpass', 260, .7), f('lowpass', 3600, .9), f('peaking', 1700, 1, 5)];
  else if (era === '70s') chain = [f('highpass', 70), f('lowshelf', 220, 0, 3), f('lowpass', 7500, .6), f('peaking', 3000, 1, -1.5)];
  else if (era === '2000s') chain = [f('highpass', 80), f('peaking', 2500, 1, 2), f('highshelf', 8000, 0, -2), f('lowpass', 11000)];
  else if (era === '80s') chain = [f('highpass', 60), f('peaking', 3200, .9, 2.5), f('highshelf', 9000, 0, 2), f('lowpass', 13000)];
  else if (era === 'future') chain = [f('highpass', 45), f('lowshelf', 120, 0, 2), f('peaking', 4200, .8, 2.5), f('highshelf', 11000, 0, 3)];
  else chain = [f('highpass', 55), f('peaking', 3500, .8, 2), f('highshelf', 10000, 0, 1.5)];
  let n = head; chain.forEach(x => { n.connect(x); n = x; }); n.connect(cmp); cmp.connect(out);
  const noise = { '50s': ['crackle', .5, 'bandpass', 2500], '70s': ['hiss', .006, 'highpass', 5000], '80s': ['hiss', .0025, 'highpass', 7000], '2000s': ['hiss', .0012, 'highpass', 9000] }[era];
  if (noise) { const s = c.createBufferSource(), g = c.createGain(), fl = f(noise[2], noise[3]); s.buffer = noiseBuf(c, noise[0]); s.loop = true; g.gain.value = noise[1]; s.connect(fl).connect(g).connect(out); s.start(); extra.push(s); }
  return { head, extra };
}
function tpTime() { const c = AC; if (!c) return TP.off; return TP.st === 'play' ? Math.min(TP.dur, TP.off + Math.max(0, c.currentTime - TP.t0)) : TP.off; }
function tpKill(fade = .12) {
  const n = TP.nodes; TP.nodes = null; if (!n) return; const c = AC, t = c.currentTime;
  try { n.master.gain.cancelScheduledValues(t); n.master.gain.setValueAtTime(n.master.gain.value, t); n.master.gain.linearRampToValueAtTime(0, t + fade); } catch (e) {}
  setTimeout(() => { n.srcs.forEach(s => { try { s.stop(); } catch (e) {} }); try { n.master.disconnect(); } catch (e) {} }, fade * 1000 + 60);
}
async function tpStart(withSting) {
  const c = ac(); if (!c || tape < 0) return false;
  const i = tape, key = lang + '-' + i, era = eraNow(), tok = ++TP.tok;
  tpUI('load');
  let voice, bed, sting;
  try { [voice, bed, sting] = await Promise.all([tbuf(key), tbuf('bed-' + FMT_BED[FMT[i]]), withSting ? tbuf('era-' + era) : null]); }
  catch (e) { tpUI('fail'); return 'fail'; }
  if (tok !== TP.tok || tape !== i) return false;
  tpKill(.05);
  if (TP.key !== key) { TP.key = key; TP.off = 0; }
  TP.dur = voice.duration; if (TP.off >= TP.dur - .3) TP.off = 0;
  const master = c.createGain(); master.gain.value = TP.vol;
  const an = c.createAnalyser(); an.fftSize = 256; master.connect(an); an.connect(OUT());
  const ch = eraChain(c, era, master), srcs = [...ch.extra];
  let lead = 0;
  if (sting) {
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = sting; s.connect(g); g.connect(master);
    lead = Math.min(2.4, sting.duration * .55); const t = c.currentTime;
    g.gain.setValueAtTime(.85, t); g.gain.setValueAtTime(.85, t + lead); g.gain.linearRampToValueAtTime(0, t + lead + 1.4); s.start(t); srcs.push(s);
  }
  const t0 = c.currentTime + lead;
  const v = c.createBufferSource(), vg = c.createGain(); v.buffer = voice; vg.gain.value = 1; v.connect(vg); vg.connect(ch.head);
  if (era === '70s') { const w = c.createOscillator(), wg = c.createGain(); w.frequency.value = .55; wg.gain.value = 7; w.connect(wg); wg.connect(v.detune); w.start(); srcs.push(w); }
  const b = c.createBufferSource(), bg = c.createGain(); b.buffer = bed; b.loop = true; b.connect(bg); bg.connect(ch.head);
  bg.gain.setValueAtTime(.0001, c.currentTime); bg.gain.linearRampToValueAtTime(.32, t0 + .1); bg.gain.linearRampToValueAtTime(.11, t0 + 1.2);
  v.start(t0, TP.off); b.start(c.currentTime, TP.off % bed.duration); srcs.push(v, b);
  v.onended = () => { if (TP.nodes && TP.nodes.v === v && TP.st === 'play') tpEnd(); };
  TP.nodes = { master, srcs, v, bg }; TP.an = an; TP.t0 = t0; TP.st = 'play';
  tpUI('play'); return true;
}
function tpEnd() { const bg = TP.nodes && TP.nodes.bg; if (bg && AC) { const t = AC.currentTime; bg.gain.cancelScheduledValues(t); bg.gain.setValueAtTime(bg.gain.value, t); bg.gain.linearRampToValueAtTime(0, t + 1.6); }
  setTimeout(() => { if (TP.st === 'play' && tpTime() >= TP.dur - .05) { tpKill(.3); TP.st = 'idle'; TP.off = 0; play(false); tpUI('end'); } }, 1700); }
function tpPause() { if (TP.st !== 'play') return; TP.off = tpTime(); TP.st = 'pause'; TP.tok++; tpKill(); tpUI('pause'); }
function tpStop() { TP.tok++; tpKill(); TP.st = 'idle'; TP.off = 0; tpUI('stop'); }
function tpSeek(d) { const was = TP.st === 'play'; const t = Math.max(0, Math.min((TP.dur || 1) - .4, tpTime() + d)); if (was) { tpKill(.06); TP.st = 'pause'; } TP.off = t; if (was) tpStart(false); else tpUI('seek'); }
const mmss = s => { s = Math.max(0, s | 0); return String(s / 60 | 0).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
/* the show card beside the deck: format, era, hosts, progress and the key points lighting up as they are said */
function tpCard() {
  const box = $('#tiShow'); if (!box) return;
  if (tape < 0) { box.hidden = true; const vw = $('#tiVid'); if (vw) vw.remove(); return; }
  const fm = FMT[tape], L = lang === 'ar' ? 0 : 1, era = eraNow();
  box.hidden = false;
  $('#tsFmt').textContent = FMT_L[fm][L]; $('#tsEra').textContent = ERA_L[era][L];
  $('#tsHosts').textContent = T('بصوت: ', 'Voices: ') + HOSTS[fm][lang].join(T(' و', ' & '));
  let vw = $('#tiVid');
  if (TVID[tape]) { if (!vw || vw.dataset.i != tape) { if (vw) vw.remove(); vw = document.createElement('video'); vw.id = 'tiVid'; vw.dataset.i = tape; vw.muted = true; vw.loop = true; vw.playsInline = true; vw.preload = 'metadata'; vw.src = TVID[tape]; box.before(vw); } }
  else if (vw) vw.remove();
}
function tpUI(s) {
  const p = $('#tsPlay'); if (p) { p.classList.toggle('on', TP.st === 'play' || s === 'load'); p.setAttribute('aria-label', TP.st === 'play' ? T('إيقاف مؤقت', 'Pause') : T('تشغيل', 'Play')); p.innerHTML = TP.st === 'play' || s === 'load' ? '<i class="ic-pause"></i>' : '<i class="ic-play"></i>'; }
  const st = $('#tsState'); if (st) st.textContent = { load: T('جارٍ تجهيز الشريط…', 'Loading the tape…'), fail: T('تعذّر تحميل الصوت، نعرض موسيقى الشريط', 'Audio unavailable, playing the tape music'), end: T('انتهى الشريط', 'End of tape') }[s] || '';
  const vw = $('#tiVid'); if (vw) { if (TP.st === 'play') vw.play().catch(() => {}); else vw.pause(); }
  tpTick(true);
}
let tpRaf = 0;
function tpTick(once) {
  cancelAnimationFrame(tpRaf);
  const t = tpTime(), d = TP.dur || 0, bar = $('#tsBar');
  if (bar) { bar.style.setProperty('--p', d ? (t / d * 100).toFixed(2) + '%' : '0%'); $('#tsT').textContent = mmss(t) + ' / ' + (d ? mmss(d) : '--:--'); bar.setAttribute('aria-valuenow', Math.round(d ? t / d * 100 : 0)); }
  if (tape >= 0 && d) {
    $('#dkCnt').textContent = String(Math.floor(t * 10) % 1000).padStart(3, '0');
    const li = $$('#tiTracks li'), k = Math.min(li.length - 1, Math.floor(t / d * li.length));
    li.forEach((x, j) => { x.classList.toggle('now', j === k && TP.st !== 'idle'); x.classList.toggle('done', j < k && TP.st !== 'idle'); });
    const turns = TURNS[lang + '-' + tape], who = $('#tsWho');
    if (who) { const hs = HOSTS[FMT[tape]][lang]; let w = 0; if (turns) turns.forEach((s, j) => { if (t >= s) w = j % 2; }); who.textContent = TP.st === 'play' ? '● ' + T('يتحدث الآن: ', 'On air: ') + hs[turns ? w : 0] : ''; }
  }
  if (!once && TP.st === 'play') tpRaf = requestAnimationFrame(() => tpTick());
  else if (once && TP.st === 'play') tpRaf = requestAnimationFrame(() => tpTick());
}
new MutationObserver(() => { if (tape < 0) return; tpCard(); if (TP.st === 'play') { TP.off = tpTime(); TP.st = 'pause'; tpStart(true); } }).observe(root, { attributes: true, attributeFilter: ['data-era'] });

function setNeedles(v) { $$('.needle', deck).forEach((nd, j) => nd.style.transform = `rotate(${-52 + Math.min(1, v * (j ? .96 : 1) + Math.random() * .04) * 100}deg)`); }
function play(on) {
  if (on && tape < 0) { anim($('#bbPlay'), 'nudge', 400); toast(T('ضع شريطًا أولًا', 'Insert a tape first')); return; }
  deck.classList.toggle('playing', on); $('#bbPlay').classList.toggle('down', on); $('#indPlay').classList.toggle('on', on);
  clearInterval(cntT); cancelAnimationFrame(needleT);
  if (on) {
    sfx('click');
    const fresh = TP.st === 'idle' || TP.key !== lang + '-' + tape;
    tpStart(fresh).then(ok => { if (ok === 'fail' && deck.classList.contains('playing') && soundOn) startMusic(tape); });
    const data = new Uint8Array(128);
    const f = () => { const a = TP.st === 'play' ? TP.an : seq && seq.an; if (a) { a.getByteTimeDomainData(data); let m = 0; for (const d of data) m = Math.max(m, Math.abs(d - 128)); setNeedles(m / 60); } else setNeedles(.15 + Math.random() * .2); needleT = requestAnimationFrame(f); };
    needleT = requestAnimationFrame(f);
  } else { tpPause(); stopMusic(); setNeedles(0); }
}
function windTape(dir) {
  if (tape < 0 || busy) return;
  deck.classList.add(dir > 0 ? 'ff' : 'rew'); sfx('rewind'); setTimeout(() => deck.classList.remove('ff', 'rew'), 600);
  tpSeek(dir * 8);
}
$('#bbPlay').addEventListener('click', () => play(!deck.classList.contains('playing')));
$('#bbStop').addEventListener('click', () => { play(false); tpStop(); sfx('clunk'); });
$('#kEject').addEventListener('click', () => { if (tape < 0) { doorOpen(true).then(() => wait(500)).then(() => doorOpen(false)); return; } if (!busy) { busy = true; ejectTape(false).then(() => busy = false); } });
$('#kFf').addEventListener('click', () => windTape(1));
$('#tsPlay').addEventListener('click', () => play(TP.st !== 'play'));
$('#tsEra').addEventListener('click', () => { const E = ['50s', '70s', '80s', '2000s', 'now', 'future'], n = E[(E.indexOf(eraNow()) + 1) % E.length]; const b = document.querySelector(`#ctl button[data-k="era"][data-v="${n}"]`); if (b) b.click(); });
$('#tsRew').addEventListener('click', () => windTape(-1));
$('#tsFf').addEventListener('click', () => windTape(1));
$('#tsStop').addEventListener('click', () => $('#bbStop').click());
$('#tsVol').value = Math.round(TP.vol * 100);
$('#tsVol').addEventListener('input', e => { TP.vol = e.target.value / 100; ls.set('tvol', TP.vol); if (TP.nodes) TP.nodes.master.gain.value = TP.vol; });
(() => { const bar = $('#tsBar'); const go = x => { const r = bar.getBoundingClientRect(); const f = Math.max(0, Math.min(1, (x - r.left) / r.width)); if (TP.dur) tpSeek(f * TP.dur - tpTime()); };
  bar.addEventListener('click', e => go(e.clientX));
  bar.addEventListener('keydown', e => { if (e.key === 'ArrowRight') tpSeek(5); if (e.key === 'ArrowLeft') tpSeek(-5); }); })();
$('#kRew').addEventListener('click', () => windTape(-1));
$('#kRec').addEventListener('click', e => { const k = e.currentTarget; k.classList.add('down'); $('#indRec').classList.add('on'); sfx('click');
  setTimeout(() => { k.classList.remove('down'); $('#indRec').classList.remove('on'); }, 1600);
  toast(T('سجّل فكرتك معنا: أرسلها عبر واتساب', 'Record your idea with us: send it on WhatsApp')); });
deck.addEventListener('click', e => { if (e.target.closest('.dk-door') && tape >= 0 && !busy) { anim(door, 'nudge', 400); sfx('click'); } });
$$('.dk-key').forEach(k => k.addEventListener('pointerdown', () => k.classList.add('press')));
$$('.dk-key').forEach(k => ['pointerup', 'pointerleave'].forEach(ev => k.addEventListener(ev, () => k.classList.remove('press'))));
new IntersectionObserver(([en]) => { if (!en.isIntersecting && deck.classList.contains('playing')) play(false); }, { threshold: 0 }).observe(deck);
function bindTape(el) {
  const i = +el.dataset.i; let sx, sy, moved = false, down = false, over = false;
  el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); insertTape(i); } });
  el.addEventListener('pointerdown', e => { if (busy || i === tape) return; down = true; moved = false; sx = e.clientX; sy = e.clientY; el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', e => {
    if (!down) return; const dx = e.clientX - sx, dy = e.clientY - sy;
    if (!moved && Math.hypot(dx, dy) > 8) { moved = true; el.classList.add('dragging'); sfx('click'); }
    if (!moved) return;
    el.style.transform = `translate(${dx}px,${dy}px) rotate(${Math.max(-14, Math.min(14, dx / 25))}deg) scale(1.06)`;
    const r = deck.getBoundingClientRect(), now = e.clientX > r.left && e.clientX < r.right && e.clientY > r.top - 40 && e.clientY < r.bottom;
    if (now !== over) { over = now; deck.classList.toggle('want', over); door.classList.toggle('ajar', over); if (over) sfx('doorOpen'); }
  });
  el.addEventListener('pointerup', e => {
    if (!down) return; down = false;
    if (!moved) { el.classList.remove('dragging'); el.style.transform = ''; insertTape(i); return; }
    const rot = Math.max(-14, Math.min(14, (e.clientX - sx) / 25));
    deck.classList.remove('want'); door.classList.remove('ajar');
    if (over) { over = false; const ghost = el.cloneNode(true); const r = el.getBoundingClientRect(); el.classList.remove('dragging'); el.style.transform = ''; secret('drag'); insertTape(i, { getBoundingClientRect: () => r }, rot); }
    else { el.classList.remove('dragging'); el.animate([{ transform: el.style.transform }, { transform: 'none' }], { duration: 450, easing: 'cubic-bezier(.2,1.5,.4,1)' }); el.style.transform = ''; }
  });
}

/* ================= Planet FM (tuner after 21st's FM Radio Tuner) ================= */
/* FM band: tune to your problem, get the diagnosis and the cure. AM band: how we work. */
const PROBLEMS = [
  { f: 88.3, cure: [3, 1], ar: ['مبيعاتي ضعيفة', 'الإعلان لا يصل إلى المشتري الصحيح، أو يصل ولا يقنعه. نبدأ بتحديد الجمهور والرسالة، ثم نقيس كل جنيه.'], en: ['My sales are low', 'Your ads are not reaching the right buyer, or they reach and do not convince. We fix the audience and the message first, then track every pound.'] },
  { f: 91.9, cure: [4, 2], ar: ['لا أحد يعرف علامتي', 'العلامة بلا ملامح لا يتذكرها أحد. نصمم هوية واضحة ونجعلها حاضرة كل يوم على المنصات.'], en: ['Nobody knows my brand', 'A brand with no face is a brand nobody remembers. We build a clear identity and keep it present every day.'] },
  { f: 95.1, cure: [5], ar: ['موقعي قديم أو لا أملك موقعًا', 'الزائر يحكم عليك في ثلاث ثوانٍ. نبني موقعًا أو متجرًا سريعًا بالعربية والإنجليزية مع لوحة تحكم بيدك.'], en: ['My website is old, or I have none', 'A visitor judges you in three seconds. We build a fast Arabic and English site or store with a dashboard you control.'] },
  { f: 98.7, cure: [2, 1], ar: ['صفحاتي بلا تفاعل', 'المنشورات العشوائية لا تبني جمهورًا. نضع خطة شهرية ومقاطع قصيرة تُشاهَد ونرد على جمهورك يوميًا.'], en: ['My pages get no engagement', 'Random posts do not build an audience. We plan the month, make reels people watch and answer your community daily.'] },
  { f: 102.3, cure: [0, 6], ar: ['التصوير مكلف وبطيء', 'نمزج التصوير الحقيقي بالإنتاج بالذكاء الاصطناعي، فتحصل على صور وفيديو بجودة سينمائية في وقت أقل وبتكلفة أقل.'], en: ['Shoots are slow and costly', 'We mix real shoots with AI production: cinema-grade visuals in less time, for less money.'] },
  { f: 105.9, cure: ['erp'], ar: ['شركتي تحتاج نظامًا يديرها', 'الجداول المبعثرة تُضيّع المال والوقت. نبني نظامًا واحدًا للمبيعات والمخزون والموظفين والحسابات.'], en: ['My company needs a system', 'Scattered spreadsheets waste money and time. We build one system for sales, stock, staff and accounts.'] },
  { f: 107.7, secret: 1, ar: ['محطة سرية · ستوديو بلانيت', 'لقد وجدتَ المحطة التي نستمع إليها في ساعات العمل الليلية. أرسل "107.7" عبر واتساب لنعرف أنك من الفضوليين المميزين.'], en: ['Secret station · Planet studio', 'You found the station we play on late nights. Send "107.7" on WhatsApp and we will know you are one of the curious ones.'] },
];
const METHOD = [
  { f: 89.5, ar: ['1 · نُصغي', 'الخطوة الأولى: جلسة نتعرف فيها على علامتك وهدفك وجمهورك. لا تصميم قبل الفهم.'], en: ['1 · We listen', 'Step one: a session to understand the brand, the goal and the audience. No design before we understand.'] },
  { f: 93.7, ar: ['2 · نخطط', 'خطة واضحة: الرسائل، والقنوات، والميزانية، والمواعيد. كل شيء موثق ومتفق عليه.'], en: ['2 · We plan', 'A clear plan: messages, channels, budget and dates. Everything written down and agreed.'] },
  { f: 97.3, ar: ['3 · ننتج بالذكاء الاصطناعي والإتقان', 'يصمم فريقنا ويصوّر وينتج، ويسرّع الذكاء الاصطناعي العمل ويخفض التكلفة.'], en: ['3 · We make it, AI + craft', 'Our team designs, shoots and produces; AI speeds it up and trims the cost.'] },
  { f: 101.1, ar: ['4 · نُطلق البث', 'نطلق الحملة ونتابعها يومًا بيوم على كل منصة.'], en: ['4 · We go on air', 'We launch the campaign and run it day by day on every platform.'] },
  { f: 104.5, ar: ['5 · نقيس ونحسّن', 'تقارير بالأرقام، ونعدّل ما يلزم حتى تظهر النتائج.'], en: ['5 · We measure & improve', 'Reports with real numbers; we adjust what needs adjusting until results show.'] },
];
const RESULTS = [];
let band = 'fm', STATIONS = PROBLEMS;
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
    renderShow(on);
    if (on) { $('#stTitle').textContent = on[lang][0]; $('#stText').textContent = on[lang][1]; if (on.secret) secret('fm'); if (!force || soundOn) voice(on); }
    else { clearTimeout(voT); radStop(); $('#stTitle').textContent = T('تشويش…', 'Kshhhhh…'); $('#stText').textContent = band === 'fm' ? T('ما الذي يقلقك في عملك؟ حرّك المؤشر حتى تلتقط محطة مشكلتك، وسنقول لك التشخيص والعلاج.', 'What worries you in your business? Move the needle to the station of your problem and we will give you the diagnosis and the cure.') : band === 'res' ? T('كل محطة عميلٌ حاليّ ونتيجة صفحاته الحقيقية في آخر 28 يومًا، تُحدَّث وحدها من نظامنا. حرّك المؤشر.', 'Every station is a current client and the real results of their pages over the last 28 days, updated by our system. Move the needle.') : T('حرّك المؤشر حتى تلتقط محطة. خمس محطات تروي منهجية عملنا.', 'Move the needle until you catch a station. Five of them tell how we work.'); }
    renderCure(on);
    renderPresets();
  }
  drawDigits(freq.toFixed(1)); $('#tuner').setAttribute('aria-valuenow', freq.toFixed(1));
}
function renderCure(on) {
  const box = $('#stCure'); if (!box) return;
  const th = $('#stThumb'); if (th) { th.hidden = !(on && on.thumb); if (on && on.thumb) th.src = on.thumb; }
  if (on && on.res) { box.hidden = false; $('.cure-l').textContent = T('شاهد أعمالنا لهذه العلامة', 'See our work for this brand');
    $('#cureChips').innerHTML = (on.ch >= 0 ? `<button class="chip" data-ch="${on.ch}">CH ${String(on.ch + 1).padStart(2, '0')} · ${escH(on.short)} · LIVE</button>` : '') + (on.link ? `<a class="chip" href="${on.link}" target="_blank" rel="noopener">${T('أنجح منشور', 'Top post')} ↗</a>` : '');
    $$('#cureChips [data-ch]').forEach(b => b.addEventListener('click', () => { sfx('switch'); $('#onair').scrollIntoView({ behavior: 'smooth' }); setTimeout(() => setChannel(+b.dataset.ch), 650); }));
    $('#cureCta').textContent = T('أريد نتائج مثلها', 'I want results like these');
    $('#cureCta').href = WA + '?text=' + encodeURIComponent(T('مرحبًا بلانيت، رأيت نتائج ' + on.short + ' وأريد مثلها', 'Hello Planet, I saw the results for ' + on.short + ' and want the same')); return; }
  if ($('.cure-l')) { $('.cure-l').textContent = T('العلاج المقترح', 'Prescribed cure'); $('#cureCta').textContent = T('احجز استشارة لهذه المشكلة', 'Book a consult for this'); }
  if (!on || !on.cure) { box.hidden = true; return; } box.hidden = false;
  $('#cureChips').innerHTML = on.cure.map(c => c === 'erp' ? `<a class="chip" href="https://erp.theplanetco.com" target="_blank" rel="noopener">${T('أنظمة ERP', 'ERP systems')} ↗</a>` : `<button class="chip" data-ch="${c}">CH ${String(c + 1).padStart(2, '0')} · ${CH[c][lang][0]}</button>`).join('');
  $$('#cureChips [data-ch]').forEach(b => b.addEventListener('click', () => { sfx('switch'); $('#onair').scrollIntoView({ behavior: 'smooth' }); setTimeout(() => setChannel(+b.dataset.ch), 650); }));
  $('#cureCta').href = WA + '?text=' + encodeURIComponent(T('مرحبًا بلانيت، مشكلتي: ', 'Hello Planet, my problem: ') + on[lang][0]);
}
/* every station is its own show: name, host, music style, colour, bed + host voice (ElevenLabs, a/rd/) */
const SHOW = {
  88.3: { c: '#ff9f43', ar: ['عيادة المبيعات', 'مذيع الاتصالات المباشرة', 'فانك'], en: ['The Sales Clinic', 'Call-in host', 'Funk'] },
  91.9: { c: '#c49bff', ar: ['صالون العلامة', 'مذيعة السهرة', 'جاز هادئ'], en: ['The Brand Lounge', 'Late-night host', 'Smooth jazz'] },
  95.1: { c: '#3ee0ff', ar: ['ساعة الويب', 'مذيع التقنية', 'سينث ويف'], en: ['Web Hour', 'Tech host', 'Synthwave'] },
  98.7: { c: '#ff5fa2', ar: ['صباح التفاعل', 'مذيعة الصباح', 'بوب'], en: ['Social Buzz', 'Morning host', 'Pop'] },
  102.3: { c: '#ffd166', ar: ['ليالي السينما', 'صوت الإعلانات السينمائية', 'موسيقى أفلام'], en: ['Cinema Nights', 'Trailer voice', 'Film score'] },
  105.9: { c: '#92C5B4', ar: ['نشرة الأعمال', 'مذيعة الأخبار', 'نشرة'], en: ['The Business Report', 'News anchor', 'Newsroom'] },
  107.7: { c: '#ffffff', ar: ['المحطة السرية', 'ستوديو بلانيت', 'ليلي'], en: ['The secret station', 'Planet studio', 'Late night'] },
  89.5: { c: '#e8b48a', ar: ['حكايات الإصغاء', 'راوية القصص', 'جيتار أكوستيك'], en: ['Listening Stories', 'Storyteller', 'Acoustic'] },
  93.7: { c: '#b8c6ff', ar: ['غرفة التخطيط', 'المخطط', 'وتريات'], en: ['The Planning Room', 'The planner', 'Strings'] },
  97.3: { c: '#9be37a', ar: ['من الاستوديو', 'صوت الاستوديو', 'لو فاي'], en: ['Live from the Studio', 'Studio voice', 'Lo-fi'] },
  101.1: { c: '#ff6b5b', ar: ['على الهواء', 'مذيع الحفلات', 'روك'], en: ['On Air', 'Stadium host', 'Rock'] },
  104.5: { c: '#7ee0c3', ar: ['شاشة الأرقام', 'محلل السوق', 'مؤشر السوق'], en: ['The Numbers Desk', 'Market analyst', 'Market ticker'] },
};
const LIVE_C = ['#92C5B4', '#ffd166', '#ff9f43', '#3ee0ff', '#ff5fa2', '#c49bff', '#9be37a', '#ff6b5b', '#b8c6ff', '#e8b48a'];
const fKey = f => String(Math.round(f * 10));
const RB = {}, RAD = { bed: null, vo: null, key: '', liveSaid: false };
function loadR(n) { if (RB[n] !== undefined) return RB[n]; const c = ac(); if (!c) return Promise.resolve(null);
  return RB[n] = fetch('a/' + n + '.mp3').then(r => r.ok ? r.arrayBuffer() : Promise.reject()).then(b => new Promise((ok, no) => c.decodeAudioData(b, ok, no))).catch(() => null); }
function radPlay(buf, v, loop, off = 0, rate = 1) { const c = ac(); if (!c || !buf) return null; const s = c.createBufferSource(), g = c.createGain(); s.buffer = buf; s.loop = loop; if (rate !== 1) s.playbackRate.value = rate; g.gain.setValueAtTime(.0001, c.currentTime); g.gain.exponentialRampToValueAtTime(v, c.currentTime + .6); s.connect(g); g.connect(OUT()); s.start(0, Math.max(0, off % buf.duration || 0)); return { s, g, t0: c.currentTime - (off || 0), buf }; }
function radFade(x, t = .35) { if (!x || !AC) return; try { x.g.gain.cancelScheduledValues(AC.currentTime); x.g.gain.setValueAtTime(Math.max(.0001, x.g.gain.value), AC.currentTime); x.g.gain.exponentialRampToValueAtTime(.0001, AC.currentTime + t); x.s.stop(AC.currentTime + t + .05); } catch (e) {} }
/* iPhone only lets a page speak after a touch: unlock the voice on the first one */
addEventListener('pointerdown', () => { try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch (e) {} }, { once: true, capture: true });
/* the live band reads its headline aloud (device voice), over a lowered bed */
function radRead(text, myKey, done) {
  const S = window.speechSynthesis; if (!S || !text) return done();
  const clean = String(text).replace(/[·•|]/g, '، ').replace(/\(\+?([\d.,]+)%\)/g, '، بزيادة $1 بالمئة').replace(/(\d),(?=\d{3})/g, '$1').replace(/\s+/g, ' ').trim();
  const u = new SpeechSynthesisUtterance(clean); u.lang = lang === 'ar' ? 'ar-SA' : 'en-GB'; u.rate = lang === 'ar' ? .95 : 1; u.pitch = 1;
  const vs = S.getVoices().filter(x => x.lang.toLowerCase().startsWith(lang === 'ar' ? 'ar' : 'en')); if (vs.length) u.voice = vs.find(v => /maged|majed|tarik|hamed|daniel|arthur/i.test(v.name)) || vs[0];
  let fin = false; const end = () => { if (fin) return; fin = true; clearInterval(RAD.ttsKeep); done(); };
  u.onend = end; u.onerror = end; S.cancel(); RAD.tts = myKey; S.speak(u);
  RAD.ttsKeep = setInterval(() => { if (RAD.key !== myKey) { S.cancel(); end(); } else if (S.paused) S.resume(); }, 800);
  setTimeout(end, 60000);
}
/* each programme remembers where it was, so coming back carries on instead of starting over */
const RADPOS = {};
function radSave() { if (!RAD.key || !AC || !RAD.prog) return; const P = RAD.prog, now = AC.currentTime;
  RADPOS[RAD.key] = { i: RAD.vo ? P.i - 1 : P.i, off: RAD.vo ? now - RAD.vo.t0 : 0, bed: RAD.bed ? now - RAD.bed.t0 : 0, n: P.n }; }
function radStop() { radSave(); if (RAD.tts && window.speechSynthesis) { speechSynthesis.cancel(); RAD.tts = null; } radFade(RAD.bed); radFade(RAD.vo); radFade(RAD.fx); RAD.bed = RAD.vo = RAD.fx = null; RAD.key = ''; RAD.prog = null; $('#station').classList.remove('playing'); }
/* tuning noises vary every time: several recordings, pitch and start point picked at random */
const FXV = { fm: ['rd/fx-tune', 'rd/fx-tune2', 'rd/fx-tune3', 'rd/fx-tune4'], am: ['rd/fx-sw', 'rd/fx-sw2', 'rd/fx-sw3'], id: ['rd/fx-ident', 'rd/fx-ident2', 'rd/fx-ident3'] };
const pick = a => a[Math.floor(Math.random() * a.length)];
const fxLoad = list => { const n = pick(list); return loadR(n).then(b => b || loadR(list[0])); };
let voT;
/* every station is a programme: a tuning sweep, the station sting, then several voices in turn over its music */
const PROG = { 883: ['call', 'القاهرة', 'Cairo'], 919: ['song', 'الإسكندرية', 'Alexandria'], 951: ['ad', 'دبي', 'Dubai'], 987: ['song', 'الرياض', 'Riyadh'], 1023: ['trailer', 'بيروت', 'Beirut'], 1059: ['news', 'عمّان', 'Amman'],
  895: ['story', 'مسقط', 'Muscat'], 937: ['interview', 'الدوحة', 'Doha'], 973: ['podcast', 'الكويت', 'Kuwait'], 1011: ['concert', 'جدة', 'Jeddah'], 1045: ['markets', 'المنامة', 'Manama'] };
const PROG_L = { call: ['اتصال على الهواء', 'Call-in'], song: ['أغنية', 'Song'], ad: ['فاصل إعلاني', 'Ad break'], trailer: ['إعلان فيلم', 'Trailer'], news: ['أخبار مع مراسل', 'News + reporter'],
  story: ['حكاية', 'Story'], interview: ['حوار', 'Interview'], podcast: ['بودكاست', 'Podcast'], concert: ['حفلة على الهواء', 'Live concert'], markets: ['نشرة الأسواق', 'Market report'] };
function voice(on) { clearTimeout(voT); radStop(); if (!soundOn || !cVisFm || !on || on.secret) return;
  const k = fKey(on.f), myKey = band + k + lang; RAD.key = myKey;
  const bedN = on.res ? 'tp/bed-news' : 'rd/bed-' + k;
  const segs = on.res ? (RAD.liveSaid ? [] : ['rd/' + lang + '-live']) : ['rd/' + lang + '-' + k, ...(PROG[k] ? ['rd/' + lang + '-' + k + '-a', 'rd/' + lang + '-' + k + '-b'] : [])];
  const pos = RADPOS[myKey], resume = !!pos;
  fxLoad(band === 'am' ? FXV.am : FXV.fm).then(fb => { if (RAD.key !== myKey || !soundOn || !cVisFm || !fb) return; RAD.fx = radPlay(fb, band === 'am' ? .3 : .38, false, Math.random() * fb.duration * .4, .82 + Math.random() * .4); });
  voT = setTimeout(() => {
    radFade(RAD.fx, .5);
    Promise.all([loadR(bedN), resume ? Promise.resolve(null) : fxLoad(FXV.id), ...segs.map(loadR)]).then(([bb, ib, ...vbs]) => {
      if (RAD.key !== myKey || !soundOn || !cVisFm) return;
      const vs = vbs.filter(Boolean); if (ib) radPlay(ib, .5, false, 0, .92 + Math.random() * .16);
      RAD.bed = radPlay(bb, vs.length ? .22 : .42, true, resume ? pos.bed : Math.random() * (bb ? bb.duration : 0)); $('#station').classList.add('playing');
      if (on.res && vs.length) RAD.liveSaid = true;
      const P = RAD.prog = { i: resume ? pos.i : 0, n: vs.length }; let first = resume ? pos.off : 0;
      const next = () => { if (RAD.key !== myKey) return;
        if (P.i >= vs.length && on.res && !P.read) { P.read = 1; if (RAD.bed && AC) RAD.bed.g.gain.linearRampToValueAtTime(.14, AC.currentTime + .6);
          return radRead(on[lang][0] + '. ' + on[lang][1], myKey, () => { if (RAD.key === myKey) setTimeout(next, 600); }); }
        if (P.i >= vs.length) { if (RAD.bed && AC) RAD.bed.g.gain.linearRampToValueAtTime(.42, AC.currentTime + 1.2); RAD.vo = null; if (fmScanOn) fmScanNext(vs.length ? 2600 : 7000); return; }
        RAD.vo = radPlay(vs[P.i++], .95, false, first); first = 0; if (RAD.vo) RAD.vo.s.onended = () => { if (RAD.key === myKey) { RAD.vo = null; setTimeout(next, 450); } }; else next(); };
      setTimeout(next, ib ? 900 : resume ? 300 : 0);
    });
  }, band === 'am' ? 1500 : 1100);
}
let cVisFm = false; new IntersectionObserver(([e]) => { cVisFm = e.isIntersecting; if (!cVisFm) { radStop(); clearTimeout(fmScanT); } else if (lastSt && soundOn) voice(lastSt); }, { threshold: .25 }).observe($('#fm'));
/* move between stations: previous / next / scan with static in between */
let fmScanOn = false, fmScanT;
function hop(dir) { const list = STATIONS.filter(s => !s.secret).map(s => s.f).sort((a, b) => a - b); if (!list.length) return;
  let i = list.findIndex(f => f > freq + .05); if (dir < 0) { i = -1; for (let j = list.length - 1; j >= 0; j--) if (list[j] < freq - .05) { i = j; break; } if (i < 0) i = list.length - 1; } else if (i < 0) i = 0;
  radStop(); ac(); tuneTo(list[i]); }
function fmScanNext(ms) { clearTimeout(fmScanT); fmScanT = setTimeout(() => { if (fmScanOn && cVisFm) hop(1); }, ms); }
function setScan(v) { fmScanOn = v; $('#fmScan').classList.toggle('on', v); $('#fmScan').setAttribute('aria-pressed', v); if (v) { if (!lastSt) hop(1); else if (!RAD.vo) fmScanNext(5000); } else clearTimeout(fmScanT); }
$('#fmPrev').addEventListener('click', () => { setScan(false); hop(-1); });
$('#fmNext').addEventListener('click', () => { setScan(false); hop(1); });
$('#fmScan').addEventListener('click', () => { ac(); setScan(!fmScanOn); });
function renderShow(on) { const box = $('#stShow'), st = $('#station');
  if (!on || on.secret && !SHOW[on.f]) { box.hidden = true; st.style.removeProperty('--st'); return; }
  let sh = SHOW[on.f]; if (on.res) { const i = RESULTS.indexOf(on); sh = { c: LIVE_C[i % LIVE_C.length], ar: ['نشرة النتائج الحية', 'مذيعة الأخبار', 'أخبار عاجلة'], en: ['Live Results Bulletin', 'News anchor', 'Breaking news'] }; }
  if (!sh) { box.hidden = true; return; } box.hidden = false; st.style.setProperty('--st', sh.c);
  const L = lang === 'ar' ? 0 : 1, pg = !on.res && PROG[fKey(on.f)];
  $('#shName').textContent = sh[lang][0]; $('#shHost').textContent = sh[lang][1]; $('#shStyle').textContent = pg ? [sh[lang][2], PROG_L[pg[0]][L], (L ? 'from ' : 'من ') + pg[1 + L]].join(' · ') : sh[lang][2]; }
$$('#bandSw button').forEach(b => b.addEventListener('click', () => {
  if (b.dataset.b === band) return; band = b.dataset.b; STATIONS = band === 'fm' ? PROBLEMS : band === 'am' ? METHOD : RESULTS; sfx('tune'); radStop(); RAD.liveSaid = false;
  $$('#bandSw button').forEach(x => x.classList.toggle('on', x === b)); $('#fm').dataset.band = band; $('#tuner .band').textContent = band.toUpperCase();
  lastSt = undefined; drawTicks(); renderStation(true); tuneTo(STATIONS[0].f);
}));
function renderPresets() {
  $('#presets').innerHTML = STATIONS.filter(s => !s.secret).map(s => `<button data-f="${s.f}" class="${lastSt === s ? 'on' : ''}">${escH(band === 'fm' ? s[lang][0] : band === 'res' ? s.short : s.f.toFixed(1))}</button>`).join('');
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
new IntersectionObserver((es, o) => es.forEach(e => { if (e.isIntersecting) { o.disconnect(); setTimeout(() => tuneTo(PROBLEMS[0].f), 400); } }), { threshold: .4 }).observe($('#tuner'));

/* logos */
const LOGOS = ['alashi', 'aljamalla', 'alshawa', 'alzaytouna', 'belalhanif', 'best-one', 'bossco', 'busla', 'dive-art-oman', 'fly29', 'gaza-sky-geeks', 'gms', 'graphic-in-motion', 'hcsb', 'healthy-choice', 'implant-gate', 'ipp', 'jagal', 'lorya', 'mavirealty', 'nexa', 'palesta', 'palestine-drinks', 'platfarm', 'qidra', 'reesha', 'rocab', 'seha-practo', 'sunlight', 'tablia', 'tadawa', 'terhal', 'topaz', 'tulip-online', 'uber', 'unitedinvestment', 'value', 'wakeelak', 'westeros'];
$('#logoTrack').innerHTML = [...LOGOS, ...LOGOS].map(l => `<img src="a/logos/${l}.webp" alt="${l}" loading="lazy">`).join('');

/* ================= assistant ================= */
const QA = [
  [['ما الذي تقدمونه تحديدًا؟', 'What exactly do you do?'], ['نحن وكالة تسويق متكاملة: استراتيجية، وإدارة منصات التواصل، وهوية بصرية، وإنتاج فيديو وصور بالذكاء الاصطناعي وبالتصوير، وحملات ممولة، ومواقع وتطبيقات وأنظمة.', 'We are a full marketing agency: strategy, social media, branding, AI and on-set video and photo, paid campaigns, websites, apps and systems.']],
  [['كيف نبدأ؟', 'How do we start?'], ['أرسل إلينا عبر واتساب نبذة عن علامتك وهدفك، ونحدد مكالمة قصيرة لفهم التفاصيل، ثم نرسل إليك خطة وعرض سعر.', 'Message us on WhatsApp with a short note on your brand and goal. We book a short call, then send you a plan and a quote.']],
  [['هل تستخدمون الذكاء الاصطناعي؟', 'Do you use AI?'], ['نعم، في الفيديو والصور والأفكار والتحليل. يجعل العمل أسرع وأقل تكلفة، ويمر كل إطار على عين بشرية قبل نشره.', 'Yes, for video, images, ideas and analysis. It makes work faster and leaner, and every frame passes a human eye before it ships.']],
  [['أين مقركم؟', 'Where are you?'], ['مقرنا في القاهرة الجديدة، ونعمل مع عملاء في مصر والخليج وأوروبا.', 'We are based in New Cairo and work with clients across Egypt, the Gulf and Europe.']],
  [['أريد التحدث إلى أحدكم', 'I want to talk to someone'], ['بكل سرور. <a href="' + WA + '" target="_blank" rel="noopener">انقر هنا لمراسلتنا عبر واتساب</a> أو راسلنا على info@theplanetco.com.', 'Sure! <a href="' + WA + '" target="_blank" rel="noopener">Tap here to chat on WhatsApp</a> or email info@theplanetco.com.']],
];
const askP = $('#askPanel'), apBody = $('#apBody');
function say(html, me) { const m = document.createElement('div'); m.className = 'msg' + (me ? ' me' : ''); m.innerHTML = html; apBody.appendChild(m); apBody.scrollTop = 1e6; return m; }
function renderAsk() { $('#apQs').innerHTML = QA.map((q, i) => `<button data-i="${i}">${q[0][lang === 'ar' ? 0 : 1]}</button>`).join(''); $$('#apQs button').forEach(b => b.addEventListener('click', () => {
  const q = QA[+b.dataset.i]; say(q[0][lang === 'ar' ? 0 : 1], true); const t = say('<span class="typing"><i></i><i></i><i></i></span>'); setTimeout(() => { t.innerHTML = q[1][lang === 'ar' ? 0 : 1]; apBody.scrollTop = 1e6; sfx('tick'); }, 700); })); }
function openAsk(first) { askP.hidden = false; if (!apBody.children.length || first) say(first || T('مرحبًا بك في بث بلانيت. اختر سؤالًا من الأسفل.', 'Welcome to the Planet broadcast! Pick a question below.')); }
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

/* ================= v2 · PLANET CINEMA (projector) ================= */
const REELS = [
  ['ai1', 'إعلان عطر بالذكاء الاصطناعي', 'AI perfume spot'],
  ['ai3', 'إعلان مطعم برجر', 'Burger restaurant ad'],
  ['w07', 'كواليس يوم تصوير', 'Behind the scenes: shoot day'],
  ['w09', 'حملة مشروب طاقة على المنصات', 'Energy drink social campaign'],
  ['w10', 'شاشة عرض في بهو شركة', 'Lobby screen for a company'],
  ['w11', 'استوديو بلانيت ليلًا', 'Planet studio at night'],
  ['ai0', 'بلانيت: الكوكب الذكي', 'Planet: the AI planet'],
];
const pj = $('#pj'), silver = $('#silver'), cineV = $('#cineV'), pjBeam = $('#beam'), cineBox = $('#cine'), leaderC = $('#cineLeader'), lctx = leaderC.getContext('2d');
let cOn = false, cLit = true, cReel = 0, cVol = 1, cTone = 0, motorT = 0, leaderRaf = 0, cVisible = false;
const cSeen = new Set();
const pjTip = msg => { $('#pjTip').textContent = msg; };
function renderCine() {
  $('#filmstrip').innerHTML = REELS.map((r, i) => `<button class="fs-fr${i === cReel && cOn ? ' on' : ''}" data-i="${i}"><img src="${r.img || `a/cine/${r[0]}.webp`}" alt="" loading="lazy" draggable="false" referrerpolicy="no-referrer"><small>REEL ${String(i + 1).padStart(2, '0')}</small><span>${T(r[1], r[2])}</span></button>`).join('');
  { const fs = $('#filmstrip'), one = fs.innerHTML; let n = 0; /* the strip always runs past both page edges: repeat the reels when they are fewer than the screen is wide */
    const cw = Math.max(fs.clientWidth, innerWidth); while (fs.scrollWidth < cw * 2 + 40 && n++ < 12) fs.insertAdjacentHTML('beforeend', one); }
  $('#svTitle').textContent = `REEL ${String(cReel + 1).padStart(2, '0')} · ${REELS[cReel][2].toUpperCase()}`;
  if (!$('#pjTip').textContent) pjTip('POWER · LAMP · REWIND · VOLUME · TONE · FOCUS');
}
function placeBeam() {
  if (innerWidth <= 900) return;
  const b = cineBox.getBoundingClientRect(), pb = $('.pj-body').getBoundingClientRect(), sv = $('.sv-frame').getBoundingClientRect();
  const lx = pb.left + pb.width * .875 - b.left, ly = pb.top + pb.height * .61 - b.top;
  const sx = sv.left - b.left + 10, st = sv.top - b.top + 10, sb = sv.bottom - b.top - 10;
  pjBeam.style.setProperty('--cone', `polygon(${lx}px ${ly - 6}px, ${sx}px ${st}px, ${sx}px ${sb}px, ${lx}px ${ly + 6}px)`);
}
addEventListener('resize', placeBeam);
let motorLoop = null;
function motor(on) {
  clearInterval(motorT); motorT = 0; if (motorLoop) { try { motorLoop.s.stop(); } catch (e) {} motorLoop = null; }
  if (!on) return;
  motorT = setInterval(() => {
    if (BUF.projector) { if (!motorLoop) motorLoop = playS('projector', 0, true); if (motorLoop) motorLoop.g.gain.value = soundOn && cVisible ? .28 * cVol : 0; return; }
    if (!soundOn || !cVisible || !cVol) return; for (let i = 0; i < 6; i++) tone(180 + (i % 2) * 40, .01, 'square', .008 * cVol, i * .045); noise(.25, .004 * cVol); }, 270);
}
function drawLeader(n, frac) {
  const W = leaderC.width, H = leaderC.height, cx = W / 2, cy = H / 2;
  lctx.fillStyle = '#c9c2ae'; lctx.fillRect(0, 0, W, H);
  lctx.fillStyle = '#8f8775'; lctx.beginPath(); lctx.moveTo(cx, cy); lctx.arc(cx, cy, 300, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac); lctx.closePath(); lctx.fill();
  lctx.strokeStyle = '#2b2a26'; lctx.lineWidth = 3; lctx.beginPath(); lctx.moveTo(0, cy); lctx.lineTo(W, cy); lctx.moveTo(cx, 0); lctx.lineTo(cx, H); lctx.stroke();
  lctx.lineWidth = 4; [92, 110].forEach(r => { lctx.beginPath(); lctx.arc(cx, cy, r, 0, Math.PI * 2); lctx.stroke(); });
  lctx.fillStyle = '#16150f'; lctx.font = '700 130px Georgia, serif'; lctx.textAlign = 'center'; lctx.textBaseline = 'middle'; lctx.fillText(n, cx, cy + 8);
  for (let i = 0; i < 40; i++) { lctx.fillStyle = `rgba(0,0,0,${Math.random() * .25})`; lctx.fillRect(Math.random() * W, Math.random() * H, 1 + Math.random() * 2, 1 + Math.random() * 3); }
}
function runLeader(done) {
  cancelAnimationFrame(leaderRaf); silver.classList.add('leader'); silver.classList.remove('play');
  const t0 = performance.now(), per = 520, total = per * 5;
  let last = 0;
  const f = now => {
    const e = now - t0; if (!cOn) { silver.classList.remove('leader'); return; }
    if (e >= total) { silver.classList.remove('leader'); done(); return; }
    const n = 5 - Math.floor(e / per);
    if (n !== last) { last = n; if (soundOn && cVisible) tone(1000, .05, 'sine', .03); }
    drawLeader(n, (e % per) / per); leaderRaf = requestAnimationFrame(f);
  }; leaderRaf = requestAnimationFrame(f);
}
function loadReel(i, withLeader = true) {
  cReel = (i + REELS.length) % REELS.length; renderCine();
  cineV.src = REELS[cReel].src || `a/v/${REELS[cReel][0]}.mp4`; cineV.preload = 'auto';
  const go = () => { if (!cOn) return; silver.classList.add('play'); cineV.currentTime = 0; cineV.play().catch(() => {});
    cSeen.add(cReel); if (cSeen.size >= 3) secret('reels'); };
  withLeader ? runLeader(go) : go();
  pjTip(`REEL ${String(cReel + 1).padStart(2, '0')} · ${REELS[cReel][2]}`);
}
function power(on) {
  cOn = on; pj.classList.toggle('on', on); $('#pjPwr').classList.toggle('flip', on);
  silver.classList.toggle('lit', on && cLit); pjBeam.classList.toggle('on', on && cLit); pjBeam.classList.toggle('flick', on);
  sfx(on ? 'switch' : 'tvOff');
  if (on) { placeBeam(); motor(true); loadReel(cReel); }
  else { motor(false); cineV.pause(); silver.classList.remove('play', 'leader'); cancelAnimationFrame(leaderRaf); renderCine(); pjTip(T('الجهاز مطفأ', 'PROJECTOR OFF')); }
}
$('#pjPwr').addEventListener('click', () => power(!cOn));
$('#pjLamp').addEventListener('click', e => { cLit = !cLit; anim(e.currentTarget, 'turn', 500); sfx('switch'); pj.classList.toggle('lit', cLit);
  silver.classList.toggle('unlit', !cLit); silver.classList.toggle('lit', cOn && cLit); pjBeam.classList.toggle('on', cOn && cLit);
  pjTip(cLit ? T('المصباح يعمل', 'LAMP ON') : T('المصباح مطفأ: البكرات تدور في الظلام', 'LAMP OFF · REELS RUN IN THE DARK')); });
$('#pjRew').addEventListener('click', e => { anim(e.currentTarget, 'turn', 500); if (!cOn) { power(true); return; }
  pj.classList.add('rew'); sfx('rewind'); pjTip(T('إرجاع البكرة', 'REWINDING')); cineV.pause();
  setTimeout(() => { pj.classList.remove('rew'); loadReel(cReel); }, 1100); });
$('#pjVol').addEventListener('click', e => { anim(e.currentTarget, 'turn', 500); cVol = (cVol + 1) % 3; sfx('click');
  pjTip('VOLUME ' + ['0', '|', '||'][cVol] + ' · ' + T(['صامت', 'منخفض', 'مرتفع'][cVol], ['MUTE', 'LOW', 'HIGH'][cVol])); });
$('#pjTone').addEventListener('click', e => { anim(e.currentTarget, 'turn', 500); cTone = (cTone + 1) % 4; silver.dataset.tone = cTone; sfx('click');
  pjTip('TONE · ' + T(['ألوان طبيعية', 'بني دافئ', 'أبيض وأسود', 'فيلم قديم'][cTone], ['NATURAL', 'SEPIA', 'NOIR', 'FADED FILM'][cTone])); });
$('#pjFocus').addEventListener('click', () => { sfx('click'); silver.classList.add('blur'); pjTip(T('ضبط البؤرة', 'RACK FOCUS'));
  setTimeout(() => silver.classList.remove('blur'), 650); });
pj.classList.add('lit');
$('#filmstrip').addEventListener('click', e => { const b = e.target.closest('.fs-fr'); if (!b) return; if (!cOn) { cReel = +b.dataset.i; power(true); } else { sfx('projector'); loadReel(+b.dataset.i); } });
$('.sv-frame').addEventListener('click', () => { if (!cOn) power(true); else loadReel(cReel + 1); });
cineV.addEventListener('ended', () => loadReel(cReel + 1));
new IntersectionObserver(([en]) => { cVisible = en.isIntersecting; if (!cVisible && cOn) cineV.pause(); else if (cVisible && cOn && silver.classList.contains('play')) cineV.play().catch(() => {}); if (cVisible) placeBeam(); }, { threshold: .15 }).observe(cineBox);

/* header: every control reacts */
$$('#nav a').forEach(a => a.addEventListener('click', () => { anim(a, 'zap', 450); sfx('switch');
  const h = $(a.getAttribute('href') + ' .sec-head h2'); if (h) setTimeout(() => anim(h, 'tuned', 600), 650); }));
$('#brand').addEventListener('click', () => anim($('#brand'), 'hop', 600));
$('.rec').addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); e.currentTarget.classList.toggle('off'); sfx('click'); });
/* studio ON AIR sign: click to go live */
$('#onairSign').addEventListener('click', e => { const b = e.currentTarget, on = b.classList.toggle('live'); sfx(on ? 'tvOn' : 'switch');
  toast(on ? T('أنت الآن على الهواء. راسلنا لنبدأ', 'You are on air. Message us and we start') : T('انتهى البث', 'Off air')); });
setTimeout(() => new IntersectionObserver(([en], o) => { if (en.isIntersecting) { o.disconnect(); setTimeout(() => $('#onairSign').classList.add('live'), 700); } }, { threshold: .6 }).observe($('#onairSign')), 0);
/* ================= reveal + nav highlight ================= */
$$('.sec-head, .onair-grid, .cine, .filmstrip, .deck-wrap, .fm-grid, .shelf, .end-card').forEach(el => el.classList.add('reveal'));
const ro = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); ro.unobserve(e.target); } }), { rootMargin: '0px 0px -12% 0px' });
$$('.reveal').forEach(el => ro.observe(el));
const navMap = new Map($$('#nav a').map(a => [a.getAttribute('href').slice(1), a]));
new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { $$('#nav a').forEach(a => a.classList.remove('on')); const a = navMap.get(e.target.id); if (a) a.classList.add('on'); } }), { rootMargin: '-45% 0px -50% 0px' }).observe && ['onair', 'wall', 'cinema', 'tapes', 'fm', 'contact'].forEach(id => new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { $$('#nav a').forEach(a => a.classList.remove('on')); navMap.get(id).classList.add('on'); } }), { rootMargin: '-45% 0px -50% 0px' }).observe($('#' + id)));

/* ================= go ================= */
applyLang(); eraMedia();
drawTicks();
/* ================= make your tape (order builder) ================= */
(() => {
  const BUD = { ar: ['أقل من 20 ألف ج.م', '20 إلى 50 ألف ج.م', 'أكثر من 50 ألف ج.م', 'اقترحوا أنتم'], en: ['Under EGP 20k', 'EGP 20k to 50k', 'Over EGP 50k', 'You suggest'] };
  const WHEN = { ar: ['فورًا', 'خلال شهر', 'أستكشف الآن'], en: ['Right away', 'Within a month', 'Just exploring'] };
  const st = { tracks: [], bud: -1, when: -1 };
  const name = $('#mkName');
  function render() {
    name.placeholder = name.dataset['ph' + (lang === 'ar' ? 'Ar' : 'En')];
    $('#mkChips').innerHTML = SHORT[lang].map((s, i) => `<button class="chip ${st.tracks.includes(i) ? 'on' : ''}" data-i="${i}" style="--c:${TAPES[i].c}"><i class="dot"></i>${s}</button>`).join('');
    $('#mkList').innerHTML = st.tracks.map((i, n) => `<li style="--c:${TAPES[i].c}"><span>${String(n + 1).padStart(2, '0')}</span>${TAPES[i][lang][0]}<button data-x="${i}" aria-label="remove">×</button></li>`).join('') || `<li class="empty">${T('الشريط فارغ. اختر مسارًا واحدًا على الأقل.', 'The tape is empty. Pick at least one track.')}</li>`;
    $('#mkBudget').innerHTML = BUD[lang].map((b, i) => `<button class="${st.bud === i ? 'on' : ''}" data-b="${i}">${b}</button>`).join('');
    $('#mkWhen').innerHTML = WHEN[lang].map((b, i) => `<button class="${st.when === i ? 'on' : ''}" data-w="${i}">${b}</button>`).join('');
    $('#mkSide').textContent = `SIDE A · ${st.tracks.length} TRACK${st.tracks.length === 1 ? '' : 'S'} · C-${Math.max(30, st.tracks.length * 15)}`;
    $('#mkSend').disabled = !st.tracks.length;
    $('#mkCas').style.setProperty('--c', st.tracks.length ? TAPES[st.tracks[st.tracks.length - 1]].c : '#92C5B4');
  }
  $('#mkTape').addEventListener('click', e => {
    const c = e.target.closest('[data-i]'), x = e.target.closest('[data-x]'), b = e.target.closest('[data-b]'), w = e.target.closest('[data-w]');
    if (c) { const i = +c.dataset.i, k = st.tracks.indexOf(i); if (k < 0) { if (st.tracks.length < 8) st.tracks.push(i); sfx('detent'); anim($('#mkCas'), 'bump', 350); } else { st.tracks.splice(k, 1); sfx('click'); } }
    else if (x) { st.tracks.splice(st.tracks.indexOf(+x.dataset.x), 1); sfx('click'); }
    else if (b) { st.bud = +b.dataset.b; sfx('click'); }
    else if (w) { st.when = +w.dataset.w; sfx('click'); }
    else return;
    render();
  });
  $('#mkSend').addEventListener('click', async () => {
    const cas = $('#mkCas'); cas.classList.add('rec'); sfx('tape'); $('#mkSend').disabled = true;
    await new Promise(r => setTimeout(r, 1800));
    cas.classList.remove('rec');
    const lines = [T('مرحبًا بلانيت، هذا شريطي:', 'Hello Planet, here is my tape:'),
      T('المشروع: ', 'Project: ') + (name.value.trim() || '—'),
      T('المسارات:', 'Tracks:'), ...st.tracks.map((i, n) => `${n + 1}. ${TAPES[i][lang][0]}`)];
    if (st.bud >= 0) lines.push(T('الميزانية الشهرية: ', 'Monthly budget: ') + BUD[lang][st.bud]);
    if (st.when >= 0) lines.push(T('البداية: ', 'Start: ') + WHEN[lang][st.when]);
    secret('mixtape');
    window.open(WA + '?text=' + encodeURIComponent(lines.join('\n')), '_blank', 'noopener');
    $('#mkSend').disabled = false;
  });
  $('#kRec').addEventListener('click', () => setTimeout(() => $('#mkTape').scrollIntoView({ behavior: 'smooth', block: 'center' }), 500));
  mkRender = render; render();
})();

/* ================= rotary phone: book a call ================= */
(() => {
  const HOURS = ['11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00', '20:00'];
  const wheel = $('#dialWheel'), nums = $('#dialNums');
  const st = { day: -1, hour: -1 };
  const ang = i => -60 - i * 27; // holes go counter-clockwise from upper right
  nums.innerHTML = '';
  wheel.innerHTML = HOURS.map((h, i) => { const a = ang(i); return `<button class="hole" data-h="${i}" style="--a:${a}deg" aria-label="${h}"><span style="--a:${a}deg">${h.slice(0, 2)}</span></button>`; }).join('');
  function days() {
    const out = [], d = new Date(); let n = 0;
    while (out.length < 6 && n < 10) { n++; const x = new Date(d.getTime() + n * 864e5); if (x.getDay() === 5) continue; out.push(x); }
    return out;
  }
  const DAYS = days();
  function render() {
    const loc = lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB';
    $('#bookDay').innerHTML = DAYS.map((x, i) => `<button class="${st.day === i ? 'on' : ''}" data-d="${i}">${x.toLocaleDateString(loc, { weekday: 'short', day: 'numeric', month: 'short' })}</button>`).join('');
    $('#dialPick').textContent = st.hour >= 0 ? HOURS[st.hour] : '--:--';
    const ok = st.day >= 0 && st.hour >= 0, go = $('#bookGo');
    go.setAttribute('aria-disabled', ok ? 'false' : 'true');
    if (ok) {
      const dl = DAYS[st.day].toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' });
      go.href = WA + '?text=' + encodeURIComponent(T('مرحبًا بلانيت، أودّ حجز مكالمة يوم ', 'Hello Planet, I would like to book a call on ') + dl + T(' الساعة ', ' at ') + HOURS[st.hour] + T(' بتوقيت القاهرة.', ' Cairo time.'));
    } else go.removeAttribute('href');
  }
  let spinning = false;
  wheel.addEventListener('click', e => {
    const b = e.target.closest('.hole'); if (!b || spinning) return;
    const i = +b.dataset.h, turn = 40 + (i + 1) * 27; spinning = true; ac();
    sfx('detent');
    const a = wheel.animate([{ transform: 'rotate(0)' }, { transform: `rotate(${turn}deg)`, offset: .45 }, { transform: 'rotate(0)' }], { duration: reduce ? 10 : 900 + i * 90, easing: 'cubic-bezier(.3,.7,.3,1)' });
    setTimeout(() => sfx('click'), 400); setTimeout(() => sfx('detent'), 700);
    a.finished.then(() => { spinning = false; st.hour = i; render(); sfx('phone'); });
  });
  $('#bookDay').addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (!b) return; st.day = +b.dataset.d; sfx('click'); render(); });
  $('#bookGo').addEventListener('click', e => { if ($('#bookGo').getAttribute('aria-disabled') === 'true') { e.preventDefault(); anim($('#rDial').hidden ? $('#bookAlt') : $('#rDial'), 'nudge', 400); toast(T('اختر اليوم ثم الساعة', 'Pick a day, then an hour')); } });
  /* each era books its own way: rotary dial (50s, 70s), push-button keypad (80s), a mobile with arrow keys (2000s), time slots on a phone (now), a holo ring (future) */
  const rdial = $('#rDial'), alt = document.createElement('div'); alt.id = 'bookAlt'; rdial.after(alt);
  const BK = {
    '50s': ['احجز مكالمة <em>بالقرص</em>', 'Book a call <em>on the dial</em>', '2. أدِر القرص إلى الساعة المناسبة', '2. Turn the dial to your hour'],
    '70s': ['احجز مكالمة <em>بالقرص</em>', 'Book a call <em>on the dial</em>', '2. أدِر القرص إلى الساعة المناسبة', '2. Turn the dial to your hour'],
    '80s': ['احجز مكالمة <em>بالأزرار</em>', 'Book a call <em>on the keypad</em>', '2. اضغط زر الساعة المناسبة', '2. Press the key for your hour'],
    '2000s': ['احجز مكالمة <em>من الجوال</em>', 'Book a call <em>from your mobile</em>', '2. تنقّل بالأسهم ثم اضغط OK', '2. Scroll with the arrows, then press OK'],
    now: ['احجز مكالمة <em>بلمسة</em>', 'Book a call <em>in one tap</em>', '2. اختر موعدًا متاحًا', '2. Tap a free slot'],
    future: ['احجز مكالمة <em>بالهولوغرام</em>', 'Book a call <em>by hologram</em>', '2. أدِر الحلقة إلى الساعة', '2. Spin the ring to your hour'] };
  let cur = 0, builtFor = '';
  const pick = i => { st.hour = i; cur = i; render(); paint(); sfx('detent'); if (navigator.vibrate) navigator.vibrate(8); };
  function paint() { alt.querySelectorAll('[data-h]').forEach(b => b.classList.toggle('on', +b.dataset.h === st.hour));
    alt.querySelectorAll('.bk-scr').forEach(s => { s.textContent = alt.classList.contains('bk-2000s') ? HOURS[cur] + (st.hour === cur ? ' ✓' : '') : (st.hour >= 0 ? HOURS[st.hour] : '--:--'); });
    const r = alt.querySelector('.bk-ring'); if (r) r.style.setProperty('--r', (st.hour >= 0 ? -st.hour * 36 : 0) + 'deg'); }
  function build() { const era = BK[eraCur()] ? eraCur() : '70s', rot = era === '50s' || era === '70s', t = BK[era];
    const h3 = $('#book .book-side h3'), l2 = $$('#book .book-l')[1];
    h3.dataset.ar = t[0]; h3.dataset.en = t[1]; h3.innerHTML = lang === 'ar' ? t[0] : t[1]; l2.dataset.ar = t[2]; l2.dataset.en = t[3]; l2.textContent = lang === 'ar' ? t[2] : t[3];
    rdial.hidden = !rot; alt.hidden = rot; alt.className = 'bk-alt bk-' + era;
    if (rot || builtFor === era + lang) { paint(); return; } builtFor = era + lang;
    if (era === '80s') alt.innerHTML = `<div class="bk-set"><div class="bk-scr">--:--</div><div class="bk-keys">${HOURS.map((h, i) => `<button data-h="${i}"><b>${(i + 1) % 10}</b><small>${h}</small></button>`).join('')}</div></div>`;
    else if (era === '2000s') alt.innerHTML = `<div class="bk-mob"><div class="bk-lcd"><small>${T('موعد المكالمة', 'Call time')}</small><b class="bk-scr">${HOURS[cur]}</b></div><div class="bk-pad"><button data-m="-1" aria-label="${T('السابق', 'Previous')}">▲</button><button data-m="ok">OK</button><button data-m="1" aria-label="${T('التالي', 'Next')}">▼</button></div></div>`;
    else if (era === 'now') alt.innerHTML = `<div class="bk-app"><p class="bk-app-h"><b>${T('مكالمة مع بلانيت', 'Call with Planet')}</b><span class="bk-scr">--:--</span></p><div class="bk-slots">${HOURS.map((h, i) => `<button data-h="${i}">${h}</button>`).join('')}</div></div>`;
    else alt.innerHTML = `<div class="bk-holo"><div class="bk-ring">${HOURS.map((h, i) => `<button data-h="${i}" style="--a:${i * 36}deg"><span>${h}</span></button>`).join('')}</div><div class="bk-core"><small>PLANET</small><b class="bk-scr">--:--</b></div></div>`;
    paint(); }
  alt.addEventListener('click', e => { ac(); const h = e.target.closest('[data-h]'); if (h) { pick(+h.dataset.h); return; }
    const m = e.target.closest('[data-m]'); if (!m) return;
    if (m.dataset.m === 'ok') { pick(cur); sfx('phone'); return; }
    cur = (cur + +m.dataset.m + HOURS.length) % HOURS.length; sfx('click'); paint(); });
  new MutationObserver(build).observe(root, { attributes: true, attributeFilter: ['data-era', 'lang'] });
  build();
  bookRender = render; render();
})();

/* ================= Planet sites switcher ================= */
(() => {
  const SITES = [
    { k: 'main', u: 'https://theplanetco.com', n: ['الموقع الرئيسي', 'Main site'], d: ['theplanetco.com', 'theplanetco.com'], f: [['خدماتنا كاملة', 'أعمال العملاء', 'فريق بلانيت'], ['All our services', 'Client work', 'The Planet team']] },
    { k: 'web', u: 'https://web.theplanetco.com', n: ['استوديو المواقع', 'Web studio'], d: ['web.theplanetco.com', 'web.theplanetco.com'], f: [['أكثر من 40 موقعًا منفّذًا', 'عربي وإنجليزي بوضع ليلي', 'باقات وأسعار واضحة'], ['40+ live sites', 'Arabic, English, day and night', 'Clear packages']] },
    { k: 'erp', u: 'https://erp.theplanetco.com', n: ['نظام ERP', 'ERP system'], d: ['erp.theplanetco.com', 'erp.theplanetco.com'], f: [['العملاء والمهام', 'المالية والرواتب', 'المحتوى والتقارير'], ['Clients & tasks', 'Finance & payroll', 'Content & reports']] },
    { k: 'game', u: 'https://game.theplanetco.com', n: ['لعبة بلانيت', 'Planet game'], d: ['game.theplanetco.com', 'game.theplanetco.com'], f: [['تجوّل في كوكب صغير', 'أوصل الملفات للاستوديوهات', 'تعرّف علينا وأنت تلعب'], ['Walk a tiny planet', 'Deliver briefs to studios', 'Meet us as you play']] },
    { k: 'games', u: 'https://games.theplanetco.com', n: ['فسحة: ألعاب مع الأصحاب', 'Fos7a: games with friends'], d: ['games.theplanetco.com', 'games.theplanetco.com'], f: [['أكثر من 40 لعبة مصرية', 'افتح غرفة وابعت الكود', 'بدون أي تحميل'], ['40+ Egyptian browser games', 'Open a room, share the code', 'Nothing to install']] },
    { k: 'v2', u: 'https://v2.theplanetco.com', n: ['بلانيت ثلاثي الأبعاد', 'Planet 3D'], d: ['v2.theplanetco.com', 'v2.theplanetco.com'], f: [['رحلة دخول المدار', 'مشاهد ثلاثية الأبعاد', 'تمرير سينمائي'], ['Entering orbit', '3D scenes', 'Cinematic scroll']] },
  ];
  const panel = $('#sites'), btn = $('#sitesBtn');
  function render() {
    const L = lang === 'ar' ? 0 : 1;
    $('#sitesRow').innerHTML = SITES.map((s, i) => `<article class="site-card" style="--i:${i}">
      <div class="sc-scr"><img src="a/sites/${s.k}.webp" alt="" loading="lazy"><i class="crt"></i><span class="sc-ch">CH ${String(i + 1).padStart(2, '0')}</span></div>
      <h4>${s.n[L]}</h4><p class="sc-d" dir="ltr">${s.d[L]}</p>
      <ul>${s.f[L].map(x => `<li>${x}</li>`).join('')}</ul>
      <a class="btn mint sm" href="${s.u}" data-go="${i}" target="_blank" rel="noopener">${T('ادخل', 'Enter')} <span aria-hidden="true">↗</span></a></article>`).join('');
  }
  function open(on) {
    panel.hidden = !on; btn.classList.toggle('on', on); btn.setAttribute('aria-expanded', on);
    if (on) { sfx('detent'); panel.animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
  }
  btn.addEventListener('click', () => open(panel.hidden));
  $('#sitesX').addEventListener('click', () => open(false));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) open(false); });
  $('#sitesRow').addEventListener('click', e => {
    const a = e.target.closest('[data-go]'); if (!a) return;
    const z = $('#sitesZap'); z.classList.remove('on'); void z.offsetWidth; z.classList.add('on'); sfx('tshh');
    setTimeout(() => z.classList.remove('on'), 1100);
  });
  sitesRender = render; render();
})();

const TEAMIMG = new Set(["emp-001", "emp-002", "emp-003", "emp-011", "emp-013", "emp-014", "emp-017", "emp-018", "emp-020", "emp-021", "emp-022", "emp-023", "emp-new-1795605737906", "emp-new-1795949531102", "emp-new-1796482779495", "emp-usr-1786538282270", "emp-usr-1789282607735"]);
/* ================= live feed: latest work, channel guide, crew (Planet CRM) ================= */
(() => {
  const FEED = 'https://crm.theplanetco.com/api/public/site-feed';
  const SKIP = new Set(['planet', 'mohammed adel']);
  const TITLES = { 'CEO & Founder': 'المؤسس والرئيس التنفيذي', 'Head of Accounts & Team Management': 'مديرة الحسابات وإدارة الفريق', 'Chief Operating Officer (COO)': 'مدير العمليات', 'Motion Graphics Lead & Video Editor': 'قائد الموشن جرافيك ومونتير', 'Video Editor': 'مونتير', 'Trainee Video Editor': 'مونتيرة متدرّبة', 'Graphic Designer': 'مصمم جرافيك', 'AI Visual Production Trainee': 'متدرّبة إنتاج بصري بالذكاء الاصطناعي', 'Publishing & Scheduling Specialist': 'أخصائية النشر والجدولة', 'Finance, Collections & Logistics Manager': 'مدير المالية والتحصيل واللوجستيات', 'Marketing Strategist & Content Creator': 'استراتيجية تسويق وصانعة محتوى', 'trainee': 'متدرّب' };
  const TITLES_EN = { 'مراقب مالي': 'Financial controller', 'مساعدة إدارية': 'Administrative assistant', 'مخرج إبداعي': 'Creative director' };
  let data = null, guideAll = [];
  const esc = x => String(x == null ? '' : x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safe = u => /^(https:\/\/|a\/cv\/)/.test(u || '') ? esc(u) : '';
  const ago = d => { const n = Math.round((Date.now() - new Date(d + 'T12:00:00')) / 864e5); return n <= 0 ? T('اليوم', 'today') : n === 1 ? T('أمس', 'yesterday') : T(`قبل ${n} أيام`, `${n} days ago`); };
  function render() {
    if (!data) return;
    const seen = new Set(), works = (data.works || []).filter(w => safe(w.cover)).sort((a, b) => String(b.date).localeCompare(String(a.date))).filter(w => { const k = String(w.client).toLowerCase().replace(/[^a-z]/g, '').slice(0, 5); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 8);
    $('#liveGrid').innerHTML = works.map((w, i) => `<button class="lv" data-i="${i}" style="--i:${i}"><span class="lv-scr"><img src="${safe(w.cover)}" alt="" loading="lazy" referrerpolicy="no-referrer"><i class="crt"></i>${w.kind === 'video' ? '<b class="lv-play">▶</b>' : ''}<em class="lv-live"><i></i>${i < 2 ? 'LIVE' : 'REC'}</em></span><span class="lv-cap"><b>${esc(pubName(crmClient(data, w.client), w.client))}</b><small>${w.kind === 'video' ? T('فيديو', 'Video') : T('تصميم', 'Design')} · ${ago(w.date)}</small></span></button>`).join('');
    $('#liveGrid').onclick = e => { const b = e.target.closest('.lv'); if (!b) return; const w = works[+b.dataset.i]; sfx('tshh'); liveModal(w.kind === 'video' ? safe(w.video) : '', safe(w.cover), w.client); };
    /* every client: all CRM clients with their own logos, then the older brands kept in a/logos */
    const LOCAL = [['alashi', 'Alashi', 'العشي'], ['aljamalla', 'Al-Jamala', 'الجملة'], ['alshawa', 'Al Shawwa', 'الشوَّا'], ['alzaytouna', 'Al Zaytouna', 'الزيتونة'], ['belalhanif', 'Hanif Travel', 'حنيف للسياحة والسفر'], ['best-one', 'Best One', 'بست ون'], ['bossco', 'Bossco', 'بوسكو'], ['busla', 'Busla', 'بوصلة'], ['dive-art-oman', 'Dive Art Oman', 'دايف آرت عُمان'], ['fly29', 'Fly29', 'فلاي 29'], ['gaza-sky-geeks', 'Gaza Sky Geeks', 'غزة سكاي جيكس'], ['gms', 'GMS', 'جي إم إس'], ['graphic-in-motion', 'Graphic in Motion', 'جرافيك إن موشن'], ['hcsb', 'HCSB', 'HCSB'], ['healthy-choice', 'Healthy Choice', 'هيلثي تشويس'], ['implant-gate', 'Implant Gate', 'إمبلانت جيت'], ['ipp', 'IPP', 'IPP'], ['jagal', 'Jagal', 'جغل'], ['lorya', 'Lorya', 'لوريا'], ['mavirealty', 'Mavi Realty', 'مافي العقارية'], ['nexa', 'Nexa', 'نِكسا'], ['palesta', 'Palesta', 'باليستا'], ['palestine-drinks', 'Palestine Drinks', 'مشروبات فلسطين'], ['platfarm', 'Platfarm', 'بلات فارم'], ['qidra', 'Qedra', 'قدرة'], ['reesha', 'Reesha', 'ريشة'], ['rocab', 'Rocab', 'ركاب'], ['seha-practo', 'Seha Practo', 'صحة براكتو'], ['sunlight', 'Sunlight', 'صن لايت'], ['tablia', 'Tablia', 'طبلية'], ['tadawa', 'Tadawa', 'تداوي'], ['terhal', 'Terhal', 'ترحال'], ['topaz', 'Topaz', 'توباز'], ['tulip-online', 'Tulip Online', 'توليب أونلاين'], ['uber', 'Uber', 'أوبر'], ['unitedinvestment', 'United Investment', 'يونايتد للاستثمار'], ['value', 'Value Dental', 'فاليو لطب الأسنان'], ['wakeelak', 'Wakeelak', 'وكيلك'], ['westeros', 'Westeros', 'ويستروس']];
    const crm = (data.clients || []).filter(c => safe(c.logoUrl) && !SKIP.has(String(c.name).toLowerCase()));
    const crmKeys = new Set(crm.map(c => ckey(c.name)));
    const allW = data.works || [], ins = data.insights || [];
    const wOf = k => { const u = new Set(); return allW.filter(w => ckey(w.client) === k && safe(w.cover) && !u.has(w.cover) && u.add(w.cover)); };
    const all = crm.map(c => { const k = ckey(c.name); return { k, c, src: esc(logoOf(c)), n: pubName(c), cur: !!c.current, ind: indOf(c), mask: false, w: wOf(k).length, x: ins.some(x => ckey(x.client) === k) }; })
      .concat(LOCAL.filter(l => !crmKeys.has(ckey(l[1])) && !crmKeys.has(ckey(l[0]))).map(l => ({ k: ckey(l[1]), c: null, local: l, src: `a/logos/${l[0]}.webp`, n: lang === 'ar' ? l[2] : l[1], cur: false, ind: '', mask: true, w: 0, x: false })));
    /* on air first, then the clients with the most to show */
    all.sort((a, b) => (b.cur - a.cur) || ((b.w + b.x * 3) - (a.w + a.x * 3)));
    guideAll = all;
    $('#guideCount').textContent = all.length + ' CH';
    $('#guideRows').innerHTML = `<div class="g-wall">${all.map((c, i) => `<button type="button" class="g-tv${c.cur ? ' cur' : ''}" data-i="${i}" style="--i:${i % 24}"><span class="g-ch">CH ${String(i + 1).padStart(2, '0')}</span><img class="${c.mask ? 'mask' : ''}" src="${c.src}" alt="${esc(c.n)}" loading="lazy" referrerpolicy="no-referrer"><b class="g-n">${esc(c.n)}</b>${c.ind ? `<small class="g-ind">${esc(c.ind)}</small>` : ''}<span class="g-meta">${c.w ? `<em>${c.w} ${T('عمل', 'works')}</em>` : ''}${c.x ? `<em>${T('نتائج', 'results')}</em>` : ''}</span>${c.cur ? '<i>ON AIR</i>' : ''}</button>`).join('')}</div>`;
    if (all.length > 12) {
      const w = $('#guideRows .g-wall'); w.classList.add('clip');
      $('#guideRows').insertAdjacentHTML('beforeend', `<button type="button" class="g-more" data-ar="مشاهدة المزيد (${all.length - 12})" data-en="See more (${all.length - 12})">${T('مشاهدة المزيد', 'See more')} (${all.length - 12})</button>`);
    }
    $('#guideRows').onclick = e => {
      const m = e.target.closest('.g-more');
      if (m) { sfx('click'); const w = $('#guideRows .g-wall'); const open = w.classList.toggle('clip'); m.textContent = open ? T('مشاهدة المزيد', 'See more') + ' (' + (all.length - 12) + ')' : T('عرض أقل', 'Show less'); if (open) $('#guideRows').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
      if (e.target.closest('.g-open')) { sfx('click'); const bk = $('#book') || $('#call') || $('#contact'); if (bk) bk.scrollIntoView({ behavior: 'smooth' }); return; }
      const b = e.target.closest('.g-tv'); if (b) { sfx('click'); openFile(all[+b.dataset.i]); } };
    /* the last row is never left with empty holes: free channels invite the next brand */
    const gFill = () => { const w = $('#guideRows .g-wall'); if (!w) return; $$('.g-open', w).forEach(x => x.parentNode.removeChild(x));
      if (w.classList.contains('clip') && all.length > 12) return;
      const cols = getComputedStyle(w).gridTemplateColumns.split(' ').filter(Boolean).length || 1, gap = (cols - all.length % cols) % cols;
      for (let k = 0; k < gap; k++) w.insertAdjacentHTML('beforeend', `<button type="button" class="g-tv g-open"><span class="g-ch">CH ${String(all.length + k + 1).padStart(2, '0')}</span><b class="g-free">+</b><figcaption>${T('قناتك القادمة', 'Your channel next')}</figcaption></button>`); };
    gFill(); addEventListener('resize', gFill); $('#guideRows').addEventListener('click', e => { if (e.target.closest('.g-more')) setTimeout(gFill, 30); });
    const team = (data.team || []).filter(t => t.name);
    $('#crewGrid').innerHTML = team.map((t, i) => {
      const ttl = lang === 'ar' ? (TITLES[t.title] || t.title) : (TITLES_EN[t.title] || t.title);
      return `<figure class="pass" style="--i:${i}"><span class="pass-top">PLANET · CREW PASS</span>${(TEAMIMG.has(t.id) || (t.photo && safe(t.photoUrl))) ? `<img src="${TEAMIMG.has(t.id) ? 'a/team/' + t.id + '.webp' : safe(t.photoUrl)}" data-alt="${t.photo && safe(t.photoUrl) ? safe(t.photoUrl) : ''}" alt="${esc(t.name)}" decoding="async" referrerpolicy="no-referrer">` : `<span class="pass-ph">${esc((t.nameEn || t.name)[0])}</span>`}<figcaption><b>${esc(lang === 'ar' ? t.name : (t.nameEn || t.name))}</b><small>${esc(ttl)}</small></figcaption><span class="pass-no">No. ${String(i + 1).padStart(3, '0')}</span></figure>`;
    }).join('');
    $$('#guideRows img').forEach(im => im.addEventListener('error', () => { im.style.visibility = 'hidden'; }, { once: true }));
    $$('#crewGrid img').forEach(im => im.addEventListener('error', () => { if (im.dataset.alt && !im.src.includes(im.dataset.alt)) { im.src = im.dataset.alt; return; } const s = document.createElement('span'); s.className = 'pass-ph'; s.textContent = 'P'; im.replaceWith(s); }));
  }
  /* client file: everything the CRM knows about one client, in the broadcast look */
  const cf = document.createElement('div'); cf.className = 'cf'; cf.hidden = true; cf.setAttribute('role', 'dialog'); cf.setAttribute('aria-modal', 'true');
  document.body.appendChild(cf);
  const closeFile = () => { cf.hidden = true; document.body.classList.remove('cf-open'); };
  cf.addEventListener('click', e => { if (e.target === cf || e.target.closest('.cf-x')) { sfx('click'); closeFile(); } });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !cf.hidden && $('#modal').hidden) closeFile(); });
  function openFile(g) {
    if (!g) return;
    const k = g.k, c = g.c, d = data || {};
    const seenC = new Set(), ws = (d.works || []).filter(w => ckey(w.client) === k && safe(w.cover) && !seenC.has(w.cover) && seenC.add(w.cover)).sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const x = (d.insights || []).find(i => ckey(i.client) === k);
    const vids = ws.filter(w => w.kind === 'video').length;
    const pct = v => v == null || !isFinite(v) ? '' : (v >= 0 ? '+' : '') + nf(Math.round(v)) + '%';
    const stat = (n, l, ch) => `<div class="cf-st"><b>${n}</b><small>${l}</small>${ch ? `<em class="${String(ch)[0] === '-' ? 'dn' : ''}">${ch}</em>` : ''}</div>`;
    const tp = x && x.topPost;
    const tpText = tp ? String(tp.text || '') : '';
    const okLink = tp && /^https:\/\/(www\.)?(instagram|facebook|tiktok)\.com\//.test(tp.link || '');
    cf.innerHTML = `<article class="cf-card">
      <button class="cf-x" type="button" aria-label="${T('إغلاق', 'Close')}">✕</button>
      <header class="cf-head"><span class="cf-logo${g.mask ? ' mask' : ''}"><img src="${g.src}" alt="" referrerpolicy="no-referrer"></span>
        <div><span class="cf-file">CLIENT FILE · ${g.cur ? '<i class="on">ON AIR</i>' : `<i>${T('أرشيف', 'ARCHIVE')}</i>`}</span>
        <h3 dir="auto">${esc(g.n)}</h3>
        <p>${g.ind ? `<span class="cf-chip">${esc(g.ind)}</span>` : ''}<span class="cf-chip">${g.cur ? T('عميل حالي', 'Current client') : T('عميل سابق', 'Past client')}</span>${c && lang === 'ar' ? `<span class="cf-chip" dir="ltr">${esc(EN_FIX[c.name] || c.name)}</span>` : ''}</p></div></header>
      <div class="cf-stats">${stat(nf(ws.length), T('عمل منشور', 'published works'))}${stat(nf(vids), T('فيديو', 'videos'))}${ws[0] ? stat(esc(ws[0].date), T('آخر نشر', 'last post')) : ''}${x ? stat(nf(x.reach), T(`وصول خلال ${x.period} يومًا`, `reach in ${x.period} days`), pct(x.reachChange)) + (x.views ? stat(nf(x.views), T('مشاهدة', 'views')) : '') + (x.engagement ? stat(nf(x.engagement), T('تفاعل', 'engagements')) : '') + (x.followers ? stat(nf(x.followers), T('متابع', 'followers'), pct(x.followersChange)) : '') : ''}</div>
      ${tp ? `<div class="cf-top">${safe(tp.thumb) ? `<img src="${safe(tp.thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}<div><span class="cf-lbl">${T('أنجح منشور', 'Top post')} · ${esc(tp.at || '')}</span><p dir="auto">${esc(tpText.slice(0, 170))}${tpText.length > 170 ? '…' : ''}</p><small>${T(`وصل إلى ${nf(tp.reach)} شخص`, `reached ${nf(tp.reach)} people`)}</small>${okLink ? ` <a href="${esc(tp.link)}" target="_blank" rel="noopener">${T('افتح المنشور', 'Open post')}</a>` : ''}</div></div>` : ''}
      ${ws.length ? `<span class="cf-lbl">${T('أحدث الأعمال من الاستوديو', 'Latest work from the studio')}</span><div class="cf-works">${ws.slice(0, 12).map((w, i) => `<button type="button" data-i="${i}"><img src="${safe(w.cover)}" alt="" loading="lazy" referrerpolicy="no-referrer">${w.kind === 'video' ? '<b>▶</b>' : ''}<small>${esc(w.date)}</small></button>`).join('')}</div>`
        : `<p class="cf-empty">${T('من العلامات التي عملت معها بلانيت. أعمالها محفوظة في أرشيف الاستوديو.', 'One of the brands Planet has worked with. Their work is kept in the studio archive.')}</p>`}
      <a class="btn cf-cta" href="#contact">${T('اعمل معنا مثلهم', 'Work with us like them')}</a>
    </article>`;
    cf.querySelectorAll('.cf-works button').forEach(b => b.addEventListener('click', () => { const w = ws[+b.dataset.i]; sfx('tshh'); liveModal(w.kind === 'video' ? safe(w.video) : '', safe(w.cover), g.n + ' · ' + w.date); }));
    cf.querySelectorAll('img').forEach(im => im.addEventListener('error', () => { im.style.visibility = 'hidden'; }, { once: true }));
    cf.querySelector('.cf-cta').addEventListener('click', closeFile);
    cf.hidden = false; document.body.classList.add('cf-open'); cf.querySelector('.cf-x').focus({ preventScroll: true });
  }
  window.openClientFile = name => { if (!data) return false; const k = ckey(name); const g = guideAll.find(x => x.k === k) || guideAll.find(x => x.n === name); if (g) openFile(g); return !!g; };
  function liveModal(vid, img, cap) {
    const m = $('#modal'), v = $('#mVid'), im = $('#mImg');
    if (vid) { v.src = vid; v.hidden = false; im.hidden = true; v.muted = !soundOn; v.play().catch(() => {}); } else { v.removeAttribute('src'); v.hidden = true; im.src = img; im.hidden = false; }
    $('#mCap').textContent = cap; m.hidden = false;
  }
  const load = () => planetFeed().then(d => { if (d) { data = d; render(); } });
  const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); load(); } }, { rootMargin: '600px' });
  io.observe($('#live')); io.observe($('#crew'));
  feedRender = render;
})();


/* ================= ON AIR everywhere: the TV, the wall, the cinema and the radio run on Planet CRM ================= */
/* Every visit reads the latest approved work from Zuhal and the latest saved page results; nothing to enter by hand. */
(() => {
  const SKIP = new Set(['planet', 'mohammed adel']);
  const BASE_CH = CH.length, BASE_REELS = REELS.slice(), BASE_WM = WM.map(m => m.slice());
  let data = null, pool = [], next = 0, wallT = 0, wallOn = false;
  const nameOf = (d, c) => pubName(crmClient(d, c), c);
  const insOf = (d, c) => (d.insights || []).find(x => ckey(x.client) === ckey(c));
  const insLine = (x, short) => {
    if (!x) return '';
    const ch = upT(x.reachChange);
    return short ? T(`وصلت صفحاتهم إلى ${nf(x.reach)} شخص خلال ${x.period} يومًا${ch}.`, `Their pages reached ${nf(x.reach)} people in ${x.period} days${ch}.`)
      : T(`خلال آخر ${x.period} يومًا حتى ${x.until}: وصلت الصفحات إلى ${nf(x.reach)} شخص${ch}${x.views ? `، و${nf(x.views)} مشاهدة` : ''}${x.engagement ? `، و${nf(x.engagement)} تفاعل` : ''}${x.followers ? `، ويتابعها ${nf(x.followers)}${upT(x.followersChange)}` : ''}.`,
          `Last ${x.period} days to ${x.until}: pages reached ${nf(x.reach)} people${ch}${x.views ? `, ${nf(x.views)} views` : ''}${x.engagement ? `, ${nf(x.engagement)} engagements` : ''}${x.followers ? `, ${nf(x.followers)} followers${upT(x.followersChange)}` : ''}.`);
  };
  function apply(d) {
    data = d;
    const works = (d.works || []).filter(w => safeU(w.cover) && !SKIP.has(String(w.client).toLowerCase())).sort((a, b) => String(b.date).localeCompare(String(a.date)));
    if (!works.length) return;
    /* best first: awarded work, then the newest of each client */
    const byClient = new Map(); works.forEach(w => { const k = ckey(w.client); if (!byClient.has(k)) byClient.set(k, []); byClient.get(k).push(w); });
    const ranked = [...byClient.values()].map(l => l.find(w => w.award) || l[0]);
    const vids = [...byClient.values()].map(l => l.find(w => w.kind === 'video' && safeU(w.video))).filter(Boolean);

    /* hero TV: a live channel for every client we have work or page results for, after the service channels */
    CH.length = BASE_CH;
    const fix = u => safeU(u).replace(/&amp;/g, '&');
    const clientCh = [];
    byClient.forEach(l => {
      const vw = l.find(w => w.kind === 'video' && safeU(w.video)), w = vw || l[0], n = w.client, cl = crmClient(d, n), x = insOf(d, n);
      const ar = pubName(cl, n), en = cl ? (EN_FIX[cl.name] || cl.name) : n;
      const indA = cl ? (IND_AR[cl.industry] || cl.industry || '') : '', indE = cl ? (IND_EN[cl.industry] || cl.industry || '') : '';
      clientCh.push({ live: 1, key: ckey(n), file: n, vid: !!vw, date: w.date, v: vw ? fix(vw.video) : '', poster: fix(w.cover),
        ar: [ar, `${vw ? 'آخر فيديو' : 'آخر تصميم'} نشرناه لـ ${ar} بتاريخ ${w.date}، من ${l.length} ${l.length > 2 && l.length < 11 ? 'أعمال' : 'عملًا'} في الأرشيف.${x ? ` وبالأرقام: وصلت صفحاتهم إلى ${nf(x.reach)} شخص خلال ${x.period} يومًا${upT(x.reachChange)}.` : ''}`, ['بث مباشر من الاستوديو', indA || 'بلانيت', w.date].filter(Boolean)],
        en: [en, `The latest ${vw ? 'video' : 'design'} we published for ${en}, on ${w.date}; ${l.length} works in the archive.${x ? ` By the numbers: their pages reached ${nf(x.reach)} people in ${x.period} days${upT(x.reachChange)}.` : ''}`, ['Live from the studio', indE || 'Planet', w.date].filter(Boolean)] });
    });
    /* clients whose pages we run but with no work in the feed yet: their best post is the channel */
    (d.insights || []).filter(x => !byClient.has(ckey(x.client)) && !SKIP.has(String(x.client).toLowerCase()) && x.topPost && safeU(x.topPost.thumb)).forEach(x => {
      const cl = crmClient(d, x.client), ar = pubName(cl, x.client), en = cl ? (EN_FIX[cl.name] || cl.name) : x.client;
      clientCh.push({ live: 1, key: ckey(x.client), file: x.client, vid: false, date: x.topPost.at || x.until, v: '', poster: fix(x.topPost.thumb),
        ar: [ar, `أنجح منشور لـ ${ar} في آخر ${x.period} يومًا وصل إلى ${nf(x.topPost.reach)} شخص، وصفحاتهم كلها وصلت إلى ${nf(x.reach)} شخص${upT(x.reachChange)}.`, ['نتائج الصفحات', 'إدارة المنصات', x.until]],
        en: [en, `${en}'s top post in the last ${x.period} days reached ${nf(x.topPost.reach)} people; their pages reached ${nf(x.reach)}${upT(x.reachChange)}.`, ['Page results', 'Social management', x.until]] });
    });
    clientCh.sort((a, b) => (b.vid - a.vid) || String(b.date).localeCompare(String(a.date)));
    /* the numbers bulletin: the three biggest reaches this month, read like the news */
    const top3 = (d.insights || []).filter(x => !SKIP.has(String(x.client).toLowerCase())).slice().sort((a, b) => b.reach - a.reach).slice(0, 3);
    if (top3.length) {
      const nmA = x => pubName(crmClient(d, x.client), x.client), nmE = x => { const c = crmClient(d, x.client); return c ? (EN_FIX[c.name] || c.name) : x.client; };
      const best = top3.find(x => x.topPost && safeU(x.topPost.thumb));
      CH.push({ live: 1, news: 1, key: 'news', v: '', poster: best ? fix(best.topPost.thumb) : 'a/w/m05.webp',
        ar: ['نشرة الأرقام', 'أعلى وصول لعملائنا هذا الشهر: ' + top3.map((x, i) => `${i + 1}. ${nmA(x)}: ${nf(x.reach)} شخص${upT(x.reachChange)}`).join('، ') + '.', ['أخبار الاستوديو', 'من Planet CRM', top3[0].until]],
        en: ['The numbers bulletin', 'Our clients\' biggest reach this month: ' + top3.map((x, i) => `${i + 1}. ${nmE(x)}: ${nf(x.reach)} people${upT(x.reachChange)}`).join(', ') + '.', ['Studio news', 'From Planet CRM', top3[0].until]] });
    }
    clientCh.forEach(c => CH.push(c));
    /* the archive: every other client still gets its own channel, with its logo on air */
    const onTv = new Set(clientCh.map(c => c.key));
    (d.clients || []).filter(c => !SKIP.has(String(c.name).toLowerCase()) && !onTv.has(ckey(c.name)) && logoOf(c)).forEach(c => {
      const ar = pubName(c), en = EN_FIX[c.name] || c.name, iA = IND_AR[c.industry] || c.industry || '', iE = IND_EN[c.industry] || c.industry || '';
      CH.push({ live: 1, logo: 1, key: ckey(c.name), file: c.name, v: '', poster: logoOf(c),
        ar: [ar, `${ar}${iA ? `، ${iA}` : ''}. ${c.current ? 'عميل حالي على الهواء مع بلانيت.' : 'من أرشيف بلانيت: علامة عملنا معها وما زلنا نعتز بها.'}`, [c.current ? 'على الهواء' : 'من الأرشيف', iA || 'بلانيت'].filter(Boolean)],
        en: [en, `${en}${iE ? `, ${iE}` : ''}. ${c.current ? 'A current client, on air with Planet.' : 'From the Planet archive: a brand we have worked with.'}`, [c.current ? 'On air' : 'From the archive', iE || 'Planet'].filter(Boolean)] });
    });
    if (ch >= CH.length) ch = 0;
    renderRemote(); if (ch >= 0) renderChannel(ch, true);

    /* TV wall: twelve screens, newest work of twelve clients, then they keep changing */
    pool = ranked.concat(works.filter(w => !ranked.includes(w)));
    pool.slice(0, 12).forEach((w, i) => setScreen(i, w));
    next = 12 % Math.max(1, pool.length);

    /* cinema: the reels are the real videos */
    const reels = vids.slice(0, 10).map(w => Object.assign([w.id, nameOf(d, w.client), w.client], { src: safeU(w.video).replace(/&amp;/g, '&'), img: safeU(w.cover).replace(/&amp;/g, '&') }));
    if (reels.length >= 3) { REELS.length = 0; reels.forEach(r => REELS.push(r)); if (cReel >= REELS.length) cReel = 0; renderCine(); }

    /* radio: a band of real results, best first */
    const ins = (d.insights || []).filter(x => x.reach > 0 && !SKIP.has(String(x.client).toLowerCase())).slice(0, 10);
    RESULTS.length = 0;
    ins.forEach((x, i) => { const f = Math.round((88.5 + i * (18 / Math.max(1, ins.length))) * 10) / 10, br = nameOf(d, x.client), chI = CH.findIndex(c => c.live && c.key === ckey(x.client));
      const post = x.topPost && x.topPost.text ? x.topPost : null;
      RESULTS.push({ f, res: 1, short: br, ch: chI, thumb: post && safeU(x.topPost.thumb) ? safeU(x.topPost.thumb).replace(/&amp;/g, '&') : '', link: post && safeU(post.link) ? safeU(post.link) : '',
        ar: [`${br} · ${nf(x.reach)} وصول`, insLine(x) + (post && post.reach >= 1000 ? ` أنجح منشور: «${post.text.slice(0, 90)}${post.text.length > 90 ? '…' : ''}» وصل إلى ${nf(post.reach)}.` : '')],
        en: [`${x.client} · ${nf(x.reach)} reach`, insLine(x) + (post && post.reach >= 1000 ? ` Top post reached ${nf(post.reach)}.` : '')] }); });
    $('#bandRes').hidden = !RESULTS.length;
    if (band === 'res') { lastSt = undefined; drawTicks(); renderStation(true); }
    /* ticker carries the live headlines unless the admin wrote one */
    if (!(customTicker && customTicker[lang].length)) liveTicker(ins, ranked);
  }
  function liveTicker(ins, ranked) {
    /* every headline is a whole sentence: who, what happened, and when (no bare "name · yesterday") */
    const MON = { ar: ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'], en: ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'] };
    const dayT = s => { const d = new Date(s + 'T12:00:00'); return isNaN(d) ? '' : T(`${d.getDate()} ${MON.ar[d.getMonth()]}`, `${MON.en[d.getMonth()]} ${d.getDate()}`); };
    const kindT = w => w.kind === 'video' ? T('فيديو جديد', 'a new video') : (w.slides > 1 ? T(`تصميم من ${w.slides} صور`, `a ${w.slides}-slide design`) : T('تصميم جديد', 'a new design'));
    const fresh = ranked.filter(w => w.date && (Date.now() - new Date(w.date + 'T12:00:00')) < 21 * 864e5).slice(0, 6);
    tickLive = ins.filter(x => x.reach >= 1000).slice(0, 6).map(x => ['live', T(
        `حملات ${nameOf(data, x.client)} وصلت إلى ${nf(x.reach)} شخص خلال آخر ${x.period} يومًا` + (x.reachChange > 0 ? `، بزيادة ${Math.round(x.reachChange)}% عن الفترة السابقة` : ''),
        `${x.client}'s content reached ${nf(x.reach)} people in the last ${x.period} days` + (x.reachChange > 0 ? `, up ${Math.round(x.reachChange)}% on the period before` : ''))])
      .concat(fresh.map(w => ['new', T(`نشرنا ${kindT(w)} لـ ${nameOf(data, w.client)} يوم ${dayT(w.date)}`, `We published ${kindT(w)} for ${w.client} on ${dayT(w.date)}`)]));
    buildTicker();
  }
  function setScreen(i, w) {
    const el = $$('#wallScreens .scr')[i]; if (!el || !w) return;
    const cover = safeU(w.cover), vid = w.kind === 'video' ? safeU(w.video) : '';
    WM[i] = ['L', { cover: cover.replace(/&amp;/g, '&'), video: vid.replace(/&amp;/g, '&') }, `${nameOf(data, w.client)} · ${agoT(w.date)}`, `${w.client} · ${agoT(w.date)}`];
    el.classList.add('flip');
    setTimeout(() => {
      el.innerHTML = vid ? `<video src="${vid}" poster="${cover}" muted playsinline loop preload="${wallOn ? 'auto' : 'none'}"></video>` : `<img src="${cover}" alt="" loading="lazy" referrerpolicy="no-referrer">`;
      el.dataset.old = el.innerHTML;
      const v = el.querySelector('video'); if (v && wallOn) v.play().catch(() => {});
      const im = el.querySelector('img'); if (im) im.addEventListener('error', () => { const b = BASE_WM[i]; WM[i] = b; el.innerHTML = b[0] === 'v' ? `<video src="a/v/${b[1]}.mp4" muted playsinline loop></video>` : `<img src="a/w/${b[1]}.webp" alt="">`; }, { once: true });
      el.classList.remove('flip');
    }, 260);
  }
  /* one screen changes every few seconds while the wall is in view */
  new IntersectionObserver(([e]) => { wallOn = e.isIntersecting; clearInterval(wallT); if (!wallOn || pool.length <= 12 || root.dataset.motion === 'still') return;
    wallT = setInterval(() => { if (document.hidden) return; const i = Math.floor(Math.random() * 12); setScreen(i, pool[next]); next = (next + 1) % pool.length; sfx('tick'); }, 4200); }, { threshold: .2 }).observe($('#wallbox'));
  $('#bandRes').hidden = true;
  const go = () => planetFeed().then(d => { if (d) apply(d); });
  setTimeout(go, 500);
  /* the visitor's language changes the words, not the data */
  liveRender = () => { if (data) apply(data); };
})();

/* ================= phase 5: Cairo clock, resume, season, section cuts ================= */
(() => {
  const fmt = o => new Intl.DateTimeFormat('en-GB', Object.assign({ timeZone: 'Africa/Cairo', hour12: false }, o));
  const fT = fmt({ hour: '2-digit', minute: '2-digit' }), fS = fmt({ second: '2-digit' }), fF = fmt({ hour: '2-digit', minute: '2-digit', second: '2-digit' }), fH = fmt({ hour: 'numeric' }), fD = fmt({ weekday: 'short' });
  const cairo = $('#cairo');
  const tick = () => {
    const d = new Date();
    $('#cairoT').textContent = fT.format(d); $('#cairoS').textContent = ':' + fS.format(d).padStart(2, '0');
    const bc = $('#bootClock'); if (bc) bc.textContent = 'CAIRO ' + fF.format(d);
    const h = +fH.format(d), open = fD.format(d) !== 'Fri' && h >= 10 && h < 19;
    cairo.classList.toggle('open', open);
    cairo.dataset.msg = open ? T('الاستوديو في القاهرة مفتوح الآن، والفريق على الهواء', 'The Cairo studio is open now and the team is on air') : T('الاستوديو مغلق الآن. اترك رسالة وسنرد عليك صباحًا', 'The studio is closed now. Leave a message and we reply in the morning');
  };
  tick(); setInterval(tick, 1000);
  cairo.addEventListener('click', () => { sfx('click'); toast(cairo.dataset.msg); });

  /* resume where the visitor left */
  const SECS = ['onair', 'wall', 'cinema', 'live', 'tapes', 'fm', 'crew', 'contact'];
  const NAMES = { onair: ['على الهواء', 'On air'], wall: ['غرفة التحكم', 'Control room'], cinema: ['السينما', 'Cinema'], live: ['على الهواء الآن', 'Live now'], tapes: ['الكاسيتات', 'Tapes'], fm: ['بلانيت FM', 'Planet FM'], crew: ['خلف الكواليس', 'Behind the scenes'], contact: ['تواصل', 'Contact'] };
  const last = ls.get('last', ''), visits = +ls.get('visits', 0) + 1; ls.set('visits', visits);
  const isNew = !sessionStorage.getItem('pl-sess'); sessionStorage.setItem('pl-sess', 1);
  if (isNew && visits > 1 && SECS.includes(last) && last !== 'onair') {
    setTimeout(() => {
      const r = $('#resume'); $('#resumeTo').textContent = T(NAMES[last][0], NAMES[last][1]); r.hidden = false; sfx('detent');
      $('#resumeGo').onclick = () => { r.hidden = true; document.getElementById(last).scrollIntoView({ behavior: 'smooth' }); };
      $('#resumeX').onclick = () => { r.hidden = true; };
      setTimeout(() => { r.hidden = true; }, 12000);
    }, 4500);
  }
  const so = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) ls.set('last', e.target.id); }), { rootMargin: '-50% 0px -50% 0px' });
  SECS.forEach(id => { const el = document.getElementById(id); if (el) so.observe(el); });

  /* floating buttons hide while scrolling */
  let scT; addEventListener('scroll', () => { root.classList.add('scrolling'); clearTimeout(scT); scT = setTimeout(() => root.classList.remove('scrolling'), 700); }, { passive: true });
  /* seasonal skin */
  const now = new Date(), m = now.getMonth() + 1, dd = now.getDate();
  if ((m === 12 && dd >= 20) || (m === 1 && dd <= 7)) {
    root.dataset.season = 'newyear';
    const yr = m === 12 ? now.getFullYear() + 1 : now.getFullYear();
    const sEl = $('#season'); sEl.hidden = false;
    const p = n => String(n).padStart(2, '0');
    const paint = () => {
      const left = Date.UTC(yr, 0, 1, -2) - Date.now();
      if (left > 0) sEl.innerHTML = `<b>${yr}</b><span>${T('بثّ خاص لرأس السنة', 'New Year special')}</span><code>${p(Math.floor(left / 36e5))}:${p(Math.floor(left / 6e4) % 60)}:${p(Math.floor(left / 1e3) % 60)}</code>`;
      else sEl.innerHTML = `<b>${yr}</b><span>${T('عام سعيد من بلانيت كرييتيف ماركتينج', 'Happy New Year from Planet Creative Marketing')}</span>`;
    };
    paint(); setInterval(paint, 1000);
    /* only over the hero, so it never sits on top of a section's text */
    const sAway = () => sEl.classList.toggle('away', scrollY > innerHeight * .45); addEventListener('scroll', sAway, { passive: true }); sAway();
    sEl.addEventListener('click', () => { sfx('chime'); confetti(); });
  }
  function confetti() {
    if (reduce) return;
    const cols = ['#92C5B4', '#ffe15a', '#ff6f8e', '#6ec1ff', '#ffffff'];
    for (let i = 0; i < 70; i++) {
      const c = document.createElement('i'); c.className = 'conf'; c.style.left = Math.random() * 100 + 'vw'; c.style.background = cols[i % cols.length];
      document.body.appendChild(c);
      const a = c.animate([{ transform: 'translateY(-20px) rotate(0deg)' }, { transform: `translateY(${innerHeight + 40}px) rotate(${Math.round(720 * Math.random())}deg)` }], { duration: 1800 + Math.random() * 1600, easing: 'cubic-bezier(.3,.2,.6,1)', delay: Math.random() * 400 });
      a.onfinish = () => c.parentNode && c.parentNode.removeChild(c);
    }
  }

  const ph = () => root.classList.toggle('past-hero', scrollY > innerHeight * .6); addEventListener('scroll', ph, { passive: true }); ph();
  /* cinematic cut between sections from the menu */
  $$('#nav a').forEach(a => a.addEventListener('click', () => { if (root.dataset.motion === 'still') return; const z = $('#eraZap'); z.classList.remove('go'); void z.offsetWidth; z.classList.add('go'); }));
})();

/* ================= phase 6: settings from the admin, tracking, reward, share, voice ================= */
const CFG = { reward_at: 6, reward_ar: 'هدية خاصة من بلانيت على أول مشروع معنا', reward_en: 'A special gift from Planet on your first project' };
function track(name, params) {
  try {
    (window.dataLayer = window.dataLayer || []).push(Object.assign({ event: name }, params || {}));
    if (window.gtag) window.gtag('event', name, params || {});
    if (window.fbq) window.fbq('trackCustom', name, params || {});
  } catch (e) { /* tracking never breaks the page */ }
}
document.addEventListener('click', e => {
  const a = e.target.closest('a[href*="wa.me"]'); if (!a) return;
  const sec = a.closest('section, aside, .sites, footer'); track('whatsapp_click', { place: sec ? (sec.id || sec.className.split(' ')[0]) : 'page' });
  if (window.fbq) window.fbq('track', 'Contact');
}, true);
(() => {
  fetch('api/settings.php', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(d => {
    if (!d) return;
    Object.assign(CFG, d);
    if (Array.isArray(d.hide)) d.hide.forEach(id => { const el = document.getElementById(id); if (el) el.hidden = true; });
    if (d.era && d.era !== 'now' && !ls.get('era', '')) { const b = document.querySelector(`.ctl-seg[data-k="era"] button[data-v="${d.era}"]`); if (b) b.click(); }
    if (d.offer_on && (d.offer_ar || d.offer_en)) {
      const bar = document.createElement('div'); bar.className = 'offer-bar';
      const link = /^https:\/\//.test(d.offer_link || '') ? d.offer_link : WA;
      const txt = document.createElement('span'); const go = document.createElement('a');
      go.className = 'btn mint sm'; go.href = link; go.target = '_blank'; go.rel = 'noopener';
      const x = document.createElement('button'); x.className = 'offer-x'; x.textContent = '✕'; x.setAttribute('aria-label', 'close');
      const paint = () => { txt.textContent = (lang === 'ar' ? d.offer_ar : d.offer_en) || d.offer_ar || d.offer_en; go.textContent = T('اطلب العرض', 'Get the offer'); };
      bar.append(Object.assign(document.createElement('b'), { textContent: 'BREAKING' }), txt, go, x); document.body.appendChild(bar); paint();
      x.addEventListener('click', () => bar.remove()); offerPaint = paint;
    }
    if (d.ticker_ar || d.ticker_en) { customTicker = { ar: String(d.ticker_ar || '').split('\n').map(s => s.trim()).filter(Boolean), en: String(d.ticker_en || '').split('\n').map(s => s.trim()).filter(Boolean) }; buildTicker(); }
    if (/^\d{6,20}$/.test(d.meta_pixel || '')) {
      /* standard Meta Pixel loader */
      !function (f, b, e, v, n, t, s) { if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); }; if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = []; t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s); }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
      window.fbq('init', d.meta_pixel); window.fbq('track', 'PageView');
    }
    if (/^G-[A-Z0-9]{4,14}$/.test(d.ga_id || '')) {
      const s = document.createElement('script'); s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + d.ga_id; document.head.appendChild(s);
      window.dataLayer = window.dataLayer || []; window.gtag = function () { window.dataLayer.push(arguments); }; window.gtag('js', new Date()); window.gtag('config', d.ga_id);
    }
    checkReward();
  }).catch(() => {});
})();

/* secrets reward */
function checkReward() {
  const need = Math.max(1, Math.min(KEYS.length, +CFG.reward_at || 6));
  if (got.size < need || ls.get('reward', '')) return;
  const code = 'ONAIR-' + Math.random().toString(36).slice(2, 6).toUpperCase(); ls.set('reward', code); showReward(code); track('secrets_reward', { found: got.size });
}
function showReward(code) {
  const box = document.createElement('div'); box.className = 'reward';
  const text = T(CFG.reward_ar, CFG.reward_en);
  box.innerHTML = `<p class="eyebrow">★ ${got.size}/${KEYS.length} SECRETS</p><h3></h3><p class="rw-t"></p><code></code><a class="btn mint" target="_blank" rel="noopener"></a><button class="rw-x" aria-label="close">✕</button>`;
  box.querySelector('h3').textContent = T('لقد اكتشفت أسرار البث!', 'You cracked the broadcast!');
  box.querySelector('.rw-t').textContent = text; box.querySelector('code').textContent = code;
  const a = box.querySelector('a'); a.textContent = T('استلم مكافأتك عبر واتساب', 'Claim it on WhatsApp');
  a.href = WA + '?text=' + encodeURIComponent(T(`مرحبًا بلانيت، اكتشفت ${got.size} أسرار في موقع ON AIR. كودي: ${code}`, `Hello Planet, I found ${got.size} secrets on ON AIR. My code: ${code}`));
  box.querySelector('.rw-x').addEventListener('click', () => box.remove());
  document.body.appendChild(box); sfx('chime');
}
const _secret = secret;
secret = k => { const had = got.has(k); _secret(k); if (!had) { track('secret_found', { key: k }); checkReward(); } };

/* share your tape as an image */
(() => {
  const btn = $('#mkShare'); if (!btn) return;
  btn.addEventListener('click', async () => {
    const tracks = [...$$('#mkList li:not(.empty)')].map(li => li.childNodes[1] ? li.childNodes[1].textContent : li.textContent);
    if (!tracks.length) { toast(T('أضف مسارًا واحدًا على الأقل', 'Add at least one track')); return; }
    const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#143659'); g.addColorStop(1, '#081626'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.strokeStyle = 'rgba(146,197,180,.08)'; for (let y = 0; y < H; y += 4) { x.beginPath(); x.moveTo(0, y); x.lineTo(W, y); x.stroke(); }
    const img = await new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = med().img; });
    if (img) x.drawImage(img, 90, 170, 900, 644);
    const name = $('#mkName').value.trim() || T('مشروعي', 'My project');
    x.direction = lang === 'ar' ? 'rtl' : 'ltr'; x.textAlign = 'center';
    x.fillStyle = '#14263b'; x.font = '800 54px Alexandria, system-ui, sans-serif'; x.fillText(name, W / 2, 300);
    x.fillStyle = '#3d4c58'; x.font = '600 24px ui-monospace, monospace'; x.fillText(`SIDE A · ${tracks.length} TRACKS`, W / 2, 345);
    x.fillStyle = '#92C5B4'; x.font = '700 30px ui-monospace, monospace'; x.fillText('MY TAPE · PLANET ON AIR', W / 2, 110);
    x.fillStyle = '#fff'; x.font = '600 40px Alexandria, system-ui, sans-serif';
    tracks.slice(0, 8).forEach((t, i) => { x.fillStyle = i % 2 ? '#e8f1ee' : '#fff'; x.fillText(`${String(i + 1).padStart(2, '0')} · ${t}`, W / 2, 900 + i * 52); });
    x.fillStyle = '#92C5B4'; x.font = '700 30px Alexandria, system-ui, sans-serif'; x.fillText('Planet Creative Marketing · onair.theplanetco.com', W / 2, H - 60);
    const blob = await new Promise(r => c.toBlob(r, 'image/png'));
    const file = new File([blob], 'my-planet-tape.png', { type: 'image/png' });
    track('tape_share', { tracks: tracks.length }); sfx('tape');
    if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: T('شريطي من بلانيت', 'My tape from Planet') }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'my-planet-tape.png'; document.body.appendChild(a); a.click(); a.remove();
    toast(T('تم حفظ صورة شريطك', 'Your tape image is saved'));
  });
})();

/* voice: ask Planet by speaking */
(() => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition, mic = $('#askMic'); if (!mic) return;
  if (!SR) { mic.hidden = true; return; }
  const KEYW = [['تقدم', 'خدم', 'تعمل', 'service', 'what do'], ['نبدأ', 'ابدأ', 'start', 'begin'], ['ذكاء', ' ai', 'artificial'], ['مقر', 'مكان', 'وين', 'أين', 'عنوان', 'where', 'location'], ['تحدث', 'كلم', 'اتصل', 'talk', 'call', 'speak']];
  let rec = null;
  mic.addEventListener('click', () => {
    if (rec) { rec.stop(); return; }
    rec = new SR(); rec.lang = lang === 'ar' ? 'ar-EG' : 'en-US'; rec.interimResults = false; rec.maxAlternatives = 1;
    mic.classList.add('on'); sfx('click');
    rec.onresult = e => {
      const said = e.results[0][0].transcript; say(said.replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), true); track('voice_question', {});
      const low = ' ' + said.toLowerCase(); let hit = -1;
      KEYW.forEach((ks, i) => { if (hit < 0 && i < QA.length && ks.some(k => low.includes(k))) hit = i; });
      const t = say('<span class="typing"><i></i><i></i><i></i></span>');
      setTimeout(() => {
        if (hit >= 0) { t.innerHTML = QA[hit][1][lang === 'ar' ? 0 : 1]; speak(t.textContent); }
        else {
          t.textContent = T('سؤال جميل. أرسله لفريقنا وسيرد عليك شخص حقيقي: ', 'Good question. Send it to our team and a real person will answer: ');
          const a = document.createElement('a'); a.href = WA + '?text=' + encodeURIComponent(said); a.target = '_blank'; a.rel = 'noopener'; a.textContent = T('أرسل عبر واتساب', 'Send on WhatsApp'); t.appendChild(a);
          speak(T('سؤال جميل. أرسله لفريقنا عبر واتساب', 'Good question. Send it to our team on WhatsApp'));
        }
        apBody.scrollTop = 1e6;
      }, 600);
    };
    rec.onend = () => { mic.classList.remove('on'); rec = null; };
    rec.onerror = () => { mic.classList.remove('on'); rec = null; toast(T('لم أسمعك جيدًا، جرّب مرة أخرى', 'I did not catch that, try again')); };
    rec.start();
  });
  function speak(text) {
    if (!soundOn || !window.speechSynthesis) return;
    const u = new SpeechSynthesisUtterance(text); u.lang = lang === 'ar' ? 'ar-SA' : 'en-GB'; u.rate = 1;
    const v = speechSynthesis.getVoices().find(x => x.lang.startsWith(lang === 'ar' ? 'ar' : 'en')); if (v) u.voice = v;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  }
})();

/* ================= control room: visitor settings ================= */
(() => {
  const panel = $('#ctl'), btn = $('#setBtn'); if (!panel) return;
  const st = { era: ls.get('era', 'now'), motion: ls.get('motion', reduce ? 'still' : 'full'), size: ls.get('size', 'n') };
  const apply = () => { root.dataset.era = st.era; root.dataset.motion = st.motion; root.dataset.size = st.size;
    $$('#ctl [data-k]').forEach(b => b.classList.toggle('on', st[b.dataset.k] === b.dataset.v));
    $('#ctlSound').classList.toggle('on', soundOn); $('#ctlVol').value = Math.round(vol * 100);
    $('#ctlTheme').classList.toggle('on', root.dataset.theme !== 'day'); $('#ctlLang').classList.toggle('on', lang === 'en'); };
  const open = o => { panel.classList.toggle('open', o); panel.setAttribute('aria-hidden', !o); btn.classList.toggle('on', o); if (o) apply(); };
  btn.addEventListener('click', () => { sfx('switch'); open(!panel.classList.contains('open')); });
  $('#ctlX').addEventListener('click', () => { sfx('click'); open(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') open(false); });
  panel.addEventListener('click', e => {
    const b = e.target.closest('[data-k]'); if (!b) return;
    st[b.dataset.k] = b.dataset.v; ls.set(b.dataset.k, b.dataset.v);
    if (b.dataset.k === 'era') { zapPage(); sfx('detent'); } else sfx('click');
    apply();
  });
  $('#ctlSound').addEventListener('click', () => { $('#tSound').click(); apply(); });
  $('#ctlTheme').addEventListener('click', () => { $('#themeBtn').click(); apply(); });
  $('#ctlLang').addEventListener('click', () => { $('#langBtn').click(); apply(); });
  $('#ctlVol').addEventListener('input', e => { vol = e.target.value / 100; ls.set('vol', vol); if (MG) MG.gain.value = vol; });
  $('#ctlVol').addEventListener('change', () => sfx('detent'));
  function zapPage() { const z = $('#eraZap'); z.classList.remove('go'); void z.offsetWidth; z.classList.add('go'); sfx('tshh'); }
  apply();
})();

/* ================= v3 · broadcast bar: dial needle + readout ================= */
(() => {
  const nav = $('#nav'), needle = $('#needle'), ro = $('#readout');
  if (!nav || !ro) return;
  function tune() {
    const a = $('#nav a.on');
    if (needle && nav.offsetWidth) { const nr = nav.getBoundingClientRect(); if (a) { const r = a.getBoundingClientRect(); needle.style.left = (r.left - nr.left + r.width / 2) + 'px'; } else needle.style.left = (root.dir === 'rtl' ? nr.width - 8 : 8) + 'px'; needle.classList.toggle('park', !a); }
    $('#roF').textContent = a ? 'FM ' + a.dataset.f : 'ON AIR'; $('#roN').textContent = a ? a.querySelector('span').textContent : T('الأقسام', 'Sections');
  }
  new MutationObserver(tune).observe(nav, { subtree: true, attributes: true, attributeFilter: ['class'] });
  ro.addEventListener('click', () => { const o = nav.classList.toggle('open'); ro.classList.toggle('open', o); sfx('click'); });
  $$('#nav a').forEach(a => a.addEventListener('click', () => ro.classList.remove('open')));
  document.addEventListener('click', e => { if (!nav.contains(e.target) && !ro.contains(e.target)) { nav.classList.remove('open'); ro.classList.remove('open'); } });
  addEventListener('resize', tune); $('#langBtn').addEventListener('click', () => setTimeout(tune, 30));
  new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) $$('#nav a.on').forEach(a => a.classList.remove('on')); }), { rootMargin: '-45% 0px -50% 0px' }).observe($('#hero'));
  setTimeout(tune, 60);
})();

/* ================= v3 · program monitor: the studio's big screen plays our latest real work ================= */
(() => {
  let vids = [], i = 0, t = null;
  function play() { const pm = $('#progmon'); if (!pm || !vids.length) return; const v = pm.querySelector('video');
    v.src = vids[i++ % vids.length]; v.play().then(() => pm.classList.add('on')).catch(() => {}); }
  const io = new IntersectionObserver(es => es.forEach(e => { const v = $('#progmon video'); if (!v) return; if (e.isIntersecting) { if (!v.src) play(); else v.play().catch(() => {}); t = t || setInterval(play, 14000); } else { v.pause(); clearInterval(t); t = null; } }));
  planetFeed().then(d => { if (!d || !d.works) return; vids = d.works.filter(w => w.kind === 'video' && safeU(w.video)).slice(0, 12).map(w => safeU(w.video).replace(/&amp;/g, '&')); io.observe(hero); });
  addEventListener('resize', () => setTimeout(() => { const pm = $('#progmon'); if (pm && vids.length && !pm.querySelector('video').src) play(); }, 200));
})();

/* ================= Najm on air: voice call that drives the studio ================= */
(() => {
  const AGENT = 'agent_6601mb48a1qhehjte2np350tbmz3', MAXS = 240;
  const SECS = ['top', 'onair', 'wall', 'cinema', 'tapes', 'fm', 'contact'];
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const clean = t => String(t || '').replace(/\s+/g, ' ').trim();
  const vis = el => { const r = el.getBoundingClientRect(); if (!(r.width > 4 && r.height > 4 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth)) return false;
    if (el.closest('[hidden],[aria-hidden="true"]')) return false;
    return el.checkVisibility ? el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) : getComputedStyle(el).visibility !== 'hidden'; };
  const settle = async () => { let last = -1; for (let i = 0; i < 40; i++) { await wait(100); if (Math.abs(scrollY - last) < 1) break; last = scrollY; } await wait(150); };
  const goSec = async id => { if (id === 'top') scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }); else { const el = document.getElementById(id); el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' }); await settle(); if (Math.abs(el.getBoundingClientRect().top) > 80) { el.scrollIntoView({ behavior: 'auto' }); await settle(); } } await settle(); };
  const nowSec = () => { if ($('#hero').getBoundingClientRect().bottom > innerHeight * .4) return 'top'; let best = 'top', bd = 1e9; SECS.forEach(id => { const el = id !== 'top' && document.getElementById(id); if (!el) return; const r = el.getBoundingClientRect(); const d = r.top <= innerHeight * .4 && r.bottom > innerHeight * .4 ? 0 : Math.abs(r.top); if (d < bd) { bd = d; best = id; } }); return best; };
  const bar = document.createElement('div'); bar.className = 'nj'; bar.hidden = true; bar.setAttribute('role', 'dialog');
  bar.innerHTML = '<span class="nj-lamp"><i></i>ON AIR</span><span class="nj-vu" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span><div class="nj-mid"><b class="nj-name"></b><small class="nj-st"></small><p class="nj-cap" dir="auto"></p></div><em class="nj-clock">04:00</em><button class="nj-btn nj-mute" type="button"></button><button class="nj-btn nj-end" type="button"></button>';
  const cur = document.createElement('span'); cur.className = 'nj-cur'; cur.setAttribute('aria-hidden', 'true');
  cur.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24"><path d="M4 3l15 8-6.4 1.9L9.7 20z" fill="#92C5B4" stroke="#0c1a2b" stroke-width="1.6" stroke-linejoin="round"/></svg><b></b>';
  const ring = document.createElement('span'); ring.className = 'nj-ring'; ring.hidden = true;
  document.body.append(bar, cur, ring);
  const st = bar.querySelector('.nj-st'), cap = bar.querySelector('.nj-cap'), clk = bar.querySelector('.nj-clock'), mute = bar.querySelector('.nj-mute'), end = bar.querySelector('.nj-end');
  let conv = null, stage = 'idle', left = MAXS, iv = 0, muted = false, ringT = 0;
  const label = () => { bar.querySelector('.nj-name').textContent = T('نجم · على الهواء', 'Najm · on air'); cur.querySelector('b').textContent = T('نجم', 'Najm');
    mute.textContent = muted ? T('شغّل الميكروفون', 'Unmute') : T('كتم', 'Mute'); end.textContent = T('إنهاء', 'End');
    bar.setAttribute('aria-label', T('مكالمة صوتية مع نجم', 'Voice call with Najm')); };
  const status = t => { st.textContent = t; };
  async function moveTo(el, tap) {
    el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' }); await wait(reduce ? 60 : 650);
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = Math.min(r.bottom - 6, innerHeight - 30);
    if (!cur.classList.contains('on')) { cur.style.transform = `translate(${innerWidth / 2}px,${innerHeight * .7}px)`; cur.classList.add('on'); await wait(40); }
    cur.style.transform = `translate(${x}px,${y}px)`; await wait(reduce ? 60 : 600);
    ring.hidden = false; Object.assign(ring.style, { left: r.left - 6 + 'px', top: r.top - 6 + 'px', width: r.width + 12 + 'px', height: r.height + 12 + 'px' });
    clearTimeout(ringT); ringT = setTimeout(() => { ring.hidden = true; }, 4200);
    if (tap) { cur.classList.add('tap'); await wait(240); cur.classList.remove('tap'); }
  }
  addEventListener('scroll', () => { ring.hidden = true; }, { passive: true });
  const clickables = () => $$('a[href],button,[role=button],.obj,.tape,[data-f]').filter(el => !bar.contains(el) && vis(el) && clean(el.innerText || el.getAttribute('aria-label')));
  const find = (text, act) => { const q = clean(text).toLowerCase(); if (!q) return null;
    const pool = act ? clickables() : $$('h1,h2,h3,p,li,a,button,b,span,figcaption,.obj').filter(el => !bar.contains(el) && vis(el));
    const name = el => clean(el.innerText || el.getAttribute('aria-label')).toLowerCase();
    return pool.find(el => name(el) === q) || pool.find(el => name(el).startsWith(q)) || pool.filter(el => name(el).includes(q)).sort((a, b) => name(a).length - name(b).length)[0] || null; };
  const blocked = el => { const h = (el.getAttribute && el.getAttribute('href')) || ''; return /^(tel:|mailto:)|wa\.me|whatsapp/i.test(h) || el.type === 'submit' || !!el.closest('form') && el.tagName === 'BUTTON'; };
  let feed = null; planetFeed().then(d => { feed = d; });
  function screen() {
    const sec = nowSec(), out = ['Section: ' + sec + '. Language: ' + lang + '. Theme: ' + (root.dataset.theme === 'day' ? 'day' : 'night') + '. Studio lights: ' + (lampOn ? 'on' : 'off') + '.'];
    const el = sec === 'top' ? $('#hero') : document.getElementById(sec);
    if (el) { const hs = $$('h1,h2,h3,.sub,.eyebrow', el).filter(vis).map(h => clean(h.innerText)).filter(Boolean).slice(0, 8); if (hs.length) out.push('Headings: ' + hs.join(' | ')); }
    const txt = $$('p,li,figcaption,.st-text,#stTitle,#stText', el || document.body).filter(vis).map(x => clean(x.innerText)).filter(t => t.length > 12).slice(0, 10);
    if (txt.length) out.push('Visible text: ' + txt.join(' | ').slice(0, 1400));
    const bs = [...new Set(clickables().map(b => clean(b.innerText || b.getAttribute('aria-label')).slice(0, 50)))].slice(0, 30);
    if (bs.length) out.push('Buttons and links: ' + bs.join(' | '));
    if (feed) {
      const nm = c => { const cl = (feed.clients || []).find(x => x.name === c || x.id === c); return cl ? (lang === 'ar' && cl.nameAr ? cl.nameAr : cl.name) : c; };
      const w = (feed.works || []).slice(0, 6).map(x => nm(x.client) + (x.date ? ' (' + x.date + ')' : '') + (x.kind ? ' ' + x.kind : ''));
      if (w.length) out.push('Latest real works from the CRM: ' + w.join('; '));
      const ins = (feed.insights || []).filter(x => x.reach > 0 && !/^planet$/i.test(x.client)).slice(0, 5).map(x => nm(x.client) + ': reached ' + x.reach + ' people in ' + x.period + ' days' + (x.reachChange > 0 ? ' (up ' + x.reachChange + '%)' : ''));
      if (ins.length) out.push('Real results (most successful first): ' + ins.join('; '));
      if (feed.clients) out.push('Clients on air: ' + feed.clients.length + '.');
    }
    return out.join('\n');
  }
  const hit = sel => { const o = $(sel); if (o) o.click(); return !!o; };
  const tools = {
    onair_read_screen: async () => screen(),
    onair_tune: async ({ section }) => { const id = SECS.includes(section) ? section : null; if (!id) return 'Unknown section. Allowed: ' + SECS.join(', ');
      const a = $(`#nav a[href="#${id}"]`); if (a) { await moveTo(a, true); }
      sfx('detent'); await goSec(id); return 'Tuned. ' + screen(); },
    onair_point_at: async ({ text }) => { const el = find(text, false); if (!el) return 'Not found on screen. Call onair_read_screen and use the exact visible text.'; await moveTo(el); return 'Pointing at: ' + clean(el.innerText || el.getAttribute('aria-label')).slice(0, 80); },
    onair_click: async ({ text }) => { const el = find(text, true); if (!el) return 'No such button is visible. Call onair_read_screen and use the exact visible text.';
      if (blocked(el)) { await moveTo(el); return 'Refused: the visitor presses this one. It is highlighted for them now.'; }
      await moveTo(el, true); el.click(); await wait(700); return 'Clicked. ' + screen(); },
    onair_studio: async ({ action }) => {
      const hero = () => nowSec() !== 'top' ? goSec('top') : wait(0);
      const obj = async k => { await hero(); const o = $('.obj.o-' + k); if (!o) return false; await moveTo(o, true); o.click(); return true; };
      let ok = false;
      if (action === 'lights') ok = await obj('onair');
      else if (action === 'tv_next') ok = await obj('tv');
      else if (action === 'tape_deck') ok = await obj('deck');
      else if (action === 'blueprint') { await hero(); const b = $('#tScan'); if (b) { await moveTo(b, true); b.click(); ok = true; } }
      else if (action === 'cinema_next') { await goSec('cinema'); const fs = $$('#filmstrip .fs-fr'); const on = fs.findIndex(x => x.classList.contains('on')); const nx = fs[(on + 1) % Math.max(1, fs.length)]; if (nx) { nx.scrollIntoView({ block: 'nearest', inline: 'center' }); await moveTo(nx, true); nx.click(); ok = true; } }
      else if (action === 'language_ar' || action === 'language_en') { const want = action.slice(-2); if (lang !== want) hit('#langBtn'); ok = true; label(); }
      else if (action === 'theme_toggle') ok = hit('#themeBtn');
      await wait(500); return ok ? 'Done. ' + screen() : 'That control is not on this layout.'; },
    onair_scroll: async ({ direction }) => { const top = direction === 'top' ? 0 : direction === 'bottom' ? document.documentElement.scrollHeight : scrollY + (direction === 'up' ? -1 : 1) * innerHeight * .8; scrollTo({ top, behavior: reduce ? 'auto' : 'smooth' }); await settle(); return 'Scrolled. ' + screen(); },
  };
  const clock = s => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  function finish(note) { clearInterval(iv); conv = null; stage = 'idle'; bar.classList.remove('live', 'speak'); cur.classList.remove('on'); ring.hidden = true;
    if (note) { status(note); cap.textContent = ''; setTimeout(() => { if (stage === 'idle') bar.hidden = true; }, 5000); } else bar.hidden = true;
    document.body.classList.remove('nj-on'); }
  async function hang(note) { const c = conv; conv = null; try { if (c) await c.endSession(); } catch (e) {} finish(note); }
  setTimeout(() => { try { window.__najmSdk = import('./a/najm-sdk.js'); } catch (e) {} }, 4000);
  async function call() {
    if (stage !== 'idle') { hang(); return; }
    stage = 'connecting'; muted = false; label(); bar.hidden = false; cap.textContent = ''; status(T('جارٍ الاتصال بالاستوديو…', 'Connecting to the studio…')); document.body.classList.add('nj-on'); sfx('click');
    if (askP && !askP.hidden) askP.hidden = true;
    let pre = null;
    try {
      /* ask for the microphone first, while the tap still counts as the user's gesture (iOS needs this) */
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) pre = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      if (AC && AC.state === 'suspended') try { AC.resume(); } catch (e) {}
      const { Conversation } = await (window.__najmSdk || import('./a/najm-sdk.js'));
      const clientTools = {}; Object.keys(tools).forEach(k => { clientTools[k] = async p => { try { return await tools[k](p || {}); } catch (e) { return 'The action failed on the page.'; } }; });
      let failed = false;
      const c = await Conversation.startSession({ agentId: AGENT, connectionType: 'websocket', clientTools,
        onConnect: () => { stage = 'live'; left = MAXS; bar.classList.add('live'); status(T('يستمع إليك', 'Listening')); clk.textContent = clock(left); clearInterval(iv);
          iv = setInterval(() => { left--; clk.textContent = clock(Math.max(0, left)); if (left <= 0) hang(T('انتهى وقت البث. يمكنك الاتصال مرة أخرى.', 'Air time is up. You can call again.')); }, 1000); track('najm_call', {}); },
        onDisconnect: () => { if (conv) { conv = null; finish(); } },
        onModeChange: m => { const sp = m && m.mode === 'speaking'; bar.classList.toggle('speak', sp); if (stage === 'live') status(sp ? T('يتحدث', 'Speaking') : muted ? T('الميكروفون مغلق', 'Microphone off') : T('يستمع إليك', 'Listening')); },
        onMessage: m => { if (m && m.message && (m.role === 'agent' || m.source === 'ai')) cap.textContent = m.message; },
        onError: msg => { failed = true; hang(/not authorized|access denied|3000|origin/i.test(String(msg || '')) ? T('تعذّر الوصول إلى نجم من هذا العنوان.', 'Najm could not be reached from this address.') : T('انقطع البث. حاول مرة أخرى.', 'The line dropped. Try again.')); } });
      if (failed || stage === 'idle') { try { await c.endSession(); } catch (e) {} return; }
      conv = c; if (pre) setTimeout(() => pre.getTracks().forEach(t => t.stop()), 1500);
    } catch (e) {
      if (pre) pre.getTracks().forEach(t => t.stop());
      const t = e && (e.name + ' ' + e.message) || ''; try { console.warn('najm call failed', t); track('najm_fail', { e: t.slice(0, 80) }); } catch (er) {}
      finish(/NotAllowed|Permission|denied/i.test(t) ? T('اسمح باستخدام الميكروفون من إعدادات المتصفح ثم حاول مجددًا.', 'Allow the microphone in your browser settings and try again.')
        : /NotFound|DevicesNotFound|NotReadable/i.test(t) ? T('لم نجد ميكروفونًا على هذا الجهاز.', 'No microphone was found on this device.')
        : T('الاستوديو مشغول الآن. حاول بعد قليل أو راسلنا على واتساب.', 'The studio is busy right now. Try again shortly or message us on WhatsApp.'));
    }
  }
  mute.addEventListener('click', () => { muted = !muted; if (conv) conv.setMicMuted(muted); label(); status(muted ? T('الميكروفون مغلق', 'Microphone off') : T('يستمع إليك', 'Listening')); });
  end.addEventListener('click', () => hang());
  addEventListener('pagehide', () => { if (conv) try { conv.endSession(); } catch (e) {} });
  $('#langBtn').addEventListener('click', () => setTimeout(label, 30));
  window.najmCall = call;
  const mic = $('#askMic'); if (mic) { const nm = mic.cloneNode(true); mic.replaceWith(nm); nm.hidden = false; nm.classList.add('nj-call'); nm.addEventListener('click', call); }
  const nb = $('#najmBtn'); if (nb) nb.addEventListener('click', call);
  label();
})();

/* ================= header music mixer: one track per era, level, play / pause, dips under voices ================= */
(() => {
  const TR = { '50s': [['سوينغ الفرقة الكبيرة', 'Big band swing'], ['روك آند رول', 'Rock and roll']], '70s': [['ديسكو فانك', 'Disco funk'], ['سول دافئ', 'Warm soul']],
    '80s': [['سينث بوب', 'Synth-pop'], ['إلكترو فانك', 'Electro funk']], '2000s': [['يورو دانس', 'Eurodance'], ['آر أند بي الألفينات', '2000s R&B pop']], now: [['لو فاي هاوس', 'Lo-fi house'], ['فيوتشر باس', 'Future bass']], future: [['مقصورة فضائية', 'Starship cockpit'], ['سايبر إلكترونيكا', 'Cyber electronica']] };
  const ERA_N = { '50s': ['الخمسينات', 'The 1950s'], '70s': ['السبعينات', 'The 1970s'], '80s': ['الثمانينات', 'The 1980s'], '2000s': ['التسعينات والألفينات', 'The 1990s and 2000s'], now: ['اليوم', 'Today'], future: ['المستقبل', 'The future'] };
  const panel = $('#mxPanel'), btn = $('#tMusic'); if (!panel || !btn) return;
  const MX = { on: ls.get('mx', true), vol: +ls.get('mxVol', 40), era: '', i: 0, cur: null, tok: 0, duck: 1 };
  const L = () => lang === 'ar' ? 0 : 1, era = () => TR[eraNow()] ? eraNow() : 'now', lvl = () => MX.vol / 100 * .5 * MX.duck;
  let paint = function () { const e = era(), t = TR[e][MX.i] || TR[e][0];
    btn.classList.toggle('on', MX.on && soundOn); panel.classList.toggle('playing', !!MX.cur);
    $('#mxName').textContent = t[L()]; $('#mxEra').textContent = ERA_N[e][L()]; $('#mxVol').value = MX.vol; $('#mxVolO').textContent = MX.vol;
    $('#mxList').innerHTML = Object.keys(TR).map(k => `<div class="mx-grp${k === e ? ' cur' : ''}"><small>${escH(ERA_N[k][L()])}</small>${TR[k].map((x, j) => `<button data-e="${k}" data-i="${j}" class="${k === e && j === MX.i ? 'on' : ''}">${escH(x[L()])}</button>`).join('')}</div>`).join(''); };
  function stop() { radFade(MX.cur, 1); MX.cur = null; MX.tok++; paint(); }
  function start() { const e = era(), tok = ++MX.tok; MX.era = e; if (!MX.on || !soundOn || document.hidden) { radFade(MX.cur, 1); MX.cur = null; paint(); return; }
    loadR('mx/' + e + '-' + (MX.i + 1)).then(b => { if (tok !== MX.tok || !b) return; radFade(MX.cur, 1.4); MX.cur = radPlay(b, Math.max(.0002, lvl()), true); paint(); }); paint(); }
  function setEra(e) { const b = $(`#ctl [data-k="era"][data-v="${e}"]`); if (b) b.click(); else root.dataset.era = e; }
  btn.addEventListener('click', e => { e.stopPropagation(); ac(); const o = panel.hidden; panel.hidden = !o; btn.setAttribute('aria-expanded', o); sfx('switch');
    if (o && !MX.cur && MX.on) { if (!soundOn) tSound.click(); start(); } paint(); });
  $('#mxX').addEventListener('click', () => { panel.hidden = true; btn.setAttribute('aria-expanded', false); sfx('click'); });
  document.addEventListener('click', e => { if (!panel.hidden && e.target.isConnected && !e.target.closest('#mxPanel,#tMusic,.o-mixer')) { panel.hidden = true; btn.setAttribute('aria-expanded', false); } });
  $('#mxPlay').addEventListener('click', () => { ac(); MX.on = !MX.cur; ls.set('mx', MX.on); if (MX.on) { if (!soundOn) tSound.click(); start(); } else stop(); sfx('click'); });
  const step = d => { const e = era(); MX.i = (MX.i + d + TR[e].length) % TR[e].length; MX.on = true; ls.set('mx', true); sfx('detent'); start(); };
  $('#mxPrev').addEventListener('click', () => step(-1)); $('#mxNext').addEventListener('click', () => step(1));
  $('#mxVol').addEventListener('input', e => { MX.vol = +e.target.value; ls.set('mxVol', MX.vol); $('#mxVolO').textContent = MX.vol; if (MX.cur && AC) MX.cur.g.gain.setTargetAtTime(Math.max(.0002, lvl()), AC.currentTime, .08); if (MX.vol === 0) stop(); else if (!MX.cur && MX.on) start(); });
  $('#mxList').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; MX.i = +b.dataset.i; MX.on = true; ls.set('mx', true); if (b.dataset.e !== era()) { MX.era = ''; setEra(b.dataset.e); } else start(); sfx('detent'); });
  new MutationObserver(() => { if (era() !== MX.era) { if (MX.era) MX.i = 0; if (MX.cur || MX.on) start(); else paint(); } }).observe(root, { attributes: true, attributeFilter: ['data-era', 'lang'] });
  tSound.addEventListener('click', () => setTimeout(() => soundOn ? (MX.on && start()) : stop(), 60));
  document.addEventListener('visibilitychange', () => document.hidden ? (radFade(MX.cur, .3), MX.cur = null) : (MX.on && soundOn && start()));
  addEventListener('pointerdown', () => { if (MX.on && soundOn && !MX.cur) setTimeout(start, 120); }, { once: true, capture: true });
  /* dip under any voice: radio, TV presenter, client video sound, tapes */
  setInterval(() => { const talk = RAD.bed || TVA.bed || window.__hpOn || (!tvVid.muted && tvVisible) || document.querySelector('.deck.playing, #deck.playing, .tape-show.playing');
    const d = talk ? .18 : 1; if (d !== MX.duck) { MX.duck = d; if (MX.cur && AC) MX.cur.g.gain.setTargetAtTime(Math.max(.0002, lvl()), AC.currentTime, .4); } }, 400);
  /* the console: three faders you swipe, a clear music off button and a mute-all button */
  const desk = $('#mxDesk'), MUTE = { music: 0, fx: 0, master: 0 };
  const getV = ch => ch === 'music' ? MX.vol / 100 : ch === 'fx' ? fxVol : vol;
  function setV(ch, v) { v = Math.max(0, Math.min(1, v));
    if (ch === 'music') { MX.vol = Math.round(v * 100); ls.set('mxVol', MX.vol); $('#mxVol').value = MX.vol; $('#mxVolO').textContent = MX.vol; if (MX.cur && AC) MX.cur.g.gain.setTargetAtTime(Math.max(.0002, lvl()), AC.currentTime, .05); if (!MX.vol) stop(); else if (!MX.cur && MX.on && soundOn) start(); }
    else if (ch === 'fx') { fxVol = v; ls.set('fxVol', v); }
    else { vol = v; ls.set('vol', v); if (MG && AC) MG.gain.setTargetAtTime(v, AC.currentTime, .05); tvVid.volume = v; } paintDesk(); }
  function paintDesk() { $$('.vf', desk).forEach(f => { const v = getV(f.dataset.ch); f.style.setProperty('--v', v); f.querySelector('.vf-v').textContent = Math.round(v * 100); f.classList.toggle('muted', !v); });
    $('#mxStop').textContent = MX.cur ? T('إيقاف الموسيقى', 'Stop the music') : T('تشغيل الموسيقى', 'Play the music'); $('#mxStop').classList.toggle('on', !!MX.cur);
    $('#mxMute').textContent = soundOn ? T('كتم كل الأصوات', 'Mute all sound') : T('تشغيل كل الأصوات', 'Turn sound on'); $('#mxMute').classList.toggle('on', !soundOn);
    hdrKnob(); }
  $$('.vf', desk).forEach(f => { const ch = f.dataset.ch, t = f.querySelector('.vf-t'); let on = false;
    const at = e => { const r = t.getBoundingClientRect(); setV(ch, 1 - (e.clientY - r.top) / r.height); };
    t.addEventListener('pointerdown', e => { on = true; t.setPointerCapture(e.pointerId); ac(); at(e); sfx('detent'); });
    t.addEventListener('pointermove', e => { if (on) at(e); }); t.addEventListener('pointerup', () => { on = false; }); t.addEventListener('pointercancel', () => { on = false; });
    t.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
    f.querySelector('.vf-m').addEventListener('click', () => { const v = getV(ch); if (v) { MUTE[ch] = v; setV(ch, 0); } else setV(ch, MUTE[ch] || .7); sfx('click'); }); });
  $('#mxStop').addEventListener('click', () => { ac(); if (MX.cur) { MX.on = false; ls.set('mx', false); stop(); } else { MX.on = true; ls.set('mx', true); if (!MX.vol) setV('music', .4); if (!soundOn) tSound.click(); start(); } sfx('click'); setTimeout(paintDesk, 200); });
  $('#mxMute').addEventListener('click', () => { tSound.click(); setTimeout(paintDesk, 120); });
  const p0 = paint; paint = function () { p0(); paintDesk(); };
  /* the header faders move with your finger: music = music level, sound = master level */
  function hdrKnob() { const m = $('#tMusic .slot em'), s2 = $('#tSound .slot em'); if (m) m.style.bottom = (MX.cur ? -2 + 20 * MX.vol / 100 : -2) + 'px'; if (s2) s2.style.bottom = (soundOn ? -2 + 20 * vol : -2) + 'px'; }
  let swiped = 0;
  [['#tMusic', 'music'], ['#tSound', 'master']].forEach(([sel, ch]) => { const b = $(sel); let d = null;
    b.addEventListener('pointerdown', e => { d = { y: e.clientY, v: ch === 'music' ? (MX.cur ? MX.vol / 100 : 0) : (soundOn ? vol : 0), on: false, id: e.pointerId }; });
    b.addEventListener('pointermove', e => { if (!d) return; const dy = d.y - e.clientY; if (!d.on && Math.abs(dy) < 6) return;
      if (!d.on) { d.on = true; b.setPointerCapture(d.id); ac(); }
      const v = Math.max(0, Math.min(1, d.v + dy / 60));
      if (ch === 'music') { if (v > .02 && !MX.cur) { MX.on = true; ls.set('mx', true); if (!soundOn) tSound.click(); MX.vol = Math.round(v * 100); start(); } setV('music', v); if (v <= .02) { MX.on = false; ls.set('mx', false); stop(); } }
      else { if (v <= .02 && soundOn) tSound.click(); else if (v > .02 && !soundOn) tSound.click(); setV('master', Math.max(v, .02)); }
      hdrKnob(); });
    const up = () => { if (d && d.on) { swiped = Date.now(); sfx('detent'); } d = null; };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
    b.addEventListener('touchmove', e => { if (d && d.on) e.preventDefault(); }, { passive: false }); });
  document.addEventListener('click', e => { if (Date.now() - swiped < 400 && e.target.closest && e.target.closest('#tMusic,#tSound')) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  window.mixTap = () => { const e = era(); if (MX.cur) MX.i = (MX.i + 1) % TR[e].length; MX.on = true; ls.set('mx', true); if (!MX.vol) MX.vol = 40; if (!soundOn) tSound.click(); start(); return TR[e][MX.i][L()]; };
  window.mixOff = () => { MX.on = false; ls.set('mx', false); stop(); };
  window.mixOpen = () => { if (panel.hidden) { panel.hidden = false; btn.setAttribute('aria-expanded', true); } sfx('switch'); paint(); };
  paint();
})();

})();
