import { sbServer } from '@/lib/supabase/server';
import { parseAuthRequest, redirectBack, signConsent, verifyConsent, newCode, sha256hex, SCOPE_READ, SCOPE_WRITE, type AuthRequest } from '@/lib/mcp/oauth';
import { mcpResource, NO_STORE } from '@/lib/mcp/http';

// The approval page of the Claude connector (OAuth authorization endpoint). The owner must be signed in to Najm
// (the middleware asks for the two-step code first where it is on). Approving issues a one-time code, kept only as a
// hash, and sends the browser back to Claude's own callback address; nothing else can be a return address.
export const dynamic = 'force-dynamic';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const page = (body: string, status = 200) => new Response(`<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>ربط Claude بنجم</title>
<style>body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;background:#0b1020;color:#e8ecf6;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:20px}
.c{max-width:460px;width:100%;background:#131a33;border:1px solid #243056;border-radius:18px;padding:28px}h1{font-size:22px;margin:0 0 6px}p,li{color:#b9c2dc;line-height:1.7;font-size:15px}ul{padding-inline-start:20px;margin:10px 0}
.who{background:#0e1530;border-radius:12px;padding:10px 14px;margin:14px 0;font-size:14px}.row{display:flex;gap:10px;margin-top:18px}button{flex:1;border:0;border-radius:12px;padding:13px;font-size:16px;font-weight:600;cursor:pointer}
.ok{background:#36d39a;color:#062418}.no{background:#243056;color:#e8ecf6}label{display:flex;gap:8px;align-items:flex-start;margin-top:12px;font-size:14px;color:#d6dcef}.en{direction:ltr;text-align:left;font-size:13px;color:#8b95b5;margin-top:14px}.err{color:#ff8a8a}</style></head><body><div class="c">${body}</div></body></html>`,
  { status, headers: { 'content-type': 'text/html; charset=utf-8', ...NO_STORE } });

function failPage(description: string) {
  return page(`<h1>تعذّر ربط Claude</h1><p class="err">${esc(description)}</p><p>احذف موصّل نجم من إعدادات Claude ثم أضفه من جديد.</p>`, 400);
}

async function signedIn() {
  const s = await sbServer();
  const { data } = await s.auth.getUser();
  return { s, user: data.user };
}

function approvalPage(r: AuthRequest, email: string, token: string, action: string) {
  const write = r.scopes.includes(SCOPE_WRITE);
  return page(`<h1>ربط ${esc(r.clientName)} بحسابك في نجم</h1>
<p>سيتمكّن ${esc(r.clientName)} من العمل على مشاريعك أنت فقط في نجم:</p>
<ul><li>قراءة مشاريعك ومواقعك وطلبات زوّارها ورسائلهم.</li>${write ? '<li>إنشاء مشاريع جديدة وطلب بناء المواقع وتعديلها، وتُخصم كلفتها من رصيد نجومك.</li><li>أي تعديل على موقع منشور يُحفظ مسودةً، ولا يتغيّر موقعك إلا حين تطلب اعتمادها.</li>' : ''}</ul>
<p>لا يستطيع حذف أي مشروع، ولا الدفع، ولا تغيير كلمة المرور أو إعدادات الحساب.</p>
<div class="who">الحساب: <b dir="ltr">${esc(email)}</b></div>
<form method="post" action="${esc(action)}">
<input type="hidden" name="consent" value="${esc(token)}">
${write ? '<label><input type="checkbox" name="write" value="1" checked> السماح بالبناء والتعديل (بدونه يقرأ فقط)</label>' : ''}
<div class="row"><button class="ok" name="decision" value="approve">اسمح بالربط</button><button class="no" name="decision" value="deny">إلغاء</button></div></form>
<p class="en">${esc(r.clientName)} will work only on your own Najm projects. You can end this connection any time from Account, Developers.</p>`);
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const parsed = parseAuthRequest(url.searchParams, mcpResource(req));
  if (!parsed.ok) {
    if (parsed.fatal) return failPage(parsed.description);
    return Response.redirect(redirectBack(parsed.redirectUri, { error: parsed.error, error_description: parsed.description, state: parsed.state }), 302);
  }
  const { user } = await signedIn();
  if (!user) return Response.redirect(new URL('/login?next=' + encodeURIComponent(url.pathname + url.search), url.origin).toString(), 302);
  const token = signConsent(user.id, parsed.req);
  if (!token) return failPage('الموصّل غير مهيّأ على الخادم بعد.');
  return approvalPage(parsed.req, user.email || '', token, url.pathname + url.search);
}

export async function POST(req: Request) {
  const url = new URL(req.url);
  const parsed = parseAuthRequest(url.searchParams, mcpResource(req));
  if (!parsed.ok) return parsed.fatal ? failPage(parsed.description) : Response.redirect(redirectBack(parsed.redirectUri, { error: parsed.error, state: parsed.state }), 303);
  const r = parsed.req;
  const { s, user } = await signedIn();
  if (!user) return Response.redirect(new URL('/login?next=' + encodeURIComponent(url.pathname + url.search), url.origin).toString(), 303);
  let form: FormData;
  try { form = await req.formData(); } catch { return failPage('طلب غير صالح.'); }
  if (!verifyConsent(form.get('consent'), user.id, r)) return failPage('انتهت صلاحية صفحة الموافقة. ابدأ الربط من Claude مرة أخرى.');
  if (form.get('decision') !== 'approve') return Response.redirect(redirectBack(r.redirectUri, { error: 'access_denied', error_description: 'The owner declined', state: r.state }), 303);
  const scopes = r.scopes.includes(SCOPE_WRITE) && form.get('write') === '1' ? [SCOPE_READ, SCOPE_WRITE] : [SCOPE_READ];
  const code = newCode();
  const { error } = await s.rpc('najm_mcp_code_issue', {
    p_code_hash: sha256hex(code), p_client_hash: sha256hex(r.clientId), p_client_name: r.clientName, p_redirect: r.redirectUri,
    p_challenge: r.challenge, p_scopes: scopes, p_resource: r.resource,
  });
  if (error) {
    console.error('najm mcp code', error.message);
    return failPage(/MFA/.test(error.message) ? 'أكمل خطوة التحقق الثانية في نجم أولاً.' : /SUSPENDED/.test(error.message) ? 'هذا الحساب موقوف.' : 'تعذّر إتمام الربط الآن. حاول مرة أخرى.');
  }
  return Response.redirect(redirectBack(r.redirectUri, { code, state: r.state }), 303);
}
