// The browser half of the site test. This script is placed at the top of the page inside a hidden,
// sandboxed frame of a given width. It records real runtime errors, failed files and console errors,
// then measures the rendered page (overflow, broken images, dead links, contrast, tap targets, RTL),
// clicks every button and in-page link to catch errors they throw, fills every form with test data and sends
// it (nothing really leaves: requests are answered locally) to catch forms that fail or do nothing, and posts one
// report to the parent.
// Nothing leaves the owner's browser except that report, which goes to /api/check.

export const PROBE_JS = String.raw`(function(){
var errs=[],res=[],cons=[],t0=Date.now(),phase='load',clickErr=[],acts=0;
var mc=new MessageChannel(),wq=[];mc.port1.onmessage=function(){var now=Date.now(),k=wq;wq=[];for(var i=0;i<k.length;i++){if(now>=k[i].t){try{k[i].f()}catch(_){}}else wq.push(k[i])}if(wq.length)mc.port2.postMessage(0)};
function wait(ms,f){wq.push({t:Date.now()+ms,f:f});mc.port2.postMessage(0)}
function txt(e){try{return ((e.getAttribute&&(e.getAttribute('aria-label')||e.getAttribute('title')))||e.innerText||e.textContent||e.value||'').replace(/\s+/g,' ').trim().slice(0,60)}catch(_){return ''}}
function sel(e){try{var s=e.tagName.toLowerCase();if(e.id)return s+'#'+e.id;var c=(e.className&&typeof e.className==='string')?e.className.trim().split(/\s+/)[0]:'';return s+(c?'.'+c:'')}catch(_){return '?'}}
function rec(m){m=String(m||'').slice(0,160);if(/ResizeObserver loop|Script error\.?$/.test(m))return;if(/Failed to fetch|NetworkError|Load failed|CORS|ERR_|AbortError|SecurityError/i.test(m)){cons.push(m);return}if(phase==='click'||phase==='form')clickErr.push(m);else errs.push(m)}
window.addEventListener('error',function(e){var t=e.target;if(t&&t!==window&&t.tagName){var u=t.src||t.href||t.currentSrc||'';res.push(t.tagName.toLowerCase()+' '+String(u).slice(0,120));return}rec((e.message||'error')+(e.lineno?' @'+e.lineno:''))},true);
window.addEventListener('unhandledrejection',function(e){var r=e.reason;rec('Promise: '+(r&&r.message?r.message:String(r)))});
var ce=console.error;console.error=function(){try{var a=[].slice.call(arguments).map(function(x){return x&&x.message?x.message:String(x)}).join(' ');if(!/Failed to load resource/.test(a))cons.push(a.slice(0,160))}catch(_){}return ce.apply(console,arguments)};
var stubs=[],STUB=/النسخة الكاملة|النسخه الكامله|ستكون متاح|سيكون متاح|هتكون متاح|غير متاح(ة)? حالي|قريب[اً]{1,2}\s*[!.]?\s*$|coming soon|full version|not available yet|under construction|not implemented/i;window.alert=function(m){acts++;try{m=String(m==null?'':m).slice(0,100);if(STUB.test(m)&&stubs.indexOf(m)<0)stubs.push(m)}catch(_){}};window.confirm=function(){acts++;return true};window.prompt=function(){acts++;return ''};window.print=function(){acts++};
window.open=function(){acts++;return null};
function tap(o,k){try{var f=o[k];if(typeof f!=='function')return;o[k]=function(){acts++;return f.apply(this,arguments)}}catch(_){}}
tap(window,'fetch');tap(window,'scrollTo');tap(window,'scrollBy');tap(Element.prototype,'scrollIntoView');tap(XMLHttpRequest.prototype,'send');tap(history,'pushState');tap(history,'replaceState');tap(HTMLAnchorElement.prototype,'click');tap(HTMLDialogElement.prototype,'showModal');tap(HTMLDialogElement.prototype,'close');try{if(navigator.clipboard)tap(navigator.clipboard,'writeText');if(navigator.share)tap(navigator,'share')}catch(_){}
document.addEventListener('submit',function(e){e.preventDefault()},true);
function lum(c){var m=String(c).match(/rgba?\(([^)]+)\)/);if(!m)return null;var p=m[1].split(',').map(function(x){return parseFloat(x)});if(p.length>3&&p[3]<0.6)return null;var f=function(v){v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)};return 0.2126*f(p[0])+0.7152*f(p[1])+0.0722*f(p[2])}
function bgOf(el){var e=el;while(e&&e.nodeType===1){var cs=getComputedStyle(e);if(cs.backgroundImage&&cs.backgroundImage!=='none')return null;var m=String(cs.backgroundColor).match(/rgba?\(([^)]+)\)/);if(m){var p=m[1].split(',');if(p.length<4||parseFloat(p[3])>0.6)return cs.backgroundColor}e=e.parentElement}return 'rgb(255,255,255)'}
function anchorTarget(h){var decoded=h;try{decoded=decodeURIComponent(h)}catch(_){}return document.getElementById(decoded)||document.getElementsByName(decoded).length}
function fieldLabelled(e){return !!((e.getAttribute('aria-label')||'').trim()||(e.getAttribute('aria-labelledby')||'').trim().split(/\s+/).some(function(id){return id&&document.getElementById(id)})||(e.labels&&e.labels.length)||e.closest('label'))}
function measure(){
var W=window.innerWidth,items=[],add=function(o){if(o.count===undefined||o.count>0)items.push(o)};
var de=document.documentElement,over=[];
if(de.scrollWidth>W+4){var all=document.body?document.body.getElementsByTagName('*'):[];for(var i=0;i<all.length&&over.length<4;i++){var r=all[i].getBoundingClientRect();if(r.width>0&&(r.right>W+4||r.left < -4)&&getComputedStyle(all[i]).position!=='fixed')over.push(sel(all[i]))}}
var hiddenOver=false;try{var bs=getComputedStyle(document.body),hs=getComputedStyle(de);hiddenOver=/hidden|clip/.test(bs.overflowX+hs.overflowX)}catch(_){}
if(de.scrollWidth>W+4&&!hiddenOver)add({id:'overflow',level:W<500?'warn':'info',count:1,sample:over.join(', '),ar:'الصفحة أعرض من الشاشة وتتحرك أفقياً',en:'The page is wider than the screen and scrolls sideways'});
var imgs=[].slice.call(document.images),broken=imgs.filter(function(m){return m.complete&&m.naturalWidth===0&&(m.currentSrc||m.src)&&!/^data:/.test(m.src)});
add({id:'img',level:'warn',count:broken.length,sample:broken.slice(0,2).map(function(m){return String(m.currentSrc||m.src).slice(0,90)}).join(' | '),ar:'صور لا تظهر (رابطها لا يعمل)',en:'Images that do not show (their link fails)'});
var dead=[].slice.call(document.querySelectorAll('a[href^="#"]')).map(function(a){return a.getAttribute('href').slice(1)}).filter(function(h){return h&&!/^[\/!]/.test(h)&&!anchorTarget(h)});
dead=dead.filter(function(v,i,a){return a.indexOf(v)===i});
add({id:'deadlink',level:'warn',count:dead.length,sample:dead.slice(0,5).map(function(d){return '#'+d}).join(' '),ar:'روابط داخلية تشير إلى أقسام غير موجودة',en:'In-page links that point to missing sections'});
var clickables=[].slice.call(document.querySelectorAll('a[href],button,[role=button],input[type=submit],input[type=button]')).filter(function(e){var r=e.getBoundingClientRect();return r.width>0&&r.height>0});
var empty=clickables.filter(function(e){return !txt(e)&&!e.querySelector('img[alt]:not([alt=""]),svg title')});
add({id:'emptybtn',level:'info',count:empty.length,sample:empty.slice(0,3).map(sel).join(', '),ar:'أزرار أو روابط بلا نص أو وصف (قارئ الشاشة لا يفهمها)',en:'Buttons or links with no text or label (screen readers cannot read them)'});
if(W<500){var small=clickables.filter(function(e){var r=e.getBoundingClientRect();return (r.width<28||r.height<28)&&txt(e)&&getComputedStyle(e).display!=='inline'});add({id:'tap',level:'info',count:small.length,sample:small.slice(0,3).map(function(e){return txt(e)}).join(' | '),ar:'أزرار صغيرة يصعب لمسها على الجوال',en:'Buttons too small to tap on a phone'})}
var low=[],tiny=0,seen=0,nodes=document.body?document.body.querySelectorAll('h1,h2,h3,h4,p,a,button,li,span,label,td,small'):[];
for(var k=0;k<nodes.length&&seen<350;k++){var n=nodes[k];var own=false;for(var c=n.firstChild;c;c=c.nextSibling)if(c.nodeType===3&&c.nodeValue.trim().length>1){own=true;break}if(!own)continue;var rr=n.getBoundingClientRect();if(!rr.width||!rr.height)continue;var cs=getComputedStyle(n);if(cs.visibility==='hidden'||parseFloat(cs.opacity)<0.2)continue;seen++;var fs=parseFloat(cs.fontSize);if(fs<11)tiny++;var bg=bgOf(n);if(!bg)continue;var a=lum(cs.color),b=lum(bg);if(a===null||b===null)continue;var ratio=(Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);var big=fs>=24||(fs>=18.5&&parseInt(cs.fontWeight)>=700);if(ratio<(big?3:4.5)-0.05&&low.length<60)low.push(txt(n).slice(0,30))}
add({id:'contrast',level:low.length>8?'warn':'info',count:low.length,sample:low.slice(0,3).join(' | '),ar:'نصوص لونها قريب من لون خلفيتها فيصعب قراءتها',en:'Text whose colour is too close to its background'});
add({id:'tiny',level:'info',count:tiny,ar:'نصوص بحجم صغير جداً (أقل من 11px)',en:'Very small text (under 11px)'});
var ar=((document.body&&document.body.innerText)||'').match(/[؀-ۿ]/g);
if(ar&&ar.length>60&&getComputedStyle(document.body).direction!=='rtl')add({id:'rtl',level:'warn',count:1,ar:'الصفحة عربية لكن اتجاهها من اليسار إلى اليمين',en:'The page is Arabic but runs left to right'});
var h1=document.querySelectorAll('h1').length;if(h1===0)add({id:'h1',level:'info',count:1,ar:'لا يوجد عنوان رئيسي (H1)',en:'No main heading (H1)'});
var unl=[].slice.call(document.querySelectorAll('input:not([type=hidden]):not([type=submit]):not([type=button]),select,textarea')).filter(function(i){var r=i.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(i).visibility!=='hidden'&&!fieldLabelled(i)});
add({id:'label',level:'info',count:unl.length,ar:'حقول بلا عنوان أو وصف',en:'Form fields with no label'});
return {items:items,clickables:clickables};
}
function clicks(list,done){phase='click';var targets=list.filter(function(e){if(e.tagName==='A'){var h=e.getAttribute('href')||'';return /^#|^javascript:/i.test(h)||h===''}return !(e.disabled)}).slice(0,45);var n=0,bad=[],dead=[],tried=0;
var muts=0,mo=null;try{mo=new MutationObserver(function(r){muts+=r.length});mo.observe(document.documentElement,{subtree:true,childList:true,attributes:true,characterData:true})}catch(_){}
function next(){while(n<targets.length&&!targets[n].isConnected)n++;if(n>=targets.length){try{mo&&mo.disconnect()}catch(_){}phase='done';done(n,bad,dead,tried);return}var e=targets[n++];
var ty=(e.getAttribute('type')||'').toLowerCase(),judge=!!mo&&!(e.tagName!=='A'&&e.form&&(ty===''||ty==='submit'||ty==='image'));
var before=clickErr.length,m0=muts,a0=acts,h0=location.href,y0=window.scrollY,ae=document.activeElement,tries=0;
try{HTMLElement.prototype.click.call(e)}catch(x){clickErr.push(String(x&&x.message||x))}
function chk(){if(clickErr.length>before){bad.push((txt(e)||sel(e))+': '+clickErr[clickErr.length-1]);next();return}
var changed=muts!==m0||acts!==a0||location.href!==h0||window.scrollY!==y0||document.activeElement!==ae;
if(changed||tries>=2){if(judge){tried++;if(!changed)dead.push(txt(e)||sel(e))}next();return}tries++;wait(60,chk)}
wait(40,chk)}next()}
function sample(f){var t=(f.type||'').toLowerCase(),n=((f.name||'')+' '+(f.id||'')+' '+(f.getAttribute('placeholder')||'')).toLowerCase();
if(t==='email'||/mail/.test(n))return 'test@example.com';if(t==='tel'||/phone|mobile|tel|هاتف|جوال|موبايل|رقم/.test(n))return '01000000000';if(t==='number'||t==='range'){var mn=parseFloat(f.min);return String(isNaN(mn)?1:mn)}
if(t==='date'){return new Date(Date.now()+86400000).toISOString().slice(0,10)}if(t==='time')return '12:00';if(t==='datetime-local')return new Date(Date.now()+86400000).toISOString().slice(0,16);if(t==='url')return 'https://example.com';if(t==='color')return '#336699';
var v='تجربة نجم';if(f.minLength>0)while(v.length<f.minLength)v+=' تجربة';if(f.maxLength>0)v=v.slice(0,f.maxLength);return v}
function fill(form){var els=[].slice.call(form.elements||[]);els.forEach(function(f){try{var tg=f.tagName,t=(f.type||'').toLowerCase();if(f.disabled||f.readOnly)return;
if(tg==='SELECT'){if(f.options.length>1&&!f.value){f.selectedIndex=1}else if(f.options.length&&f.selectedIndex<0)f.selectedIndex=0}
else if(t==='checkbox'){if(f.required)f.checked=true}else if(t==='radio'){if(!form.querySelector('input[type=radio][name="'+f.name+'"]:checked'))f.checked=true}
else if(tg==='TEXTAREA'||(tg==='INPUT'&&!/^(hidden|submit|button|reset|image|file)$/.test(t))){if(!f.value)f.value=sample(f)}
f.dispatchEvent(new Event('input',{bubbles:true}));f.dispatchEvent(new Event('change',{bubbles:true}))}catch(_){}})}
function forms(done){phase='form';var list=[].slice.call(document.forms).slice(0,6),fails=[],dead=[],nosub=[],inval=[],tested=0;
var realFetch=window.fetch,calls=0;window.fetch=function(){calls++;return Promise.resolve(new Response('{"ok":true}',{status:200,headers:{'content-type':'application/json'}}))};
var xo=XMLHttpRequest.prototype.open,xs=XMLHttpRequest.prototype.send;XMLHttpRequest.prototype.open=function(){this._najm=1};XMLHttpRequest.prototype.send=function(){calls++};
try{if(navigator.sendBeacon)navigator.sendBeacon=function(){calls++;return true}}catch(_){}
var oo=window.open;window.open=function(){calls++;return null};
var muts=0,mo=null;try{mo=new MutationObserver(function(r){muts+=r.length});mo.observe(document.documentElement,{subtree:true,childList:true,attributes:true,characterData:true})}catch(_){}
function end(){try{mo&&mo.disconnect()}catch(_){}window.fetch=realFetch;XMLHttpRequest.prototype.open=xo;XMLHttpRequest.prototype.send=xs;window.open=oo;phase='done';done(tested,fails,dead,nosub,inval)}
var i=0;function next(){if(i>=list.length){end();return}var f=list[i++];var name=f.getAttribute('aria-label')||f.id||f.getAttribute('name')||(f.querySelector('button,[type=submit]')?txt(f.querySelector('button,[type=submit]')):'')||sel(f);
var sub=f.querySelector('button:not([type=button]):not([type=reset]),input[type=submit],input[type=image]');if(!sub&&!f.onsubmit&&!f.getAttribute('onsubmit')){if(!f.querySelector('button,input[type=button],[role=button],a[href]'))nosub.push(name);next();return}
var act=(f.getAttribute('action')||'').trim(),navs=!!act&&!/^#|^javascript:/i.test(act);
tested++;var before=clickErr.length;try{fill(f)}catch(_){}
wait(60,function(){var c0=calls,m0=muts,badF='';
try{if(f.checkValidity&&!f.checkValidity())badF=[].slice.call(f.elements).filter(function(e){return e.validity&&!e.validity.valid}).map(function(e){return e.name||e.id||e.type})[0]||'?'}catch(_){}
if(badF){inval.push(name+' ('+badF+')');next();return}
try{if(f.requestSubmit)f.requestSubmit(sub||undefined);else f.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}))}catch(x){clickErr.push(String(x&&x.message||x))}
wait(700,function(){if(clickErr.length>before)fails.push(name+': '+clickErr[clickErr.length-1]);else if(calls===c0&&muts===m0&&!navs)dead.push(name);next()})})}
next()}
function run(){var m;try{m=measure()}catch(x){m={items:[{id:'probe',level:'warn',ar:'تعذّر قياس جزء من الصفحة',en:'Part of the page could not be measured',sample:String(x&&x.message||x).slice(0,100)}],clickables:[]}}
var loadErrs=errs.slice();
clicks(m.clickables,function(nClicks,bad,deadC,tried){forms(function(nForms,fFail,fDead,fNoSub,fInval){var it=m.items;
if(loadErrs.length)it.unshift({id:'jserror',level:'critical',count:loadErrs.length,sample:loadErrs.slice(0,2).join(' | '),ar:'أخطاء برمجية تظهر عند فتح الصفحة',en:'Script errors when the page opens'});
if(fFail.length)it.unshift({id:'formerror',level:'warn',count:fFail.length,sample:fFail.slice(0,2).join(' | '),ar:'نماذج تسبب خطأً برمجياً عند إرسالها',en:'Forms that throw a script error when sent'});
if(fDead.length)it.push({id:'formdead',level:'warn',count:fDead.length,sample:fDead.slice(0,3).join(' | '),ar:'نماذج لا يحدث شيء عند إرسالها ببيانات تجريبية (لا رسالة ولا إرسال)',en:'Forms that do nothing when sent with test data (no message, nothing sent)'});
if(fInval.length)it.push({id:'forminvalid',level:'info',count:fInval.length,sample:fInval.slice(0,3).join(' | '),ar:'نماذج لم تقبل بيانات الاختبار، فلم تُجرَّب (راجع شروط الحقل المذكور)',en:'Forms that rejected the test data, so they were not tried (check the named field)'});
if(fNoSub.length)it.push({id:'formnosub',level:'info',count:fNoSub.length,sample:fNoSub.slice(0,3).join(' | '),ar:'نماذج بلا زر إرسال',en:'Forms with no send button'});
if(bad.length)it.unshift({id:'clickerror',level:'critical',count:bad.length,sample:bad.slice(0,2).join(' | '),ar:'أزرار أو روابط تسبب خطأً برمجياً عند الضغط عليها',en:'Buttons or links that throw a script error when pressed'});
if(stubs.length)it.unshift({id:'stub',level:'warn',count:stubs.length,sample:stubs.slice(0,2).join(' | '),ar:'زر أو قائمة تعرض رسالة «ستتوفر لاحقاً» بدل أن تعمل',en:'A button or menu shows a "coming later" message instead of working'});
if(deadC.length){var most=deadC.length>=3&&deadC.length*2>=tried;it[most?'unshift':'push']({id:'deadclick',level:most?'critical':deadC.length>1?'warn':'info',count:deadC.length,sample:deadC.slice(0,6).join(' | '),ar:'أزرار أو روابط لا يحدث شيء عند الضغط عليها',en:'Buttons or links that do nothing when pressed'})}
var scr=res.filter(function(r){return /^(script|link) /.test(r)}),oth=res.filter(function(r){return !/^(script|link) /.test(r)});
if(scr.length)it.push({id:'assets',level:'warn',count:scr.length,sample:scr.slice(0,2).join(' | '),ar:'ملفات سكربت أو تنسيق لم تُحمَّل',en:'Script or style files that failed to load'});
if(oth.length)it.push({id:'media',level:'info',count:oth.length,sample:oth.slice(0,2).join(' | '),ar:'ملفات وسائط لم تُحمَّل',en:'Media files that failed to load'});
if(cons.length)it.push({id:'console',level:'warn',count:cons.length,sample:cons.slice(0,2).join(' | '),ar:'رسائل خطأ في سجل المتصفح',en:'Error messages in the browser console'});
parent.postMessage({najmProbe:1,width:window.innerWidth,ms:Date.now()-t0,clicks:nClicks,forms:nForms,items:it},'*')})})}
var began=false;function start(){if(began)return;began=true;wait(1400,run)}
if(document.readyState==='complete')start();else{window.addEventListener('load',start);document.addEventListener('DOMContentLoaded',function(){wait(6000,start)})}
})();`;

export const PROBE_TAG = '<script>' + PROBE_JS + '</script>';
