import type { CatRow } from '@/lib/catalog';

// Product feed of a published store (RSS 2.0 with the g: namespace). Google Merchant Center and Meta Commerce
// Manager (Facebook and Instagram shops) both read this format from a link, so the owner pastes one address
// and the store's products appear there with the catalogue's prices, photos and stock.

const x = (s: unknown) => String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
  .replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c] as string));
const money = (n: number, cur: string) => `${(Math.round(n * 100) / 100).toFixed(2)} ${cur}`;
/** A stable id for a product: its SKU when it has one, otherwise a short hash of its catalogue key. */
export function feedId(row: Pick<CatRow, 'key' | 'sku'>): string {
  if (row.sku && /^[\w.-]{1,50}$/.test(row.sku)) return row.sku;
  let h = 2166136261;
  for (const ch of row.key) { h ^= ch.codePointAt(0)!; h = Math.imul(h, 16777619) >>> 0; }
  return 'najm-' + h.toString(36);
}

export type FeedInput = { rows: CatRow[]; currency: string; store: string; link: string; stock?: Record<string, number | null> };

/** The feed XML. Hidden products are left out; a tracked product with no stock is marked out of stock. */
export function buildFeed({ rows, currency, store, link, stock = {} }: FeedInput): { xml: string; count: number; noPhoto: number } {
  const items: string[] = []; let noPhoto = 0;
  for (const r of rows) {
    if (!r.active || r.price == null || !r.name) continue;
    const photos = [...(r.image ? [r.image] : []), ...(r.images || [])].filter((u, i, a) => /^https:\/\//i.test(u) && a.indexOf(u) === i);
    if (!photos.length) noPhoto++;
    const left = stock[r.key];
    const sale = r.compare_at != null && r.compare_at > r.price;
    const parts = [
      `<g:id>${x(feedId(r))}</g:id>`, `<title>${x(r.name)}</title>`,
      `<description>${x([r.name, r.category, (r.options || []).map((o) => o.label).join('، ')].filter(Boolean).join(' · '))}</description>`,
      `<link>${x(link)}</link>`,
      photos[0] ? `<g:image_link>${x(photos[0])}</g:image_link>` : '',
      ...photos.slice(1, 11).map((u) => `<g:additional_image_link>${x(u)}</g:additional_image_link>`),
      `<g:availability>${left != null && left <= 0 ? 'out_of_stock' : 'in_stock'}</g:availability>`,
      `<g:price>${x(money(sale ? r.compare_at! : r.price, currency))}</g:price>`,
      sale ? `<g:sale_price>${x(money(r.price, currency))}</g:sale_price>` : '',
      `<g:condition>new</g:condition>`, `<g:brand>${x(store)}</g:brand>`,
      r.sku ? `<g:mpn>${x(r.sku)}</g:mpn>` : `<g:identifier_exists>no</g:identifier_exists>`,
      r.category ? `<g:product_type>${x(r.category)}</g:product_type>` : '',
      ...(r.collections || []).slice(0, 5).map((c, i) => `<g:custom_label_${i}>${x(c)}</g:custom_label_${i}>`),
    ].filter(Boolean);
    items.push(`<item>${parts.join('')}</item>`);
  }
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title>${x(store)}</title><link>${x(link)}</link><description>${x(store)}</description>${items.join('')}</channel></rss>`;
  return { xml, count: items.length, noPhoto };
}
