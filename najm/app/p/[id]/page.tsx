'use client';
import { siteUrl } from '@/lib/env';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Header } from '@/components/Header';
import { Star } from '@/components/Logo';
import { useUI } from '@/components/providers';
import { VoiceButton } from '@/components/VoiceButton';
import { sb } from '@/lib/supabase/client';
import { PayBox } from '@/components/PayBox';
import { ContentCards } from '@/components/hub/ContentCards';
import { SlidesDeck } from '@/components/hub/SlidesDeck';
import { RetentionBox } from '@/components/hub/RetentionBox';
import { BlogPanel } from '@/components/hub/BlogPanel';
import { LogoMaker } from '@/components/hub/LogoMaker';
import { PromoVideo } from '@/components/hub/PromoVideo';
import { DataBox } from '@/components/hub/DataBox';
import { FlowsBox } from '@/components/hub/FlowsBox';
import { AgentsBox } from '@/components/hub/AgentsBox';
import { PIXELS, type PixelKey } from '@/lib/sitePixels';
import { HandoffBox } from '@/components/hub/HandoffBox';
import { StoreBox } from '@/components/hub/StoreBox';
import { AbTestBox } from '@/components/hub/AbTestBox';
import { HealthBox } from '@/components/hub/HealthBox';
import { BuildLogBox } from '@/components/hub/BuildLogBox';
import { MembersBox } from '@/components/hub/MembersBox';
import { ActivityBox } from '@/components/hub/ActivityBox';
import { CustomersBox } from '@/components/hub/CustomersBox';
import { StatsBox } from '@/components/hub/StatsBox';
import { IntegrationsBox } from '@/components/IntegrationsBox';
import { ConnectionsBox } from '@/components/hub/ConnectionsBox';
import { SecretsBox } from '@/components/hub/SecretsBox';
import { ReqsBox } from '@/components/hub/ReqsBox';
import { SupportAccessBox } from '@/components/hub/SupportAccessBox';
import { FilesBox } from '@/components/hub/FilesBox';
import { HeatmapBox } from '@/components/hub/HeatmapBox';
import { InboxBox } from '@/components/hub/InboxBox';
import { WaPrice } from '@/components/PriceLabel';
import { memberHome, memberAccess } from '@/lib/memberHome';

type Ev = { id: number; type: string; data: Record<string, unknown>; total: number | null; status: string; created_at: string };
type Proj = { id: string; name: string; slug: string | null; published: boolean; kind: string; memory: Record<string, unknown>; report_enabled: boolean; system_pin_hash?: string | null; domain?: string | null };
type DRes = { domain: string; tld: string; price: number | null; state: 'free' | 'taken' | 'likely' | 'unknown' };
type DOwn = { domain: string; status: string; expires_at: string | null };
type Rep = { id: number; period: string; body: string; created_at: string };
type Item = { title: string; caption: string; hashtags: string[]; image: string; format: string };
type Tab = 'orders' | 'pay' | 'stats' | 'seo' | 'domain' | 'members' | 'ask' | 'content' | 'memory' | 'reports' | 'team' | 'wa' | 'integrations' | 'data' | 'flows' | 'store' | 'agents' | 'handoff' | 'files' | 'reqs' | 'inbox';
const HUB_TABS = ['orders', 'pay', 'stats', 'seo', 'domain', 'members', 'ask', 'content', 'memory', 'reports', 'team', 'wa', 'integrations', 'data', 'flows', 'store', 'agents', 'handoff', 'files', 'reqs', 'inbox'] as const;
type Wa = { phone: string | null; verified: boolean; addon_until: string | null; msgs_left: number; designs_left: number; alerts: boolean };
type Msg = { role: 'user' | 'assistant'; content: string };

const TYPE_AR: Record<string, string> = { order: 'طلب', booking: 'حجز', review: 'تقييم', contact: 'رسالة', whatsapp: 'واتساب', visit: 'زيارة' };
const MEM_FIELDS: [string, string, string, string][] = [
  ['prices', 'الأسعار والأصناف', 'Prices & items', 'مثال: كنافة 120، بسبوسة 85، علبة رمضان 350'],
  ['delivery', 'سياسة التوصيل', 'Delivery policy', 'مثال: التوصيل داخل طنطا 30 جنيهاً، ومجاني للطلبات فوق 500'],
  ['hours', 'ساعات العمل', 'Opening hours', 'مثال: يومياً من 10 صباحاً حتى 12 ليلاً، والجمعة من 2 ظهراً'],
  ['address', 'العنوان والفروع', 'Address & branches', 'مثال: طنطا، شارع البحر بجوار...'],
  ['tone', 'أسلوب الرد على العملاء', 'Reply tone', 'مثال: ودود ومحترم، باللهجة المصرية'],
  ['payment', 'طرق الدفع', 'Payment methods', 'مثال: نقداً عند الاستلام، إنستاباي'],
  ['extra', 'معلومات إضافية', 'Anything else', 'العروض، الأسئلة الشائعة، مواعيد الحجز...'],
];

const FIELD_AR: Record<string, string> = { name: 'الاسم', phone: 'الجوال', mobile: 'الجوال', service: 'الخدمة', date: 'التاريخ', time: 'الوقت', notes: 'ملاحظات', source: 'المصدر', email: 'البريد', address: 'العنوان', items: 'الأصناف', details: 'التفاصيل', rating: 'التقييم', comment: 'التعليق', city: 'المدينة', payment: 'الدفع', coupon: 'الكوبون', shipping: 'الشحن' };
const FIELD_ORDER = ['name', 'phone', 'mobile', 'service', 'items', 'date', 'time', 'address', 'city', 'notes', 'source'];
function phoneOf(d: Record<string, unknown>) { const v = (d.phone || d.mobile || d.tel || '') as string; const m = String(v || d.message || '').match(/01[0-9]{9}/); return m ? '2' + m[0] : ''; }

async function streamTo(url: string, body: unknown, onChunk: (s: string) => void) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok || !r.body) throw new Error('fail');
  const rd = r.body.getReader(); const dec = new TextDecoder(); let acc = '';
  while (true) { const { done, value } = await rd.read(); if (done) break; acc += dec.decode(value, { stream: true }); onChunk(acc); }
  return acc;
}

