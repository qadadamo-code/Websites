import { normName, pagePrices, type PayItem } from '@/lib/paymob';

// Product catalogue (schema v89). When a store has products in the database they are the source of truth:
// the published page is served with their prices and the checkout charges them. A store with no products
// keeps the older rule (every price is checked against the published page).

export type CatOption = { label: string; price?: number | null };
export type CatRow = { key: string; active: boolean; name?: string; price?: number; compare_at?: number | null; image?: string | null; images?: string[]; collections?: string[]; category?: string | null; sku?: string | null; options?: CatOption[] };
export type ProductInput = { name: string; price: number; sku: string | null; compare_at: number | null; image: string | null; images: string[]; collections: string[]; category: string | null; options: CatOption[]; active: boolean; cost: number | null };

const money = (v: unknown) => { const n = Math.round(Number(v) * 100) / 100; return Number.isFinite(n) && n > 0 && n <= 500000 ? n : null; };
/** What the product costs the owner: empty means unknown, zero is allowed. */
const costOf = (v: unknown) => { if (v == null || v === '') return null; const n = Math.round(Number(v) * 100) / 100; return Number.isFinite(n) && n >= 0 && n <= 500000 ? n : null; };
const text = (v: unknown, max: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const listOf = (v: unknown): unknown[] => (Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[\n|,،]+/) : []);

/** Extra photos of a product (schema v106): https links only, no repeats, at most 8. Null when a link is not https. */
export function cleanImages(raw: unknown): string[] | null {
  const out: string[] = [];
  for (const r of listOf(raw)) {
    const u = String(r ?? '').trim();
    if (!u) continue;
    if (!/^https:\/\/\S+$/i.test(u) || u.length > 500) return null;
    if (!out.includes(u)) out.push(u);
  }
  return out.slice(0, 8);
}
/** Collections a product belongs to (schema v106), e.g. "عروض الشتاء": names of up to 40 letters, no repeats, at most 10. */
export function cleanCollections(raw: unknown): string[] {
  const seen = new Set<string>(); const out: string[] = [];
  for (const r of listOf(raw)) {
    const label = text(r, 40); const k = normName(label);
    if (!k || seen.has(k)) continue;
    seen.add(k); out.push(label);
  }
  return out.slice(0, 10);
}

/** What the public catalogue function returns, read defensively. */
export function readCatalog(raw: unknown): CatRow[] {
  if (!Array.isArray(raw)) return [];
  const out: CatRow[] = [];
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>;
    const key = normName(String(o.key ?? ''));
    if (!key) continue;
    if (o.active === false) { out.push({ key, active: false }); continue; }
    const price = money(o.price);
    if (price == null) continue;
    out.push({ key, active: true, name: text(o.name, 120) || key, price, compare_at: money(o.compare_at), image: typeof o.image === 'string' ? o.image : null,
      images: cleanImages(o.images) || [], collections: cleanCollections(o.collections),
      category: typeof o.category === 'string' ? o.category : null, sku: typeof o.sku === 'string' ? o.sku : null, options: cleanOptions(o.options) });
  }
  return out;
}

export function cleanOptions(raw: unknown): CatOption[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>(); const out: CatOption[] = [];
  for (const r of raw.slice(0, 60)) {
    const o = (r && typeof r === 'object' ? r : { label: r }) as Record<string, unknown>;
    const label = text(o.label, 60); const k = normName(label);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    const p = o.price == null || o.price === '' ? null : money(o.price);
    out.push(p == null ? { label } : { label, price: p });
  }
  return out;
}

