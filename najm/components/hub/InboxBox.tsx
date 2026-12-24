'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, BarChart3, Bot, Megaphone, Check, Copy, Download, Lock, Plug, RotateCcw, Send, Settings2, StickyNote, Trash2, UserRound } from 'lucide-react';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import { isComment } from '@/lib/inboxChannels';
import { CAMPAIGN_KINDS, CHANNEL_LABEL, type Campaign, ago, aiShare, autoReplies, cleanHours, cleanTags, fmtSecs, peakHour, reportCsv, type ChannelKind, type Hours, type InboxReport } from '@/lib/inbox';
import './hub.css';

// Customer conversations (schema v92): everything customers write on the project's channels in one place.
// The assistant answers until a team member answers; from then on the conversation is the team's until it is given back.

type Contact = { id: string; name: string; phone: string; email: string; notes: string; external_id: string; no_campaigns?: boolean };
type Conv = { id: string; channel_id: string; status: 'open' | 'pending' | 'closed'; mode: 'ai' | 'human'; assignee: string; tags: string[]; unread: number; last_at: string; last_text: string; last_by: string; waiting_since: string | null; summary: string; contact: Contact | null };
type Msg = { id: number; dir: 'in' | 'out' | 'note'; sender: 'customer' | 'ai' | 'agent' | 'system'; author: string; body: string; status: string; created_at: string; media?: { type: 'image' | 'audio' | 'video' | 'file' } | null };
type Channel = { id: string; kind: ChannelKind; name: string; active: boolean };
type Canned = { id: number; title: string; body: string };
type Settings = { ai_on: boolean; tone: string; knowledge: string; away: string; hours: Hours; route: 'none' | 'round_robin'; alert_mins: number; comments_ai: boolean };
type Audit = { id: number; actor: string; action: 'mode' | 'assign' | 'status'; detail: string; created_at: string };
type Filter = 'open' | 'team' | 'mine' | 'closed';

const CONV_COLS = 'id,channel_id,status,mode,assignee,tags,unread,last_at,last_text,last_by,waiting_since,summary,contact:najm_inbox_contacts(id,name,phone,email,notes,external_id,no_campaigns)';
const DAYS: [string, string][] = [['الأحد', 'Sun'], ['الاثنين', 'Mon'], ['الثلاثاء', 'Tue'], ['الأربعاء', 'Wed'], ['الخميس', 'Thu'], ['الجمعة', 'Fri'], ['السبت', 'Sat']];

