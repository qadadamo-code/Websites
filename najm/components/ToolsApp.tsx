'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import { FileText, QrCode, ImageDown, Palette, Download, Plus, Trash2, Printer, Copy, Check } from 'lucide-react';
import { SiteHeader, SiteFooter, PageHero, CtaBand, useReveal } from '@/components/SiteChrome';
import { useUI } from '@/components/providers';
import { extractPalette } from '@/lib/palette';
import { TOOLS, type ToolId } from '@/lib/tools';

const ICON = { invoice: FileText, qr: QrCode, compress: ImageDown, colors: Palette } as const;
const num = (v: string) => { const n = parseFloat(String(v).replace(/[^\d.]/g, '')); return Number.isFinite(n) ? n : 0; };
const money = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const kb = (b: number) => (b > 1024 * 1024 ? (b / 1024 / 1024).toFixed(2) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');
function save(url: string, name: string) { const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); }

/* ---------- invoice ---------- */
type Item = { d: string; q: string; p: string };
function Invoice() {
  const { t, lang } = useUI();
  const [f, setF] = useState({ from: '', fromInfo: '', to: '', toInfo: '', no: '001', date: new Date().toISOString().slice(0, 10), cur: 'EGP', tax: '0', disc: '0', notes: '' });
  const [items, setItems] = useState<Item[]>([{ d: '', q: '1', p: '' }]);
  const [logo, setLogo] = useState('');
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const sub = items.reduce((s, i) => s + num(i.q) * num(i.p), 0);
  const disc = Math.min(sub, num(f.disc)); const tax = ((sub - disc) * num(f.tax)) / 100; const total = sub - disc + tax;
  const upd = (i: number, k: keyof Item, v: string) => setItems((x) => x.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  return (
    <div className="tl-two">
      <div className="pg-card tl-form">
        <div className="tl-row2">
          <label className="field">{t('اسم نشاطك', 'Your business')}<input className="input" dir="auto" value={f.from} onChange={set('from')} /></label>
          <label className="field">{t('العميل', 'Bill to')}<input className="input" dir="auto" value={f.to} onChange={set('to')} /></label>
        </div>
        <div className="tl-row2">
          <label className="field">{t('بياناتك (عنوان، هاتف، رقم ضريبي)', 'Your details (address, phone, tax no.)')}<textarea className="input tl-ta" dir="auto" value={f.fromInfo} onChange={set('fromInfo')} /></label>
          <label className="field">{t('بيانات العميل', 'Client details')}<textarea className="input tl-ta" dir="auto" value={f.toInfo} onChange={set('toInfo')} /></label>
        </div>
        <div className="tl-row3">
          <label className="field">{t('رقم الفاتورة', 'Invoice no.')}<input className="input" dir="ltr" value={f.no} onChange={set('no')} /></label>
          <label className="field">{t('التاريخ', 'Date')}<input className="input" type="date" dir="ltr" value={f.date} onChange={set('date')} /></label>
          <label className="field">{t('العملة', 'Currency')}<select className="input" value={f.cur} onChange={set('cur')}>{['EGP', 'SAR', 'AED', 'USD', 'EUR', 'KWD', 'QAR', 'JOD'].map((c) => <option key={c}>{c}</option>)}</select></label>
        </div>
        <div className="tl-items">
          {items.map((it, i) => (
            <div key={i} className="tl-item">
              <input className="input" dir="auto" placeholder={t('الوصف', 'Description')} value={it.d} onChange={(e) => upd(i, 'd', e.target.value)} />
              <input className="input" dir="ltr" inputMode="decimal" placeholder={t('الكمية', 'Qty')} value={it.q} onChange={(e) => upd(i, 'q', e.target.value)} />
              <input className="input" dir="ltr" inputMode="decimal" placeholder={t('السعر', 'Price')} value={it.p} onChange={(e) => upd(i, 'p', e.target.value)} />
              <button className="tl-x" aria-label={t('حذف البند', 'Remove item')} disabled={items.length === 1} onClick={() => setItems((x) => x.filter((_, j) => j !== i))}><Trash2 size={16} /></button>
            </div>))}
          <button className="btn btn-ghost sm" onClick={() => setItems((x) => [...x, { d: '', q: '1', p: '' }])}><Plus size={16} />{t('إضافة بند', 'Add item')}</button>
        </div>
        <div className="tl-row3">
          <label className="field">{t('خصم (مبلغ)', 'Discount (amount)')}<input className="input" dir="ltr" inputMode="decimal" value={f.disc} onChange={set('disc')} /></label>
          <label className="field">{t('ضريبة %', 'Tax %')}<input className="input" dir="ltr" inputMode="decimal" value={f.tax} onChange={set('tax')} /></label>
          <label className="field">{t('الشعار (اختياري)', 'Logo (optional)')}<input className="input tl-file" type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => { const x = e.target.files?.[0]; if (x) { const r = new FileReader(); r.onload = () => setLogo(String(r.result)); r.readAsDataURL(x); } }} /></label>
        </div>
        <label className="field">{t('ملاحظات وطريقة الدفع', 'Notes and payment terms')}<textarea className="input tl-ta" dir="auto" value={f.notes} onChange={set('notes')} /></label>
        <button className="btn btn-dark" onClick={() => window.print()}><Printer size={18} />{t('طباعة أو حفظ PDF', 'Print or save as PDF')}</button>
      </div>
      <div className="tl-paper" id="tl-print" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
        <div className="tl-inv-head">
          <div>{logo ? <img src={logo} alt="" className="tl-inv-logo" /> : <b className="tl-inv-name" dir="auto">{f.from || t('اسم نشاطك', 'Your business')}</b>}{logo && f.from && <b className="tl-inv-name sm" dir="auto">{f.from}</b>}<p dir="auto">{f.fromInfo}</p></div>
          <div className="tl-inv-meta"><h2>{t('فاتورة', 'Invoice')}</h2><span dir="ltr">#{f.no}</span><span dir="ltr">{f.date}</span></div>
        </div>
        <div className="tl-inv-to"><small>{t('فاتورة إلى', 'Bill to')}</small><b dir="auto">{f.to || '—'}</b><p dir="auto">{f.toInfo}</p></div>
        <table className="tl-inv-table"><thead><tr><th>{t('الوصف', 'Description')}</th><th>{t('الكمية', 'Qty')}</th><th>{t('السعر', 'Price')}</th><th>{t('الإجمالي', 'Total')}</th></tr></thead>
          <tbody>{items.map((it, i) => <tr key={i}><td dir="auto">{it.d || '—'}</td><td dir="ltr">{num(it.q)}</td><td dir="ltr">{money(num(it.p))}</td><td dir="ltr">{money(num(it.q) * num(it.p))}</td></tr>)}</tbody></table>
        <div className="tl-inv-sum">
          <div><span>{t('المجموع', 'Subtotal')}</span><b dir="ltr">{money(sub)} {f.cur}</b></div>
          {disc > 0 && <div><span>{t('الخصم', 'Discount')}</span><b dir="ltr">-{money(disc)} {f.cur}</b></div>}
          {tax > 0 && <div><span>{t('الضريبة', 'Tax')} {num(f.tax)}%</span><b dir="ltr">{money(tax)} {f.cur}</b></div>}
          <div className="tl-inv-total"><span>{t('الإجمالي المستحق', 'Total due')}</span><b dir="ltr">{money(total)} {f.cur}</b></div>
        </div>
        {f.notes && <p className="tl-inv-notes" dir="auto">{f.notes}</p>}
      </div>
    </div>
  );
}

