'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Header } from '@/components/Header';
import { Star } from '@/components/Logo';
import { useUI } from '@/components/providers';
import { VoiceButton } from '@/components/VoiceButton';
import { sb } from '@/lib/supabase/client';

type Ev = { id: number; type: string; data: Record<string, unknown>; total: number | null; status: string; created_at: string };
type Proj = { id: string; name: string; slug: string | null; published: boolean; kind: string; memory: Record<string, unknown>; report_enabled: boolean; system_pin_hash?: string | null };
type Rep = { id: number; period: string; body: string; created_at: string };
type Item = { title: string; caption: string; hashtags: string[]; image: string; format: string };
type Tab = 'orders' | 'ask' | 'content' | 'memory' | 'reports' | 'team' | 'wa';
type Wa = { phone: string | null; verified: boolean; addon_until: string | null; msgs_left: number; designs_left: number; alerts: boolean };
type Msg = { role: 'user' | 'assistant'; content: string };

const TYPE_AR: Record<string, string> = { order: 'طلب', booking: 'حجز', review: 'تقييم', contact: 'رسالة', whatsapp: 'واتساب', visit: 'زيارة' };
const MEM_FIELDS: [string, string, string, string][] = [
  ['prices', 'الأسعار والأصناف', 'Prices & items', 'مثلاً: كنافة 120، بسبوسة 85، علبة رمضان 350'],
  ['delivery', 'سياسة التوصيل', 'Delivery policy', 'مثلاً: توصيل داخل طنطا 30 جنيه، مجاناً فوق 500'],
  ['hours', 'ساعات العمل', 'Opening hours', 'مثلاً: يومياً 10 الصبح لـ 12 بالليل، الجمعة من 2'],
  ['address', 'العنوان والفروع', 'Address & branches', 'مثلاً: طنطا، شارع البحر بجانب...'],
  ['tone', 'أسلوب الرد مع الزباين', 'Reply tone', 'مثلاً: ودود ومصري، بنقول «يا فندم»'],
  ['payment', 'طرق الدفع', 'Payment methods', 'مثلاً: كاش عند الاستلام، انستاباي'],
  ['extra', 'معلومات إضافية', 'Anything else', 'عروض، أسئلة متكررة، مواعيد الحجز...'],
];

function fmt(d: string) { const x = new Date(d); return x.toLocaleDateString('en-GB') + ' ' + x.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); }
function phoneOf(d: Record<string, unknown>) { const v = (d.phone || d.mobile || d.tel || '') as string; const m = String(v || d.message || '').match(/01[0-9]{9}/); return m ? '2' + m[0] : ''; }

async function streamTo(url: string, body: unknown, onChunk: (s: string) => void) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok || !r.body) throw new Error('fail');
  const rd = r.body.getReader(); const dec = new TextDecoder(); let acc = '';
  while (true) { const { done, value } = await rd.read(); if (done) break; acc += dec.decode(value, { stream: true }); onChunk(acc); }
  return acc;
}

