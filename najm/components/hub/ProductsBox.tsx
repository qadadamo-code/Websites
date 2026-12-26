'use client';
import { useCallback, useEffect, useState } from 'react';
import { Copy, Download, Plus, Rss, Trash2, Upload } from 'lucide-react';
import { siteUrl } from '@/lib/env';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';

// The store's product catalogue (schema v89). Once a product is here, its price in this list is the price the
// site shows on its order button and the price the checkout charges.

type Opt = { label: string; price?: number | null };
type Product = { id: string; name: string; price: number; sku: string | null; category: string | null; image: string | null; images: string[] | null; collections: string[] | null; compare_at: number | null; options: Opt[]; active: boolean; cost: number | null };
// photos (schema v106): the main photo first, then the extra ones; one link per entry, separated by |
const imgList = (p: Product) => { const l = (p.images || []).slice(); if (p.image && !l.includes(p.image)) l.unshift(p.image); return l; };
const imgText = (p: Product) => imgList(p).join(' | ');
const colText = (p: Product) => (p.collections || []).join('، ');
const optText = (o: Opt[]) => (o || []).map((x) => (x.price != null ? `${x.label}=${x.price}` : x.label)).join('، ');
const optParse = (t: string): Opt[] => t.split(/[,،\n]/).map((x) => x.trim()).filter(Boolean).map((x) => { const m = x.match(/^(.*?)\s*=\s*([0-9.]+)$/); return m ? { label: m[1].trim(), price: Number(m[2]) } : { label: x }; });

