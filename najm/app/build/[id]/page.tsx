'use client';
import { branchRows, branchTitle, MAX_CHATS, likePattern, otherChatHits } from '@/lib/chatBranch';
import { INTENTS, INTENT_LABEL, REBUILD_RE, localIntent, type Intent } from '@/lib/intent';
import { withSafeHead, PREVIEW_NAV, PREVIEW_NEEDS, needsOf, ownerNeedText } from '@/lib/safeRuntime';
import { rewriteImages } from '@/lib/images';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Toggles } from '@/components/Header';
import { Star } from '@/components/Logo';
import { NajmChar } from '@/components/NajmChar';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import { creditsFor, liveCost } from '@/lib/models';
import { AccountBar } from '@/components/AccountBar';
import { LiveTogether } from '@/components/LiveTogether';
import { BuildStage } from '@/components/BuildStage';
import { parsePlan, type Plan } from '@/lib/extract';
import { localPlan, ownerWords, BRIEF_MARK } from '@/lib/localPlan';
import { VoiceButton } from '@/components/VoiceButton';
import { Library, Phone, Plus, Paperclip, History, Check, CircleAlert, Copy, ExternalLink, Share2, MessageSquareText, Rocket, ShieldCheck, Download, LayoutDashboard, LifeBuoy, ChevronLeft, Table2, Lock, MessagesSquare, ChevronDown, Trash2, UserRound, FlaskConical, Smartphone, Tablet, Monitor, Ruler, PenTool, Crosshair, Search, PanelRightClose, PanelRightOpen, ArrowLeftRight } from 'lucide-react';
import { readTable, toCsv, type Table } from '@/lib/sheet';
import { readSchema } from '@/lib/systemSchema';
import QRCode from 'qrcode';
import { seoCheck, type SeoItem } from '@/lib/seoCheck';
import { extractPalette, looksLikeLogo } from '@/lib/palette';
import { readBuild, useBuildClock, buildNow } from '@/components/buildPhase';
import { BuildBar } from '@/components/BuildBar';
import { PREVIEW_EDIT } from '@/lib/textEdit';
import { scanHtml, type Finding } from '@/lib/scan';
import { lowAt } from '@/lib/lowStars';
import { RESERVED_SITE_LABELS, SITES_ORIGIN, siteUrl } from '@/lib/env';
import { MinPlanPrice } from '@/components/PriceLabel';
import { useSiteTest, TestReport, healPrompt, verifiedDraftCheck, type TestResult } from '@/components/SiteTest';
import { useStudio, StudioPanel, type Picked } from '@/components/Studio';
import { PREVIEW_PICK } from '@/lib/visualEdit';
import type { CheckItem } from '@/lib/sitecheck';
import { CodeEditor } from '@/components/CodeEditor';
import { ConsolePanel } from '@/components/ConsolePanel';
import { GuidedTour, type TourStep } from '@/components/GuidedTour';
import { memberHome, memberAccess } from '@/lib/memberHome';
import { pickDirections } from '@/lib/directions';
import { DirectionCards } from '@/components/DirectionCards';
import { LibraryPicker } from '@/components/LibraryPicker';
import { remember, type Asset } from '@/lib/library';
import { toWebp } from '@/lib/webp';
import { zipFiles } from '@/lib/xlsx';
import '@/components/directions.css';
import { SYSTEM_PIN_REQUIRED, systemPinDigits, validSystemPin, wantsSystemPinHelp } from '@/lib/systemPin';

type Msg = { id?: number; role: 'user' | 'assistant'; content: string; local?: boolean; after?: number; chat?: string };
// A note Najm writes on this screen only (a failed run, a test result). It is kept in its place when the chat is read again from the server.
const loc = (x: Msg[], chat = '') => ({ local: true, chat, after: Math.max(0, ...x.map((m) => m.id || 0)) });
const withLocal = (db: Msg[], prev: Msg[], chat = '') => {
  const keep = prev.filter((m) => m.local && (m.chat || '') === chat); if (!keep.length) return db;
  if (!db.length) return keep;
  const out: Msg[] = keep.filter((k) => (k.after || 0) < (db[0].id || 0));
  db.forEach((d, i) => { out.push(d); const next = db[i + 1]?.id ?? Infinity; out.push(...keep.filter((k) => (k.after || 0) >= (d.id || 0) && (k.after || 0) < next)); });
  return out;
};
type Att = { key: string; name: string; type: string; size: number; url?: string; err?: string; colors?: string[]; brand?: boolean };
type Ver = { id: number; label: string; kind: string; created_at: string };
/** What changed between two versions: code lines added and removed, and the visible sentences that differ. */
function lineDiff(cur: string, old: string) {
  const lines = (h: string) => h.split('\n').map((l) => l.trim()).filter(Boolean);
  const a = new Set(lines(cur)), b = new Set(lines(old));
  const vis = (h: string) => new Set(h.replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/gi, ' ').split(/<[^>]+>/).map((x) => x.replace(/\s+/g, ' ').trim()).filter((x) => x.length > 2));
  const va = vis(cur), vb = vis(old);
  return { add: [...a].filter((l) => !b.has(l)).length, del: [...b].filter((l) => !a.has(l)).length, texts: [...va].filter((x) => !vb.has(x)).slice(0, 6) };
}
/** Older messages were stored with a mode instruction in front of the owner's words; only the owner's words are shown. */
const MODE_PREFIX = /^(?:وضع (?:الإصلاح|التصميم|التحسين|الوكيل)|(?:Fix|Design|Optimize|Agent) mode):[^\n]*\n/;
function parseMsg(content0: string) {
  const content = (content0 || '').replace(MODE_PREFIX, '');
  let text = content; let atts: { url: string; name: string; type: string }[] = []; let sug: string[] = [];
  const a = text.indexOf('[[att]]'); if (a >= 0) { try { atts = JSON.parse(text.slice(a + 7)); } catch { /* ignore */ } text = text.slice(0, a); }
  const g = text.indexOf('[[sug]]'); if (g >= 0) { try { sug = JSON.parse(text.slice(g + 7)); } catch { /* ignore */ } text = text.slice(0, g); }
  let plan: Plan | null = null;
  const pl = text.indexOf('[[plan]]'); if (pl >= 0) { try { plan = JSON.parse(text.slice(pl + 8)); } catch { /* ignore */ } text = text.slice(0, pl); }
  return { text: ownerWords(text), atts, sug, plan };
}
// Najm's replies as short paragraphs and bullet lists: lines starting "- ", "• " or "* " become a list, other lines paragraphs.
function NoteText({ text }: { text: string }) {
  const blocks: { list: boolean; lines: string[] }[] = [];
  for (const raw of text.split(/\n+/)) {
    const line = raw.trim(); if (!line) continue;
    const m = /^(?:[-•*]|\d+[.)])\s+(.*)$/.exec(line);
    const list = !!m && !/^\d/.test(line);
    const body = (m && list ? m[1] : line).replace(/\*\*(.+?)\*\*/g, '$1');
    const last = blocks[blocks.length - 1];
    if (list && last?.list) last.lines.push(body); else blocks.push({ list, lines: [body] });
  }
  if (blocks.length <= 1 && !blocks[0]?.list) return <>{text}</>;
  return <div className="note-tx">{blocks.map((b, i) => b.list
    ? <ul key={i}>{b.lines.map((l, j) => <li key={j}>{l}</li>)}</ul>
    : <p key={i}>{b.lines[0]}</p>)}</div>;
}
const fmtSize = (n: number) => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
// The first-visit tour of the build screen (shown once the project has a site to work on).
const TOUR: TourStep[] = [
  { key: 'ask', titleAr: 'اطلب أي تعديل', titleEn: 'Ask for any change', ar: 'اكتب هنا ما تريد تغييره بكلماتك، مثل «غيّر الألوان إلى الأزرق» أو «أضف صفحة للعروض»، ثم اضغط إرسال.', en: 'Type the change you want in your own words, like "make the colours blue" or "add an offers page", then send.' },
  { key: 'plus', titleAr: 'المرفقات والأدوات', titleEn: 'Files and tools', ar: 'من زر + ترفع شعارك وصورك وملفات الأسعار، وتفتح سجل النسخ لترجع لأي نسخة سابقة مجاناً.', en: 'The + button adds your logo, photos and price files, and opens the version history to go back for free.' },
  { key: 'preview', titleAr: 'المعاينة', titleEn: 'The preview', ar: 'جرّب موقعك على الهاتف والحاسوب، واضغط على أي نص لتعديله مباشرة.', en: 'Try your site on phone and desktop, and click any text to edit it in place.' },
  { key: 'business', titleAr: 'إدارة النشاط', titleEn: 'Your business', ar: 'هنا الطلبات والحجوزات والبيانات والأتمتة والمتجر، كلها في مكان واحد.', en: 'Orders, bookings, data, automations and the store, all in one place.' },
  { key: 'publish', titleAr: 'النشر', titleEn: 'Publishing', ar: 'حين يعجبك الموقع انشره برابط خاص بك، ويفحصه نجم قبل النشر.', en: 'When you like the site, publish it on your own link; Najm checks it before it goes live.' },
];
// On the free plan the tour does not invite to what the plan refuses: it says what is open now and what a plan adds.
const TOUR_FREE: TourStep[] = TOUR.map((s) => s.key === 'ask' ? { ...s, titleAr: 'تصميمك الأول', titleEn: 'Your first design', ar: 'هذا تصميمك الأول كما بناه نجم. تعديله وإكمال بقية أقسامه يبدآن مع أي باقة مدفوعة، وما تكتبه هنا يبقى محفوظاً حتى تشترك.', en: 'This is your first design as Najm built it. Editing it and completing the rest starts with any paid plan, and what you type here is kept until you subscribe.' }
  : s.key === 'preview' ? { ...s, ar: 'جرّب موقعك على الهاتف والحاسوب.', en: 'Try your site on phone and desktop.' }
  : s.key === 'publish' ? { ...s, ar: 'انشر تصميمك الأول تجربةً مجانية لأيام محدودة برابط من نجم، ويفحصه نجم قبل النشر.', en: 'Publish your first design as a free trial for a limited number of days on a Najm link; Najm checks it first.' } : s);

type SavedPreview = { live: string | null; draft: string | null | undefined };

// A billing marker is not proof that the browser fetched a changed version.
function savedPreviewChanged(before: SavedPreview | null, after: SavedPreview | null, draft: boolean) {
  const oldHtml = draft ? before?.draft ?? before?.live : before?.live;
  const newHtml = draft ? after?.draft : after?.live;
  // undefined means the draft read itself failed, not that there was no draft.
  return !!before && (!draft || before.draft !== undefined) && !!newHtml?.trim() && oldHtml !== newHtml;
}

type Project = { id: string; name: string; slug: string | null; published: boolean; html: string | null; prompt: string | null; kind: string; model: string | null; memory?: Record<string, unknown> | null };

// In the editor preview there is no server: fake najm.track and an in-memory najm.db so systems work while building.
const PREVIEW_SHIM = `<script>(function(){var db={},n=1,ms=[],mn=1;function nt(){if(nt.d)return;nt.d=1;try{var b=document.createElement('div');b.setAttribute('role','status');b.dir='rtl';b.style.cssText='position:fixed;bottom:12px;left:50%;transform:translateX(-50%);z-index:2147483646;max-width:92vw;background:#1A0B3D;color:#fff;padding:10px 14px;border-radius:14px;font:600 13px/1.6 system-ui;box-shadow:0 8px 30px rgba(0,0,0,.25);display:flex;gap:10px;align-items:center';var x=document.createElement('span');x.textContent='معاينة: ما تحفظه هنا تجريبي ويُمسح عند إعادة تحميل المعاينة. بياناتك الحقيقية تُحفظ في النظام المنشور بعد الدخول برمزك.';var c=document.createElement('button');c.type='button';c.textContent='فهمت';c.style.cssText='background:#fff;color:#1A0B3D;border:0;border-radius:10px;padding:4px 10px;font:inherit;cursor:pointer;flex:none';c.onclick=function(){b.remove()};b.appendChild(x);b.appendChild(c);(document.body||document.documentElement).appendChild(b)}catch(_){}}function strip(d){var o={};for(var k in (d||{}))if(k!=='_member')o[k]=d[k];return o}window.najm={track:function(){},account:{enabled:false,me:function(){return Promise.resolve(null)},signIn:function(){return Promise.reject(new Error('OFF'))},signOut:function(){return Promise.resolve()},orders:function(){return Promise.reject(new Error('OFF'))}},pay:{enabled:true,checkout:function(){var t=document.createElement('div');t.textContent='في الموقع المنشور يفتح هنا الدفع الآمن عبر Paymob';t.style.cssText='position:fixed;bottom:20px;left:50%;transform:translateX(-50%);z-index:2147483647;background:#1A0B3D;color:#fff;padding:12px 18px;border-radius:14px;font:600 14px system-ui';document.body.appendChild(t);setTimeout(function(){t.remove()},2600);return Promise.resolve({preview:true})}},db:{me:{role:'admin',member:null},list:function(c,o){var m=o&&o.member;return Promise.resolve((db[c]||[]).filter(function(x){return !m||String(x.member)===String(m)}).slice().reverse())},add:function(c,d){nt();var r={id:n++,data:strip(d),created_at:new Date().toISOString(),member:d&&d._member!=null?String(d._member):null};(db[c]=db[c]||[]).push(r);return Promise.resolve(r)},update:function(c,id,d){nt();var r=(db[c]||[]).find(function(x){return String(x.id)===String(id)});if(!r)return Promise.reject(new Error('NOT_FOUND'));r.data=strip(d);return Promise.resolve(r)},remove:function(c,id){nt();var b=(db[c]||[]).length;db[c]=(db[c]||[]).filter(function(x){return String(x.id)!==String(id)});return b===db[c].length?Promise.reject(new Error('NOT_FOUND')):Promise.resolve({ok:true})},members:{list:function(){return Promise.resolve(ms.slice())},save:function(d,id){var r=ms.find(function(x){return x.id===id});if(r){if(d&&d.label)r.label=d.label}else{r={id:mn++,label:(d&&d.label)||''};ms.push(r)}return Promise.resolve({id:r.id,label:r.label})},remove:function(id){ms=ms.filter(function(x){return x.id!==id});return Promise.resolve({ok:true})}}}};window.najmReady=true;setTimeout(function(){window.dispatchEvent(new Event('najm-ready'));window.dispatchEvent(new Event('najm-pay-ready'));[].forEach.call(document.querySelectorAll('[data-najm-pay][hidden]'),function(b){b.hidden=false});document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-najm-pay]');if(b){e.preventDefault();najm.pay.checkout()}},true)},50)})()</script>`;

// Compare frames (draft beside the live site): report scrolling to the builder so both sides stay aligned.
const CMP_SYNC = `<script>(function(){var lock=0;addEventListener('scroll',function(){if(Date.now()<lock)return;parent.postMessage({najmCmp:{y:window.scrollY||0}},'*')},{passive:true});addEventListener('message',function(e){var d=e.data||{};if(typeof d.najmCmpY==='number'){lock=Date.now()+180;window.scrollTo(0,d.najmCmpY)}})})()</script>`;
type Draft = { html: string; prompt: string | null; created_at: string; updated_at: string };
const cmpDoc = (h: string) => withSafeHead(rewriteImages(h)).replace(/<head[^>]*>/i, (m) => m + PREVIEW_SHIM + PREVIEW_NAV + CMP_SYNC);