export function InboxBox({ projectId, published }: { projectId: string; published: boolean }) {
  const { t } = useUI();
  const ar = t('ar', 'en') === 'ar';
  const [convs, setConvs] = useState<Conv[] | null>(null);
  const [off, setOff] = useState(false);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [me, setMe] = useState('');
  const [team, setTeam] = useState<string[]>([]);
  const [filter, setFilter] = useState<Filter>('open');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [note, setNote] = useState(false);
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState<{ ok: boolean; text: string } | null>(null);
  const [canned, setCanned] = useState<Canned[]>([]);
  const [panel, setPanel] = useState<'none' | 'settings' | 'channels' | 'report' | 'campaigns'>('none');
  const [camps, setCamps] = useState<Campaign[]>([]);
  const [camp, setCamp] = useState({ channel: '', name: '', body: '', tpl: '', lang: 'ar', tag: '', at: '' });
  const [reach, setReach] = useState<number | null>(null);
  const [campBusy, setCampBusy] = useState(false);
  const [cancelAsk, setCancelAsk] = useState('');
  const [report, setReport] = useState<InboxReport | null>(null);
  const [repDays, setRepDays] = useState(7);
  const [audit, setAudit] = useState<Audit[]>([]);
  const [tgToken, setTgToken] = useState('');
  const [chBusy, setChBusy] = useState('');
  const [offAsk, setOffAsk] = useState('');
  const [meta, setMeta] = useState<{ kind: 'whatsapp' | 'messenger' | 'instagram'; token: string; secret: string; phone: string }>({ kind: 'whatsapp', token: '', secret: '', phone: '' });
  const [hook, setHook] = useState<{ id: string; url: string; verify: string } | null>(null);
  const [st, setSt] = useState<Settings>({ ai_on: true, tone: '', knowledge: '', away: '', hours: cleanHours(null), route: 'none', alert_mins: 0, comments_ai: false });
  const [newCan, setNewCan] = useState({ title: '', body: '' });
  const [delCan, setDelCan] = useState<number | null>(null);
  const end = useRef<HTMLDivElement | null>(null);
  const selRef = useRef<string | null>(null); selRef.current = sel;

  const say = useCallback((ok: boolean, tx: string) => { setFlash({ ok, text: tx }); window.setTimeout(() => setFlash(null), 4000); }, []);

  const loadConvs = useCallback(async () => {
    const { data, error } = await sb().from('najm_inbox_convs').select(CONV_COLS).eq('project_id', projectId).order('last_at', { ascending: false }).limit(200);
    if (error) { setOff(true); setConvs([]); return; }
    setConvs((data as unknown as Conv[]) || []);
  }, [projectId]);
  const loadMsgs = useCallback(async (id: string) => {
    const { data } = await sb().from('najm_inbox_msgs').select('id,dir,sender,author,body,status,created_at,media').eq('conv_id', id).order('id', { ascending: false }).limit(200);
    if (selRef.current === id) setMsgs(((data as Msg[]) || []).reverse());
  }, []);

  useEffect(() => {
    (async () => {
      const s = sb();
      const { data: u } = await s.auth.getUser();
      const mine = (u.user?.email || '').toLowerCase(); setMe(mine);
      const [{ data: ch }, { data: mem }, { data: can }, { data: set }] = await Promise.all([
        s.rpc('najm_inbox_channels_list', { p_project: projectId }),
        s.from('najm_members').select('email,role').eq('project_id', projectId),
        s.from('najm_inbox_canned').select('id,title,body').eq('project_id', projectId).order('id'),
        s.from('najm_inbox_settings').select('ai_on,tone,knowledge,away,hours,route,alert_mins,comments_ai').eq('project_id', projectId).maybeSingle(),
      ]);
      setChannels((ch as Channel[]) || []);
      setTeam([...new Set([mine, ...(((mem as { email: string; role: string }[]) || []).filter((m) => m.role === 'editor' || m.role === 'orders').map((m) => m.email))].filter(Boolean))]);
      setCanned((can as Canned[]) || []);
      if (set) setSt({ ai_on: set.ai_on !== false, tone: set.tone || '', knowledge: set.knowledge || '', away: set.away || '', hours: cleanHours(set.hours), route: set.route === 'round_robin' ? 'round_robin' : 'none', alert_mins: Math.min(1440, Math.max(0, Number(set.alert_mins) || 0)), comments_ai: set.comments_ai === true });
      loadConvs();
    })();
  }, [projectId, loadConvs]);

  // fresh without a reload: the list every 6 seconds, the open conversation every 4, only while the tab is visible
  useEffect(() => { const i = window.setInterval(() => { if (!document.hidden) loadConvs(); }, 6000); return () => window.clearInterval(i); }, [loadConvs]);
  useEffect(() => {
    if (!sel) { setMsgs([]); return; }
    loadMsgs(sel);
    const i = window.setInterval(() => { if (!document.hidden) loadMsgs(sel); }, 4000);
    return () => window.clearInterval(i);
  }, [sel, loadMsgs]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [msgs.length, sel]);

  const cur = useMemo(() => convs?.find((c) => c.id === sel) || null, [convs, sel]);
  const kindOf = useCallback((c: Conv) => channels.find((x) => x.id === c.channel_id)?.kind || 'site', [channels]);
  const [offer, setOffer] = useState<{ youtube?: boolean; tiktok?: boolean; x?: boolean }>({});
  useEffect(() => {
    fetch('/api/inbox/channels').then((r) => r.json()).then((j) => setOffer(j || {})).catch(() => {});
    // back from signing in with an outside service: say what happened, once
    const q = new URLSearchParams(window.location.search), okCh = q.get('channel_ok'), bad = q.get('channel_error');
    if (!okCh && !bad) return;
    const BAD: Record<string, [string, string]> = {
      NOT_CONFIGURED: ['هذا الربط غير مفعّل في نجم بعد.', 'This connection is not enabled in Najm yet.'], EDITORS_ONLY: ['ربط القنوات لصاحب المشروع والمحررين فقط.', 'Only the owner and editors can connect channels.'],
      EXPIRED: ['انتهت مهلة الربط. ابدأ من جديد.', 'The connection timed out. Start again.'], DENIED: ['لم تكتمل الموافقة. لم يُربط شيء.', 'Approval was not completed. Nothing was connected.'],
      YT_DENIED: ['لم تمنح جوجل صلاحية التعليقات. أعد الربط ووافق على الصلاحية المطلوبة.', 'Google did not grant the comments permission. Connect again and allow it.'], YT_NO_CHANNEL: ['هذا الحساب ليس له قناة يوتيوب.', 'This account has no YouTube channel.'],
      X_DENIED: ['لم يكتمل الربط مع إكس. أعد المحاولة ووافق على كل الصلاحيات.', 'X did not complete the connection. Try again and allow every permission.'],
      TT_DENIED: ['لم يكتمل الربط مع تيك توك. تأكد أن الحساب حساب أعمال ووافق على كل الصلاحيات.', 'TikTok did not complete the connection. Make sure it is a Business account and allow every permission.'], TT_HOOK: ['حُفظ الحساب لكن تيك توك لم يقبل عنوان الاستقبال. أعد الربط بعد دقيقة.', 'Saved, but TikTok did not accept the receiving address. Connect again in a minute.'],
      TAKEN: ['هذه القناة مربوطة بمشروع آخر. افصلها هناك أولاً.', 'This channel is connected to another project. Disconnect it there first.'], NOT_READY: ['لم يُحفظ الربط. حاول مرة أخرى.', 'The connection was not saved. Try again.'],
    };
    if (okCh) say(true, okCh === 'tiktok' ? t('تم ربط حساب تيك توك. الرسائل الجديدة تصل هنا.', 'TikTok account connected. New messages arrive here.') : okCh === 'x' ? t('تم ربط حساب إكس. الجديد يصل هنا خلال دقائق.', 'X account connected. New items arrive here within minutes.') : t('تم ربط القناة. التعليقات الجديدة تصل هنا خلال دقائق.', 'Channel connected. New comments arrive here within minutes.'));
    else { const e = BAD[bad || '']; say(false, e ? t(e[0], e[1]) : t('لم يتم الربط.', 'Not connected.')); }
    setPanel('channels');
    q.delete('channel_ok'); q.delete('channel_error');
    window.history.replaceState(null, '', window.location.pathname + (q.toString() ? '?' + q.toString() : ''));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const nameOf = useCallback((c: Conv) => c.contact?.name || (ar ? 'زائر ' : 'Visitor ') + (c.contact?.external_id || '').slice(-4), [ar]);
  const shown = useMemo(() => (convs || []).filter((c) => {
    if (filter === 'open' && c.status === 'closed') return false;
    if (filter === 'closed' && c.status !== 'closed') return false;
    if (filter === 'team' && (c.status === 'closed' || c.mode !== 'human')) return false;
    if (filter === 'mine' && (c.status === 'closed' || c.assignee !== me)) return false;
    const k = q.trim().toLowerCase();
    return !k || nameOf(c).toLowerCase().includes(k) || c.last_text.toLowerCase().includes(k) || (c.contact?.phone || '').includes(k) || c.tags.some((x) => x.toLowerCase().includes(k));
  }), [convs, filter, q, me, nameOf]);
  const waiting = (convs || []).filter((c) => c.status !== 'closed' && c.mode === 'human' && c.waiting_since).length;

  async function patch(id: string, p: Partial<Pick<Conv, 'status' | 'mode' | 'assignee' | 'tags' | 'unread'>> & { closed_at?: string | null; waiting_since?: null }) {
    setConvs((list) => (list || []).map((c) => (c.id === id ? { ...c, ...p } : c)));
    const { error } = await sb().from('najm_inbox_convs').update(p).eq('id', id).eq('project_id', projectId);
    if (error) { say(false, t('لم يُحفظ التغيير.', 'The change was not saved.')); loadConvs(); }
  }
  function open(c: Conv) { setSel(c.id); setNote(false); setText(''); if (c.unread) patch(c.id, { unread: 0 }); }

  async function send() {
    if (!cur || !text.trim() || busy) return;
    setBusy(true);
    // the box empties at once, so what is typed while this one is on its way (a reply after a note) is never wiped;
    // if it fails, the text comes back unless something new was written meanwhile
    const body = text.trim(), asNote = note;
    setText('');
    const r = await fetch('/api/inbox', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ conv: cur.id, body, note: asNote }) }).then((x) => x.json()).catch(() => ({ error: 'NETWORK' }));
    setBusy(false);
    if (r.error && !r.msg) { setText((v) => v || body); say(false, r.error === 'FORBIDDEN' ? t('لا تملك صلاحية الرد في هذا المشروع.', 'You cannot reply in this project.') : r.error === 'RATE' ? t('رسائل كثيرة في دقيقة. انتظر قليلاً.', 'Too many messages in a minute. Wait a little.') : t('لم تُرسل الرسالة. حاول مرة أخرى.', 'The message was not sent. Try again.')); return; }
    if (r.ok === false) say(false, r.error === 'CHANNEL_OFF' ? t('حُفظت الرسالة لكنها لم تصل: القناة غير متصلة.', 'Saved but not delivered: the channel is disconnected.') : r.error === 'WINDOW_CLOSED' && kindOf(cur!) === 'tiktok' ? t('لم تصل: تيك توك يسمح بالرد خلال 48 ساعة من آخر رسالة للعميل فقط.', 'Not delivered: TikTok allows answers only within 48 hours of the customer’s last message.') : r.error === 'WINDOW_CLOSED' ? t('لم تصل: مرّ أكثر من 24 ساعة على آخر رسالة من العميل، وهذه القناة لا تسمح بالرد بعدها إلا بقالب معتمد.', 'Not delivered: more than 24 hours since the customer last wrote, and this channel then allows only an approved template.') : r.error === 'TOKEN_EXPIRED' ? t('لم تصل: انتهت صلاحية رمز القناة. أعد ربطها من «القنوات».', 'Not delivered: the channel token expired. Reconnect it from Channels.') : r.error === 'QUOTA' ? t('لم يُنشر الرد: بلغ يوتيوب حد اليوم. حاول غداً.', 'Not posted: YouTube reached today’s limit. Try tomorrow.') : r.error === 'COMMENT_GONE' ? t('لم يُنشر الرد: التعليق حُذف.', 'Not posted: the comment was removed.') : r.error === 'NO_PERMISSION' ? t('لم يُنشر الرد: رمز القناة لا يملك صلاحية الرد على التعليقات. أضف الصلاحية وأعد الربط.', 'Not posted: the channel token may not answer comments. Add the permission and reconnect.') : t('حُفظت الرسالة لكنها لم تصل إلى العميل.', 'Saved but not delivered to the customer.'));
    await Promise.all([loadMsgs(cur.id), loadConvs()]);
  }

  async function saveContact(c: Contact, p: Partial<Contact>) {
    const { error } = await sb().from('najm_inbox_contacts').update(p).eq('id', c.id).eq('project_id', projectId);
    if (error) say(false, t('لم يُحفظ.', 'Not saved.')); else { say(true, t('حُفظ.', 'Saved.')); loadConvs(); }
  }
  async function saveSettings() {
    const { error } = await sb().from('najm_inbox_settings').upsert({ project_id: projectId, ai_on: st.ai_on, tone: st.tone.slice(0, 300), knowledge: st.knowledge.slice(0, 12000), away: st.away.slice(0, 500), hours: cleanHours(st.hours), route: st.route, alert_mins: Math.min(1440, Math.max(0, Math.round(st.alert_mins) || 0)), comments_ai: st.comments_ai, updated_at: new Date().toISOString() });
    say(!error, error ? t('لم تُحفظ الإعدادات.', 'Settings were not saved.') : t('حُفظت الإعدادات.', 'Settings saved.'));
  }
  async function addCanned() {
    const title = newCan.title.trim().slice(0, 60), body = newCan.body.trim().slice(0, 2000);
    if (!title || !body) return;
    const { data, error } = await sb().from('najm_inbox_canned').insert({ project_id: projectId, title, body }).select('id,title,body').single();
    if (error || !data) { say(false, t('لم يُحفظ الرد.', 'The reply was not saved.')); return; }
    setCanned((l) => [...l, data as Canned]); setNewCan({ title: '', body: '' });
  }
  async function removeCanned(id: number) {
    if (delCan !== id) { setDelCan(id); return; }
    setDelCan(null);
    const { error } = await sb().from('najm_inbox_canned').delete().eq('id', id).eq('project_id', projectId);
    if (!error) setCanned((l) => l.filter((x) => x.id !== id));
  }

  const loadCamps = useCallback(async () => { const { data } = await sb().rpc('najm_inbox_campaigns_list', { p_project: projectId }); setCamps((data as Campaign[]) || []); }, [projectId]);
  const campChannels = channels.filter((c) => c.active && CAMPAIGN_KINDS.includes(c.kind));
  const campCh = campChannels.find((c) => c.id === camp.channel) || campChannels[0];
  const campChId = campCh?.id || '';
  useEffect(() => {
    if (panel !== 'campaigns' || !campChId) { setReach(null); return; }
    let live = true;
    const h = setTimeout(() => { sb().rpc('najm_inbox_campaign_count', { p_channel: campChId, p_tag: camp.tag.trim() }).then(({ data, error }) => { if (live) setReach(error ? null : Number(data) || 0); }); }, 350);
    return () => { live = false; clearTimeout(h); };
  }, [panel, campChId, camp.tag]);
  useEffect(() => {
    if (panel !== 'campaigns' || !camps.some((c) => c.status === 'sending' || (c.status === 'scheduled' && new Date(c.scheduled_at).getTime() <= Date.now()))) return;
    const h = setInterval(loadCamps, 5000); return () => clearInterval(h);
  }, [panel, camps, loadCamps]);
  async function sendCampaign() {
    if (!campCh || campBusy) return;
    const when = camp.at ? new Date(camp.at) : null;
    if (when && (isNaN(when.getTime()) || when.getTime() < Date.now() - 60000)) { say(false, t('اختر وقتاً في المستقبل، أو اتركه فارغاً للإرسال الآن.', 'Pick a time in the future, or leave it empty to send now.')); return; }
    setCampBusy(true);
    const { data, error } = await sb().rpc('najm_inbox_campaign_create', { p_channel: campCh.id, p_name: camp.name.trim(), p_body: camp.body.trim(), p_template: campCh.kind === 'whatsapp' ? { name: camp.tpl.trim(), lang: camp.lang.trim() } : null, p_tag: camp.tag.trim(), p_at: when ? when.toISOString() : null });
    const r = (data || {}) as { id?: string; total?: number; error?: string };
    const ERR: Record<string, [string, string]> = {
      INPUT: ['اكتب اسماً للحملة ونص الرسالة (حتى 2000 حرف).', 'Give the campaign a name and a message (up to 2000 characters).'],
      TEMPLATE: ['اكتب اسم القالب المعتمد كما هو في ميتا (حروف إنجليزية صغيرة وأرقام وشرطة سفلية) ورمز لغته مثل ar أو en_US.', 'Write the approved template name exactly as in Meta (lowercase letters, digits, underscore) and its language code, like ar or en_US.'],
      DAILY_LIMIT: ['الحد خمس حملات في اليوم لكل مشروع.', 'The limit is five campaigns a day per project.'],
      EMPTY: ['لا يوجد عملاء تصلهم هذه الحملة الآن.', 'No customers can receive this campaign right now.'],
      CHANNEL: ['هذه القناة غير متصلة.', 'This channel is not connected.'],
    };
    if (error || r.error || !r.id) { setCampBusy(false); const e = ERR[r.error || '']; say(false, e ? t(e[0], e[1]) : error && /FORBIDDEN/.test(error.message) ? t('الحملات لصاحب المشروع والمحررين فقط.', 'Campaigns are for the owner and editors only.') : t('لم تُنشأ الحملة. حاول مرة أخرى.', 'The campaign was not created. Try again.')); return; }
    if (!when) await fetch('/api/inbox/campaigns', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ project: projectId }) }).catch(() => null);
    setCampBusy(false); setCamp({ ...camp, name: '', body: '', at: '' });
    say(true, when ? t(`جُدولت الحملة لـ ${r.total} عميل.`, `Scheduled for ${r.total} customers.`) : t(`بدأ الإرسال إلى ${r.total} عميل.`, `Sending to ${r.total} customers started.`));
    loadCamps();
  }
  async function cancelCampaign(c: Campaign) {
    if (cancelAsk !== c.id) { setCancelAsk(c.id); return; }
    setCancelAsk('');
    const { data, error } = await sb().rpc('najm_inbox_campaign_cancel', { p_campaign: c.id });
    say(!error && data === true, !error && data === true ? t('أُوقفت الحملة. ما أُرسل منها لا يُسترجع.', 'Campaign stopped. What was already sent cannot be recalled.') : t('لم تتوقف.', 'It was not stopped.'));
    loadCamps();
  }
  const campStatus = (c: Campaign) => c.status === 'done' ? t('انتهت', 'Finished') : c.status === 'canceled' ? t('أُوقفت', 'Stopped') : c.status === 'sending' ? t('تُرسل الآن', 'Sending') : new Date(c.scheduled_at).getTime() > Date.now() ? t('مجدولة ', 'Scheduled ') + new Date(c.scheduled_at).toLocaleString(ar ? 'ar-EG-u-nu-latn' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : t('تبدأ خلال دقائق', 'Starts within minutes');
  const loadReport = useCallback(async (days: number) => {
    setRepDays(days);
    const { data, error } = await sb().rpc('najm_inbox_report', { p_project: projectId, p_days: days });
    if (error || !data) { setReport(null); return; }
    setReport(data as InboxReport);
  }, [projectId]);
  function downloadReport() {
    if (!report) return;
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([reportCsv(report)], { type: 'text/csv;charset=utf-8' }));
    a.download = `conversations-${report.days}d.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  const curId = cur?.id || '';
  useEffect(() => {
    if (!curId) { setAudit([]); return; }
    let live = true;
    sb().from('najm_inbox_audit').select('id,actor,action,detail,created_at').eq('conv_id', curId).order('id', { ascending: false }).limit(8)
      .then(({ data }) => { if (live) setAudit((data as Audit[]) || []); });
    return () => { live = false; };
  }, [curId, cur?.mode, cur?.assignee, cur?.status]);
  const auditLine = (a: Audit) => {
    const who = a.actor ? (a.actor === me ? t('أنت', 'You') : a.actor) : t('النظام', 'System');
    if (a.action === 'mode') return who + ': ' + (a.detail === 'human' ? t('حُوّلت إلى الفريق', 'handed to the team') : t('أعيدت إلى المساعد', 'returned to the assistant'));
    if (a.action === 'assign') return who + ': ' + (a.detail ? t('أُسندت إلى ', 'assigned to ') + (a.detail === me ? t('أنت', 'you') : a.detail) : t('أُزيل الإسناد', 'unassigned'));
    return who + ': ' + (a.detail === 'closed' ? t('أُغلقت', 'closed') : t('فُتحت', 'opened'));
  };
  const loadChannels = useCallback(async () => { const { data } = await sb().rpc('najm_inbox_channels_list', { p_project: projectId }); setChannels((data as Channel[]) || []); }, [projectId]);
  async function channelCall(action: string, extra: Record<string, unknown> = {}) {
    setChBusy(action);
    const r = await fetch('/api/inbox/channels', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ project: projectId, action, ...extra }) }).then((x) => x.json()).catch(() => ({ error: 'NETWORK' }));
    setChBusy('');
    const ERR: Record<string, [string, string]> = {
      TG_TOKEN: ['الرمز غير صحيح. انسخه كما هو من BotFather.', 'The token is not valid. Copy it exactly from BotFather.'],
      TAKEN: ['هذا البوت مربوط بمشروع آخر. افصله هناك أولاً.', 'This bot is connected to another project. Disconnect it there first.'],
      TG_HOOK: ['تحقق تيليجرام من الرمز لكنه لم يقبل الربط. حاول بعد دقيقة.', 'Telegram accepted the token but refused the link. Try again in a minute.'],
      EDITORS_ONLY: ['ربط القنوات لصاحب المشروع والمحررين فقط.', 'Only the owner and editors can connect channels.'],
      RATE: ['محاولات كثيرة. انتظر قليلاً.', 'Too many attempts. Wait a little.'],
      META_INPUT: ['البيانات ناقصة أو بصيغة غير صحيحة. راجع الحقول.', 'Some fields are missing or malformed.'],
      META_TOKEN: ['رفضت ميتا الرمز أو المعرّف. تأكد أنه رمز دائم بصلاحيات المراسلة.', 'Meta refused the token or the id. Make sure it is a permanent token with messaging permissions.'],
      META_SECRET: ['سر التطبيق لا يخص التطبيق الذي أصدر الرمز.', 'The app secret does not belong to the app that issued the token.'],
      META_NO_IG: ['هذه الصفحة غير مربوطة بحساب إنستغرام احترافي.', 'This Page is not linked to a professional Instagram account.'],
      META_UNREACHABLE: ['تعذر الوصول إلى ميتا الآن. حاول بعد دقيقة.', 'Meta could not be reached. Try again in a minute.'],
    };
    if (r.error || r.ok === false) { const e = ERR[r.error as string]; say(false, e ? t(e[0], e[1]) : t('لم يتم. حاول مرة أخرى.', 'It did not work. Try again.')); return null; }
    await loadChannels();
    return r as { ok: true; id?: string; name?: string };
  }
  async function connectTelegram() {
    const r = await channelCall('telegram', { token: tgToken.trim() });
    if (r) { setTgToken(''); say(true, t(`تم ربط البوت ${r.name || ''}. كل رسالة تصله تظهر هنا.`, `Bot ${r.name || ''} connected. Every message it gets appears here.`)); }
  }
  async function connectMeta() {
    const r = await channelCall('meta', { kind: meta.kind, token: meta.token.trim(), app_secret: meta.secret.trim(), phone_id: meta.phone.trim() }) as { id?: string; hook?: string; verify?: string; subscribed?: boolean } | null;
    if (!r?.id) return;
    setMeta({ ...meta, token: '', secret: '', phone: '' });
    setHook({ id: r.id, url: r.hook || '', verify: r.verify || '' });
    say(true, r.subscribed === false ? t('حُفظت القناة، لكن الصفحة لم تشترك في التطبيق. أضف صلاحية pages_manage_metadata ثم أعد الربط.', 'Saved, but the Page did not subscribe to the app. Add pages_manage_metadata and connect again.') : t('حُفظت القناة. بقيت خطوة واحدة: الصق العنوان ورمز التحقق في تطبيقك على ميتا.', 'Saved. One step left: paste the address and verify token into your Meta app.'));
  }
  async function showHook(c: Channel) {
    if (hook?.id === c.id) { setHook(null); return; }
    const r = await channelCall('hook', { channel: c.id }) as { hook?: string; verify?: string } | null;
    if (r?.hook) setHook({ id: c.id, url: r.hook, verify: r.verify || '' });
  }
  const copy = (v: string) => navigator.clipboard?.writeText(v).then(() => say(true, t('نُسخ.', 'Copied.')), () => say(false, t('لم يُنسخ. انسخه يدوياً.', 'Not copied. Copy it by hand.')));
  async function disconnect(c: Channel) {
    if (offAsk !== c.id) { setOffAsk(c.id); return; }
    setOffAsk('');
    if (await channelCall('off', { channel: c.id })) say(true, t('فُصلت القناة. المحادثات السابقة باقية.', 'Channel disconnected. Earlier conversations stay.'));
  }
  const widget = channels.find((c) => c.kind === 'widget' && c.active);
  const snippet = widget && typeof window !== 'undefined' ? `<script src="${window.location.origin}/najm-widget.js" data-id="${widget.id}" defer></script>` : '';

  if (off) return <div className="db-main"><p className="muted">{t('المحادثات غير مفعّلة بعد على هذا الخادم.', 'Conversations are not switched on yet.')}</p></div>;
  if (!convs) return <div className="db-main"><p className="muted">{t('جارٍ التحميل…', 'Loading…')}</p></div>;

  const FILTERS: [Filter, string, string][] = [['open', 'المفتوحة', 'Open'], ['team', 'عند الفريق', 'With the team'], ['mine', 'لي', 'Mine'], ['closed', 'المغلقة', 'Closed']];
  const who = (m: Msg) => m.sender === 'ai' ? t('المساعد', 'Assistant') : m.sender === 'agent' ? (m.author === me ? t('أنت', 'You') : m.author.split('@')[0]) : m.sender === 'system' ? t('تلقائي', 'Automatic') : '';

  return (
    <div className="db-main">
      <div className="db-tools">
        <span className="muted">{t('كل ما يكتبه عملاؤك في مكان واحد. المساعد يرد عنك، وحين ترد أنت تصبح المحادثة لك حتى تعيدها له.', 'Everything your customers write, in one place. The assistant answers for you; once you answer, the conversation is yours until you give it back.')}</span>
        <button className="btn btn-ghost sm" style={{ marginInlineStart: 'auto' }} onClick={() => { if (panel !== 'report') loadReport(repDays); setPanel(panel === 'report' ? 'none' : 'report'); }}><BarChart3 size={14} /> {t('التقرير', 'Report')}</button>
        <button className="btn btn-ghost sm" onClick={() => { if (panel !== 'campaigns') loadCamps(); setPanel(panel === 'campaigns' ? 'none' : 'campaigns'); }}><Megaphone size={14} /> {t('الحملات', 'Campaigns')}</button>
        <button className="btn btn-ghost sm" onClick={() => setPanel(panel === 'channels' ? 'none' : 'channels')}><Plug size={14} /> {t('القنوات', 'Channels')}</button>
        <button className="btn btn-ghost sm" onClick={() => setPanel(panel === 'settings' ? 'none' : 'settings')}><Settings2 size={14} /> {t('إعدادات المساعد والردود', 'Assistant and replies')}</button>
      </div>
      {flash && <p className={flash.ok ? 'ibx-ok' : 'ibx-err'} role="status">{flash.text}</p>}
      {waiting > 0 && <p className="ibx-wait">{t(`${waiting} محادثة تنتظر رد الفريق.`, `${waiting} conversation(s) waiting for the team.`)}</p>}

      {panel === 'report' && (
        <div className="ibx-set">
          <div className="ibx-rephead">
            <h4 style={{ margin: 0 }}>{t('تقرير خدمة العملاء', 'Customer service report')}</h4>
            <div className="ibx-filters" role="tablist" style={{ padding: 0 }}>
              {[7, 30, 90].map((d) => <button key={d} role="tab" aria-selected={repDays === d} className={repDays === d ? 'on' : ''} onClick={() => loadReport(d)}>{t(`آخر ${d} يوماً`, `Last ${d} days`)}</button>)}
            </div>
            {report && <button className="btn btn-ghost sm" onClick={downloadReport}><Download size={13} /> {t('نزّل ملف CSV', 'Download CSV')}</button>}
          </div>
          {!report && <p className="muted" style={{ margin: 0 }}>{t('لا توجد بيانات لعرضها الآن.', 'Nothing to show right now.')}</p>}
          {report && report.convs_active === 0 && <p className="muted" style={{ margin: 0 }}>{t('لم تصل محادثات في هذه المدة.', 'No conversations in this period.')}</p>}
          {report && report.convs_active > 0 && <>
            <div className="ibx-tiles">
              <div><b>{report.convs_active}</b><span>{t('محادثات نشطة', 'Active conversations')}</span></div>
              <div><b>{report.convs_new}</b><span>{t('عملاء جدد', 'New customers')}</span></div>
              <div><b>{aiShare(report)}%</b><span>{t('أنهاها المساعد وحده', 'Finished by the assistant alone')}</span></div>
              <div><b>{report.handoffs}</b><span>{t('حُوّلت إلى الفريق', 'Handed to the team')}</span></div>
              <div><b>{report.reply_team.n ? fmtSecs(report.reply_team.median, ar) : t('لا عينة', 'No sample')}</b><span>{t('وسيط زمن رد الفريق', 'Team median reply time')}</span></div>
              <div><b>{report.reply_ai.n ? fmtSecs(report.reply_ai.median, ar) : t('لا عينة', 'No sample')}</b><span>{t('وسيط زمن رد المساعد', 'Assistant median reply time')}</span></div>
              <div><b>{report.closed}</b><span>{t('أُغلقت', 'Closed')}</span></div>
              <div><b>{report.waiting_now}</b><span>{t('تنتظر الفريق الآن', 'Waiting for the team now')}</span></div>
            </div>
            <p className="muted" style={{ margin: 0 }}>{t(`رسائل العملاء ${report.msgs_in}، ردود المساعد ${report.msgs_ai}، ردود الفريق ${report.msgs_team}، ردود تلقائية (خارج الدوام) ${autoReplies(report)}`, `Customer messages ${report.msgs_in}, assistant answers ${report.msgs_ai}, team answers ${report.msgs_team}, automatic (out of hours) ${autoReplies(report)}`)}{report.failed ? t(`، لم تصل ${report.failed}`, `, not delivered ${report.failed}`) : ''}{peakHour(report.by_hour) >= 0 ? t(`. ساعة الذروة ${peakHour(report.by_hour)}:00 بتوقيت القاهرة.`, `. Peak hour ${peakHour(report.by_hour)}:00 Cairo time.`) : '.'}</p>
            <h4>{t('رسائل العملاء حسب الساعة', 'Customer messages by hour')}</h4>
            <div className="ibx-hoursbar" role="img" aria-label={t('توزيع رسائل العملاء على ساعات اليوم', 'Customer messages across the hours of the day')}>
              {report.by_hour.map((c, h) => { const max = Math.max(1, ...report.by_hour); return <i key={h} title={`${h}:00 · ${c}`} style={{ height: Math.max(3, Math.round((c / max) * 56)) + 'px', opacity: c ? 1 : 0.25 }} />; })}
            </div>
            <div className="ibx-hourslbl" dir="ltr"><span>0</span><span>6</span><span>12</span><span>18</span><span>23</span></div>
            {report.by_channel.length > 0 && <><h4>{t('حسب القناة', 'By channel')}</h4>
              <table className="ibx-table"><tbody>{report.by_channel.map((c, i) => <tr key={i}><td>{t(...(CHANNEL_LABEL[c.kind as ChannelKind] || [c.kind, c.kind]))} <span dir="ltr" className="muted">{c.kind === 'widget' || c.kind === 'site' ? '' : c.name}</span></td><td>{c.convs} {t('محادثة', 'conversations')}</td></tr>)}</tbody></table></>}
            {report.by_agent.length > 0 && <><h4>{t('حسب عضو الفريق', 'By team member')}</h4>
              <table className="ibx-table"><thead><tr><th>{t('العضو', 'Member')}</th><th>{t('ردود', 'Answers')}</th><th>{t('محادثات', 'Conversations')}</th><th>{t('متوسط زمن الرد', 'Average reply time')}</th></tr></thead>
                <tbody>{report.by_agent.map((a) => <tr key={a.who}><td dir="ltr">{a.who}</td><td>{a.replies}</td><td>{a.convs}</td><td>{fmtSecs(a.avg, ar)}</td></tr>)}</tbody></table></>}
          </>}
        </div>
      )}

      {panel === 'campaigns' && (
        <div className="ibx-set">
          <h4 style={{ margin: 0 }}>{t('حملة جديدة', 'New campaign')}</h4>
          <p className="muted" style={{ margin: 0 }}>{t('رسالة واحدة إلى العملاء الذين سبق أن راسلوك على قناة واحدة. من يطلب إيقاف الرسائل لا تصله.', 'One message to the customers who already wrote to you on one channel. Anyone who asks to stop is left out.')}</p>
          {campChannels.length === 0 && <p className="muted" style={{ margin: 0 }}>{t('اربط أولاً تيليجرام أو واتساب أو ماسنجر أو إنستغرام من «القنوات».', 'First connect Telegram, WhatsApp, Messenger or Instagram from Channels.')}</p>}
          {campCh && <>
            <div className="ibx-meta">
              <label>{t('القناة', 'Channel')}<select value={campCh.id} onChange={(e) => setCamp({ ...camp, channel: e.target.value })}>{campChannels.map((c) => <option key={c.id} value={c.id}>{t(...CHANNEL_LABEL[c.kind])} {c.name}</option>)}</select></label>
              <label>{t('اسم الحملة (لك فقط)', 'Campaign name (only you see it)')}<input dir="auto" value={camp.name} maxLength={80} onChange={(e) => setCamp({ ...camp, name: e.target.value })} /></label>
              <label>{t('لمن يحمل الوسم (اختياري)', 'Only customers with the tag (optional)')}<input dir="auto" value={camp.tag} maxLength={40} onChange={(e) => setCamp({ ...camp, tag: e.target.value })} /></label>
              <label>{t('وقت الإرسال (فارغ = الآن)', 'Send time (empty = now)')}<input type="datetime-local" value={camp.at} onChange={(e) => setCamp({ ...camp, at: e.target.value })} /></label>
            </div>
            {campCh.kind === 'whatsapp' && <>
              <p className="muted" style={{ margin: 0 }}>{t('واتساب لا يسمح بحملة إلا بقالب معتمد في حسابك على ميتا، وبلا متغيرات. اكتب اسمه ولغته، وضع نصه في الخانة لتراه في المحادثات.', 'WhatsApp allows a campaign only with a template approved in your Meta account, without variables. Write its name and language, and put its text below so you see it in conversations.')}</p>
              <div className="ibx-meta">
                <label>{t('اسم القالب', 'Template name')}<input dir="ltr" value={camp.tpl} maxLength={200} onChange={(e) => setCamp({ ...camp, tpl: e.target.value })} placeholder="offer_december" /></label>
                <label>{t('رمز اللغة', 'Language code')}<input dir="ltr" value={camp.lang} maxLength={5} onChange={(e) => setCamp({ ...camp, lang: e.target.value })} placeholder="ar" /></label>
              </div>
            </>}
            {(campCh.kind === 'messenger' || campCh.kind === 'instagram') && <p className="muted" style={{ margin: 0 }}>{t('ميتا تسمح هنا بمراسلة من كتب لك خلال آخر 24 ساعة فقط، فالحملة تصل لهؤلاء وحدهم.', 'Meta lets you message only people who wrote in the last 24 hours here, so the campaign reaches only them.')}</p>}
            <label>{t('نص الرسالة', 'Message')}<textarea dir="auto" rows={4} maxLength={2000} value={camp.body} onChange={(e) => setCamp({ ...camp, body: e.target.value })} /></label>
            <div className="ibx-rephead">
              <span className="muted">{reach === null ? t('جارٍ حساب عدد المستلمين…', 'Counting recipients…') : t(`تصل الآن إلى ${reach} عميل`, `Reaches ${reach} customers now`)}</span>
              <button className="btn btn-primary sm" disabled={campBusy || !reach || !camp.name.trim() || !camp.body.trim() || (campCh.kind === 'whatsapp' && !camp.tpl.trim())} onClick={sendCampaign}>{campBusy ? t('لحظة…', 'One moment…') : camp.at ? t('جدول الحملة', 'Schedule') : t('أرسل الآن', 'Send now')}</button>
            </div>
          </>}
          {camps.length > 0 && <><h4>{t('الحملات السابقة', 'Earlier campaigns')}</h4>
            <table className="ibx-table"><thead><tr><th>{t('الحملة', 'Campaign')}</th><th>{t('الحالة', 'Status')}</th><th>{t('وصلت', 'Sent')}</th><th>{t('لم تصل', 'Failed')}</th><th>{t('ردّوا', 'Replied')}</th><th /></tr></thead>
              <tbody>{camps.map((c) => <tr key={c.id}><td><b dir="auto">{c.name}</b><br /><span className="muted">{t(...CHANNEL_LABEL[c.kind])}{c.tag ? ' · ' + c.tag : ''}</span></td><td>{campStatus(c)}</td><td>{c.sent} / {c.total}</td><td>{c.failed}</td><td>{c.replied}</td>
                <td>{(c.status === 'scheduled' || c.status === 'sending') && <button className="btn btn-ghost sm" onClick={() => cancelCampaign(c)}>{cancelAsk === c.id ? t('تأكيد الإيقاف', 'Confirm') : t('أوقف', 'Stop')}</button>}</td></tr>)}</tbody></table>
            <p className="muted" style={{ margin: 0 }}>{t('«ردّوا» = من كتب خلال ثلاثة أيام بعد استلام الرسالة. القنوات لا تخبرنا من قرأ، فلا نعرض رقماً للقراءة.', 'Replied = wrote within three days after receiving it. The channels do not tell us who read it, so no read number is shown.')}</p></>}
        </div>
      )}

      {panel === 'channels' && (
        <div className="ibx-set">
          <h4 style={{ margin: 0 }}>{t('القنوات المتصلة', 'Connected channels')}</h4>
          <div className="ibx-can"><div><b>{t('دردشة الموقع', 'Site chat')}</b><p>{published ? t('تعمل تلقائياً في موقعك المنشور على نجم.', 'Works automatically on your published Najm site.') : t('تبدأ تلقائياً حين تنشر موقعك.', 'Starts automatically when you publish your site.')}</p></div></div>
          {channels.filter((c) => c.kind !== 'site' && c.kind !== 'widget').map((c) => (
            <div key={c.id} className="ibx-can">
              <div><b>{t(...CHANNEL_LABEL[c.kind])} <span dir="ltr">{c.name}</span></b><p>{c.active ? t('متصلة', 'Connected') : t('مفصولة. محادثاتها السابقة باقية للقراءة.', 'Disconnected. Its earlier conversations stay readable.')}</p></div>
              {c.active && (c.kind === 'whatsapp' || c.kind === 'messenger' || c.kind === 'instagram') && <button className="btn btn-ghost sm" disabled={!!chBusy} onClick={() => showHook(c)}>{t('بيانات الربط', 'Webhook')}</button>}
              {c.active && <button className="btn btn-ghost sm" disabled={!!chBusy} onClick={() => disconnect(c)}>{offAsk === c.id ? t('تأكيد الفصل', 'Confirm') : t('افصل', 'Disconnect')}</button>}
            </div>
          ))}
          {hook && <div className="ibx-hook">
            <b>{t('الصق هذين في تطبيقك على ميتا (Webhooks) ثم اشترك في حقل messages', 'Paste these two into your Meta app (Webhooks), then subscribe to the messages field')}</b>
            <label>{t('عنوان الاستقبال (Callback URL)', 'Callback URL')}</label>
            <div className="ibx-code"><code dir="ltr">{hook.url}</code><button className="btn btn-ghost sm" onClick={() => copy(hook.url)}><Copy size={13} /> {t('انسخ', 'Copy')}</button></div>
            <label>{t('رمز التحقق (Verify token)', 'Verify token')}</label>
            <div className="ibx-code"><code dir="ltr">{hook.verify}</code><button className="btn btn-ghost sm" onClick={() => copy(hook.verify)}><Copy size={13} /> {t('انسخ', 'Copy')}</button></div>
          </div>}
          <h4>{t('نافذة دردشة لأي موقع آخر تملكه', 'Chat window for any other website you own')}</h4>
          {!widget && <div><button className="btn btn-ghost sm" disabled={!!chBusy} onClick={() => channelCall('widget')}>{chBusy === 'widget' ? t('جارٍ الإنشاء…', 'Creating…') : t('أنشئ النافذة', 'Create the window')}</button></div>}
          {widget && <>
            <p className="muted" style={{ margin: 0 }}>{t('الصق هذا السطر قبل نهاية الصفحة في موقعك. يمكنك تغيير اللون بإضافة data-color="#0F766E".', 'Paste this line before the end of the page on your site. Change the colour by adding data-color="#0F766E".')}</p>
            <div className="ibx-code"><code dir="ltr">{snippet}</code><button className="btn btn-ghost sm" onClick={() => { navigator.clipboard?.writeText(snippet).then(() => say(true, t('نُسخ السطر.', 'Copied.')), () => say(false, t('لم يُنسخ. انسخه يدوياً.', 'Not copied. Copy it by hand.'))); }}><Copy size={13} /> {t('انسخ', 'Copy')}</button></div>
          </>}
          <h4>{t('تيليجرام', 'Telegram')}</h4>
          <ol className="ibx-steps">
            <li>{t('افتح تيليجرام وابحث عن BotFather، ثم أرسل له /newbot واتبع ما يطلبه لتسمية بوت نشاطك.', 'Open Telegram, find BotFather, send /newbot and follow it to name your business bot.')}</li>
            <li>{t('انسخ الرمز الذي يعطيك إياه (يبدأ بأرقام ثم نقطتين).', 'Copy the token it gives you (digits, then a colon).')}</li>
            <li>{t('الصقه هنا واضغط «اربط». بعدها كل من يراسل البوت تصل رسالته إلى هذا الصندوق ويرد عليه المساعد.', 'Paste it here and press Connect. From then on every message to the bot lands here and the assistant answers.')}</li>
          </ol>
          <div className="ibx-code">
            <input dir="ltr" type="password" autoComplete="off" spellCheck={false} value={tgToken} onChange={(e) => setTgToken(e.target.value)} placeholder="123456789:AA…" aria-label={t('رمز البوت', 'Bot token')} />
            <button className="btn btn-primary sm" disabled={!tgToken.trim() || !!chBusy} onClick={connectTelegram}>{chBusy === 'telegram' ? t('جارٍ الربط…', 'Connecting…') : t('اربط', 'Connect')}</button>
          </div>
          <p className="muted" style={{ margin: 0 }}>{t('الرمز يُحفظ في الخادم فقط ولا يظهر بعد الحفظ.', 'The token is kept on the server only and is never shown again.')}</p>
          {offer.tiktok && <>
            <h4>{t('تيك توك', 'TikTok')}</h4>
            <p className="muted" style={{ margin: 0 }}>{t('لحسابات الأعمال على تيك توك (خارج أوروبا وبريطانيا). بعد الربط تصل الرسائل الخاصة إلى هذا الصندوق. تيك توك يسمح بالرد خلال 48 ساعة من آخر رسالة للعميل، ولا يسمح ببدء محادثة.', 'For TikTok Business accounts (outside Europe and the UK). After connecting, private messages land here. TikTok allows answers within 48 hours of the customer’s last message and does not allow starting a conversation.')}</p>
            <div><a className="btn btn-primary sm" href={`/api/inbox/oauth/tiktok?project=${projectId}`}>{t('اربط حساب تيك توك', 'Connect a TikTok account')}</a></div>
          </>}
          {offer.x && <>
            <h4>{t('إكس (تويتر)', 'X (Twitter)')}</h4>
            <p className="muted" style={{ margin: 0 }}>{t('بعد الربط تصل هنا خلال دقائق المنشورات التي تذكر حسابك ورسائله الخاصة، وتردّ من هنا. الرد على منشور يظهر علناً تحته وحدّه 280 حرفاً. المحادثات التي نقلها إكس إلى المحادثة المشفّرة لا تظهر لأي تطبيق خارجي، فتبقى داخل إكس.', 'After connecting, posts that mention your account and its private messages land here within minutes, and you answer from here. A reply to a post is public and limited to 280 characters. Conversations X moved to its encrypted chat are not visible to any outside app, so they stay inside X.')}</p>
            <div><a className="btn btn-primary sm" href={`/api/inbox/oauth/x?project=${projectId}`}>{t('اربط حساب إكس', 'Connect an X account')}</a></div>
          </>}
          {offer.youtube && <>
            <h4>{t('يوتيوب', 'YouTube')}</h4>
            <p className="muted" style={{ margin: 0 }}>{t('يوتيوب ليس فيه رسائل خاصة. نربط قناتك لتصل تعليقات فيديوهاتك إلى هذا الصندوق خلال دقائق، وتردّ عليها من هنا باسم القناة. التعليقات السابقة للربط لا تُستورد.', 'YouTube has no private messages. Connect your channel and the comments on your videos land here within minutes, and you answer them from here as the channel. Comments written before connecting are not imported.')}</p>
            <div><a className="btn btn-primary sm" href={`/api/inbox/oauth/youtube?project=${projectId}`}>{t('اربط قناة يوتيوب', 'Connect a YouTube channel')}</a></div>
          </>}
          <h4>{t('واتساب وماسنجر وإنستغرام', 'WhatsApp, Messenger and Instagram')}</h4>
          <p className="muted" style={{ margin: 0 }}>{t('الربط الآن عبر تطبيقك أنت على منصة ميتا للمطورين (developers.facebook.com). الربط بضغطة واحدة يأتي لاحقاً.', 'For now you connect through your own app on Meta for Developers (developers.facebook.com). One-click connect comes later.')}</p>
          <div className="ibx-filters" role="tablist">
            {(['whatsapp', 'messenger', 'instagram'] as const).map((k) => <button key={k} role="tab" aria-selected={meta.kind === k} className={meta.kind === k ? 'on' : ''} onClick={() => setMeta({ ...meta, kind: k })}>{t(...CHANNEL_LABEL[k])}</button>)}
          </div>
          <ol className="ibx-steps">
            <li>{t('أنشئ تطبيقاً من نوع Business في ميتا للمطورين، وأضف إليه منتج ', 'Create a Business app on Meta for Developers and add the product ')}{meta.kind === 'whatsapp' ? 'WhatsApp' : meta.kind === 'messenger' ? 'Messenger' : 'Instagram'}.</li>
            <li>{meta.kind === 'whatsapp' ? t('من إعدادات واتساب انسخ «Phone number ID»، وأنشئ رمزاً دائماً لمستخدم نظام بصلاحية whatsapp_business_messaging.', 'From the WhatsApp setup copy the Phone number ID, and create a permanent system-user token with whatsapp_business_messaging.') : meta.kind === 'messenger' ? t('أنشئ رمز الصفحة (Page access token) بصلاحيتي pages_messaging و pages_manage_metadata.', 'Generate the Page access token with pages_messaging and pages_manage_metadata.') : t('اربط حساب إنستغرام الاحترافي بصفحتك، ثم أنشئ رمز الصفحة بصلاحيات instagram_manage_messages و pages_manage_metadata.', 'Link the professional Instagram account to your Page, then generate the Page token with instagram_manage_messages and pages_manage_metadata.')}</li>
            <li>{t('انسخ «App secret» من إعدادات التطبيق الأساسية، ثم املأ الحقول واضغط «اربط».', 'Copy the App secret from the app’s basic settings, fill the fields and press Connect.')}</li>
            <li>{t('سنعطيك عنواناً ورمز تحقق تلصقهما في قسم Webhooks بتطبيقك. بعدها تصل الرسائل إلى هذا الصندوق.', 'We then give you an address and a verify token to paste into Webhooks in your app. Messages then land here.')}</li>
            {meta.kind !== 'whatsapp' && <li>{meta.kind === 'messenger' ? t('للتعليقات أيضاً (اختياري): أضف للرمز صلاحيات pages_read_engagement و pages_read_user_content و pages_manage_engagement، وفعّل حقل feed في Webhooks.', 'For comments too (optional): add pages_read_engagement, pages_read_user_content and pages_manage_engagement to the token, and turn on the feed field in Webhooks.') : t('للتعليقات أيضاً (اختياري): أضف للرمز صلاحيتي instagram_manage_comments و pages_read_engagement، وفعّل حقل comments لإنستغرام في Webhooks.', 'For comments too (optional): add instagram_manage_comments and pages_read_engagement to the token, and turn on the Instagram comments field in Webhooks.')}</li>}
          </ol>
          <div className="ibx-meta">
            {meta.kind === 'whatsapp' && <input dir="ltr" inputMode="numeric" autoComplete="off" value={meta.phone} onChange={(e) => setMeta({ ...meta, phone: e.target.value })} placeholder="Phone number ID" aria-label="Phone number ID" />}
            <input dir="ltr" type="password" autoComplete="off" spellCheck={false} value={meta.token} onChange={(e) => setMeta({ ...meta, token: e.target.value })} placeholder={meta.kind === 'whatsapp' ? 'Access token' : 'Page access token'} aria-label="Access token" />
            <input dir="ltr" type="password" autoComplete="off" spellCheck={false} value={meta.secret} onChange={(e) => setMeta({ ...meta, secret: e.target.value })} placeholder="App secret" aria-label="App secret" />
            <button className="btn btn-primary sm" disabled={!meta.token.trim() || !meta.secret.trim() || (meta.kind === 'whatsapp' && !meta.phone.trim()) || !!chBusy} onClick={connectMeta}>{chBusy === 'meta' ? t('جارٍ الربط…', 'Connecting…') : t('اربط', 'Connect')}</button>
          </div>
          <p className="muted" style={{ margin: 0 }}>{t('ميتا تسمح بالرد خلال 24 ساعة من آخر رسالة للعميل. بعدها يلزم قالب معتمد.', 'Meta allows replies within 24 hours of the customer’s last message. After that an approved template is required.')}</p>
        </div>
      )}

      {panel === 'settings' && (
        <div className="ibx-set">
          <label className="ibx-check"><input type="checkbox" checked={st.ai_on} onChange={(e) => setSt({ ...st, ai_on: e.target.checked })} /> {t('المساعد يرد على العملاء تلقائياً', 'The assistant answers customers automatically')}</label>
          <label className="ibx-check"><input type="checkbox" checked={st.comments_ai} onChange={(e) => setSt({ ...st, comments_ai: e.target.checked })} /> {t('المساعد يرد أيضاً على التعليقات العامة في إنستغرام وفيسبوك (رده يظهر للجميع تحت المنشور)', 'The assistant also answers public comments on Instagram and Facebook (its answer is visible to everyone under the post)')}</label>
          <label>{t('أسلوب الرد (اختياري)', 'Tone (optional)')}<input dir="auto" value={st.tone} maxLength={300} onChange={(e) => setSt({ ...st, tone: e.target.value })} placeholder={t('مثال: ودود ومختصر، بلهجة مصرية', 'Example: friendly and short')} /></label>
          <label>{t('ما يجب أن يعرفه المساعد: الأسعار، السياسات، إجابات الأسئلة المتكررة', 'What the assistant must know: prices, policies, answers to common questions')}<textarea dir="auto" rows={6} value={st.knowledge} maxLength={12000} onChange={(e) => setSt({ ...st, knowledge: e.target.value })} /></label>
          <label>{t('حين يحوّل المساعد محادثة إلى الفريق', 'When the assistant hands a conversation to the team')}
            <select value={st.route} onChange={(e) => setSt({ ...st, route: e.target.value === 'round_robin' ? 'round_robin' : 'none' })}>
              <option value="none">{t('تبقى بلا إسناد حتى يأخذها أحد', 'It stays unassigned until someone takes it')}</option>
              <option value="round_robin">{t('تُسند تلقائياً بالدور بين أعضاء الفريق', 'It is assigned in turn among the team members')}</option>
            </select></label>
          <label>{t('نبّهني بالبريد إذا انتظر عميل رد الفريق أكثر من (بالدقائق، 0 = بلا تنبيه)', 'Email me when a customer waits for the team longer than (minutes, 0 = no alert)')}
            <input type="number" inputMode="numeric" min={0} max={1440} value={st.alert_mins} onChange={(e) => setSt({ ...st, alert_mins: Math.min(1440, Math.max(0, Number(e.target.value) || 0)) })} style={{ maxWidth: 140 }} /></label>
          <label className="ibx-check"><input type="checkbox" checked={!!st.hours.on} onChange={(e) => setSt({ ...st, hours: { ...st.hours, on: e.target.checked } })} /> {t('للفريق ساعات عمل محددة', 'The team has working hours')}</label>
          {st.hours.on && (
            <div className="ibx-hours">
              <input type="time" value={st.hours.from} onChange={(e) => setSt({ ...st, hours: { ...st.hours, from: e.target.value } })} aria-label={t('من', 'From')} />
              <input type="time" value={st.hours.to} onChange={(e) => setSt({ ...st, hours: { ...st.hours, to: e.target.value } })} aria-label={t('إلى', 'To')} />
              {DAYS.map(([a, e], i) => { const on = (st.hours.days || []).includes(i); return <button key={i} type="button" className={'ibx-day' + (on ? ' on' : '')} aria-pressed={on} onClick={() => setSt({ ...st, hours: { ...st.hours, days: on ? (st.hours.days || []).filter((d) => d !== i) : [...(st.hours.days || []), i] } })}>{t(a, e)}</button>; })}
            </div>
          )}
          {st.hours.on && <label>{t('رسالة خارج ساعات العمل، تصل العميل مرة واحدة حين تكون المحادثة عند الفريق', 'Message outside working hours, sent once when the conversation is with the team')}<input dir="auto" value={st.away} maxLength={500} onChange={(e) => setSt({ ...st, away: e.target.value })} placeholder={t('مثال: وصلتنا رسالتك، وسنرد عليك صباحاً.', 'Example: we got your message and will answer in the morning.')} /></label>}
          <div><button className="btn btn-primary sm" onClick={saveSettings}><Check size={14} /> {t('احفظ الإعدادات', 'Save settings')}</button></div>
          <h4>{t('الردود الجاهزة', 'Saved replies')}</h4>
          {canned.map((c) => (
            <div key={c.id} className="ibx-can"><div><b dir="auto">{c.title}</b><p dir="auto">{c.body}</p></div><button className="btn btn-ghost sm" onClick={() => removeCanned(c.id)}><Trash2 size={13} /> {delCan === c.id ? t('تأكيد الحذف', 'Confirm delete') : t('حذف', 'Delete')}</button></div>
          ))}
          <div className="ibx-cannew">
            <input dir="auto" value={newCan.title} maxLength={60} onChange={(e) => setNewCan({ ...newCan, title: e.target.value })} placeholder={t('اسم قصير للرد', 'Short name')} />
            <textarea dir="auto" rows={2} value={newCan.body} maxLength={2000} onChange={(e) => setNewCan({ ...newCan, body: e.target.value })} placeholder={t('نص الرد', 'Reply text')} />
            <button className="btn btn-ghost sm" disabled={!newCan.title.trim() || !newCan.body.trim()} onClick={addCanned}>{t('أضف الرد', 'Add reply')}</button>
          </div>
        </div>
      )}

      <div className={'ibx' + (sel ? ' has-sel' : '')}>
        <aside className="ibx-list" aria-label={t('المحادثات', 'Conversations')}>
          <div className="ibx-filters">{FILTERS.map(([k, a, e]) => <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{t(a, e)}</button>)}</div>
          <input className="ibx-q" dir="auto" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('ابحث بالاسم أو النص أو الوسم', 'Search by name, text or tag')} />
          <div className="ibx-rows">
            {shown.length === 0 && <p className="muted ibx-empty">{convs.length === 0 ? (published ? t('لا محادثات بعد. أول رسالة يكتبها زائر في دردشة موقعك تظهر هنا.', 'No conversations yet. The first message a visitor writes in your site chat appears here.') : t('لا محادثات بعد. انشر موقعك لتبدأ دردشة الموقع، أو اربط قناة.', 'No conversations yet. Publish your site to start the site chat, or connect a channel.')) : t('لا شيء في هذا القسم.', 'Nothing here.')}</p>}
            {shown.map((c) => (
              <button key={c.id} className={'ibx-row' + (c.id === sel ? ' on' : '')} onClick={() => open(c)}>
                <span className="ibx-row-top"><b dir="auto">{nameOf(c)}</b><time>{ago(c.last_at, Date.now(), ar)}</time></span>
                <span className="ibx-row-txt" dir="auto">{c.last_by !== 'customer' ? '↩ ' : ''}{c.last_text}</span>
                <span className="ibx-row-meta">
                  <i>{t(...CHANNEL_LABEL[kindOf(c)])}</i>{isComment(c.contact?.external_id || '') && <i>{t('تعليق', 'Comment')}</i>}
                  <i className={c.mode === 'human' ? 'team' : ''}>{c.status === 'closed' ? t('مغلقة', 'Closed') : c.mode === 'human' ? t('الفريق', 'Team') : st.ai_on ? t('المساعد', 'Assistant') : t('المساعد متوقف', 'Assistant off')}</i>
                  {c.unread > 0 && <em>{c.unread}</em>}
                </span>
              </button>
            ))}
          </div>
        </aside>

        <section className="ibx-thread">
          {!cur && <p className="muted ibx-empty">{t('اختر محادثة لتقرأها وترد.', 'Pick a conversation to read and answer.')}</p>}
          {cur && (
            <>
              <header className="ibx-head">
                <button className="ibx-back" onClick={() => setSel(null)} aria-label={t('رجوع إلى القائمة', 'Back to the list')}><ArrowRight size={18} /></button>
                <div className="ibx-who"><b dir="auto">{nameOf(cur)}</b><small>{t(...CHANNEL_LABEL[kindOf(cur)])}{isComment(cur.contact?.external_id || '') ? t(' · تعليق عام، ردّك يظهر للجميع', ' · public comment, your answer is visible to all') : ''} · {cur.status === 'closed' ? t('مغلقة', 'Closed') : cur.mode === 'human' ? t('يرد الفريق', 'The team answers') : st.ai_on ? t('يرد المساعد', 'The assistant answers') : t('الرد التلقائي متوقف، فالرد عليك', 'Automatic answers are off: the answer is yours')}</small></div>
                <div className="ibx-acts">
                  {cur.status !== 'closed' && (cur.mode === 'ai'
                    ? <button className="btn btn-ghost sm" onClick={() => patch(cur.id, { mode: 'human', assignee: cur.assignee || me })}><UserRound size={14} /> {t('أرد أنا', 'I will answer')}</button>
                    : <button className="btn btn-ghost sm" onClick={() => patch(cur.id, { mode: 'ai', status: 'open', waiting_since: null })}><Bot size={14} /> {t('أعدها للمساعد', 'Back to the assistant')}</button>)}
                  {cur.status !== 'closed'
                    ? <button className="btn btn-ghost sm" onClick={() => patch(cur.id, { status: 'closed', closed_at: new Date().toISOString(), waiting_since: null, unread: 0 })}><Lock size={14} /> {t('أغلق', 'Close')}</button>
                    : <button className="btn btn-ghost sm" onClick={() => patch(cur.id, { status: 'open', closed_at: null })}><RotateCcw size={14} /> {t('أعد الفتح', 'Reopen')}</button>}
                </div>
              </header>
              {cur.summary && cur.mode === 'human' && <p className="ibx-sum" dir="auto"><b>{t('ملخص المساعد: ', 'Assistant summary: ')}</b>{cur.summary}</p>}
              <div className="ibx-msgs">
                {msgs.map((m) => (
                  <div key={m.id} className={'ibx-m ' + (m.dir === 'note' ? 'note' : m.sender === 'customer' ? 'in' : m.sender === 'system' ? 'sys' : 'out')}>
                    {m.dir === 'note' && <small><StickyNote size={11} /> {t('ملاحظة داخلية لا يراها العميل', 'Internal note, hidden from the customer')} · {m.author === me ? t('أنت', 'You') : m.author.split('@')[0]}</small>}
                    {m.dir !== 'note' && m.sender !== 'customer' && <small>{who(m)}{m.status === 'failed' ? ' · ' + t('لم تصل', 'not delivered') : ''}</small>}
                    {m.media && m.dir === 'in' && (m.media.type === 'image'
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <a href={`/api/inbox/media/${m.id}`} target="_blank" rel="noreferrer"><img className="ibx-media" src={`/api/inbox/media/${m.id}`} alt={t('صورة من العميل', 'Picture from the customer')} loading="lazy" /></a>
                      : m.media.type === 'audio' ? <audio className="ibx-media" controls preload="none" src={`/api/inbox/media/${m.id}`} />
                      : m.media.type === 'video' ? <video className="ibx-media" controls preload="none" src={`/api/inbox/media/${m.id}`} />
                      : <a className="btn sm" href={`/api/inbox/media/${m.id}`} target="_blank" rel="noreferrer">{t('افتح الملف', 'Open the file')}</a>)}
                    <p dir="auto">{m.body}</p>
                    <time>{new Date(m.created_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</time>
                  </div>
                ))}
                <div ref={end} />
              </div>
              <div className="ibx-side">
                <label>{t('المسؤول', 'Assignee')}
                  <select value={cur.assignee} onChange={(e) => patch(cur.id, { assignee: e.target.value })}>
                    <option value="">{t('بلا مسؤول', 'Nobody')}</option>
                    {[...new Set([...team, cur.assignee].filter(Boolean))].map((m) => <option key={m} value={m}>{m === me ? t('أنا', 'Me') : m}</option>)}
                  </select>
                </label>
                <label>{t('وسوم (افصل بفاصلة)', 'Tags (comma separated)')}<input dir="auto" key={cur.id + cur.tags.join()} defaultValue={cur.tags.join('، ')} onBlur={(e) => { const tags = cleanTags(e.target.value); if (tags.join() !== cur.tags.join()) patch(cur.id, { tags }); }} /></label>
                {cur.contact && <>
                  <label>{t('اسم العميل', 'Customer name')}<input dir="auto" key={'n' + cur.contact.id} defaultValue={cur.contact.name} maxLength={120} onBlur={(e) => { const v = e.target.value.trim(); if (cur.contact && v !== cur.contact.name) saveContact(cur.contact, { name: v }); }} /></label>
                  <label>{t('الهاتف', 'Phone')}<input dir="ltr" key={'p' + cur.contact.id} defaultValue={cur.contact.phone} maxLength={30} onBlur={(e) => { const v = e.target.value.trim(); if (cur.contact && v !== cur.contact.phone) saveContact(cur.contact, { phone: v }); }} /></label>
                  <label className="wide">{t('ملاحظات عن العميل', 'Notes about the customer')}<input dir="auto" key={'o' + cur.contact.id} defaultValue={cur.contact.notes} maxLength={2000} onBlur={(e) => { const v = e.target.value.trim(); if (cur.contact && v !== cur.contact.notes) saveContact(cur.contact, { notes: v }); }} /></label>
                </>}
                {cur.contact && <label className="wide ibx-check"><input type="checkbox" checked={!cur.contact.no_campaigns} onChange={(e) => saveContact(cur.contact!, { no_campaigns: !e.target.checked })} /> {t('تصله الحملات', 'Receives campaigns')}</label>}
                {audit.length > 0 && <div className="wide ibx-audit"><b>{t('سجل المحادثة', 'Conversation record')}</b>{audit.map((a) => <span key={a.id}>{auditLine(a)} <i>{ago(a.created_at, Date.now(), ar)}</i></span>)}</div>}
              </div>
              <form className={'ibx-compose' + (note ? ' note' : '')} onSubmit={(e) => { e.preventDefault(); send(); }}>
                <div className="ibx-compose-top">
                  <button type="button" className={!note ? 'on' : ''} onClick={() => setNote(false)}>{t('رد على العميل', 'Reply')}</button>
                  <button type="button" className={note ? 'on' : ''} onClick={() => setNote(true)}>{t('ملاحظة داخلية', 'Internal note')}</button>
                  {canned.length > 0 && !note && (
                    <select value="" onChange={(e) => { const c = canned.find((x) => String(x.id) === e.target.value); if (c) setText((v) => (v ? v + '\n' : '') + c.body); }} aria-label={t('رد جاهز', 'Saved reply')}>
                      <option value="">{t('رد جاهز…', 'Saved reply…')}</option>
                      {canned.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                    </select>
                  )}
                </div>
                <div className="ibx-compose-row">
                  <textarea dir="auto" rows={2} value={text} maxLength={4000} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); } }}
                    placeholder={note ? t('ملاحظة يراها فريقك فقط', 'A note only your team sees') : cur.mode === 'ai' ? t('اكتب ردك. إرساله ينقل المحادثة من المساعد إليك.', 'Write your answer. Sending it moves the conversation from the assistant to you.') : t('اكتب ردك', 'Write your answer')} />
                  <button className="btn btn-primary" disabled={busy || !text.trim()}><Send size={15} /> {busy ? t('يُرسل…', 'Sending…') : note ? t('احفظ', 'Save') : t('أرسل', 'Send')}</button>
                </div>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