/** Validate what the owner typed for one product. */
export function cleanProduct(raw: unknown): { ok: true; product: ProductInput; key: string } | { ok: false; error: 'NAME' | 'PRICE' | 'IMAGE' } {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const name = text(o.name, 120); const key = normName(name).slice(0, 160);
  if (!key) return { ok: false, error: 'NAME' };
  const price = money(o.price);
  if (price == null) return { ok: false, error: 'PRICE' };
  const image = text(o.image, 500);
  if (image && !/^https:\/\//i.test(image)) return { ok: false, error: 'IMAGE' };
  const images = cleanImages(o.images);
  if (images == null) return { ok: false, error: 'IMAGE' };
  return { ok: true, key, product: { name, price, sku: text(o.sku, 60) || null, compare_at: money(o.compare_at), image: image || images[0] || null, images, collections: cleanCollections(o.collections),
    category: text(o.category, 80) || null, options: cleanOptions(o.options), active: o.active !== false, cost: costOf(o.cost) } };
}

/** The price the catalogue holds for a line: the chosen option's own price when it has one, otherwise the product's. */
export function catalogPrice(row: CatRow, variant?: string): number | null {
  if (!row.active || row.price == null) return null;
  if (variant) {
    const v = normName(variant);
    const hit = (row.options || []).find((x) => normName(x.label) === v);
    if (hit && hit.price != null) return hit.price;
  }
  return row.price;
}

/**
 * Checkout: lines whose product is in the catalogue must carry the catalogue price; a hidden product is refused.
 * Lines the catalogue does not know are returned in `rest` for the older check against the published page.
 */
export function catalogCheck(items: PayItem[], rows: CatRow[]): { bad: string[]; rest: PayItem[] } {
  const by = new Map(rows.map((r) => [r.key, r]));
  const bad: string[] = []; const rest: PayItem[] = [];
  for (const i of items) {
    const row = by.get(normName(i.name).slice(0, 160));
    if (!row) { rest.push(i); continue; }
    const p = catalogPrice(row, i.variant);
    if (p == null || Math.round(p * 100) !== Math.round(i.price * 100)) bad.push(i.name);
  }
  return { bad, rest };
}

/** First fill: the products and prices the page itself declares, as catalogue rows. "A / B" becomes option B of product A. */
export function seedFromPage(html: string): { key: string; name: string; price: number; options: CatOption[]; unsure: boolean }[] {
  const prices = pagePrices(html);
  const shown = (key: string) => { const m = html.match(new RegExp(key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')); return (m ? m[0] : key).slice(0, 120); };
  const out = new Map<string, { key: string; name: string; price: number; options: CatOption[]; unsure: boolean }>();
  const keys = Array.from(prices.keys());
  for (const key of keys) {
    if (key.includes(' / ') && prices.has(key.slice(0, key.indexOf(' / ')))) continue;
    const set = Array.from(prices.get(key)!);
    out.set(key, { key, name: shown(key), price: Math.min(...set) / 100, options: [], unsure: set.length > 1 });
  }
  for (const key of keys) {
    const at = key.indexOf(' / '); const base = at > 0 ? out.get(key.slice(0, at)) : undefined;
    if (!base) continue;
    const label = shown(key).slice(base.name.length).replace(/^\s*\/\s*/, '').trim() || key.slice(at + 3);
    base.options.push({ label: label.slice(0, 60), price: Math.min(...Array.from(prices.get(key)!)) / 100 });
  }
  return Array.from(out.values()).slice(0, 300);
}

const fmt = (n: number) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
const unent = (t: string) => t.replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const attrOf = (tag: string, k: string) => { const m = tag.match(new RegExp(`\\b${k}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i')); return m ? unent(m[2] ?? m[3] ?? '') : null; };

/**
 * Serve the page with the catalogue's prices, so what a visitor reads is what the checkout charges:
 * - pay buttons (data-najm-pay with data-name): data-price becomes the catalogue price; a hidden product's button is switched off;
 * - price texts marked data-najm-price="<product name>": their text becomes the catalogue price;
 * - the catalogue itself is added as JSON for the page's own scripts (najm.catalog).
 * Nothing changes when the catalogue is empty.
 */
export function applyCatalog(html: string, rows: CatRow[]): string {
  if (!rows.length) return html;
  const by = new Map(rows.map((r) => [r.key, r]));
  let out = html.replace(/<[a-z][^>]*\bdata-najm-pay\b[^>]*>/gi, (tag) => {
    if (/\bdata-items\s*=/i.test(tag)) return tag;
    const name = attrOf(tag, 'data-name'); const row = name ? by.get(normName(name).slice(0, 160)) : undefined;
    if (!row) return tag;
    if (!row.active) return /\bdata-najm-off\b/i.test(tag) ? tag : tag.replace(/\s*\/?>$/, (e) => ' data-najm-off="1" disabled' + e);
    const p = catalogPrice(row, attrOf(tag, 'data-variant') || undefined);
    if (p == null) return tag;
    return /\bdata-price\s*=/i.test(tag) ? tag.replace(/\bdata-price\s*=\s*("[^"]*"|'[^']*')/i, `data-price="${p}"`) : tag.replace(/\s*\/?>$/, (e) => ` data-price="${p}"` + e);
  });
  out = out.replace(/(<[a-z][^>]*\bdata-najm-price\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>)([^<]*)(?=<)/gi, (m, open: string, a: string | undefined, b: string | undefined) => {
    const row = by.get(normName(unent(a ?? b ?? '')).slice(0, 160));
    return row && row.active && row.price != null ? open + fmt(row.price) : m;
  });
  // product lists the page keeps in its own scripts ({name: "…", price: 120}, also the najm-prices list): the price a
  // card or a cart shows comes from there, so it follows the catalogue too and never differs from what the checkout charges
  out = out.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, (sc) => {
    if (/\bid\s*=\s*["']najm-(?:catalog|schema)["']/i.test(sc.slice(0, 200)) || /\bsrc\s*=/i.test(sc.slice(0, sc.indexOf('>') + 1))) return sc;
    return sc.replace(/(["']?(?:name|title)["']?\s*:\s*(["'`])((?:(?!\2)[^\\\n]){1,160})\2[^{}]{0,300}?["']?(?:price|amount)["']?\s*:\s*["']?)([0-9٠-٩][0-9٠-٩.]*)/g, (m, head: string, _q: string, name: string) => {
      const row = by.get(normName(name).slice(0, 160));
      return row && row.active && row.price != null ? head + String(row.price) : m;
    });
  });
  const json = JSON.stringify(rows.filter((r) => r.active)).replace(/</g, '\\u003c');
  const block = `<style>[data-najm-off]{display:none!important}</style><script type="application/json" id="najm-catalog">${json}</script>`;
  return /<\/body>/i.test(out) ? out.replace(/<\/body>/i, block + '</body>') : out + block;
}

