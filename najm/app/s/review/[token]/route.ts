import { sbAnon } from '@/lib/supabase/server';
import { withSafeHead } from '@/lib/safeRuntime';
import { rewriteImages } from '@/lib/images';
import { SUPABASE_URL, SUPABASE_KEY } from '@/lib/env';
export const dynamic = 'force-dynamic';

const page = (title: string, text: string, status: number) => new Response(`<!DOCTYPE html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>najm</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0E0526;color:#F3EFFA;font-family:system-ui"><div style="text-align:center;padding:24px"><h1 style="font-size:24px">${title}</h1><p style="opacity:.75">${text}</p></div></body></html>`, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' } });

// The review bar: a small fixed strip and a note form. Built with DOM calls only (no HTML strings), inside a shadow root so the page's CSS cannot reach it.
const bar = (token: string) => `<script>(function(){var T=${JSON.stringify(token)},U=${JSON.stringify(SUPABASE_URL)},K=${JSON.stringify(SUPABASE_KEY)};
function el(t,s,x){var e=document.createElement(t);if(s)e.style.cssText=s;if(x)e.textContent=x;return e}
function go(){var h=el('najm-review');h.style.setProperty('all','initial','important');h.style.setProperty('display','block','important');h.setAttribute('dir','rtl');document.body.appendChild(h);var r=h.attachShadow({mode:'closed'});
var F="font:500 14px/1.5 'IBM Plex Sans Arabic',system-ui,sans-serif;";
var w=el('div','position:fixed;inset-inline:0;bottom:0;z-index:2147483647;display:flex;justify-content:center;padding:10px;pointer-events:none;'+F);
var b=el('div','pointer-events:auto;display:flex;align-items:center;gap:10px;background:#1A0B3D;color:#F3EFFA;border-radius:99px;padding:7px 8px 7px 16px;box-shadow:0 10px 30px rgba(0,0,0,.3);max-width:100%');
b.appendChild(el('span','width:8px;height:8px;border-radius:50%;background:#FCBB00;flex:none'));b.appendChild(el('span','white-space:nowrap','نسخة للمراجعة'));
var o=el('button','border:0;border-radius:99px;background:#fff;color:#1A0B3D;padding:7px 14px;cursor:pointer;'+F+'font-weight:600','أرسل ملاحظة');b.appendChild(o);w.appendChild(b);
var p=el('div','display:none;pointer-events:auto;position:fixed;inset-inline:12px;bottom:66px;margin:auto;max-width:420px;background:#fff;color:#1A0B3D;border-radius:18px;padding:16px;box-shadow:0 20px 50px rgba(0,0,0,.35);flex-direction:column;gap:10px;'+F);
p.appendChild(el('b','font-size:16px','ملاحظتك على التصميم'));
var I='border:1px solid #d9d3ea;border-radius:12px;padding:10px 12px;background:#faf8ff;color:#1A0B3D;width:100%;box-sizing:border-box;'+F;
var n=el('input',I);n.placeholder='اسمك (اختياري)';n.maxLength=60;n.setAttribute('dir','auto');
var t=el('textarea',I+'min-height:96px;resize:vertical');t.placeholder='اكتب ما تريد تغييره أو ما أعجبك';t.maxLength=1000;t.setAttribute('dir','auto');
var m=el('div','font-size:13px;min-height:18px;color:#6b5f8a');
var row=el('div','display:flex;gap:8px');var s=el('button','border:0;border-radius:12px;background:#1A0B3D;color:#fff;padding:10px 18px;cursor:pointer;'+F+'font-weight:600','إرسال');var c=el('button','border:1px solid #d9d3ea;border-radius:12px;background:none;color:#1A0B3D;padding:10px 14px;cursor:pointer;'+F,'إغلاق');
row.appendChild(s);row.appendChild(c);p.appendChild(n);p.appendChild(t);p.appendChild(m);p.appendChild(row);r.appendChild(p);r.appendChild(w);
o.onclick=function(){p.style.display=p.style.display==='flex'?'none':'flex';if(p.style.display==='flex')t.focus()};c.onclick=function(){p.style.display='none'};
s.onclick=function(){var v=t.value.trim();if(v.length<2){m.textContent='اكتب ملاحظتك أولاً.';return}s.disabled=true;m.textContent='جارٍ الإرسال…';
fetch(U+'/rest/v1/rpc/najm_review_note',{method:'POST',headers:{apikey:K,authorization:'Bearer '+K,'content-type':'application/json'},body:JSON.stringify({p_token:T,p_name:n.value,p_body:v})}).then(function(x){return x.json()}).then(function(j){s.disabled=false;if(j&&j.ok){t.value='';m.textContent='وصلت ملاحظتك إلى صاحب الموقع. شكراً لك.'}else m.textContent=j&&j.error==='LIMIT'?'وصل عدد الملاحظات اليوم إلى حده. حاول غداً.':'تعذّر الإرسال. حاول مرة أخرى.'}).catch(function(){s.disabled=false;m.textContent='تعذّر الإرسال. تحقق من الاتصال.'})}}
if(document.body)go();else document.addEventListener('DOMContentLoaded',go)})();</script>`;

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const token = (await params).token;
  if (!/^[a-f0-9]{64}$/.test(token)) return page('الرابط غير صحيح', 'اطلب من صاحب الموقع رابطاً جديداً.', 404);
  const { data, error } = await sbAnon().rpc('najm_review_site', { p_token: token });
  const row = Array.isArray(data) ? data[0] : data;
  if (error || !row?.html) return page('انتهت صلاحية رابط المراجعة', 'اطلب من صاحب الموقع رابطاً جديداً.', 404);
  let html: string = withSafeHead(rewriteImages(row.html));
  const head = '<meta name="robots" content="noindex, nofollow">';
  html = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, head + '</head>') : head + html;
  html = /<\/body>/i.test(html) ? html.replace(/<\/body>/i, bar(token) + '</body>') : html + bar(token);
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow', 'referrer-policy': 'no-referrer' } });
}
