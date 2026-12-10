'use client';
import { useState } from 'react';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import './hub.css';

type Logo = { title: string; idea: string; svg: string };
const STYLES: [string, string, string][] = [['modern', 'عصري', 'Modern'], ['minimal', 'بسيط جداً', 'Minimal'], ['classic', 'كلاسيكي', 'Classic'], ['playful', 'مرح', 'Playful'], ['arabic', 'بروح عربية', 'Arabic spirit']];
const dataUrl = (svg: string) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);

/** Draws an SVG into a square PNG (transparent background). The SVG is shown through <img>, so it can never run code. */
function svgToPng(svg: string, size = 512): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = size; c.height = size;
      const x = c.getContext('2d'); if (!x) { reject(new Error('canvas')); return; }
      x.drawImage(img, 0, 0, size, size);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('png'))), 'image/png');
    };
    img.onerror = () => reject(new Error('img'));
    img.src = dataUrl(svg);
  });
}
function save(blob: Blob, name: string) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }

/** Logo concepts from the business name, field and colours; pick one to become the site logo and icon. */
export function LogoMaker({ projectId, name: name0, brand, onSaved }: { projectId: string; name: string; brand?: string; onSaved?: () => void }) {
  const { t } = useUI();
  const [name, setName] = useState(name0 || '');
  const [field, setField] = useState('');
  const [c1, setC1] = useState(/^#[0-9a-f]{6}$/i.test(brand || '') ? brand! : '#5B2EFF');
  const [c2, setC2] = useState('#FCBB00');
  const [useCols, setUseCols] = useState(true);
  const [style, setStyle] = useState('modern');
  const [busy, setBusy] = useState(false);
  const [logos, setLogos] = useState<Logo[]>([]);
  const [pick, setPick] = useState(-1);
  const [msg, setMsg] = useState(''); const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);

  async function make() {
    if (busy || !name.trim()) return; setBusy(true); setErr(''); setMsg(''); setLogos([]); setPick(-1);
    const r = await fetch('/api/logo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ projectId, name, field, style, colors: useCols ? [c1, c2] : [] }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r || !r.ok) { setErr(j.error === 'NO_CREDITS' ? t('رصيد النجوم لا يكفي. اشحن رصيدك ثم حاول مجدداً.', 'Not enough stars. Top up and try again.') : t('تعذّر تصميم الشعارات هذه المرة. حاول بعد قليل.', 'Could not design logos this time. Try again shortly.')); return; }
    setLogos(j.logos || []);
  }

  async function upload(blob: Blob, filename: string): Promise<string> {
    const r = await fetch('/api/upload-url', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ projectId, name: filename }) });
    const j = await r.json(); if (!r.ok) throw new Error(j.error);
    const { error } = await sb().storage.from('najm-uploads').uploadToSignedUrl(j.path, j.token, blob, { contentType: blob.type });
    if (error) throw new Error(error.message);
    return j.publicUrl as string;
  }
  async function useAsLogo() {
    const l = logos[pick]; if (!l || saving) return; setSaving(true); setErr(''); setMsg('');
    try {
      const png = await svgToPng(l.svg, 512);
      const [svgUrl, pngUrl] = await Promise.all([upload(new Blob([l.svg], { type: 'image/svg+xml' }), 'logo.svg').catch(() => ''), upload(png, 'logo.png')]);
      const s = sb();
      const { data: cur } = await s.from('najm_projects').select('memory').eq('id', projectId).single();
      const memory = { ...((cur?.memory as Record<string, unknown>) || {}), logo: pngUrl, seo_icon: pngUrl, ...(svgUrl ? { logo_svg: svgUrl } : {}) };
      const { error } = await s.from('najm_projects').update({ memory }).eq('id', projectId);
      if (error) throw new Error(error.message);
      setMsg(t('أصبح هذا الشعار أيقونة موقعك، وحفظه نجم في ذاكرة المشروع. لوضعه في رأس الموقع وتذييله افتح المحرر واكتب: «ضع الشعار المحفوظ في رأس الموقع».', 'This logo is now your site icon and is saved in the project memory. To place it in the site header and footer, open the editor and write: “Put the saved logo in the header”.'));
      onSaved?.();
    } catch { setErr(t('تعذّر حفظ الشعار. حاول مرة أخرى.', 'Could not save the logo. Try again.')); }
    setSaving(false);
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <p className="hx-note">{t('يصمم نجم من خمسة إلى ستة شعارات بصيغة SVG نظيفة من اسم نشاطك ومجاله وألوانك. اختر واحداً ليصبح شعار موقعك وأيقونته، أو نزّله SVG أو PNG. تُخصم نجوم مثل دفعة محتوى واحدة.', 'Najm designs five or six clean SVG logos from your business name, field and colours. Pick one to become your site logo and icon, or download it as SVG or PNG. Costs the same stars as one content batch.')}</p>
      <div className="lg-form">
        <label className="field">{t('اسم النشاط', 'Business name')}<input className="input" dir="auto" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="field">{t('المجال', 'Field')}<input className="input" dir="auto" maxLength={120} value={field} onChange={(e) => setField(e.target.value)} placeholder={t('مثال: مخبز حلويات شرقية في طنطا', 'e.g. oriental sweets bakery in Tanta')} /></label>
        <div className="field wide">{t('الألوان', 'Colours')}
          <div className="lg-cols"><input type="color" value={c1} onChange={(e) => setC1(e.target.value)} aria-label={t('اللون الأساسي', 'Primary colour')} /><input type="color" value={c2} onChange={(e) => setC2(e.target.value)} aria-label={t('اللون الثانوي', 'Second colour')} />
            <label className="muted" style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13 }}><input type="checkbox" checked={!useCols} onChange={(e) => setUseCols(!e.target.checked)} />{t('دع نجم يختار الألوان', 'Let Najm choose the colours')}</label></div>
        </div>
        <div className="field wide">{t('الأسلوب', 'Style')}<div className="kinds">{STYLES.map(([k, ar, en]) => <button key={k} type="button" className={'kind' + (style === k ? ' on' : '')} onClick={() => setStyle(k)}>{t(ar, en)}</button>)}</div></div>
      </div>
      <button className="btn btn-mint" style={{ alignSelf: 'flex-start' }} onClick={make} disabled={busy || !name.trim()}>{busy ? <span className="spin" /> : t('صمّم الشعارات', 'Design logos')}</button>
      {err && <div className="err">{err}</div>}
      {logos.length > 0 && <div className="lg-grid">{logos.map((l, i) => (
        <div key={i} className={'lg-card' + (pick === i ? ' on' : '')}>
          <div className="lg-prev"><span><img src={dataUrl(l.svg)} alt={l.title} /></span><span><img src={dataUrl(l.svg)} alt="" /></span></div>
          <b dir="auto">{l.title}</b><small dir="auto">{l.idea}</small>
          <div className="hx-acts">
            <button className="btn btn-ghost sm" onClick={() => setPick(i)}>{pick === i ? t('مختار', 'Selected') : t('اختر', 'Pick')}</button>
            <button className="btn btn-ghost sm" onClick={() => save(new Blob([l.svg], { type: 'image/svg+xml' }), `logo-${i + 1}.svg`)}>SVG</button>
            <button className="btn btn-ghost sm" onClick={() => svgToPng(l.svg, 1024).then((b) => save(b, `logo-${i + 1}.png`)).catch(() => setErr(t('تعذّر إنشاء PNG.', 'Could not make a PNG.')))}>PNG</button>
          </div>
        </div>))}</div>}
      {pick >= 0 && <button className="btn btn-dark" style={{ alignSelf: 'flex-start' }} onClick={useAsLogo} disabled={saving}>{saving ? t('جارٍ الحفظ…', 'Saving…') : t('اجعله شعار الموقع وأيقونته', 'Use as site logo and icon')}</button>}
      {msg && <div className="ok">{msg}</div>}
    </div>
  );
}
