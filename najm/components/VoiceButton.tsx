'use client';
import { useRef, useState } from 'react';
import { useUI } from './providers';
import { Mic, Square } from 'lucide-react';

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
          else alertLite(j.error === 'AUTH' ? t('سجّل الدخول أولاً لاستخدام التسجيل الصوتي.', 'Sign in first to use voice input.') : j.error === 'GATEWAY_CREDIT' ? t('خدمة الصوت متوقفة مؤقتاً.', 'Voice is temporarily unavailable.') : t('تعذّر فهم التسجيل، حاول مجدداً.', 'Could not transcribe, try again.'));
        } catch { alertLite(t('حدث خطأ، حاول مجدداً.', 'Something went wrong.')); }
        setState('idle');
      };
      r.start(); rec.current = r; setState('rec');
      timer.current = setTimeout(stop, 90000);
    } catch { alertLite(t('اسمح للمتصفح باستخدام الميكروفون.', 'Allow microphone access.')); }
  }
  function stop() { if (timer.current) clearTimeout(timer.current); if (rec.current?.state === 'recording') rec.current.stop(); }
  function alertLite(msg: string) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = msg; document.body.appendChild(d); setTimeout(() => d.remove(), 3500); }

  return (
    <button type="button" className={className + (state === 'rec' ? ' rec' : '')} onClick={() => (state === 'rec' ? stop() : state === 'idle' ? start() : null)}
      aria-label={t('التسجيل الصوتي', 'Record voice')} title={state === 'rec' ? t('اضغط للإيقاف', 'Tap to stop') : t('تحدّث بالعربية أو الإنجليزية', 'Speak in any language')} disabled={state === 'busy'}>
      {state === 'busy' ? <span className="spin" /> : state === 'rec' ? <Square size={size - 4} fill="currentColor" /> : <Mic size={size} />}
    </button>
  );
}
