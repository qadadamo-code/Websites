// Ready logo animations. Each one is plain CSS around the client's own logo file, so it works for any logo
// (PNG, JPG or SVG), costs nothing to show, and the chosen one goes into the build brief as exact code.
// All of them stop for visitors who ask their device for reduced motion.

export type Motion = { id: string; ar: string; en: string; dAr: string; dEn: string; loop: boolean; css: string; extra?: 'ring' | 'orbit' };

export const MOTIONS: Motion[] = [
  { id: 'rise', ar: 'ظهور ناعم', en: 'Soft rise', dAr: 'يصعد الشعار ويكبر بهدوء.', dEn: 'Rises and grows gently.', loop: false,
    css: '.nl-rise .nl-logo{animation:nl-rise 1s cubic-bezier(.2,.8,.2,1) both}@keyframes nl-rise{from{opacity:0;transform:translateY(22px) scale(.88)}to{opacity:1;transform:none}}' },
  { id: 'spin', ar: 'دوران ودخول', en: 'Spin in', dAr: 'يدور نصف دورة ويستقر.', dEn: 'Turns half a circle and settles.', loop: false,
    css: '.nl-spin .nl-logo{animation:nl-spin 1.1s cubic-bezier(.2,.9,.25,1.15) both}@keyframes nl-spin{from{opacity:0;transform:rotate(-180deg) scale(.35)}to{opacity:1;transform:none}}' },
  { id: 'bounce', ar: 'قفزة مرحة', en: 'Bounce', dAr: 'يسقط من أعلى ويرتد.', dEn: 'Drops in and bounces.', loop: false,
    css: '.nl-bounce .nl-logo{animation:nl-bounce 1.2s both}@keyframes nl-bounce{0%{opacity:0;transform:translateY(-70px)}45%{opacity:1;transform:translateY(0)}62%{transform:translateY(-16px)}78%{transform:translateY(0)}90%{transform:translateY(-5px)}100%{transform:none}}' },
  { id: 'flip', ar: 'قلب ثلاثي الأبعاد', en: '3D flip', dAr: 'ينقلب كبطاقة ويظهر.', dEn: 'Flips like a card.', loop: false,
    css: '.nl-flip{perspective:700px}.nl-flip .nl-logo{animation:nl-flip 1.1s cubic-bezier(.2,.8,.2,1) both;backface-visibility:hidden}@keyframes nl-flip{from{opacity:0;transform:rotateY(100deg)}to{opacity:1;transform:none}}' },
  { id: 'blur', ar: 'وضوح تدريجي', en: 'Focus in', dAr: 'يتضح من الضباب.', dEn: 'Comes into focus.', loop: false,
    css: '.nl-blur .nl-logo{animation:nl-blur 1.2s ease-out both}@keyframes nl-blur{from{opacity:0;filter:blur(14px);transform:scale(1.12)}to{opacity:1;filter:none;transform:none}}' },
  { id: 'shine', ar: 'لمعة فاخرة', en: 'Shine', dAr: 'يمرّ عليه ضوء كل بضع ثوانٍ.', dEn: 'A light sweeps across it.', loop: true,
    css: '.nl-shine{overflow:hidden}.nl-shine .nl-logo{animation:nl-rise 1s cubic-bezier(.2,.8,.2,1) both}.nl-shine::after{content:"";position:absolute;inset:-20% auto -20% -60%;width:40%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.75),transparent);transform:skewX(-18deg);animation:nl-shine 3.6s 1s ease-in-out infinite;pointer-events:none}@keyframes nl-shine{0%{left:-60%}55%,100%{left:130%}}@keyframes nl-rise{from{opacity:0;transform:translateY(22px) scale(.88)}to{opacity:1;transform:none}}' },
  { id: 'glow', ar: 'نبض بلون العلامة', en: 'Brand glow', dAr: 'هالة بلون علامتك تنبض حوله.', dEn: 'A glow in your colour pulses around it.', loop: true,
    css: '.nl-glow{border-radius:50%}.nl-glow .nl-logo{animation:nl-rise 1s cubic-bezier(.2,.8,.2,1) both}.nl-glow::before{content:"";position:absolute;inset:6%;border-radius:50%;background:var(--nl-ac);filter:blur(22px);opacity:.45;z-index:-1;animation:nl-glow 2.6s ease-in-out infinite}@keyframes nl-glow{50%{opacity:.15;transform:scale(1.18)}}@keyframes nl-rise{from{opacity:0;transform:translateY(22px) scale(.88)}to{opacity:1;transform:none}}' },
  { id: 'float', ar: 'طفو هادئ', en: 'Float', dAr: 'يطفو صعوداً وهبوطاً بلطف.', dEn: 'Floats gently up and down.', loop: true,
    css: '.nl-float .nl-logo{animation:nl-float 3.4s ease-in-out infinite}@keyframes nl-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-10px)}}' },
  { id: 'ring', ar: 'دائرة ترسم حوله', en: 'Drawn ring', dAr: 'تُرسم دائرة بلونك ثم يظهر الشعار.', dEn: 'A ring draws itself, then the logo appears.', loop: false, extra: 'ring',
    css: '.nl-ring .nl-svg{position:absolute;inset:0;width:100%;height:100%;transform:rotate(-90deg)}.nl-ring circle{fill:none;stroke:var(--nl-ac);stroke-width:2.5;stroke-linecap:round;stroke-dasharray:302;stroke-dashoffset:302;animation:nl-draw 1.2s ease-out forwards}.nl-ring .nl-logo{transform:scale(.74);animation:nl-inr .7s 1s ease-out both}@keyframes nl-draw{to{stroke-dashoffset:0}}@keyframes nl-inr{from{opacity:0;transform:scale(.5)}to{opacity:1;transform:scale(.74)}}' },
  { id: 'orbit', ar: 'نجمة تدور حوله', en: 'Orbit', dAr: 'نقطة بلونك تدور حول الشعار.', dEn: 'A dot in your colour circles the logo.', loop: true, extra: 'orbit',
    css: '.nl-orbit .nl-logo{transform:scale(.8);animation:nl-ino .9s ease-out both}.nl-orbit .nl-o{position:absolute;inset:0;animation:nl-orb 3s linear infinite}.nl-orbit .nl-o i{position:absolute;top:-2%;left:50%;width:9%;height:9%;margin-left:-4.5%;border-radius:50%;background:var(--nl-ac);box-shadow:0 0 12px var(--nl-ac)}@keyframes nl-orb{to{transform:rotate(360deg)}}@keyframes nl-ino{from{opacity:0;transform:scale(.5)}to{opacity:1;transform:scale(.8)}}' },
];

