'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Mic, MicOff, Phone, PhoneOff, X } from 'lucide-react';
import { useUI } from './providers';
import { sb } from '@/lib/supabase/client';
import { Star } from './Logo';
import { VOICE_PAGES, describeScreen, findByText, requestBox, setBoxValue, sendButton, isBlocked, centerOf, bringIntoView } from '@/lib/voiceScreen';

type Conv = { endSession: () => Promise<void>; setMicMuted: (m: boolean) => void };
type Start = (o: Record<string, unknown>) => Promise<Conv>;
type Stage = 'idle' | 'connecting' | 'live';
const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const clock = (s: number) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');

export function VoiceCall() {
  const { t } = useUI(); const path = usePathname() || ''; const router = useRouter();
  const [on, setOn] = useState(false);
  const [stage, setStage] = useState<Stage>('idle');
  useEffect(() => { window.dispatchEvent(new CustomEvent('najm-call', { detail: stage !== 'idle' })); }, [stage]);
  const [speaking, setSpeaking] = useState(false);
  const [muted, setMuted] = useState(false);
  const [caption, setCaption] = useState('');
  const [left, setLeft] = useState(0);
  const [note, setNote] = useState<{ text: string; href?: string; cta?: string } | null>(null);
  const [cur, setCur] = useState<{ x: number; y: number; show: boolean; tap: boolean }>({ x: 0, y: 0, show: false, tap: false });
  const [ring, setRing] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const conv = useRef<Conv | null>(null);
  const call = useRef<{ id: string; at: number } | null>(null);
  const signed = useRef<boolean | null>(null);
  const ringTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pathRef = useRef(path); pathRef.current = path;

  useEffect(() => { fetch('/api/voice').then((r) => r.json()).then((j) => setOn(!!j.on)).catch(() => {}); }, []);
  useEffect(() => { sb().auth.getUser().then(({ data }) => { signed.current = !!data.user; }); }, [path]);

  const report = useCallback((useBeacon = false) => {
    const c = call.current; if (!c) return; call.current = null;
    const body = JSON.stringify({ action: 'end', id: c.id, seconds: Math.round((Date.now() - c.at) / 1000) });
    if (useBeacon && navigator.sendBeacon) navigator.sendBeacon('/api/voice', new Blob([body], { type: 'application/json' }));
    else fetch('/api/voice', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {});
  }, []);

  const finish = useCallback((message?: string) => {
    report(); conv.current = null;
    setStage('idle'); setSpeaking(false); setMuted(false); setCaption(''); setLeft(0);
    setCur((c) => ({ ...c, show: false })); setRing(null);
    if (message) setNote({ text: message });
  }, [report]);

  const hang = useCallback(async (message?: string) => {
    const c = conv.current; conv.current = null;
    try { await c?.endSession(); } catch { /* already closed */ }
    finish(message);
  }, [finish]);

  // ----- pointer -----
  const moveTo = useCallback(async (el: Element, tap = false) => {
    await bringIntoView(el);
    const { x, r } = centerOf(el);
    const y = Math.min(r.bottom - 5, innerHeight - 30); // the tip rests on the lower edge so the label never covers the text
    setCur((c) => (c.show ? c : { x: innerWidth / 2, y: innerHeight * 0.7, show: true, tap: false }));
    await wait(30);
    setCur({ x, y, show: true, tap: false });
    await wait(620);
    setRing({ x: r.left - 6, y: r.top - 6, w: r.width + 12, h: r.height + 12 });
    if (ringTimer.current) clearTimeout(ringTimer.current);
    ringTimer.current = setTimeout(() => setRing(null), 4200);
    if (tap) { setCur({ x, y, show: true, tap: true }); await wait(260); setCur({ x, y, show: true, tap: false }); }
  }, []);
  useEffect(() => { const h = () => setRing(null); window.addEventListener('scroll', h, { passive: true }); return () => window.removeEventListener('scroll', h); }, []);

  const screen = () => describeScreen(signed.current);

  // ----- what the assistant can do -----
  const tools = useRef<Record<string, (p: Record<string, string>) => Promise<string>>>({});
  tools.current = {
    read_screen: async () => screen(),
    go_to: async ({ page }) => {
      const to = VOICE_PAGES[page]; if (!to) return 'Unknown page. Allowed: ' + Object.keys(VOICE_PAGES).join(', ');
      if (pathRef.current !== to) {
        router.push(to);
        for (let i = 0; i < 40 && pathRef.current !== to && location.pathname !== to; i++) await wait(150);
        await wait(700);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return 'Opened. ' + screen();
    },
    point_at: async ({ text }) => {
      const el = findByText(String(text || ''), false);
      if (!el) return 'Not found on this page. Call read_screen and use the exact visible text.';
      await moveTo(el); return 'Pointing at: ' + (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    },
    click_on: async ({ text }) => {
      const el = findByText(String(text || ''), true);
      if (!el) return 'No such button or link is visible. Call read_screen and use the exact visible text.';
      if (isBlocked(el)) { await moveTo(el); return 'Refused: this button is for the customer to press themselves. It is highlighted for them now.'; }
      const before = location.pathname;
      await moveTo(el, true); el.click();
      for (let i = 0; i < 14 && location.pathname === before; i++) await wait(150);
      await wait(500);
      return 'Clicked. ' + screen();
    },
    scroll_page: async ({ direction }) => {
      const top = direction === 'top' ? 0 : direction === 'bottom' ? document.documentElement.scrollHeight : scrollY + (direction === 'up' ? -1 : 1) * innerHeight * 0.8;
      window.scrollTo({ top, behavior: 'smooth' }); await wait(700);
      return 'Scrolled. ' + screen();
    },
    write_request: async ({ text }) => {
      let box = requestBox();
      if (!box) { router.push('/'); for (let i = 0; i < 30 && !requestBox(); i++) await wait(150); await wait(500); box = requestBox(); }
      if (!box) return 'There is no request box on this page.';
      const v = String(text || '').trim().slice(0, 1500); if (v.length < 8) return 'The request is too short. Write a full description.';
      await moveTo(box, true); box.focus(); setBoxValue(box, '');
      const step = Math.max(2, Math.ceil(v.length / 45));
      for (let i = step; i < v.length; i += step) { setBoxValue(box, v.slice(0, i)); await wait(22); }
      setBoxValue(box, v);
      return 'Written in the request box. Not sent yet. Ask the customer to confirm before start_build.';
    },
    start_build: async () => {
      const box = requestBox(); if (!box) return 'There is no request box on this page.';
      if (box.value.trim().length < 8) return 'The request box is empty. Use write_request first.';
      const btn = sendButton(box); if (!btn) return 'Send button not found.';
      if (btn.disabled) return 'The send button is disabled right now. Wait a moment and try again.';
      const before = location.pathname;
      await moveTo(btn, true); btn.click();
      for (let i = 0; i < 20 && location.pathname === before; i++) await wait(150);
      await wait(600);
      return 'Sent. ' + screen();
    },
  };

  const start = useCallback(async () => {
    if (stage !== 'idle') return;
    setNote(null); setStage('connecting');
    try {
      const r = await fetch('/api/voice', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'start' }) });
      const j = await r.json();
      if (!r.ok) {
        setStage('idle');
        if (j.error === 'AUTH') setNote({ text: t('أنشئ حساباً مجانياً أو سجّل الدخول لتتحدث مع نجم.', 'Create a free account or sign in to talk to Najm.'), href: '/signup', cta: t('إنشاء حساب', 'Create account') });
        else if (j.error === 'LIMIT') setNote({ text: t('انتهت دقائق المحادثة الصوتية لهذا اليوم. تتجدد خلال 24 ساعة.', 'You have used today’s voice minutes. They renew within 24 hours.') });
        else if (j.error === 'RATE') setNote({ text: t('انتظر دقيقة ثم حاول مجدداً.', 'Wait a minute and try again.') });
        else setNote({ text: t('المساعد الصوتي غير متاح الآن.', 'The voice assistant is unavailable right now.') });
        return;
      }
      call.current = { id: j.id, at: Date.now() };
      const max = Math.max(30, Number(j.max) || 300);
      const w = window as unknown as { __najmVoiceStart?: Start };
      const startSession: Start = (process.env.NEXT_PUBLIC_NAJM_VOICE_TEST === '1' && w.__najmVoiceStart) || ((await import('@elevenlabs/client')).Conversation.startSession as unknown as Start);
      const clientTools: Record<string, (p: Record<string, string>) => Promise<string>> = {};
      Object.keys(tools.current).forEach((k) => { clientTools[k] = async (p) => { try { return await tools.current[k](p || {}); } catch { return 'The action failed on the page.'; } }; });
      let failed = false;
      const c = await startSession({
        // a public agent checks the page address on a websocket; a token call uses WebRTC
        ...(j.token ? { conversationToken: j.token, connectionType: 'webrtc' } : { agentId: j.agentId, connectionType: 'websocket' }), clientTools,
        onConnect: () => { if (call.current) call.current.at = Date.now(); setStage('live'); setLeft(max); },
        onDisconnect: () => { if (conv.current) { conv.current = null; finish(); } },
        onModeChange: (m: { mode: string }) => setSpeaking(m.mode === 'speaking'),
        onMessage: (m: { message?: string; role?: string; source?: string }) => { if (m.message && (m.role === 'agent' || m.source === 'ai')) setCaption(m.message); },
        onError: (msg: unknown) => {
          failed = true;
          // a refused or broken call must never look like a live one
          const refused = /not authorized|access denied|3000/i.test(String(msg || ''));
          hang(refused ? t('تعذّر الاتصال بنجم من هذا العنوان. حدّث الصفحة ثم حاول مجدداً.', 'Najm could not be reached from this address. Refresh the page and try again.') : t('انقطعت المكالمة. حاول مجدداً.', 'The call dropped. Try again.'));
        },
      });
      if (failed) { try { await c.endSession(); } catch { /* closed */ } return; }
      conv.current = c;
    } catch (e) {
      const denied = e instanceof Error && /NotAllowed|Permission|denied/i.test(e.name + e.message);
      const txt = e instanceof Error ? e.name + ' ' + e.message : String(e || '');
      const noMic = /NotFound|DevicesNotFound|Requested device not found|NotReadable|OverconstrainedError/i.test(txt) || !navigator.mediaDevices?.getUserMedia;
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      conv.current = null; finish(denied ? t('اسمح باستخدام الميكروفون من إعدادات المتصفح ثم حاول مجدداً.', 'Allow microphone access in your browser settings and try again.')
        : noMic ? t('لم نجد ميكروفوناً على هذا الجهاز. وصّل ميكروفوناً أو جرّب من الجوال. لم تُخصم نجوم.', 'No microphone was found on this device. Connect one or try from your phone. No stars were charged.')
        : offline ? t('لا يوجد اتصال بالإنترنت الآن. تحقق من الشبكة ثم حاول مجدداً.', 'You are offline. Check your connection and try again.')
        : t('تعذّر بدء المكالمة من جهتنا. حاول بعد قليل، ولم تُخصم نجوم.', 'The call could not start on our side. Try again shortly. No stars were charged.'));
    }
  }, [stage, t, finish, hang]);

  // countdown: the call ends by itself when the allowance is used
  useEffect(() => {
    if (stage !== 'live') return;
    const iv = setInterval(() => setLeft((s) => { if (s <= 1) { hang(t('انتهت مدة المكالمة. يمكنك بدء مكالمة جديدة.', 'The call reached its time limit. You can start a new one.')); return 0; } return s - 1; }), 1000);
    return () => clearInterval(iv);
  }, [stage, hang, t]);

  useEffect(() => {
    const open = () => start();
    const bye = () => { try { conv.current?.endSession(); } catch { /* closing */ } report(true); };
    window.addEventListener('najm-voice', open); window.addEventListener('pagehide', bye);
    return () => { window.removeEventListener('najm-voice', open); window.removeEventListener('pagehide', bye); };
  }, [start, report]);
  useEffect(() => { if (!note) return; const id = setTimeout(() => setNote(null), 9000); return () => clearTimeout(id); }, [note]);

  if (!on || path.startsWith('/s/') || path.startsWith('/admin') || path.startsWith('/p/') || path.startsWith('/go')) return null;
  const inBuilder = path.startsWith('/build/') || path.startsWith('/welcome');
  const name = t('نجم', 'Najm');

  return (
    <div className="vc">
      {stage === 'idle' && !inBuilder && (
        <button className="vc-open" onClick={start} aria-label={t('تحدّث مع نجم صوتياً', 'Talk to Najm')}>
          <span className="vc-open-ic"><Phone size={17} strokeWidth={2.2} /></span>
          <span className="vc-open-tx">{t('تحدّث مع نجم', 'Talk to Najm')}</span>
        </button>
      )}
      {stage !== 'idle' && (
        <div className={'vc-bar' + (speaking ? ' speak' : '')} role="dialog" aria-label={t('مكالمة مع نجم', 'Call with Najm')}>
          <span className="vc-orb" aria-hidden><i /><i /><Star size={16} color="#FCBB00" /></span>
          <div className="vc-mid">
            <b>{name}<small>{stage === 'connecting' ? t('جارٍ الاتصال', 'Connecting') : speaking ? t('يتحدث', 'Speaking') : muted ? t('الميكروفون مغلق', 'Microphone off') : t('يستمع إليك', 'Listening')}{stage === 'live' && <em>{clock(left)}</em>}</small></b>
            {caption && <p dir="auto">{caption}</p>}
          </div>
          {stage === 'live' && (
            <button className={'vc-btn' + (muted ? ' off' : '')} onClick={() => { const m = !muted; setMuted(m); conv.current?.setMicMuted(m); }} aria-pressed={muted} aria-label={muted ? t('تشغيل الميكروفون', 'Unmute') : t('كتم الميكروفون', 'Mute')}>{muted ? <MicOff size={17} /> : <Mic size={17} />}</button>
          )}
          <button className="vc-btn end" onClick={() => hang()} aria-label={t('إنهاء المكالمة', 'End call')}><PhoneOff size={17} /></button>
        </div>
      )}
      {note && stage === 'idle' && (
        <div className="vc-note" role="status">
          <p>{note.text}</p>
          {note.href && <Link href={note.href} className="btn btn-dark" onClick={() => setNote(null)}>{note.cta}</Link>}
          <button onClick={() => setNote(null)} aria-label={t('إغلاق', 'Close')}><X size={15} /></button>
        </div>
      )}
      {ring && <span className="vc-ring" style={{ left: ring.x, top: ring.y, width: ring.w, height: ring.h }} aria-hidden />}
      <span className={'vc-cur' + (cur.show ? ' on' : '') + (cur.tap ? ' tap' : '')} style={{ transform: `translate(${cur.x}px, ${cur.y}px)` }} aria-hidden>
        <svg width="22" height="22" viewBox="0 0 24 24"><path d="M4 3l15 8-6.4 1.9L9.7 20z" fill="#1A0B3D" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" /></svg>
        <b>{name}</b>
      </span>
    </div>
  );
}
