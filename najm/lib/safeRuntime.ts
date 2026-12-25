/**
 * Injected at the very top of every generated page (preview, live build, published site).
 * 1. Sandboxed preview iframes block localStorage/sessionStorage: a thrown SecurityError used to kill
 *    the whole site script, so sections that fade in on scroll stayed invisible. We swap in memory storage.
 * 2. If a script error (or anything else) leaves on-screen "reveal" sections invisible, force them visible.
 */
import { AUTODIR_JS } from './autodir';
export const SAFE_HEAD = `<script>${AUTODIR_JS}</script><style id="najm-base">header>.container,nav>.container,header>.wrap,header>.inner{width:100%}header ul,nav ul,footer ul,ul[class*=nav],ul[class*=menu],ul[class*=links]{list-style:none;margin:0;padding:0}img,video,iframe{max-width:100%}img{height:auto}html,body{overflow-x:clip}input,select,textarea{max-width:100%;min-width:0;box-sizing:border-box}form *{min-width:0}a[href^="tel:"],a[href^="mailto:"]{direction:ltr;unicode-bidi:isolate}@media(max-width:640px){a[class*=btn],button[class*=btn]{white-space:nowrap}:has(>a[class*=btn]+a[class*=btn]),:has(>button[class*=btn]+a[class*=btn]){flex-wrap:wrap}:has(>a[class*=btn]+a[class*=btn])>[class*=btn]{flex:1 1 auto;justify-content:center;text-align:center}form [class*=row],form [class*=grid],form [class*=cols],form .form-row,form .grid{grid-template-columns:1fr!important;flex-direction:column}form [class*=row]>*,form [class*=grid]>*{width:100%}}</style><script>(function(){function mem(){var s={};return{getItem:function(k){return Object.prototype.hasOwnProperty.call(s,k)?s[k]:null},setItem:function(k,v){s[k]=String(v)},removeItem:function(k){delete s[k]},clear:function(){s={}},key:function(i){return Object.keys(s)[i]||null},get length(){return Object.keys(s).length}}}
['localStorage','sessionStorage'].forEach(function(n){try{var x=window[n];x.setItem('__najm','1');x.removeItem('__najm')}catch(e){try{Object.defineProperty(window,n,{value:mem(),configurable:true,writable:true})}catch(_){}}});
var SEL='.reveal,[data-reveal],[data-aos],[data-animate],.fade-up,.fade-in,.fade,.animate-on-scroll,.reveal-up,.reveal-left,.reveal-right,.scroll-reveal,.aos';
function show(){if(document.getElementById('najm-show'))return;var st=document.createElement('style');st.id='najm-show';st.textContent=SEL+'{opacity:1!important;transform:none!important;visibility:visible!important;filter:none!important}';(document.head||document.documentElement).appendChild(st)}
window.addEventListener('error',function(){setTimeout(show,600)});
function check(){try{var els=document.querySelectorAll(SEL),h=window.innerHeight;for(var i=0;i<els.length;i++){var r=els[i].getBoundingClientRect();if(r.top<h&&r.bottom>0&&r.height>0&&parseFloat(getComputedStyle(els[i]).opacity)<0.1){show();return}}}catch(e){show()}}
function crop(img){try{if(img.dataset.najmCrop)return;var u=img.getAttribute('src')||'';if(u.indexOf('image.pollinations.ai')<0)return;img.dataset.najmCrop='1';var m=u.match(/[?&]height=(\\d+)/),w=u.match(/[?&]width=(\\d+)/);if(m){var h=+m[1];if(w&&!img.style.aspectRatio&&getComputedStyle(img).aspectRatio==='auto')img.style.aspectRatio=w[1]+'/'+h;img.setAttribute('src',u.replace(/([?&]height=)\\d+/,'$1'+Math.round(h*1.1)));}img.style.objectFit='cover';img.style.objectPosition='center top'}catch(e){}}
function scan(r){var l=(r||document).querySelectorAll?(r||document).querySelectorAll('img[src*="pollinations"]'):[];for(var i=0;i<l.length;i++)crop(l[i])}
document.addEventListener('DOMContentLoaded',function(){scan();try{new MutationObserver(function(ms){ms.forEach(function(x){x.addedNodes.forEach(function(n){if(n.nodeType===1){if(n.tagName==='IMG')crop(n);else scan(n)}})})}).observe(document.body,{childList:true,subtree:true})}catch(e){}});
function clip(){try{var all=document.body.querySelectorAll('*');for(var i=0;i<all.length&&i<4000;i++){var el=all[i],cs=getComputedStyle(el);if(cs.position!=='absolute')continue;var p=el.offsetParent;if(!p||p===document.body)continue;var pc=getComputedStyle(p);var r=el.getBoundingClientRect(),pr=p.getBoundingClientRect(),vw=document.documentElement.clientWidth;if(r.width>=40&&r.width<vw*0.9&&(r.right>vw-4||r.left<4)){if(r.left<4){el.style.left='12px';el.style.right='auto'}else{el.style.right='12px';el.style.left='auto'}continue}if(vw>700&&pc.overflow==='visible'&&pc.overflowX==='visible')continue;if(r.width<40||r.width>pr.width*0.9)continue;var tol=vw>700?1:4;if(r.left<pr.left-tol){el.style.left='16px';el.style.right='auto'}else if(r.right>pr.right+tol){el.style.right='16px';el.style.left='auto'}}}catch(e){}}
window.addEventListener('load',function(){setTimeout(clip,300)});
document.addEventListener('error',function(e){try{var g=e.target;if(!g||g.tagName!=='IMG'||g.dataset.najmGone)return;var alt=g.getAttribute('alt')||'';if(!(g.closest('header,nav,footer')||/logo|brand|\u0634\u0639\u0627\u0631/i.test((g.className||'')+' '+(g.id||'')+' '+alt)))return;g.dataset.najmGone='1';var p=g.parentElement,rest=p?(p.textContent||'').replace(/\\s+/g,' ').trim():'';var name=alt.replace(/\\b(logo|brand)\\b|\u0634\u0639\u0627\u0631/gi,'').replace(/\\s+/g,' ').trim();if(rest.length<2&&name){var sp=document.createElement('span');sp.textContent=name;sp.style.fontWeight='700';g.replaceWith(sp)}else g.style.display='none'}catch(_){}},true);setTimeout(check,3000);setTimeout(check,6000);window.addEventListener('scroll',function(){clearTimeout(window.__najmT);window.__najmT=setTimeout(check,2500)},{passive:true})})()</script>`;

