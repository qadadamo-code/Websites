'use client';
import { useEffect, useRef, useState } from 'react';
import { useUI } from '@/components/providers';

// The Najm intro film. Arabic visitors pick the voice they prefer; English visitors get the English film.
// Nothing downloads until play is pressed (preload none), and it never starts on its own.
const VOICES = [{ id: 'eg', label: 'مصري' }, { id: 'gulf', label: 'خليجي' }, { id: 'fusha', label: 'فصحى' }] as const;

export function IntroVideo() {
  const { t, lang } = useUI();
  const [voice, setVoice] = useState<string>('eg');
  const picked = useRef(false);
  const el = useRef<HTMLVideoElement>(null);
  const id = lang === 'ar' ? voice : 'english';
  // choosing another voice while watching carries on playing in that voice
  useEffect(() => { if (picked.current) { picked.current = false; el.current?.play().catch(() => {}); } }, [id]);
  return (
    <section className="blk" id="intro">
      <div className="sx">
        <div className="blk-head row">
          <div><h2>{t('شاهد نجم وهو يبني', 'Watch Najm build')}</h2><p>{t('من فكرة في جملة إلى موقع منشور، في نصف دقيقة.', 'From one sentence to a published site, in half a minute.')}</p></div>
          {lang === 'ar' && <div className="md-sw" role="radiogroup" aria-label="لهجة الفيديو">
            {VOICES.map((v) => <button key={v.id} type="button" role="radio" aria-checked={voice === v.id} className={voice === v.id ? 'on' : ''} onClick={() => { if (v.id === voice) return; picked.current = !!el.current && !el.current.paused; setVoice(v.id); }}>{v.label}</button>)}
          </div>}
        </div>
        <video key={id} ref={el} className="iv" controls playsInline preload="none" width={1920} height={1080} poster={`/video/najm-intro-${id}.jpg`} src={`/video/najm-intro-${id}.mp4`} aria-label={t('فيديو تعريفي بنجم', 'Najm intro video')} />
      </div>
    </section>
  );
}
