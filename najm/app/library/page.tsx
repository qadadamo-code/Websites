'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Copy, FileText, Trash2, Upload, LayoutTemplate } from 'lucide-react';
import { Header } from '@/components/Header';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import { fmtBytes, kindFor, listAssets, type Asset, type AssetKind } from '@/lib/library';
import '@/components/library.css';
import { toWebp } from '@/lib/webp';

/** The owner's library: every image, logo and file uploaded in any project, plus saved page sections, ready to reuse anywhere. */
export default function LibraryPage() {
  const { t } = useUI();
  const [list, setList] = useState<Asset[] | null>(null); const [off, setOff] = useState(false); const [auth, setAuth] = useState(true);
  const [f, setF] = useState<AssetKind | 'all'>('all');
  const [msg, setMsg] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const load = useCallback(async () => {
    const { data } = await sb().auth.getUser();
    if (!data.user) { setAuth(false); setList([]); return; }
    const x = await listAssets(['image', 'logo', 'file', 'block']);
    if (x === null) setOff(true);
    setList(x || []);
  }, []);
  useEffect(() => { load(); }, [load]);
  const say = (m: string, e = '') => { setMsg(m); setErr(e); };

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    say('');
    for (const file0 of Array.from(files).slice(0, 20)) {
      setBusy((n) => n + 1);
      const file = await toWebp(file0);
      try {
        const r = await fetch('/api/upload-url', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ projectId: 'library', name: file.name }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) { say('', j.error === 'TYPE' ? t(`نوع الملف ${file.name} غير مسموح.`, `${file.name}: file type not allowed.`) : t('تعذّر الرفع.', 'Upload failed.')); continue; }
        const { error } = await sb().storage.from('najm-uploads').uploadToSignedUrl(j.path, j.token, file, { contentType: file.type || 'application/octet-stream' });
        if (error) { say('', /size|large|exceed/i.test(error.message) ? t(`الملف ${file.name} كبير جداً.`, `${file.name} is too large.`) : t('تعذّر الرفع.', 'Upload failed.')); continue; }
        const { error: e2 } = await sb().from('najm_assets').insert({ kind: kindFor(file.name, file.type), name: file.name.slice(0, 120), url: j.publicUrl, path: j.path, mime: file.type || null, size: file.size });
        if (e2) say('', /LIBRARY_FULL/.test(e2.message) ? t('المكتبة ممتلئة (1000 عنصر). احذف ما لا تحتاجه.', 'The library is full (1000 items). Remove what you do not need.') : t('رُفع الملف لكن تعذّر حفظه في المكتبة.', 'Uploaded, but could not be added to the library.'));
      } catch { say('', t('مشكلة في الاتصال.', 'Connection problem.')); }
      finally { setBusy((n) => n - 1); }
    }
    load();
  }
  async function rename(a: Asset) {
    const n = window.prompt(t('الاسم الجديد', 'New name'), a.name)?.trim();
    if (!n || n === a.name) return;
    const { error } = await sb().from('najm_assets').update({ name: n.slice(0, 120) }).eq('id', a.id);
    if (error) return say('', t('تعذّر تغيير الاسم.', 'Could not rename.'));
    load();
  }
  async function setKind(a: Asset, k: AssetKind) {
    const { error } = await sb().from('najm_assets').update({ kind: k }).eq('id', a.id);
    if (error) return say('', t('تعذّر التغيير.', 'Could not change it.'));
    load();
  }
  async function remove(a: Asset) {
    if (!window.confirm(t('يُحذف من المكتبة فقط، ويبقى ظاهراً في أي موقع يستخدمه. نتابع؟', 'It is removed from the library only and stays on any site that uses it. Continue?'))) return;
    const { error } = await sb().from('najm_assets').delete().eq('id', a.id);
    if (error) return say('', t('تعذّر الحذف.', 'Could not remove it.'));
    say(t('حُذف من المكتبة.', 'Removed from the library.')); load();
  }
  async function copy(a: Asset) { try { await navigator.clipboard.writeText(a.url || ''); say(t('نُسخ الرابط.', 'Link copied.')); } catch { say('', t('تعذّر النسخ.', 'Could not copy.')); } }

  const NAMES: [AssetKind | 'all', string, string][] = [['all', 'الكل', 'All'], ['image', 'الصور', 'Images'], ['logo', 'الشعارات', 'Logos'], ['file', 'الملفات', 'Files'], ['block', 'الأقسام المحفوظة', 'Saved sections']];
  const shown = (list || []).filter((a) => f === 'all' || a.kind === f);
  return (
    <>
      <Header minimal />
      <main className="wrap lib-page" style={{ padding: '24px 16px', maxWidth: 1000, margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div><h1 style={{ margin: 0 }}>{t('مكتبتي', 'My library')}</h1>
            <p className="muted" style={{ margin: '6px 0 0' }}>{t('كل صورة وشعار وملف ترفعه في أي مشروع يُحفظ هنا، لتستخدمه في أي مشروع آخر. الأقسام المحفوظة من المحرر البصري تظهر هنا أيضاً.', 'Every image, logo and file you upload in any project is kept here to reuse anywhere. Sections saved from the visual editor show here too.')}</p></div>
          {auth && <button className="btn btn-dark" onClick={() => fileRef.current?.click()} disabled={busy > 0}><Upload size={15} />{busy ? t('جارٍ الرفع…', 'Uploading…') : t('ارفع ملفات', 'Upload files')}</button>}
          <input ref={fileRef} type="file" multiple hidden onChange={(e) => { upload(e.target.files); e.target.value = ''; }} />
        </div>
        {!auth ? <p className="muted"><Link href="/login">{t('سجّل الدخول', 'Sign in')}</Link> {t('لترى مكتبتك.', 'to see your library.')}</p> : <>
          <div className="lib-tabs" style={{ margin: '16px 0 10px' }}>{NAMES.map(([k, ar, en]) => <button key={k} className={f === k ? 'on' : ''} onClick={() => setF(k)}>{t(ar, en)}{list ? ` (${k === 'all' ? list.length : list.filter((a) => a.kind === k).length})` : ''}</button>)}</div>
          {msg && <div className="ok">{msg}</div>}{err && <div className="err">{err}</div>}
          {list === null ? <p className="muted">{t('جارٍ التحميل…', 'Loading…')}</p>
            : off ? <p className="muted">{t('المكتبة غير متاحة الآن.', 'The library is not available right now.')}</p>
            : shown.length === 0 ? <p className="muted">{f === 'block' ? t('احفظ أي قسم من تبويب «الأقسام» في المحرر البصري ليظهر هنا.', 'Save any section from the Sections tab of the visual editor to see it here.') : t('لا يوجد شيء هنا بعد.', 'Nothing here yet.')}</p>
            : <div className="lib-grid">{shown.map((a) => (
              <div key={a.id} className="lib-item">
                {a.kind === 'block' ? <span className="lib-block"><LayoutTemplate size={22} /></span> : a.url && (a.kind === 'image' || a.kind === 'logo') ? <a href={a.url} target="_blank" rel="noreferrer"><img src={a.url} alt="" loading="lazy" /></a> : <a href={a.url || '#'} target="_blank" rel="noreferrer" className="lib-file"><FileText size={22} /></a>}
                <small dir="auto" title={a.name}>{a.name}</small>
                <small className="muted">{fmtBytes(a.size)}</small>
                <span className="lib-acts">
                  {a.kind !== 'block' && <select value={a.kind} onChange={(e) => setKind(a, e.target.value as AssetKind)} aria-label={t('النوع', 'Kind')}><option value="image">{t('صورة', 'Image')}</option><option value="logo">{t('شعار', 'Logo')}</option><option value="file">{t('ملف', 'File')}</option></select>}
                  {a.url && <button onClick={() => copy(a)} title={t('نسخ الرابط', 'Copy link')}><Copy size={12} /></button>}
                  <button onClick={() => rename(a)}>{t('اسم', 'Name')}</button>
                  <button onClick={() => remove(a)} title={t('حذف من المكتبة', 'Remove from library')}><Trash2 size={12} /></button>
                </span>
              </div>))}</div>}
        </>}
      </main>
    </>
  );
}