/* ---------- QR ---------- */
function Qr() {
  const { t } = useUI();
  const [kind, setKind] = useState<'link' | 'wa' | 'text'>('link');
  const [v, setV] = useState(''); const [msg, setMsg] = useState('');
  const [dark, setDark] = useState('#1A0B3D');
  const [png, setPng] = useState(''); const [svg, setSvg] = useState('');
  const value = useMemo(() => {
    const x = v.trim(); if (!x) return '';
    if (kind === 'wa') { let n = x.replace(/[^\d]/g, ''); if (/^01\d{9}$/.test(n)) n = '2' + n; return n.length >= 8 ? `https://wa.me/${n}${msg.trim() ? '?text=' + encodeURIComponent(msg.trim()) : ''}` : ''; }
    if (kind === 'link') return /^https?:\/\//i.test(x) ? x : 'https://' + x;
    return x;
  }, [kind, v, msg]);
  useEffect(() => {
    if (!value) { setPng(''); setSvg(''); return; }
    const o = { margin: 2, color: { dark, light: '#FFFFFF' }, errorCorrectionLevel: 'M' as const };
    QRCode.toDataURL(value, { ...o, width: 1024 }).then(setPng).catch(() => setPng(''));
    QRCode.toString(value, { ...o, type: 'svg' }).then(setSvg).catch(() => setSvg(''));
  }, [value, dark]);
  return (
    <div className="tl-two">
      <div className="pg-card tl-form">
        <div className="seg" style={{ marginTop: 0 }}>{([['link', 'رابط', 'Link'], ['wa', 'واتساب', 'WhatsApp'], ['text', 'نص', 'Text']] as const).map(([k, ar, en]) => <button key={k} className={kind === k ? 'on' : ''} onClick={() => { setKind(k); setV(''); }}>{t(ar, en)}</button>)}</div>
        <label className="field">{kind === 'link' ? t('الرابط', 'Link') : kind === 'wa' ? t('رقم واتساب مع مفتاح الدولة', 'WhatsApp number with country code') : t('النص', 'Text')}
          <input className="input" dir={kind === 'text' ? 'auto' : 'ltr'} inputMode={kind === 'wa' ? 'tel' : undefined} placeholder={kind === 'link' ? 'example.com/menu' : kind === 'wa' ? '201xxxxxxxxx' : ''} value={v} onChange={(e) => setV(e.target.value)} /></label>
        {kind === 'wa' && <label className="field">{t('رسالة جاهزة (اختياري)', 'Prefilled message (optional)')}<input className="input" dir="auto" value={msg} onChange={(e) => setMsg(e.target.value)} /></label>}
        <label className="field">{t('لون الرمز', 'Code colour')}<span className="tl-colors">{['#1A0B3D', '#000000', '#3A0F8C', '#0B5D3B', '#B3261E'].map((c) => <button key={c} aria-label={c} className={dark === c ? 'on' : ''} style={{ background: c }} onClick={() => setDark(c)} />)}</span></label>
        <p className="tl-hint">{t('الرمز يُنشأ في متصفحك ولا ينتهي ولا يمرّ بخوادمنا.', 'The code is made in your browser, never expires and never passes through our servers.')}</p>
      </div>
      <div className="pg-card tl-out">
        {png ? <><img src={png} alt="QR" className="tl-qr" /><div className="tl-acts">
          <button className="btn btn-dark sm" onClick={() => save(png, 'qr.png')}><Download size={16} />PNG</button>
          <button className="btn btn-ghost sm" onClick={() => save('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg), 'qr.svg')}><Download size={16} />SVG</button></div></>
          : <p className="tl-empty">{t('اكتب الرابط أو الرقم ليظهر الرمز هنا.', 'Type a link or number and the code appears here.')}</p>}
      </div>
    </div>
  );
}

/* ---------- image compressor ---------- */
type Out = { name: string; before: number; after: number; url: string; w: number; h: number };
function Compress() {
  const { t } = useUI();
  const [q, setQ] = useState(78); const [maxW, setMaxW] = useState(1920); const [fmt, setFmt] = useState<'image/webp' | 'image/jpeg'>('image/webp');
  const [files, setFiles] = useState<File[]>([]); const [out, setOut] = useState<Out[]>([]); const [busy, setBusy] = useState(false);
  const urls = useRef<string[]>([]);
  useEffect(() => {
    let off = false;
    (async () => {
      if (!files.length) { setOut([]); return; }
      setBusy(true); const res: Out[] = [];
      for (const f of files.slice(0, 30)) {
        try {
          const bmp = await createImageBitmap(f);
          const s = Math.min(1, maxW / bmp.width); const w = Math.round(bmp.width * s), h = Math.round(bmp.height * s);
          const c = document.createElement('canvas'); c.width = w; c.height = h;
          const x = c.getContext('2d'); if (!x) continue;
          if (fmt === 'image/jpeg') { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); }
          x.drawImage(bmp, 0, 0, w, h);
          const blob: Blob | null = await new Promise((r) => c.toBlob(r, fmt, q / 100));
          if (!blob) continue;
          const url = URL.createObjectURL(blob); urls.current.push(url);
          res.push({ name: f.name.replace(/\.[^.]+$/, '') + (fmt === 'image/webp' ? '.webp' : '.jpg'), before: f.size, after: blob.size, url, w, h });
        } catch { /* not an image the browser can read */ }
      }
      if (!off) { setOut(res); setBusy(false); }
    })();
    return () => { off = true; };
  }, [files, q, maxW, fmt]);
  useEffect(() => () => { urls.current.forEach((u) => URL.revokeObjectURL(u)); }, []);
  const saved = out.reduce((s, o) => s + (o.before - o.after), 0); const before = out.reduce((s, o) => s + o.before, 0);
  return (
    <div className="tl-two">
      <div className="pg-card tl-form">
        <label className="tl-drop"><ImageDown size={26} /><b>{t('اختر صوراً أو اسحبها هنا', 'Choose images or drop them here')}</b><small>{t('حتى 30 صورة. الصور لا تغادر جهازك.', 'Up to 30 images. They never leave your device.')}</small>
          <input type="file" accept="image/*" multiple onChange={(e) => setFiles([...(e.target.files || [])])} /></label>
        <label className="field">{t('الجودة', 'Quality')} <output dir="ltr">{q}%</output><input type="range" min={40} max={95} value={q} onChange={(e) => setQ(+e.target.value)} /></label>
        <label className="field">{t('أقصى عرض', 'Max width')}<span className="seg" style={{ marginTop: 0 }}>{[1080, 1600, 1920, 2560].map((w) => <button key={w} type="button" className={maxW === w ? 'on' : ''} onClick={() => setMaxW(w)}>{w}px</button>)}</span></label>
        <label className="field">{t('الصيغة', 'Format')}<span className="seg" style={{ marginTop: 0 }}>{([['image/webp', 'WebP'], ['image/jpeg', 'JPG']] as const).map(([k, l]) => <button key={k} type="button" className={fmt === k ? 'on' : ''} onClick={() => setFmt(k)}>{l}</button>)}</span></label>
      </div>
      <div className="pg-card tl-out tl-list">
        {!out.length ? <p className="tl-empty">{busy ? t('جارٍ الضغط…', 'Compressing…') : t('تظهر الصور المضغوطة هنا مع الحجم قبل وبعد.', 'Compressed images appear here with the size before and after.')}</p> : <>
          <div className="tl-total"><b>{t('وفّرت', 'Saved')} <span dir="ltr">{kb(Math.max(0, saved))}</span></b><span dir="ltr">{before ? Math.max(0, Math.round((saved / before) * 100)) : 0}%</span></div>
          {out.map((o) => <div key={o.url} className="tl-file-row"><img src={o.url} alt="" /><div><b dir="ltr">{o.name}</b><small dir="ltr">{kb(o.before)} → {kb(o.after)} · {o.w}×{o.h}</small></div><button className="btn btn-ghost sm" onClick={() => save(o.url, o.name)} aria-label={t('تنزيل', 'Download')}><Download size={16} /></button></div>)}
          {out.length > 1 && <button className="btn btn-dark sm" onClick={() => out.forEach((o, i) => setTimeout(() => save(o.url, o.name), i * 250))}><Download size={16} />{t('تنزيل الكل', 'Download all')}</button>}</>}
      </div>
    </div>
  );
}

/* ---------- logo colours ---------- */
function Colors() {
  const { t } = useUI();
  const [img, setImg] = useState(''); const [cols, setCols] = useState<string[] | null>(null); const [copied, setCopied] = useState('');
  const pick = async (f?: File) => { if (!f) return; setImg(URL.createObjectURL(f)); const p = await extractPalette(f); setCols(p?.colors || []); };
  const copy = (c: string) => { navigator.clipboard?.writeText(c).then(() => { setCopied(c); setTimeout(() => setCopied(''), 1400); }).catch(() => {}); };
  const css = (cols || []).map((c, i) => `  --brand-${i + 1}: ${c};`).join('\n');
  return (
    <div className="tl-two">
      <div className="pg-card tl-form">
        <label className="tl-drop"><Palette size={26} /><b>{t('ارفع شعارك', 'Upload your logo')}</b><small>{t('PNG أو JPG أو WebP. الصورة لا تغادر جهازك.', 'PNG, JPG or WebP. The image never leaves your device.')}</small>
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => pick(e.target.files?.[0])} /></label>
        {img && <img src={img} alt="" className="tl-logo-prev" />}
      </div>
      <div className="pg-card tl-out tl-list">
        {cols === null ? <p className="tl-empty">{t('تظهر ألوان علامتك هنا مع أكوادها.', 'Your brand colours appear here with their codes.')}</p>
          : !cols.length ? <p className="tl-empty">{t('لم نجد ألواناً واضحة في هذه الصورة. جرّب نسخة أوضح من الشعار.', 'No clear colours found in this image. Try a clearer version of the logo.')}</p> : <>
            <div className="tl-sw">{cols.map((c) => <button key={c} onClick={() => copy(c)} style={{ background: c }}><span dir="ltr">{copied === c ? <Check size={14} /> : <Copy size={14} />}{c}</span></button>)}</div>
            <pre className="tl-code" dir="ltr">{`:root {\n${css}\n}`}</pre>
            <button className="btn btn-ghost sm" onClick={() => copy(`:root {\n${css}\n}`)}><Copy size={16} />{t('نسخ متغيرات CSS', 'Copy CSS variables')}</button></>}
      </div>
    </div>
  );
}