export default function BusinessHub() {
  const { t, day } = useUI();
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [p, setP] = useState<Proj | null>(null);
  const [phone, setPhone] = useState('');
  const [tab, setTab] = useState<Tab>('orders');
  const [dq, setDq] = useState(''); const [dres, setDres] = useState<DRes[] | null>(null); const [dbusy, setDbusy] = useState(false); const [dmsg, setDmsg] = useState('');
  const [down, setDown] = useState<DOwn[]>([]);
  useEffect(() => { if (tab === 'domain') sb().from('najm_domains').select('domain,status,expires_at').eq('project_id', id).then(({ data }) => setDown((data as DOwn[]) || [])); }, [tab, id]);
  async function findDomain() {
    const name = dq.trim(); if (name.length < 2 || dbusy) return;
    setDbusy(true); setDmsg(''); setDres(null);
    const r = await fetch('/api/domains/check?name=' + encodeURIComponent(name)).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setDbusy(false);
    if (!r || !r.ok) { setDmsg(j.error === 'BAD_NAME' ? t('اكتب الاسم بحروف إنجليزية أو أرقام، حرفين على الأقل.', 'Use latin letters or digits, at least two.') : t('تعذّر البحث الآن. حاول مرة أخرى.', 'Search failed. Try again.')); return; }
    setDres(j.results as DRes[]);
  }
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
    if (error) { setErr(error.message.includes('phone used') ? t('هذا الرقم مرتبط بحساب آخر.', 'This number is linked to another account.') : t('أدخل رقم واتساب صحيحاً، مثل 01012345678', 'Enter a valid WhatsApp number')); return; }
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
  const [cRefresh, setCRefresh] = useState(0);
  const [cId, setCId] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const end = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const s = sb();
    const { data: u } = await s.auth.getUser();
    if (!u.user) { router.replace('/login?next=/p/' + id); return; }
    const [{ data: proj }, { data: ev }, { data: rep }, { data: prof }] = await Promise.all([
      s.from('najm_projects').select('id,name,slug,published,kind,memory,report_enabled,system_pin_hash,domain,owner').eq('id', id).single(),
      s.from('najm_events').select('id,type,data,total,status,created_at').eq('project_id', id).order('id', { ascending: false }).limit(500),
      s.from('najm_reports').select('id,period,body,created_at').eq('project_id', id).order('id', { ascending: false }).limit(30),
      s.from('najm_profiles').select('phone').eq('id', u.user.id).single(),
    ]);
    if (!proj) { router.replace('/dashboard'); return; }
    if ((proj as { owner?: string }).owner !== u.user.id) { // invited members: editors work in the builder, orders members see orders only, viewers only look
      const ma = await memberAccess(s, id);
      router.replace(memberHome(id, ma.role, ma.perms)); return;
    }
    setP(proj); setEvents(ev || []); setReports(rep || []); setPhone(prof?.phone || '');
    const m: Record<string, string> = {}; Object.entries(proj.memory || {}).forEach(([k, v]) => { m[k] = String(v ?? ''); }); setMem(m);
  }, [id, router]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (new URLSearchParams(window.location.search).get('unpaid') === '1') { setTab('orders'); setFilter('unpaid'); } }, []);
  useEffect(() => { const q = new URLSearchParams(window.location.search).get('tab'); if (q && (HUB_TABS as readonly string[]).includes(q)) setTab(q as Tab); }, []);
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
  const isUnpaid = (e: Ev) => e.type === 'order' && e.status !== 'done' && (e.data as Record<string, unknown> | null)?.paid !== true && (e.data as Record<string, unknown> | null)?.test !== true && Number(e.total) > 0;
  const unpaidCount = real.filter(isUnpaid).length;
  const shown = filter === 'all' ? real : filter === 'unpaid' ? real.filter(isUnpaid) : real.filter((e) => e.type === filter);

  const tests = events.filter((e) => e.type === 'order' && (e.data as Record<string, unknown> | null)?.test === true).length;
  async function clearTests() {
    if (!p || !window.confirm(t('حذف كل الطلبات التجريبية نهائياً؟ الطلبات الحقيقية لا تتأثر.', 'Delete all test orders for good? Real orders are not affected.'))) return;
    const { error } = await sb().rpc('najm_clear_test_orders', { p_project: p.id });
    if (error) return setErr(t('تعذّر حذف الطلبات التجريبية.', 'Could not delete the test orders.'));
    setEvents((x) => x.filter((e) => !(e.type === 'order' && (e.data as Record<string, unknown> | null)?.test === true)));
  }
  async function markPaid(e: Ev, paid: boolean) {
    setErr('');
    const { error } = await sb().rpc('najm_event_mark_paid', { p_event: e.id, p_paid: paid, p_method: paid ? 'cash' : null });
    if (error) return setErr(/CARD_PAID/.test(error.message) ? t('هذا الطلب مدفوع بالبطاقة ولا يمكن إلغاء دفعه.', 'This order was paid by card and cannot be marked unpaid.') : t('تعذّر تحديث حالة الدفع.', 'Could not update the payment.'));
    setEvents((x) => x.map((y) => (y.id === e.id ? { ...y, data: { ...(y.data || {}), paid } } : y)));
  }
  async function setOverdue(v: string) {
    if (!p) return; setErr('');
    const memory = { ...p.memory, overdue_days: v };
    const { error } = await sb().from('najm_projects').update({ memory }).eq('id', p.id);
    if (error) return setErr(t('تعذّر الحفظ.', 'Could not save.'));
    setP({ ...p, memory }); setMem((m) => ({ ...m, overdue_days: v }));
  }
  async function setStatus(e: Ev, status: string) { await sb().from('najm_events').update({ status }).eq('id', e.id); setEvents((x) => x.map((y) => (y.id === e.id ? { ...y, status } : y))); }

  const [upBusy, setUpBusy] = useState(''); const [upErr, setUpErr] = useState('');
  async function upSeo(key: 'seo_image' | 'seo_icon', f?: File) {
    if (!f || !p) return; setUpErr('');
    if (!/^image\/(png|jpeg|webp|x-icon|vnd\.microsoft\.icon)$/.test(f.type)) { setUpErr(t('اختر صورة بصيغة PNG أو JPG أو WebP.', 'Choose a PNG, JPG or WebP image.')); return; }
    if (f.size > 4 * 1024 * 1024) { setUpErr(t('الصورة أكبر من 4 ميغابايت.', 'The image is larger than 4 MB.')); return; }
    setUpBusy(key);
    try {
      const r = await fetch('/api/upload-url', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ projectId: p.id, name: f.name }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      const { error } = await sb().storage.from('najm-uploads').uploadToSignedUrl(j.path, j.token, f, { contentType: f.type });
      if (error) throw new Error(error.message);
      setMem((m) => ({ ...m, [key]: j.publicUrl })); setSaved(t('رُفعت الصورة. اضغط «حفظ» لتطبيقها.', 'Uploaded. Press Save to apply it.'));
    } catch { setUpErr(t('تعذّر رفع الصورة. حاول مرة أخرى.', 'Could not upload the image. Try again.')); }
    setUpBusy('');
  }
  async function saveMemory() {
    if (!p) return; setSaved('');
    const memory = { ...p.memory, ...mem, chat_enabled: mem.chat_enabled !== 'false' };
    const { error } = await sb().from('najm_projects').update({ memory }).eq('id', p.id);
    setSaved(error ? error.message : t('تم الحفظ. سيستخدم نجم هذه المعلومات من الآن.', 'Saved. Najm will use this from now on.'));
  }
  async function savePin() {
    if (!p) return; setSaved('');
    const { error } = await sb().rpc('najm_set_pin', { p_project: p.id, p_pin: pin });
    setSaved(error ? t('يجب أن يتكون الرمز من 4 أرقام أو أكثر', 'PIN must be at least 4 digits') : t('تم حفظ رمز الدخول إلى النظام', 'System PIN saved')); setPin(''); load();
  }

  async function ask(text?: string) {
    const v = (text ?? q).trim(); if (!v || busy || !p) return; setQ(''); setBusy(true); setErr('');
    const next: Msg[] = [...chat, { role: 'user', content: v }]; setChat([...next, { role: 'assistant', content: '…' }]);
    try {
      await streamTo('/api/ask', { projectId: p.id, messages: next, mode: chatMode }, (acc) => setChat([...next, { role: 'assistant', content: acc }]));
    } catch { setChat([...next, { role: 'assistant', content: t('حدث خطأ، حاول مجدداً.', 'Something went wrong.') }]); }
    setBusy(false);
  }

  // What was generated before stays reachable: the last saved pieces of this kind can be opened again.
  const [cSaved, setCSaved] = useState<{ id: string; created_at: string; content: { topic?: string; items?: Item[] } }[]>([]);
  useEffect(() => {
    if (!p?.id || tab !== 'content' || ['logo', 'video', 'blog'].includes(cKind)) { setCSaved([]); return; }
    let on = true;
    sb().from('najm_content').select('id,created_at,content').eq('project_id', p.id).eq('kind', cKind).order('id', { ascending: false }).limit(6)
      .then(({ data }) => { if (on) setCSaved(((data as typeof cSaved) || []).filter((r) => Array.isArray(r.content?.items) && r.content.items.length)); });
    return () => { on = false; };
  }, [p?.id, tab, cKind, cRefresh]);

  async function makeContent() {
    if (!p || busy) return; setBusy(true); setErr(''); setItems([]);
    const r = await fetch('/api/content', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ projectId: p.id, kind: cKind, topic: cTopic, count: cKind === 'slides' ? 8 : 3, lang: cLang }) });
    const j = await r.json(); setBusy(false);
    if (j.items) { setItems(j.items); setCId(j.contentId || null); setCRefresh((x) => x + 1); } else setErr(t('تعذّر الإنشاء هذه المرة، حاول بعد قليل.', 'Generation failed, try again shortly.'));
  }

  async function makeReport(period: 'day' | 'week') {
    if (!p || busy) return; setBusy(true); setErr('');
    const r = await fetch('/api/report', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ projectId: p.id, period }) });
    setBusy(false); if (!r.ok) setErr(t('تعذّر إعداد التقرير، حاول مجدداً.', 'Report failed.')); load();
  }
  async function toggleReports() { if (!p) return; await sb().from('najm_projects').update({ report_enabled: !p.report_enabled }).eq('id', p.id); load(); }
  const toMe = (text: string) => `https://wa.me/${phone ? '2' + phone.replace(/^\+?2?/, '') : ''}?text=${encodeURIComponent(text)}`;

  const GROUPS: [string, string, Tab[]][] = [
    ['العملاء والمبيعات', 'Customers and sales', ['orders', 'inbox', 'wa', 'store', 'pay']],
    ['نجم يعمل لك', 'Najm works for you', ['agents', 'flows', 'content', 'reports', 'ask', 'team']],
    ['الموقع', 'The site', ['reqs', 'data', 'files', 'seo', 'domain', 'stats', 'memory']],
    ['الفريق والربط', 'Team and connections', ['members', 'handoff', 'integrations']],
  ];
  const TABS: [Tab, string, string][] = [['orders', 'الطلبات', 'Orders'], ['inbox', 'المحادثات', 'Conversations'], ['reqs', 'المتطلبات والتصميم', 'Requirements'], ['store', 'المتجر', 'Store'], ['data', 'البيانات', 'Data'], ['flows', 'الأتمتة', 'Automation'], ['agents', 'الوكلاء', 'Agents'], ['pay', 'الدفع الإلكتروني', 'Payments'], ['stats', 'الزوار', 'Visitors'], ['files', 'الملفات والكود', 'Files & code'], ['seo', 'الظهور في البحث', 'SEO'], ['domain', 'النطاق', 'Domain'], ['members', 'الأعضاء', 'Members'], ['handoff', 'التسليم والمعرض', 'Handoff'], ['ask', 'اسأل بياناتك', 'Ask'], ['content', 'المحتوى', 'Content'], ['memory', 'الذاكرة', 'Memory'], ['reports', 'التقارير', 'Reports'], ['team', 'نجم معك', 'Najm'], ['wa', 'واتساب', 'WhatsApp'], ['integrations', 'الربط', 'Integrations']];

  return (
    <>
      <Header minimal />
      <main className="wrap hub">
        <div className="dash-head">
          <div><span className="eyebrow">{t('إدارة النشاط', 'Business')}</span><h1>{p?.name || '…'}</h1>
            {p && !p.published && <p className="muted" style={{ marginTop: 6 }}>{t('انشر الموقع لتبدأ الطلبات والحجوزات بالوصول إلى هنا.', 'Publish the site to start receiving orders and bookings here.')}</p>}</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {p?.published && p.slug && <a className="btn btn-ghost" href={siteUrl(p.slug)} target="_blank" rel="noopener">{t('افتح الموقع', 'Open site')}</a>}
            <Link className="btn btn-mint" href={'/build/' + id}><Star size={14} color="#1A0B3D" /> {t('المحرر', 'Editor')}</Link>
          </div>
        </div>
        <div className="stat s4">
          <div className="card"><span className="muted">{t('طلبات اليوم', 'Orders today')}</span><b>{st.orders}</b></div>
          <div className="card"><span className="muted">{t('مبيعات اليوم', 'Sales today')}</span><b>{st.revenue.toLocaleString('en-US')} <small className="muted" style={{ fontSize: 14 }}>{t('جنيه', 'EGP')}</small></b></div>
          <div className="card"><span className="muted">{t('حجوزات اليوم', 'Bookings today')}</span><b>{st.bookings}</b></div>
          <div className="card"><span className="muted">{t('زيارات اليوم', 'Visits today')}</span><b>{st.visits}</b></div>
        </div>
        <nav className="hub-groups" aria-label={t('أقسام إدارة النشاط', 'Business sections')}>
          {GROUPS.map(([gar, gen, keys]) => (
            <div key={gen} className="hub-g"><span className="hub-gl">{t(gar, gen)}</span>
              <div className="hub-tabs">{TABS.filter(([k]) => keys.includes(k)).map(([k, ar, en]) => <button key={k} className={tab === k ? 'on' : ''} aria-current={tab === k ? 'page' : undefined} onClick={() => { setTab(k); setErr(''); setSaved(''); }}>{t(ar, en)}</button>)}</div></div>))}
        </nav>
        {err && <div className="err" style={{ margin: '10px 0' }}>{err}</div>}

        {tab === 'orders' && (
          <div className="card">
            {tests > 0 && <div className="ok" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 12 }}><span>{t(`لديك ${tests} طلب تجريبي من مفاتيح الدفع التجريبية.`, `You have ${tests} test orders from test payment keys.`)}</span><button className="btn btn-ghost sm" onClick={clearTests}>{t('احذف الطلبات التجريبية', 'Delete test orders')}</button></div>}
            <div className="kinds" style={{ marginBottom: 10 }}>{['all', 'order', 'unpaid', 'booking', 'review', 'whatsapp', 'contact'].map((k) => <button key={k} className={'kind' + (filter === k ? ' on' : '')} onClick={() => setFilter(k)}>{k === 'all' ? t('الكل', 'All') : k === 'unpaid' ? t(`لم تُدفع (${unpaidCount})`, `Unpaid (${unpaidCount})`) : t(TYPE_AR[k], k)}</button>)}</div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14, fontSize: 13 }}>
              <label className="muted" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>{t('نبّهني عن الطلبات غير المدفوعة بعد', 'Notify me about unpaid orders after')}
                <select className="mb-role" value={mem.overdue_days || ''} onChange={(e) => setOverdue(e.target.value)}>{[['', 'لا تنبيه', 'Off'], ['3', '3 أيام', '3 days'], ['7', '7 أيام', '7 days'], ['14', '14 يوماً', '14 days'], ['30', '30 يوماً', '30 days']].map(([v, a, b]) => <option key={v} value={v}>{t(a, b)}</option>)}</select></label>
              <a className="btn btn-ghost sm" target="_blank" rel="noopener" href={`/p/${id}/report`}>{t('تقرير PDF', 'PDF report')}</a>
            </div>
            {shown.length === 0 ? <p className="muted">{t('لا يوجد شيء بعد. سيظهر هنا أي طلب أو حجز يرسله عميل من موقعك.', 'Nothing yet. Orders and bookings from your site appear here.')}</p> : (
              <div style={{ overflowX: 'auto' }}><table className="table"><thead><tr><th>{t('النوع', 'Type')}</th><th>{t('التفاصيل', 'Details')}</th><th>{t('المبلغ', 'Total')}</th><th>{t('الوقت', 'Time')}</th><th>{t('الحالة', 'Status')}</th></tr></thead>
                <tbody>{shown.map((e) => {
                  const d = e.data || {}; const ph = phoneOf(d);
                  return (<tr key={e.id}><td><span className={'badge' + (e.type === 'order' ? ' live' : '')}>{t(TYPE_AR[e.type] || e.type, e.type)}</span>{d.paid === true && <span className="badge live" style={{ marginInlineStart: 4 }}>{t('مدفوع', 'Paid')}</span>}{d.test === true && <span className="badge" style={{ marginInlineStart: 4 }}>{t('تجريبي', 'Test')}</span>}</td>
                    <td style={{ maxWidth: 420, whiteSpace: 'pre-wrap', fontSize: 13 }}>{d.message ? String(d.message) : Object.entries(d).filter(([k]) => k !== 'auto' && k !== 'request').sort(([a], [b]) => (FIELD_ORDER.indexOf(a) + 99) % 99 - (FIELD_ORDER.indexOf(b) + 99) % 99).map(([k, v]) => `${t(FIELD_AR[k] || k, k)}: ${k === 'source' && v === 'assistant' ? t('مساعد الموقع', 'site assistant') : typeof v === 'object' ? JSON.stringify(v) : v}`).join('\n') + (e.type === 'booking' ? `\n${t('رقم الحجز', 'Booking no.')}: ${e.id}` : '') + (d.request === true ? `\n${t('طلب موعد ينتظر تأكيدك', 'A requested time waiting for your confirmation')}` : '')}</td>
                    <td>{e.total ? Number(e.total).toLocaleString('en-US') : '–'}</td><td style={{ whiteSpace: 'nowrap', fontSize: 13 }}>{day(e.created_at, true)}</td>
                    <td><div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {e.status !== 'done' ? <button className="btn btn-ghost sm" onClick={() => setStatus(e, 'done')}>{t('ضع كمكتمل', 'Mark done')}</button> : <span className="ok">{t('مكتمل', 'Done')}</span>}
                      {e.type === 'order' && d.test !== true && (d.paid === true ? (d.verified !== true && <button className="btn btn-ghost sm" onClick={() => markPaid(e, false)}>{t('لم يُدفع', 'Unpaid')}</button>) : <button className="btn btn-ghost sm" onClick={() => markPaid(e, true)}>{t('دُفع', 'Paid')}</button>)}
                      {e.type === 'order' && <a className="btn btn-ghost sm" target="_blank" rel="noopener" href={`/p/${id}/invoice/${e.id}`}>{t('فاتورة', 'Invoice')}</a>}
                      {ph && <a className="btn btn-ghost sm" target="_blank" href={`https://wa.me/${ph}?text=${encodeURIComponent(e.type === 'booking' ? 'مرحباً، نؤكد حجزك لدينا. بانتظارك.' : 'مرحباً، استلمنا طلبك ونعمل على تجهيزه.')}`}>{t('رد', 'Reply')}</a>}
                    </div></td></tr>);
                })}</tbody></table></div>)}
          </div>
        )}

        {tab === 'pay' && p && <PayBox projectId={p.id} slug={p.slug} published={p.published} />}
        {tab === 'integrations' && p && <IntegrationsBox projectId={p.id} />}
        {tab === 'integrations' && p && <ConnectionsBox projectId={p.id} />}
        {tab === 'integrations' && p && <SecretsBox projectId={p.id} />}

        {tab === 'ask' && (
          <div className="card hub-chat">
            <div className="kinds" style={{ marginBottom: 12 }}>
              <button className={'kind' + (chatMode === 'ask' ? ' on' : '')} onClick={() => { setChatMode('ask'); setChat([]); }}>{t('اسأل عن بياناتك', 'Ask your data')}</button>
              <button className={'kind' + (chatMode === 'reviews' ? ' on' : '')} onClick={() => { setChatMode('reviews'); setChat([]); }}>{t('التقييمات والردود', 'Reviews')}</button>
            </div>
            <div className="msgs">
              {chat.length === 0 && <div className="sugs">{(chatMode === 'ask' ? [t('ما أكثر صنف مبيعاً هذا الشهر؟', 'Best seller this month?'), t('ما أكثر أيام الأسبوع طلباً؟', 'Busiest weekday?'), t('كم مبيعات هذا الأسبوع مقارنة بالأسبوع الماضي؟', 'Sales this week vs last?'), t('ما أكثر سؤال يطرحه العملاء؟', 'Most common customer question?')] : [t('لخّص التقييمات', 'Summarize my reviews'), t('اكتب ردوداً على آخر التقييمات', 'Draft replies to the latest reviews'), t('ما أكثر ما لا يرضي العملاء؟', 'What do customers complain about?')]).map((s) => <button key={s} className="kind" onClick={() => ask(s)}>{s}</button>)}</div>}
              {chat.map((m, i) => <div key={i} className={'msg ' + m.role}>{m.content}</div>)}<div ref={end} />
            </div>
            <div className="box" style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 12 }}>
              <input dir="auto" className="input" style={{ flex: 1 }} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') ask(); }} placeholder={t('اكتب سؤالاً عن نشاطك…', 'Ask anything about your business…')} />
              <VoiceButton onText={(v) => setQ((x) => (x ? x + ' ' : '') + v)} />
              <button className="btn btn-mint" onClick={() => ask()} disabled={busy || !q.trim()}>{t('اسأل', 'Ask')}</button>
            </div>
          </div>
        )}

        {tab === 'content' && (
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="kinds">{[['post', 'منشورات', 'Posts'], ['story', 'قصص', 'Stories'], ['ad', 'إعلانات', 'Ads'], ['reel', 'أفكار ريلز', 'Reels'], ['blog', 'مقالات المدونة', 'Blog articles'], ['google', 'إعلانات Google', 'Google ads'], ['email', 'رسائل بريدية', 'Emails'], ['slides', 'عرض تقديمي', 'Presentation'], ['logo', 'مصمم الشعار', 'Logo maker'], ['video', 'فيديو إعلاني قصير', 'Short promo video']].map(([k, ar, en]) => <button key={k} className={'kind' + (cKind === k ? ' on' : '')} onClick={() => { setCKind(k); setItems([]); }}>{t(ar, en)}</button>)}</div>
            {cKind === 'logo' && p ? <LogoMaker projectId={p.id} name={p.name} brand={mem.brand_color} onSaved={load} />
              : cKind === 'video' && p ? <PromoVideo name={p.name} brand={mem.brand_color} logo={mem.logo || mem.seo_icon} link={p.domain || (p.slug ? siteUrl(p.slug).replace(/^https:\/\//, '') : '')} />
              : <>
            <div className="kinds">{[['ar', 'العربية', 'Arabic'], ['en', 'الإنجليزية', 'English'], ['franco', 'فرانكو', 'Franco']].map(([k, ar, en]) => <button key={k} className={'kind' + (cLang === k ? ' on' : '')} onClick={() => setCLang(k)}>{t(ar, en)}</button>)}</div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input dir="auto" className="input" style={{ flex: 1 }} value={cTopic} onChange={(e) => setCTopic(e.target.value)} placeholder={t('الموضوع؟ مثال: عرض رمضان، صنف جديد، افتتاح فرع', 'About what? e.g. Ramadan offer, new item')} />
              <VoiceButton onText={(v) => setCTopic((x) => (x ? x + ' ' : '') + v)} />
              <button className="btn btn-mint" onClick={makeContent} disabled={busy}>{busy ? <span className="spin" /> : t('أنشئ المحتوى', 'Generate')}</button>
            </div>
            {cKind === 'blog' && p ? <BlogPanel projectId={p.id} slug={p.slug} published={p.published} domain={p.domain} refresh={cRefresh} /> : cKind === 'slides' && p ? <SlidesDeck projectId={p.id} name={p.name} brand={mem.brand_color} logo={mem.logo || mem.seo_icon} items={items} contentId={cId} rtl={cLang === 'ar'} /> : <ContentCards items={items} kind={cKind} />}
            {cKind !== 'blog' && cSaved.filter((r) => r.id !== cId).length > 0 && <div className="c-saved">
              <b>{t('ما أنشأته سابقاً', 'Made earlier')}</b>
              {cSaved.filter((r) => r.id !== cId).map((r) => <button key={r.id} type="button" className="btn btn-ghost sm" onClick={() => { setItems(r.content.items || []); setCId(r.id); }}>
                <span dir="auto">{(r.content.topic || r.content.items?.[0]?.title || t('بلا عنوان', 'Untitled')).slice(0, 60)}</span> <span className="muted" dir="ltr">{new Date(r.created_at).toLocaleDateString('en-GB')}</span></button>)}
            </div>}
            </>}
          </div>
        )}

        {tab === 'stats' && <StatsBox projectId={id} published={!!p?.published} />}

        {tab === 'stats' && <AbTestBox projectId={id} published={!!p?.published} onMem={(patch) => { setP((x) => (x ? { ...x, memory: { ...(x.memory || {}), ...patch } } : x)); setMem((m) => ({ ...m, ...Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, String(v ?? '')])) })); }} />}
        {tab === 'stats' && <HealthBox projectId={id} />}
        {tab === 'stats' && <BuildLogBox projectId={id} />}
        {tab === 'stats' && <HeatmapBox projectId={id} />}
        {tab === 'seo' && (
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <p className="muted">{t('هذه البيانات تظهر في نتائج البحث وعند مشاركة رابط موقعك. تُطبَّق على الموقع المنشور خلال دقيقة من الحفظ.', 'Shown in search results and when your link is shared. Applied to the live site within a minute of saving.')}</p>
            <label className="field">{t('عنوان الصفحة', 'Page title')} <small className="muted" dir="ltr">{(mem.seo_title || '').length}/60</small><input className="input" dir="auto" maxLength={90} value={mem.seo_title || ''} onChange={(e) => setMem({ ...mem, seo_title: e.target.value })} placeholder={p?.name || ''} /></label>
            <label className="field">{t('وصف الصفحة', 'Description')} <small className="muted" dir="ltr">{(mem.seo_desc || '').length}/160</small><textarea className="input" dir="auto" maxLength={300} style={{ height: 'auto', minHeight: 80, padding: 12 }} value={mem.seo_desc || ''} onChange={(e) => setMem({ ...mem, seo_desc: e.target.value })} /></label>
            <div className="seo-up">
              <div className="seo-up-i">
                <span className="seo-th wide">{/^https:\/\//.test(mem.seo_image || '') ? <img src={mem.seo_image} alt="" /> : null}</span>
                <div><b>{t('صورة المشاركة', 'Share image')}</b><small className="muted">{t('تظهر عند مشاركة الرابط. المقاس الأفضل 1200×630.', 'Shown when the link is shared. Best size 1200×630.')}</small>
                  <div className="seo-up-a"><label className="btn btn-ghost sm">{upBusy === 'seo_image' ? t('جارٍ الرفع…', 'Uploading…') : t('ارفع صورة', 'Upload image')}<input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => { upSeo('seo_image', e.target.files?.[0]); e.target.value = ''; }} /></label>{mem.seo_image && <button type="button" className="btn btn-ghost sm" onClick={() => setMem({ ...mem, seo_image: '' })}>{t('إزالة', 'Remove')}</button>}</div></div>
              </div>
              <div className="seo-up-i">
                <span className="seo-th">{/^https:\/\//.test(mem.seo_icon || '') ? <img src={mem.seo_icon} alt="" /> : null}</span>
                <div><b>{t('أيقونة الموقع', 'Site icon')}</b><small className="muted">{t('شعارك في تبويب المتصفح. صورة مربعة.', 'Your logo in the browser tab. A square image.')}</small>
                  <div className="seo-up-a"><label className="btn btn-ghost sm">{upBusy === 'seo_icon' ? t('جارٍ الرفع…', 'Uploading…') : t('ارفع أيقونة', 'Upload icon')}<input type="file" accept="image/png,image/jpeg,image/webp,image/x-icon" hidden onChange={(e) => { upSeo('seo_icon', e.target.files?.[0]); e.target.value = ''; }} /></label>{mem.seo_icon && <button type="button" className="btn btn-ghost sm" onClick={() => setMem({ ...mem, seo_icon: '' })}>{t('إزالة', 'Remove')}</button>}</div></div>
              </div>
            </div>
            {upErr && <div className="err">{upErr}</div>}
            <div className="seo-biz">
              <b>{t('بيانات النشاط لمحركات البحث والذكاء الاصطناعي', 'Business details for search and AI answers')}</b>
              <small className="muted">{t('تُضاف للموقع كبيانات منظمة (Schema) وفي ملف llms.txt، ولا تظهر كنص في الصفحة. لا نضمن ترتيباً في النتائج.', 'Added as structured data (Schema) and in llms.txt, not shown as text. No ranking is promised.')}</small>
              <label className="field">{t('نوع النشاط', 'Business type')}<select className="input" value={mem.seo_type || ''} onChange={(e) => setMem({ ...mem, seo_type: e.target.value })}>
                {[['', 'نشاط محلي', 'Local business'], ['Restaurant', 'مطعم أو كافيه', 'Restaurant or cafe'], ['Store', 'متجر', 'Store'], ['MedicalClinic', 'عيادة', 'Clinic'], ['BeautySalon', 'صالون تجميل', 'Beauty salon'], ['ProfessionalService', 'خدمات مهنية', 'Professional service'], ['EducationalOrganization', 'تعليم وتدريب', 'Education'], ['Organization', 'شركة', 'Company']].map(([v, a, b]) => <option key={v} value={v}>{t(a, b)}</option>)}
              </select></label>
              <label className="field">{t('الهاتف', 'Phone')}<input className="input" dir="ltr" value={mem.phone || ''} onChange={(e) => setMem({ ...mem, phone: e.target.value })} /></label>
              <label className="field">{t('العنوان', 'Address')}<input className="input" dir="auto" value={mem.address || ''} onChange={(e) => setMem({ ...mem, address: e.target.value })} /></label>
              <label className="field">{t('مواعيد العمل', 'Opening hours')}<input className="input" dir="ltr" placeholder="Sa-Th 10:00-22:00" value={mem.hours || ''} onChange={(e) => setMem({ ...mem, hours: e.target.value })} /></label>
              <label className="seo-ck"><input type="checkbox" checked={mem.seo_noindex === '1'} onChange={(e) => setMem({ ...mem, seo_noindex: e.target.checked ? '1' : '' })} />{t('إخفاء الموقع من محركات البحث (مثلاً أثناء التجربة)', 'Hide the site from search engines (for example while testing)')}</label>
            </div>
            <div className="seo-biz">
              <b>{t('أدوات التحليلات والإعلانات', 'Analytics and ad tools')}</b>
              <small className="muted">{t('الصق المعرّف فقط، لا الكود كاملاً. يُضاف للموقع المنشور خلال دقيقة، وتُرسل الطلبات والحجوزات والرسائل كأحداث تحويل. المعرّف الذي لا يطابق الصيغة الرسمية لا يُضاف.', 'Paste the ID only, not the whole code. It is added to the live site within a minute, and orders, bookings and messages are sent as conversion events. An ID that does not match the official format is not added.')}</small>
              {(Object.keys(PIXELS) as PixelKey[]).map((k) => {
                const v = (mem[k] || '').trim(); const bad = !!v && !PIXELS[k].re.test(v);
                return <label key={k} className="field">{PIXELS[k].ar}<input className="input" dir="ltr" placeholder={PIXELS[k].hint} value={mem[k] || ''} onChange={(e) => setMem({ ...mem, [k]: e.target.value.trim() })} />{bad && <small className="err">{t('الصيغة غير صحيحة، ولن يُضاف.', 'Wrong format; it will not be added.')}</small>}</label>;
              })}
            </div>
            <div className="seo-biz">
              <b>{t('تحويل الروابط القديمة (301)', 'Redirect old links (301)')}</b>
              <small className="muted">{t('سطر لكل تحويل: الرابط القديم ثم مسافة ثم الجديد. الجديد صفحة في موقعك مثل /about.html أو / للرئيسية، أو رابط يبدأ بـ https://. يعمل فقط للروابط التي لا توجد في موقعك، حتى 100 سطر.', 'One per line: the old path, a space, then the new one. The new one is a page in your site such as /about.html or / for the home page, or an address starting with https://. Works only for paths your site does not have, up to 100 lines.')}</small>
              <textarea className="input" dir="ltr" style={{ height: 'auto', minHeight: 90, padding: 12, fontFamily: 'ui-monospace,monospace' }} placeholder={'/old-offers /offers.html\n/menu-2025 /\n/shop https://shop.example.com'} value={mem.redirects || ''} onChange={(e) => setMem({ ...mem, redirects: e.target.value.slice(0, 8000) })} />
            </div>
            <div className="seo-biz">
              <b>{t('نسخ الموقع بلغات أخرى (hreflang)', 'Other-language versions (hreflang)')}</b>
              <small className="muted">{t('سطر لكل لغة: رمز اللغة ثم رابط تلك النسخة، مثل: en https://example.com/en. تُضاف كوسوم لمحركات البحث مع هذه الصفحة كنسخة افتراضية، حتى 10 لغات.', 'One per language: the language code, then the address of that version, such as: en https://example.com/en. Added as search engine tags with this page as the default, up to 10 languages.')}</small>
              <textarea className="input" dir="ltr" style={{ height: 'auto', minHeight: 70, padding: 12, fontFamily: 'ui-monospace,monospace' }} placeholder={'en https://example.com/s/my-site-en\nfr https://example.com/fr'} value={mem.seo_alt || ''} onChange={(e) => setMem({ ...mem, seo_alt: e.target.value.slice(0, 2000) })} />
            </div>
            <div className="seo-prev"><small className="muted">{t('المعاينة في نتائج البحث', 'Search preview')}</small><span dir="ltr">najm.theplanetco.com/s/{p?.slug || '…'}</span><b dir="auto">{mem.seo_title || p?.name}</b><p dir="auto">{mem.seo_desc || t('أضف وصفاً من جملة أو جملتين يشرح ما يقدمه نشاطك.', 'Add one or two sentences about what your business offers.')}</p></div>
            <button className="btn btn-mint" onClick={saveMemory}>{t('حفظ', 'Save')}</button>
            {saved && <div className="ok">{saved}</div>}
          </div>
        )}

        {tab === 'members' && <><MembersBox projectId={id} /><ActivityBox projectId={id} /></>}
        {tab === 'members' && <CustomersBox projectId={id} />}
        {tab === 'members' && <SupportAccessBox projectId={id} />}
        {tab === 'data' && <DataBox projectId={id} />}
        {tab === 'data' && <RetentionBox projectId={id} />}
        {tab === 'flows' && <FlowsBox projectId={id} />}
        {tab === 'agents' && <AgentsBox projectId={id} />}
        {tab === 'handoff' && <HandoffBox projectId={id} owner />}
        {tab === 'store' && <StoreBox projectId={id} />}
        {tab === 'files' && <FilesBox projectId={id} />}
        {tab === 'reqs' && <ReqsBox projectId={id} />}
        {tab === 'inbox' && <InboxBox projectId={id} published={!!p?.published} />}

        {tab === 'domain' && (
          <div className="card dm">
            <div className="dm-now">
              <div><small className="muted">{t('رابط موقعك الحالي', 'Your current link')}</small><b dir="ltr">{p?.domain || (p?.slug ? 'najm.theplanetco.com/s/' + p.slug : t('لم يُنشر الموقع بعد', 'Not published yet'))}</b></div>
              {down.map((d) => <div key={d.domain}><small className="muted">{d.status === 'active' ? t('نطاقك الخاص', 'Your domain') : d.status === 'failed' ? t('تعذّر التسجيل', 'Registration failed') : t('قيد التسجيل', 'Being registered')}</small><b dir="ltr">{d.domain}</b>{d.status === 'active' && d.expires_at && <small className="muted">{t('يتجدد في', 'Renews on')} {new Date(d.expires_at).toLocaleDateString('en-GB')}</small>}{d.status === 'paid' && <small className="muted">{t('تأكد الدفع. يُسجَّل النطاق ويُربط بموقعك خلال 24 ساعة.', 'Payment confirmed. Registered and connected within 24 hours.')}</small>}</div>)}
            </div>
            <h3>{t('احصل على نطاق خاص بموقعك', 'Get your own domain')}</h3>
            <p className="muted">{t('اكتب الاسم الذي تريده، وسنعرض لك الامتدادات المتاحة وسعر كل منها لسنة كاملة شاملاً الربط بموقعك.', 'Type the name you want. We show the available extensions and the yearly price, connection included.')}</p>
            <form className="dm-find" onSubmit={(e) => { e.preventDefault(); findDomain(); }}>
              <input className="input" dir="ltr" value={dq} onChange={(e) => setDq(e.target.value)} placeholder="my-business" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
              <button className="btn btn-dark" disabled={dbusy || dq.trim().length < 2}>{dbusy ? t('جارٍ البحث…', 'Searching…') : t('ابحث', 'Search')}</button>
            </form>
            {dmsg && <div className="err">{dmsg}</div>}
            {dres && (
              <ul className="dm-list">
                {dres.map((d) => (
                  <li key={d.domain} className={d.state}>
                    <b dir="ltr">{d.domain}</b>
                    {d.state === 'free' || d.state === 'likely' ? <>{d.state === 'likely' && <span className="dm-st">{t('غالباً متاح، ويُتأكد عند الطلب', 'Probably free, confirmed when ordered')}</span>}<span className="dm-price">{(d.price || 0).toLocaleString('en-US')} <small>{t('جنيه للسنة', 'EGP / year')}</small></span><a className="btn btn-dark sm" href={`/billing?mode=domain&domain=${encodeURIComponent(d.domain)}&project=${id}`}>{t('اطلب النطاق', 'Order')}</a></>
                      : d.state === 'taken' ? <span className="dm-st">{t('محجوز', 'Taken')}</span>
                      : <span className="dm-st">{t('لم يرد سجل هذا الامتداد الآن. أعد البحث بعد دقيقة.', 'This extension’s registry did not answer. Search again in a minute.')}</span>}
                  </li>))}
              </ul>
            )}
            <small className="muted">{t('السعر ثابت لكل سنة. يُؤكَّد التوفر عند مراجعة الدفع، وإن تعذّر تسجيل النطاق يُعاد المبلغ كاملاً. بعض الأسماء المميزة لها سعر خاص من جهة التسجيل، وفي هذه الحالة نبلغك قبل أي خصم.', 'Same price every year. Availability is confirmed when the payment is reviewed; if registration fails you are refunded in full. Some premium names carry a registry price; we tell you before charging.')}</small>
          </div>
        )}

        {tab === 'memory' && (
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <p className="muted">{t('اكتب معلومات نشاطك مرة واحدة. ستُستخدم في كل تعديل، وكل رد على زوار موقعك، وكل محتوى وتقرير.', 'Teach Najm once. Every edit, every reply to your visitors, all content and reports will use this.')}</p>
            {MEM_FIELDS.map(([k, ar, en, ph]) => (
              <label key={k} className="field">{t(ar, en)}<textarea className="input" style={{ height: 'auto', minHeight: 70, padding: 12 }} value={mem[k] || ''} onChange={(e) => setMem({ ...mem, [k]: e.target.value })} placeholder={ph} /></label>
            ))}
            <button className="btn btn-mint" onClick={saveMemory}>{t('حفظ الذاكرة', 'Save memory')}</button>
            {p?.kind === 'system' && (<>
              <h3 style={{ marginTop: 14 }}>{t('رمز الدخول إلى النظام', 'System PIN')}</h3>
              <p className="muted">{p.system_pin_hash ? t('يوجد رمز محفوظ، ويمكنك تغييره من هنا.', 'A PIN is set. You can change it here.') : t('حدّد رمزاً (4 أرقام أو أكثر) لتفتح أنت وموظفوك النظام بعد النشر.', 'Set a PIN (4+ digits) so you and your staff can open the system after publishing.')}</p>
              <div style={{ display: 'flex', gap: 8 }}><input className="input" type="password" inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value)} placeholder="••••" /><button className="btn btn-ghost" onClick={savePin} disabled={pin.length < 4}>{t('حفظ الرمز', 'Save PIN')}</button></div>
            </>)}
            {saved && <div className="ok">{saved}</div>}
          </div>
        )}

        {tab === 'reports' && (
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <button className="btn btn-mint" onClick={() => makeReport('day')} disabled={busy}>{busy ? <span className="spin" /> : t('تقرير اليوم الآن', 'Today’s report now')}</button>
              <button className="btn btn-ghost" onClick={() => makeReport('week')} disabled={busy}>{t('تقرير الأسبوع', 'Weekly report')}</button>
              <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginInlineStart: 'auto', fontSize: 14 }} className="muted">
                <input type="checkbox" checked={!!p?.report_enabled} onChange={toggleReports} /> {t('تقرير تلقائي كل ليلة الساعة 10', 'Automatic nightly report at 10 PM')}</label>
            </div>
            {reports.length === 0 && <p className="muted">{t('يصدر أول تقرير الليلة الساعة 10، أو اضغط «تقرير اليوم الآن».', 'The first report arrives tonight at 10 PM, or tap the button.')}</p>}
            {reports.map((r) => (
              <div key={r.id} className="card" style={{ background: 'var(--card-2)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}><b>{r.period === 'week' ? t('تقرير أسبوعي', 'Weekly') : t('تقرير يومي', 'Daily')}</b><span className="muted" style={{ fontSize: 13 }}>{day(r.created_at, true)}</span></div>
                <p style={{ whiteSpace: 'pre-wrap', color: 'var(--text)' }}>{r.body}</p>
                <a className="btn btn-ghost sm" style={{ marginTop: 10 }} target="_blank" href={toMe(r.body)}>{t('أرسله إلى واتساب', 'Send to my WhatsApp')}</a>
              </div>))}
          </div>
        )}

        {tab === 'wa' && (() => {
          const active = !!wa?.addon_until && new Date(wa.addon_until) > new Date();
          return (
          <div className="grid g2">
            <div className="card">
              <h3>{t('نجم على واتساب', 'Najm on WhatsApp')}</h3>
              <p className="muted">{t('نجم يعمل معك عبر واتساب: اسأل عن الطلبات، واطلب تصميم إعلان، وعدّل موقعك برسالة نصية أو صوتية، ويصلك تنبيه بكل طلب وحجز، وتقرير كل ليلة الساعة 10.', 'Najm works with you on WhatsApp: ask about orders, get ad designs, edit your site by text or voice, instant alerts and a nightly report.')}</p>
              <div className="stat s4" style={{ margin: '14px 0' }}>
                <div className="card"><span className="muted">{t('الحالة', 'Status')}</span><b>{active ? t('مفعّل', 'Active') : t('غير مفعّل', 'Inactive')}</b></div>
                <div className="card"><span className="muted">{t('الرسائل المتبقية', 'Messages left')}</span><b>{wa?.msgs_left ?? 0}</b></div>
                <div className="card"><span className="muted">{t('التصاميم المتبقية', 'Designs left')}</span><b>{wa?.designs_left ?? 0}</b></div>
                <div className="card"><span className="muted">{t('حتى', 'Until')}</span><b style={{ fontSize: 15 }}>{wa?.addon_until ? new Date(wa.addon_until).toLocaleDateString('en-GB') : '-'}</b></div>
              </div>
              {!active && <Link href="/billing?plan=wa" className="btn btn-mint">{t('تفعيل الإضافة: ', 'Activate: ')}<WaPrice />{t(' جنيهاً شهرياً', ' EGP / month')}</Link>}
              {wa?.verified && <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 12 }}><input type="checkbox" checked={wa.alerts} onChange={(e) => waAlerts(e.target.checked)} /> {t('أرسل لي تنبيهاً بكل طلب وحجز وتقييم', 'Alert me for every order, booking and review')}</label>}
            </div>
            <div className="card">
              <h3>{wa?.verified ? t('رقمك مرتبط', 'Your number is linked') : t('اربط رقمك', 'Link your number')}</h3>
              <label className="field">{t('رقم واتساب', 'Your WhatsApp number')}<input className="input" dir="ltr" type="tel" inputMode="tel" autoComplete="tel" value={waPhone} onChange={(e) => setWaPhone(e.target.value.replace(/[٠-٩]/g, (c) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).replace(/[^\d+\s-]/g, ''))} placeholder="01012345678" /></label>
              <button className="btn btn-ghost sm" style={{ marginTop: 10 }} onClick={waLink} disabled={waPhone.replace(/\D/g, '').length < 10}>{wa?.verified ? t('تغيير الرقم', 'Change number') : t('أرسل رمز الربط', 'Get link code')}</button>
              {waCode && <div className="card" style={{ marginTop: 12, background: 'var(--card-2)' }}>
                <p>{t('أرسل هذا الرمز من رقمك إلى واتساب نجم خلال 30 دقيقة:', 'Send this code from your number to Najm on WhatsApp within 30 minutes:')}</p>
                <b dir="ltr" style={{ fontSize: 28, letterSpacing: 4 }}>{waCode}</b>
                {NAJM_WA ? <a className="btn btn-mint sm" style={{ marginTop: 10 }} target="_blank" href={`https://wa.me/${NAJM_WA}?text=${encodeURIComponent('نجم ' + waCode)}`}>{t('افتح واتساب وأرسل الرمز', 'Open WhatsApp and send')}</a>
                  : <p className="muted" style={{ marginTop: 8 }}>{t('رقم واتساب نجم قيد التفعيل.', 'Najm WhatsApp number is coming soon.')}</p>}
              </div>}
              {err && <div className="err" style={{ marginTop: 10 }}>{err}</div>}
            </div>
          </div>);
        })()}
        {tab === 'team' && (
          <div className="grid g2">
            {[
              { n: t('الطلبات والحجوزات', 'Orders'), c: '#9B6BFF', r: t('نجم يجمعها في مكان واحد', 'Najm collects them in one place'), d: t(`${events.filter((e) => (e.type === 'booking' || e.type === 'order') && e.status !== 'done').length} طلباً وحجزاً بانتظار الرد. يجهّز نجم رسالة التأكيد للعميل.`, 'Collects every order and booking and prepares the confirmation message.'), a: () => { setTab('orders'); setFilter('booking'); }, b: t('فتح الحجوزات', 'Open bookings') },
              { n: t('محادثة الموقع', 'Site chat'), c: '#FCBB00', r: t('نجم يرد على زوار موقعك على مدار الساعة', 'Najm answers your visitors 24/7'), d: t('محادثة ذكية داخل موقعك المنشور، يجيب عن الأسعار والمواعيد والتوصيل من ذاكرة المشروع.', 'Smart chat on your published site, answering from your business memory.'), a: () => setTab('memory'), b: mem.chat_enabled === 'false' ? t('متوقف: فعّله من الذاكرة', 'Off: enable in memory') : t('يعمل. عدّل معلوماته', 'On. Edit what Najm knows') },
              { n: t('التقييمات', 'Reviews'), c: '#5EE0B5', r: t('نجم يلخّصها ويكتب الردود', 'Najm summarizes and drafts replies'), d: t(`${reviews.length} تقييم، بمتوسط ${avg} من 5. يلخّص نجم آراء العملاء ويكتب الردود.`, `${reviews.length} reviews, avg ${avg}/5. Summarizes and drafts replies.`), a: () => { setTab('ask'); setChatMode('reviews'); setChat([]); }, b: t('اسأل نجم', 'Ask Najm') },
              { n: t('التصاميم', 'Designs'), c: '#FF6FB5', r: t('نجم يصمم منشوراتك وإعلاناتك', 'Najm designs your posts and ads'), d: t('يصمم المنشورات والقصص والإعلانات بالصور والنصوص، من هنا أو من واتساب.', 'Designs posts, stories and ads with images and copy, here or on WhatsApp.'), b: t('تصميم محتوى', 'Create content'), a: () => setTab('content') },
              { n: t('التقارير', 'Reports'), c: '#FF8A65', r: t('نجم يرسل لك الأرقام', 'Najm sends you the numbers'), d: t('تقرير يومي كل ليلة الساعة 10، وتقرير أسبوعي كل خميس بأهم الأرقام واقتراح لليوم التالي.', 'Nightly report at 10 PM and a weekly summary every Thursday.'), a: () => setTab('reports'), b: t('عرض التقارير', 'See reports') },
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