export function ProductsBox({ projectId, say }: { projectId: string; say: (ok: string, err?: string) => void }) {
  const { t } = useUI();
  const [rows, setRows] = useState<Product[] | null>(null);
  const [off, setOff] = useState(false);
  const [nw, setNw] = useState({ name: '', price: '' });
  const [delAsk, setDelAsk] = useState<string | null>(null);
  const [feed, setFeed] = useState<string | null>(null);
  // the product feed address of the published store, for Facebook, Instagram and Google shopping
  useEffect(() => { sb().from('najm_projects').select('slug,published').eq('id', projectId).maybeSingle().then(({ data }) => setFeed(data?.slug && data.published ? siteUrl(String(data.slug), '/products.xml') : null)); }, [projectId]);
  const load = useCallback(async () => {
    const { data, error } = await sb().from('najm_products').select('id,name,price,sku,category,image,images,collections,compare_at,options,active,cost').eq('project_id', projectId).order('sort').order('name');
    if (error) { setOff(true); setRows([]); return; }
    setRows((data as Product[]) || []);
  }, [projectId]);
  useEffect(() => { load(); }, [load]);

  const ERR: Record<string, [string, string]> = {
    NAME: ['اكتب اسم المنتج.', 'Enter the product name.'], PRICE: ['اكتب سعراً صحيحاً أكبر من صفر.', 'Enter a valid price above zero.'],
    SHEET_HEADER: ['الملف يحتاج صفاً أول فيه عمودا «الاسم» و«السعر».', 'The file needs a first row with "name" and "price" columns.'], SHEET_EMPTY: ['الملف فارغ.', 'The file is empty.'],
    IMAGE: ['رابط الصورة يجب أن يبدأ بـ https.', 'The image link must start with https.'], DUPLICATE: ['يوجد منتج بهذا الاسم.', 'A product with this name exists.'],
  };
  async function call(body: Record<string, unknown>) {
    const r = await fetch('/api/store', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ project: projectId, ...body }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = ERR[j.error as string]; say('', e ? t(e[0], e[1]) : t('لم يُحفظ.', 'Not saved.')); return null; }
    return j as { ok: true; added?: number; unsure?: string[]; saved?: number; bad?: number[]; from?: string | null };
  }
  async function save(p: Product, patch: Partial<Product>) {
    const next = { ...p, ...patch };
    if (await call({ action: 'save', id: p.id, product: next })) { say(t('حُفظ. يظهر في الموقع خلال دقيقة.', 'Saved. The site shows it within a minute.')); load(); } else load();
  }
  async function add() {
    if (!nw.name.trim()) return;
    if (await call({ action: 'save', product: { name: nw.name, price: nw.price } })) { setNw({ name: '', price: '' }); say(t('أُضيف المنتج.', 'Product added.')); load(); }
  }
  async function fromPage() {
    const j = await call({ action: 'import' });
    if (!j) return;
    say(j.added ? t(`أُضيف ${j.added} منتج من الصفحة.`, `${j.added} products added from the page.`) + (j.unsure?.length ? ' ' + t('راجع سعر: ', 'Check the price of: ') + j.unsure.join('، ') : '') : t('لا منتجات جديدة في الصفحة.', 'No new products on the page.'));
    load();
  }
  async function sheet(f: File | undefined) {
    if (!f) return;
    if (f.size > 2000000) return say('', t('الملف أكبر من المسموح (2 م.ب).', 'The file is too large (2 MB max).'));
    const j = await call({ action: 'sheet', csv: await f.text() });
    if (!j) return;
    const src = j.from === 'shopify' ? t(' (ملف تصدير Shopify)', ' (Shopify export)') : j.from === 'woocommerce' ? t(' (ملف تصدير WooCommerce)', ' (WooCommerce export)') : '';
    say(t(`حُفظ ${j.saved} منتج من الملف${src}.`, `${j.saved} products saved from the file${src}.`) + (j.from ? ' ' + t('اكتب الكميات في تبويب «المخزون».', 'Set quantities in the Stock tab.') : '') + (j.bad?.length ? ' ' + t('صفوف لم تُقرأ: ', 'Rows not read: ') + j.bad.join('، ') : ''));
    load();
  }
  async function del(p: Product) {
    if (delAsk !== p.id) { setDelAsk(p.id); return; }
    setDelAsk(null); await sb().from('najm_products').delete().eq('project_id', projectId).eq('id', p.id); load();
  }
  if (off) return <div className="db-main"><p className="muted db-empty">{t('قائمة المنتجات غير مفعّلة بعد على هذا الخادم.', 'The product list is not switched on yet.')}</p></div>;
  return (
    <div className="db-main">
      <div className="db-tools">
        <button className="btn btn-ghost sm" onClick={fromPage}><Download size={14} />{t('اجلب المنتجات من الصفحة', 'Import products from the page')}</button>
        <label className="btn btn-ghost sm" style={{ cursor: 'pointer' }}><Upload size={14} />{t('ارفع ملف CSV', 'Upload a CSV file')}<input type="file" accept=".csv,text/csv" hidden onChange={(e) => { sheet(e.target.files?.[0]); e.target.value = ''; }} /></label>
        <input className="input st-in" dir="auto" placeholder={t('اسم المنتج كما في الصفحة', 'Product name as on the page')} value={nw.name} onChange={(e) => setNw({ ...nw, name: e.target.value })} />
        <input className="input st-qty" type="number" min={0} step="0.01" placeholder={t('السعر', 'Price')} value={nw.price} onChange={(e) => setNw({ ...nw, price: e.target.value })} />
        <button className="btn btn-ghost sm" onClick={add} aria-label={t('أضف', 'Add')}><Plus size={14} /></button>
      </div>
      <p className="muted sm">{t('سعر المنتج هنا هو السعر الذي يُحصَّل عند الطلب، ويظهر على زر الطلب في الموقع. إذا كان السعر مكتوباً كنص في مكان آخر من الصفحة ولم يتغيّر، اطلب من نجم تحديثه.', 'The price here is the price charged at checkout and shown on the order button. If the price is also written as plain text elsewhere on the page and did not change, ask Najm to update it.')}</p>
      <p className="muted sm">{t('ملف CSV: الصف الأول عناوين (الاسم، السعر، التكلفة، الرمز، التصنيف، الصورة، الخيارات)، ثم منتج في كل صف. الاسم الموجود يُحدَّث والجديد يُضاف.', 'CSV file: first row is headers (name, price, cost, sku, category, image, options), then one product per row. Known names are updated, new ones added.')}</p>
      <p className="muted sm">{t('تنقل متجرك من Shopify أو WooCommerce؟ ارفع ملف تصدير المنتجات كما هو، فيقرأ نجم الأسماء والأسعار والخيارات والصور والتصنيفات.', 'Moving from Shopify or WooCommerce? Upload the product export as it is; Najm reads names, prices, variants, photos and categories.')}</p>
      <p className="muted sm">{t('الخيارات (مقاس، لون): اكتبها مفصولة بفاصلة، ولخيار بسعر مختلف اكتب «XL=270».', 'Options (size, colour): separate with commas; for an option with its own price write "XL=270".')}</p>
      <p className="muted sm">{t('الصور: حتى 8 روابط تبدأ بـ https تفصل بينها بـ |، والأولى هي الصورة الرئيسية. المجموعات (مثل «عروض الشتاء»): اكتبها مفصولة بفاصلة، والمنتج يدخل أكثر من مجموعة. يعرضها الموقع عند بنائه أو تعديله التالي.', 'Photos: up to 8 links starting with https, separated by |; the first is the main photo. Collections (such as "Winter offers"): separate with commas; a product can be in several. The site shows them from its next build or edit.')}</p>
      {feed && rows && rows.length > 0 && (
        <div className="pb-feed">
          <b><Rss size={14} /> {t('رابط كتالوج المتجر', 'Store catalogue link')}</b>
          <p className="muted sm">{t('الصقه في Meta Commerce Manager (مصدر بيانات من رابط) لتظهر منتجاتك في متجر فيسبوك وإنستغرام، أو في Google Merchant Center (ملف بيانات مجدول) للظهور في Google للتسوق. يتحدّث وحده بأسعارك وصورك ومخزونك كل ربع ساعة تقريباً. المنتج بلا صورة ترفضه Google.', 'Paste it into Meta Commerce Manager (data source from a link) to show your products in your Facebook and Instagram shop, or into Google Merchant Center (scheduled feed) for Google Shopping. It updates itself with your prices, photos and stock about every 15 minutes. Google rejects products without a photo.')}</p>
          <div className="db-tools"><input className="input" dir="ltr" readOnly value={feed} onFocus={(e) => e.target.select()} aria-label={t('رابط كتالوج المتجر', 'Store catalogue link')} />
            <button className="btn btn-ghost sm" onClick={() => { navigator.clipboard?.writeText(feed).then(() => say(t('نُسخ الرابط.', 'Link copied.'))).catch(() => undefined); }}><Copy size={14} />{t('انسخ', 'Copy')}</button></div>
        </div>
      )}
      {rows === null ? null : rows.length === 0 ? <p className="muted db-empty">{t('لا منتجات بعد. المتجر يعمل بأسعار الصفحة كما هي.', 'No products yet. The store uses the page prices as they are.')}</p> : (
        <div className="db-tb"><table><thead><tr><th>{t('المنتج', 'Product')}</th><th>{t('السعر', 'Price')}</th><th title={t('ما يكلفك المنتج. لا يراه الزائر، ويُحسب منه الربح في تقرير المبيعات.', 'What the product costs you. Visitors never see it; the sales report uses it for profit.')}>{t('التكلفة', 'Cost')}</th><th>{t('الخيارات', 'Options')}</th><th>{t('الصور', 'Photos')}</th><th>{t('المجموعات', 'Collections')}</th><th>{t('التصنيف', 'Category')}</th><th>{t('الرمز', 'SKU')}</th><th>{t('معروض', 'On sale')}</th><th /></tr></thead><tbody>
          {rows.map((p) => (
            <tr key={p.id}>
              <td><input className="input st-in" dir="auto" defaultValue={p.name} onBlur={(e) => e.target.value.trim() !== p.name && save(p, { name: e.target.value })} /></td>
              <td><input className="input st-qty" type="number" min={0} step="0.01" defaultValue={p.price} onBlur={(e) => Number(e.target.value) !== Number(p.price) && save(p, { price: Number(e.target.value) })} /></td>
              <td><input className="input st-qty" type="number" min={0} step="0.01" defaultValue={p.cost ?? ''} onBlur={(e) => { const v = e.target.value === '' ? null : Number(e.target.value); if (v !== (p.cost == null ? null : Number(p.cost))) save(p, { cost: v }); }} /></td>
              <td><input className="input st-in" dir="auto" defaultValue={optText(p.options)} onBlur={(e) => e.target.value !== optText(p.options) && save(p, { options: optParse(e.target.value) })} /></td>
              <td><span className="pb-imgs">{imgList(p)[0] ? <img src={imgList(p)[0]} alt="" width={28} height={28} loading="lazy" /> : null}<input className="input st-in" dir="ltr" placeholder="https://…" defaultValue={imgText(p)} onBlur={(e) => { const v = e.target.value.trim(); if (v === imgText(p)) return; const l = v.split('|').map((x) => x.trim()).filter(Boolean); save(p, { image: l[0] || null, images: l }); }} />{imgList(p).length > 1 ? <small className="muted">{imgList(p).length}</small> : null}</span></td>
              <td><input className="input st-in" dir="auto" defaultValue={colText(p)} onBlur={(e) => e.target.value.trim() !== colText(p) && save(p, { collections: e.target.value.split(/[,،]/).map((x) => x.trim()).filter(Boolean) })} /></td>
              <td><input className="input st-in" dir="auto" defaultValue={p.category || ''} onBlur={(e) => e.target.value.trim() !== (p.category || '') && save(p, { category: e.target.value })} /></td>
              <td><input className="input st-qty" dir="ltr" defaultValue={p.sku || ''} onBlur={(e) => e.target.value.trim() !== (p.sku || '') && save(p, { sku: e.target.value })} /></td>
              <td><input type="checkbox" checked={p.active} onChange={(e) => save(p, { active: e.target.checked })} /></td>
              <td><button className="btn btn-ghost sm db-del" onClick={() => del(p)}><Trash2 size={13} />{delAsk === p.id ? t('مجدداً', 'Again') : ''}</button></td>
            </tr>
          ))}
        </tbody></table></div>
      )}
    </div>
  );
}
