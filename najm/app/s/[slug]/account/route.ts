import { sbAnon } from '@/lib/supabase/server';
import { ACCT_COOKIE, ACCT_DAYS, SLUG_RE, cookieOpts, readToken, signSession, googleReady } from '@/lib/siteAccount';
import { sessionCustomer, logAccount } from '@/lib/siteSession';
import { NextResponse } from 'next/server';

// "My orders" page of a published site: the signed-in customer's orders, bookings and online payments.
export const dynamic = 'force-dynamic';
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
const fmt = (n: unknown) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
const when = (d: string) => new Date(d).toLocaleString('ar-EG-u-nu-latn', { timeZone: 'Africa/Cairo', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
type Ev = { id: number; type: string; status: string; total: number | null; created_at: string; data: Record<string, unknown> };
type Pay = { ref: string; status: string; total: number; currency: string; items: { name: string; qty: number }[]; created_at: string; paid_at: string | null };
type Customer = { id: number; phone: string | null; email: string | null; name: string | null };

/** A short, readable line from whatever the site sent with the order or booking. */
function summary(e: Ev) {
  const d = e.data || {};
  const items = Array.isArray(d.items) ? (d.items as unknown[]).map((i) => {
    if (typeof i === 'string') return i;
    const o = (i || {}) as Record<string, unknown>;
    const n = String(o.name ?? o.title ?? o.item ?? '').trim();
    const q = Number(o.qty ?? o.quantity ?? 1);
    return n ? (q > 1 ? `${n} × ${q}` : n) : '';
  }).filter(Boolean) : [];
  const parts: string[] = [];
  if (items.length) parts.push(items.slice(0, 4).join('، ') + (items.length > 4 ? ` و${items.length - 4} أخرى` : ''));
  for (const k of ['service', 'package', 'doctor', 'date', 'time', 'branch']) if (typeof d[k] === 'string' && (d[k] as string).trim()) parts.push(String(d[k]).trim().slice(0, 60));
  if (!parts.length && typeof d.message === 'string') parts.push(d.message.replace(/\s+/g, ' ').trim().slice(0, 140) + (d.message.length > 140 ? '…' : ''));
  return parts.join(' · ');
}

const page = (title: string, body: string, slug: string, acct: boolean) => `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>${esc(title)}</title>
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;background:#F6F4FB;font-family:"IBM Plex Sans Arabic","Inter Tight",system-ui,sans-serif;color:#1A0B3D}
.top{background:linear-gradient(140deg,#3A0F8C,#1A0B3D);color:#fff;padding:22px 20px 64px}
.in{max-width:720px;margin:0 auto}.top a{color:#FCBB00;text-decoration:none;font-size:14px;font-weight:600}
.top h1{margin:14px 0 4px;font-size:26px}.top p{margin:0;opacity:.75;font-size:14px}
.wrap{max-width:720px;margin:-44px auto 40px;padding:0 16px;display:flex;flex-direction:column;gap:12px}
.card{background:#fff;border-radius:20px;padding:18px;box-shadow:0 18px 50px -24px rgba(26,11,61,.35)}
.me{display:flex;align-items:center;gap:12px}.av{width:46px;height:46px;border-radius:50%;background:#FCBB00;color:#1A0B3D;display:grid;place-items:center;font-weight:800;font-size:18px;flex:none}
.me b{display:block;font-size:16px}.me small{color:#6B6283;font-size:13px}.me button{margin-inline-start:auto}
.btn{border:0;border-radius:13px;padding:11px 16px;font:inherit;font-weight:700;font-size:14px;cursor:pointer;text-decoration:none;display:inline-block}
.pri{background:#FCBB00;color:#1A0B3D}.gh{background:#F1EDF9;color:#1A0B3D}
h2{margin:8px 4px 0;font-size:17px}
.it{display:grid;grid-template-columns:1fr auto;gap:4px 12px;align-items:start}
.it .k{display:flex;align-items:center;gap:8px;font-weight:700;font-size:15px}.it .s{grid-column:1/-1;color:#4A4163;font-size:14px;line-height:1.7}
.it time{grid-column:1/-1;color:#8A82A0;font-size:12px}.it .t{font-weight:800;font-size:16px}
.chip{font-size:12px;font-weight:700;padding:3px 10px;border-radius:99px;white-space:nowrap}
.c-new{background:#FFF6DA;color:#8A6400}.c-done{background:#E7FBF3;color:#0B7A57}.c-fail{background:#FDECEC;color:#B42318}
.tag{font-size:11.5px;font-weight:700;color:#6B6283;background:#F1EDF9;border-radius:8px;padding:2px 8px}
.empty{text-align:center;color:#6B6283;padding:26px 10px;line-height:1.8}
.it a{color:#3A0F8C;font-size:13px;font-weight:700;text-decoration:none}
.by{text-align:center;color:#B3ABC7;font-size:11px;margin-top:6px}
</style></head><body>${body}
${acct ? `<script src="/najm-runtime.js?v=14" defer data-slug="${esc(slug)}" data-kind="website" data-pay="0" data-chat="0" data-acct="1" data-lite="1"></script>` : ''}
</body></html>`;

/** Sign in with a password (for customers who set one after their first code sign-in). */
const pwLogin = (slug: string) => `<form class="card" style="display:flex;flex-direction:column;gap:10px" onsubmit="event.preventDefault();var f=this,m=f.querySelector('.m');m.textContent='';fetch('/s/${esc(slug)}/account/api',{method:'POST',headers:{'content-type':'application/json'},credentials:'same-origin',body:JSON.stringify(f.dataset.t?{action:'verify',ticket:f.dataset.t,code:f.code.value}:{action:'password_login',login:f.login.value,password:f.pw.value})}).then(function(r){return r.json()}).then(function(j){if(j.two_step&&j.ticket){f.dataset.t=j.ticket;f.querySelector('.c2').hidden=false;f.code.required=true;f.code.focus();m.style.color='#0B7A57';m.textContent='أرسلنا رمزاً إلى '+(j.to||'')+'. اكتبه لإكمال الدخول.';return}if(j.ok)location.reload();else{m.style.color='#B42318';m.textContent=j.error==='suspended'?'هذا الحساب موقوف. تواصل مع صاحب الموقع.':j.error==='locked'?'محاولات كثيرة. حاول بعد 15 دقيقة.':j.error==='channel'||j.error==='send_failed'?'تعذّر إرسال رمز التحقق الآن.':f.dataset.t?'الرمز غير صحيح.':'البيانات غير صحيحة.'}})">
<b>أو ادخل بكلمة المرور</b><small style="color:#6B6283">إن سبق أن أنشأت كلمة مرور لحسابك.</small>
<input name="login" required autocomplete="username" placeholder="البريد أو رقم الهاتف" style="padding:11px;border:1px solid #E3DEF0;border-radius:12px;font:inherit" dir="auto">
<input name="pw" type="password" required autocomplete="current-password" placeholder="كلمة المرور" style="padding:11px;border:1px solid #E3DEF0;border-radius:12px;font:inherit">
<div class="c2" hidden><input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" dir="ltr" placeholder="رمز التحقق" style="width:100%;padding:11px;border:1px solid #E3DEF0;border-radius:12px;font:inherit;letter-spacing:.3em;text-align:center"></div>
<button class="btn gh" type="submit">دخول</button><small class="m" style="color:#B42318"></small></form>`;
/** The optional second step: a code at every password sign-in (only for customers who have a password). */
const twoStep = (slug: string, sec: { password?: boolean; two_step?: boolean } | null) => !sec?.password ? '' : `<div class="card" style="display:flex;align-items:center;gap:12px;justify-content:space-between"><div><b style="display:block">التحقق بخطوتين</b><small style="color:#6B6283">${sec.two_step ? 'مفعّل: نرسل رمزاً إلى هاتفك أو بريدك بعد كلمة المرور في كل دخول.' : 'نرسل رمزاً إلى هاتفك أو بريدك بعد كلمة المرور في كل دخول.'}</small><small class="m2" style="display:block;color:#B42318"></small></div><button class="btn gh" type="button" onclick="var b=this,m=b.parentNode.querySelector('.m2');fetch('/s/${esc(slug)}/account/api',{method:'POST',headers:{'content-type':'application/json'},credentials:'same-origin',body:JSON.stringify({action:'two_step',on:${sec.two_step ? 'false' : 'true'}})}).then(function(r){return r.json()}).then(function(j){if(j.ok)location.reload();else m.textContent=j.error==='channel'?'إرسال الرموز غير متاح في هذا الموقع الآن.':'تعذّر الحفظ.'})">${sec.two_step ? 'إيقاف' : 'تفعيل'}</button></div>`;
/** Continue with Google (shown once Najm's Google sign-in keys are set). */
const googleBtn = (slug: string) => `<a class="card btn gh" style="display:flex;align-items:center;justify-content:center;gap:10px;text-align:center" href="/s/${esc(slug)}/account/google"><svg width="18" height="18" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.6 13.2l7.8 6.1C12.3 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z"/><path fill="#FBBC05" d="M10.4 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.8-6.1C1 16.5 0 20.1 0 24s1 7.5 2.6 10.8l7.8-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.8 2.3-8.4 2.3-6.3 0-11.7-4.1-13.6-9.8l-7.8 6.1C6.6 42.6 14.6 48 24 48z"/></svg>المتابعة بحساب Google</a>`;
type AcctEv = { kind: string; device: string; at: string };
const EV: Record<string, string> = { signin_code: 'دخول برمز', signin_password: 'دخول بكلمة المرور', signin_google: 'دخول بحساب Google', signout: 'تسجيل خروج', signout_all: 'خروج من كل الأجهزة', password_set: 'تغيير كلمة المرور', two_step_on: 'تفعيل التحقق بخطوتين', two_step_off: 'إيقاف التحقق بخطوتين', owner_signout_all: 'خروج من كل الأجهزة بطلب صاحب الموقع', suspended: 'إيقاف الحساب', unsuspended: 'إعادة تفعيل الحساب' };
/** The account's recent sign-ins and security changes, and signing out on every device. */
const sessions = (slug: string, evs: AcctEv[]) => `<details class="card"><summary style="cursor:pointer;font-weight:700">الأجهزة ونشاط الحساب</summary>
<div style="display:flex;flex-direction:column;gap:6px;margin-top:10px">${evs.length ? evs.slice(0, 15).map((e) => `<div style="display:flex;justify-content:space-between;gap:10px;font-size:14px;border-bottom:1px solid #F0ECF8;padding:6px 0"><span>${esc(EV[e.kind] || e.kind)}<small style="display:block;color:#6B6283" dir="auto">${esc(e.device)}</small></span><time style="color:#6B6283;font-size:13px">${esc(when(e.at))}</time></div>`).join('') : '<small style="color:#6B6283">لا يوجد نشاط مسجّل بعد.</small>'}</div>
<p style="margin:12px 0 6px;color:#6B6283;font-size:13px">إن رأيت دخولاً لا تعرفه، سجّل الخروج من كل الأجهزة ثم غيّر كلمة المرور.</p>
<button class="btn gh" type="button" onclick="if(!confirm('سيُسجَّل خروجك من كل الأجهزة، ومنها هذا الجهاز. هل تتابع؟'))return;fetch('/s/${esc(slug)}/account/api',{method:'POST',headers:{'content-type':'application/json'},credentials:'same-origin',body:JSON.stringify({action:'signout_all'})}).then(function(){location.reload()})">تسجيل الخروج من كل الأجهزة</button></details>`;
/** Set or change the password of the signed-in customer. */
const pwSet = (slug: string) => `<details class="card"><summary style="cursor:pointer;font-weight:700">كلمة المرور</summary><form style="display:flex;flex-direction:column;gap:10px;margin-top:10px" onsubmit="event.preventDefault();var f=this,m=f.querySelector('.m');fetch('/s/${esc(slug)}/account/api',{method:'POST',headers:{'content-type':'application/json'},credentials:'same-origin',body:JSON.stringify({action:'set_password',password:f.pw.value})}).then(function(r){return r.json()}).then(function(j){m.style.color=j.ok?'#0B7A57':'#B42318';m.textContent=j.ok?'حُفظت كلمة المرور. تستطيع الدخول بها في المرة القادمة.':(j.error==='weak'?'استخدم 8 أحرف أو أكثر فيها حروف وأرقام.':'تعذّر الحفظ.');if(j.ok)f.reset()})">
<small style="color:#6B6283">أنشئ كلمة مرور لتدخل بها دون انتظار رمز في المرة القادمة.</small>
<input name="pw" type="password" required minlength="8" autocomplete="new-password" placeholder="كلمة مرور جديدة" style="padding:11px;border:1px solid #E3DEF0;border-radius:12px;font:inherit">
<button class="btn gh" type="submit">احفظ</button><small class="m"></small></form></details>`;

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug.toLowerCase();
  const html = (b: string, status = 200) => new Response(b, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'x-frame-options': 'DENY', 'content-security-policy': "frame-ancestors 'none'", 'referrer-policy': 'same-origin' } });
  if (!SLUG_RE.test(slug)) return html('Not found', 404);
  const rpc = sbAnon();
  const { data: site } = await rpc.rpc('najm_site_account_site', { p_slug: slug });
  const s = (site || {}) as { enabled?: boolean; name?: string };
  const name = s.name || '';
  const back = `/s/${slug}`;
  if (!s.enabled) {
    return html(page(name || 'حسابي', `<div class="top"><div class="in"><a href="${back}">العودة إلى الموقع</a><h1>حسابي</h1></div></div><div class="wrap"><div class="card empty">حسابات العملاء غير مفعّلة في هذا الموقع.</div></div>`, slug, false), 404);
  }
  const SECRET = process.env.NAJM_CRON_SECRET || '';
  // back from Google: the short hand-off token becomes this site's session cookie, then the address is cleaned
  const gt = new URL(req.url).searchParams.get('gt');
  if (gt) {
    const h = readToken<{ s: string; i: number }>('g-hand', gt);
    const res = NextResponse.redirect(new URL(`/s/${slug}/account`, req.url), 302);
    if (h && h.s === slug && Number.isInteger(h.i)) { res.cookies.set(ACCT_COOKIE, signSession(slug, h.i), cookieOpts(slug, ACCT_DAYS * 86400)); await logAccount(req, slug, h.i, 'signin_google'); }
    return res;
  }
  const id = await sessionCustomer(req, slug);
  const me = id ? ((await rpc.rpc('najm_site_customer_get', { p_secret: SECRET, p_slug: slug, p_id: id })).data as Customer | null) : null;
  const head = `<div class="top"><div class="in"><a href="${back}">العودة إلى ${esc(name || 'الموقع')}</a><h1>طلباتي</h1><p>طلباتك وحجوزاتك في ${esc(name)} وحالة كل منها.</p></div></div>`;
  if (!me) {
    return html(page(`طلباتي · ${name}`, `${head}<div class="wrap"><div class="card empty"><p style="margin:0 0 14px">سجّل الدخول برقم هاتفك أو بريدك الإلكتروني لتتابع طلباتك وحجوزاتك.</p><button class="btn pri" type="button" onclick="window.najm&&najm.account&&najm.account.signIn().then(function(){location.reload()}).catch(function(){})">تسجيل الدخول</button></div><div class="by">مدعوم من نجم</div>${googleReady() ? googleBtn(slug) : ''}${pwLogin(slug)}</div>`, slug, true));
  }
  const { data: o } = await rpc.rpc('najm_site_customer_orders', { p_secret: SECRET, p_slug: slug, p_id: me.id });
  const sec = ((await rpc.rpc('najm_site_customer_security', { p_secret: SECRET, p_slug: slug, p_id: me.id })).data || null) as { password?: boolean; two_step?: boolean } | null;
  const { data: evs } = await rpc.rpc('najm_site_my_events', { p_secret: SECRET, p_slug: slug, p_id: me.id });
  const list = (o || { events: [], payments: [] }) as { events: Ev[]; payments: Pay[] };
  const rows: { at: string; html: string }[] = [];
  for (const e of list.events || []) {
    const done = e.status === 'done';
    rows.push({ at: e.created_at, html: `<div class="card it"><span class="k">${e.type === 'booking' ? 'حجز' : 'طلب'} <span class="tag">#${e.id}</span></span><span class="chip ${done ? 'c-done' : 'c-new'}">${done ? 'مكتمل' : e.type === 'booking' ? 'بانتظار التأكيد' : 'قيد التنفيذ'}</span>${summary(e) ? `<span class="s" dir="auto">${esc(summary(e))}</span>` : ''}<time>${esc(when(e.created_at))}</time>${e.total ? `<span class="t" dir="ltr">${fmt(e.total)} EGP</span>` : ''}</div>` });
  }
  for (const p of list.payments || []) {
    const items = (Array.isArray(p.items) ? p.items : []).map((i) => `${i.name}${Number(i.qty) > 1 ? ' × ' + i.qty : ''}`).slice(0, 4).join('، ');
    const st = p.status === 'paid' ? ['c-done', 'مدفوع'] : p.status === 'failed' ? ['c-fail', 'لم يكتمل الدفع'] : ['c-new', 'بانتظار الدفع'];
    rows.push({ at: p.created_at, html: `<div class="card it"><span class="k">دفع إلكتروني <span class="tag" dir="ltr">#${esc(p.ref.slice(2, 10).toUpperCase())}</span></span><span class="chip ${st[0]}">${st[1]}</span>${items ? `<span class="s" dir="auto">${esc(items)}</span>` : ''}<time>${esc(when(p.paid_at || p.created_at))}</time><span class="t" dir="ltr">${fmt(p.total)} ${esc(p.currency || 'EGP')}</span><a href="/s/${esc(slug)}/order/${esc(p.ref)}">عرض الإيصال</a></div>` });
  }
  rows.sort((a, b) => (a.at < b.at ? 1 : -1));
  const who = me.name || me.phone && '+' + me.phone || me.email || '';
  const body = `${head}<div class="wrap">
<div class="card me"><span class="av">${esc((me.name || '•').trim().charAt(0) || '•')}</span><div><b dir="auto">${esc(who)}</b><small dir="ltr">${esc(me.phone ? '+' + me.phone : me.email || '')}</small></div><button class="btn gh" type="button" onclick="window.najm&&najm.account&&najm.account.signOut().then(function(){location.reload()})">تسجيل الخروج</button></div>
${pwSet(slug)}${twoStep(slug, sec)}${sessions(slug, (evs || []) as AcctEv[])}
<h2>السجل</h2>
${rows.length ? rows.map((r) => r.html).join('') : `<div class="card empty">لا توجد طلبات أو حجوزات مرتبطة بحسابك بعد. اطلب أو احجز من الموقع باستخدام ${me.phone ? 'رقم الهاتف نفسه' : 'البريد نفسه'} وستظهر هنا.<br><a class="btn pri" style="margin-top:12px" href="${back}">تصفّح الموقع</a></div>`}
<div class="by">مدعوم من نجم</div></div>`;
  return html(page(`طلباتي · ${name}`, body, slug, true));
}