export default function Builder() {
  const { t, lang } = useUI();
  const { id } = useParams<{ id: string }>();
  const sp = useSearchParams();
  const router = useRouter();
  const [project, setProject] = useState<Project | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  // side chats of this project (null = not available yet) and the private chat that is never stored
  const [chats, setChats] = useState<{ id: string; title: string }[] | null>(null);
  const [chatId, setChatId] = useState(''); const chatRef = useRef('');
  const [priv, setPriv] = useState(false); const privRef = useRef(false);
  const [chatMenu, setChatMenu] = useState(false); const [delAsk, setDelAsk] = useState(false);
  const [credits, setCredits] = useState<number | null>(null);
  const [plan, setPlan] = useState('free');
  const [input, setInput] = useState('');
  const [running, setBusy] = useState(false);
  const [stream, setStream] = useState('');
  const [livePreview, setLivePreview] = useState('');
  const [device, setDevice] = useState<'desktop' | 'tablet' | 'mobile' | 'custom'>('desktop');
  // A width of the owner's choice for the preview (a breakpoint to check), kept on this device between visits.
  const [customW, setCustomW] = useState<number>(() => { if (typeof window === 'undefined') return 1024; const n = Number(localStorage.getItem('najm-pv-w')); return n >= 280 && n <= 2560 ? n : 1024; });
  const setW = (n: number) => { const v = Math.max(280, Math.min(2560, Math.round(n) || 1024)); setCustomW(v); try { localStorage.setItem('najm-pv-w', String(v)); } catch { /* private mode */ } };
  const pvStyle = device === 'custom' ? { width: customW + 'px', maxWidth: '100%' } : undefined;
  const [tab, setTab] = useState<'chat' | 'preview'>('chat');
  // desktop layout of the builder: the owner drags the chat wider or narrower, hides it, or moves it to the other side
  const [lay, setLay] = useState<{ w: number; off: boolean; flip: boolean }>({ w: 420, off: false, flip: false });
  const [dragging, setDragging] = useState(false);
  const builderRef = useRef<HTMLDivElement>(null);
  useEffect(() => { try { const j = JSON.parse(localStorage.getItem('najm-builder-layout') || 'null'); if (j && typeof j.w === 'number') setLay({ w: Math.min(760, Math.max(300, j.w)), off: !!j.off, flip: !!j.flip }); } catch { /* default */ } }, []);
  const saveLay = (x: { w: number; off: boolean; flip: boolean }) => { setLay(x); try { localStorage.setItem('najm-builder-layout', JSON.stringify(x)); } catch { /* private mode */ } };
  const startDrag = (e: React.PointerEvent) => {
    const el = builderRef.current; if (!el) return; e.preventDefault();
    const box = el.getBoundingClientRect(); const rtl = getComputedStyle(el).direction === 'rtl';
    // the chat sits at the inline start, or at the inline end when flipped
    const fromRight = rtl !== lay.flip;
    let w = lay.w; setDragging(true);
    const move = (ev: PointerEvent) => { w = Math.round(Math.min(Math.min(760, box.width - 360), Math.max(300, fromRight ? box.right - ev.clientX : ev.clientX - box.left))); setLay((x) => ({ ...x, w })); };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); setDragging(false); saveLay({ ...lay, w }); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  };
  const [modal, setModal] = useState<'' | 'publish' | 'live' | 'review' | 'tools' | 'data' | 'help' | 'credits' | 'issue' | 'versions' | 'code' | 'scan' | 'test' | 'setup' | 'system-pin'>('');
  const [systemPin, setSystemPin] = useState('');
  const [systemPinAgain, setSystemPinAgain] = useState('');
  const [pinStatus, setPinStatus] = useState<boolean | null>(null);
  const [pinWorking, setPinWorking] = useState(false);
  const modalRef = useRef(''); modalRef.current = modal;
  const [code, setCode] = useState('');
  const [codeNote, setCodeNote] = useState('');
  const [codeBusy, setCodeBusy] = useState(false);
  const [codeRun, setCodeRun] = useState(0);
  const [found, setFound] = useState<Finding[]>([]);
  const [vers, setVers] = useState<Ver[] | null>(null);
  const [vSel, setVSel] = useState<number | null>(null);
  const [vHtml, setVHtml] = useState('');
  const [vBusy, setVBusy] = useState(false);
  const [vNote, setVNote] = useState('');
  const [vDiff, setVDiff] = useState<{ add: number; del: number; texts: string[] } | null>(null);
  const brandRef = useRef<{ url: string; name: string; colors: string[] }[]>([]);
  const [issueText, setIssueText] = useState('');
  const [planBlock, setPlanBlock] = useState('');
  // Free trial: a free account may publish the first design Najm built for it, for a few days, with the Najm badge.
  const [trial, setTrial] = useState<{ project?: string | null; until?: string | null; days: number } | null>(null);
  const [issueNote, setIssueNote] = useState('');
  const [issueBusy, setIssueBusy] = useState(false);
  const [slug, setSlug] = useState('');
  const [note, setNote] = useState('');
  const [model, setModel] = useState('fast');
  // the owner's own model choice for the next requests ('auto' lets Najm choose), remembered per project on this device
  const [pick, setPickState] = useState('auto');
  const pickRef = useRef('auto');
  const setPick = (k: string) => { pickRef.current = k; setPickState(k); try { localStorage.setItem('najm-model-' + id, k); } catch { /* private mode */ } };
  useEffect(() => { try { const k = localStorage.getItem('najm-model-' + id); if (k) { pickRef.current = k; setPickState(k); } } catch { /* private mode */ } }, [id]);
  const [atts, setAtts] = useState<Att[]>([]);
  // the design direction picked before the first build (null: Najm chooses)
  const [dir, setDirState] = useState<string | null>(null);
  const dirRef = useRef<string | null>(null);
  const setDir = (v: string | null) => { dirRef.current = v; setDirState(v); };
  const [spent, setSpent] = useState(0);
  const [drag, setDrag] = useState(false);
  const [resuming, setResuming] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [member, setMember] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [edit, setEdit] = useState<{ text: string; idx: number; total: number } | null>(null);
  const [editVal, setEditVal] = useState('');
  const [editBusy, setEditBusy] = useState(false);
  const [editNote, setEditNote] = useState('');
  const frameRef = useRef<HTMLIFrameElement>(null);
  // NAJM Studio (visual editing) and the element the owner picked to aim a request at
  const studio = useStudio(project?.html || '', frameRef);
  const [stuBusy, setStuBusy] = useState(false); const [stuNote, setStuNote] = useState('');
  const [aim, setAim] = useState<Picked | null>(null);
  // extra request modes beside Build and Plan: ask (no change), fix (root cause only), design (look only)
  const [xmode, setXmode] = useState<'' | 'ask' | 'fix' | 'design' | 'review' | 'optimize' | 'agent'>('');
  const scrollRef = useRef(0);
  // Draft before applying: an AI edit waits beside the live site until the owner applies or discards it.
  const [draft, setDraft] = useState<Draft | null>(null);
  const [draftsOn, setDraftsOn] = useState(false);
  const [draftMode, setDraftModeState] = useState(false);
  const draftModeRef = useRef(false);
  const [cmpView, setCmpView] = useState<'slider' | 'side' | 'draft' | 'live'>('slider');
  // What the draft really changes compared with the current site (facts from the code, free).
  type Prob = { id: string; ar: string; en: string };
  const [cmpSum, setCmpSum] = useState<{ before: Prob[]; fixed: Prob[]; remaining: Prob[]; added: Prob[]; same: boolean; changes: { sections: number; images: number; buttons: number; forms: number; words: number; wordsBefore: number } } | null>(null);
  useEffect(() => {
    if (!draft) { setCmpSum(null); return; }
    let off = false;
    fetch('/api/check/diff?project=' + id).then((r) => (r.ok ? r.json() : null)).then((j) => { if (!off) setCmpSum(j && Array.isArray(j.before) ? j : null); }).catch(() => {});
    return () => { off = true; };
  }, [draft?.updated_at, id]); // eslint-disable-line react-hooks/exhaustive-deps
  const [cmpPos, setCmpPos] = useState(50);
  const [cmpDrag, setCmpDrag] = useState(false);
  const [wide, setWide] = useState(false);
  const [draftBusy, setDraftBusy] = useState(false);
  const [draftNote, setDraftNote] = useState('');
  const [draftStale, setDraftStale] = useState(false);
  const [discardAsk, setDiscardAsk] = useState(false);
  const cmpRef = useRef<HTMLDivElement>(null);
  const liveFrame = useRef<HTMLIFrameElement>(null);
  const draftFrame = useRef<HTMLIFrameElement>(null);
  const setDraftMode = useCallback((on: boolean) => { draftModeRef.current = on; setDraftModeState(on); try { localStorage.setItem('najm-draft-mode-' + id, on ? '1' : '0'); } catch { /* private mode */ } }, [id]);
  const busy = running || resuming;
  const lastAsk = useMemo(() => { for (let i = msgs.length - 1; i >= 0; i--) if (msgs[i].role === 'user') return String(msgs[i].content || '').replace(MODE_PREFIX, '').split('[[att]]')[0].split('\n\n[[att]]')[0].replace(BRIEF_MARK, '').trim(); return project?.html ? '' : String(project?.prompt || ''); }, [msgs, project?.html, project?.prompt]);
  // Real-browser test of the page (phone, tablet, desktop), the quality gate before publishing, and self-repair.
  const prepDoc = useCallback((h: string) => withSafeHead(rewriteImages(h)).replace(/<head[^>]*>/i, (m) => m + PREVIEW_SHIM + PREVIEW_NAV), []);
  const tester = useSiteTest(id, prepDoc);
  const testAfter = useRef(false);
  const [testFor, setTestFor] = useState<'' | 'publish' | 'draft'>('');
  const [healNote, setHealNote] = useState('');
  const heal = useRef<{ tries: number; before: number; verId: number | null; pending: boolean }>({ tries: 0, before: 0, verId: null, pending: false });
  const [est, setEst] = useState<{ low: number; high: number; modelName: string; modelNameEn: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const uploading = atts.some((a) => !a.url && !a.err);
  const autoRan = useRef(false);
  // The next request, written while Najm is still working. It is sent on its own when the current one lands.
  const [queued, setQueued] = useState<{ v: string; atts: Att[] } | null>(null);
  // The waiting request survives a refresh or a closed tab: it is kept on this device until it is sent or removed.
  const queueKey = 'najm-queue-' + id; const queueFirst = useRef(true);
  // What is typed in the box survives a refresh too.
  const boxKey = 'najm-box-' + id; const boxFirst = useRef(true);
  useEffect(() => { try { const v = localStorage.getItem(boxKey); if (v) setInput((x) => x || v); } catch { /* nothing kept */ } }, [boxKey]);
  useEffect(() => { if (boxFirst.current) { boxFirst.current = false; return; } const id2 = setTimeout(() => { try { if (input.trim()) localStorage.setItem(boxKey, input); else localStorage.removeItem(boxKey); } catch { /* storage blocked */ } }, 400); return () => clearTimeout(id2); }, [input, boxKey]);
  useEffect(() => { try { const raw = localStorage.getItem(queueKey); if (raw) { const q = JSON.parse(raw) as { v?: string; atts?: Att[]; at?: number }; if (q && Date.now() - (q.at || 0) < 7 * 864e5 && (q.v || q.atts?.length)) setQueued({ v: String(q.v || ''), atts: Array.isArray(q.atts) ? q.atts.filter((a) => a.url) : [] }); } } catch { /* nothing kept */ } }, [queueKey]);
  useEffect(() => { if (queueFirst.current) { queueFirst.current = false; return; } try { if (queued) localStorage.setItem(queueKey, JSON.stringify({ ...queued, at: Date.now() })); else localStorage.removeItem(queueKey); } catch { /* storage full or blocked */ } }, [queued, queueKey]);
  // A request that stopped because the balance ran out: kept on this device and carried out by itself once stars arrive.
  type Held = { message?: string; files: { url: string; name: string; type: string; size: number }[]; credits: number; at: number };
  const [held, setHeldState] = useState<Held | null>(null);
  const [heldBack, setHeldBack] = useState(false);
  const heldKey = 'najm-held-' + id;
  const setHeld = useCallback((h: Held | null) => { setHeldState(h); try { if (h) localStorage.setItem(heldKey, JSON.stringify(h)); else localStorage.removeItem(heldKey); } catch { /* private mode */ } }, [heldKey]);
  useEffect(() => { try { const h = JSON.parse(localStorage.getItem(heldKey) || 'null') as Held | null; if (h && Date.now() - h.at < 7 * 864e5 && Array.isArray(h.files)) setHeldState(h); else localStorage.removeItem(heldKey); } catch { /* none */ } }, [heldKey]);
  const [since, setSince] = useState(0);
  const [stopping, setStopping] = useState(false);
  const runOk = useRef(true);
  const stopAsked = useRef(false);
  // a build that was found running after a refresh: when it lands, the waiting request is sent like after a normal run
  const wasResuming = useRef(false);
  const msgsEnd = useRef<HTMLDivElement>(null);
  const savedPreview = useRef<SavedPreview | null>(null);

  const load = useCallback(async () => {
    const s = sb();
    const { data: u } = await s.auth.getUser();
    if (!u.user) { router.replace('/login?next=/build/' + id); return null; }
    const [{ data: p }, { data: cl, error: ce }, { data: prof }, dr] = await Promise.all([
      s.from('najm_projects').select('id,name,slug,published,html,prompt,kind,model,building_since,owner,memory').eq('id', id).single(),
      s.from('najm_chats').select('id,title').eq('project_id', id).order('created_at'),
      s.from('najm_profiles').select('credits,plan,phone,is_admin').eq('id', u.user.id).single(),
      s.from('najm_drafts').select('html,prompt,created_at,updated_at').eq('project_id', id).maybeSingle(),
    ]);
    if (!p) { router.replace('/dashboard'); return null; }
    const loadedDraft = !dr.error && dr.data?.html ? (dr.data as Draft) : null;
    const preview = { live: p.html as string | null, draft: dr.error ? undefined : loadedDraft?.html || null };
    setDraftsOn(!dr.error); setDraft(loadedDraft);
    // Try as draft: remembered per project; on by default once the site is published, so live visitors never see an unchecked edit.
    let dm: string | null = null; try { dm = localStorage.getItem('najm-draft-mode-' + id); } catch { /* private mode */ }
    const dOn = dm === null ? !!p.published : dm === '1'; draftModeRef.current = dOn; setDraftModeState(dOn);
    const list = ce ? null : ((cl as { id: string; title: string }[]) || []);
    setChats(list);
    if (chatRef.current && !list?.some((c) => c.id === chatRef.current)) { chatRef.current = ''; setChatId(''); }
    setProject(p); setCredits(prof?.credits ?? 0);
    if (!privRef.current) {
      const at = chatRef.current;
      let q = s.from('najm_messages').select('id,role,content').eq('project_id', id);
      if (list && at) q = q.eq('chat_id', at); else if (list && list.length) q = q.is('chat_id', null);
      const { data: m } = await q.order('id');
      if (!privRef.current && chatRef.current === at) setMsgs((prev) => withLocal((m as Msg[]) || [], prev, at));
    }
    // An invited member works on the owner's plan and balance.
    const guest = (p as { owner?: string }).owner !== u.user.id && !prof?.is_admin;
    setMember(guest);
    if (guest) { const ma = await memberAccess(s, id); if (ma.role && !ma.perms.includes('edit')) { router.replace(memberHome(id, ma.role, ma.perms)); return null; } } // only members who may edit use the builder
    if (guest) { const { data: pay } = await s.rpc('najm_payer', { p_project: id }); const py = pay as { plan?: string; plan_expires_at?: string | null; is_admin?: boolean } | null; setPlan(py && (py.is_admin || (py.plan !== 'free' && (!py.plan_expires_at || new Date(py.plan_expires_at) > new Date()))) ? 'member' : 'free'); }
    else setPlan(prof?.is_admin ? 'admin' : (prof?.plan || 'free'));
    if (!guest && !prof?.is_admin && (prof?.plan || 'free') === 'free') { const { data: tr } = await s.rpc('najm_my_trial'); setTrial((tr as { project?: string | null; until?: string | null; days: number } | null) || null); }
    setSlug(p.slug || ''); setModel(p.model || 'fast');
    const since = (p as { building_since?: string | null }).building_since;
    const live = !!since && Date.now() - new Date(since).getTime() < 840 * 1000;
    if (live) wasResuming.current = true;
    setResuming(live); if (live) setSince((x) => x || new Date(since!).getTime());
    savedPreview.current = preview;
    return { ...(p as Project), savedPreview: preview };
  }, [id, router]);

  const run = useCallback(async (message?: string, files: { url: string; name: string; type: string; size: number }[] = [], issueId?: number, mode?: string) => {
    if (running) return;
    // the free plan does not edit: say so before anything looks started, and keep what the owner wrote in the box
    if (plan === 'free' && savedPreview.current?.live) { if (message) setInput((x) => x || message); if (files.length) setAtts((old) => [...old, ...files.filter((f) => !old.some((a) => a.url === f.url)).map((f): Att => ({ ...f, key: f.url }))]); setPlanBlock('PLAN_REQUIRED'); setModal('credits'); return; }
    const t0 = Date.now(); const before = savedPreview.current; setSummary(null);
    setBusy(true); setStream(''); setLivePreview(''); setTab('preview'); setSince(Date.now()); runOk.current = false; stopAsked.current = false;
    document.body.dataset.busy = '1';
    if (message || files.length) setMsgs((x) => [...x, { role: 'user', content: (message || '') + (files.length ? '[[att]]' + JSON.stringify(files) : '') }]);
    try {
      const res = await fetch('/api/generate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ projectId: id, message, mode: mode || undefined, attachments: files, issueId, brand: brandRef.current, chatId: chatRef.current || undefined, private: privRef.current || undefined, draft: draftModeRef.current, model: plan === 'admin' ? pickRef.current : 'auto', direction: dirRef.current || undefined }) });
      brandRef.current = [];
      if (res.status === 402) {
        const j = await res.json().catch(() => ({}));
        if (j?.error === 'NO_CREDITS' && !issueId && (message || files.length)) setHeld({ message, files, credits: Number(j.credits) || 0, at: Date.now() });
        else {
          // refused before any work: the request goes back into the box in the owner's own words
          if (message) setInput((x) => x || message);
          if (files.length) setAtts((old) => [...old, ...files.filter((f) => !old.some((a) => a.url === f.url)).map((f): Att => ({ ...f, key: f.url }))]);
          if (message || files.length) setMsgs((x) => (x.length && x[x.length - 1].role === 'user' ? x.slice(0, -1) : x));
          setPlanBlock(['PLAN_REQUIRED', 'PLAN_MODEL', 'SITE_LIMIT'].includes(j?.error) ? j.error : ''); setModal('credits');
        }
        setBusy(false); load(); return;
      }
      if (res.status === 503) {
        const j = await res.json().catch(() => ({}));
        if (j?.error === 'PAUSED') { setMsgs((x) => [...x, { role: 'assistant', content: t('البناء متوقف مؤقتاً لأعمال صيانة في نجم، ولم يُخصم شيء من رصيدك. أعد المحاولة بعد قليل.', 'Building is paused for maintenance in Najm, and nothing was charged. Try again shortly.') }]); setBusy(false); load(); return; }
      }
      if (res.status === 409 || res.status === 429) {
        const j = await res.json().catch(() => ({}));
        if (j?.error === 'BUSY' && res.status === 409 && (message || files.length)) {
          // Najm is still working on an earlier request (seen after a refresh or from another tab): this one waits its turn and is sent when that work lands
          setMsgs((x) => x.slice(0, -1));
          setQueued((q) => ({ v: q?.v ? q.v + '\n' + (message || '') : (message || ''), atts: [...(q?.atts || []), ...files.map((f): Att => ({ key: f.url, ...f }))] }));
          wasResuming.current = true; setBusy(false); setResuming(true); setSince((x) => x || Date.now()); load(); return;
        }
        setMsgs((x) => [...x, { role: 'assistant', content: j?.error === 'BUSY'
          ? (res.status === 409 ? t('نجم ما زال يعمل على هذا المشروع. انتظر حتى ينتهي أو أوقفه أولاً.', 'Najm is still working on this project. Wait for it to finish, or stop it first.')
            : t('هناك عمليتا بناء جاريتان في حسابك. انتظر حتى تنتهي إحداهما.', 'Two builds are already running on your account. Wait for one to finish.'))
          : t('طلبات كثيرة في وقت قصير، حاول بعد قليل.', 'Too many requests, try again shortly.') }]);
        setBusy(false); load(); return;
      }
      if (!res.ok || !res.body) throw new Error(await res.text());
      const mk = res.headers.get('x-najm-model') || model; setModel(mk); // Najm chose the model for this request
      const reader = res.body.getReader(); const dec = new TextDecoder(); let acc = ''; let last = 0;
      while (true) {
        const { done, value } = await reader.read(); if (done) break;
        acc += dec.decode(value, { stream: true }); setStream(acc);
        window.dispatchEvent(new CustomEvent('najm-live', { detail: liveCost(mk, 30000 + (project?.html?.length || 0), acc.length) }));
        const now = Date.now();
        if (now - last > 2500) { last = now; const i = acc.search(/<!DOCTYPE html>/i); if (i >= 0) setLivePreview(acc.slice(i)); }
      }
      const finalCost = Number(acc.match(/<najm-cost>(\d+)<\/najm-cost>/)?.[1] || 0);
      window.dispatchEvent(new CustomEvent('najm-live', { detail: 0 }));
      window.dispatchEvent(new Event('najm-credits'));
      if (finalCost) { setSpent(finalCost); setTimeout(() => setSpent(0), 4000); }
      const privReply = acc.match(/<najm-reply>([^<]*)<\/najm-reply>/)?.[1];
      if (privReply && privRef.current) { try { const tx = decodeURIComponent(privReply); setMsgs((x) => [...x, { role: 'assistant', content: tx }]); } catch { /* shown as done below */ } }
      if (/<najm-stop\/>/.test(acc)) { await load(); return; }
      const errCode = acc.match(/<najm-error>(\w+)<\/najm-error>/)?.[1];
      if (errCode) {
        await load();
        setMsgs((x) => [...x, { ...loc(x, chatRef.current), role: 'assistant', content: errCode === 'GATEWAY_CREDIT'
          ? t('خدمة البناء متوقفة مؤقتاً من جهتنا. لم تُخصم منك أي نجوم، وفريقنا يعمل على الإصلاح. حاول بعد قليل.', 'The builder is temporarily paused on our side. No stars were used. Please try again shortly.')
          : errCode === 'BROKEN'
          ? t('جرّبتُ الإصلاح وفحصتُ النتيجة فوجدتها ما زالت لا تعمل، فلم أحفظها ولم تُخصم منك نجوم. موقعك بقي كما هو. أعد إرسال الطلب، وإن تكرر فاستعد نسخة سابقة من سجل النسخ.', 'I tried the fix and tested the result: it still did not run, so I did not save it and no stars were used. Your site is unchanged. Send the request again; if it repeats, restore an earlier version.')
          : errCode === 'NO_CHANGE'
          ? t('كتبتُ التعديل لكنه لم يصل إلى صفحتك فعلياً، فلم أحفظ شيئاً ولم تُخصم منك نجوم، ولن أقول إنه تم. أعد إرسال الطلب واذكر اسم الزر أو القسم كما يظهر في الصفحة.', 'I wrote the change but it did not actually land in your page, so nothing was saved, no stars were used, and I will not call it done. Send the request again and name the button or section as it appears on the page.')
          : errCode === 'MOVED'
          ? t('صفحتك تغيّرت أثناء عملي (تعديل يدوي أو نسخة مستعادة)، فلم أحفظ نتيجتي حتى لا أمسح ذلك التغيير، ولم تُخصم منك نجوم. أعد إرسال الطلب لأعمل على الصفحة الحالية.', 'Your page changed while I was working (a manual edit or a restored version), so I did not save my result over it and no stars were used. Send the request again and I will work on the current page.')
          : errCode === 'TIMEOUT'
          ? t('الطلب أكبر من أن يكتمل بهذا النموذج في الوقت المتاح. لم تُخصم منك نجوم. قسّم الطلب إلى خطوتين وأعد المحاولة.', 'This request was too big to finish in time. No stars were used. Split it into two steps and try again.')
          : t('لم يكتمل البناء هذه المرة. لم تُخصم منك نجوم، حاول مجدداً.', 'The build did not finish. No stars were used. Please try again.') }]);
        return;
      }
      await new Promise((r) => setTimeout(r, 1200));
      const landed = await load();
      if (/<najm-cost>\d+<\/najm-cost>/.test(acc)) {
        const isDraft = /<najm-draft\/>/.test(acc);
        const changed = savedPreviewChanged(before, landed?.savedPreview || null, isDraft);
        runOk.current = changed;
        testAfter.current = changed && !isDraft;
        if (!changed) {
          setMsgs((x) => [...x, { ...loc(x, chatRef.current), role: 'assistant', content: t('لم أتأكد من ظهور نسخة مختلفة في المعاينة. لا تعتبر التعديل مكتملاً قبل مراجعته.', 'I couldn’t confirm a changed version in the preview. Don’t treat the edit as complete until you review it.') }]);
          return;
        }
        notifyDone(isDraft ? t('حُفظت مسودة جديدة للمعاينة', 'New draft saved for preview') : t('تحدّثت نسخة الموقع في المعاينة', 'Site version updated in preview'), landed?.name || '');
        setSummary({ secs: Math.max(1, Math.round((Date.now() - t0) / 1000)), stars: Number(acc.match(/<najm-cost>(\d+)/)?.[1] || 0), imgs: (acc.match(/<najm-i\s*\/>/g) || []).length, edits: (acc.match(/<najm-patch>/g) || []).length, steps: parsePlan(acc)?.steps.length || 0 });
      }
      else {
        setMsgs((x) => [...x, { ...loc(x, chatRef.current), role: 'assistant', content: t('انقطع البناء قبل اكتماله. لم تُخصم منك نجوم، حاول مجدداً.', 'The build was interrupted. No stars were used, please try again.') }]);
      }
    } catch (e) {
      setMsgs((x) => [...x, { ...loc(x, chatRef.current), role: 'assistant', content: t('حدث خطأ في الاتصال، حاول مجدداً.', 'Connection error, please try again.') }]);
    } finally { window.dispatchEvent(new CustomEvent('najm-live', { detail: 0 })); window.dispatchEvent(new Event('najm-credits')); setBusy(false); setStream(''); setLivePreview(''); delete document.body.dataset.busy; load(); }
  }, [running, id, load, t, model, plan]);

  useEffect(() => { load().then((p) => { if (!p || autoRan.current) return; if (!p.html && p.prompt && sp.get('auto') === '1') { autoRan.current = true; run(); } else if (!p.html && sp.get('plan') === '1') { autoRan.current = true; setTalk(true); if (p.prompt) discuss(p.prompt, p); } }); }, []); // eslint-disable-line
  // The build keeps running on the server after a refresh or leaving the page: poll until it lands.
  useEffect(() => {
    if (!resuming || running) return;
    // While it runs, show what Najm has written so far (plan, code, progress), kept on the server every few seconds.
    const live = async () => { const { data } = await sb().rpc('najm_live_get', { p_project: id }); if (typeof data === 'string' && data) setStream(data); };
    live();
    const iv = setInterval(() => { load(); live(); }, 4000);
    return () => clearInterval(iv);
  }, [resuming, running, load]);
  useEffect(() => { msgsEnd.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs, busy]);
  // When the work lands, send the waiting request. After a stop or a failure it goes back to the box instead.
  useEffect(() => {
    if (busy) return;
    setStopping(false); setSince(0);
    if (!queued) return;
    const q = queued;
    const landed = runOk.current || wasResuming.current; wasResuming.current = false;
    if (stopAsked.current || !landed) {
      // back to the box, never dropped: when the box already holds other text, the waiting request stays on its chip
      if (taRef.current?.value.trim()) return;
      setQueued(null); setInput(q.v); setAtts((x) => (x.length ? x : q.atts)); return;
    }
    setQueued(null);
    brandRef.current = q.atts.filter((a) => a.url && a.brand && a.colors?.length).map((a) => ({ url: a.url!, name: a.name, colors: a.colors! }));
    run(q.v || t('استخدم المرفقات', 'Use the attachments'), q.atts.filter((a) => a.url).map((a) => ({ url: a.url!, name: a.name, type: a.type, size: a.size })));
  }, [busy]); // eslint-disable-line
  // While a request waits for stars: look at the balance when the owner comes back and every 20 seconds, then continue by itself.
  useEffect(() => {
    if (!held) return;
    const look = () => { if (!document.hidden) load(); };
    const i = setInterval(look, 20000);
    document.addEventListener('visibilitychange', look); window.addEventListener('focus', look);
    return () => { clearInterval(i); document.removeEventListener('visibilitychange', look); window.removeEventListener('focus', look); };
  }, [held, load]);
  useEffect(() => {
    if (!held || busy || credits == null || credits <= held.credits) return;
    const h = held; setHeld(null); setHeldBack(true); setTimeout(() => setHeldBack(false), 9000);
    run(h.message, h.files);
  }, [held, credits, busy]); // eslint-disable-line
  /** Tell the owner the work landed when they are on another tab: a browser notification and the tab title. */
  function notifyDone(title: string, body: string) {
    if (typeof document === 'undefined' || !document.hidden) return;
    try { if (typeof Notification !== 'undefined' && Notification.permission === 'granted') new Notification(title, { body, icon: '/icon.png', tag: 'najm-' + id }); } catch { /* not supported */ }
    const old = document.title; document.title = '✓ ' + title;
    const back = () => { document.title = old; document.removeEventListener('visibilitychange', back); };
    document.addEventListener('visibilitychange', back);
  }
  // After each build or edit that went live, test the new page in the background.
  useEffect(() => {
    if (busy || !project?.html || !testAfter.current) return;
    testAfter.current = false;
    tester.run(project.html).then((r) => afterTest(r));
  }, [busy, project?.html]); // eslint-disable-line
  async function afterTest(r: TestResult | null) {
    if (!r) return;
    const h = heal.current;
    if (h.pending) {
      h.pending = false;
      if (r.critical >= h.before && h.verId) {
        // the repair did not help: go back to the version before it, for free
        const ok = await fetch('/api/versions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ versionId: h.verId }) }).then((x) => x.ok).catch(() => false);
        if (ok) { await load(); setHealNote(t('الإصلاح التلقائي لم يحلّ المشكلة، فأرجعتُ موقعك إلى النسخة التي كانت قبله.', 'The automatic repair did not solve it, so I put your site back to the version before it.')); }
      } else if (r.critical === 0) setHealNote(t('أصلحتُ المشاكل التي تمنع النشر، واجتاز الموقع الاختبار.', 'I fixed the problems that blocked publishing and the site passed the test.'));
      setModal('test');
      return;
    }
    if (r.critical > 0) {
      // the test contradicts a «done»: say so in the chat, in plain words, instead of leaving the claim standing
      const bad = r.items.filter((i) => i.level === 'critical').slice(0, 3).map((i) => '• ' + t(i.ar, i.en) + (i.sample ? ` (${String(i.sample).slice(0, 90)})` : '')).join('\n');
      setMsgs((x) => [...x.filter((m) => !(m.local && m.content.startsWith(t('اختبرتُ الصفحة فعلياً', 'I tested the page after')))), { ...loc(x, chatRef.current), role: 'assistant', content: t(`اختبرتُ الصفحة فعلياً بعد التعديل وضغطتُ أزرارها، وما زال فيها ما لا يعمل:\n${bad}\nلا أعتبر طلبك منتهياً. اضغط «أصلحها تلقائياً» في نافذة الاختبار، وهذا الإصلاح مجاني.`, `I tested the page after the change and pressed its buttons, and some things still do not work:\n${bad}\nI do not count your request as done. Press “Fix them automatically” in the test window; that repair is free.`) }]);
      if (!modalRef.current) { setHealNote(''); setModal('test'); }
    }
  }
  async function startHeal(items: CheckItem[]) {
    if (!project || busy) return;
    const h = heal.current;
    if (h.tries >= 2) { setHealNote(t('حاولتُ الإصلاح التلقائي مرتين. اكتب لي المشكلة بكلماتك أو استعد نسخة سابقة.', 'I tried the automatic repair twice. Describe the problem in your words or restore an earlier version.')); return; }
    h.tries++; h.before = tester.result?.critical ?? 0; h.pending = true;
    // the version to go back to if the repair makes things worse
    const v = await fetch('/api/versions?project=' + id).then((x) => x.json()).catch(() => ({}));
    h.verId = (v.versions || [])[0]?.id ?? null;
    setModal(''); setHealNote(''); setTab('preview');
    const text = healPrompt(items, lang === 'ar');
    // a defect in a version Najm just built is fixed for free, once per version
    const { data } = await sb().rpc('najm_report_issue', { p_project: project.id, p_body: text.slice(0, 1800), p_want: 'fix' });
    const r = (data || {}) as { ok?: boolean; id?: number };
    run(text, [], r.ok ? r.id : undefined);
  }
  async function stopBuild() {
    if (stopping) return;
    setStopping(true); stopAsked.current = true;
    await fetch('/api/generate/cancel', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ projectId: id }) }).catch(() => null);
    if (!running) load();
  }
  const canQueue = busy && plan !== 'free';

  async function addFiles(list: FileList | File[] | null) {
    if (!list) return;
    const s = sb();
    for (const f0 of Array.from(list)) {
      const f = await toWebp(f0);
      const key = Math.random().toString(36).slice(2);
      setAtts((x) => [...x, { key, name: f.name, type: f.type, size: f.size }]);
      if (f.type.startsWith('image/') && !/svg/.test(f.type)) extractPalette(f).then((p) => { if (p) setAtts((x) => x.map((a) => a.key === key ? { ...a, colors: p.colors, brand: looksLikeLogo(f.name, p) } : a)); });
      const fail = (m: string) => setAtts((x) => x.map((a) => a.key === key ? { ...a, err: m } : a));
      (async () => {
        try {
          const r = await fetch('/api/upload-url', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ projectId: id, name: f.name }) });
          const j = await r.json();
          if (!r.ok) return fail(j.error === 'AUTH' ? t('سجّل الدخول من جديد', 'Please sign in again') : j.error === 'TYPE' ? t('نوع الملف غير مسموح', 'File type not allowed') : t('تعذّر الرفع', 'Upload failed'));
          const { error } = await s.storage.from('najm-uploads').uploadToSignedUrl(j.path, j.token, f, { contentType: f.type || 'application/octet-stream' });
          if (error) return fail(/size|large|exceed/i.test(error.message) ? t('الملف كبير جداً', 'File too large') : t('تعذّر الرفع', 'Upload failed'));
          setAtts((x) => x.map((a) => a.key === key ? { ...a, url: j.publicUrl } : a));
          // every upload is also kept in the owner's library, to reuse in other projects
          remember({ name: f.name, url: j.publicUrl, path: j.path, mime: f.type, size: f.size, projectId: id });
        } catch { fail(t('مشكلة في الاتصال', 'Connection problem')); }
      })();
    }
  }
  const [talk, setTalk] = useState(false);
  const [plus, setPlus] = useState(false);
  const [libOpen, setLibOpen] = useState(false);
  function fromLibrary(a: Asset) {
    setLibOpen(false);
    if (!a.url) return;
    const key = Math.random().toString(36).slice(2);
    const type = a.mime || (/\.svg$/i.test(a.url) ? 'image/svg+xml' : a.kind === 'file' ? 'application/octet-stream' : 'image/png');
    setAtts((x) => [...x, { key, name: a.name, type, size: a.size || 0, url: a.url! }]);
    // a logo from the library brings its colours, like a fresh upload
    if (a.kind !== 'file' && !/svg/.test(type)) fetch(a.url).then((r) => r.blob()).then((b) => extractPalette(b)).then((p) => { if (p) setAtts((x) => x.map((y) => y.key === key ? { ...y, colors: p.colors, brand: a.kind === 'logo' || looksLikeLogo(a.name, p) } : y)); }).catch(() => { /* colours are optional */ });
  }
  const [summary, setSummary] = useState<{ secs: number; stars: number; imgs: number; edits: number; steps: number } | null>(null);
  const [lowHide, setLowHide] = useState(false);
  const [lowLine, setLowLine] = useState(0);
  useEffect(() => { setLowLine(lowAt()); try { setLowHide(sessionStorage.getItem('najm-low-hide') === '1'); } catch { /* private mode */ } }, []);
  useEffect(() => {
    if (!plus) return;
    const off = (e: Event) => { if (!(e.target as Element)?.closest?.('.pm')) setPlus(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setPlus(false); };
    // a click inside the preview frame never reaches this document, but it takes focus away from the window
    const away = () => setPlus(false);
    document.addEventListener('pointerdown', off); document.addEventListener('keydown', esc); window.addEventListener('blur', away);
    return () => { document.removeEventListener('pointerdown', off); document.removeEventListener('keydown', esc); window.removeEventListener('blur', away); };
  }, [plus]);
  const [talking, setTalking] = useState(false);
  const [planText, setPlanText] = useState('');
  async function discuss(v: string, proj: Project | null = project, how: '' | 'ask' | 'review' = '') {
    const project = proj;
    if (!project || talking) return;
    setTalking(true); setPlanText(''); setInput('');
    setMsgs((m) => [...m, { role: 'user', content: v }]);
    const r = await fetch('/api/plan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ projectId: project.id, message: v, mode: how || undefined, chatId: chatRef.current || undefined, private: privRef.current || undefined }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setTalking(false);
    if (r?.status === 402) { setMsgs((m) => m.slice(0, -1)); setInput(v); setPlanBlock(j?.error === 'PLAN_REQUIRED' ? 'PLAN_REQUIRED' : ''); setModal('credits'); return; }
    if (!r || !r.ok || !j.reply) { setMsgs((m) => [...m, { role: 'assistant', content: t('تعذّر الرد الآن. لم تُخصم أي نجوم. حاول مرة أخرى.', 'Could not answer now. No stars were charged. Try again.') }]); return; }
    setMsgs((m) => [...m, { role: 'assistant', content: j.reply }]); if (!how) setPlanText(j.reply); else window.dispatchEvent(new Event('najm-credits'));
  }
  function runPlan() { const v = planText; setPlanText(''); setTalk(false); run((project?.html ? '' : (project?.prompt || '') + '\n\n') + t('نفّذ هذه الخطة كما هي:\n', 'Carry out this plan as written:\n') + v); }
  // Planning is open before the first build, and afterwards on paid plans.
  const canTalk = plan !== 'free' || !project?.html;
  const [lastMode, setLastMode] = useState<Intent | ''>('');
  const [sorting, setSorting] = useState(false);
  async function send() {
    if (sorting) return;
    const v = input.trim(); const files = atts.filter((a) => a.url).map((a) => ({ url: a.url!, name: a.name, type: a.type, size: a.size }));
    if ((!v && !files.length) || uploading) return;
    if (project?.kind === 'system' && !member && !files.length && !busy && wantsSystemPinHelp(v)) {
      setInput('');
      setMsgs((prev) => [...prev, { ...loc(prev, chatRef.current || ''), role: 'assistant', content: t('admin اسم صلاحية المالك، وليس رمز الدخول. اختر رمز النظام من النافذة، أو غيّره من صفحة المشروع ← الذاكرة.', 'admin is a role, not a PIN. Set your own in this dialog, or change it from Project → Memory.') }]);
      void openSystemPin();
      return;
    }
    if (busy) {
      if (!canQueue) return;
      setQueued((q) => ({ v: q?.v ? q.v + '\n' + v : v, atts: [...(q?.atts || []), ...atts.filter((a) => a.url)] }));
      setInput(''); setAtts([]); return;
    }
    // Keep the exact draft and attachments before intent classification or clearing the composer.
    if (plan === 'free' && project?.html) { setPlanBlock('PLAN_REQUIRED'); setModal('credits'); return; }
    // Najm reads the message and decides by itself what kind of work it is; the owner never picks a mode.
    const first = !project?.html;
    let m: Intent = talk && first ? 'plan' : localIntent(v, !first).mode;
    if (!first && v && project && !(talk && canTalk)) {
      const loc = localIntent(v, true);
      if (!loc.sure) {
        setSorting(true);
        try {
          const r = await fetch('/api/intent', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ projectId: project.id, message: v }), signal: AbortSignal.timeout(7000) });
          const j = r.ok ? await r.json() : null;
          if (j?.mode && (INTENTS as string[]).includes(j.mode)) m = j.mode === 'build' && !REBUILD_RE.test(v) ? 'edit' : (j.mode as Intent);
        } catch { /* the local reading stands */ }
        setSorting(false);
      }
    } else if (talk && canTalk) m = 'plan';
    // Questions, reviews and plans need a paid plan once the site is built; otherwise the message is handled as a change.
    if (!canTalk && (m === 'plan' || m === 'ask' || m === 'review')) m = 'edit';
    if (plan === 'free' && !first && m !== 'build') m = 'edit';
    if (files.length && (m === 'ask' || m === 'review' || m === 'plan')) m = 'edit';
    setLastMode(m);
    if (m === 'plan' && v) { discuss(v); return; }
    if (m === 'ask' && v) { discuss(v, project, 'ask'); return; }
    if (m === 'review') { discuss(v || t('راجع الموقع كاملاً', 'Review the whole site'), project, 'review'); return; }
    try { if (typeof Notification !== 'undefined' && Notification.permission === 'default') Notification.requestPermission().catch(() => {}); } catch { /* not supported */ }
    setPlanText('');
    brandRef.current = atts.filter((a) => a.url && a.brand && a.colors?.length).map((a) => ({ url: a.url!, name: a.name, colors: a.colors! }));
    const base = v || (brandRef.current.length ? t('طبّق هوية الشعار المرفق على الموقع', 'Apply the attached logo’s brand to the site') : t('استخدم المرفقات', 'Use the attachments'));
    setInput(''); setAtts([]); const a = aim; setAim(null);
    const xm = (m === 'fix' || m === 'design' || m === 'optimize' || m === 'agent' ? m : '') as typeof xmode;
    run(withMode(base, '', a), files, undefined, xm || undefined);
  }
  /** Mode and picked element turn into clear instructions for the builder. */
  function withMode(text: string, m: typeof xmode, a: Picked | null) {
    let out = text;
    if (m === 'optimize') out = t('وضع التحسين: حسّن سرعة الصفحة وظهورها في البحث وسهولة استخدامها لذوي الاحتياجات (ضغط الصور وتأجيل تحميلها، وإزالة الكود غير المستخدم، والعناوين والوصف، والنصوص البديلة، والتباين)، دون تغيير الشكل أو النصوص أو الوظائف:\n', 'Optimize mode: improve page speed, search visibility and accessibility (lighter and lazy images, unused code removed, titles and descriptions, alt text, contrast) without changing the look, copy or features:\n') + out;
    if (m === 'agent') out = t('وضع الوكيل: نفّذ هذا الطلب من أوله لآخره دون أن تتوقف لتسألني. قسّمه إلى خطوات، ونفّذ كل خطوة، وتحقق من أن كل جزء يعمل فعلاً (الروابط والأزرار والنماذج والحسابات)، ثم اكتب في الملاحظة ما فعلته في كل خطوة وما يحتاج قراراً مني:\n', 'Agent mode: carry this request out end to end without stopping to ask me. Split it into steps, do each one, check that every part really works (links, buttons, forms, calculations), then list in the note what you did in each step and anything that needs my decision:\n') + out;
    if (m === 'fix') out = t('وضع الإصلاح: ابحث عن السبب الجذري لهذه المشكلة وأصلحه فقط، دون تغيير التصميم أو النصوص أو أي جزء آخر:\n', 'Fix mode: find the root cause of this problem and fix only that, without changing the design, the copy or anything else:\n') + out;
    if (m === 'design') out = t('وضع التصميم: غيّر الشكل فقط (الألوان والخطوط والمسافات والتخطيط والحركة)، ولا تغيّر النصوص أو الروابط أو الوظائف أو البيانات:\n', 'Design mode: change the look only (colours, fonts, spacing, layout, motion); do not change copy, links, features or data:\n') + out;
    if (a) out += t(`\n\nطبّق الطلب على هذا العنصر فقط (${a.tag}) ولا تغيّر أي جزء آخر من الصفحة:\n`, `\n\nApply the request to this element only (${a.tag}) and change nothing else on the page:\n`) + '```html\n' + a.html.slice(0, 1500) + '\n```';
    return out;
  }
  function openChat(to: string) {
    if (busy || talking) return;
    setChatMenu(false); setDelAsk(false);
    privRef.current = false; setPriv(false); chatRef.current = to; setChatId(to); setMsgs([]); load();
  }
  function openPrivate() {
    if (busy || talking) return;
    setChatMenu(false); setDelAsk(false);
    privRef.current = true; setPriv(true); chatRef.current = ''; setChatId(''); setMsgs([]);
  }
  async function newChat() {
    if (!project || busy || talking || !chats) return;
    const { data: u } = await sb().auth.getUser(); if (!u.user) return;
    const title = t('محادثة ', 'Chat ') + (chats.length + 2);
    const { data } = await sb().from('najm_chats').insert({ project_id: project.id, owner: u.user.id, title }).select('id,title').single();
    if (!data) { setChatMenu(false); return; }
    setChats((c) => [...(c || []), data as { id: string; title: string }]); openChat((data as { id: string }).id);
  }
  // A new chat that starts with a copy of what was said before this request, with the request ready to edit.
  async function branchFrom(m: Msg, text: string) {
    if (!project || busy || talking || !chats || chats.length >= MAX_CHATS || typeof m.id !== 'number') return;
    const { data: u } = await sb().auth.getUser(); if (!u.user) return;
    const rows = branchRows(msgs, m.id);
    const { data } = await sb().from('najm_chats').insert({ project_id: project.id, owner: u.user.id, title: branchTitle(text, lang === 'ar') }).select('id,title').single();
    if (!data) return;
    const nid = (data as { id: string }).id;
    if (rows.length) {
      const { error } = await sb().from('najm_messages').insert(rows.map((r) => ({ project_id: project.id, owner: u.user!.id, chat_id: nid, role: r.role, content: r.content })));
      if (error) { await sb().from('najm_chats').delete().eq('id', nid); return; } // never leave a half-copied branch
    }
    setChats((c) => [...(c || []), data as { id: string; title: string }]); openChat(nid);
    setInput(text); setTimeout(() => taRef.current?.focus(), 60);
  }
  async function removeChat() {
    const at = chatRef.current; if (!at || busy || talking) return;
    if (!delAsk) { setDelAsk(true); return; }
    await sb().from('najm_chats').delete().eq('id', at);
    setChats((c) => (c || []).filter((x) => x.id !== at)); openChat('');
  }
  const chatName = priv ? t('محادثة خاصة', 'Private chat') : chatId ? (chats?.find((c) => c.id === chatId)?.title || t('محادثة', 'Chat')) : t('المحادثة الرئيسية', 'Main chat');
  const [chatQ, setChatQ] = useState(''); const [chatSearch, setChatSearch] = useState(false);
  const shown = useMemo(() => { const q = chatQ.trim().toLowerCase(); return q ? msgs.filter((m) => m.content.toLowerCase().includes(q)) : msgs; }, [msgs, chatQ]);
  // the same search in the project's other chats, so a request made elsewhere is found from here
  const [chatElse, setChatElse] = useState<{ id: string; title: string; n: number }[]>([]);
  useEffect(() => {
    const pat = likePattern(chatQ);
    if (!pat || priv || !chats?.length) { setChatElse([]); return; }
    let live = true;
    const tm = setTimeout(async () => {
      const { data } = await sb().from('najm_messages').select('chat_id').eq('project_id', id).ilike('content', pat).limit(200);
      if (live) setChatElse(otherChatHits((data || []) as { chat_id: string | null }[], chatId, chats));
    }, 400);
    return () => { live = false; clearTimeout(tm); };
  }, [chatQ, chatId, chats, priv, id]);
  const chatBar = project?.html ? (
    <div className={'chs' + (priv ? ' priv' : '')}>
      <button type="button" className="chs-btn" onClick={() => { setChatMenu((x) => !x); setDelAsk(false); }} disabled={busy || talking} aria-haspopup="menu" aria-expanded={chatMenu}>
        {priv ? <Lock size={14} /> : <MessagesSquare size={14} />}<b>{chatName}</b><ChevronDown size={14} />
      </button>
      {priv && <small>{t('ينفّذ نجم طلبك ولا يحفظ نص هذه المحادثة.', 'Najm does the work and keeps no text of this chat.')}</small>}
      {!priv && <button type="button" className="chs-btn chs-s" aria-label={t('بحث في المحادثة', 'Search the chat')} aria-pressed={chatSearch} onClick={() => { setChatSearch((x) => !x); setChatQ(''); }}><Search size={14} /></button>}
      {chatSearch && <input className="input chs-q" dir="auto" autoFocus value={chatQ} onChange={(e) => setChatQ(e.target.value)} placeholder={t('ابحث في الرسائل…', 'Search messages…')} />}
      {chatMenu && (
        <div className="chs-menu" role="menu">
          <button type="button" role="menuitem" className={!priv && !chatId ? 'on' : ''} onClick={() => openChat('')}><MessagesSquare size={15} /><span>{t('المحادثة الرئيسية', 'Main chat')}</span></button>
          {(chats || []).map((c) => <button key={c.id} type="button" role="menuitem" className={!priv && chatId === c.id ? 'on' : ''} onClick={() => openChat(c.id)}><MessagesSquare size={15} /><span>{c.title}</span></button>)}
          {chats && chats.length < MAX_CHATS && <button type="button" role="menuitem" onClick={newChat}><Plus size={15} /><span>{t('محادثة جديدة', 'New chat')}</span></button>}
          <button type="button" role="menuitem" className={priv ? 'on' : ''} onClick={openPrivate}><Lock size={15} /><span>{t('محادثة خاصة', 'Private chat')}<small>{t('لا يُحفظ نصها', 'Its text is not saved')}</small></span></button>
          {!priv && chatId && <button type="button" role="menuitem" className="del" onClick={removeChat}><Trash2 size={15} /><span>{delAsk ? t('اضغط مرة أخرى لتأكيد الحذف', 'Press again to delete') : t('حذف هذه المحادثة', 'Delete this chat')}</span></button>}
        </div>
      )}
    </div>
  ) : null;
  const dirList = useMemo(() => pickDirections(project?.prompt || '', project?.kind || 'website'), [project?.prompt, project?.kind]);
  const plusMenu = (
    <div className="pm">
      <button type="button" data-tour="plus" className={'chip pm-btn' + (plus ? ' on' : '')} onClick={() => setPlus((x) => !x)} disabled={busy && !canQueue} aria-haspopup="menu" aria-expanded={plus} aria-label={t('إضافة', 'Add')} title={t('إضافة', 'Add')}><Plus size={18} /></button>
      {plus && (
        <div className="pm-menu" role="menu">
          <button type="button" role="menuitem" onClick={() => { setPlus(false); fileRef.current?.click(); }}><Paperclip size={16} /><span><b>{t('صور أو ملفات', 'Images or files')}</b><small>{t('شعار، صور، قائمة أسعار، ملف PDF', 'Logo, photos, price list, PDF')}</small></span></button>
          <button type="button" role="menuitem" onClick={() => { setPlus(false); setLibOpen(true); }}><Library size={16} /><span><b>{t('من مكتبتي', 'From my library')}</b><small>{t('شعار أو صورة أو ملف رفعته في مشروع آخر', 'A logo, image or file from another project')}</small></span></button>
          {!member && <button type="button" role="menuitem" onClick={() => { setPlus(false); openData(); }}><Table2 size={16} /><span><b>{t('أضف بياناتك', 'Add your data')}</b><small>{t('ملف Excel أو CSV فيه منتجاتك أو أسعارك', 'An Excel or CSV file with your products or prices')}</small></span></button>}
          {process.env.NEXT_PUBLIC_NAJM_VOICE_AGENT && <button type="button" role="menuitem" onClick={() => { setPlus(false); window.dispatchEvent(new Event('najm-voice')); }}><Phone size={16} /><span><b>{t('تحدّث مع نجم', 'Talk to Najm')}</b><small>{t('مكالمة صوتية يشرح فيها ويساعدك', 'A voice call that guides you')}</small></span></button>}
          {project?.html && !member && plan !== 'free' && <button type="button" role="menuitem" onClick={() => { setPlus(false); openReview(); }}><MessageSquareText size={16} /><span><b>{t('رابط مراجعة خاص', 'Private review link')}</b><small>{t('اعرض التصميم على عميلك أو شريكك قبل النشر', 'Show the design to your client or partner before publishing')}</small></span></button>}
          {project?.html && <button type="button" role="menuitem" onClick={() => { setPlus(false); openVersions(); }}><History size={16} /><span><b>{t('سجل النسخ', 'Version history')}</b><small>{t('ارجع إلى أي نسخة سابقة مجاناً', 'Go back to any earlier version for free')}</small></span></button>}
          {project?.html && <button type="button" role="menuitem" onClick={() => { setPlus(false); window.dispatchEvent(new Event('najm-tour')); }}><LifeBuoy size={16} /><span><b>{t('جولة تعريفية', 'Quick tour')}</b><small>{t('تعرّف على أدوات هذه الشاشة في دقيقة', 'Learn this screen\'s tools in a minute')}</small></span></button>}
        </div>)}
      {libOpen && <LibraryPicker kinds={['image', 'logo', 'file']} onPick={fromLibrary} onClose={() => setLibOpen(false)} t={t} />}
    </div>);
  // No mode menu: Najm sorts every message itself. One quiet word shows what it understood, and it changes with each message.
  const typed = input.trim();
  const modeShown: Intent | '' = sorting ? '' : typed ? (talk && !project?.html ? 'plan' : localIntent(typed, !!project?.html).mode) : lastMode;
  const modeSw = sorting || modeShown
    ? <span className="mode-auto" aria-live="polite" title={t('نجم يحدد نوع طلبك تلقائياً مع كل رسالة', 'Najm works out the kind of each request by itself')}>{sorting ? t('نجم يقرأ طلبك', 'Reading your request') : t(INTENT_LABEL[modeShown as Intent][0], INTENT_LABEL[modeShown as Intent][1])}</span>
    : null;
  function buildFirst() { const files = atts.filter((a) => a.url).map((a) => ({ url: a.url!, name: a.name, type: a.type, size: a.size })); brandRef.current = atts.filter((a) => a.url && a.brand && a.colors?.length).map((a) => ({ url: a.url!, name: a.name, colors: a.colors! })); setAtts([]); run(undefined, files); }

  // Direct text editing: the preview reports the clicked text, the server replaces it in the saved site (free).
  const syncFrame = useCallback((mode: boolean) => { frameRef.current?.contentWindow?.postMessage({ najmMode: mode, najmScroll: scrollRef.current }, '*'); }, []);
  useEffect(() => { syncFrame(editMode); if (!editMode) { setEdit(null); setEditNote(''); } }, [editMode, syncFrame]);
  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (!frameRef.current || e.source !== frameRef.current.contentWindow) return;
      const d = (e.data as { najmEdit?: { text?: unknown; idx?: unknown; total?: unknown; y?: unknown } } | null)?.najmEdit;
      if (!d || typeof d.text !== 'string' || !d.text) return;
      scrollRef.current = Number(d.y) || 0;
      setEdit({ text: d.text, idx: Number(d.idx) || 0, total: Number(d.total) || 1 }); setEditVal(d.text); setEditNote('');
    };
    window.addEventListener('message', on);
    return () => window.removeEventListener('message', on);
  }, []);
  // A project started from a ready template: one short form makes it the owner's own (name, number, colour, logo).
  const [su, setSu] = useState({ name: '', phone: '', color: '' });
  useEffect(() => { if (sp.get('setup') === '1') setModal('setup'); }, []); // eslint-disable-line
  function applySetup() {
    const pts: string[] = [];
    if (su.name.trim()) pts.push(t(`اسم المشروع «${su.name.trim()}»: ضعه مكان الاسم الحالي في كل مكان يظهر فيه (عنوان الصفحة والترويسة والتذييل والنصوص).`, `Business name "${su.name.trim()}": use it everywhere the current name appears (page title, header, footer, copy).`));
    if (su.phone.trim()) pts.push(t(`رقم الواتساب والهاتف ${su.phone.trim()}: ضعه في كل أزرار وروابط التواصل والطلب.`, `WhatsApp and phone number ${su.phone.trim()}: use it in every contact and order button and link.`));
    if (su.color) pts.push(t(`اللون المميز ${su.color}: استخدمه بدل لون القالب في الأزرار والعناوين البارزة مع الحفاظ على وضوح القراءة.`, `Accent colour ${su.color}: use it instead of the template colour for buttons and highlights, keeping text readable.`));
    const files = atts.filter((a) => a.url).map((a) => ({ url: a.url!, name: a.name, type: a.type, size: a.size }));
    if (files.length) pts.push(t('الشعار المرفق: ضعه مكان الاسم المكتوب في الترويسة والتذييل.', 'The attached logo: use it in place of the text wordmark in the header and footer.'));
    if (!pts.length) { setModal(''); return; }
    brandRef.current = atts.filter((a) => a.url && a.brand && a.colors?.length).map((a) => ({ url: a.url!, name: a.name, colors: a.colors! }));
    setAtts([]); setModal('');
    // the project carries the owner's business name from now on
    if (su.name.trim()) sb().from('najm_projects').update({ name: su.name.trim().slice(0, 60) }).eq('id', id).then(() => {});
    run(t('هذا قالب جاهز، اجعله موقعي بهذه البيانات فقط دون تغيير أي شيء آخر في التصميم أو الأقسام:\n', 'This is a ready template. Make it mine with these details only, changing nothing else in the design or sections:\n') + pts.map((x, i) => `${i + 1}. ${x}`).join('\n'), files);
  }
  // A control in the preview that still waits for something from the owner says so when it is clicked.
  const [need, setNeed] = useState<{ text: string; label: string } | null>(null);
  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (!frameRef.current || e.source !== frameRef.current.contentWindow) return;
      const d = (e.data as { najmNeeds?: { text?: unknown; label?: unknown } } | null)?.najmNeeds;
      const text = ownerNeedText(d?.text);
      if (!d || !text) return;
      setNeed({ text, label: typeof d.label === 'string' ? d.label.slice(0, 60) : '' });
    };
    window.addEventListener('message', on);
    return () => window.removeEventListener('message', on);
  }, []);
  useEffect(() => { if (busy) setNeed(null); }, [busy]);
  const needs = useMemo(() => needsOf(project?.html), [project?.html]);
  function answerNeed(text: string) { setNeed(null); setTab('chat'); setInput((x) => (x.trim() ? x : text.replace(/[.،؛:]+$/, '') + ': ')); setTimeout(() => { const ta = taRef.current; if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); } }, 40); }
  async function saveStudio() {
    if (!project || stuBusy || !studio.ops.length) return;
    setStuBusy(true); setStuNote('');
    const r = await fetch('/api/visual', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ projectId: project.id, ops: studio.ops, base: (project.html || '').length }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setStuBusy(false);
    if (!r || !r.ok) {
      const e = j?.error;
      setStuNote(e === 'CHANGED' ? t('تغيّر الموقع أثناء التعديل. ألغِ وأعد المحاولة.', 'The site changed while you edited. Cancel and try again.') : e === 'BUSY' ? t('المشروع قيد البناء الآن.', 'The project is building now.') : e === 'PAUSED' ? t('الحفظ متوقف مؤقتاً لأعمال صيانة. أعد المحاولة بعد قليل.', 'Saving is paused for maintenance. Try again shortly.') : e === 'CRITICAL' ? t('هذا التعديل يسبب مشكلة تمنع النشر في موقعك المنشور.', 'This edit causes a problem that blocks publishing on your live site.') : e === 'EDITORS_ONLY' ? t('صلاحيتك في هذا المشروع لا تسمح بالتعديل.', 'Your role on this project cannot edit.') : t('تعذّر الحفظ. حاول مرة أخرى.', 'Could not save. Try again.'));
      return;
    }
    studio.reset(); studio.setOn(false); await load(); testAfter.current = true;
    setMsgs((x) => [...x, { role: 'assistant', content: t('حفظتُ تعديلاتك البصرية دون خصم أي نجوم، وهي في سجل النسخ.', 'Saved your visual edits for free. They are in the version history.') }]);
  }
  async function saveEdit() {
    if (!edit || !project || editBusy) return;
    const v = editVal.replace(/\s+/g, ' ').trim();
    if (!v) { setEditNote(t('اكتب النص الجديد أولاً.', 'Type the new text first.')); return; }
    if (v === edit.text) { setEdit(null); return; }
    setEditBusy(true); setEditNote('');
    const r = await fetch('/api/textedit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ projectId: project.id, old: edit.text, text: v, idx: edit.idx, total: edit.total }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setEditBusy(false);
    if (!r || !r.ok || !j.html) {
      if (r?.status === 402) { setEdit(null); setEditMode(false); setPlanBlock('PLAN_REQUIRED'); setModal('credits'); return; }
      setEditNote(j.error === 'BUSY' ? t('هناك عملية بناء جارية. انتظر حتى تنتهي.', 'A build is running. Wait until it finishes.')
        : ['NOT_FOUND', 'AMBIGUOUS'].includes(j.error) ? t('هذا النص تُنشئه الصفحة تلقائياً ولا يمكن تعديله مباشرة. اطلب تعديله من المحادثة.', 'This text is generated by the page and cannot be edited directly. Ask for the change in the chat.')
        : t('تعذّر حفظ التعديل. حاول مرة أخرى.', 'Could not save the change. Try again.'));
      return;
    }
    setProject((p) => p ? { ...p, html: j.html } : p); setEdit(null);
  }

  // Draft compare: keep both sides scrolled together, follow the screen width, and drag the before/after handle.
  useEffect(() => {
    const on = (e: MessageEvent) => {
      const y = (e.data as { najmCmp?: { y?: unknown } } | null)?.najmCmp?.y;
      if (typeof y !== 'number') return;
      const a = liveFrame.current?.contentWindow, b = draftFrame.current?.contentWindow;
      if (e.source === a) b?.postMessage({ najmCmpY: y }, '*'); else if (e.source === b) a?.postMessage({ najmCmpY: y }, '*');
    };
    window.addEventListener('message', on);
    return () => window.removeEventListener('message', on);
  }, []);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1100px)');
    const f = () => setWide(mq.matches); f();
    mq.addEventListener('change', f);
    return () => mq.removeEventListener('change', f);
  }, []);
  useEffect(() => { if (draft) { setEditMode(false); setDiscardAsk(false); setDraftStale(false); setDraftNote(''); } }, [draft?.updated_at]); // eslint-disable-line
  const view = cmpView === 'side' && !wide ? 'slider' : cmpView;
  const cmpAt = (x: number) => { const r = cmpRef.current?.getBoundingClientRect(); if (!r || !r.width) return; setCmpPos(Math.min(98, Math.max(2, ((x - r.left) / r.width) * 100))); };
  function cmpKey(e: React.KeyboardEvent) {
    const step = e.shiftKey ? 10 : 3;
    if (e.key === 'ArrowLeft') { e.preventDefault(); setCmpPos((v) => Math.max(2, v - step)); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); setCmpPos((v) => Math.min(98, v + step)); }
    else if (e.key === 'Home') { e.preventDefault(); setCmpPos(2); }
    else if (e.key === 'End') { e.preventDefault(); setCmpPos(98); }
  }
  async function openDraftTest() {
    if (!draft || tester.running || busy) return;
    setTestFor('draft'); setHealNote(''); setModal('test');
    await tester.run(draft.html, { target: 'draft' });
  }
  async function applyDraft(force = false) {
    if (!draft || draftBusy || busy) return;
    setDraftBusy(true); setDraftNote('');
    const savedHtml = draft.html;
    const system = project?.kind === 'system';
    const testedHash = system ? await shaHex(savedHtml).catch(() => '') : '';
    if (system && (!testedHash || !verifiedDraftCheck(tester.result, testedHash))) {
      setDraftBusy(false);
      await openDraftTest();
      return;
    }
    const { data, error } = system
      ? await sb().rpc('najm_apply_checked_system_draft', { p_project: id, p_hash: testedHash, p_force: force })
      : await sb().rpc('najm_draft_apply', { p_project: id, p_force: force });
    setDraftBusy(false);
    const r = (data || {}) as { ok?: boolean; error?: string };
    if (error || !r.ok) {
      if (r.error === 'STALE') { setDraftStale(true); setDraftNote(t('تغيّر موقعك الحالي بعد إنشاء هذه المسودة (استعادة نسخة أو تعديل نص أو كود). اعتمادها يستبدل تلك التغييرات، وتبقى كلها محفوظة في سجل النسخ.', 'Your live site changed after this draft was made (a restore, a text or a code edit). Applying it replaces those changes; everything stays in the version history.')); return; }
      if (r.error === 'NO_DRAFT') { await load(); return; }
      if (r.error === 'DRAFT_CHANGED' || r.error === 'DRAFT_CHECK_REQUIRED') {
        setDraftNote(t('المسودة تحتاج اختباراً ناجحاً لنفس النسخة قبل اعتمادها.', 'This exact draft needs a passing test before it can be applied.'));
        await load();
        return;
      }
      setDraftNote(r.error === 'BUSY' ? t('هناك عملية بناء جارية. انتظر حتى تنتهي.', 'A build is running. Wait until it finishes.') : t('تعذّر اعتماد المسودة. حاول مرة أخرى.', 'Could not apply the draft. Try again.'));
      return;
    }
    const landed = await load();
    if (!landed || landed.savedPreview.live !== savedHtml) {
      setDraftNote(t('لم أتمكن من تأكيد أن النسخة المختبرة هي النسخة الحالية. افحص المعاينة قبل اعتبارها معتمدة.', 'I could not verify the tested draft is the current version. Check the preview before treating it as applied.'));
      return;
    }
    let rulesNote = '';
    if (system) {
      const names = readSchema(savedHtml).map((d) => d.name);
      const warning = t(' لم أتحقق من قواعد كل الجداول؛ راجع حقول البيانات قبل استخدامها ببيانات حقيقية.', ' I could not verify the rules for every table; review the data fields before using live data.');
      // a system with no declared rules (built before rules existed) gets no warning here: nothing changed for it
      if (names.length) {
        try {
          const { data: rules, error: rulesError } = await sb().from('najm_collections').select('name,fields').eq('project_id', id).in('name', names);
          if (rulesError || names.some((name) => !(rules || []).some((r) => r.name === name && Array.isArray(r.fields) && r.fields.length))) rulesNote = warning;
        } catch { rulesNote = warning; }
      }
    }
    setModal('');
    setMsgs((x) => [...x, { role: 'assistant', content: (project?.published
      ? t('تحققتُ من أن النسخة المعتمدة أصبحت النسخة الحالية. راجع رابط النشر بعد تحديث الصفحة.', 'I verified the approved draft is the current version. Refresh the published link to review it.')
      : t('اعتمدتُ المسودة فأصبحت موقعك الحالي، وحُفظت في سجل النسخ.', 'Applied. The draft is now your current site and is saved in the version history.')) + rulesNote }]);
  }
  async function discardDraft() {
    if (!draft || draftBusy || busy) return;
    if (!discardAsk) { setDiscardAsk(true); return; }
    setDraftBusy(true); setDraftNote('');
    const { error } = await sb().from('najm_drafts').delete().eq('project_id', id);
    setDraftBusy(false); setDiscardAsk(false);
    if (error) { setDraftNote(t('تعذّر تجاهل المسودة. حاول مرة أخرى.', 'Could not discard the draft. Try again.')); return; }
    await load();
    setMsgs((x) => [...x, { role: 'assistant', content: t('تجاهلتُ المسودة، وبقي موقعك كما هو.', 'Discarded. Your site stays as it was.') }]);
  }
  // Customer accounts on the published site (owner switch).
  const [acct, setAcct] = useState<boolean | null>(null);
  const [acctOff, setAcctOff] = useState(false);
  const [acctBusy, setAcctBusy] = useState(false);
  async function loadAcct() {
    const { data, error } = await sb().from('najm_site_accounts').select('enabled').eq('project_id', id).maybeSingle();
    setAcctOff(!!error); setAcct(error ? null : !!data?.enabled);
  }
  async function toggleAcct() {
    if (acct === null || acctBusy) return;
    setAcctBusy(true);
    const { data, error } = await sb().rpc('najm_site_accounts_set', { p_project: id, p_on: !acct });
    setAcctBusy(false);
    if (!error) setAcct(data === true);
  }

  const [dt, setDt] = useState<Table | null>(null); const [dtName, setDtName] = useState(''); const [dtErr, setDtErr] = useState(''); const [dtBusy, setDtBusy] = useState(false); const [dtNote, setDtNote] = useState('');
  function openData() { setDt(null); setDtName(''); setDtErr(''); setDtNote(''); setModal('data'); }
  async function pickData(f?: File) {
    if (!f) return; setDtErr(''); setDt(null);
    try { setDt(await readTable(f)); setDtName(f.name); }
    catch (e) { const c = (e as Error).message; setDtErr(c === 'SIZE' ? t('الملف أكبر من 5 ميغابايت.', 'The file is larger than 5 MB.') : c === 'TYPE' ? t('اختر ملف Excel بصيغة xlsx أو ملف CSV.', 'Choose an Excel .xlsx or a CSV file.') : c === 'EMPTY' ? t('لم أجد في الملف جدولاً فيه صف عناوين وصف بيانات واحد على الأقل.', 'No table with a header row and at least one data row was found.') : t('تعذّرت قراءة الملف. احفظه من Excel بصيغة xlsx أو CSV ثم حاول مرة أخرى.', 'Could not read the file. Save it from Excel as .xlsx or CSV and try again.')); }
  }
  async function sendData() {
    if (!dt || !project) return; setDtBusy(true); setDtErr('');
    try {
      const csv = new File([toCsv(dt)], 'data-' + Date.now() + '.csv', { type: 'text/csv' });
      const r = await fetch('/api/upload-url', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ projectId: id, name: csv.name }) });
      const j = await r.json(); if (!r.ok) throw new Error(j.error);
      const { error } = await sb().storage.from('najm-uploads').uploadToSignedUrl(j.path, j.token, csv, { contentType: 'text/csv' });
      if (error) throw new Error(error.message);
      setDtBusy(false); setModal(''); setTalk(false);
      run(t(`أضف البيانات في الملف المرفق إلى ${project.html ? 'الموقع في القسم المناسب لها، وأنشئ قسماً جديداً بالتصميم نفسه إن لم يوجد' : 'المشروع'}. استخدم كل الصفوف كما هي ولا تختلق بيانات غير موجودة في الملف.`, 'Add the data in the attached file to the right section, creating a new section in the same design if needed. Use every row as is and invent nothing.') + (dtNote.trim() ? ' ' + dtNote.trim() : ''), [{ url: j.publicUrl, name: dtName || csv.name, type: 'text/csv', size: csv.size }]);
    } catch { setDtBusy(false); setDtErr(t('تعذّر رفع البيانات. حاول مرة أخرى.', 'Could not upload the data. Try again.')); }
  }
  type RvNote = { id: number; name: string; body: string; done: boolean; created_at: string; kind?: 'note' | 'approve' | 'changes'; anchor?: string | null; reply?: string | null };
  const [rvReply, setRvReply] = useState<Record<number, string>>({});
  const [rv, setRv] = useState<{ token: string; expires_at: string } | null>(null); const [rvNotes, setRvNotes] = useState<RvNote[]>([]);
  const [rvBusy, setRvBusy] = useState(false); const [rvErr, setRvErr] = useState(''); const [rvCopied, setRvCopied] = useState(false); const [rvOff, setRvOff] = useState(false);
  const rvUrl = rv ? `${SITES_ORIGIN}/s/review/${rv.token}` : '';
  const [rvNew, setRvNew] = useState(0); const [rvSync, setRvSync] = useState(false);
  const [rvLoading, setRvLoading] = useState(false); const [rvRefreshError, setRvRefreshError] = useState(false);
  const rvRefresh = useRef<(() => Promise<void>) | null>(null); const rvMutation = useRef(0);
  function openReview() {
    setRvLoading(true); setModal('review'); setRvErr(''); setRvCopied(false); setRvOff(false); setRvRefreshError(false); setRvNew(0); setRvReply({});
    setRv(null); setRvNotes([]);
  }
  // All link/notes reads share a single in-flight request. Poll only while the dialog is open,
  // discard responses from before a successful owner mutation or after the window closes.
  useEffect(() => {
    if (modal !== 'review') return;
    let active = true; let inFlight = false; let initial = true; let seen = new Set<number>();
    const loadReview = async () => {
      if (!active || inFlight || document.visibilityState === 'hidden') return;
      inFlight = true; const mutation = rvMutation.current; const client = sb();
      if (!initial) setRvSync(true);
      try {
        const [l, n] = await Promise.all([
          client.from('najm_review_links').select('token,expires_at').eq('project_id', id).gt('expires_at', new Date().toISOString()).maybeSingle(),
          client.from('najm_review_notes').select('*').eq('project_id', id).order('id', { ascending: false }).limit(30),
        ]);
        if (!active || mutation !== rvMutation.current) return;
        if (l.error || n.error) { setRvRefreshError(true); if (initial && l.error?.code === '42P01') setRvOff(true); return; }
        const notes = (n.data as RvNote[]) || [];
        if (!initial) { const fresh = notes.filter((note) => !seen.has(note.id)).length; if (fresh) setRvNew((count) => count + fresh); }
        seen = new Set(notes.map((note) => note.id)); initial = false;
        setRvRefreshError(false); setRvOff(false); setRv(l.data || null); setRvNotes(notes);
      } catch { if (active) setRvRefreshError(true); }
      finally { inFlight = false; if (active) { setRvLoading(false); setRvSync(false); } }
    };
    rvRefresh.current = loadReview;
    void loadReview();
    const timer = window.setInterval(() => void loadReview(), 12000);
    const onFocus = () => void loadReview();
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => { active = false; rvRefresh.current = null; window.clearInterval(timer); window.removeEventListener('focus', onFocus); document.removeEventListener('visibilitychange', onFocus); };
  }, [id, modal]);
  async function setReview(on: boolean) {
    rvMutation.current++; setRvBusy(true); setRvErr('');
    const { data, error } = await sb().rpc('najm_review_link', { p_project: id, p_on: on });
    rvMutation.current++; setRvBusy(false);
    const r = (data || {}) as { ok?: boolean; token?: string | null; expires_at?: string; error?: string };
    if (error || !r.ok) { setRvErr(r.error === 'PLAN_REQUIRED' ? t('رابط المراجعة متاح في الباقات المدفوعة.', 'The review link is available on paid plans.') : t('تعذّر تنفيذ الطلب. حاول مرة أخرى.', 'Could not do that. Try again.')); return; }
    setRv(on && r.token ? { token: r.token, expires_at: r.expires_at || '' } : null);
  }
  async function copyReview() { try { await navigator.clipboard.writeText(rvUrl); setRvCopied(true); setTimeout(() => setRvCopied(false), 2500); } catch { setRvCopied(false); } }
  async function replyNote(n: RvNote) {
    const v = (rvReply[n.id] ?? '').trim();
    rvMutation.current++;
    const { data, error } = await sb().rpc('najm_review_reply', { p_id: n.id, p_reply: v });
    rvMutation.current++;
    if (error || !data) { setRvErr(t('تعذّر حفظ الرد. حاول مرة أخرى.', 'Could not save the reply. Try again.')); return; }
    setRvNotes((x) => x.map((y) => y.id === n.id ? { ...y, reply: v || null } : y)); setRvReply((r) => { const c = { ...r }; delete c[n.id]; return c; });
  }
  // Preparing an edit is not proof that it was executed. Only mark it handled after the owner
  // explicitly confirms the result; cancelling or failing a draft leaves the note open.
  function useNote(n: RvNote) { setModal(''); setTalk(false); setInput(t('نفّذ هذه الملاحظة من مراجع التصميم دون تغيير أي شيء آخر: ', 'Apply this reviewer note without changing anything else: ') + n.body); }
  async function markReviewDone(n: RvNote) {
    if (rvBusy) return;
    rvMutation.current++; setRvBusy(true); setRvErr('');
    const { data, error } = await sb().rpc('najm_review_note_done', { p_id: n.id });
    rvMutation.current++; setRvBusy(false);
    if (error || data !== true) { setRvErr(t('تعذّر تأكيد معالجة الملاحظة. حاول مرة أخرى.', 'Could not mark the note as addressed. Please try again.')); return; }
    setRvNotes((x) => x.map((y) => y.id === n.id ? { ...y, done: true } : y));
  }
  async function openVersions() {
    setModal('versions'); setVers(null); setVSel(null); setVHtml(''); setVNote('');
    const r = await fetch('/api/versions?project=' + id).then((x) => x.json()).catch(() => ({}));
    const list = (r.versions || []) as Ver[]; setVers(list);
    if (list[1]) pickVersion(list[1].id); else if (list[0]) pickVersion(list[0].id);
  }
  async function pickVersion(v: number) {
    setVSel(v); setVHtml('');
    const h = await fetch('/api/versions?id=' + v).then((x) => x.ok ? x.text() : '').catch(() => '');
    setVDiff(h && project?.html ? lineDiff(project.html, h) : null);
    setVHtml(h ? withSafeHead(rewriteImages(h)).replace(/<head[^>]*>/i, (m) => m + PREVIEW_SHIM + PREVIEW_NAV) : '');
  }
  async function restoreVersion() {
    if (!vSel) return; setVBusy(true); setVNote('');
    const r = await fetch('/api/versions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ versionId: vSel }) });
    setVBusy(false);
    if (!r.ok) { const j = await r.json().catch(() => ({})); setVNote(j.error === 'BUSY' ? t('هناك عملية بناء جارية. انتظر حتى تنتهي.', 'A build is running. Wait until it finishes.') : t('تعذّرت الاستعادة. حاول مرة أخرى.', 'Could not restore. Try again.')); return; }
    await load(); setModal(''); setTab('preview');
    setMsgs((x) => [...x, { role: 'assistant', content: t('استعدتُ النسخة المختارة وأصبحت هي الموقع الحالي، دون خصم أي نجوم. النسخة التي كانت قبلها محفوظة في السجل.', 'Restored the selected version as your current site, free. The previous one is kept in the history.') }]);
  }
  const pickedText = (sug: string[]) => { const list = sug.filter((x) => picked.includes(x)); return list.length === 1 ? list[0] : t('نفّذ التالي معاً:', 'Do all of the following:') + '\n' + list.map((x, i) => `${i + 1}. ${x}`).join('\n'); };
  function runPicked(sug: string[]) { if (busy) return; const v = pickedText(sug); setPicked([]); run(v); }
  function editPicked(sug: string[]) { setInput(pickedText(sug)); setPicked([]); setTimeout(() => taRef.current?.focus(), 30); }

  async function saveName(name: string) { if (!project || !name.trim()) return; await sb().from('najm_projects').update({ name: name.trim() }).eq('id', project.id); }

  const trialOpen = plan === 'free' && !!trial && trial.project === id && !(trial.until && new Date(trial.until).getTime() <= Date.now());
  async function openSystemPin() {
    if (!project || member || project.kind !== 'system') return;
    setNote(''); setSystemPin(''); setSystemPinAgain(''); setPinStatus(null); setModal('system-pin');
    setPinWorking(true);
    const { data, error } = await sb().rpc('najm_system_pin_configured', { p_project: project.id });
    setPinWorking(false);
    if (error || typeof data !== 'boolean') { setNote(t('تعذّر التحقق من إعداد الرمز. جرّب مرة ثانية.', 'Could not check the PIN setting. Please try again.')); return; }
    setPinStatus(data);
  }
  async function saveSystemPin() {
    if (!project || member || project.kind !== 'system' || pinStatus !== false || pinWorking) return;
    const pinValue = systemPinDigits(systemPin);
    if (!validSystemPin(pinValue) || systemPinDigits(systemPinAgain) !== pinValue) return;
    setPinWorking(true); setNote('');
    try {
      const { error } = await sb().rpc('najm_setup_system_pin', { p_project: project.id, p_pin: pinValue });
      if (error) { setNote(t('تعذّر حفظ الرمز. تأكّد من اتصالك وجرّب مرة ثانية.', 'Could not save the PIN. Check your connection and try again.')); return; }
      setSystemPin(''); setSystemPinAgain(''); setPinStatus(true); setModal('publish');
    } catch { setNote(t('تعذّر حفظ الرمز. جرّب مرة ثانية.', 'Could not save the PIN. Please try again.')); }
    finally { setPinWorking(false); }
  }
  function openPublish() {
    if (plan === 'free' && !trialOpen && !project?.published) { setPlanBlock('PLAN_REQUIRED'); setModal('credits'); return; }
    setNote(''); setModal('publish');
  }
  const trialErr = (m: string) => /TRIAL_USED/.test(m) ? t('استخدمت التجربة المجانية لموقع آخر. اشترك في باقة لتنشر هذا الموقع.', 'You used the free trial on another site. Subscribe to publish this one.')
    : /TRIAL_ENDED/.test(m) ? t('انتهت أيام التجربة المجانية. اشترك في باقة لتعيد نشر موقعك.', 'The free trial days ended. Subscribe to publish again.')
    : /TRIAL_CHANGED/.test(m) ? t('التجربة المجانية تنشر التصميم الأول كما بناه نجم فقط.', 'The free trial publishes only the first design Najm built.')
    : /TRIAL_CONFIRM/.test(m) ? t('أكّد بريدك الإلكتروني أولاً من الرسالة التي وصلتك، ثم انشر.', 'Confirm your email from the message we sent, then publish.')
    : /TRIAL_FULL/.test(m) ? t('اكتمل عدد التجارب المجانية لليوم. حاول غداً أو اشترك في باقة.', 'Today\'s free trials are full. Try tomorrow or subscribe.')
    : /PLAN_REQUIRED/.test(m) ? t('النشر متاح في الباقات المدفوعة.', 'Publishing needs a paid plan.') : '';
  // Publishing runs the browser test first, which takes a few seconds: the button says so and cannot be pressed twice.
  const [publishing, setPublishing] = useState(false);
  async function publish(on: boolean, ack = false) {
    if (publishing) return;
    setPublishing(true);
    try { await publishRun(on, ack); } finally { setPublishing(false); }
  }
  async function publishRun(on: boolean, ack = false) {
    if (!project) return; setNote('');
    const clean = slug.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 63).replace(/^-+|-+$/g, '');
    if (on && clean.length < 3) { setNote(t('يجب أن يتكون الرابط من 3 أحرف إنجليزية على الأقل', 'Use at least 3 latin letters')); return; }
    if (on && RESERVED_SITE_LABELS.has(clean)) { setNote(t('هذا الرابط محجوز، اختر رابطاً آخر', 'That link is reserved, choose another')); return; }
    if (on && project.kind === 'system' && !project.published) {
      const { data, error } = await sb().rpc('najm_system_pin_configured', { p_project: project.id });
      if (error || typeof data !== 'boolean') { setNote(t('تعذّر التحقق من رمز النظام. جرّب مرة ثانية.', 'Could not check the system PIN. Please try again.')); return; }
      if (!data) { setPinStatus(false); setSystemPin(''); setSystemPinAgain(''); setModal('system-pin'); return; }
    }
    // Quality gate: the current page must pass the real-browser test before it goes live for the first time.
    if (on && !project.published && project.html && !ack) {
      const r = tester.result && tester.result.hash && tester.result.hash === (await shaHex(project.html)) ? tester.result : await tester.run(project.html);
      if (r && r.critical > 0) { setTestFor('publish'); setHealNote(''); setModal('test'); return; }
    }
    if (on && ack && project.html) await tester.run(project.html, { ack: true });
    const { error } = await sb().from('najm_projects').update({ published: on, slug: on ? clean : project.slug, published_at: on ? new Date().toISOString() : null }).eq('id', project.id);
    if (error?.message.includes(SYSTEM_PIN_REQUIRED)) { await openSystemPin(); return; }
    if (error && /CHECK_REQUIRED/.test(error.message)) { if (project.html) await tester.run(project.html); setTestFor('publish'); setModal('test'); return; }
    if (error) { setNote(error.message.includes('duplicate') ? t('الرابط مستخدم، اختر رابطاً آخر', 'That link is taken') : trialErr(error.message) || error.message); return; }
    if (on && plan === 'free') { const { data: tr } = await sb().rpc('najm_my_trial'); setTrial((tr as { project?: string | null; until?: string | null; days: number } | null) || null); }
    setSlug(clean); await load();
    if (!on) { setNote(t('تم إيقاف النشر', 'Unpublished')); return; }
    setNote(''); setCopied(false); setLiveQr('');
    QRCode.toDataURL(siteUrl(clean), { width: 480, margin: 1, color: { dark: '#1A0B3D', light: '#FFFFFF' } }).then(setLiveQr, () => setLiveQr(''));
    setModal('live');
  }
  const [copied, setCopied] = useState(false); const [liveQr, setLiveQr] = useState('');
  async function shaHex(text: string) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf)).map((x) => x.toString(16).padStart(2, '0')).join('');
  }
  function openTest() { setTestFor(''); setHealNote(''); setModal('test'); if (project?.html && !tester.running) tester.run(project.html); }
  // A rough star range before sending, from the same model choice the builder makes.
  useEffect(() => {
    const v = input.trim();
    if (!project || busy || plan === 'free' || v.length < 4 || talk || (project.kind === 'system' && wantsSystemPinHelp(v))) { setEst(null); return; }
    const ctl = new AbortController();
    const tm = setTimeout(() => {
      fetch('/api/estimate', { method: 'POST', headers: { 'content-type': 'application/json' }, signal: ctl.signal, body: JSON.stringify({ projectId: id, message: v, files: atts.filter((a) => a.url).length }) })
        .then((r) => (r.ok ? r.json() : null)).then((j) => setEst(j && j.high ? j : null)).catch(() => {});
    }, 700);
    return () => { clearTimeout(tm); ctl.abort(); };
  }, [input, atts.length, busy, plan, talk, project?.id]); // eslint-disable-line
  async function copyLink() { try { await navigator.clipboard.writeText(publicUrl); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { setCopied(false); } }
  function shareLink() { const nav = navigator as Navigator & { share?: (d: { title?: string; url: string }) => Promise<void> }; if (nav.share) nav.share({ title: project?.name || '', url: publicUrl }).catch(() => {}); else copyLink(); }
  function fixSeo(list: SeoItem[]) { setModal(''); setTalk(false); setInput(t('نفّذ هذه التحسينات لمحركات البحث دون تغيير شكل الصفحة أو نصوصها: ', 'Apply these search improvements without changing the look or the copy: ') + list.map((i) => t(i.fixAr || i.ar, i.fixEn || i.en)).join(' ')); }

  async function report(want: 'fix' | 'refund') {
    if (!project || issueText.trim().length < 3) { setIssueNote(t('صف المشكلة باختصار أولاً.', 'Describe the problem first.')); return; }
    setIssueBusy(true); setIssueNote('');
    const { data, error } = await sb().rpc('najm_report_issue', { p_project: project.id, p_body: issueText.trim(), p_want: want });
    setIssueBusy(false);
    const r = (data || {}) as { ok?: boolean; status?: string; error?: string; id?: number; amount?: number };
    if (error || !r.ok) {
      const code = r.error || '';
      setIssueNote(code === 'ALREADY' ? t('سبق أن أبلغت عن هذه النسخة. اختر الخيار الآخر أو تواصل مع الدعم.', 'You already reported this version.') : code === 'NO_CHARGE' ? t('لا توجد عملية مخصومة في هذا المشروع بعد.', 'Nothing was charged on this project yet.') : code === 'TOO_OLD' ? t('مرّ أكثر من 72 ساعة على آخر عملية. تواصل مع الدعم وسنراجعها.', 'More than 72 hours passed. Contact support and we will review it.') : t('تعذّر إرسال البلاغ. حاول مرة أخرى.', 'Could not send the report. Try again.'));
      return;
    }
    if (want === 'refund') {
      setIssueNote(r.status === 'refunded' ? t(`أُعيدت ${Number(r.amount || 0).toLocaleString('en-US')} نجمة إلى رصيدك.`, `${r.amount} stars returned to your balance.`) : t('وصل طلبك إلى الفريق وسيُراجع خلال 24 ساعة.', 'Your request reached the team and will be reviewed within 24 hours.'));
      load(); return;
    }
    const text = issueText.trim(); setIssueText(''); setModal('');
    run(t('بلاغ خطأ: ', 'Problem report: ') + text, [], r.id);
  }


  function openCode() {
    if (!['pro', 'business', 'admin'].includes(plan)) { setPlanBlock('PLAN_DOWNLOAD'); setModal('credits'); return; }
    setCode(project?.html || ''); setCodeNote(''); setCodeRun(0); setModal('code');
  }
  async function saveCode() {
    if (!project || codeBusy) return;
    setCodeBusy(true); setCodeNote('');
    const r = await fetch('/api/code', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ projectId: project.id, html: code }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setCodeBusy(false);
    if (!r || !r.ok) {
      const e = j?.error;
      setCodeNote(e === 'CRITICAL' ? t('موقعك منشور، وهذا الكود فيه مشكلة تمنع نشره: ', 'Your site is live and this code has a problem that blocks publishing: ') + ((j?.items || []) as { ar: string; en: string; sample?: string }[]).map((i) => t(i.ar, i.en) + (i.sample ? ` (${i.sample})` : '')).join('؛ ') : e === 'NOT_HTML' ? t('الكود يجب أن يكون صفحة كاملة تبدأ بوسم html وتنتهي به.', 'The code must be a full page that opens and closes the html tag.') : e === 'TOO_LARGE' ? t('حجم الكود أكبر من الحد المسموح.', 'The code is larger than the limit.') : e === 'BUSY' ? t('المشروع قيد البناء الآن. انتظر حتى ينتهي.', 'The project is building now. Wait until it finishes.') : e === 'PLAN_REQUIRED' ? t('تعديل الكود متاح في باقتي «احترافي» و«أعمال».', 'Code editing is part of Pro and Business.') : t('تعذّر الحفظ. حاول مرة أخرى.', 'Could not save. Try again.'));
      return;
    }
    await load(); setModal('');
  }
  function openScan() { setFound(scanHtml(project?.html || '')); setModal('scan'); }
  function fixFinding(f: Finding) { setModal(''); setInput(t(`أصلح هذه الملاحظة الأمنية في الصفحة دون تغيير أي شيء آخر: ${f.ar}${f.sample ? ' (' + f.sample + ')' : ''}`, `Fix this safety note in the page without changing anything else: ${f.en}${f.sample ? ' (' + f.sample + ')' : ''}`)); }
  function download() {
    if (!project?.html) return;
    if (!['pro', 'business', 'admin'].includes(plan)) { setPlanBlock('PLAN_DOWNLOAD'); setModal('credits'); return; }
    // the full project: every page and file, the data tables as JSON, and a short guide to host it anywhere
    const proj = project;
    (async () => {
      const name = proj.slug || 'najm-site';
      const files: { name: string; data: string }[] = [{ name: 'index.html', data: rewriteImages(proj.html!) }];
      try {
        const r = await fetch('/api/files?project=' + proj.id, { cache: 'no-store' });
        const j = r.ok ? await r.json() : null;
        for (const f of ((j?.files || []) as { path: string; home?: boolean }[]).filter((x) => !x.home).slice(0, 60)) {
          const c = await fetch('/api/files?project=' + proj.id + '&path=' + encodeURIComponent(f.path), { cache: 'no-store' }).then((x) => (x.ok ? x.json() : null)).catch(() => null);
          if (c && typeof c.content === 'string') files.push({ name: f.path, data: f.path.endsWith('.html') ? rewriteImages(c.content) : c.content });
        }
      } catch { /* pages are optional */ }
      try {
        const [{ data: cols }, { data: recs }] = await Promise.all([
          sb().from('najm_collections').select('name,fields').eq('project_id', proj.id),
          sb().from('najm_records').select('collection,data,created_at').eq('project_id', proj.id).limit(20000),
        ]);
        for (const c of (cols || []) as { name: string; fields: unknown }[]) files.push({ name: `data/${c.name}.json`, data: JSON.stringify({ table: c.name, fields: c.fields, records: ((recs || []) as { collection: string; data: unknown; created_at: string }[]).filter((x) => x.collection === c.name).map((x) => ({ ...(x.data as object), _created_at: x.created_at })) }, null, 2) });
      } catch { /* data is optional */ }
      files.push({ name: 'README.md', data: `# ${proj.name}\n\nExported from Najm on ${new Date().toISOString().slice(0, 10)}.\n\n- index.html and the other pages work on any static host (Netlify, Vercel, GitHub Pages, cPanel): upload the folder as it is.\n- data/ holds every data table of the project as JSON, with its fields.\n- Forms, orders, bookings and the data tables on the live site are served by Najm. On another host, those calls keep working while the project exists on Najm; to run fully on your own server, point them to your own backend.\n` });
      if (files.length === 2) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([files[0].data], { type: 'text/html' })); a.download = name + '.html'; a.click(); return; }
      const a = document.createElement('a'); a.href = URL.createObjectURL(zipFiles(files)); a.download = name + '.zip'; a.click();
    })();
  }

  const publicUrl = project?.slug ? siteUrl(project.slug) : '';
  const liveDoc = useMemo(() => (draft && project?.html ? cmpDoc(project.html) : ''), [draft, project?.html]);
  const draftDoc = useMemo(() => (draft?.html ? cmpDoc(draft.html) : ''), [draft?.html]); // eslint-disable-line
  const canDraft = draftsOn && !!project?.html && plan !== 'free';
  const rtl = lang === 'ar';
  useEffect(() => { if (modal === 'tools' && acct === null && !acctOff) loadAcct(); }, [modal]); // eslint-disable-line
  const rawHtml = livePreview || project?.html || '';
  const stuOn = studio.on && !livePreview && !!studio.doc;
  const frameHtml = rawHtml ? withSafeHead(rewriteImages(stuOn ? studio.doc : rawHtml)).replace(/<head[^>]*>/i, (m) => m + PREVIEW_SHIM + PREVIEW_NAV + PREVIEW_NEEDS + (stuOn ? PREVIEW_PICK : PREVIEW_EDIT)) : '';

  return (
    <div>
      {!member && <GuidedTour id="build" steps={plan === 'free' ? TOUR_FREE : TOUR} ready={!!project?.html && !busy} />}
      <div className="b-top">
        <Link href="/dashboard" className="chip" aria-label={t('العودة إلى مشاريعي', 'Back to my projects')}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ transform: 'var(--flip, none)' }}><path d="M15 18l-6-6 6-6" /></svg>
        </Link>
        {project && <input className="name" defaultValue={project.name} readOnly={member} onBlur={(e) => { if (!member) saveName(e.target.value); }} />}
        <div className="end">
          {member ? <span className="pill hide-sm">{t('مشروع مشترك معك', 'Shared with you')}</span> : <Link className="btn btn-ghost sm hide-sm" data-tour="business" href={'/p/' + id}>{t('إدارة النشاط', 'Business')}</Link>}
          <button className="btn btn-ghost sm hide-sm" onClick={() => window.dispatchEvent(new Event('najm-support'))}>{t('الدعم', 'Support')}</button>
          {project && <LiveTogether projectId={id} busy={busy} onChanged={() => { if (!busy) load(); }} />}
          <Toggles />
          {!member && <button className="btn btn-mint sm" data-tour="publish" disabled={!project?.html || busy} onClick={openPublish}>{project?.published ? t('منشور', 'Live') : t('نشر', 'Publish')}</button>}
          <AccountBar compact />
        </div>
      </div>
      <div className="tabs-m" role="tablist" aria-label={t('أقسام المشروع', 'Project sections')}>
        <button type="button" role="tab" aria-selected={tab === 'chat'} className={tab === 'chat' ? 'on' : ''} onClick={() => setTab('chat')}>{t('المحادثة', 'Chat')}</button>
        <button type="button" role="tab" aria-selected={tab === 'preview'} className={tab === 'preview' ? 'on' : ''} onClick={() => setTab('preview')}>{t('المعاينة', 'Preview')}</button>
        <button type="button" role="tab" aria-selected={false} onClick={() => setModal('tools')}>{t('المشروع', 'Project')}</button>
      </div>
      <div ref={builderRef} className={'builder' + (lay.off ? ' nochat' : '') + (lay.flip ? ' flip' : '') + (dragging ? ' dragging' : '')} style={{ ['--chat-w' as string]: lay.w + 'px' }}>
        {!lay.off && <div className="b-drag" role="separator" aria-orientation="vertical" aria-label={t('اسحب لتغيير عرض المحادثة', 'Drag to resize the chat')} title={t('اسحب لتغيير عرض المحادثة، وانقر مرتين للعودة إلى العرض الأصلي', 'Drag to resize the chat, double-click to reset')} onPointerDown={startDrag} onDoubleClick={() => saveLay({ ...lay, w: 420 })} />}
        <aside className={'chat' + (tab === 'chat' ? '' : ' hide')}>
          {chatBar}
          <div className="msgs">
            {(priv || chatId) && msgs.length === 0 && !busy && !talking && (
              <div className="msg assistant">{priv ? t('هذه محادثة خاصة. اكتب طلبك وسأنفّذه على موقعك، ولن يُحفظ نصها بعد خروجك منها.', 'This chat is private. Tell me what to change and I will do it; its text is not kept after you leave.') : t('محادثة جديدة لموقعك نفسه. اكتب طلبك.', 'A new chat for the same site. Tell me what you need.')}</div>
            )}
            {!priv && !chatId && project?.prompt && msgs.length === 0 && !busy && (
              <div className="msg assistant">{t('اضغط «ابنِ» ليبدأ نجم بناء مشروعك حسب وصفك.', 'Ready. Press “Build” to start from your description.')}</div>
            )}
            {chatQ.trim() && <div className="msg-q-n muted">{t(`${shown.length} رسالة تطابق البحث`, `${shown.length} message(s) match`)}{chatElse.length > 0 && <span className="msg-q-else">{t('وفي محادثات أخرى:', 'Also in other chats:')}{chatElse.map((c) => <button key={c.id || 'main'} type="button" className="chip" dir="auto" onClick={() => openChat(c.id)}>{(c.id ? c.title : t('المحادثة الرئيسية', 'Main chat')) + ' (' + c.n + ')'}</button>)}</span>}</div>}
            {shown.map((m, i) => {
              const p = parseMsg(m.content); const last = !chatQ.trim() && i === msgs.length - 1 && m.role === 'assistant' && !busy;
              return (
                <div key={m.id ?? 'l' + i} className={'msg-wrap ' + m.role}>
                  <div className={'msg ' + m.role} dir="auto">
                    {p.plan && p.plan.steps.length > 0 && (
                      <details className="plan-done"><summary>{t(`خطة البناء: اكتملت ${p.plan.steps.length} خطوات`, `Build plan: ${p.plan.steps.length} steps done`)}</summary>
                        {p.plan.intro && <p>{p.plan.intro}</p>}
                        <ul>{p.plan.steps.map((s) => <li key={s.id + s.text}><i>✓</i>{s.text}</li>)}</ul>
                      </details>
                    )}
                    {p.plan && <b className="sum-h">{t('الملخص', 'Summary')}</b>}
                    {m.role === 'assistant' && p.text ? <NoteText text={String(p.text)} /> : p.text}
                    {p.atts.length > 0 && <div className="msg-atts">{p.atts.map((a) => a.type.startsWith('image/')
                      ? <a key={a.url} href={a.url} target="_blank"><img src={a.url} alt={a.name} /></a>
                      : <a key={a.url} className="att-file" href={a.url} target="_blank">{a.name}</a>)}</div>}
                  </div>
                  {m.role === 'user' && !busy && !member && p.text && <button type="button" className="msg-redo" onClick={() => { setInput(String(p.text)); setTimeout(() => taRef.current?.focus(), 30); }} title={t('ينسخ الطلب إلى خانة الكتابة لتعدّله وترسله من جديد', 'Copies the request into the box to edit and send again')}>{t('عدّل وأعد الإرسال', 'Edit and resend')}</button>}
                  {m.role === 'user' && !busy && !talking && !member && !priv && p.text && typeof m.id === 'number' && !!chats && chats.length < MAX_CHATS && <button type="button" className="msg-redo" onClick={() => branchFrom(m, String(p.text))} title={t('يفتح محادثة جديدة فيها كل ما قيل قبل هذا الطلب، والطلب جاهز للتعديل. المحادثة الحالية تبقى كما هي، والموقع نفسه لا يتغير.', 'Opens a new chat holding everything said before this request, with the request ready to edit. This chat stays as it is, and the site itself does not change.')}>{t('فرّع من هنا', 'Branch from here')}</button>}
                  {last && plan !== 'free' && !member && !!project?.html && !running && m.role === 'assistant' && /نجمة/.test(p.text) && <button type="button" className="msg-redo msg-ref" onClick={() => { setIssueNote(''); setModal('issue'); }}>{t('النتيجة لم تحل المشكلة؟ اطلب إصلاحاً مجانياً أو استرداد نجومك', 'Did this not solve it? Ask for a free fix or your stars back')}</button>}
                  {last && plan === 'free' && !!project?.html && !busy && m.role === 'assistant' ? (
                    <div className="nx">
                      <span className="nx-k"><Star size={12} /> {t('الخطوة التالية', 'Next step')}</span>
                      <h4>{t('تصميمك جاهز. هل نكمل موقعك؟', 'Your design is ready. Shall we finish your site?')}</h4>
                      <p>{t('الهوية والواجهة الرئيسية اكتملتا. يبني نجم بعدها بقية موقعك بالتصميم نفسه:', 'The identity and main screen are done. Najm then builds the rest of your site in the same design:')}</p>
                      <ul>{(p.sug.length ? p.sug : [t('بقية أقسام موقعك بمحتواها وصورها', 'The rest of your sections with content and images'), t('الحجز والطلبات ونماذج التواصل', 'Booking, orders and contact forms')]).map((x) => <li key={x}>{x}</li>)}
                        <li>{t('التعديل بالمحادثة متى شئت', 'Edit by chat whenever you like')}</li>
                        <li>{t('النشر على رابط خاص بك', 'Publish on your own link')}</li></ul>
                      <Link href="/billing" className="btn btn-mint">{t('أكمل موقعي', 'Finish my site')}</Link>
                      <small>{t('الباقات تبدأ من ', 'Plans start at ')}<MinPlanPrice />{t(' جنيهاً، وتصميمك محفوظ في حسابك.', ' EGP, and your design stays saved in your account.')}</small>
                    </div>
                  ) : p.sug.length > 0 && last && (
                    <div className="sg">
                      <div className="sg-h"><b>{t('اقتراحات للخطوة التالية', 'Suggested next steps')}</b><span>{t('اختر واحداً أو أكثر', 'Pick one or more')}</span></div>
                      <div className="sg-list">
                        {p.sug.map((x) => { const on = picked.includes(x); return (
                          <button key={x} type="button" role="checkbox" aria-checked={on} className={'sg-i' + (on ? ' on' : '')} onClick={() => setPicked((v) => on ? v.filter((y) => y !== x) : [...v, x])}>
                            <i aria-hidden="true">{on && <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 6.3 4.9 8.6 9.5 3.6" /></svg>}</i><span>{x}</span>
                          </button>); })}
                      </div>
                      {picked.filter((x) => p.sug.includes(x)).length > 0 && (
                        <div className="sg-bar">
                          <button type="button" className="sg-go" onClick={() => runPicked(p.sug)}>{picked.filter((x) => p.sug.includes(x)).length === 1 ? t('نفّذ الاقتراح المحدد', 'Run the selected step') : t(`نفّذ ${picked.filter((x) => p.sug.includes(x)).length} اقتراحات معاً`, `Run ${picked.filter((x) => p.sug.includes(x)).length} steps together`)}</button>
                          <button type="button" className="sg-edit" onClick={() => editPicked(p.sug)}>{t('عدّل قبل الإرسال', 'Edit before sending')}</button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            {summary && !busy && (
              <div className="rsum" role="status" aria-label={t('ملخص الطلب', 'Request summary')}>
                <span>{t('المدة', 'Time')}<b>{summary.secs >= 60 ? Math.floor(summary.secs / 60) + ':' + String(summary.secs % 60).padStart(2, '0') : summary.secs + (lang === 'ar' ? ' ث' : 's')}</b></span>
                <span>{t('النجوم', 'Stars')}<b>{summary.stars.toLocaleString('en-US')}</b></span>
                {summary.steps > 0 && <span>{t('الخطوات', 'Steps')}<b>{summary.steps}</b></span>}
                {summary.edits > 0 && <span>{t('مجموعات التعديل المقترحة', 'Proposed patch groups')}<b>{summary.edits}</b></span>}
                {summary.imgs > 0 && <span>{t('الصور', 'Images')}<b>{summary.imgs}</b></span>}
              </div>)}
            {!busy && needs.length > 0 && (
              <div className="nd-box" dir="auto">
                <b>{t('ليعمل موقعك بالكامل، ما زال يحتاج منك:', 'To make your site fully real, it still needs from you:')}</b>
                {needs.map((x) => <button key={x} type="button" onClick={() => answerNeed(x)}><i aria-hidden="true" /><span>{x}</span><em>{t('أضفه الآن', 'Add it now')}</em></button>)}
                <small className="muted">{t('اضغط على أي بند واكتب المعلومة، فيضعها نجم في كل مكان تلزم فيه.', 'Tap an item and type the detail. Najm puts it everywhere it belongs.')}</small>
              </div>
            )}
            {busy && <LivePlan stream={stream} ask={lastAsk} isEdit={!!project?.html} resuming={resuming && !running} t={t} cost={running && stream ? liveCost(model, 30000 + (project?.html?.length || 0), stream.length) : 0} />}
            <div ref={msgsEnd} />
          </div>
          {planText && !busy && !talking && (
            <div className="pl-act"><span className="muted">{t('لم يتغيّر شيء في الموقع بعد.', 'Nothing has changed in the site yet.')}</span><button className="btn btn-dark sm" onClick={runPlan}>{t('نفّذ هذه الخطة', 'Carry out this plan')}</button></div>)}
          {busy && <BuildBar stream={stream} since={since || Date.now()} server={resuming && !running} stopping={stopping} onStop={stopBuild} t={t} />}
          {plan !== 'free' && !member && !held && !busy && !lowHide && lowLine > 0 && credits !== null && credits < lowLine && (
            <div className="bb-low" role="status">
              <span>{t(`رصيدك منخفض: ${credits.toLocaleString('en-US')} نجمة.`, `Low balance: ${credits.toLocaleString('en-US')} stars.`)}</span>
              <Link href="/billing?mode=pack#checkout">{t('اشحن الآن', 'Top up')}</Link>
              <button type="button" aria-label={t('إخفاء', 'Hide')} onClick={() => { setLowHide(true); try { sessionStorage.setItem('najm-low-hide', '1'); } catch { /* private mode */ } }}>×</button>
            </div>)}
          {heldBack && <div className="bb-back" role="status">{t('وصلت نجومك. يكمل نجم طلبك الآن من حيث توقف.', 'Your stars arrived. Najm is continuing your request from where it stopped.')}</div>}
          {held && !busy && (
            <div className="bb-hold" role="alert">
              <b>{t('توقف الطلب: رصيد النجوم لا يكفي', 'Request paused: not enough stars')}</b>
              <p>{t('موقعك وكل ما بُني محفوظ. بعد وصول النجوم يكمل نجم هذا الطلب تلقائياً، دون أن تعيد كتابته.', 'Your site and everything built so far are saved. Once stars arrive, Najm carries out this request by itself. No need to type it again.')}</p>
              {(held.message || held.files.length > 0) && <q dir="auto">{held.message || t('مرفقات', 'Attachments')}{held.files.length ? ' · ' + held.files.length + ' ' + t('مرفق', 'files') : ''}</q>}
              <div>
                <Link href="/billing?mode=pack#checkout" className="btn btn-dark sm">{t('اشحن رصيدك', 'Top up')}</Link>
                <button type="button" onClick={() => { setInput((x) => x || held.message || ''); setHeld(null); }}>{t('إلغاء الطلب', 'Cancel request')}</button>
              </div>
            </div>)}
          {queued && (
            <div className="bb-q">
              <b>{t('الطلب التالي', 'Next request')}</b>
              <span dir="auto">{queued.v || t('مرفقات', 'Attachments')}{queued.atts.length ? ' · ' + queued.atts.length + ' ' + t('مرفق', 'files') : ''}</span>
              <button type="button" onClick={() => { setInput(queued.v); setAtts(queued.atts); setQueued(null); setTimeout(() => taRef.current?.focus(), 30); }}>{t('تعديل', 'Edit')}</button>
              <button type="button" aria-label="remove" onClick={() => setQueued(null)}>×</button>
            </div>)}
          <div className={'composer' + (drag ? ' drag' : '')}
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); addFiles(e.dataTransfer.files); }}>
            <input ref={fileRef} type="file" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
            {atts.length > 0 && (
              <div className="att-bar">{atts.map((a) => (
                <div key={a.key} className={'att-chip' + (a.err ? ' bad' : '')} title={a.err || a.name}>
                  {a.url && a.type.startsWith('image/') ? <img src={a.url} alt="" /> : <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" /><path d="M14 2v6h6" /></svg>}
                  <span className="nm">{a.name}</span>
                  <small>{a.err ? a.err : a.url ? fmtSize(a.size) : t('جارٍ الرفع…', 'uploading…')}</small>
                  {a.colors?.length ? <button type="button" className={'att-brand' + (a.brand ? ' on' : '')} onClick={() => setAtts((x) => x.map((y) => y.key === a.key ? { ...y, brand: !y.brand } : y))} title={t('استخدم ألوان هذه الصورة هويةً للموقع', 'Use this image’s colours as the site brand')}>
                    {a.colors.map((c) => <i key={c} style={{ background: c }} />)}<span>{a.brand ? t('هوية الموقع', 'Site brand') : t('استخدم كهوية', 'Use as brand')}</span></button> : null}
                  <button onClick={() => setAtts((x) => x.filter((y) => y.key !== a.key))} aria-label="remove">×</button>
                </div>))}
              </div>
            )}
            {!project?.html && !busy && project?.prompt && !talk ? (<>
              <div className="dir-pick">
                <b>{t('اختر اتجاه التصميم قبل البناء', 'Pick a design direction before building')}</b>
                <DirectionCards list={dirList} value={dir} onPick={setDir} t={t} />
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                {plusMenu}{modeSw}
                <button className="btn btn-mint" style={{ flex: 1 }} disabled={uploading} onClick={buildFirst}><Star size={14} color="#1A0B3D" /> {t('ابنِ المشروع', 'Build the site')}</button>
              </div></>
            ) : (
              <div className="box">
                {aim && <div className="aim-chip"><Crosshair size={14} /><span dir="auto">{t('الطلب على العنصر المحدد: ', 'Request aimed at: ')}<b>{aim.tag}</b>{aim.text ? ' · ' + aim.text.slice(0, 50) : ''}</span><button type="button" onClick={() => setAim(null)} aria-label="remove">×</button></div>}
                <textarea ref={taRef} data-tour="ask" dir="auto" value={input} onPaste={(e) => { if (e.clipboardData.files.length) { e.preventDefault(); addFiles(e.clipboardData.files); } }} onChange={(e) => setInput(e.target.value)} disabled={busy && !canQueue}
                  placeholder={canQueue ? t('اكتب طلبك التالي الآن. يُرسل تلقائياً فور انتهاء نجم من الطلب الحالي.', 'Write your next request now. It is sent as soon as Najm finishes the current one.') : project?.html ? t('ما التعديل المطلوب؟ اكتب، أو سجّل صوتك، أو الصق رابطاً، أو اسحب الصور والملفات هنا', 'What should change? e.g. make the main color green and add a reviews section') : t('صِف مشروعك…', 'Tell us about your business…')}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} />
                <div className="row">
                  {canDraft && !(spent > 0) ? (
                    <button type="button" role="switch" aria-checked={draftMode || !!draft} className={'dr-tg' + (draftMode || draft ? ' on' : '')} disabled={!!draft} onClick={() => setDraftMode(!draftMode)}
                      title={draft ? t('توجد مسودة بانتظارك، فتُضاف التعديلات القادمة إليها حتى تعتمدها أو تتجاهلها.', 'A draft is waiting, so the next edits refine it until you apply or discard it.') : t('يُحفظ التعديل مسودةً تقارنها بموقعك الحالي، ولا يتغيّر موقعك حتى تعتمدها.', 'The edit is saved as a draft to compare with your site. Nothing changes until you apply it.')}>
                      <i aria-hidden="true" /><span>{draft ? t('التعديلات تُضاف إلى المسودة', 'Edits refine the draft') : t('جرّب كمسودة', 'Try as draft')}</span>
                    </button>
                  ) : <span className="muted" style={{ fontSize: 12 }}>{canQueue ? t('نجم يعمل الآن. طلبك التالي ينتظر دوره هنا.', 'Najm is working. Your next request waits here.') : spent > 0 ? t(`خُصمت ${spent.toLocaleString('en-US')} نجمة على هذا الطلب`, `${spent.toLocaleString('en-US')} stars used`) : (est ? t(`تقدير قبل الإرسال: ${est.low.toLocaleString('en-US')} – ${est.high.toLocaleString('en-US')} نجمة تقريباً${plan === 'admin' ? ` (${est.modelName})` : ''}`, `Estimate before sending: about ${est.low.toLocaleString('en-US')} – ${est.high.toLocaleString('en-US')} stars${plan === 'admin' ? ` (${est.modelNameEn})` : ''}`) : t('تُحسب النجوم حسب الاستهلاك الفعلي، وتظهر الكلفة أثناء العمل', 'You pay for actual usage, shown live while it works'))}</span>}
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    {plusMenu}
                    <VoiceButton onText={(v) => setInput((x) => (x ? x + ' ' : '') + v)} />
                    {modeSw}
                    <button data-voice-send className={'btn sm ' + (canQueue ? 'btn-dark' : 'btn-mint')} onClick={send} disabled={(busy && !canQueue) || talking || uploading || (!input.trim() && !atts.some((a) => a.url))}>{talking ? <span className="spin" /> : canQueue ? t('أرسله بعد الانتهاء', 'Send when done') : talk && canTalk ? t('خطّط', 'Plan') : t('إرسال', 'Send')}</button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </aside>
        <section className={'preview' + (tab === 'preview' ? '' : ' hide')}>
          <div className="pv-bar" data-tour="preview">
            <div className="lay-sw" role="group" aria-label={t('تخطيط الشاشة', 'Screen layout')}>
              <button type="button" className={'chip' + (lay.off ? ' on' : '')} aria-pressed={lay.off} onClick={() => saveLay({ ...lay, off: !lay.off })} aria-label={lay.off ? t('إظهار المحادثة', 'Show the chat') : t('إخفاء المحادثة', 'Hide the chat')} title={lay.off ? t('إظهار المحادثة', 'Show the chat') : t('إخفاء المحادثة لرؤية الموقع بعرض كامل', 'Hide the chat to see the site full width')}>{lay.off ? <PanelRightOpen size={15} /> : <PanelRightClose size={15} />}</button>
              {!lay.off && <button type="button" className="chip" onClick={() => saveLay({ ...lay, flip: !lay.flip })} aria-label={t('انقل المحادثة إلى الجهة الأخرى', 'Move the chat to the other side')} title={t('انقل المحادثة إلى الجهة الأخرى', 'Move the chat to the other side')}><ArrowLeftRight size={15} /></button>}
            </div>
            <div className="dev-sw" role="group" aria-label={t('حجم المعاينة', 'Preview size')}>
              {([['desktop', Monitor, t('كمبيوتر', 'Desktop')], ['tablet', Tablet, t('تابلت', 'Tablet')], ['mobile', Smartphone, t('جوال', 'Phone')]] as const).map(([k, I, label]) => (
                <button key={k} type="button" className={'chip' + (device === k ? ' on' : '')} aria-pressed={device === k} onClick={() => setDevice(k)} aria-label={label} title={label}><I size={15} /></button>))}
              <button type="button" className={'chip' + (device === 'custom' ? ' on' : '')} aria-pressed={device === 'custom'} onClick={() => setDevice('custom')} aria-label={t('عرض مخصص', 'Custom width')} title={t('عرض مخصص: جرّب الموقع على أي عرض شاشة', 'Custom width: try the site at any screen width')}><Ruler size={15} /></button>
              {device === 'custom' && <label className="pv-w" title={t('عرض المعاينة بالبكسل', 'Preview width in pixels')}>
                <input type="number" min={280} max={2560} step={10} dir="ltr" value={customW} onChange={(e) => setW(Number(e.target.value))} aria-label={t('العرض بالبكسل', 'Width in pixels')} />
                <span>px</span>
                <select value="" onChange={(e) => { if (e.target.value) setW(Number(e.target.value)); }} aria-label={t('مقاسات شائعة', 'Common widths')}>
                  <option value="">{t('مقاس', 'Size')}</option>{[320, 375, 414, 600, 768, 1024, 1280, 1440, 1920].map((w) => <option key={w} value={w}>{w}</option>)}
                </select>
              </label>}
            </div>
            <div className="url">{publicUrl || 'najm · preview'}</div>
            {project?.published && <a className="chip" href={publicUrl} target="_blank" aria-label="open"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 3h7v7M10 14L21 3M21 14v7H3V3h7" /></svg></a>}
            <button className={'chip te-chip' + (studio.on ? ' on' : '')} onClick={() => { if (plan === 'free') { setPlanBlock('PLAN_REQUIRED'); setModal('credits'); return; } setEditMode(false); setStuNote(''); if (studio.on) { studio.reset(); studio.setOn(false); } else studio.setOn(true); }} disabled={!project?.html || busy || !!draft} aria-pressed={studio.on} aria-label="visual editor" title={t('المحرر البصري: اختر عنصراً وغيّر شكله أو مكانه', 'Visual editor: pick an element and change its look or place')}><PenTool size={15} /><span className="hide-sm">{t('تصميم', 'Design')}</span></button>
            <button className={'chip te-chip' + (editMode ? ' on' : '')} onClick={() => { if (plan === 'free') { setPlanBlock('PLAN_REQUIRED'); setModal('credits'); return; } setEditMode((v) => !v); }} disabled={!project?.html || busy || !!draft} aria-pressed={editMode} aria-label="edit text" title={t('تعديل النصوص مباشرة', 'Edit text directly')}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></svg><span className="hide-sm">{t('تعديل النص', 'Edit text')}</span></button>
            <button className="chip" onClick={openVersions} disabled={!project?.html || busy} aria-label="versions" title={t('سجل النسخ', 'Version history')}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5M12 7v5l3 2" /></svg></button>
            {plan !== 'free' && !member && <button className="chip" onClick={() => { setIssueNote(''); setModal('issue'); }} disabled={!project?.html || running} aria-label="report" title={t('الإبلاغ عن خطأ', 'Report a problem')}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 22V4a1 1 0 0 1 1-1h11l-2 4 2 4H5" /></svg></button>}
            <button className="chip" onClick={openScan} disabled={!project?.html || busy} aria-label="safety scan" title={t('فحص الأمان', 'Safety scan')}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6z" /><path d="M9 12l2 2 4-4" /></svg></button>
            <button className={'chip st-chip' + (tester.result && !tester.result.error ? (tester.result.critical ? ' bad' : tester.result.warnings ? '' : ' ok') : '')} onClick={openTest} disabled={!project?.html || busy} aria-label="site test" title={t('اختبار الموقع في متصفح حقيقي', 'Test the site in a real browser')}>{tester.running ? <span className="st-spin" /> : <FlaskConical size={15} />}{tester.result && !tester.result.error && !tester.running ? <b dir="ltr">{tester.result.critical || tester.result.warnings || '✓'}</b> : null}</button>
            {!member && <button className="chip hide-sm" onClick={openCode} disabled={!project?.html || busy} aria-label="code" title={t('تعديل الكود', 'Edit code')}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M8 7l-5 5 5 5M16 7l5 5-5 5" /></svg></button>}
            <button className="chip" onClick={() => plan === 'free' ? (setPlanBlock('PLAN_REQUIRED'), setModal('credits')) : download()} disabled={!project?.html} aria-label="download" title={t('تنزيل الكود', 'Download code')}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 3v12M7 10l5 5 5-5M4 21h16" /></svg></button>
          </div>
          {busy ? (
            <BuildStage stream={stream} ask={lastAsk} isEdit={!!project?.html} kind={project?.kind} resuming={resuming && !running} stopping={stopping} onStop={stopBuild} />
          ) : draft && project?.html ? (
            <div className="pv-stage dr-stage">
              <div className="dr-bar" role="region" aria-label={t('مسودة بانتظار الاعتماد', 'Draft waiting for approval')}>
                <div className="dr-info">
                  <span className="dr-k"><i aria-hidden="true" />{t('مسودة بانتظار اعتمادك', 'Draft waiting for your approval')}</span>
                  {draft.prompt && <b dir="auto" title={draft.prompt}>{draft.prompt}</b>}
                  <small>{project.published ? t('موقعك المنشور لم يتغيّر، ولن يتغيّر حتى تعتمد المسودة.', 'Your published site is unchanged until you apply the draft.') : t('موقعك الحالي لم يتغيّر، ولن يتغيّر حتى تعتمد المسودة.', 'Your current site is unchanged until you apply the draft.')}</small>
                </div>
                <div className="dr-act">
                  <button type="button" className={'btn sm ' + (discardAsk ? 'btn-dark' : 'btn-ghost')} disabled={draftBusy} onClick={discardDraft} onBlur={() => setDiscardAsk(false)}>{discardAsk ? t('تأكيد التجاهل', 'Confirm discard') : t('تجاهل', 'Discard')}</button>
                  {project.kind === 'system' && <button type="button" className="btn btn-ghost sm" disabled={draftBusy || tester.running} onClick={() => void openDraftTest()}><FlaskConical size={15} />{t('اختبر المسودة', 'Test draft')}</button>}
                  <button type="button" className="btn btn-mint sm" disabled={draftBusy || tester.running} onClick={() => applyDraft(draftStale)}><Check size={15} />{draftBusy ? t('جارٍ التنفيذ…', 'Working…') : draftStale ? t('اعتمد رغم ذلك', 'Apply anyway') : t('اعتمد التعديل', 'Apply')}</button>
                </div>
              </div>
              {draftNote && <p className="dr-note" role="status">{draftNote}</p>}
              {cmpSum && (() => {
                const c = cmpSum.changes; const sign = (n: number) => (n > 0 ? '+' + n : String(n));
                const ch: string[] = [];
                if (c.sections) ch.push(t(`${sign(c.sections)} قسم`, `${sign(c.sections)} section(s)`));
                if (c.images) ch.push(t(`${sign(c.images)} صورة`, `${sign(c.images)} image(s)`));
                if (c.buttons) ch.push(t(`${sign(c.buttons)} زر`, `${sign(c.buttons)} button(s)`));
                if (c.forms) ch.push(t(`${sign(c.forms)} نموذج`, `${sign(c.forms)} form(s)`));
                const pct = c.wordsBefore ? Math.round((c.words / c.wordsBefore) * 100) : 0;
                if (Math.abs(pct) >= 3) ch.push(t(`النص ${pct > 0 ? 'أكثر' : 'أقل'} بـ ${Math.abs(pct)}%`, `${Math.abs(pct)}% ${pct > 0 ? 'more' : 'less'} text`));
                return (
                  <div className="dr-sum" role="status">
                    <div>
                      <b>{t('الحالي', 'Current')}</b>
                      {cmpSum.before.length ? <ul>{cmpSum.before.map((x) => <li key={x.id} className="bad">{t(x.ar, x.en)}</li>)}</ul> : <p>{t('لم ترصد مقارنة الكود مشكلة مانعة. هذا ليس اختباراً للسلوك.', 'The code comparison found no blocker. This does not test behavior.')}</p>}
                    </div>
                    <div>
                      <b>{t('المسودة', 'Draft')}</b>
                      {cmpSum.same ? <p className="bad">{t('مطابقة للحالي تماماً: لم يتغيّر شيء.', 'Identical to the current site: nothing changed.')}</p> : (
                        <ul>
                          {cmpSum.fixed.map((x) => <li key={'f' + x.id} className="ok">{t('لم يعد الفحص يرصد: ', 'The check no longer detects: ') + t(x.ar, x.en)}</li>)}
                          {cmpSum.remaining.map((x) => <li key={'r' + x.id} className="bad">{t('ما زالت: ', 'Still there: ') + t(x.ar, x.en)}</li>)}
                          {cmpSum.added.map((x) => <li key={'a' + x.id} className="bad">{t('مشكلة جديدة: ', 'New problem: ') + t(x.ar, x.en)}</li>)}
                          {ch.length > 0 && <li>{t('التغيير: ', 'Change: ') + ch.join(t('، ', ', '))}</li>}
                          {!cmpSum.fixed.length && !cmpSum.remaining.length && !cmpSum.added.length && !ch.length && <li>{t('الكود مختلف، لكن لا يكفي هذا وحده لإثبات تغيير مرئي أو نجاح الوظيفة.', 'The code differs, but that alone does not prove a visible or functional change.')}</li>}
                        </ul>)}
                    </div>
                  </div>);
              })()}
              <div className="md-sw dr-views" role="radiogroup" aria-label={t('طريقة المقارنة', 'Compare view')}>
                {(['slider', 'side', 'draft', 'live'] as const).filter((v) => v !== 'side' || wide).map((v) => (
                  <button key={v} type="button" role="radio" aria-checked={view === v} className={view === v ? 'on' : ''} onClick={() => setCmpView(v)}>
                    {({ slider: t('قبل وبعد', 'Before and after'), side: t('جنباً إلى جنب', 'Side by side'), draft: t('المسودة', 'Draft'), live: t('الحالي', 'Current') } as Record<string, string>)[v]}
                  </button>))}
              </div>
              {view === 'side' ? (
                <div className={'dr-side ' + device}>
                  <figure><figcaption>{t('الحالي', 'Current')}</figcaption><iframe ref={liveFrame} srcDoc={liveDoc} sandbox="allow-scripts allow-popups allow-forms" title={t('الموقع الحالي', 'Current site')} /></figure>
                  <figure><figcaption className="nw">{t('المسودة', 'Draft')}</figcaption><iframe ref={draftFrame} srcDoc={draftDoc} sandbox="allow-scripts allow-popups allow-forms" title={t('المسودة', 'Draft')} /></figure>
                </div>
              ) : view === 'slider' ? (
                <div ref={cmpRef} className={'dr-cmp ' + device + (cmpDrag ? ' drag' : '')} style={pvStyle}>
                  <iframe ref={liveFrame} srcDoc={liveDoc} sandbox="allow-scripts allow-popups allow-forms" title={t('الموقع الحالي', 'Current site')} />
                  <iframe ref={draftFrame} className="dr-top" style={{ clipPath: rtl ? `inset(0 ${100 - cmpPos}% 0 0)` : `inset(0 0 0 ${cmpPos}%)` }} srcDoc={draftDoc} sandbox="allow-scripts allow-popups allow-forms" title={t('المسودة', 'Draft')} />
                  <span className="dr-tag dr-before">{t('الحالي', 'Current')}</span>
                  <span className="dr-tag dr-after">{t('المسودة', 'Draft')}</span>
                  <div className="dr-handle" style={{ left: cmpPos + '%' }} role="slider" tabIndex={0} aria-label={t('اسحب للمقارنة بين الحالي والمسودة', 'Drag to compare the current site and the draft')} aria-valuemin={2} aria-valuemax={98} aria-valuenow={Math.round(cmpPos)} onKeyDown={cmpKey}
                    onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); setCmpDrag(true); cmpAt(e.clientX); }}
                    onPointerMove={(e) => { if (cmpDrag) cmpAt(e.clientX); }}
                    onPointerUp={(e) => { setCmpDrag(false); try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* released */ } }}
                    onPointerCancel={() => setCmpDrag(false)}>
                    <i><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l-6 6 6 6M15 6l6 6-6 6" /></svg></i>
                  </div>
                </div>
              ) : (
                <div className="dr-one"><iframe className={'pv-frame ' + device} style={pvStyle} srcDoc={view === 'draft' ? draftDoc : liveDoc} sandbox="allow-scripts allow-popups allow-forms" title={view === 'draft' ? t('المسودة', 'Draft') : t('الموقع الحالي', 'Current site')} /></div>
              )}
            </div>
          ) : frameHtml ? (
            <div className="pv-stage">
              <iframe ref={frameRef} onLoad={() => { syncFrame(editMode); if (stuOn) studio.sync(); }} className={'pv-frame ' + device} style={pvStyle} srcDoc={frameHtml} sandbox="allow-scripts allow-popups allow-forms" title="preview" />
              {need && !stuOn && !editMode && (
                <div className="nd-pop" role="status" dir="auto">
                  <small>{t('هذا الجزء يعمل، ويحتاج منك معلومة ليصبح حقيقياً', 'This part works, and needs one detail from you to become real')}{need.label ? ' · ' + need.label : ''}</small>
                  <p>{need.text}</p>
                  <div><button type="button" className="go" onClick={() => answerNeed(need.text)}>{t('أضفه الآن', 'Add it now')}</button><button type="button" className="no" onClick={() => setNeed(null)}>{t('لاحقاً', 'Later')}</button></div>
                </div>
              )}
              {stuOn && <StudioPanel studio={studio} t={t} device={device === 'custom' ? (customW < 600 ? 'mobile' : customW < 1000 ? 'tablet' : 'desktop') : device} saving={stuBusy} note={stuNote} onSave={saveStudio} onAsk={(p) => { setAim(p); studio.setSel(null); setTab('chat'); setTimeout(() => taRef.current?.focus(), 50); }} />}
              {editMode && (
                <div className="te" role="dialog" aria-label={t('تعديل النص', 'Edit text')}>
                  {edit ? (<>
                    <textarea dir="auto" value={editVal} onChange={(e) => setEditVal(e.target.value)} rows={Math.min(5, Math.max(2, Math.ceil(editVal.length / 60)))} autoFocus onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) saveEdit(); if (e.key === 'Escape') setEdit(null); }} />
                    {editNote && <p className="te-note">{editNote}</p>}
                    <div className="te-row">
                      <span className="te-free">{t('تعديل مجاني، يُحفظ في سجل النسخ', 'Free edit, saved to version history')}</span>
                      <button type="button" className="btn btn-ghost sm" onClick={() => setEdit(null)} disabled={editBusy}>{t('إلغاء', 'Cancel')}</button>
                      <button type="button" className="btn btn-dark sm" onClick={saveEdit} disabled={editBusy}>{editBusy ? t('جارٍ الحفظ…', 'Saving…') : t('حفظ', 'Save')}</button>
                    </div>
                  </>) : (
                    <div className="te-row"><span className="te-hint">{t('اضغط على أي نص في الصفحة لتعديله.', 'Click any text on the page to edit it.')}</span><button type="button" className="btn btn-ghost sm" onClick={() => setEditMode(false)}>{t('إنهاء', 'Done')}</button></div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="gen"><NajmChar size={72} /><p className="muted">{t('تظهر المعاينة هنا', 'Your preview appears here')}</p></div>
          )}
        </section>
      </div>

      {tester.frames}
      {modal && (
        <div className={'modal-bg' + (modal === 'tools' ? ' sheet-bg' : '')} onClick={() => setModal('')}>
          <div className={'card modal' + (modal === 'versions' || modal === 'code' ? ' wide' : '') + (modal === 'tools' ? ' tools' : '')} onClick={(e) => e.stopPropagation()}>
            {modal === 'system-pin' && (<>
              <h3>{t('رمز الدخول إلى النظام', 'System access PIN')}</h3>
              <p className="muted">{t('هذا رمز تختاره أنت لفتح النظام بعد النشر. كلمة admin اسم صلاحية وليست رمزاً. لا ترسل رمزك في المحادثة.', 'Choose your own PIN to open this system after publishing. admin is a role, not a PIN. Never send your PIN in chat.')}</p>
              {pinWorking && pinStatus === null && <p role="status">{t('نتحقق من إعداد الرمز…', 'Checking PIN settings…')}</p>}
              {pinStatus === true && <p role="status">{t('رمز النظام محفوظ. لتغييره، افتح الذاكرة في صفحة المشروع.', 'A system PIN is already set. To change it, open Memory in the project settings.')}</p>}
              {pinStatus === false && (
                <form onSubmit={(e) => { e.preventDefault(); void saveSystemPin(); }}>
                  <label className="field">{t('اختر رمزاً من 4 إلى 12 رقماً', 'Choose a 4–12 digit PIN')}<input className="input" type="password" inputMode="numeric" autoComplete="new-password" maxLength={12} value={systemPin} onChange={(e) => setSystemPin(e.target.value)} /></label>
                  <label className="field">{t('أعد كتابة الرمز', 'Confirm PIN')}<input className="input" type="password" inputMode="numeric" autoComplete="new-password" maxLength={12} value={systemPinAgain} onChange={(e) => setSystemPinAgain(e.target.value)} /></label>
                  <button type="submit" className="btn btn-dark" disabled={pinWorking || !validSystemPin(systemPin) || systemPinDigits(systemPin) !== systemPinDigits(systemPinAgain)}>{t('احفظ الرمز', 'Save PIN')}</button>
                </form>
              )}
              {note && <p className="err" role="alert">{note}</p>}
              <div style={{ display: 'flex', gap: 8 }}>
                {pinStatus === true && <Link className="btn btn-ghost" href={`/p/${id}`}>{t('افتح صفحة المشروع', 'Open project settings')}</Link>}
                <button type="button" className="btn btn-ghost" disabled={pinWorking} onClick={() => { setSystemPin(''); setSystemPinAgain(''); setNote(''); setModal('publish'); }}>{t('رجوع', 'Back')}</button>
              </div>
            </>)}
            {modal === 'publish' && (<>
              <h3>{t('انشر موقعك', 'Publish your site')}</h3>
              <label className="field">{t('رابط الموقع (أحرف إنجليزية)', 'Site link (latin letters)')}
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, direction: 'ltr' }}><span className="muted" style={{ fontSize: 13 }}>/s/</span><input className="input" style={{ flex: 1, minWidth: 0 }} value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="my-business" /></div>
              </label>
              {project?.published && <a href={publicUrl} target="_blank" className="ok" dir="ltr">{publicUrl}</a>}
              {plan === 'free' && trial && (
                <div className="sq"><small>{trial.until
                  ? t(`موقعك منشور مجاناً حتى ${new Date(trial.until).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' })} بشارة نجم. اشترك في باقة ليبقى منشوراً وتعدّله.`, `Your site is live for free until ${new Date(trial.until).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })} with the Najm badge. Subscribe to keep it live and edit it.`)
                  : t(`النشر مجاني لمدة ${trial.days} أيام بشارة نجم، ثم يتوقف ما لم تشترك في باقة. التعديل متاح في الباقات المدفوعة.`, `Publishing is free for ${trial.days} days with the Najm badge, then it stops unless you subscribe. Editing is on paid plans.`)}</small></div>
              )}
              {(() => { const items = seoCheck(project?.html || '', project?.memory); const bad = items.filter((i) => !i.ok); const page = bad.filter((i) => i.where === 'page'); const sett = bad.filter((i) => i.where === 'settings');
                return (<div className="sq">
                  <div className="sq-h"><b>{t('جاهزية الظهور في البحث', 'Search readiness')}</b><span className={bad.length ? 'sq-n' : 'sq-n ok'} dir="ltr">{items.length - bad.length}/{items.length}</span></div>
                  {bad.length === 0 ? <ul><li className="ok"><Check size={15} /><span>{t('كل شيء جاهز للظهور في البحث والمشاركة.', 'Everything is ready for search and sharing.')}</span></li></ul>
                    : <ul>{bad.map((i) => <li key={i.id} title={t(i.fixAr || '', i.fixEn || '')}><CircleAlert size={15} /><span>{t(i.ar, i.en)}</span></li>)}</ul>}
                  {bad.length > 0 && <div className="sq-a">
                    {sett.length > 0 && <Link className="btn btn-ghost sm" href={`/p/${id}?tab=seo`}>{t('أكمل بيانات البحث', 'Complete search details')}</Link>}
                    {page.length > 0 && <button type="button" className="btn btn-ghost sm" onClick={() => fixSeo(page)}>{t('اطلب من نجم إصلاح الصفحة', 'Ask Najm to fix the page')}</button>}
                  </div>}
                  {bad.length > 0 && <small className="muted">{t('هذه ملاحظات للتحسين ولا تمنع النشر.', 'These are suggestions and do not block publishing.')}</small>}
                </div>); })()}
              {note && <div className={note.includes('تم') || note.includes('ublished') ? 'ok' : 'err'}>{note}</div>}
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn btn-dark" onClick={() => publish(true)} disabled={publishing} aria-busy={publishing}>{publishing ? <><span className="spin" /> {t('جارٍ الفحص والنشر…', 'Checking and publishing…')}</> : project?.published ? t('تحديث النشر', 'Update') : t('انشر الآن', 'Publish now')}</button>
                {project?.published && <button className="btn btn-ghost" onClick={() => publish(false)} disabled={publishing}>{t('إيقاف النشر', 'Unpublish')}</button>}
              </div>
              <p className="muted" style={{ fontSize: 13 }}>{t('تريد نطاقاً خاصاً مثل mybrand.com؟ اربطه من صفحة المشروع.', 'Want your own domain? Connect it from the project page.')} <Link href={`/p/${id}`} style={{ color: 'var(--mint)' }}>{t('صفحة المشروع', 'Project page')}</Link></p>
            </>)}
            {modal === 'live' && (<>
              <div className="lv-top"><span className="lv-dot" /><h3>{t('موقعك أصبح مباشراً', 'Your site is live')}</h3></div>
              <p className="muted">{t('يستطيع أي شخص فتح موقعك الآن من هذا الرابط. كل تعديل تنشره يظهر عليه خلال دقيقة.', 'Anyone can open your site from this link now. Every edit you publish shows on it within a minute.')}</p>
              <div className="lv-url"><a href={publicUrl} target="_blank" dir="ltr">{publicUrl.replace(/^https?:\/\//, '')}</a><button type="button" className="btn btn-ghost sm" onClick={copyLink}>{copied ? <Check size={15} /> : <Copy size={15} />}{copied ? t('نُسخ', 'Copied') : t('نسخ', 'Copy')}</button></div>
              <div className="lv-row">
                {liveQr && <img className="lv-qr" src={liveQr} alt={t('رمز QR لرابط الموقع', 'QR code of the site link')} />}
                <div className="lv-act">
                  <a className="btn btn-dark" href={publicUrl} target="_blank"><ExternalLink size={16} />{t('افتح الموقع', 'Open the site')}</a>
                  <button type="button" className="btn btn-ghost" onClick={shareLink}><Share2 size={16} />{t('شارك الرابط', 'Share the link')}</button>
                  {liveQr && <a className="btn btn-ghost" href={liveQr} download={(project?.slug || 'najm') + '-qr.png'}>{t('نزّل رمز QR', 'Download the QR code')}</a>}
                </div>
              </div>
              <div><button className="btn btn-ghost sm" onClick={() => setModal('')}>{t('إغلاق', 'Close')}</button></div>
            </>)}
            {modal === 'data' && (<>
              <h3>{t('أضف بياناتك', 'Add your data')}</h3>
              <p className="muted">{t('ارفع ملف Excel أو CSV فيه منتجاتك أو خدماتك أو أسعارك. تراجعها هنا أولاً، ثم يضيفها نجم إلى موقعك كما هي.', 'Upload an Excel or CSV file with your products, services or prices. Review it here first, then Najm adds it to your site as is.')}</p>
              <label className={'dt-drop' + (dt ? ' has' : '')}><Table2 size={20} /><span>{dt ? dtName : t('اختر ملفاً من جهازك', 'Choose a file from your device')}</span><small>{dt ? t('اضغط لاختيار ملف آخر', 'Tap to choose another file') : 'xlsx · csv'}</small><input type="file" hidden accept=".xlsx,.csv,.tsv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(e) => { pickData(e.target.files?.[0]); e.target.value = ''; }} /></label>
              {dtErr && <div className="err">{dtErr}</div>}
              {dt && (<>
                <div className="dt-meta"><b>{t('الصفوف', 'Rows')} <span dir="ltr">{dt.total}</span></b><b>{t('الأعمدة', 'Columns')} <span dir="ltr">{dt.cols.length}</span></b>{dt.cut && <small className="muted">{t(`يُستخدم أول ${dt.rows.length} صف فقط.`, `Only the first ${dt.rows.length} rows are used.`)}</small>}</div>
                <div className="dt-tb"><table><thead><tr>{dt.cols.map((c, i) => <th key={i} dir="auto">{c}</th>)}</tr></thead><tbody>{dt.rows.slice(0, 6).map((r, i) => <tr key={i}>{r.map((c, k) => <td key={k} dir="auto">{c}</td>)}</tr>)}</tbody></table></div>
                {dt.total > 6 && <small className="muted">{dt.cut ? t('هذه أول 6 صفوف للمراجعة.', 'These are the first 6 rows for review.') : t('هذه أول 6 صفوف للمراجعة. ستُضاف كل الصفوف.', 'These are the first 6 rows for review. All rows will be added.')}</small>}
                <input className="input" dir="auto" value={dtNote} onChange={(e) => setDtNote(e.target.value)} maxLength={200} placeholder={t('أين تريدها؟ (اختياري) مثال: في قسم المنتجات', 'Where should it go? (optional)')} />
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}><button type="button" className="btn btn-dark" disabled={dtBusy || busy} onClick={sendData}>{dtBusy ? t('جارٍ الرفع…', 'Uploading…') : t('أضفها إلى موقعي', 'Add it to my site')}</button><small className="muted">{t('تُحسب كأي تعديل عادي.', 'Charged like any normal edit.')}</small></div>
              </>)}
              <div><button className="btn btn-ghost sm" onClick={() => setModal('')}>{t('إغلاق', 'Close')}</button></div>
            </>)}
            {modal === 'tools' && (<>
              <h3>{t('المشروع', 'Project')}</h3>
              {busy && <p className="tl-busy">{t('بعض الأدوات تعود متاحة فور انتهاء نجم من الطلب الحالي.', 'Some tools come back as soon as Najm finishes the current request.')}</p>}
              <div className="tl">
                {!member && <button type="button" disabled={!project?.html || busy} onClick={openPublish}><Rocket size={18} /><span><b>{project?.published ? t('الموقع منشور', 'The site is live') : t('نشر الموقع', 'Publish the site')}</b><small>{project?.published ? t('حدّث النشر أو أوقفه', 'Update or stop publishing') : t('اجعل موقعك متاحاً للجميع برابط', 'Make your site open to everyone with a link')}</small></span><ChevronLeft size={16} className="tl-go" /></button>}
                {!member && plan !== 'free' && <button type="button" disabled={!project?.html} onClick={openReview}><MessageSquareText size={18} /><span><b>{t('رابط مراجعة خاص', 'Private review link')}</b><small>{t('اعرض التصميم قبل النشر واستقبل الملاحظات', 'Show the design before publishing and collect notes')}</small></span><ChevronLeft size={16} className="tl-go" /></button>}
                <button type="button" disabled={!project?.html || busy} onClick={openVersions}><History size={18} /><span><b>{t('سجل النسخ', 'Version history')}</b><small>{t('ارجع إلى أي نسخة سابقة مجاناً', 'Go back to any earlier version for free')}</small></span><ChevronLeft size={16} className="tl-go" /></button>
                <button type="button" disabled={!project?.html || busy} onClick={openTest}><FlaskConical size={18} /><span><b>{t('اختبار الموقع', 'Test the site')}</b><small>{t('يفتح موقعك في متصفح حقيقي على 3 أحجام ويضغط كل زر', 'Opens your site in a real browser at 3 sizes and presses every button')}</small></span><ChevronLeft size={16} className="tl-go" /></button>
                <button type="button" disabled={!project?.html || busy} onClick={openScan}><ShieldCheck size={18} /><span><b>{t('فحص الأمان', 'Safety scan')}</b><small>{t('فحص آلي مجاني لكود الصفحة', 'A free automatic check of the page code')}</small></span><ChevronLeft size={16} className="tl-go" /></button>
                <button type="button" disabled={!project?.html} onClick={() => { if (plan === 'free') { setPlanBlock('PLAN_REQUIRED'); setModal('credits'); } else { setModal(''); download(); } }}><Download size={18} /><span><b>{t('تنزيل الكود', 'Download the code')}</b><small>{t('ملف الصفحة كاملاً على جهازك', 'The full page file on your device')}</small></span><ChevronLeft size={16} className="tl-go" /></button>
                {!member && plan !== 'free' && project?.kind !== 'system' && !acctOff && (
                  <button type="button" role="switch" aria-checked={!!acct} disabled={acct === null || acctBusy} onClick={toggleAcct}><UserRound size={18} /><span><b>{t('حسابات لعملاء الموقع', 'Customer accounts')}</b>
                    <small>{acct ? t('مفعّلة: يدخل عملاؤك برمز يصلهم على واتساب أو البريد، ويتابعون طلباتهم وحجوزاتهم في صفحة «طلباتي».', 'On: customers sign in with a code sent by WhatsApp or email and follow their orders and bookings on a My orders page.') : t('اسمح لعملائك بإنشاء حساب برقم الهاتف أو البريد ومتابعة طلباتهم وحجوزاتهم.', 'Let customers create an account with their phone or email and follow their orders and bookings.')}</small></span>
                    <span className={'dr-sw' + (acct ? ' on' : '')} aria-hidden="true"><i /></span></button>)}
                {!member && acct && project?.published && project.slug && <a href={siteUrl(project.slug, '/account')} target="_blank" rel="noopener"><ExternalLink size={18} /><span><b>{t('صفحة «طلباتي» لعملائك', 'Your customers’ My orders page')}</b><small dir="ltr">{siteUrl(project.slug, '/account').replace(/^https?:\/\//, '')}</small></span><ChevronLeft size={16} className="tl-go" /></a>}
                {!member && <Link href={'/p/' + id}><LayoutDashboard size={18} /><span><b>{t('إدارة النشاط', 'Business')}</b><small>{t('الطلبات، الزوار، الظهور في البحث، النطاق', 'Orders, visitors, search, domain')}</small></span><ChevronLeft size={16} className="tl-go" /></Link>}
                <button type="button" onClick={() => { setModal(''); window.dispatchEvent(new Event('najm-support')); }}><LifeBuoy size={18} /><span><b>{t('الدعم', 'Support')}</b><small>{t('اسأل الدعم من داخل الموقع', 'Ask support inside the site')}</small></span><ChevronLeft size={16} className="tl-go" /></button>
              </div>
              <div><button className="btn btn-ghost sm" onClick={() => setModal('')}>{t('إغلاق', 'Close')}</button></div>
            </>)}
            {modal === 'review' && (<>
              <h3>{t('رابط مراجعة خاص', 'Private review link')}</h3>
              <p className="muted">{t('رابط سري يعرض تصميمك الحالي لمن ترسله إليه، دون نشر الموقع. يستطيع المراجع أن يعلّق على أي جزء من الصفحة، أو يوافق على التصميم، أو يطلب تعديلات، وتصلك هنا؛ يُرسل إشعار للتعليقات العادية بحد أقصى مرة كل 15 دقيقة، وتصل الموافقات وطلبات التعديل منفردة. يعمل الرابط 14 يوماً وتستطيع إلغاءه متى شئت. الرابط ليس مربوطاً بشخص: كل من يصله يستطيع فتحه وإعادة إرساله، ويرى تعليقات الآخرين وردودك. إن وصل إلى من لا تريد فألغه وأنشئ رابطاً جديداً.', 'A secret link that shows your current design to whoever you send it to, without publishing. The reviewer can comment on any part of the page, approve the design or ask for changes; they appear here; ordinary comment notifications are throttled to one every 15 minutes, with separate notifications for approval and change requests. It works for 14 days and you can cancel it any time. The link is not tied to a person: anyone who gets it can open it and pass it on, and sees the other comments and your replies. If it reaches someone it should not, cancel it and create a new one.')}</p>
              {rvLoading ? <p role="status" className="muted">{t('جارٍ تحميل رابط المراجعة…', 'Loading the review link…')}</p> : rvOff ? <div className="err">{t('هذه الميزة لم تُفعَّل بعد. ستعمل قريباً.', 'This feature is not switched on yet.')}</div> : rvRefreshError && !rv ? <div role="status" className="err">{t('تعذّر تحميل رابط المراجعة. حاول التحديث.', 'Could not load the review link. Try refreshing.')}</div> : rv ? (<>
                <div className="lv-url"><a href={rvUrl} target="_blank" dir="ltr">{rvUrl.replace(/^https?:\/\//, '')}</a><button type="button" className="btn btn-ghost sm" onClick={copyReview}>{rvCopied ? <Check size={15} /> : <Copy size={15} />}{rvCopied ? t('نُسخ', 'Copied') : t('نسخ', 'Copy')}</button></div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><a className="btn btn-dark sm" href={rvUrl} target="_blank">{t('افتح الرابط', 'Open the link')}</a><button type="button" className="btn btn-ghost sm" disabled={rvBusy} onClick={() => setReview(false)}>{t('إلغاء الرابط', 'Cancel the link')}</button></div>
              </>) : <div><button type="button" className="btn btn-dark" disabled={rvBusy} onClick={() => setReview(true)}>{rvBusy ? t('جارٍ الإنشاء…', 'Creating…') : t('أنشئ رابط المراجعة', 'Create the review link')}</button></div>}
              {rvErr && <div className="err">{rvErr}</div>}
              {!rvOff && (<div className="rvn">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}><b>{t('ملاحظات المراجعين', 'Reviewer notes')}{rvNotes.length > 0 && <span dir="ltr"> {rvNotes.length}</span>}</b><button type="button" className="btn btn-ghost sm" disabled={rvLoading || rvSync || rvBusy} onClick={() => void rvRefresh.current?.()}>{rvSync ? t('جارٍ التحديث…', 'Refreshing…') : t('تحديث', 'Refresh')}</button><small className="muted" role="status" aria-live="polite">{rvNew > 0 ? t(`وصلت ${rvNew} ملاحظة جديدة`, `${rvNew} new`) : t('تتحدّث تلقائياً', 'Updates by itself')}</small></div>
                {rvRefreshError && <p className="muted" role="status">{t('تعذّر تحديث الملاحظات. بقيت آخر نسخة ظاهرة.', 'Could not refresh notes. The last loaded notes remain visible.')}</p>}
                {(() => { const d = rvNotes.find((n) => n.kind && n.kind !== 'note'); return d ? <p className={'rv-dec ' + d.kind}>{d.kind === 'approve' ? t(`وافق ${d.name || 'المراجع'} على التصميم`, `${d.name || 'The reviewer'} approved the design`) : t(`طلب ${d.name || 'المراجع'} تعديلات`, `${d.name || 'The reviewer'} asked for changes`)} <small className="muted">{new Date(d.created_at).toLocaleString('en-GB', { timeZone: 'Africa/Cairo', dateStyle: 'short', timeStyle: 'short' })}</small></p> : null; })()}
                {rvLoading ? null : rvNotes.length === 0 ? <p className="muted">{t('لا توجد ملاحظات بعد.', 'No notes yet.')}</p> : <ul>{rvNotes.map((n) => <li key={n.id} className={n.done ? 'done' : ''}>
                  <div><em dir="auto">{n.name || t('مراجع', 'Reviewer')}{n.kind === 'approve' ? ' · ' + t('موافقة', 'Approved') : n.kind === 'changes' ? ' · ' + t('طلب تعديلات', 'Changes requested') : ''}</em>{n.anchor && <small className="muted" dir="auto" style={{ display: 'block' }}>{n.anchor}</small>}<p dir="auto">{n.body}</p>
                    {n.reply != null && rvReply[n.id] === undefined && <p className="rv-rep" dir="auto">{t('ردّك: ', 'Your reply: ')}{n.reply}</p>}
                    {rvReply[n.id] !== undefined && <div className="rv-rf"><input dir="auto" maxLength={1000} value={rvReply[n.id]} onChange={(e) => setRvReply({ ...rvReply, [n.id]: e.target.value })} aria-label={t('ردّك على المراجع', 'Your reply to the reviewer')} placeholder={t('ردّك يراه كل من لديه الرابط', 'Everyone with the link sees your reply')} /><button type="button" className="btn btn-dark sm" onClick={() => replyNote(n)}>{t('حفظ', 'Save')}</button></div>}
                  </div>
                  <div className="rv-act">{n.kind !== 'approve' && <button type="button" className="btn btn-ghost sm" onClick={() => useNote(n)}>{n.done ? t('جهّز التعديل مجدداً', 'Prepare edit again') : t('جهّز التعديل', 'Prepare edit')}</button>}{n.kind !== 'approve' && !n.done && <button type="button" className="btn btn-ghost sm" disabled={rvBusy} onClick={() => markReviewDone(n)}>{t('تأكيد معالجتها', 'Confirm addressed')}</button>}<button type="button" className="btn btn-ghost sm" onClick={() => setRvReply({ ...rvReply, [n.id]: n.reply || '' })}>{n.reply ? t('عدّل الرد', 'Edit reply') : t('ردّ', 'Reply')}</button></div></li>)}</ul>}
              </div>)}
              <div><button className="btn btn-ghost sm" onClick={() => setModal('')}>{t('إغلاق', 'Close')}</button></div>
            </>)}
            {modal === 'versions' && (<>
              <h3>{t('سجل النسخ', 'Version history')}</h3>
              <p className="muted">{t('كل بناء وتعديل محفوظ نسخةً مستقلة. اختر نسخة لمعاينتها، ثم استعدها مجاناً. لن تفقد النسخة الحالية، فهي تبقى في السجل.', 'Every build and edit is saved as a version. Pick one to preview, then restore it for free. The current one stays in the history.')}</p>
              <div className="vh">
                <ul className="vh-list">{vers === null ? <li className="muted">{t('جارٍ التحميل…', 'Loading…')}</li> : vers.length === 0 ? <li className="muted">{t('لا توجد نسخ محفوظة بعد. تُحفظ النسخ بدءاً من تعديلك القادم.', 'No versions yet. They are saved from your next edit.')}</li>
                  : vers.map((v, i) => <li key={v.id}><button className={vSel === v.id ? 'on' : ''} onClick={() => pickVersion(v.id)}>
                    <b>{i === 0 ? t('الحالية', 'Current') : new Date(v.created_at).toLocaleString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</b>
                    <span>{v.label || '—'}</span><em>{({ build: t('بناء', 'Build'), edit: t('تعديل', 'Edit'), fix: t('إصلاح', 'Fix'), restore: t('استعادة', 'Restore'), base: t('أصلية', 'Original'), code: t('كود', 'Code'), manual: t('نص', 'Text'), draft: t('مسودة معتمدة', 'Applied draft'), visual: t('تعديل بصري', 'Visual edit') } as Record<string, string>)[v.kind] || v.kind}</em></button></li>)}</ul>
                <div className="vh-pv">{vHtml ? <iframe srcDoc={vHtml} sandbox="allow-scripts" title="version" /> : <div className="muted vh-empty">{vSel ? t('جارٍ تحميل المعاينة…', 'Loading preview…') : ''}</div>}</div>
              </div>
              {vDiff && vSel !== vers?.[0]?.id && <p className="muted vh-diff">{t(`الحالية مقارنة بهذه النسخة: ${vDiff.add} سطر جديد و${vDiff.del} سطر محذوف في الكود.`, `Current vs this version: ${vDiff.add} new and ${vDiff.del} removed code lines.`)}{vDiff.texts.length > 0 && <> {t('نصوص أُضيفت بعدها: ', 'Text added since: ')}<span dir="auto">{vDiff.texts.map((x) => '«' + x.slice(0, 40) + '»').join(' ')}</span></>}</p>}
              {vNote && <p className="err">{vNote}</p>}
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn btn-mint" onClick={restoreVersion} disabled={!vSel || vBusy || vers?.[0]?.id === vSel}>{vBusy ? t('جارٍ الاستعادة…', 'Restoring…') : t('استعد هذه النسخة', 'Restore this version')}</button>
                <button className="btn btn-ghost" onClick={() => setModal('')}>{t('إغلاق', 'Close')}</button>
              </div>
            </>)}
            {modal === 'code' && (<>
              <h3>{t('تعديل الكود', 'Edit code')}</h3>
              <p className="muted">{t('هذا كود الصفحة كاملاً. الحفظ لا يستهلك نجوماً ويُسجَّل في سجل النسخ، فتستطيع الرجوع عنه.', 'This is the full page code. Saving costs no stars and is recorded in version history, so you can undo it.')}</p>
              <CodeEditor value={code} onChange={setCode} onSave={saveCode} path="index.html" height={460} assist={project?.id} />
              {codeRun > 0 && <ConsolePanel key={codeRun} html={code} onClose={() => setCodeRun(0)} />}
              {codeNote && <p className="muted" role="status">{codeNote}</p>}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <button className="btn btn-ghost" onClick={() => setCodeRun((n) => n + 1)}>{t('شغّل وافحص الأخطاء', 'Run and check errors')}</button>
                <button className="btn btn-dark" onClick={saveCode} disabled={codeBusy || code === (project?.html || '')}>{codeBusy ? t('جارٍ الحفظ…', 'Saving…') : t('حفظ الكود', 'Save code')}</button>
                <button className="btn btn-ghost" onClick={() => setModal('')}>{t('إلغاء', 'Cancel')}</button>
                <span className="muted" style={{ fontSize: 13 }} dir="ltr">{Math.round(code.length / 1024)} KB</span>
              </div>
            </>)}
            {modal === 'scan' && (<>
              <h3>{t('فحص الأمان', 'Safety scan')}</h3>
              <p className="muted">{t('فحص آلي لكود الصفحة الحالية بحثاً عن أخطاء أمنية شائعة. لا يستهلك نجوماً، وليس بديلاً عن اختبار اختراق متخصص.', 'An automatic check of the current page code for common safety mistakes. It costs no stars and does not replace a specialist penetration test.')}</p>
              {found.length === 0 ? <div className="sc-ok">{t('لم يجد الفحص ملاحظات في هذه الصفحة.', 'The scan found nothing to note on this page.')}</div> : (
                <div className="sc-list">{found.map((f) => (
                  <div key={f.id} className={'sc-it ' + f.level}>
                    <div className="sc-h"><em>{f.level === 'high' ? t('مهم', 'High') : f.level === 'mid' ? t('متوسط', 'Medium') : t('تنبيه', 'Note')}</em><b>{t(f.ar, f.en)}</b><span className="muted">× {f.count}</span></div>
                    <p className="muted">{t(f.fixAr, f.fixEn)}</p>
                    {f.sample && <code dir="ltr">{f.sample}</code>}
                    {plan !== 'free' && f.level !== 'low' && <button className="btn btn-ghost sm" onClick={() => fixFinding(f)}>{t('اطلب من نجم إصلاحها', 'Ask Najm to fix it')}</button>}
                  </div>))}</div>)}
              <div><button className="btn btn-ghost" onClick={() => setModal('')}>{t('إغلاق', 'Close')}</button></div>
            </>)}
            {modal === 'test' && (<>
              <h3>{testFor === 'draft' ? t('اختبار المسودة قبل اعتمادها', 'Test the draft before applying it') : testFor === 'publish' ? t('أصلح هذه المشاكل قبل النشر', 'Fix these problems before publishing') : t('اختبار الموقع', 'Site test')}</h3>
              <p className="muted">{testFor === 'draft'
                ? t('نختبر نفس نسخة المسودة على ثلاثة مقاسات، ببيانات تجريبية واتصال معطّل داخل الاختبار. هذا يختبر الواجهة وبعض الأزرار ولا يثبت حفظ الإعدادات على قاعدة البيانات الحقيقية.', 'We test this exact draft at three sizes, with test data and no network access inside the test. This checks layout and sampled controls, not real database persistence.')
                : t('نختبر الموقع بثلاثة مقاسات في المتصفح ونجرّب عيّنة من العناصر. الاختبار مجاني.', 'We test the page at three browser widths and try a sample of controls. The test is free.')}</p>
              <TestReport result={tester.result} running={tester.running} t={t} lang={lang} canHeal={!busy && !member && plan !== 'free'} healNote={healNote}
                onHeal={startHeal} onRetest={() => { if (testFor === 'draft') void openDraftTest(); else if (project?.html) void tester.run(project.html); }} />
              {testFor === 'draft' && tester.result && !tester.running && verifiedDraftCheck(tester.result, tester.result.hash) && (
                <button type="button" className="btn btn-dark" disabled={draftBusy} onClick={() => void applyDraft(draftStale)}>{t('اعتمد النسخة المختبرة', 'Apply tested draft')}</button>
              )}
              {testFor === 'publish' && tester.result && !tester.running && tester.result.critical > 0 && (
                tester.result.serverCritical > 0
                  ? <p className="err">{t('هذه المشاكل تمنع النشر حمايةً لزوارك. اضغط «أصلحها تلقائياً» أو استعد نسخة سابقة من سجل النسخ.', 'These problems block publishing to protect your visitors. Press “Fix them automatically” or restore an earlier version.')}</p>
                  : <div className="st-ack"><small className="muted">{t('إن كنت متأكداً أن الموقع يعمل كما تريد، تستطيع نشره كما هو. سنحفظ أنك اخترت ذلك.', 'If you are sure the site works as you want, you can publish it as is. We record that you chose this.')}</small>
                    <button type="button" className="btn btn-ghost sm" onClick={() => publish(true, true)}>{t('انشره كما هو', 'Publish it as is')}</button></div>
              )}
              {testFor === 'publish' && tester.result && !tester.running && tester.result.critical === 0 && <div><button type="button" className="btn btn-dark" onClick={() => publish(true)}>{t('انشر الآن', 'Publish now')}</button></div>}
              <div><button className="btn btn-ghost sm" onClick={() => setModal('')}>{t('إغلاق', 'Close')}</button></div>
            </>)}
            {modal === 'setup' && (<div className="ts">
              <h3>{t('اجعل القالب موقعك', 'Make this template yours')}</h3>
              <p className="muted">{t('الموقع كامل وجاهز أمامك. اكتب بياناتك هنا فيضعها نجم في كل مكان تلزم فيه. كل الحقول اختيارية ويمكنك تغييرها لاحقاً.', 'The site is complete and in front of you. Enter your details and Najm puts them everywhere they belong. Every field is optional and can be changed later.')}</p>
              <label>{t('اسم مشروعك', 'Your business name')}<input className="input" dir="auto" maxLength={60} value={su.name} onChange={(e) => setSu({ ...su, name: e.target.value })} placeholder={t('مثال: مطعم النخبة', 'e.g. Nokhba Restaurant')} /></label>
              <label>{t('رقم الواتساب أو الهاتف', 'WhatsApp or phone number')}<input className="input" dir="ltr" inputMode="tel" maxLength={24} value={su.phone} onChange={(e) => setSu({ ...su, phone: e.target.value.replace(/[^0-9+ ]/g, '') })} placeholder="+20 10 0000 0000" /></label>
              <label>{t('لون هويتك', 'Your brand colour')}
                <span className="ts-col">
                  <button type="button" className={'none' + (!su.color ? ' on' : '')} title={t('ألوان القالب كما هي', 'Keep the template colours')} onClick={() => setSu({ ...su, color: '' })} />
                  {['#5B2EFF', '#2456E6', '#12B886', '#2F9E44', '#C8A04A', '#E0752D', '#E03131', '#D6336C', '#111111'].map((c) => <button key={c} type="button" className={su.color === c ? 'on' : ''} style={{ background: c }} title={c} onClick={() => setSu({ ...su, color: c })} />)}
                  <input type="color" value={su.color || '#5B2EFF'} onChange={(e) => setSu({ ...su, color: e.target.value })} aria-label={t('لون آخر', 'Another colour')} />
                </span>
              </label>
              <label>{t('شعارك', 'Your logo')}
                <span className="ts-col"><button type="button" className="btn btn-ghost sm" onClick={() => fileRef.current?.click()}>{t('ارفع الشعار', 'Upload the logo')}</button>{atts.length > 0 && <small className="muted">{uploading ? t('جارٍ الرفع…', 'Uploading…') : atts.map((a) => a.name).join('، ')}</small>}</span>
              </label>
              <small className="muted">{t('لتبديل أي صورة أو نص أو فيديو: اضغط «تصميم» أعلى المعاينة، ثم اضغط العنصر واختر البديل من جهازك أو مكتبتك.', 'To swap any image, text or video: press Design above the preview, then click the element and choose a replacement from your device or library.')}</small>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button className="btn btn-dark" disabled={uploading || busy} onClick={applySetup}>{t('طبّق على موقعي', 'Apply to my site')}</button>
                <button className="btn btn-ghost" onClick={() => { setModal(''); studio.setOn(true); }}>{t('بدّل الصور الآن', 'Swap images now')}</button>
                <button className="btn btn-ghost" onClick={() => setModal('')}>{t('لاحقاً', 'Later')}</button>
              </div>
            </div>)}
            {modal === 'issue' && (<>
              <h3>{t('الإبلاغ عن خطأ', 'Report a problem')}</h3>
              <p className="muted">{t('إذا ظهر في آخر نسخة خطأ في التصميم أو الكود أو المعلومات، صفه هنا واختر: نصلحه مجاناً، أو تُعاد إليك النجوم التي خُصمت على هذه النسخة.', 'If the latest version has a design, code or content error, describe it and choose: a free fix, or the stars charged for that version back.')}</p>
              <label className="field">{t('ما المشكلة؟', 'What is wrong?')}<textarea className="input" rows={4} value={issueText} onChange={(e) => setIssueText(e.target.value)} placeholder={t('مثال: صورة الكنافة تظهر طبق مكرونة، وزر الطلب لا يعمل على الجوال', 'e.g. the kunafa photo shows pasta and the order button does nothing on mobile')} /></label>
              {issueNote && <p className="muted" role="status">{issueNote}</p>}
              <div className="row" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button className="btn btn-mint" onClick={() => report('fix')} disabled={issueBusy || running}>{t('أصلحه مجاناً', 'Fix it for free')}</button>
                <button className="btn btn-ghost" onClick={() => report('refund')} disabled={issueBusy}>{t('أعد لي النجوم', 'Give my stars back')}</button>
              </div>
            </>)}
            {modal === 'credits' && (<>
              {planBlock === 'PLAN_DOWNLOAD' ? (<>
                <h3>{t('تنزيل الكود ضمن باقة «احترافي»', 'Code download is part of the Pro plan')}</h3>
                <p className="muted">{t('باقتك الحالية «بداية» تشمل البناء والتعديل والنشر على نجم. تنزيل ملف الكود كاملاً متاح في باقتي «احترافي» و«أعمال». رصيدك ومشاريعك تبقى كما هي عند الترقية.', 'Your current Start plan covers building, editing and publishing on Najm. Downloading the full code file is available on the Pro and Business plans. Your balance and projects stay as they are when you upgrade.')}</p>
                <Link href="/billing?plan=pro" className="btn btn-mint">{t('الترقية إلى «احترافي»', 'Upgrade to Pro')}</Link>
              </>) : planBlock === 'SITE_LIMIT' ? (<>
                <h3>{plan === 'business' ? t('وصلت إلى عدد المواقع في باقتك', 'You reached the number of sites in your plan') : t('باقتك تشمل موقعاً واحداً', 'Your plan covers one site')}</h3>
                <p className="muted">{plan === 'business' ? t('باقة «أعمال» تشمل 5 مواقع. احذف موقعاً لا تحتاجه من «مشاريعي» لتبني هذا، أو راسل الدعم لباقة أكبر. لم تُخصم أي نجوم.', 'Business covers 5 sites. Delete one you no longer need from My projects to build this one, or message support for a larger plan. No stars were charged.') : t('نجومك تُستخدم لتعديل موقعك الحالي وتطويره. لبناء مواقع أخرى رقِّ باقتك إلى «أعمال»، أو احذف موقعك الحالي من «مشاريعي». لم تُخصم أي نجوم.', 'Your stars go to editing and growing your current site. To build more sites, upgrade to Business, or delete your current site from My projects. No stars were charged.')}</p>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <Link href="/dashboard" className="btn btn-dark">{t('افتح مشاريعي', 'Open my projects')}</Link>
                  {plan !== 'business' && <Link href="/billing?plan=business" className="btn btn-ghost">{t('الترقية إلى «أعمال»', 'Upgrade to Business')}</Link>}
                </div>
              </>) : planBlock ? (<>
                <h3>{planBlock === 'PLAN_MODEL' ? t('هذا النموذج للباقات المدفوعة', 'This model is for paid plans') : t('تصميمك محفوظ وجاهز للإكمال', 'Your design is saved and ready to finish')}</h3>
                <p className="muted">{planBlock === 'PLAN_MODEL' ? t('الحساب المجاني يستخدم النماذج الاقتصادية فقط. اشترك لاستخدام Claude وGemini Pro وChatGPT وغيرها.', 'Free accounts use the economical models only. Subscribe to use Claude, Gemini Pro, ChatGPT and more.') : t('اختر باقتك ليكمل نجم بقية الأقسام بالتصميم نفسه، ويفعّل الحجز والطلبات واللغتين، ثم عدّل وانشر على رابطك متى شئت.', 'Choose a plan and Najm completes the remaining sections in the same design, enables booking, orders and both languages, then edit and publish whenever you like.')}</p>
                <Link href="/billing" className="btn btn-mint">{t('اختر باقتك', 'Choose a plan')}</Link>
              </>) : (<>
              <h3>{t('تحتاج إلى نجوم أو تجديد الباقة', 'You need stars or to renew your plan')}</h3>
              <p className="muted">{t('نفد رصيد النجوم، أو انتهى اشتراكك، أو أن هذه الميزة ضمن باقة أعلى. مشاريعك وبياناتك محفوظة. جدّد عبر إنستاباي أو فودافون كاش وتُفعَّل باقتك بسرعة.', 'You are out of stars, your monthly plan ended, or this is a Pro feature. Your site and data are safe. Renew with InstaPay or Vodafone Cash.')}</p>
              <Link href="/billing" className="btn btn-mint">{t('الباقات والدفع', 'Plans & payment')}</Link>
              </>)}
            </>)}
          </div>
        </div>
      )}
    </div>
  );
}

/** The owner's request as a plan, before the server answers. */
function firstPlan(ask: string, isEdit: boolean): Plan | null {
  if (!ask.trim()) return null;
  const p = localPlan(ask, isEdit);
  return { intro: p.say, steps: p.steps.map((x, i) => ({ id: 'step' + (i + 1), text: x })) };
}
function LivePlan({ stream, ask, isEdit, resuming, t, cost }: { stream: string; ask: string; isEdit: boolean; resuming: boolean; t: (a: string, b: string) => string; cost: number }) {
  // until the server's plan arrives, the owner's own points are listed at once, so the request is never met with an empty wait
  const plan = parsePlan(stream) || firstPlan(ask, isEdit);
  const code = stream.slice(Math.max(0, stream.search(/<!DOCTYPE html>/i)));
  const started = /<!DOCTYPE html>|<najm-patch>/i.test(stream);
  const finished = /<\/html>|<\/najm-patch>/i.test(stream);
  const qa = [...stream.matchAll(/<najm-qa>([^<]*)<\/najm-qa>/g)].map((m) => m[1]).pop();
  const summary = stream.match(/<najm-note>([\s\S]*?)(<\/najm-note>|$)/)?.[1];
  const steps = plan?.steps || [];
  const b = readBuild(stream);
  const { idle } = useBuildClock(stream, b.phase);
  const now = buildNow(b, t, idle);
  // a step is done once a later planned section has started; the current one is the last section found
  const seen = steps.map((s) => started && new RegExp(`id=["']${s.id}["']`, 'i').test(code));
  const lastSeen = seen.lastIndexOf(true);
  return (
    <div className="msg assistant live-plan" dir="auto">
      {!plan ? (
        <span className="lp-think"><NajmChar size={22} mood="think" follow={false} /> {resuming ? t('البناء مستمر على الخادم، وسيظهر هنا فور اكتماله…', 'Still building on the server, it will show here when done…') : t('نجم يحلل طلبك ويخطط…', 'Najm is reading your request and planning…')}<i className="dots"><b /><b /><b /></i></span>
      ) : (
        <>
          {plan.intro && <p className="lp-intro">{plan.intro}</p>}
          {steps.length > 0 && <b className="lp-h">{t('خطة العمل', 'The plan')}</b>}
          <ol className="lp-steps">
            {steps.map((s, i) => {
              const done = finished || (i < lastSeen) || (seen[i] && i < lastSeen);
              const cur = !finished && (started ? (i === lastSeen || (lastSeen < 0 && i === 0)) : i === 0);
              return <li key={s.id + i} className={done ? 'done' : cur ? 'cur' : ''}><i>{done ? '✓' : cur ? '' : i + 1}</i><span>{s.text}</span>{cur && <em>{t('قيد التنفيذ', 'working')}</em>}</li>;
            })}
          </ol>
          {!started && <span className="lp-think small">{t('نجم يجهّز الكود، ويظهر أمامك في المعاينة فور بدء كتابته…', 'Najm is preparing the code. It appears in the preview as soon as writing starts…')}<i className="dots"><b /><b /><b /></i></span>}
          {cost > 0 && <span className="lp-cost">{t('الكلفة حتى الآن', 'Cost so far')}: <b>{cost.toLocaleString('en-US')}</b> {t('نجمة', 'stars')}</span>}
          {started && b.phase !== 'done' && (b.phase !== 'write' || idle >= 7) && <span className="lp-now"><i /><span><b>{now.title}</b><small>{now.sub}</small></span></span>}
          {qa && qa !== 'start' && <span className="lp-cost">{t('مراجعة الجودة', 'Quality review')}: <b>{qa.split('|')[0]}</b> {t('فحصاً', 'checks')}{Number(qa.split('|')[1]) ? t(`، أُصلحت ${qa.split('|')[1]} ملاحظة`, `, ${qa.split('|')[1]} fixed`) : ''}</span>}
          {finished && <div className="lp-sum"><b>{t('الملخص', 'Summary')}</b>{summary ? <NoteText text={summary} /> : t('جارٍ إعداد الملخص…', 'Preparing the summary…')}</div>}
        </>
      )}
    </div>
  );
}
