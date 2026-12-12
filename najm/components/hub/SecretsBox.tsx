'use client';
import { useEffect, useState } from 'react';
import { KeyRound, Trash2, Pencil } from 'lucide-react';
import { useUI } from '@/components/providers';
import './hub.css';

type Sec = { name: string; hint: string; base_url: string; auth: 'bearer' | 'header' | 'query'; param: string; methods: string[]; site_calls: boolean; calls: number; last_used: string | null; updated_at: string };
const BLANK = { name: '', value: '', base_url: 'https://', auth: 'bearer' as Sec['auth'], param: '', methods: ['GET'], site_calls: false };
const ALL = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

/** API keys for outside services, kept encrypted under a name. The site uses them through najm.call; the value is never shown again. */
export function SecretsBox({ projectId }: { projectId: string }) {
  const { t } = useUI();
  const [list, setList] = useState<Sec[] | null>(null); const [off, setOff] = useState(false);
  const [f, setF] = useState(BLANK); const [editing, setEditing] = useState(''); const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(''); const [msg, setMsg] = useState(''); const [err, setErr] = useState('');
  async function load() {
    const r = await fetch('/api/secrets?project=' + projectId, { cache: 'no-store' });
    if (r.status === 503) { setOff(true); return; }
    if (r.ok) setList(((await r.json()).secrets as Sec[]) || []);
  }
  useEffect(() => { load(); }, [projectId]); // eslint-disable-line
  const E: Record<string, [string, string]> = {
    BAD_NAME: ['الاسم بالإنجليزية الكبيرة والأرقام والشرطة السفلية، ويبدأ بحرف، مثل WEATHER_KEY.', 'Use capital letters, digits and _, starting with a letter, like WEATHER_KEY.'],
    BAD_URL: ['العنوان يجب أن يبدأ بـ https:// ويشير إلى خدمة عامة على الإنترنت.', 'The address must start with https:// and point to a public service.'],
    BAD_PARAM: ['اكتب اسم الترويسة أو المعامل بالإنجليزية، مثل x-api-key أو apikey.', 'Enter the header or parameter name, like x-api-key or apikey.'],
    BAD_VALUE: ['المفتاح قصير جداً أو فيه سطر جديد.', 'The key is too short or has a line break.'],
    LIMIT: ['وصلت إلى 20 مفتاحاً في هذا المشروع. احذف واحداً أولاً.', 'You reached 20 keys in this project. Remove one first.'],
    RATE: ['محاولات كثيرة. انتظر عشر دقائق.', 'Too many tries. Wait ten minutes.'],
    EDITORS_ONLY: ['صلاحيتك في هذا المشروع لا تسمح بإدارة المفاتيح.', 'Your role on this project cannot manage keys.'],
  };
  const say = (code: string) => setErr(E[code] ? t(E[code][0], E[code][1]) : t('تعذّر الحفظ. حاول مرة أخرى.', 'Could not save. Try again.'));
  async function call(body: Record<string, unknown>) {
    const r = await fetch('/api/secrets', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ project: projectId, ...body }) }).catch(() => null);
    return { r, j: r ? await r.json().catch(() => ({})) : {} };
  }
  async function save() {
    setBusy('save'); setMsg(''); setErr('');
    const { r, j } = await call({ action: 'save', ...f, value: f.value || undefined });
    setBusy('');
    if (!r || !r.ok) return say(j?.error || '');
    setMsg(t('حُفظ المفتاح. لن يظهر بعد الآن لأحد.', 'Key saved. It will not be shown again.')); setF(BLANK); setEditing(''); setOpen(false); load();
  }
  async function remove(name: string) {
    if (!confirm(t(`حذف المفتاح ${name}؟ ستتوقف أي صفحة تستخدمه.`, `Remove ${name}? Any page that uses it will stop working.`))) return;
    setBusy('rm' + name); await call({ action: 'remove', name }); setBusy(''); load();
  }
  async function test(name: string) {
    setBusy('t' + name); setMsg(''); setErr('');
    const { j } = await call({ action: 'test', name, path: '' });
    setBusy('');
    if (j?.ok) setMsg(t(`ردّت الخدمة بنجاح (${j.status}).`, `The service answered OK (${j.status}).`));
    else setErr(j?.status ? t(`ردّت الخدمة بالرمز ${j.status}. قد يعني أن المفتاح خطأ، أو أن العنوان الأساسي يحتاج مساراً.`, `The service answered ${j.status}. The key may be wrong, or the base address may need a path.`) : t('تعذّر الوصول إلى الخدمة.', 'Could not reach the service.'));
  }
  function edit(x: Sec) { setF({ name: x.name, value: '', base_url: x.base_url, auth: x.auth, param: x.param, methods: x.methods, site_calls: x.site_calls }); setEditing(x.name); setOpen(true); setMsg(''); setErr(''); }
  if (off) return null;
  const writes = f.methods.some((m) => m !== 'GET');
  return (
    <div className="card db cn sx">
      <h3><KeyRound size={16} /> {t('مفاتيح الخدمات (الأسرار)', 'Service keys (secrets)')}</h3>
      <p className="muted">{t('احفظ مفاتيح API لخدمات خارجية (الطقس، الخرائط، الذكاء الاصطناعي، أنظمتك الخاصة). يُحفظ المفتاح مشفّراً ولا يظهر في كود الصفحة أبداً: يستدعي الموقع الخدمة عبر najm.call، ويضيف نجم المفتاح على الخادم، وإلى العنوان الذي تحدده فقط.', 'Keep API keys for outside services (weather, maps, AI, your own systems). The key is stored encrypted and never appears in the page code: the site calls the service with najm.call, and Najm adds the key on its server, only for the address you set.')}</p>
      {msg && <div className="ok">{msg}</div>}{err && <div className="err">{err}</div>}
      {list && list.length > 0 && (
        <div className="sx-list">{list.map((x) => (
          <div key={x.name} className="sx-it">
            <div className="sx-h"><b dir="ltr">{x.name}</b><span className="muted" dir="ltr">…{x.hint || '••••'}</span>{x.site_calls ? <span className="cn-on">{t('مفتوح للموقع', 'Site can use')}</span> : <span className="muted sm">{t('مغلق عن الموقع', 'Not for the site')}</span>}</div>
            <small className="muted" dir="ltr">{x.base_url} · {x.methods.join('/')} · {x.auth === 'bearer' ? 'Authorization: Bearer' : x.auth === 'header' ? 'header ' + x.param : '?' + x.param + '='}</small>
            <small className="muted">{t(`استُخدم ${x.calls} مرة`, `Used ${x.calls} times`)}{x.last_used ? ' · ' + new Date(x.last_used).toLocaleString() : ''}</small>
            {x.site_calls && <code className="sx-code" dir="ltr">{`najm.call('${x.name}', { path: '/…', method: '${x.methods[0]}' })`}</code>}
            <div className="cn-act">
              <button className="btn btn-ghost sm" disabled={!!busy} onClick={() => test(x.name)}>{busy === 't' + x.name ? t('جارٍ الاختبار…', 'Testing…') : t('اختبر', 'Test')}</button>
              <button className="btn btn-ghost sm" disabled={!!busy} onClick={() => edit(x)}><Pencil size={13} />{t('عدّل', 'Edit')}</button>
              <button className="btn btn-ghost sm" disabled={!!busy} onClick={() => remove(x.name)}><Trash2 size={13} />{t('احذف', 'Remove')}</button>
            </div>
          </div>))}</div>)}
      {list && list.length === 0 && !open && <p className="muted sm">{t('لا توجد مفاتيح محفوظة بعد.', 'No keys saved yet.')}</p>}
      {!open ? <button className="btn btn-primary sm" onClick={() => { setF(BLANK); setEditing(''); setOpen(true); }}>{t('أضف مفتاحاً', 'Add a key')}</button> : (
        <div className="sx-form">
          <label>{t('الاسم', 'Name')}<input className="input" dir="ltr" placeholder="WEATHER_KEY" value={f.name} disabled={!!editing} onChange={(e) => setF({ ...f, name: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '') })} /></label>
          <label>{editing ? t('المفتاح (اتركه فارغاً للإبقاء على المحفوظ)', 'Key (leave empty to keep the saved one)') : t('المفتاح', 'Key')}<input className="input" dir="ltr" type="password" autoComplete="off" value={f.value} onChange={(e) => setF({ ...f, value: e.target.value })} /></label>
          <label>{t('العنوان الأساسي للخدمة', 'Service base address')}<input className="input" dir="ltr" placeholder="https://api.example.com/v1" value={f.base_url} onChange={(e) => setF({ ...f, base_url: e.target.value.trim() })} /></label>
          <label>{t('طريقة إرسال المفتاح', 'How the key is sent')}
            <select className="input" value={f.auth} onChange={(e) => setF({ ...f, auth: e.target.value as Sec['auth'] })}>
              <option value="bearer">Authorization: Bearer …</option>
              <option value="header">{t('ترويسة باسم محدد', 'A named header')}</option>
              <option value="query">{t('معامل في الرابط', 'A query parameter')}</option>
            </select></label>
          {f.auth !== 'bearer' && <label>{f.auth === 'header' ? t('اسم الترويسة', 'Header name') : t('اسم المعامل', 'Parameter name')}<input className="input" dir="ltr" placeholder={f.auth === 'header' ? 'x-api-key' : 'apikey'} value={f.param} onChange={(e) => setF({ ...f, param: e.target.value.trim() })} /></label>}
          <div className="sx-m"><span>{t('الطرق المسموحة', 'Allowed methods')}</span>{ALL.map((m) => (
            <label key={m} className="sx-chk"><input type="checkbox" checked={f.methods.includes(m)} onChange={(e) => setF({ ...f, methods: e.target.checked ? [...f.methods, m] : f.methods.filter((x) => x !== m) })} /><span dir="ltr">{m}</span></label>))}</div>
          <label className="sx-chk"><input type="checkbox" checked={f.site_calls} onChange={(e) => setF({ ...f, site_calls: e.target.checked })} />{t('اسمح لصفحات الموقع المنشور باستخدامه عبر najm.call', 'Let the published site use it through najm.call')}</label>
          {f.site_calls && <p className={writes ? 'err' : 'muted sm'}>{writes ? t('تنبيه: أي زائر لموقعك يستطيع تشغيل هذه الطلبات، ومنها طلبات تغيّر بيانات أو تُنشئها. اسمح بغير GET فقط إن كانت الخدمة تتحمّل ذلك.', 'Careful: any visitor of your site can trigger these requests, including ones that create or change data. Allow more than GET only if the service can take that.') : t('أي زائر لموقعك يستطيع تشغيل طلبات القراءة هذه، ضمن حدود لعدد الطلبات. لا يرى المفتاح نفسه.', 'Any visitor can trigger these read requests, within request limits. They never see the key itself.')}</p>}
          <div className="cn-act">
            <button className="btn btn-primary sm" disabled={busy === 'save' || !f.name || (!editing && !f.value) || !f.base_url} onClick={save}>{busy === 'save' ? t('جارٍ الحفظ…', 'Saving…') : t('احفظ', 'Save')}</button>
            <button className="btn btn-ghost sm" onClick={() => { setOpen(false); setEditing(''); setF(BLANK); }}>{t('إلغاء', 'Cancel')}</button>
          </div>
        </div>)}
    </div>
  );
}
