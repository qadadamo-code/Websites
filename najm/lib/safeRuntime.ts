/**
 * Injected at the very top of every generated page (preview, live build, published site).
 * 1. Sandboxed preview iframes block localStorage/sessionStorage: a thrown SecurityError used to kill
 *    the whole site script, so sections that fade in on scroll stayed invisible. We swap in memory storage.
 * 2. If a script error (or anything else) leaves on-screen "reveal" sections invisible, force them visible.
 */
export const SAFE_HEAD = `<script>(function(){function mem(){var s={};return{getItem:function(k){return Object.prototype.hasOwnProperty.call(s,k)?s[k]:null},setItem:function(k,v){s[k]=String(v)},removeItem:function(k){delete s[k]},clear:function(){s={}},key:function(i){return Object.keys(s)[i]||null},get length(){return Object.keys(s).length}}}
['localStorage','sessionStorage'].forEach(function(n){try{var x=window[n];x.setItem('__najm','1');x.removeItem('__najm')}catch(e){try{Object.defineProperty(window,n,{value:mem(),configurable:true,writable:true})}catch(_){}}});
var SEL='.reveal,[data-reveal],[data-aos],[data-animate],.fade-up,.fade-in,.fade,.animate-on-scroll,.reveal-up,.reveal-left,.reveal-right,.scroll-reveal,.aos';
function show(){if(document.getElementById('najm-show'))return;var st=document.createElement('style');st.id='najm-show';st.textContent=SEL+'{opacity:1!important;transform:none!important;visibility:visible!important;filter:none!important}';(document.head||document.documentElement).appendChild(st)}
window.addEventListener('error',function(){setTimeout(show,600)});
function check(){try{var els=document.querySelectorAll(SEL),h=window.innerHeight;for(var i=0;i<els.length;i++){var r=els[i].getBoundingClientRect();if(r.top<h&&r.bottom>0&&r.height>0&&parseFloat(getComputedStyle(els[i]).opacity)<0.1){show();return}}}catch(e){show()}}
setTimeout(check,3000);setTimeout(check,6000);window.addEventListener('scroll',function(){clearTimeout(window.__najmT);window.__najmT=setTimeout(check,2500)},{passive:true})})()</script>`;

export function withSafeHead(html: string): string {
  if (!html) return html;
  return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + SAFE_HEAD) : SAFE_HEAD + html;
}
