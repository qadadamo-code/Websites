import { SUPABASE_URL, SUPABASE_KEY } from '@/lib/env';

// The review bar on the private review link: pinned comments, general notes, approval or a request for changes,
// and the comment thread with the owner's replies. Built with DOM calls only (text via textContent), inside an open
// shadow root: the page's CSS cannot reach it, while screen readers, the keyboard and testing tools can.
// The bar is a toolbar, each panel a labelled dialog that keeps Tab inside and gives focus back when it closes.
// Every read and write checks the link; when it is cancelled or runs out, an open page stops showing the design.
// Kept as a raw string so no character is changed by templating (no backticks or dollar-brace inside).
export const REVIEW_BAR_JS = String.raw`(function(){var T=__T__,U=__U__,K=__K__;
var F="font:500 14px/1.5 'IBM Plex Sans Arabic',system-ui,sans-serif;";
var KL={note:'ملاحظة',approve:'موافقة',changes:'طلب تعديلات'};
function el(t,s,x){var e=document.createElement(t);if(s)e.style.cssText=s;if(x!=null)e.textContent=x;if(t==='button')e.type='button';return e}
function at(e,o){for(var k in o)e.setAttribute(k,o[k]);return e}
function api(fn,body){return fetch(U+'/rest/v1/rpc/'+fn,{method:'POST',headers:{apikey:K,authorization:'Bearer '+K,'content-type':'application/json'},body:JSON.stringify(body)}).then(function(x){return x.json()})}
function docH(){return Math.max(document.documentElement.scrollHeight,document.body.scrollHeight,1)}
function docW(){return Math.max(document.documentElement.scrollWidth,document.body.scrollWidth,1)}
function label(node){var s=node&&node.closest?node.closest('section,header,footer,nav,main>div,article'):null;var h=s&&s.querySelector('h1,h2,h3');var a=h?h.textContent:(s&&s.id?s.id:'');var own=(node&&node.textContent||'').replace(/\s+/g,' ').trim().slice(0,50);a=(a||'').replace(/\s+/g,' ').trim().slice(0,60);return (a?('قسم: '+a):'')+(own&&own!==a?((a?' — ':'')+own):'')}
function go(){var h=el('najm-review');h.style.setProperty('all','initial','important');h.style.setProperty('display','block','important');h.setAttribute('dir','rtl');h.setAttribute('lang','ar');document.body.appendChild(h);
// An open root: screen readers, keyboard users and testing tools reach the bar. The page's CSS still cannot.
var r=h.attachShadow({mode:'open'});
r.appendChild(el('style',null,'button:focus-visible,input:focus-visible,textarea:focus-visible,select:focus-visible,[tabindex]:focus-visible{outline:3px solid #FCBB00;outline-offset:2px}button:disabled{opacity:.55;cursor:default}'));
var notes=[],pick=null,mode='note',picking=false,dead=false,opener=null,timer=0,pickTargets=[],sending=false,submittedTimer=0;
var pins=at(el('div','position:absolute;top:0;left:0;width:100%;height:0;pointer-events:none;z-index:2147483646'),{role:'group','aria-label':'مواضع التعليقات على الصفحة'});r.appendChild(pins);
var w=el('div','position:fixed;inset-inline:0;bottom:0;z-index:2147483647;display:flex;justify-content:center;padding:10px;pointer-events:none;'+F);
var b=at(el('div','pointer-events:auto;display:flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:center;background:#1A0B3D;color:#F3EFFA;border-radius:22px;padding:7px 8px 7px 14px;box-shadow:0 10px 30px rgba(0,0,0,.3);max-width:100%'),{role:'toolbar','aria-label':'أدوات مراجعة التصميم'});
var dot=at(el('span','width:8px;height:8px;border-radius:50%;background:#FCBB00;flex:none'),{'aria-hidden':'true'});var st=at(el('span','white-space:nowrap','نسخة للمراجعة'),{role:'status','aria-live':'polite'});b.appendChild(dot);b.appendChild(st);
var B='border:0;border-radius:99px;padding:7px 12px;min-height:36px;cursor:pointer;white-space:nowrap;'+F+'font-weight:600;';
var bPin=at(el('button',B+'background:#fff;color:#1A0B3D','علّق على جزء'),{'aria-pressed':'false'});var bNote=el('button',B+'background:rgba(255,255,255,.14);color:#fff','ملاحظة عامة');var bList=at(el('button',B+'background:rgba(255,255,255,.14);color:#fff','التعليقات'),{'aria-expanded':'false','aria-haspopup':'dialog'});var bOk=el('button',B+'background:#22a06b;color:#fff','موافقة');var bCh=el('button',B+'background:rgba(255,255,255,.14);color:#fff','اطلب تعديلات');
[bNote,bOk,bCh].forEach(function(x){x.setAttribute('aria-haspopup','dialog')});
[bPin,bNote,bList,bOk,bCh].forEach(function(x){b.appendChild(x)});w.appendChild(b);
var tip=at(el('div','display:none;position:fixed;top:12px;inset-inline:0;margin:auto;width:max-content;max-width:90%;z-index:2147483647;background:#FCBB00;color:#1A0B3D;border-radius:14px;padding:8px 16px;pointer-events:auto;'+F+'font-weight:600'),{role:'group','aria-label':'تحديد قسم للتعليق'});
var tipText=at(el('span','display:block','اضغط على الجزء الذي تريد التعليق عليه، أو اختر قسماً من القائمة. اضغط Esc للإلغاء.'),{role:'status','aria-live':'polite'});
var targetSelect=at(el('select','max-width:100%;margin:5px;'+F),{'aria-label':'اختر القسم الذي تريد التعليق عليه'});
var pickButton=el('button','padding:5px 10px;cursor:pointer;'+F,'علّق على القسم');
tip.appendChild(tipText);tip.appendChild(targetSelect);tip.appendChild(pickButton);
var P='display:none;pointer-events:auto;position:fixed;inset-inline:12px;bottom:70px;margin:auto;max-width:440px;max-height:70vh;overflow:auto;background:#fff;color:#1A0B3D;border-radius:18px;padding:16px;box-shadow:0 20px 50px rgba(0,0,0,.35);flex-direction:column;gap:10px;box-sizing:border-box;z-index:2147483647;'+F;
var p=at(el('div',P),{role:'dialog','aria-labelledby':'nrv-t',tabindex:'-1'});var ttl=at(el('b','font-size:16px'),{id:'nrv-t'});var anc=el('div','font-size:12.5px;color:#6b5f8a;background:#f4f0ff;border-radius:10px;padding:6px 10px;display:none');
var I='border:1px solid #d9d3ea;border-radius:12px;padding:10px 12px;background:#faf8ff;color:#1A0B3D;width:100%;box-sizing:border-box;'+F;
var n=el('input',I);n.placeholder='اسمك (اختياري)';n.maxLength=60;at(n,{dir:'auto','aria-label':'اسمك (اختياري)',autocomplete:'name'});try{n.value=localStorage.getItem('najm-rv-name')||''}catch(e){}
var t=el('textarea',I+'min-height:90px;resize:vertical');t.maxLength=1000;at(t,{dir:'auto','aria-labelledby':'nrv-t','aria-describedby':'nrv-m'});
var m=at(el('div','font-size:13px;min-height:18px;color:#6b5f8a'),{id:'nrv-m',role:'status','aria-live':'polite'});
var row=el('div','display:flex;gap:8px');var s=el('button','border:0;border-radius:12px;background:#1A0B3D;color:#fff;padding:10px 18px;cursor:pointer;'+F+'font-weight:600','إرسال');var c=el('button','border:1px solid #d9d3ea;border-radius:12px;background:none;color:#1A0B3D;padding:10px 14px;cursor:pointer;'+F,'إغلاق');
row.appendChild(s);row.appendChild(c);[ttl,anc,n,t,m,row].forEach(function(x){p.appendChild(x)});
var L=at(el('div',P),{role:'dialog','aria-labelledby':'nrv-l',tabindex:'-1'});var lt=at(el('b','font-size:16px','التعليقات'),{id:'nrv-l'});var lb=at(el('div','display:flex;flex-direction:column;gap:10px'),{role:'list'});var lc=el('button','border:1px solid #d9d3ea;border-radius:12px;background:none;color:#1A0B3D;padding:8px 14px;cursor:pointer;align-self:flex-start;'+F,'إغلاق');
var lh=el('div','font-size:12px;color:#6b5f8a','هذا الرابط ليس خاصاً بك وحدك: كل من لديه الرابط يرى هذه التعليقات وردود صاحب الموقع.');[lt,lh,lb,lc].forEach(function(x){L.appendChild(x)});
r.appendChild(w);r.appendChild(p);r.appendChild(L);r.appendChild(tip);
function shown(){return p.style.display==='flex'?p:L.style.display==='flex'?L:null}
function hide(back){clearTimeout(submittedTimer);var was=shown();p.style.display='none';L.style.display='none';bList.setAttribute('aria-expanded','false');if(was&&back!==false&&opener&&opener.focus)opener.focus()}
// Tab stays inside the open panel, and comes back to the button that opened it when it closes.
function trap(box){box.addEventListener('keydown',function(e){if(e.key!=='Tab')return;var f=[].slice.call(box.querySelectorAll('button,input,textarea')).filter(function(x){return !x.disabled&&x.offsetParent!==null});if(!f.length)return;var a=r.activeElement,first=f[0],last=f[f.length-1];if(e.shiftKey&&(a===first||a===box)){e.preventDefault();last.focus()}else if(!e.shiftKey&&a===last){e.preventDefault();first.focus()}})}
trap(p);trap(L);
function form(k,a,from){if(dead||sending)return;stopPick();mode=k;hide(false);opener=from||opener;pick=a||null;ttl.textContent=k==='approve'?'الموافقة على التصميم':k==='changes'?'ما التعديلات المطلوبة؟':a?'تعليقك على هذا الجزء':'ملاحظتك على التصميم';
t.placeholder=k==='approve'?'كلمة اختيارية مع موافقتك':'اكتب ما تريد تغييره أو ما أعجبك';anc.style.display=a&&a.anchor?'block':'none';anc.textContent=a&&a.anchor?a.anchor:'';m.textContent='';s.textContent=k==='approve'?'أوافق على التصميم':'إرسال';p.style.display='flex';t.focus()}
function list(from){if(dead||sending)return;stopPick();hide(false);opener=from||opener;L.style.display='flex';bList.setAttribute('aria-expanded','true');lb.textContent='';if(!notes.length){lb.appendChild(el('div','color:#6b5f8a','لا توجد تعليقات بعد.'));lc.focus();return}
notes.slice().reverse().forEach(function(x){var it=at(el('div','border:1px solid #ece7f7;border-radius:14px;padding:10px 12px;display:flex;flex-direction:column;gap:4px'),{role:'listitem'});
var hd=el('div','display:flex;gap:6px;align-items:center;flex-wrap:wrap');if(x.num)hd.appendChild(el('span','background:#7B3FF2;color:#fff;border-radius:99px;min-width:20px;height:20px;display:inline-grid;place-items:center;font-size:12px;padding:0 6px',String(x.num)));
hd.appendChild(el('b','font-size:13.5px',x.name||'مراجع'));if(x.kind!=='note')hd.appendChild(el('span','font-size:12px;border-radius:99px;padding:1px 8px;background:'+(x.kind==='approve'?'#dff5ea;color:#1c8a5b':'#fde8e8;color:#c0392b'),KL[x.kind]));if(x.done)hd.appendChild(el('span','font-size:12px;color:#1c8a5b','نُفّذت'));it.appendChild(hd);
if(x.anchor)it.appendChild(el('div','font-size:12px;color:#6b5f8a',x.anchor));var bd=el('div','white-space:pre-wrap',x.body);bd.setAttribute('dir','auto');it.appendChild(bd);
if(x.reply){var rp=el('div','background:#f4f0ff;border-radius:10px;padding:6px 10px;font-size:13.5px;white-space:pre-wrap','ردّ صاحب الموقع: '+x.reply);rp.setAttribute('dir','auto');it.appendChild(rp)}
if(x.y!=null){var gb=el('button','border:1px solid #d9d3ea;border-radius:10px;background:none;color:#1A0B3D;padding:5px 10px;cursor:pointer;align-self:flex-start;'+F+'font-size:12.5px','اذهب إلى موضعه في الصفحة');gb.onclick=function(){window.scrollTo({top:Math.max(0,x.y/100*docH()-160),behavior:'smooth'})};it.appendChild(gb)}lb.appendChild(it)});lc.focus()}
function draw(){pins.textContent='';pins.style.height=docH()+'px';var k=0;notes.forEach(function(x){if(x.x==null||x.y==null)return;x.num=++k;var d=el('button','position:absolute;pointer-events:auto;transform:translate(-50%,-50%);width:26px;height:26px;border-radius:50% 50% 50% 0;border:2px solid #fff;background:'+(x.done?'#22a06b':'#7B3FF2')+';color:#fff;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,.3);'+F+'font-size:12px;font-weight:700;padding:0',String(k));d.style.left=x.x+'%';d.style.top=(x.y/100*docH())+'px';d.title=x.body;d.setAttribute('aria-label','تعليق رقم '+k+': '+String(x.body||'').slice(0,80));d.onclick=function(){list(d)};pins.appendChild(d)})}
// The link is checked on every read and every write. Once the owner cancels it (or it runs out), an open page stops showing the design.
function expired(){if(dead)return;dead=true;clearInterval(timer);stopPick();hide(false);pins.textContent='';w.style.display='none';
var o=at(el('div','position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;background:#0E0526;color:#F3EFFA;text-align:center;padding:24px;pointer-events:auto;'+F),{role:'alertdialog','aria-labelledby':'nrv-x',tabindex:'-1'});var bx=el('div');bx.appendChild(at(el('div','font-size:24px;font-weight:700;margin-bottom:8px','انتهت صلاحية رابط المراجعة'),{id:'nrv-x',role:'heading','aria-level':'1'}));bx.appendChild(el('div','opacity:.75','اطلب من صاحب الموقع رابطاً جديداً.'));o.appendChild(bx);r.appendChild(o);
[].forEach.call(document.body.children,function(x){if(x!==h){x.setAttribute('aria-hidden','true');x.style.setProperty('display','none','important')}});document.documentElement.style.overflow='hidden';o.focus()}
function load(){if(dead)return;api('najm_review_thread',{p_token:T}).then(function(j){if(j===null){expired();return}if(!j||!j.notes)return;notes=j.notes||[];bList.textContent='التعليقات ('+notes.length+')';var dc=j.decision;if(dc){dot.style.background=dc.kind==='approve'?'#22a06b':'#e5484d';st.textContent=dc.kind==='approve'?'تمت الموافقة':'طُلبت تعديلات'}draw()}).catch(function(){})}
function stopPick(){picking=false;tip.style.display='none';bPin.setAttribute('aria-pressed','false');document.documentElement.style.cursor=''}
function pickAt(node,x,y){var anchor=label(node);stopPick();form('note',{anchor:anchor,x:Math.min(100,Math.max(0,x/docW()*100)),y:Math.min(100,Math.max(0,y/docH()*100))},bPin)}
// Keyboard users cannot point to arbitrary page text: offer an equivalent native list of visible headings/sections.
function startPick(){if(dead||sending)return;hide(false);picking=true;bPin.setAttribute('aria-pressed','true');pickTargets=Array.from(document.querySelectorAll('h1,h2,h3,header,footer,nav,section,main,article')).filter(function(x){var box=x.getBoundingClientRect();return box.width>0&&box.height>0&&label(x)}).slice(0,100);targetSelect.textContent='';pickTargets.forEach(function(x,i){var opt=el('option','',label(x));opt.value=String(i);targetSelect.appendChild(opt)});targetSelect.disabled=!pickTargets.length;pickButton.disabled=!pickTargets.length;tip.style.display='block';document.documentElement.style.cursor='crosshair';(pickTargets.length?targetSelect:bPin).focus()}
pickButton.onclick=function(){var x=pickTargets[Number(targetSelect.value)];if(!x)return;var box=x.getBoundingClientRect();pickAt(x,box.left+box.width/2+window.scrollX,box.top+box.height/2+window.scrollY)};
document.addEventListener('click',function(e){if(!picking)return;if(e.target===h)return;e.preventDefault();e.stopPropagation();var box=e.target.getBoundingClientRect();pickAt(e.target,e.detail===0?box.left+box.width/2+window.scrollX:e.pageX,e.detail===0?box.top+box.height/2+window.scrollY:e.pageY)},true);
document.addEventListener('keydown',function(e){if(e.key==='Escape'){var wasPicking=picking;stopPick();hide();if(wasPicking)bPin.focus()}});
bPin.onclick=startPick;bNote.onclick=function(){form('note',null,bNote)};bOk.onclick=function(){form('approve',null,bOk)};bCh.onclick=function(){form('changes',null,bCh)};bList.onclick=function(){L.style.display==='flex'?hide():list(bList)};c.onclick=function(){hide()};lc.onclick=function(){hide()};
s.onclick=function(){if(sending||dead)return;var v=t.value.trim();if(mode!=='approve'&&v.length<2){m.textContent='اكتب تعليقك أولاً.';t.focus();return}sending=true;s.disabled=true;m.textContent='جارٍ الإرسال…';try{localStorage.setItem('najm-rv-name',n.value)}catch(e){}
api('najm_review_note',{p_token:T,p_name:n.value,p_body:v,p_kind:mode,p_anchor:pick&&pick.anchor||null,p_x:pick?pick.x:null,p_y:pick?pick.y:null}).then(function(j){sending=false;s.disabled=false;if(j&&j.ok){t.value='';m.textContent=mode==='approve'?'وصلت موافقتك إلى صاحب الموقع. شكراً لك.':'وصل تعليقك إلى صاحب الموقع. شكراً لك.';load();submittedTimer=setTimeout(function(){if(shown()===p)hide()},1600)}else if(j&&j.error==='NOT_FOUND'){expired()}else m.textContent=j&&j.error==='LIMIT'?'وصل عدد التعليقات اليوم إلى حده. حاول غداً.':'تعذّر الإرسال. حاول مرة أخرى.'}).catch(function(){sending=false;s.disabled=false;m.textContent='تعذّر الإرسال. تحقق من الاتصال.'})};
load();timer=setInterval(load,30000);document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible')load()});window.addEventListener('resize',draw);setTimeout(draw,1500)}
if(document.body)go();else document.addEventListener('DOMContentLoaded',go)})();
`;

const safe = (v: string) => JSON.stringify(v).replace(/</g, '\\u003c');

export function reviewBar(token: string): string {
  return '<script>' + REVIEW_BAR_JS.replace('__T__', safe(token)).replace('__U__', safe(SUPABASE_URL)).replace('__K__', safe(SUPABASE_KEY)) + '</script>';
}