const HEAD: Record<string, keyof ProductInput> = {
  name: 'name', 'الاسم': 'name', 'المنتج': 'name', 'اسم المنتج': 'name', product: 'name', title: 'name',
  price: 'price', 'السعر': 'price', sku: 'sku', 'الرمز': 'sku', 'الكود': 'sku',
  category: 'category', 'التصنيف': 'category', 'القسم': 'category', image: 'image', 'الصورة': 'image',
  images: 'images', 'الصور': 'images', 'صور إضافية': 'images', collections: 'collections', 'المجموعات': 'collections', 'المجموعة': 'collections', collection: 'collections',
  options: 'options', 'الخيارات': 'options', compare_at: 'compare_at', 'السعر قبل الخصم': 'compare_at', cost: 'cost', 'التكلفة': 'cost', 'تكلفة': 'cost', 'سعر الشراء': 'cost',
};
function csvRows(text: string): string[][] {
  const t = text.replace(/^\uFEFF/, ''); const sep = (t.split(/\r?\n/)[0] || '').split(';').length > (t.split(/\r?\n/)[0] || '').split(',').length ? ';' : ',';
  const rows: string[][] = []; let row: string[] = [], cell = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; continue; }
    if (c === '"') q = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.some((x) => x.trim())) rows.push(row); row = []; }
    else cell += c;
  }
  row.push(cell); if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}
type Sheet = { products: { key: string; product: ProductInput }[]; bad: number[]; error?: 'HEADER' | 'EMPTY'; has?: { images: boolean; collections: boolean }; from?: 'shopify' | 'woocommerce' };
const httpsOnly = (l: string[]) => Array.from(new Set(l.map((x) => x.trim()).filter((x) => /^https:\/\/\S+$/i.test(x) && x.length <= 500)));
/** One product made from an export's rows: the first variant's price is the product's price, and every variant
 *  becomes an option ("أحمر / M") that carries its own price only when it differs. */
