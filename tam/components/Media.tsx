'use client';
import { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, Mic, Square as Stop, Trash2, X, Play, Pause } from 'lucide-react';
import { useApp } from '@/lib/ctx';
import { upload } from '@/lib/api';
import { Spin } from './ui';

export type Shot = { id: string; file: File; url: string; kind: 'img' | 'vid'; remote?: string; busy?: boolean };

/** Photos and short videos of the problem. Camera opens straight away on phones. */
export function Shots({ items, setItems, max = 6 }: { items: Shot[]; setItems: (f: (s: Shot[]) => Shot[]) => void; max?: number }) {
  const cam = useRef<HTMLInputElement>(null); const gal = useRef<HTMLInputElement>(null); const { L, fail } = useApp();
  function add(fl: FileList | null) {
    if (!fl) return;
    const xs = [...fl].slice(0, max - items.length).filter((f) => f.type.startsWith('image/') || f.type.startsWith('video/'));
    const ns: Shot[] = xs.map((f) => ({ id: crypto.randomUUID(), file: f, url: URL.createObjectURL(f), kind: f.type.startsWith('video/') ? 'vid' : 'img', busy: true }));
    setItems((s) => [...s, ...ns]);
    ns.forEach(async (n) => {
      try {
        if (n.file.size > 25 * 1024 * 1024) throw new Error('big');
        const remote = await upload(n.file, 'orders');
        setItems((s) => s.map((x) => (x.id === n.id ? { ...x, remote, busy: false } : x)));
      } catch (e) { fail(e); setItems((s) => s.filter((x) => x.id !== n.id)); }
    });
  }
  return (
    <div className="col gap6">
      <div className="thumbs">
        {items.map((s) => (
          <div key={s.id} className="thumb">
            {s.kind === 'img' ? <img src={s.url} alt="" /> : <video src={s.url} muted playsInline />}
            {s.busy && <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', background: 'rgba(0,0,0,.35)', color: '#fff' }}><Spin /></div>}
            <button type="button" className="x" aria-label="remove" onClick={() => setItems((a) => a.filter((x) => x.id !== s.id))}><X size={14} /></button>
          </div>
        ))}
        {items.length < max && (<>
          <button type="button" className="adder" onClick={() => cam.current?.click()} aria-label={L('كاميرا', 'Camera')}><Camera size={22} /></button>
          {items.length < max - 1 && <button type="button" className="adder" onClick={() => gal.current?.click()} aria-label={L('من المعرض', 'Gallery')}><ImagePlus size={22} /></button>}
        </>)}
      </div>
      <input ref={cam} type="file" accept="image/*,video/*" capture="environment" hidden onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
      <input ref={gal} type="file" accept="image/*,video/*" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
    </div>
  );
}

/** Hold-free voice note: tap to record, tap to stop. Uploads when done. */
export function Voice({ value, onChange }: { value?: string | null; onChange: (url: string | null) => void }) {
  const { L, fail } = useApp();
  const [rec, setRec] = useState<MediaRecorder | null>(null); const [sec, setSec] = useState(0); const [busy, setBusy] = useState(false);
  const chunks = useRef<Blob[]>([]);
  useEffect(() => { if (!rec) return; const t = setInterval(() => setSec((s) => { if (s >= 90) { rec.stop(); } return s + 1; }), 1000); return () => clearInterval(t); }, [rec]);
  async function start() {
    try {
      const st = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = ['audio/webm', 'audio/mp4', 'audio/ogg'].find((x) => (window as any).MediaRecorder?.isTypeSupported?.(x)) || '';
      const r = new MediaRecorder(st, type ? { mimeType: type } : undefined); chunks.current = [];
      r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      r.onstop = async () => {
        st.getTracks().forEach((x) => x.stop()); setRec(null); setBusy(true);
        try { const b = new Blob(chunks.current, { type: r.mimeType || 'audio/webm' }); onChange(await upload(b, 'voice')); }
        catch (e) { fail(e); } finally { setBusy(false); }
      };
      r.start(); setSec(0); setRec(r);
    } catch { fail(new Error('mic')); }
  }
  if (value) return (
    <div className="row card flat" style={{ padding: 10 }}>
      <Mic size={18} /><audio src={value} controls style={{ flex: 1, height: 36 }} />
      <button type="button" className="iconbtn" onClick={() => onChange(null)} aria-label="delete"><Trash2 size={17} /></button>
    </div>
  );
  return (
    <button type="button" className={`btn ${rec ? 'bad' : 'ghost'} block`} onClick={() => (rec ? rec.stop() : start())} disabled={busy}>
      {busy ? <Spin /> : rec ? <Stop size={18} /> : <Mic size={18} />}
      {rec ? <span className="num">{L('إيقاف', 'Stop')} · 0:{String(sec).padStart(2, '0')}</span> : L('سجّل رسالة صوتية', 'Record a voice note')}
    </button>
  );
}

export function AudioChip({ src }: { src: string }) {
  const a = useRef<HTMLAudioElement>(null); const [on, setOn] = useState(false);
  return (
    <button type="button" className="pill" onClick={() => { const x = a.current!; if (x.paused) { x.play(); setOn(true); } else { x.pause(); setOn(false); } }}>
      {on ? <Pause size={14} /> : <Play size={14} />}<span>{on ? '…' : '♪'}</span>
      <audio ref={a} src={src} onEnded={() => setOn(false)} hidden />
    </button>
  );
}