export function ToolsApp({ tool }: { tool?: ToolId }) {
  const { t } = useUI();
  const cur = TOOLS.find((x) => x.id === tool);
  useReveal(tool);
  return (
    <div className="site pg tlp">
      <div className="np"><SiteHeader /></div>
      <main>
        <div className="np">
          <PageHero pill={t('أدوات مجانية', 'Free tools')} title={cur ? t(cur.ar, cur.en) : t('أدوات مجانية لنشاطك', 'Free tools for your business')}
            sub={cur ? t(cur.dAr, cur.dEn) : t('بلا حساب وبلا رسوم. كل أداة تعمل داخل متصفحك، فلا تُرفع ملفاتك إلى أي مكان.', 'No account, no fees. Every tool runs inside your browser, so your files are not uploaded anywhere.')} />
        </div>
        <section className="sx">
          <nav className="tl-nav">{TOOLS.map((x) => { const I = ICON[x.id]; return <Link key={x.id} href={`/tools/${x.id}`} className={'tl-tab' + (x.id === tool ? ' on' : '')}><I size={18} strokeWidth={1.8} /><span>{t(x.ar, x.en)}</span></Link>; })}</nav>
          {!cur && <div className="tl-grid">{TOOLS.map((x) => { const I = ICON[x.id]; return <Link key={x.id} href={`/tools/${x.id}`} className="pg-card tl-card"><span className="pg-ic"><I size={20} strokeWidth={1.8} /></span><b>{t(x.ar, x.en)}</b><p>{t(x.dAr, x.dEn)}</p></Link>; })}</div>}
          {tool === 'invoice' && <Invoice />}
          {tool === 'qr' && <Qr />}
          {tool === 'compress' && <Compress />}
          {tool === 'colors' && <Colors />}
        </section>
        <div className="np"><CtaBand title={t('ابنِ موقعك أو نظامك مع نجم', 'Build your site or system with Najm')} sub={t('صف نشاطك بكلماتك، ونجم يبني لك الموقع أو المتجر أو نظام الإدارة.', 'Describe your business in your own words and Najm builds the site, store or management system.')} /></div>
      </main>
      <div className="np"><SiteFooter /></div>
    </div>
  );
}