function exported(name: string, v: { label: string; price: number; cmp: number; sku: string; cost: string }[], o: { images: string[]; category: string; collections: string[]; active: boolean }) {
  const priced = v.filter((x) => x.price > 0);
  if (!priced.length) return cleanProduct({ name, price: 0 });
  const base = priced[0];
  const named = priced.filter((x) => x.label);
  const imgs = httpsOnly(o.images);
  return cleanProduct({
    name, price: base.price, compare_at: base.cmp > base.price ? base.cmp : null, sku: priced.length === 1 ? base.sku : null,
    cost: base.cost, image: imgs[0] || '', images: imgs.slice(0, 8), category: o.category, collections: o.collections, active: o.active,
    options: named.length > 1 || (named.length === 1 && priced.length === 1) ? named.map((x) => (x.price !== base.price ? { label: x.label, price: x.price } : { label: x.label })) : [],
  });
}
/** Shopify's product export: one row per variant (and per extra photo), grouped by Handle. */
function fromShopify(rows: string[][]): Sheet {
  const h = rows[0].map((x) => normName(x)); const at = (r: string[], n: string) => { const i = h.indexOf(n); return i < 0 ? '' : (r[i] ?? '').trim(); };
  const by = new Map<string, { line: number; name: string; type: string; cat: string; tags: string; status: string; published: string; images: string[]; v: { label: string; price: number; cmp: number; sku: string; cost: string }[] }>();
  const bad: number[] = [];
  rows.slice(1, 3001).forEach((r, n) => {
    const handle = at(r, 'handle');
    if (!handle) { bad.push(n + 2); return; }
    let g = by.get(handle);
    if (!g) { g = { line: n + 2, name: '', type: '', cat: '', tags: '', status: '', published: '', images: [], v: [] }; by.set(handle, g); }
    g.name ||= at(r, 'title'); g.type ||= at(r, 'type'); g.cat ||= at(r, 'product category'); g.tags ||= at(r, 'tags'); g.status ||= at(r, 'status'); g.published ||= at(r, 'published');
    for (const k of ['image src', 'variant image']) { const u = at(r, k); if (u && !g.images.includes(u)) g.images.push(u); }
    const price = toNum(at(r, 'variant price'));
    if (price > 0) {
      const label = ['option1 value', 'option2 value', 'option3 value'].map((k) => at(r, k)).filter((x) => x && normName(x) !== 'default title').join(' / ');
      g.v.push({ label, price, cmp: toNum(at(r, 'variant compare at price')), sku: at(r, 'variant sku'), cost: at(r, 'cost per item') });
    }
  });
  const out = new Map<string, { key: string; product: ProductInput }>();
  for (const g of by.values()) {
    const status = normName(g.status);
    const c = exported(g.name, g.v, { images: g.images, category: g.type || g.cat.split('>').pop()?.trim() || '', collections: g.tags.split(','),
      active: status ? status === 'active' : normName(g.published) !== 'false' });
    if (c.ok) out.set(c.key, { key: c.key, product: c.product }); else bad.push(g.line);
  }
  return { products: Array.from(out.values()), bad: bad.sort((a, b) => a - b), has: { images: true, collections: h.includes('tags') }, from: 'shopify' };
}
/** WooCommerce's product export: simple and variable products, with their variations on rows of their own. */
function fromWoo(rows: string[][]): Sheet {
  const h = rows[0].map((x) => normName(x)); const at = (r: string[], n: string) => { const i = h.indexOf(n); return i < 0 ? '' : (r[i] ?? '').trim(); };
  const attrs = h.map((x, i) => (/^attribute \d+ value\(s\)$/.test(x) ? i : -1)).filter((i) => i >= 0);
  type P = { line: number; id: string; sku: string; name: string; regular: number; sale: number; cost: string; cat: string; tags: string; images: string[]; active: boolean; v: { label: string; price: number; cmp: number; sku: string; cost: string }[] };
  const list: P[] = []; const byRef = new Map<string, P>(); const bad: number[] = [];
  const kids: { line: number; parent: string; label: string; price: number; cmp: number; sku: string }[] = [];
  rows.slice(1, 3001).forEach((r, n) => {
    const type = normName(at(r, 'type'));
    const regular = toNum(at(r, 'regular price')), sale = toNum(at(r, 'sale price'));
    if (type.includes('variation')) {
      const label = attrs.map((i) => (r[i] ?? '').trim()).filter(Boolean).join(' / ');
      kids.push({ line: n + 2, parent: at(r, 'parent'), label, price: sale > 0 ? sale : regular, cmp: sale > 0 ? regular : 0, sku: at(r, 'sku') });
      return;
    }
    const p: P = { line: n + 2, id: at(r, 'id'), sku: at(r, 'sku'), name: at(r, 'name'), regular, sale, cost: '', cat: at(r, 'categories').split(',')[0]?.split('>').pop()?.trim() || '', tags: at(r, 'tags'),
      images: at(r, 'images').split(','), active: at(r, 'published') !== '0' && at(r, 'published') !== '-1', v: [] };
    list.push(p);
    if (p.id) byRef.set('id:' + p.id, p);
    if (p.sku) byRef.set(normName(p.sku), p);
  });
  for (const k of kids) {
    const ref = k.parent.toLowerCase().startsWith('id:') ? 'id:' + k.parent.slice(3).trim() : normName(k.parent);
    const p = byRef.get(ref);
    if (p && k.price > 0) p.v.push({ label: k.label, price: k.price, cmp: k.cmp, sku: k.sku, cost: '' }); else bad.push(k.line);
  }
  const out = new Map<string, { key: string; product: ProductInput }>();
  for (const p of list) {
    const v = p.v.length ? p.v : [{ label: '', price: p.sale > 0 ? p.sale : p.regular, cmp: p.sale > 0 ? p.regular : 0, sku: p.sku, cost: '' }];
    const c = exported(p.name, v, { images: p.images, category: p.cat, collections: p.tags.split(','), active: p.active });
    if (c.ok) out.set(c.key, { key: c.key, product: c.product }); else bad.push(p.line);
  }
  return { products: Array.from(out.values()), bad: bad.sort((a, b) => a - b), has: { images: h.includes('images'), collections: h.includes('tags') }, from: 'woocommerce' };
}

