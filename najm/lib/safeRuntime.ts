/**
 * Injected at the very top of every generated page (preview, live build, published site).
 * 1. Sandboxed preview iframes block localStorage/sessionStorage: a thrown SecurityError used to kill
 *    the whole site script, so sections that fade in on scroll stayed invisible. We swap in memory storage.
 * 2. If a script error (or anything else) leaves on-screen "reveal" sections invisible, force them visible.
 */
export const SAFE_HEAD = `<style id="najm-base">header>.container,nav>.container,header>.wrap,header>.inner{width:100%}header ul,nav ul,footer ul,ul[class*=nav],ul[class*=menu],ul[class*=links]{list-style:none;margin:0;padding:0}img,video,iframe{max-width:100%}img{height:auto}html,body{overflow-x:clip}</style><script>(function(){function mem(){var s={};return{getItem:function(k){return Object.prototype.hasOwnProperty.call(s,k)?s[k]:null},setItem:function(k,v){s[k]=String(v)},removeItem:function(k){delete s[k]},clear:function(){s={}},key:function(i){return Object.keys(s)[i]||null},get length(){return Object.keys(s).length}}}
['localStorage','sessionStorage'].forEach(function(n){try{var x=window[n];x.setItem('__najm','1');x.removeItem('__najm')}catch(e){try{Object.defineProperty(window,n,{value:mem(),configurable:true,writable:true})}catch(_){}}});
var SEL='.reveal,[data-reveal],[data-aos],[data-animate],.fade-up,.fade-in,.fade,.animate-on-scroll,.reveal-up,.reveal-left,.reveal-right,.scroll-reveal,.aos';
function show(){if(document.getElementById('najm-show'))return;var st=document.createElement('style');st.id='najm-show';st.textContent=SEL+'{opacity:1!important;transform:none!important;visibility:visible!important;filter:none!important}';(document.head||document.documentElement).appendChild(st)}
window.addEventListener('error',function(){setTimeout(show,600)});
function check(){try{var els=document.querySelectorAll(SEL),h=window.innerHeight;for(var i=0;i<els.length;i++){var r=els[i].getBoundingClientRect();if(r.top<h&&r.bottom>0&&r.height>0&&parseFloat(getComputedStyle(els[i]).opacity)<0.1){show();return}}}catch(e){show()}}
function crop(img){try{if(img.dataset.najmCrop)return;var u=img.getAttribute('src')||'';if(u.indexOf('image.pollinations.ai')<0)return;img.dataset.najmCrop='1';var m=u.match(/[?&]height=(\\d+)/),w=u.match(/[?&]width=(\\d+)/);if(m){var h=+m[1];if(w&&!img.style.aspectRatio&&getComputedStyle(img).aspectRatio==='auto')img.style.aspectRatio=w[1]+'/'+h;img.setAttribute('src',u.replace(/([?&]height=)\\d+/,'$1'+Math.round(h*1.1)));}img.style.objectFit='cover';img.style.objectPosition='center top'}catch(e){}}
function scan(r){var l=(r||document).querySelectorAll?(r||document).querySelectorAll('img[src*="pollinations"]'):[];for(var i=0;i<l.length;i++)crop(l[i])}
document.addEventListener('DOMContentLoaded',function(){scan();try{new MutationObserver(function(ms){ms.forEach(function(x){x.addedNodes.forEach(function(n){if(n.nodeType===1){if(n.tagName==='IMG')crop(n);else scan(n)}})})}).observe(document.body,{childList:true,subtree:true})}catch(e){}});
function clip(){try{var all=document.body.querySelectorAll('*');for(var i=0;i<all.length&&i<4000;i++){var el=all[i],cs=getComputedStyle(el);if(cs.position!=='absolute')continue;var p=el.offsetParent;if(!p||p===document.body)continue;var pc=getComputedStyle(p);if(pc.overflow==='visible'&&pc.overflowX==='visible')continue;var r=el.getBoundingClientRect(),pr=p.getBoundingClientRect();if(r.width<40||r.width>pr.width*0.9)continue;if(r.left<pr.left-1){el.style.left='16px';el.style.right='auto'}else if(r.right>pr.right+1){el.style.right='16px';el.style.left='auto'}}}catch(e){}}
window.addEventListener('load',function(){setTimeout(clip,300)});
setTimeout(check,3000);setTimeout(check,6000);window.addEventListener('scroll',function(){clearTimeout(window.__najmT);window.__najmT=setTimeout(check,2500)},{passive:true})})()</script>`;

export function withSafeHead(html: string): string {
  if (!html) return html;
  return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + SAFE_HEAD) : SAFE_HEAD + html;
}

/** Preview iframes (srcdoc) resolve links against the builder URL: keep every click inside the page. */
export const PREVIEW_NAV = `<script>document.addEventListener('click',function(e){var a=e.target&&e.target.closest?e.target.closest('a[href]'):null;if(!a||e.defaultPrevented)return;var h=a.getAttribute('href')||'';if(/^(https?:|mailto:|tel:|sms:|whatsapp:)/i.test(h)){if(!a.target)a.target='_blank';return}e.preventDefault();var id=h.indexOf('#')>=0?h.slice(h.indexOf('#')+1):'';var el=id&&document.getElementById(decodeURIComponent(id));if(el)el.scrollIntoView({behavior:'smooth',block:'start'});else if(h==='#'||h==='/'||!id)window.scrollTo({top:0,behavior:'smooth'})},false);document.addEventListener('submit',function(e){var f=e.target;if(f&&f.getAttribute&&!/^https?:/i.test(f.getAttribute('action')||''))e.preventDefault()},false)</script>`;
