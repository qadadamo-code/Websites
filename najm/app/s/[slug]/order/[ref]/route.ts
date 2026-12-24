import { sbAnon } from '@/lib/supabase/server';
import { verifyRedirect } from '@/lib/paymob';
import { hmacFor, settle } from '@/lib/payServer';
import { sweepStripe } from '@/lib/stripePay';
import { sweepPaypal } from '@/lib/paypalPay';
import { allow } from '@/lib/rateLimit';

export const dynamic = 'force-dynamic';
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

/** The customer's order page after Paymob: checks the redirect, then shows a live receipt. */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string; ref: string }> }) {
  const { slug, ref } = await params;
  if (!/^nj[a-z0-9]{10,20}$/.test(ref)) return new Response('Not found', { status: 404 });
  const q = new URL(req.url).searchParams;
  const hmac = q.get('hmac');
  if (hmac) {
    const k = await hmacFor(ref);
    if (k?.hmac && k.status === 'pending' && verifyRedirect(q, hmac, k.hmac)) {
      const ok = q.get('success') === 'true' && q.get('pending') !== 'true';
      await settle(ref, ok, Number(q.get('amount_cents') || 0), q.get('id') || '', q.get('source_data.type') || '', q.get('order_id') ?? q.get('order') ?? '');
    }
  }
  // back from the owner's Stripe checkout: read the session back from Stripe before showing the receipt
  if (q.get('sx') && (await allow('sx:' + ref, 60, 10))) await sweepStripe(ref);
  // back from PayPal: capture the approved payment now so the receipt shows it paid
  if (q.get('pp') && (await allow('ppx:' + ref, 60, 10))) await sweepPaypal(ref);
  const { data: o } = await sbAnon().rpc('najm_pay_status', { p_ref: ref });
  if (!o || o.slug !== slug.toLowerCase()) return new Response('Not found', { status: 404 });
  const items = (o.items || []) as { name: string; price: number; qty: number; variant?: string; key?: string }[];
  const cur = esc(o.currency || 'EGP');
  const fmt = (n: number) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
  const rows = items.map((i) => `<div class="r"><span>${esc(i.name)}${i.variant ? ' <small>(' + esc(i.variant) + ')</small>' : ''} <small>× ${i.qty}</small></span><b>${fmt(i.price * i.qty)}</b></div>`).join('')
    + (Number(o.discount) > 0 ? `<div class="r"><span>خصم${o.coupon ? ' (' + esc(o.coupon) + ')' : ''}</span><b>-${fmt(o.discount)}</b></div>` : '')
    + (o.zone || Number(o.shipping) > 0 ? `<div class="r"><span>التوصيل${o.zone ? ' · ' + esc(o.zone) : ''}</span><b>${Number(o.shipping) > 0 ? fmt(o.shipping) : 'مجاناً'}</b></div>` : '')
    + (Number(o.tax) > 0 ? `<div class="r"><span>الضريبة</span><b>${fmt(o.tax)}</b></div>` : '');
  const ok = o.status === 'paid' || o.status === 'cod';
  const STEPS: [string, string][] = [['new', 'استلمنا الطلب'], ['preparing', 'قيد التجهيز'], ['shipped', 'خرج للتوصيل'], ['delivered', 'تم التسليم']];
  const at = STEPS.findIndex((x) => x[0] === o.fulfillment);
  // the headline follows the order as it moves, so a delivered order no longer reads as just received
  const FH: Record<string, [string, string]> = {
    preparing: ['طلبك قيد التجهيز', `يجهّز ${esc(o.site)} طلبك الآن.`],
    shipped: ['طلبك في الطريق إليك', `خرج طلبك من ${esc(o.site)} للتوصيل.`],
    delivered: ['تم تسليم طلبك', `شكراً ${esc(o.name || '')}، نتمنى أن يعجبك ما طلبته من ${esc(o.site)}.`],
    cancelled: ['أُلغي هذا الطلب', 'للاستفسار تواصل مع المتجر.'],
  };
  const fh = ok ? FH[String(o.fulfillment || '')] : undefined;
  const track = !ok ? '' : o.fulfillment === 'cancelled' ? '<p class="sub" style="color:#E5484D">أُلغي هذا الطلب. للاستفسار تواصل مع المتجر.</p>'
    : `<div class="steps">${STEPS.map((x, i) => `<div class="st${i <= at ? ' on' : ''}"><i></i><span>${x[1]}</span></div>`).join('')}</div>${o.tracking ? `<p class="sub">رقم الشحنة${o.carrier ? ' (' + esc(o.carrier) + ')' : ''}: <b dir="ltr">${esc(o.tracking)}</b>${/^https:\/\//.test(o.tracking_url || '') ? ` · <a href="${esc(o.tracking_url)}" target="_blank" rel="noopener noreferrer">تتبّع الشحنة</a>` : ''}</p>` : ''}`;
  const dls = (o.downloads || []) as { name: string; url: string; note?: string | null }[];
  const downloads = dls.length ? `<div class="dl"><b>ملفاتك</b>${dls.filter((d) => /^https:\/\//.test(d.url)).map((d) => `<a href="${esc(d.url)}" target="_blank" rel="noopener noreferrer">⬇ ${esc(d.name)}</a>${d.note ? `<small>${esc(d.note)}</small>` : ''}`).join('')}</div>` : '';
  const ret = o.return as { status: string; amount: number | null; note: string | null } | null;
  const RS: Record<string, string> = { requested: 'وصل طلب الإرجاع، وينظر فيه المتجر.', approved: 'وافق المتجر على الإرجاع. سيتواصلون معك لاستلام المنتج.', rejected: 'رفض المتجر طلب الإرجاع.', refunded: 'تم استرداد المبلغ.' };
  const canReturn = !ret || ret.status === 'rejected' ? (o.returns_until && Date.now() < Date.parse(o.returns_until)) : false;
  const returns = ret && ret.status !== 'rejected' ? `<p class="sub rt">${RS[ret.status] || ''}${ret.status === 'refunded' && ret.amount != null ? ` <b dir="ltr">${Number(ret.amount).toLocaleString('en-US')} ${cur}</b>` : ''}${ret.note ? '<br>' + esc(ret.note) : ''}</p>`
    : canReturn ? `<details class="rq"><summary>طلب إرجاع (حتى ${new Date(o.returns_until).toLocaleDateString('ar-EG', { timeZone: 'Africa/Cairo' })})</summary><form id="rf">
${items.map((i) => `<label class="ri"><input type="number" min="0" max="${i.qty}" value="0" data-k="${esc(i.key || '')}" aria-label="${esc(i.name)}"> ${esc(i.name)}${i.variant ? ' (' + esc(i.variant) + ')' : ''} <small>من ${i.qty}</small></label>`).join('')}
<input name="phone" type="tel" dir="ltr" placeholder="رقم الهاتف المسجّل في الطلب (ينتهي بـ ${esc(o.phone_tail || '')})" required>
<textarea name="reason" rows="2" placeholder="سبب الإرجاع" required></textarea><p class="re" id="re"></p><button class="btn gh">أرسل الطلب</button></form></details>` : '';
  const html = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>${esc(o.site)} · ${fh ? fh[0] : o.status === 'paid' ? 'تم الدفع' : o.status === 'cod' ? 'تم استلام طلبك' : 'حالة الطلب'}</title>
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:radial-gradient(1200px 600px at 50% -10%,#3A0F8C 0,#1A0B3D 45%,#0E0526 100%);font-family:"IBM Plex Sans Arabic","Inter Tight",system-ui,sans-serif;color:#1A0B3D}
.card{position:relative;width:min(440px,100%);background:#fff;border-radius:28px;padding:30px 26px 22px;box-shadow:0 40px 100px rgba(0,0,0,.45);overflow:hidden;animation:up .6s cubic-bezier(.2,.8,.2,1)}
@keyframes up{from{opacity:0;transform:translateY(24px) scale(.98)}to{opacity:1;transform:none}}
.ic{width:92px;height:92px;margin:0 auto 14px;border-radius:50%;display:grid;place-items:center;position:relative}
.paid .ic{background:#E7FBF3}.pend .ic{background:#FFF6DA}.fail .ic{background:#FDECEC}
.ic svg{width:46px;height:46px}.paid .ic path{stroke:#12B886;stroke-dasharray:60;stroke-dashoffset:60;animation:draw .7s .25s ease forwards}
@keyframes draw{to{stroke-dashoffset:0}}
.pend .ic::after{content:"";position:absolute;inset:-6px;border-radius:50%;border:3px solid #FCBB00;border-top-color:transparent;animation:spin 1s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
h1{margin:0;text-align:center;font-size:24px}.sub{text-align:center;color:#6B6283;margin:6px 0 20px;font-size:14px;line-height:1.7}
.sum{background:#F6F4FB;border-radius:18px;padding:14px 16px}.r{display:flex;justify-content:space-between;gap:12px;padding:7px 0;font-size:14px}.r small{color:#8A82A0}
.tot{display:flex;justify-content:space-between;align-items:baseline;border-top:1px dashed #D8D0EA;margin-top:8px;padding-top:12px}.tot b{font-size:26px}
.meta{display:flex;justify-content:space-between;color:#8A82A0;font-size:12px;margin-top:12px;direction:ltr}
.act{display:flex;gap:10px;margin-top:20px}.btn{flex:1;text-align:center;padding:13px;border-radius:14px;font-weight:700;text-decoration:none;border:0;cursor:pointer;font:inherit;font-size:15px}
.pri{background:#FCBB00;color:#1A0B3D}.gh{background:#F1EDF9;color:#1A0B3D}
.star{position:absolute;width:10px;height:10px;background:#FCBB00;clip-path:polygon(50% 0,61% 39%,100% 50%,61% 61%,50% 100%,39% 61%,0 50%,39% 39%);opacity:0;animation:fall 1.8s ease-out forwards}
@keyframes fall{0%{opacity:1;transform:translateY(-20px) rotate(0)}100%{opacity:0;transform:translateY(240px) rotate(260deg)}}
.steps{display:flex;gap:6px;margin:16px 0 4px}.st{flex:1;text-align:center;font-size:11px;color:#B3ABC7}.st i{display:block;height:6px;border-radius:4px;background:#EEE9F7;margin-bottom:6px}.st.on{color:#1A0B3D}.st.on i{background:#12B886}
.dl{margin-top:14px;display:grid;gap:6px;background:#F6F4FB;border-radius:16px;padding:12px 14px;font-size:14px}.dl a{color:#5B2BD6;font-weight:700;text-decoration:none}.dl small{color:#8A82A0;font-size:12px}
.rq{margin-top:14px;font-size:14px}.rq summary{cursor:pointer;color:#5B2BD6;font-weight:700}.rq form{display:grid;gap:8px;margin-top:10px}.rq input,.rq textarea{width:100%;border:1px solid #E3DDEF;border-radius:12px;padding:10px;font:inherit}.ri{display:flex;gap:8px;align-items:center}.ri input{width:70px}.re{color:#E5484D;margin:0;font-size:13px}.rt{margin-top:12px}
.by{text-align:center;margin-top:14px;font-size:11px;color:#B3ABC7}
@media print{body{background:#fff}.act,.by,.star{display:none}.card{box-shadow:none}}
</style></head><body>
<div class="card ${ok ? 'paid' : o.status === 'failed' ? 'fail' : 'pend'}" id="c">
<div class="ic">${ok ? '<svg viewBox="0 0 24 24" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : o.status === 'failed' ? '<svg viewBox="0 0 24 24" fill="none" stroke="#E5484D" stroke-width="3" stroke-linecap="round"><path d="M7 7l10 10M17 7L7 17"/></svg>' : '<svg viewBox="0 0 24 24" fill="none" stroke="#C99500" stroke-width="2.5" stroke-linecap="round"><path d="M12 7v5l3 2"/></svg>'}</div>
<h1>${fh ? fh[0] : o.status === 'paid' ? 'تم الدفع بنجاح' : o.status === 'cod' ? 'تم استلام طلبك' : o.status === 'failed' ? 'لم تكتمل عملية الدفع' : 'نتحقق من الدفع…'}</h1>
<p class="sub">${fh ? fh[1] : o.status === 'cod' ? `شكراً ${esc(o.name || '')}، وصل طلبك إلى ${esc(o.site)}. تدفع عند الاستلام.` : o.status === 'paid' ? `شكراً ${esc(o.name || '')}، وصل طلبك إلى ${esc(o.site)} وسيتواصلون معك قريباً.` : o.status === 'failed' ? 'لم يُخصم أي مبلغ. يمكنك المحاولة مرة أخرى من المتجر.' : 'تبقى هذه الصفحة مفتوحة وتتحدّث وحدها خلال ثوانٍ.'}</p>
<div class="sum">${rows}<div class="tot"><span>الإجمالي</span><b dir="ltr">${fmt(o.total)} <small style="font-size:14px">${cur}</small></b></div></div>
${track}${downloads}${ok ? returns : ''}<div class="meta"><span>#${esc(ref.slice(2, 10).toUpperCase())}</span><span>${new Date(o.paid_at || o.created_at).toLocaleString('en-GB', { timeZone: 'Africa/Cairo' })}</span></div>
<div class="act">${ok ? `<a class="btn gh" href="/s/${esc(o.slug)}/order/${esc(ref)}/invoice" target="_blank">الفاتورة</a>` : ''}<a class="btn pri" href="/s/${esc(o.slug)}">${o.status === 'failed' ? 'حاول مرة أخرى' : 'العودة إلى المتجر'}</a></div>
<div class="by">${o.status === 'cod' ? 'مدعوم من نجم' : o.method === 'stripe' ? 'الدفع الآمن عبر Stripe · مدعوم من نجم' : o.method === 'paypal' ? 'الدفع الآمن عبر PayPal · مدعوم من نجم' : 'الدفع الآمن عبر Paymob · مدعوم من نجم'}</div>
</div>
<script>
${ok && Date.now() - new Date(o.paid_at || o.created_at).getTime() < 600000 ? `(function(){var c=document.getElementById('c');for(var i=0;i<26;i++){var s=document.createElement('i');s.className='star';s.style.left=(Math.random()*100)+'%';s.style.top=(Math.random()*20)+'px';s.style.animationDelay=(Math.random()*.6)+'s';s.style.transform='scale('+(.6+Math.random())+')';c.appendChild(s)}})();` : ''}
${canReturn && !(ret && ret.status !== 'rejected') ? `(function(){var f=document.getElementById('rf');if(!f)return;f.onsubmit=function(e){e.preventDefault();var it=[].map.call(f.querySelectorAll('[data-k]'),function(x){return{key:x.getAttribute('data-k'),qty:+x.value||0}}).filter(function(x){return x.qty>0});var er=document.getElementById('re');if(!it.length){er.textContent='اختر المنتج والكمية.';return}var b=f.querySelector('button');b.disabled=true;fetch('/api/pay/${esc(slug)}/return',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({ref:'${esc(ref)}',phone:f.phone.value,reason:f.reason.value,items:it})}).then(function(r){return r.json()}).then(function(j){if(j.ok)return location.reload();b.disabled=false;er.textContent={MATCH:'رقم الهاتف لا يطابق الطلب.',WINDOW:'انتهت مدة الإرجاع.',EXISTS:'يوجد طلب إرجاع لهذا الطلب.',REASON:'اكتب سبب الإرجاع.',RATE:'محاولات كثيرة، حاول لاحقاً.'}[j.error]||'تعذّر الإرسال.'}).catch(function(){b.disabled=false})}})();` : ''}
${o.status === 'pending' ? `(function(){var n=0;var t=setInterval(function(){if(++n>60)return clearInterval(t);fetch('/api/pay/${esc(slug)}?ref=${esc(ref)}',{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){if(j.status&&j.status!=='pending'){clearInterval(t);location.replace(location.pathname)}}).catch(function(){})},3000)})();` : ''}
</script></body></html>`;
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
}