/** A product sheet saved as CSV: a header row (name, price, sku, category, image, options; Arabic headers work too),
 *  then one product per row. Options are written "M | L | XL=270". Rows that cannot be read are reported by number.
 *  A product export from Shopify or WooCommerce is read as it comes, variants and photos included. */
export function parseProductsCsv(text: string): Sheet {
  const rows = csvRows(String(text || '').slice(0, 2000000));
  if (rows.length < 2) return { products: [], bad: [], error: 'EMPTY' };
  const head = rows[0].map((x) => normName(x));
  if (head.includes('handle') && head.includes('variant price')) return fromShopify(rows);
  if (head.includes('regular price') && head.includes('type') && head.includes('name')) return fromWoo(rows);
  const cols = rows[0].map((h) => HEAD[normName(h)]);
  if (!cols.includes('name') || !cols.includes('price')) return { products: [], bad: [], error: 'HEADER' };
  const out = new Map<string, { key: string; product: ProductInput }>(); const bad: number[] = [];
  rows.slice(1, 501).forEach((r, n) => {
    const o: Record<string, unknown> = {};
    cols.forEach((k, i) => { if (k) o[k] = (r[i] ?? '').trim(); });
    if (typeof o.images === 'string') o.images = o.images.split('|');
    if (typeof o.collections === 'string') o.collections = o.collections.split('|');
    if (typeof o.options === 'string') o.options = o.options.split('|').map((x) => x.trim()).filter(Boolean).map((x) => { const m = x.match(/^(.*?)\s*=\s*([0-9٠-٩.]+)$/); return m ? { label: m[1], price: toNum(m[2]) } : { label: x }; });
    o.price = toNum(o.price); if (o.compare_at) o.compare_at = toNum(o.compare_at); if (o.cost != null && o.cost !== '') o.cost = toNum(o.cost);
    const c = cleanProduct(o);
    if (c.ok) out.set(c.key, { key: c.key, product: c.product }); else bad.push(n + 2);
  });
  // a sheet without photo or collection columns leaves the products' saved photos and collections as they are
  return { products: Array.from(out.values()), bad, has: { images: cols.includes('images'), collections: cols.includes('collections') } };
}
const toNum = (v: unknown) => Number(String(v ?? '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[^0-9.]/g, ''));

/** A two-language page often lists every product twice, once per language, at the same price. Those are one
 *  product, not two. When the names split into an Arabic half and a non-Arabic half of equal size whose prices
 *  match one for one, only the half in the page's own language is kept; in every other case the list is untouched. */
export function dropTranslations<T extends { name: string; price: number }>(list: T[], pageLang = 'ar'): T[] {
  const isAr = (s: string) => /[\u0600-\u06FF]/.test(s);
  const ar = list.filter((p) => isAr(p.name)), other = list.filter((p) => !isAr(p.name));
  if (!ar.length || ar.length !== other.length) return list;
  const prices = (a: T[]) => a.map((p) => Number(p.price)).sort((x, y) => x - y).join(',');
  if (prices(ar) !== prices(other)) return list;
  return /^ar/i.test(pageLang) ? ar : other;
}
export function pageLang(html: string): string { return (String(html || '').match(/<html\b[^>]*\blang\s*=\s*["']?([a-zA-Z-]{2,8})/i)?.[1] || 'ar').toLowerCase(); }