export function withSafeHead(html: string): string {
  if (!html) return html;
  return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + SAFE_HEAD) : SAFE_HEAD + html;
}

/** Preview iframes (srcdoc) resolve links against the builder URL: keep every click inside the page. */
/** Owner preview only: a click on a control that still waits for something from the owner (data-najm-needs) tells the builder, which shows what is needed. The click itself still works. */
export const PREVIEW_NEEDS = `<script>document.addEventListener('click',function(e){var n=e.target&&e.target.closest?e.target.closest('[data-najm-needs]'):null;if(!n)return;var t=(n.getAttribute('data-najm-needs')||'').slice(0,240);if(t)parent.postMessage({najmNeeds:{text:t,label:(n.textContent||'').replace(/\\s+/g,' ').trim().slice(0,60)}},'*')},true)</script>`;
/** A need must be owner-readable text, not an interpolated expression from generated JavaScript. */
export function ownerNeedText(value: unknown): string {
  if (typeof value !== 'string') return '';
  const t = value.replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&amp;/g, '&').replace(/[<>]/g, '').trim().slice(0, 240);
  return t.length >= 4 && !/^['"`+\s]|['"`]\s*\+|\+\s*['"`]|\$\{/.test(t) ? t : '';
}
/** What the built page still waits for from its owner, in the page's own words. */
export function needsOf(html: string | null | undefined): string[] {
  const out: string[] = [];
  for (const m of String(html || '').matchAll(/\sdata-najm-needs=(?:"([^"]{4,240})"|'([^']{4,240})')/g)) {
    const t = ownerNeedText(m[1] || m[2] || ''); if (t && !out.includes(t)) out.push(t); if (out.length >= 6) break;
  }
  return out;
}
export const PREVIEW_NAV = `<script>document.addEventListener('click',function(e){var a=e.target&&e.target.closest?e.target.closest('a[href]'):null;if(!a||e.defaultPrevented)return;var h=a.getAttribute('href')||'';if(/^(https?:|mailto:|tel:|sms:|whatsapp:)/i.test(h)){if(!a.target)a.target='_blank';return}e.preventDefault();var id=h.indexOf('#')>=0?h.slice(h.indexOf('#')+1):'';var el=id&&document.getElementById(decodeURIComponent(id));if(el)el.scrollIntoView({behavior:'smooth',block:'start'});else if(h==='#'||h==='/'||!id)window.scrollTo({top:0,behavior:'smooth'});else if(h.charAt(0)==='#'){try{if(location.hash!=='#'+id)location.hash='#'+id}catch(_){}}},false);document.addEventListener('submit',function(e){var f=e.target;if(f&&f.getAttribute&&!/^https?:/i.test(f.getAttribute('action')||''))e.preventDefault()},false)</script>`;
