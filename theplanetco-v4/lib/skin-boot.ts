import { FONT_URL, SKINS, type Pal } from "./skins";

/* Builds the inline <head> script that picks this visit's theme before first paint.
   - ?skin=<id> forces a theme, ?mode=day|night forces a mode.
   - Otherwise a random theme, never one of the last 12 this browser saw.
   - Day/night: the theme's own default, unless the visitor toggled it in this tab session. */

const BASE = process.env.NEXT_PUBLIC_BASE_PATH || "";

function vars(p: Pal) {
  return [
    `--bg:${p.bg}`, `--bg-2:${p.bg2}`, `--bg-3:${p.bg3}`, `--fg:${p.fg}`, `--fg-2:${p.fg2}`, `--muted:${p.muted}`,
    `--mint-ink:${p.ink}`, `--accent:${p.dark ? p.mint : p.ink}`, `--on-accent:${p.dark ? "#06110d" : "#ffffff"}`,
    `--glow:${p.glow}`, `--navy-glow:${p.glow2}`,
  ].join(";");
}

const LIGHT_FONTS = new Set(["Armstrong", "Alexandria", "IBM Plex Sans Arabic"]);

const DATA = SKINS.map((s) => ({
  i: s.id,
  h: s.hero,
  l: s.hl || "bl",
  m: s.img,
  v: s.vid,
  d: s.mode,
  f: s.fl,
  a: s.fa,
  x: s.fx,
  b: s.btn,
  r: s.r,
  o: s.loader,
  n: s.motion,
  c: s.case || "none",
  N: vars(s.night),
  D: vars(s.day),
  ar: s.ar,
  en: s.en,
}));

export const SKIN_BOOT = `(function(){
var d=document.documentElement,S=${JSON.stringify(DATA)},F=${JSON.stringify(FONT_URL)},B=${JSON.stringify(BASE)},L=${JSON.stringify([...LIGHT_FONTS])};
d.classList.add('js');
var q=new URLSearchParams(location.search),k=q.get('skin')||q.get('t'),s=null,i;
for(i=0;i<S.length;i++)if(S[i].i===k)s=S[i];
var h=[];try{h=JSON.parse(localStorage.getItem('planet-skins')||'[]')}catch(e){}
if(!s){var pool=S.filter(function(x){return h.indexOf(x.i)<0});if(!pool.length)pool=S;s=pool[Math.floor(Math.random()*pool.length)];}
h=h.filter(function(x){return x!==s.i});h.unshift(s.i);try{localStorage.setItem('planet-skins',JSON.stringify(h.slice(0,12)))}catch(e){}
var md=q.get('mode');md=md==='day'||md==='light'?'day':md==='night'||md==='dark'?'night':null;
try{md=md||sessionStorage.getItem('planet-theme')}catch(e){}
d.dataset.theme=md==='day'||md==='night'?md:s.d;
d.dataset.skin=s.i;d.dataset.hero=s.h;d.dataset.hl=s.l;d.dataset.fx=s.x;d.dataset.btn=s.b;d.dataset.loader=s.o;d.dataset.motion=s.n;d.dataset.case=s.c;
var pad=function(n){return(n<10?'0':'')+n};
var css='html[data-skin][data-theme="night"]{'+s.N+'}html[data-skin][data-theme="day"]{'+s.D+'}html[data-skin]{--r:'+s.r+';';
if(s.m!=null)css+='--hero-img:url('+B+'/v4/img/m'+pad(s.m)+'.webp);--hero-img-m:url('+B+'/v4/img/m'+pad(s.m)+'-m.webp);';
css+='}';
var fam=[];
if(L.indexOf(s.f)<0){fam.push(F[s.f]);css+='html[data-skin][lang="en"]{--font-display:"'+s.f+'",var(--font-armstrong),sans-serif}';}
if(L.indexOf(s.a)<0){fam.push(F[s.a]);css+='html[data-skin][lang="ar"]{--font-display:"'+s.a+'",var(--font-alexandria),sans-serif}';}
var st=document.createElement('style');st.id='skin-vars';st.textContent=css;document.head.appendChild(st);
if(fam.length){var ln=document.createElement('link');ln.rel='stylesheet';ln.href='https://fonts.googleapis.com/css2?family='+fam.filter(Boolean).join('&family=')+'&display=swap';document.head.appendChild(ln);}
window.__skin={id:s.i,hero:s.h,img:s.m,vid:s.v,motion:s.n,ar:s.ar,en:s.en,n:S.indexOf(s)+1,total:S.length,all:S.map(function(x){return{id:x.i,ar:x.ar,en:x.en,hero:x.h}})};
})();`.replace(/\n/g, "");
