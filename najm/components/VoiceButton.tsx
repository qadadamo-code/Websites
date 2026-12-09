'use client';
import { useRef, useState } from 'react';
import { useUI } from './providers';

export function VoiceButton({ onText, className = 'chip', size = 18 }: { onText: (t: string) => void; className?: string; size?: number }) {
  const { t } = useUI();
  const [state, setState] = useState<'idle' | 'rec' | 'busy'>('idle');
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  async function start() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((x) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(x)) || '';
      const r = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      chunks.current = [];
      r.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data); };
      r.onstop = async () => {
        stream.getTracks().forEach((x) => x.stop());
        setState('busy');
        try {
          const blob = new Blob(chunks.current, { type: r.mimeType || 'audio/webm' });
          const fd = new FormData(); fd.append('audio', blob, 'voice');
          const res = await fetch('/api/transcribe', { method: 'POST', body: fd });
          const j = await res.json();
          if (j.text) onText(j.text);
          else alertLite(j.error === 'GATEWAY_CREDIT' ? t('خدمة الصوت متوقفة مؤقتاً.', 'Voice is temporarily unavailable.') : t('ما قدرنا نفهم التسجيل، جرّب كمان مرة.', 'Could not transcribe, try again.'));
        } catch { alertLite(t('صار خطأ، جرّب كمان مرة.', 'Something went wrong.')); }
        setState('idle');
      };
      r.start(); rec.current = r; setState('rec');
      timer.current = setTimeout(stop, 90000);
    } catch { alertLite(t('اسمح للمتصفح يستخدم المايك.', 'Allow microphone access.')); }
  }
  function stop() { if (timer.current) clearTimeout(timer.current); if (rec.current?.state === 'recording') rec.current.stop(); }
  function alertLite(msg: string) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = msg; document.body.appendChild(d); setTimeout(() => d.remove(), 3500); }

  return (
    <button type="button" className={className + (state === 'rec' ? ' rec' : '')} onClick={() => (state === 'rec' ? stop() : state === 'idle' ? start() : null)}
      aria-label={t('سجّل بصوتك', 'Record voice')} title={state === 'rec' ? t('اضغط لتوقف', 'Tap to stop') : t('احكي بصوتك: عربي، إنجليزي أو فرانكو', 'Speak in any language')} disabled={state === 'busy'}>
      {state === 'busy' ? <span className="spin" /> : state === 'rec' ? (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2" /></svg>
      ) : (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="9" y="2" width="6" height="12" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v4" /></svg>
      )}
    </button>
  );
}
