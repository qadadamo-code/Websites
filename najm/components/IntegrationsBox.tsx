'use client';
import { useCallback, useEffect, useState } from 'react';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';

type Hook = { id: number; url: string; last_status: number | null; last_error: string | null; last_at: string | null };
type Booking = { enabled?: boolean; slot?: number; capacity?: number; days?: Record<string, [string, string] | null> };
type Integ = { hook_secret: string; ics_token: string; report_email: boolean; booking: Booking; hooks: Hook[] };
type Day = { on: boolean; from: string; to: string };

const DAYS: [string, string][] = [['الأحد', 'Sunday'], ['الاثنين', 'Monday'], ['الثلاثاء', 'Tuesday'], ['الأربعاء', 'Wednesday'], ['الخميس', 'Thursday'], ['الجمعة', 'Friday'], ['السبت', 'Saturday']];
const SLOTS = [15, 20, 30, 45, 60, 90, 120];
const daysFrom = (b: Booking): Day[] => DAYS.map((_, i) => { const v = b.days?.[String(i)]; return Array.isArray(v) ? { on: true, from: v[0], to: v[1] } : { on: false, from: '10:00', to: '22:00' }; });
const when = (iso: string) => { const d = new Date(iso); return d.toLocaleDateString('en-GB') + ' ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); };

/** Hub tab "Integrations": webhooks, the private bookings calendar, the assistant's booking hours and report emails. */
export function IntegrationsBox({ projectId }: { projectId: string }) {
  const { t } = useUI();
  const [d, setD] = useState<Integ | null>(null);
  const [miss, setMiss] = useState(false);
  const [url, setUrl] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string; where: string } | null>(null);
  const [busy, setBusy] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [copied, setCopied] = useState('');
  const [days, setDays] = useState<Day[]>(daysFrom({}));
  const [slot, setSlot] = useState(30);
  const [cap, setCap] = useState(1);
  const [bOn, setBOn] = useState(true);
  const [origin, setOrigin] = useState('');

  const apply = useCallback((x: Integ) => {
    setD(x); setDays(daysFrom(x.booking || {})); setSlot(Number(x.booking?.slot) || 30); setCap(Number(x.booking?.capacity) || 1); setBOn(x.booking?.enabled !== false);
  }, []);
  const load = useCallback(async () => {
    const { data, error } = await sb().rpc('najm_integrations_get', { p_project: projectId });
    if (error) { setMiss(true); return; }
    apply(data as Integ);
  }, [projectId, apply]);
  useEffect(() => { load(); setOrigin(window.location.origin); }, [load]);

  const say = (where: string, ok: boolean, text: string) => setMsg({ where, ok, text });
  async function copy(key: string, v: string) { try { await navigator.clipboard.writeText(v); setCopied(key); setTimeout(() => setCopied(''), 1800); } catch { /* clipboard blocked */ } }

  async function addHook() {
    const u = url.trim(); if (!u || busy) return;
    if (!/^https:\/\/[^\s/?#@]+\.[^\s/?#@]+/.test(u)) { say('hooks', false, t('اكتب رابطاً كاملاً يبدأ بـ https://', 'Enter a full link starting with https://')); return; }
    setBusy('add'); setMsg(null);
    const { data, error } = await sb().rpc('najm_hook_add', { p_project: projectId, p_url: u });
    setBusy('');
    if (error) { say('hooks', false, error.message.includes('LIMIT') ? t('الحد الأقصى خمسة روابط لكل مشروع.', 'Up to five links per project.') : t('تعذّر حفظ الرابط. تأكد أنه يبدأ بـ https://', 'Could not save the link. Make sure it starts with https://')); return; }
    apply(data as Integ); setUrl(''); say('hooks', true, t('أُضيف الرابط. أرسل تجربة للتأكد من وصول البيانات.', 'Link added. Send a test to check it receives data.'));
  }
  async function removeHook(id: number) {
    const { data, error } = await sb().rpc('najm_hook_remove', { p_project: projectId, p_id: id });
    if (!error) apply(data as Integ);
  }
  async function testHook(id: number) {
    setBusy('test' + id); setMsg(null);
    const r = await fetch('/api/hooks/test', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ projectId, hookId: id }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy('');
    const res = (j.results || [])[0] as { status: number; error: string | null } | undefined;
    if (!res) say('hooks', false, t('تعذّر إرسال التجربة الآن. حاول بعد قليل.', 'Could not send the test now. Try again shortly.'));
    else if (!res.error) say('hooks', true, t(`وصلت التجربة بنجاح (${res.status}).`, `Test delivered (${res.status}).`));
    else say('hooks', false, t(`لم تصل التجربة: ${errText(res.error)}`, `Test not delivered: ${res.error}`));
    load();
  }
  async function rotate(what: 'secret' | 'ics') {
    if (!confirm(what === 'secret' ? t('سيتوقف التوقيع القديم فوراً، وعليك تحديث المفتاح في أداة الربط. هل تريد المتابعة؟', 'The old secret stops working at once; update it in your tool. Continue?') : t('سيتوقف الرابط القديم فوراً، وعليك إضافة الرابط الجديد في التقويم. هل تريد المتابعة؟', 'The old link stops working at once; add the new one to your calendar. Continue?'))) return;
    const { data, error } = await sb().rpc('najm_integrations_rotate', { p_project: projectId, p_what: what });
    if (!error) { apply(data as Integ); say(what === 'secret' ? 'hooks' : 'ics', true, what === 'secret' ? t('أُنشئ مفتاح توقيع جديد.', 'New signing secret created.') : t('أُنشئ رابط تقويم جديد، والقديم لم يعد يعمل.', 'New calendar link created; the old one no longer works.')); }
  }
  async function saveBooking() {
    for (const x of days) if (x.on && (!/^\d{2}:\d{2}$/.test(x.from) || !/^\d{2}:\d{2}$/.test(x.to))) { say('book', false, t('اكتب وقت البداية والنهاية لكل يوم مفتوح.', 'Set a start and end time for each open day.')); return; }
    setBusy('book'); setMsg(null);
    const booking: Booking = { enabled: bOn, slot, capacity: Math.min(20, Math.max(1, cap || 1)), days: Object.fromEntries(days.map((x, i) => [String(i), x.on ? [x.from, x.to] as [string, string] : null])) };
    const { data, error } = await sb().rpc('najm_integrations_save', { p_project: projectId, p_report_email: null, p_booking: booking });
    setBusy('');
    if (error) { say('book', false, t('تعذّر الحفظ. حاول مرة أخرى.', 'Could not save. Try again.')); return; }
    apply(data as Integ); say('book', true, t('حُفظت مواعيد الحجز. يستخدمها مساعد موقعك من الآن.', 'Booking hours saved. Your site assistant uses them from now on.'));
  }
  async function setReportEmail(v: boolean) {
    const { data, error } = await sb().rpc('najm_integrations_save', { p_project: projectId, p_report_email: v, p_booking: null });
    if (!error) apply(data as Integ);
  }
  function errText(e: string) {
    if (e === 'TIMEOUT') return t('لم يرد الرابط خلال 5 ثوانٍ', 'no answer within 5 seconds');
    if (e === 'BLOCKED_ADDRESS') return t('العنوان داخلي أو غير مسموح', 'internal or blocked address');
    if (e === 'HTTPS_ONLY') return t('يجب أن يبدأ الرابط بـ https://', 'the link must start with https://');
    if (e === 'REDIRECT_NOT_FOLLOWED') return t('الرابط يحوّل إلى عنوان آخر، استخدم العنوان النهائي', 'the link redirects; use the final address');
    if (e === 'NETWORK') return t('تعذّر الاتصال بالرابط', 'could not connect');
    return t('ردّ الرابط بالرمز ', 'the link answered ') + e.replace('HTTP_', '');
  }

  if (miss) return <div className="card"><p className="muted">{t('الربط مع الأدوات الأخرى قيد التفعيل على المنصة. جرّب بعد قليل.', 'Integrations are being switched on for the platform. Try again shortly.')}</p></div>;
  if (!d) return <div className="card"><p className="muted">…</p></div>;

  const ics = `${origin}/api/ics/${d.ics_token}.ics`;
  const webcal = ics.replace(/^https?:/, 'webcal:');
  const Msg = ({ where }: { where: string }) => (msg && msg.where === where ? <div className={msg.ok ? 'ok' : 'err'}>{msg.text}</div> : null);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h3 style={{ margin: 0 }}>{t('ربط الطلبات بأدواتك', 'Send orders to your tools')}</h3>
        <p className="muted" style={{ margin: 0 }}>{t('أضف رابط Webhook من Zapier أو Make أو n8n أو Google Sheets أو شركة الشحن أو برنامج الفواتير. يُرسل نجم إليه فوراً كل طلب وحجز وتقييم ورسالة جديدة، وكل دفعة إلكترونية مؤكدة.', 'Add a webhook link from Zapier, Make, n8n, Google Sheets, your shipping company or invoicing tool. Najm sends every new order, booking, review, message and confirmed online payment to it instantly.')}</p>
        <form style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }} onSubmit={(e) => { e.preventDefault(); addHook(); }}>
          <input className="input" dir="ltr" style={{ flex: 1, minWidth: 220 }} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://hooks.zapier.com/hooks/catch/..." autoCapitalize="off" autoCorrect="off" spellCheck={false} />
          <button className="btn btn-mint" disabled={busy === 'add' || !url.trim()}>{busy === 'add' ? t('جارٍ الإضافة…', 'Adding…') : t('أضف الرابط', 'Add link')}</button>
        </form>
        <Msg where="hooks" />
        {d.hooks.length > 0 ? (
          <div style={{ overflowX: 'auto' }}><table className="table"><thead><tr><th>{t('الرابط', 'Link')}</th><th>{t('آخر إرسال', 'Last delivery')}</th><th /></tr></thead>
            <tbody>{d.hooks.map((h) => (
              <tr key={h.id}>
                <td dir="ltr" style={{ maxWidth: 320, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 13 }} title={h.url}>{h.url}</td>
                <td style={{ fontSize: 13, whiteSpace: 'nowrap' }}>{!h.last_at ? <span className="muted">{t('لم يُرسل بعد', 'Not sent yet')}</span>
                  : !h.last_error ? <span className="ok">{t('نجح', 'Delivered')} · {when(h.last_at)}</span>
                  : <span className="err" title={h.last_error}>{t('فشل', 'Failed')}: {errText(h.last_error)} · {when(h.last_at)}</span>}</td>
                <td><div style={{ display: 'flex', gap: 6 }}>
                  <button className="btn btn-ghost sm" disabled={busy === 'test' + h.id} onClick={() => testHook(h.id)}>{busy === 'test' + h.id ? t('جارٍ الإرسال…', 'Sending…') : t('أرسل تجربة', 'Send test')}</button>
                  <button className="btn btn-ghost sm" onClick={() => removeHook(h.id)}>{t('حذف', 'Remove')}</button>
                </div></td>
              </tr>))}</tbody></table></div>
        ) : <p className="muted" style={{ margin: 0 }}>{t('لا توجد روابط بعد.', 'No links yet.')}</p>}
        <div style={{ background: 'var(--card-2)', borderRadius: 14, padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <b style={{ fontSize: 14 }}>{t('مفتاح التوقيع', 'Signing secret')}</b>
          <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>{t('كل إرسال يحمل الترويسة X-Najm-Signature وقيمتها sha256= ثم توقيع HMAC-SHA256 لمحتوى الطلب بهذا المفتاح، لتتأكد أداتك أن البيانات من نجم. المحتوى JSON بالحقول event وproject وdata وtotal وcreated_at.', 'Every delivery carries the X-Najm-Signature header: sha256= followed by the HMAC-SHA256 of the raw body with this secret, so your tool can check it came from Najm. The body is JSON with event, project, data, total and created_at.')}</p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <code dir="ltr" style={{ flex: 1, minWidth: 200, fontSize: 13, wordBreak: 'break-all' }}>{showSecret ? d.hook_secret : '•'.repeat(24)}</code>
            <button className="btn btn-ghost sm" onClick={() => setShowSecret((v) => !v)}>{showSecret ? t('إخفاء', 'Hide') : t('إظهار', 'Show')}</button>
            <button className="btn btn-ghost sm" onClick={() => copy('secret', d.hook_secret)}>{copied === 'secret' ? t('نُسخ', 'Copied') : t('نسخ', 'Copy')}</button>
            <button className="btn btn-ghost sm" onClick={() => rotate('secret')}>{t('مفتاح جديد', 'New secret')}</button>
          </div>
        </div>
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h3 style={{ margin: 0 }}>{t('الحجوزات في تقويمك', 'Bookings in your calendar')}</h3>
        <p className="muted" style={{ margin: 0 }}>{t('رابط خاص يعرض حجوزات موقعك في تقويم Google أو Apple أو Outlook، ويتحدّث تلقائياً. لا تشاركه مع أحد، ويمكنك استبداله في أي وقت.', 'A private link that shows your site bookings in Google, Apple or Outlook calendar and updates by itself. Keep it private; you can replace it anytime.')}</p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <input className="input" dir="ltr" readOnly value={ics} style={{ flex: 1, minWidth: 220, fontSize: 13 }} onFocus={(e) => e.target.select()} />
          <button className="btn btn-mint sm" onClick={() => copy('ics', ics)}>{copied === 'ics' ? t('نُسخ', 'Copied') : t('نسخ الرابط', 'Copy link')}</button>
          <a className="btn btn-ghost sm" href={webcal}>{t('افتح في تقويم Apple', 'Open in Apple Calendar')}</a>
        </div>
        <ul className="muted" style={{ margin: 0, paddingInlineStart: 20, fontSize: 14, lineHeight: 1.9 }}>
          <li>{t('تقويم Google: افتحه من الحاسوب، واضغط علامة + بجانب «تقويمات أخرى»، ثم «من عنوان URL»، والصق الرابط.', 'Google Calendar: on a computer, click + next to "Other calendars", choose "From URL" and paste the link.')}</li>
          <li>{t('تقويم Apple على iPhone: الإعدادات، ثم التقويم، ثم الحسابات، ثم إضافة حساب، ثم «آخر»، ثم «إضافة تقويم مشترك»، والصق الرابط.', 'Apple Calendar on iPhone: Settings, Calendar, Accounts, Add Account, Other, Add Subscribed Calendar, then paste the link.')}</li>
          <li>{t('Outlook: إضافة تقويم، ثم «الاشتراك من الويب»، والصق الرابط.', 'Outlook: Add calendar, Subscribe from web, then paste the link.')}</li>
        </ul>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <button className="btn btn-ghost sm" onClick={() => rotate('ics')}>{t('استبدل الرابط', 'Replace link')}</button>
          <small className="muted">{t('يتحدّث تقويم Google كل بضع ساعات، وتقويم Apple كل ساعة تقريباً.', 'Google refreshes every few hours, Apple about every hour.')}</small>
        </div>
        <Msg where="ics" />
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h3 style={{ margin: 0 }}>{t('الحجز عبر مساعد الموقع', 'Booking through the site assistant')}</h3>
        <p className="muted" style={{ margin: 0 }}>{t('حدّد مواعيد استقبال الحجوزات، فيعرض مساعد موقعك على الزوار الأوقات المتاحة فقط ويسجّل الحجز بعد أخذ الاسم والرقم والخدمة. يظهر الحجز في الطلبات ويصلك تنبيه به. إن لم تحدّد مواعيد، يأخذ المساعد الموعد المفضل للزائر كطلب تؤكده أنت.', 'Set when you take appointments. Your site assistant then offers visitors only the free times and books after taking the name, number and service. Bookings show in Orders and you get an alert. Without hours, the assistant takes the preferred time as a request for you to confirm.')}</p>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14 }}><input type="checkbox" checked={bOn} onChange={(e) => setBOn(e.target.checked)} /> {t('اسمح للمساعد بتسجيل الحجوزات', 'Let the assistant take bookings')}</label>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {days.map((x, i) => (
            <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <label style={{ display: 'flex', gap: 8, alignItems: 'center', minWidth: 120, fontSize: 14 }}><input type="checkbox" checked={x.on} onChange={(e) => setDays(days.map((y, j) => (j === i ? { ...y, on: e.target.checked } : y)))} /> {t(DAYS[i][0], DAYS[i][1])}</label>
              {x.on ? (<>
                <span className="muted" style={{ fontSize: 13 }}>{t('من', 'From')}</span>
                <input className="input" type="time" dir="ltr" style={{ height: 40, width: 130 }} value={x.from} onChange={(e) => setDays(days.map((y, j) => (j === i ? { ...y, from: e.target.value } : y)))} />
                <span className="muted" style={{ fontSize: 13 }}>{t('إلى', 'To')}</span>
                <input className="input" type="time" dir="ltr" style={{ height: 40, width: 130 }} value={x.to} onChange={(e) => setDays(days.map((y, j) => (j === i ? { ...y, to: e.target.value } : y)))} />
              </>) : <span className="muted" style={{ fontSize: 13 }}>{t('مغلق', 'Closed')}</span>}
            </div>))}
        </div>
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
          <label className="field">{t('مدة الموعد', 'Appointment length')}
            <select className="input" style={{ height: 42 }} value={slot} onChange={(e) => setSlot(Number(e.target.value))}>{SLOTS.map((s) => <option key={s} value={s}>{s} {t('دقيقة', 'min')}</option>)}</select></label>
          <label className="field">{t('عدد الحجوزات في الموعد الواحد', 'Bookings per time slot')}
            <input className="input" type="number" min={1} max={20} style={{ height: 42, width: 120 }} value={cap} onChange={(e) => setCap(Number(e.target.value))} /></label>
        </div>
        <small className="muted">{t('تنتهي آخر جلسة قبل وقت الإغلاق. إذا كان الإغلاق بعد منتصف الليل فاكتب 00:00.', 'The last appointment ends by closing time. For midnight, enter 00:00.')}</small>
        <div><button className="btn btn-mint" disabled={busy === 'book'} onClick={saveBooking}>{busy === 'book' ? t('جارٍ الحفظ…', 'Saving…') : t('حفظ مواعيد الحجز', 'Save booking hours')}</button></div>
        <Msg where="book" />
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h3 style={{ margin: 0 }}>{t('التقارير على بريدك', 'Reports by email')}</h3>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14 }}><input type="checkbox" checked={d.report_email} onChange={(e) => setReportEmail(e.target.checked)} /> {t('أرسل تقرير الليلة وتقرير الأسبوع إلى بريد حسابي أيضاً', 'Also email the nightly and weekly reports to my account email')}</label>
        <small className="muted">{t('يصل التقرير إلى بريدك ما دام التقرير التلقائي مفعّلاً في تبويب التقارير.', 'Reports arrive by email while automatic reports are on in the Reports tab.')}</small>
      </div>
    </div>
  );
}
