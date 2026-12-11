'use client';
import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useUI } from './providers';
import { sb } from '@/lib/supabase/client';
import { Star } from './Logo';
import { SupportAttach } from './SupportAttach';

type M = { id: number; sender: 'user' | 'admin'; body: string; attachment: string | null; created_at: string };

export function SupportChat() {
  const { t } = useUI(); const path = usePathname() || '';
  const [uid, setUid] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<M[]>([]);
  const [ready, setReady] = useState<boolean | null>(null);
  const [text, setText] = useState(''); const [sending, setSending] = useState(false);
  const [unread, setUnread] = useState(0);
  const end = useRef<HTMLDivElement>(null);
  // Najm's assistant answers from the help centre at once; anything it cannot answer goes to the team with one press.
  const [tab, setTab] = useState<'ai' | 'team'>('ai');
  const [ai, setAi] = useState<{ q: string; a: string; refs: { id: string; q: string }[]; sent?: boolean }[]>([]);
  const [asking, setAsking] = useState(false);

  useEffect(() => { sb().auth.getUser().then(({ data }) => setUid(data.user?.id || null)); }, [path]);
  useEffect(() => {
    const h = () => setOpen(true);
    window.addEventListener('najm-support', h); return () => window.removeEventListener('najm-support', h);
  }, []);
  async function load() {
    if (!uid) return;
    const { data, error } = await sb().from('najm_support').select('id,sender,body,attachment,created_at,seen_by_user').eq('user_id', uid).order('id');
    if (error) { setReady(false); return; }
    setReady(true); setMsgs((data as M[]) || []);
    setUnread((data || []).filter((m: { sender: string; seen_by_user: boolean }) => m.sender === 'admin' && !m.seen_by_user).length);
  }
  useEffect(() => { load(); const iv = setInterval(load, open ? 6000 : 30000); return () => clearInterval(iv); }, [uid, open]); // eslint-disable-line
  useEffect(() => {
    if (!open || !uid || !unread) return;
    sb().from('najm_support').update({ seen_by_user: true }).eq('user_id', uid).eq('sender', 'admin').eq('seen_by_user', false).then(() => setUnread(0));
  }, [open, unread, uid]);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs, open, ai, tab]);
  useEffect(() => { window.dispatchEvent(new CustomEvent('najm-unread', { detail: unread })); }, [unread]);
  useEffect(() => { window.dispatchEvent(new CustomEvent('najm-busy', { detail: open })); }, [open]);

  if (!uid || path.startsWith('/s/') || path.startsWith('/admin') || path.startsWith('/welcome')) return null;
  const hideBubble = path.startsWith('/build/');

  async function send(body: string) {
    const v = body.trim(); if (!v || !uid) return;
    setSending(true);
    const { error } = await sb().from('najm_support').insert({ user_id: uid, sender: 'user', body: v });
    setSending(false);
    if (!error) { setText(''); load(); }
  }
  async function ask(body: string) {
    const v = body.trim(); if (!v || asking) return;
    setAsking(true); setText('');
    setAi((x) => [...x, { q: v, a: '', refs: [] }]);
    const r = await fetch('/api/help', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ q: v, lang: t('ar', 'en') }) }).catch(() => null);
    const j = r && r.ok ? await r.json().catch(() => ({})) : {};
    const a = String(j.answer || '') || (j.refs?.length ? t('هذه أقرب الإجابات في مركز المساعدة:', 'These are the closest answers in the help centre:') : t('لم أجد إجابة لهذا. أرسله لفريق الدعم وسيرد عليك.', 'I could not find an answer. Send it to the support team and they will reply.'));
    setAi((x) => x.map((m, i) => (i === x.length - 1 ? { ...m, a, refs: j.refs || [] } : m)));
    setAsking(false);
  }
  async function toTeam(i: number) {
    const m = ai[i]; if (!m || m.sent) return;
    await send(m.q);
    setAi((x) => x.map((y, k) => (k === i ? { ...y, sent: true } : y)));
    setTab('team');
  }
  const quick = [t('لدي مشكلة في البناء', 'I have a build problem'), t('أريد الدفع أو ترقية باقتي', 'I want to pay or upgrade'), t('سؤال عن النطاق والنشر', 'Domain and publishing question')];

  return (
    <>
      {!hideBubble && !open && (
        <button className="sc-bubble" onClick={() => setOpen(true)} aria-label={t('الدعم الفني', 'Support')}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 12a8 8 0 01-11.6 7.1L3 21l1.9-6.4A8 8 0 1121 12z" /></svg>
          {unread > 0 && <b>{unread}</b>}
        </button>
      )}
      {open && (
        <div className="sc-panel" role="dialog">
          <div className="sc-head">
            <span className="sc-logo"><Star size={18} /></span>
            <div><b>{t('دعم نجم', 'Najm support')}</b><small><i />{t('يرد الدعم عادةً خلال دقائق', 'Support usually replies within minutes')}</small></div>
            <button onClick={() => setOpen(false)} aria-label="close">✕</button>
          </div>
          <div className="sc-tabs" role="tablist">
            <button role="tab" aria-selected={tab === 'ai'} className={tab === 'ai' ? 'on' : ''} onClick={() => setTab('ai')}>{t('مساعد نجم', 'Najm assistant')}</button>
            <button role="tab" aria-selected={tab === 'team'} className={tab === 'team' ? 'on' : ''} onClick={() => setTab('team')}>{t('فريق الدعم', 'Support team')}{unread > 0 && <b>{unread}</b>}</button>
          </div>
          {tab === 'ai' ? (
          <div className="sc-body">
            <div className="sc-msg admin">{t('أنا مساعد نجم، أجيبك فوراً من مركز المساعدة. وإن احتجت فريق الدعم أرسل سؤالك لهم بضغطة.', 'I am Najm\'s assistant and answer at once from the help centre. If you need the team, send them your question with one press.')}</div>
            {ai.map((m, i) => (<div key={i} className="sc-pair">
              <div className="sc-msg user" dir="auto">{m.q}</div>
              <div className="sc-msg admin" dir="auto">{m.a || <span className="spin" />}
                {m.refs.length > 0 && <span className="sc-refs">{m.refs.map((r) => <a key={r.id} href={'/help#' + r.id} target="_blank" rel="noopener">{r.q}</a>)}</span>}
                {m.a && <button type="button" className="sc-team" disabled={!!m.sent || ready === false} onClick={() => toTeam(i)}>{m.sent ? t('أُرسل لفريق الدعم', 'Sent to the team') : t('أرسل سؤالي لفريق الدعم', 'Send my question to the team')}</button>}
              </div>
            </div>))}
            {ai.length === 0 && <div className="sc-quick">{[t('كيف تُحسب النجوم؟', 'How are stars counted?'), t('كيف أنشر موقعي؟', 'How do I publish my site?'), t('كيف أربط نطاقي؟', 'How do I connect my domain?')].map((q) => <button key={q} onClick={() => ask(q)}>{q}</button>)}<a href="/help" target="_blank" rel="noopener">{t('مركز المساعدة', 'Help centre')}</a></div>}
            <div ref={end} />
          </div>
          ) : (
          <div className="sc-body">
            <div className="sc-msg admin">{t('مرحباً بك. اكتب ما تحتاجه وسنساعدك خطوة بخطوة.', 'Hi! Tell us what is going on or what you need, we are with you step by step.')}</div>
            {ready === false && (
              <div className="sc-msg admin">{t('المحادثة غير متاحة الآن. راسلنا على info@theplanetco.com وسنرد عليك.', 'Chat is unavailable right now. Email info@theplanetco.com and we will reply.')}</div>
            )}
            {msgs.map((m) => <div key={m.id} className={'sc-msg ' + m.sender} dir="auto">{m.body}<SupportAttach url={m.attachment} /><em>{new Date(m.created_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</em></div>)}
            {ready && msgs.length === 0 && <div className="sc-quick">{quick.map((q) => <button key={q} onClick={() => send(q)}>{q}</button>)}</div>}
            <div ref={end} />
          </div>)}
          {(tab === 'ai' || ready !== false) && (
            <form className="sc-input" onSubmit={(e) => { e.preventDefault(); if (tab === 'ai') ask(text); else send(text); }}>
              <input dir="auto" value={text} onChange={(e) => setText(e.target.value)} placeholder={t('اكتب رسالتك…', 'Type a message…')} />
              <button disabled={(tab === 'ai' ? asking : sending) || !text.trim()} aria-label="send"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M22 2L11 13M22 2l-7 20-4-9-9-4z" /></svg></button>
            </form>
          )}
        </div>
      )}
    </>
  );
}
