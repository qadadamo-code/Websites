'use client';
import { useEffect, useRef, useState } from 'react';
import { useUI } from '@/components/providers';
import './hub.css';

const W = 720, H = 1280, LEN = 8;
const ease = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
const clamp = (x: number) => Math.min(1, Math.max(0, x));

function lines(ctx: CanvasRenderingContext2D, text: string, max: number) {
  const words = text.split(/\s+/).filter(Boolean); const out: string[] = []; let cur = '';
  for (const w of words) { const n = cur ? cur + ' ' + w : w; if (ctx.measureText(n).width > max && cur) { out.push(cur); cur = w; } else cur = n; }
  if (cur) out.push(cur); return out.slice(0, 4);
}
function cover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, zoom: number, dx: number) {
  const s = Math.max(W / img.width, H / img.height) * zoom; const w = img.width * s, h = img.height * s;
  ctx.drawImage(img, (W - w) / 2 + dx, (H - h) / 2, w, h);
}
function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16); const f = (v: number) => Math.round(Math.min(255, Math.max(0, v * k)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

/** An animated 9:16 promo drawn on a canvas from the owner's photos and words, recorded in the browser as a video file. */
export function PromoVideo({ name: name0, brand, link, logo }: { name: string; brand?: string; link?: string; logo?: string }) {
  const { t, lang } = useUI();
  const cv = useRef<HTMLCanvasElement>(null);
  const [name, setName] = useState(name0 || '');
  const [offer, setOffer] = useState('');
  const [cta, setCta] = useState(lang === 'ar' ? 'اطلب الآن على واتساب' : 'Order now on WhatsApp');
  const [contact, setContact] = useState(link || '');
  const [color, setColor] = useState(/^#[0-9a-f]{6}$/i.test(brand || '') ? brand! : '#5B2EFF');
  const [photos, setPhotos] = useState<{ url: string; img: HTMLImageElement }[]>([]);
  const [logoImg, setLogoImg] = useState<HTMLImageElement | null>(null);
  const [rec, setRec] = useState(0);
  const [out, setOut] = useState<{ url: string; ext: string } | null>(null);
  const [err, setErr] = useState('');
  const state = useRef({ name, offer, cta, contact, color, photos, logoImg, t0: performance.now() });
  state.current = { ...state.current, name, offer, cta, contact, color, photos, logoImg };

  useEffect(() => {
    if (!logo || !/^https:\/\//.test(logo)) return;
    const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => setLogoImg(im); im.onerror = () => setLogoImg(null); im.src = logo;
  }, [logo]);

  useEffect(() => {
    let raf = 0;
    const font = getComputedStyle(document.body).fontFamily || 'system-ui, sans-serif';
    const draw = (now: number) => {
      const c = cv.current; const ctx = c?.getContext('2d'); if (!c || !ctx) { raf = requestAnimationFrame(draw); return; }
      const st = state.current; const tt = ((now - st.t0) / 1000) % LEN;
      const ph = st.photos.map((p) => p.img);
      ctx.save(); ctx.clearRect(0, 0, W, H); ctx.direction = /[؀-ۿ]/.test(st.name + st.offer + st.cta) ? 'rtl' : 'ltr'; ctx.textAlign = 'center';
      // background: photo scenes with slow zoom, or a brand gradient when there are no photos
      const bg = (i: number, zoom: number, dx: number, alpha: number) => {
        ctx.globalAlpha = alpha;
        if (ph.length) cover(ctx, ph[i % ph.length], zoom, dx);
        else { const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, shade(st.color, 1.15)); g.addColorStop(1, shade(st.color, 0.45)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
        ctx.globalAlpha = 1;
      };
      bg(0, 1 + 0.12 * (tt / 2.9), -20 * (tt / 2.9), 1);
      if (tt > 2.4) bg(1, 1.08 + 0.06 * ((tt - 2.4) / 3), 20 - 30 * ((tt - 2.4) / 3), clamp((tt - 2.4) / 0.5));
      // closing scene: brand colour panel with a light sweep
      if (tt > 5.2) {
        const a = clamp((tt - 5.2) / 0.5); ctx.globalAlpha = a;
        const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, shade(st.color, 1.1)); g.addColorStop(1, shade(st.color, 0.5)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        const sx = -W + ((tt - 5.2) / 2.8) * W * 2.2; const sw = ctx.createLinearGradient(sx, 0, sx + 260, 0);
        sw.addColorStop(0, 'rgba(255,255,255,0)'); sw.addColorStop(0.5, 'rgba(255,255,255,.18)'); sw.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = sw; ctx.fillRect(0, 0, W, H);
        if (ph.length > 2 || ph.length === 1) { // the product photo again, in a rounded card
          const img = ph[Math.min(2, ph.length - 1)]; const cw = 460, chh = 460, cx = (W - cw) / 2, cy = 190 + 30 * (1 - ease((tt - 5.2) / 0.6));
          ctx.save(); ctx.beginPath(); ctx.roundRect(cx, cy, cw, chh, 36); ctx.clip();
          const s = Math.max(cw / img.width, chh / img.height); ctx.drawImage(img, cx + (cw - img.width * s) / 2, cy + (chh - img.height * s) / 2, img.width * s, img.height * s); ctx.restore();
        }
        ctx.globalAlpha = 1;
      }
      // readability shade at the bottom of the photo scenes
      if (tt < 5.7 && ph.length) { const g = ctx.createLinearGradient(0, H * 0.4, 0, H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.78)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
      ctx.fillStyle = '#fff'; ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 18;
      // scene 1: the name
      if (tt < 2.9) {
        const a = ease((tt - 0.25) / 0.6) * (1 - clamp((tt - 2.5) / 0.4)); ctx.globalAlpha = a;
        ctx.font = `800 82px ${font}`; const ls = lines(ctx, st.name || ' ', W - 110);
        ls.forEach((l, i) => ctx.fillText(l, W / 2, H - 300 - (ls.length - 1 - i) * 96 + 40 * (1 - a)));
        ctx.globalAlpha = 1;
      }
      // scene 2: the offer in a brand-colour tag
      if (tt > 2.6 && tt < 5.6) {
        const a = ease((tt - 2.8) / 0.5) * (1 - clamp((tt - 5.2) / 0.4)); const sc = 0.85 + 0.15 * a;
        ctx.font = `800 70px ${font}`; const ls = lines(ctx, st.offer || ' ', W - 160);
        const bh = ls.length * 84 + 60, by = H - 260 - bh;
        ctx.save(); ctx.globalAlpha = a; ctx.translate(W / 2, by + bh / 2); ctx.scale(sc, sc); ctx.shadowBlur = 30; ctx.fillStyle = st.color;
        ctx.beginPath(); ctx.roundRect(-(W - 100) / 2, -bh / 2, W - 100, bh, 34); ctx.fill(); ctx.shadowBlur = 0; ctx.fillStyle = '#fff';
        ls.forEach((l, i) => ctx.fillText(l, 0, -bh / 2 + 30 + 66 + i * 84 - 12)); ctx.restore();
      }
      // scene 3: call to action, contact and logo
      if (tt > 5.4) {
        const a = ease((tt - 5.6) / 0.5); ctx.globalAlpha = a; ctx.shadowBlur = 0;
        if (st.logoImg) { const lh = 110, lw = Math.min(300, (st.logoImg.width / st.logoImg.height) * lh); ctx.drawImage(st.logoImg, (W - lw) / 2, 90, lw, lh); }
        ctx.font = `800 60px ${font}`; ctx.fillText(st.name, W / 2, 790);
        ctx.font = `700 46px ${font}`; const ls = lines(ctx, st.cta || ' ', W - 140);
        const by = 860; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.roundRect(70, by, W - 140, ls.length * 60 + 50, 999); ctx.fill();
        ctx.fillStyle = shade(st.color, 0.7); ls.forEach((l, i) => ctx.fillText(l, W / 2, by + 68 + i * 60));
        ctx.fillStyle = '#fff'; ctx.font = `600 36px ${font}`; ctx.direction = 'ltr'; ctx.fillText(st.contact, W / 2, by + ls.length * 60 + 140);
        ctx.globalAlpha = 1;
      }
      ctx.restore();
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  function addPhotos(list: FileList | null) {
    if (!list) return; setErr('');
    const files = [...list].filter((f) => /^image\/(png|jpeg|webp)$/.test(f.type)).slice(0, 3 - photos.length);
    files.forEach((f) => { const url = URL.createObjectURL(f); const img = new Image(); img.onload = () => setPhotos((p) => [...p, { url, img }].slice(0, 3)); img.src = url; });
  }
  function record() {
    const c = cv.current; if (!c || rec) return; setErr(''); setOut(null);
    if (typeof MediaRecorder === 'undefined' || !c.captureStream) { setErr(t('هذا المتصفح لا يدعم تسجيل الفيديو. جرّب Chrome أو Edge على الحاسوب أو أندرويد.', 'This browser cannot record video. Try Chrome or Edge on a computer or Android.')); return; }
    const mime = ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m)) || '';
    let mr: MediaRecorder;
    try { mr = new MediaRecorder(c.captureStream(30), { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: 6_000_000 }); } catch { setErr(t('تعذّر بدء التسجيل في هذا المتصفح.', 'Could not start recording in this browser.')); return; }
    const chunks: Blob[] = [];
    mr.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    mr.onstop = () => { const type = mr.mimeType || mime || 'video/webm'; const blob = new Blob(chunks, { type }); setOut({ url: URL.createObjectURL(blob), ext: type.includes('mp4') ? 'mp4' : 'webm' }); setRec(0); };
    state.current.t0 = performance.now(); mr.start(250); setRec(1);
    const tick = setInterval(() => setRec((r) => (r ? Math.min(LEN, r + 1) : 0)), 1000);
    setTimeout(() => { clearInterval(tick); try { mr.stop(); } catch { setRec(0); } }, LEN * 1000 + 150);
  }

  return (
    <div className="pmv-wrap">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <p className="hx-note">{t('هذا ليس فيديو مولَّداً بالذكاء الاصطناعي، بل إعلان متحرك قصير (8 ثوانٍ، مقاس الستوري والريلز 9:16) يُرسم داخل متصفحك من صورك ونصك، ثم تسجّله وتنزّله ملف فيديو. مجاني بلا نجوم، وصورك لا تُرفع إلى أي خادم.', 'This is not an AI generated video. It is a short animated promo (8 seconds, 9:16 for Stories and Reels) drawn in your browser from your photos and words, which you record and download as a video file. Free, no stars, and your photos are not uploaded anywhere.')}</p>
        <label className="field">{t('اسم النشاط', 'Business name')}<input className="input" dir="auto" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="field">{t('العرض', 'Offer')}<input className="input" dir="auto" maxLength={70} value={offer} onChange={(e) => setOffer(e.target.value)} placeholder={t('مثال: خصم 20% على كل الكنافة هذا الأسبوع', 'e.g. 20% off all kunafa this week')} /></label>
        <label className="field">{t('الدعوة إلى الإجراء', 'Call to action')}<input className="input" dir="auto" maxLength={40} value={cta} onChange={(e) => setCta(e.target.value)} /></label>
        <label className="field">{t('رقم أو رابط', 'Phone or link')}<input className="input" dir="ltr" maxLength={50} value={contact} onChange={(e) => setContact(e.target.value)} placeholder="01012345678" /></label>
        <div className="lg-cols"><span className="muted" style={{ fontSize: 14 }}>{t('لون العلامة', 'Brand colour')}</span><input type="color" value={color} onChange={(e) => setColor(e.target.value)} /></div>
        <div className="field">{t('الصور (حتى ثلاث صور للمنتج أو المكان)', 'Photos (up to three of the product or place)')}
          <div className="pmv-ph">{photos.map((p, i) => <span key={p.url}><img src={p.url} alt="" /><button type="button" aria-label="x" onClick={() => setPhotos((x) => x.filter((_, k) => k !== i))}>×</button></span>)}
            {photos.length < 3 && <label className="btn btn-ghost sm" style={{ alignSelf: 'center' }}>{t('أضف صوراً', 'Add photos')}<input type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={(e) => { addPhotos(e.target.files); e.target.value = ''; }} /></label>}</div></div>
        <div className="hx-acts">
          <button className="btn btn-mint" onClick={record} disabled={!!rec || !name.trim()}>{rec ? t(`جارٍ التسجيل… ${rec} من 8`, `Recording… ${rec} of 8`) : t('سجّل الفيديو', 'Record the video')}</button>
          {out && <a className="btn btn-dark" href={out.url} download={`najm-promo.${out.ext}`}>{t('نزّل الفيديو', 'Download video')} ({out.ext.toUpperCase()})</a>}
        </div>
        {out?.ext === 'webm' && <small className="muted">{t('صيغة WebM تُرفع مباشرة إلى فيسبوك ويوتيوب وتيك توك. بعض أجهزة آيفون لا تعرضها، فحوّلها إلى MP4 إن احتجت.', 'WebM uploads directly to Facebook, YouTube and TikTok. Some iPhones cannot play it; convert it to MP4 if needed.')}</small>}
        {err && <div className="err">{err}</div>}
      </div>
      <div className="pmv-stage"><canvas ref={cv} width={W} height={H} /></div>
    </div>
  );
}