export default function BusinessHub() {
  const { t } = useUI();
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [p, setP] = useState<Proj | null>(null);
  const [phone, setPhone] = useState('');
  const [tab, setTab] = useState<Tab>('orders');
  const [wa, setWa] = useState<Wa | null>(null);
  const [waPhone, setWaPhone] = useState('');
  const [waCode, setWaCode] = useState('');
  const NAJM_WA = process.env.NEXT_PUBLIC_NAJM_WA || '';
  const loadWa = useCallback(async () => {
    const { data } = await sb().from('najm_wa').select('phone,verified,addon_until,msgs_left,designs_left,alerts').maybeSingle();
    setWa((data as Wa) || null); if (data?.phone) setWaPhone('0' + String(data.phone).replace(/^20/, ''));
  }, []);
  useEffect(() => { if (tab === 'wa') loadWa(); }, [tab, loadWa]);
  async function waLink() {
    setErr(''); setWaCode('');
    const { data, error } = await sb().rpc('najm_wa_start', { p_phone: waPhone, p_project: id });
    if (error) { setErr(error.message.includes('phone used') ? t('الرقم مربوط بحساب تاني.', 'This number is linked to another account.') : t('اكتب رقم واتساب صحيح، مثلاً 01012345678', 'Enter a valid WhatsApp number')); return; }
    setWaCode(String(data)); loadWa();
  }
  async function waAlerts(v: boolean) { await sb().from('najm_wa').update({ alerts: v }).neq('user_id', '00000000-0000-0000-0000-000000000000'); loadWa(); }
  const [events, setEvents] = useState<Ev[]>([]);
  const [filter, setFilter] = useState('all');
  const [reports, setReports] = useState<Rep[]>([]);
  const [mem, setMem] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState('');
  const [pin, setPin] = useState('');
  const [chat, setChat] = useState<Msg[]>([]);
  const [chatMode, setChatMode] = useState<'ask' | 'reviews'>('ask');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [cKind, setCKind] = useState('post');
  const [cLang, setCLang] = useState('ar');
  const [cTopic, setCTopic] = useState('');
  const [items, setItems] = useState<Item[]>([]);
  const [err, setErr] = useState('');
  const end = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const s = sb();
    const { data: u } = await s.auth.getUser();
    if (!u.user) { router.replace('/login?next=/p/' + id); return; }
    const [{ data: proj }, { data: ev }, { data: rep }, { data: prof }] = await Promise.all([
      s.from('najm_projects').select('id,name,slug,published,kind,memory,report_enabled,system_pin_hash').eq('id', id).single(),
      s.from('najm_events').select('id,type,data,total,status,created_at').eq('project_id', id).order('id', { ascending: false }).limit(500),
      s.from('najm_reports').select('id,period,body,created_at').eq('project_id', id).order('id', { ascending: false }).limit(30),
      s.from('najm_profiles').select('phone').eq('id', u.user.id).single(),
    ]);
    if (!proj) { router.replace('/dashboard'); return; }
    setP(proj); setEvents(ev || []); setReports(rep || []); setPhone(prof?.phone || '');
    const m: Record<string, string> = {}; Object.entries(proj.memory || {}).forEach(([k, v]) => { m[k] = String(v ?? ''); }); setMem(m);
  }, [id, router]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }); }, [chat]);

  const real = events.filter((e) => e.type !== 'visit');
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const todays = events.filter((e) => new Date(e.created_at) >= today);
  const st = {
    orders: todays.filter((e) => e.type === 'order').length,
    revenue: todays.filter((e) => e.type === 'order').reduce((a, e) => a + (Number(e.total) || 0), 0),
    bookings: todays.filter((e) => e.type === 'booking').length,
    visits: todays.filter((e) => e.type === 'visit').length,
  };
  const reviews = events.filter((e) => e.type === 'review');
  const avg = reviews.length ? (reviews.reduce((a, e) => a + (Number((e.data as { rating?: number }).rating) || 0), 0) / reviews.length).toFixed(1) : '–';
  const shown = filter === 'all' ? real : real.filter((e) => e.type === filter);

  async function setStatus(e: Ev, status: string) { await sb().from('najm_events').update({ status }).eq('id', e.id); setEvents((x) => x.map((y) => (y.id === e.id ? { ...y, status } : y))); }

  async function saveMemory() {
    if (!p) return; setSaved('');
    const memory = { ...p.memory, ...mem, chat_enabled: mem.chat_enabled !== 'false' };
    const { error } = await sb().from('najm_projects').update({ memory }).eq('id', p.id);
    setSaved(error ? error.message : t('تم الحفظ. نجم وسهيل رح يستعملوا هالمعلومات من هلق.', 'Saved. Najm and Suhail will use this from now on.'));
  }
  async function savePin() {
    if (!p) return; setSaved('');
    const { error } = await sb().rpc('najm_set_pin', { p_project: p.id, p_pin: pin });
    setSaved(error ? t('الرمز لازم يكون 4 أرقام أو أكتر', 'PIN must be at least 4 digits') : t('تم حفظ رمز الدخول للسستم', 'System PIN saved')); setPin(''); load();
  }

  async function ask(text?: string) {
    const v = (text ?? q).trim(); if (!v || busy || !p) return; setQ(''); setBusy(true); setErr('');
    const next: Msg[] = [...chat, { role: 'user', content: v }]; setChat([...next, { role: 'assistant', content: '…' }]);
    try {
      await streamTo('/api/ask', { projectId: p.id, messages: next, mode: chatMode }, (acc) => setChat([...next, { role: 'assistant', content: acc }]));
    } catch { setChat([...next, { role: 'assistant', content: t('صار خطأ، جرّب كمان مرة.', 'Something went wrong.') }]); }
    setBusy(false);
  }

  async function makeContent() {
    if (!p || busy) return; setBusy(true); setErr(''); setItems([]);
    const r = await fetch('/api/content', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ projectId: p.id, kind: cKind, topic: cTopic, count: 3, lang: cLang }) });
    const j = await r.json(); setBusy(false);
    if (j.items) setItems(j.items); else setErr(t('ما زبط التوليد هالمرة، جرّب بعد شوي.', 'Generation failed, try again shortly.'));
  }

  async function makeReport(period: 'day' | 'week') {
    if (!p || busy) return; setBusy(true); setErr('');
    const r = await fetch('/api/report', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ projectId: p.id, period }) });
    setBusy(false); if (!r.ok) setErr(t('ما زبط التقرير، جرّب كمان مرة.', 'Report failed.')); load();
  }
  async function toggleReports() { if (!p) return; await sb().from('najm_projects').update({ report_enabled: !p.report_enabled }).eq('id', p.id); load(); }
  const toMe = (text: string) => `https://wa.me/${phone ? '2' + phone.replace(/^\+?2?/, '') : ''}?text=${encodeURIComponent(text)}`;

  const TABS: [Tab, string, string][] = [['orders', 'الطلبات', 'Orders'], ['ask', 'اسأل بزنسك', 'Ask'], ['content', 'المحتوى', 'Content'], ['memory', 'الذاكرة', 'Memory'], ['reports', 'التقارير', 'Reports'], ['team', 'الفريق الذكي', 'AI team'], ['wa', 'واتساب', 'WhatsApp']];

  return (
    <>
      <Header minimal />
      <main className="wrap hub">
        <div className="dash-head">
          <div><span className="eyebrow">{t('إدارة البزنس', 'Business')}</span><h1>{p?.name || '…'}</h1>
            {p && !p.published && <p className="muted" style={{ marginTop: 6 }}>{t('انشر الموقع عشان تبلّش الطلبات والحجوزات توصل هون.', 'Publish the site to start receiving orders and bookings here.')}</p>}</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {p?.published && p.slug && <a className="btn btn-ghost" href={'/s/' + p.slug} target="_blank">{t('افتح الموقع', 'Open site')}</a>}
            <Link className="btn btn-mint" href={'/build/' + id}><Star size={14} color="#1A0B3D" /> {t('المحرر', 'Editor')}</Link>
          </div>
        </div>
        <div className="stat s4">
          <div className="card"><span className="muted">{t('طلبات اليوم', 'Orders today')}</span><b>{st.orders}</b></div>
          <div className="card"><span className="muted">{t('مبيعات اليوم', 'Sales today')}</span><b>{st.revenue.toLocaleString('en-US')} <small className="muted" style={{ fontSize: 14 }}>{t('جنيه', 'EGP')}</small></b></div>
          <div className="card"><span className="muted">{t('حجوزات اليوم', 'Bookings today')}</span><b>{st.bookings}</b></div>
          <div className="card"><span className="muted">{t('زيارات اليوم', 'Visits today')}</span><b>{st.visits}</b></div>
        </div>
        <div className="hub-tabs">{TABS.map(([k, ar, en]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => { setTab(k); setErr(''); setSaved(''); }}>{t(ar, en)}</button>)}</div>
        {err && <div className="err" style={{ margin: '10px 0' }}>{err}</div>}

        {tab === 'orders' && (
          <div className="card">
            <div className="kinds" style={{ marginBottom: 16 }}>{['all', 'order', 'booking', 'review', 'whatsapp', 'contact'].map((k) => <button key={k} className={'kind' + (filter === k ? ' on' : '')} onClick={() => setFilter(k)}>{k === 'all' ? t('الكل', 'All') : t(TYPE_AR[k], k)}</button>)}</div>
            {shown.length === 0 ? <p className="muted">{t('لسا ما في شي. أول ما زبون يطلب أو يحجز من موقعك بيظهر هون.', 'Nothing yet. Orders and bookings from your site appear here.')}</p> : (
              <div style={{ overflowX: 'auto' }}><table className="table"><thead><tr><th>{t('النوع', 'Type')}</th><th>{t('التفاصيل', 'Details')}</th><th>{t('المبلغ', 'Total')}</th><th>{t('الوقت', 'Time')}</th><th>{t('الحالة', 'Status')}</th></tr></thead>
                <tbody>{shown.map((e) => {
                  const d = e.data || {}; const ph = phoneOf(d);
                  return (<tr key={e.id}><td><span className={'badge' + (e.type === 'order' ? ' live' : '')}>{t(TYPE_AR[e.type] || e.type, e.type)}</span></td>
                    <td style={{ maxWidth: 420, whiteSpace: 'pre-wrap', fontSize: 13 }}>{d.message ? String(d.message) : Object.entries(d).filter(([k]) => k !== 'auto').map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`).join('\n')}</td>
                    <td>{e.total ? Number(e.total).toLocaleString('en-US') : '–'}</td><td style={{ whiteSpace: 'nowrap', fontSize: 13 }}>{fmt(e.created_at)}</td>
                    <td><div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {e.status !== 'done' ? <button className="btn btn-ghost sm" onClick={() => setStatus(e, 'done')}>{t('تم', 'Done')}</button> : <span className="ok">{t('منتهي', 'Done')}</span>}
                      {ph && <a className="btn btn-ghost sm" target="_blank" href={`https://wa.me/${ph}?text=${encodeURIComponent(e.type === 'booking' ? 'أهلاً! بنأكدلك حجزك عنا. بنستناك 🌟' : 'أهلاً! وصلنا طلبك وعم نجهّزه.')}`}>{t('رد', 'Reply')}</a>}
                    </div></td></tr>);
                })}</tbody></table></div>)}
          </div>
        )}

        {tab === 'ask' && (
          <div className="card hub-chat">
            <div className="kinds" style={{ marginBottom: 12 }}>
              <button className={'kind' + (chatMode === 'ask' ? ' on' : '')} onClick={() => { setChatMode('ask'); setChat([]); }}>{t('اسأل عن بياناتك', 'Ask your data')}</button>
              <button className={'kind' + (chatMode === 'reviews' ? ' on' : '')} onClick={() => { setChatMode('reviews'); setChat([]); }}>{t('زهرة: التقييمات والردود', 'Zahra: reviews')}</button>
            </div>
            <div className="msgs">
              {chat.length === 0 && <div className="sugs">{(chatMode === 'ask' ? [t('شو أكتر صنف انباع الشهر هاد؟', 'Best seller this month?'), t('أي يوم بالأسبوع أكتر طلبات؟', 'Busiest weekday?'), t('كم مبيعاتي هالأسبوع مقارنة بالماضي؟', 'Sales this week vs last?'), t('شو أكتر سؤال بيسألوه الزباين؟', 'Most common customer question?')] : [t('لخّصلي التقييمات', 'Summarize my reviews'), t('اكتبلي ردود على آخر التقييمات', 'Draft replies to the latest reviews'), t('شو أكتر شي الزباين مش مبسوطين منه؟', 'What do customers complain about?')]).map((s) => <button key={s} className="kind" onClick={() => ask(s)}>{s}</button>)}</div>}
              {chat.map((m, i) => <div key={i} className={'msg ' + m.role}>{m.content}</div>)}<div ref={end} />
            </div>
            <div className="box" style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 12 }}>
              <input dir="auto" className="input" style={{ flex: 1 }} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') ask(); }} placeholder={t('اسأل أي سؤال عن شغلك…', 'Ask anything about your business…')} />
              <VoiceButton onText={(v) => setQ((x) => (x ? x + ' ' : '') + v)} />
              <button className="btn btn-mint" onClick={() => ask()} disabled={busy || !q.trim()}>{t('اسأل', 'Ask')}</button>
            </div>
          </div>
        )}

        {tab === 'content' && (
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="kinds">{[['post', 'بوستات', 'Posts'], ['story', 'ستوري', 'Stories'], ['ad', 'إعلانات', 'Ads'], ['reel', 'أفكار ريلز', 'Reels']].map(([k, ar, en]) => <button key={k} className={'kind' + (cKind === k ? ' on' : '')} onClick={() => setCKind(k)}>{t(ar, en)}</button>)}</div>
            <div className="kinds">{[['ar', 'عربي', 'Arabic'], ['en', 'إنجليزي', 'English'], ['franco', 'فرانكو', 'Franco']].map(([k, ar, en]) => <button key={k} className={'kind' + (cLang === k ? ' on' : '')} onClick={() => setCLang(k)}>{t(ar, en)}</button>)}</div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input dir="auto" className="input" style={{ flex: 1 }} value={cTopic} onChange={(e) => setCTopic(e.target.value)} placeholder={t('عن شو؟ مثلاً: عرض رمضان، صنف جديد، افتتاح فرع', 'About what? e.g. Ramadan offer, new item')} />
              <VoiceButton onText={(v) => setCTopic((x) => (x ? x + ' ' : '') + v)} />
              <button className="btn btn-mint" onClick={makeContent} disabled={busy}>{busy ? <span className="spin" /> : t('اعمل محتوى', 'Generate')}</button>
            </div>
            <div className="grid g3">{items.map((it, i) => (
              <div key={i} className="card c-item">
                <img src={it.image} alt="" loading="lazy" />
                <b>{it.title}</b><p style={{ whiteSpace: 'pre-wrap' }}>{it.caption}</p>
                <p className="muted" style={{ fontSize: 13 }}>{it.hashtags.map((h) => (h.startsWith('#') ? h : '#' + h)).join(' ')}</p>
                <button className="btn btn-ghost sm" onClick={() => navigator.clipboard.writeText(`${it.caption}\n\n${it.hashtags.map((h) => (h.startsWith('#') ? h : '#' + h)).join(' ')}`)}>{t('انسخ النص', 'Copy text')}</button>
              </div>))}</div>
          </div>
        )}

        {tab === 'memory' && (
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <p className="muted">{t('علّم نجم عن شغلك مرة وحدة. كل تعديل، كل رد من سهيل، كل محتوى وكل تقرير رح يستعمل هالمعلومات.', 'Teach Najm once. Every edit, every reply from Suhail, all content and reports will use this.')}</p>
            {MEM_FIELDS.map(([k, ar, en, ph]) => (
              <label key={k} className="field">{t(ar, en)}<textarea className="input" style={{ height: 'auto', minHeight: 70, padding: 12 }} value={mem[k] || ''} onChange={(e) => setMem({ ...mem, [k]: e.target.value })} placeholder={ph} /></label>
            ))}
            <button className="btn btn-mint" onClick={saveMemory}>{t('احفظ الذاكرة', 'Save memory')}</button>
            {p?.kind === 'system' && (<>
              <h3 style={{ marginTop: 14 }}>{t('رمز دخول السستم', 'System PIN')}</h3>
              <p className="muted">{p.system_pin_hash ? t('في رمز محفوظ. بتقدر تغيّره من هون.', 'A PIN is set. You can change it here.') : t('حط رمز (4 أرقام أو أكتر) عشان إنت وموظفينك تفتحوا السستم بعد النشر.', 'Set a PIN (4+ digits) so you and your staff can open the system after publishing.')}</p>
              <div style={{ display: 'flex', gap: 8 }}><input className="input" type="password" inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value)} placeholder="••••" /><button className="btn btn-ghost" onClick={savePin} disabled={pin.length < 4}>{t('احفظ الرمز', 'Save PIN')}</button></div>
            </>)}
            {saved && <div className="ok">{saved}</div>}
          </div>
        )}

        {tab === 'reports' && (
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <button className="btn btn-mint" onClick={() => makeReport('day')} disabled={busy}>{busy ? <span className="spin" /> : t('تقرير اليوم هلق', 'Today’s report now')}</button>
              <button className="btn btn-ghost" onClick={() => makeReport('week')} disabled={busy}>{t('تقرير الأسبوع', 'Weekly report')}</button>
              <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginInlineStart: 'auto', fontSize: 14 }} className="muted">
                <input type="checkbox" checked={!!p?.report_enabled} onChange={toggleReports} /> {t('تقرير تلقائي كل ليلة الساعة 10', 'Automatic nightly report at 10 PM')}</label>
            </div>
            {reports.length === 0 && <p className="muted">{t('أول تقرير بيطلع الليلة الساعة 10، أو اضغط «تقرير اليوم هلق».', 'The first report arrives tonight at 10 PM, or tap the button.')}</p>}
            {reports.map((r) => (
              <div key={r.id} className="card" style={{ background: 'var(--card-2)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}><b>{r.period === 'week' ? t('تقرير أسبوعي', 'Weekly') : t('تقرير يومي', 'Daily')}</b><span className="muted" style={{ fontSize: 13 }}>{fmt(r.created_at)}</span></div>
                <p style={{ whiteSpace: 'pre-wrap', color: 'var(--text)' }}>{r.body}</p>
                <a className="btn btn-ghost sm" style={{ marginTop: 10 }} target="_blank" href={toMe(r.body)}>{t('ابعته لواتسابي', 'Send to my WhatsApp')}</a>
              </div>))}
          </div>
        )}

        {tab === 'wa' && (() => {
          const active = !!wa?.addon_until && new Date(wa.addon_until) > new Date();
          return (
          <div className="grid g2">
            <div className="card">
              <h3>{t('فريقك على الواتساب', 'Your team on WhatsApp')}</h3>
              <p className="muted">{t('ثريا وزهرة وشهاب وسُهى ونجم بيشتغلوا معك من واتسابك: اسأل عن الطلبات، اطلب تصميم إعلان، عدّل موقعك برسالة أو فويس بأي لهجة، وبيوصلك تنبيه بكل طلب وحجز، والتقرير كل ليلة الساعة 10.', 'Thuraya, Zahra, Shehab, Suha and Najm work with you on WhatsApp: ask about orders, get ad designs, edit your site by text or voice, instant alerts and a nightly report.')}</p>
              <div className="stat s4" style={{ margin: '14px 0' }}>
                <div className="card"><span className="muted">{t('الحالة', 'Status')}</span><b>{active ? t('مفعّل', 'Active') : t('مش مفعّل', 'Inactive')}</b></div>
                <div className="card"><span className="muted">{t('رسائل باقية', 'Messages left')}</span><b>{wa?.msgs_left ?? 0}</b></div>
                <div className="card"><span className="muted">{t('تصاميم باقية', 'Designs left')}</span><b>{wa?.designs_left ?? 0}</b></div>
                <div className="card"><span className="muted">{t('لحد', 'Until')}</span><b style={{ fontSize: 15 }}>{wa?.addon_until ? new Date(wa.addon_until).toLocaleDateString('en-GB') : '-'}</b></div>
              </div>
              {!active && <Link href="/billing?plan=wa" className="btn btn-mint">{t('فعّل الإضافة: 1,199 جنيه شهرياً', 'Activate: 1,199 EGP / month')}</Link>}
              {wa?.verified && <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 12 }}><input type="checkbox" checked={wa.alerts} onChange={(e) => waAlerts(e.target.checked)} /> {t('ابعتلي تنبيه بكل طلب وحجز وتقييم', 'Alert me for every order, booking and review')}</label>}
            </div>
            <div className="card">
              <h3>{wa?.verified ? t('رقمك مربوط', 'Your number is linked') : t('اربط رقمك', 'Link your number')}</h3>
              <label className="field">{t('رقم واتسابك', 'Your WhatsApp number')}<input className="input" dir="ltr" value={waPhone} onChange={(e) => setWaPhone(e.target.value)} placeholder="01012345678" /></label>
              <button className="btn btn-ghost sm" style={{ marginTop: 10 }} onClick={waLink}>{wa?.verified ? t('غيّر الرقم', 'Change number') : t('ابعتلي كود الربط', 'Get link code')}</button>
              {waCode && <div className="card" style={{ marginTop: 12, background: 'var(--card-2)' }}>
                <p>{t('ابعت هالكود من رقمك لواتساب نجم خلال 30 دقيقة:', 'Send this code from your number to Najm on WhatsApp within 30 minutes:')}</p>
                <b dir="ltr" style={{ fontSize: 28, letterSpacing: 4 }}>{waCode}</b>
                {NAJM_WA ? <a className="btn btn-mint sm" style={{ marginTop: 10 }} target="_blank" href={`https://wa.me/${NAJM_WA}?text=${encodeURIComponent('نجم ' + waCode)}`}>{t('افتح الواتساب وابعت الكود', 'Open WhatsApp and send')}</a>
                  : <p className="muted" style={{ marginTop: 8 }}>{t('رقم واتساب نجم رح يتفعّل قريباً.', 'Najm WhatsApp number is coming soon.')}</p>}
              </div>}
              {err && <div className="err" style={{ marginTop: 10 }}>{err}</div>}
            </div>
          </div>);
        })()}
        {tab === 'team' && (
          <div className="grid g2">
            {[
              { n: t('ثريا', 'Thuraya'), c: '#9B6BFF', r: t('مسؤولة الحجوزات والطلبات', 'Bookings & orders'), d: t(`${events.filter((e) => (e.type === 'booking' || e.type === 'order') && e.status !== 'done').length} طلب وحجز مستني رد. بتجمعلك كل شي بمكان واحد وبتجهّزلك رسالة التأكيد للزبون.`, 'Collects every order and booking and prepares the confirmation message.'), a: () => { setTab('orders'); setFilter('booking'); }, b: t('افتح الحجوزات', 'Open bookings') },
              { n: t('سهيل', 'Suhail'), c: '#FCBB00', r: t('بيرد على زباين موقعك 24 ساعة', 'Answers your site visitors 24/7'), d: t('شات ذكي جوّا موقعك المنشور، بيجاوب عن الأسعار والمواعيد والتوصيل من ذاكرة البزنس.', 'Smart chat on your published site, answering from your business memory.'), a: () => setTab('memory'), b: mem.chat_enabled === 'false' ? t('متوقف: شغّله من الذاكرة', 'Off: enable in memory') : t('شغّال. عدّل معلوماته', 'On. Edit his knowledge') },
              { n: t('زهرة', 'Zahra'), c: '#5EE0B5', r: t('التقييمات والسمعة', 'Reviews & reputation'), d: t(`${reviews.length} تقييم، المتوسط ${avg} من 5. بتلخّصلك شو بيحكوا الزباين وبتكتبلك ردود.`, `${reviews.length} reviews, avg ${avg}/5. Summarizes and drafts replies.`), a: () => { setTab('ask'); setChatMode('reviews'); setChat([]); }, b: t('اسأل نور', 'Ask Zahra') },
              { n: t('سُهى', 'Suha'), c: '#FF6FB5', r: t('التصاميم والإعلانات', 'Designs & ads'), d: t('بتصمملك بوستات وستوريات وإعلانات بصورها وكلامها، من هون أو من الواتساب.', 'Designs posts, stories and ads with images and copy, here or on WhatsApp.'), b: t('صمّم محتوى', 'Create content'), a: () => setTab('content') },
              { n: t('شهاب', 'Shehab'), c: '#FF8A65', r: t('التقارير والأرقام', 'Reports & numbers'), d: t('كل ليلة الساعة 10 تقرير يومي، وكل خميس تقرير أسبوعي فيه أهم الأرقام واقتراح لبكرا.', 'Nightly report at 10 PM and a weekly summary every Thursday.'), a: () => setTab('reports'), b: t('شوف التقارير', 'See reports') },
            ].map((m) => (
              <div key={m.n} className="card team-c">
                <div className="team-h"><span className="av" style={{ background: m.c }}>{m.n[0]}</span><div><b>{m.n}</b><span className="muted">{m.r}</span></div></div>
                <p>{m.d}</p><button className="btn btn-ghost sm" onClick={m.a}>{m.b}</button>
              </div>))}
          </div>
        )}
      </main>
    </>
  );
}