export const MOTION_BASE = '.nl-wrap{position:relative;display:inline-grid;place-items:center;width:var(--nl-size,160px);aspect-ratio:1;isolation:isolate}.nl-wrap .nl-logo{width:100%;height:100%;object-fit:contain;display:block}@media (prefers-reduced-motion:reduce){.nl-wrap *,.nl-wrap::before,.nl-wrap::after{animation:none!important;opacity:1!important;stroke-dashoffset:0!important}}';

export const motionById = (id: string) => MOTIONS.find((m) => m.id === id);

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** The markup for one animated logo. */
export function motionHtml(m: Motion, src: string, alt: string) {
  const inner = m.extra === 'ring' ? '<svg class="nl-svg" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="48"/></svg>'
    : m.extra === 'orbit' ? '<span class="nl-o" aria-hidden="true"><i></i></span>' : '';
  return `<div class="nl-wrap nl-${m.id}">${inner}<img class="nl-logo" src="${esc(src)}" alt="${esc(alt)}"></div>`;
}

/** Exact code for the build brief: the builder places it in the hero (or a short intro) and keeps it as written. */
export function motionBrief(id: string, src: string, alt: string, accent: string) {
  const m = motionById(id); if (!m) return '';
  const ac = /^#[0-9a-f]{6}$/i.test(accent) ? accent : '#5B2EFF';
  return [
    `LOGO ANIMATION (the client chose "${m.en}"): show the logo with this exact animation in the hero, large and centred or beside the headline. Keep the class names and CSS as written; you may change only --nl-size.`,
    `CSS: :root{--nl-ac:${ac}}${MOTION_BASE}${m.css}`,
    `HTML: ${motionHtml(m, src, alt)}`,
  ].join('\n');
}
