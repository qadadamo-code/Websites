// Sample rows for a data table, built from its fields so they pass the table's own checks. Each row carries
// "_sample": "1" so the owner can find and delete every sample row in one step once real data comes in.

export type SampleField = { key: string; type: string; required?: boolean; unique?: boolean; options?: string[]; ref?: string };

const AR_NAMES = ['أحمد علي', 'سارة محمود', 'محمد حسن', 'نور خالد', 'يوسف إبراهيم', 'ليلى سمير', 'عمر فؤاد', 'هدى ناصر', 'كريم عادل', 'منى رشاد'];
const pad = (n: number) => String(n).padStart(2, '0');

/** n sample rows (at most 20). Reference fields are filled from the ids given for their table, or left empty. */
export function sampleRows(fields: SampleField[], n: number, refIds: Record<string, string[]> = {}, seed = Date.now()): Record<string, string>[] {
  const count = Math.max(1, Math.min(20, Math.floor(n)));
  const out: Record<string, string>[] = [];
  for (let i = 0; i < count; i++) {
    const tag = `${(seed % 100000).toString(36)}${i + 1}`;
    const row: Record<string, string> = { _sample: '1' };
    for (const f of fields) {
      if (!f || !f.key || f.key.startsWith('_')) continue;
      const k = f.key.toLowerCase();
      let v = '';
      switch (f.type) {
        case 'number': v = String(/price|سعر|total|amount|مبلغ/.test(k) ? (i + 1) * 50 : i + 1); break;
        case 'date': { const d = new Date(Date.now() + i * 86400000); v = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; break; }
        case 'bool': v = i % 2 === 0 ? 'true' : 'false'; break;
        case 'email': v = `sample${tag}@example.com`; break;
        case 'phone': v = `0100000${String(1000 + i).slice(-4)}`; break;
        case 'url': v = `https://example.com/sample-${tag}`; break;
        case 'select': v = f.options && f.options.length ? f.options[i % f.options.length] : ''; break;
        case 'ref': { const ids = refIds[f.ref || ''] || []; v = ids.length ? ids[i % ids.length] : ''; break; }
        default: v = /name|اسم/.test(k) ? AR_NAMES[i % AR_NAMES.length] : `مثال ${i + 1}`;
      }
      if (v && f.unique && f.type !== 'select' && f.type !== 'ref' && f.type !== 'bool' && f.type !== 'email' && f.type !== 'url' && f.type !== 'phone') v = `${v} ${tag}`;
      if (v) row[f.key] = v;
    }
    out.push(row);
  }
  return out;
}

export const isSample = (d: Record<string, unknown> | null | undefined) => !!d && (d._sample === '1' || d._sample === true);
