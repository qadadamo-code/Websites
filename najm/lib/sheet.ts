// Reads a customer's table (CSV, TSV or Excel .xlsx) in the browser so they can review it before Najm uses it.
// No dependency: .xlsx is a zip of XML files, opened with the browser's own DecompressionStream and DOMParser.
export type Table = { cols: string[]; rows: string[][]; total: number; cut: boolean };
export const MAX_ROWS = 300, MAX_COLS = 20, MAX_CELL = 200, MAX_BYTES = 5 * 1024 * 1024;

const clean = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_CELL);

export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, '');
  const head = src.slice(0, 2000).split(/\r?\n/)[0] || '';
  const sep = [',', ';', '\t'].map((s) => [s, head.split(s).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = []; let row: string[] = []; let cell = ''; let q = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) { if (c === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; continue; }
    if (c === '"' && cell === '') q = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && src[i + 1] === '\n') i++; row.push(cell); cell = ''; rows.push(row); row = []; if (rows.length > MAX_ROWS + 50) break; }
    else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const ds = new DecompressionStream('deflate-raw');
  const out = new Response(new Blob([data as BlobPart]).stream().pipeThrough(ds));
  return new Uint8Array(await out.arrayBuffer());
}

/** Files inside a zip, by name. Reads the central directory, so sizes are always known. */
async function unzip(buf: ArrayBuffer, want: (name: string) => boolean): Promise<Record<string, string>> {
  const b = new Uint8Array(buf); const v = new DataView(buf); const out: Record<string, string> = {};
  let e = b.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('ZIP');
  const n = v.getUint16(e + 10, true); let p = v.getUint32(e + 16, true); const dec = new TextDecoder();
  for (let i = 0; i < n && p + 46 <= b.length; i++) {
    if (v.getUint32(p, true) !== 0x02014b50) break;
    const method = v.getUint16(p + 10, true), csize = v.getUint32(p + 20, true), usize = v.getUint32(p + 24, true);
    const nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true);
    const name = dec.decode(b.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl;
    if (!want(name) || usize > 30 * 1024 * 1024) continue;
    const start = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true);
    const raw = b.subarray(start, start + csize);
    out[name] = dec.decode(method === 0 ? raw : method === 8 ? await inflate(raw) : new Uint8Array());
  }
  return out;
}

const colIndex = (ref: string) => { let n = 0; for (const ch of ref.replace(/\d+/g, '')) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; };

export async function parseXlsx(buf: ArrayBuffer): Promise<string[][]> {
  const files = await unzip(buf, (n) => n === 'xl/sharedStrings.xml' || n === 'xl/workbook.xml' || /^xl\/worksheets\/sheet\d+\.xml$/.test(n));
  const xml = (s: string) => new DOMParser().parseFromString(s, 'application/xml');
  const shared = files['xl/sharedStrings.xml'] ? Array.from(xml(files['xl/sharedStrings.xml']).getElementsByTagName('si')).map((si) => Array.from(si.getElementsByTagName('t')).map((t) => t.textContent || '').join('')) : [];
  const sheet = Object.keys(files).filter((n) => n.startsWith('xl/worksheets/')).sort((a, b) => (parseInt(a.replace(/\D/g, '')) || 0) - (parseInt(b.replace(/\D/g, '')) || 0))[0];
  if (!sheet) throw new Error('SHEET');
  const rows: string[][] = [];
  for (const r of Array.from(xml(files[sheet]).getElementsByTagName('row'))) {
    const row: string[] = [];
    for (const c of Array.from(r.getElementsByTagName('c'))) {
      const i = colIndex(c.getAttribute('r') || ''); if (i < 0 || i >= MAX_COLS) continue;
      const t = c.getAttribute('t'); const val = c.getElementsByTagName('v')[0]?.textContent || '';
      row[i] = t === 's' ? shared[Number(val)] || '' : t === 'inlineStr' ? Array.from(c.getElementsByTagName('t')).map((x) => x.textContent || '').join('') : t === 'b' ? (val === '1' ? 'TRUE' : 'FALSE') : val;
    }
    rows.push(Array.from(row, (x) => x ?? ''));
    if (rows.length > MAX_ROWS + 50) break;
  }
  return rows;
}

/** First non-empty row is the header. Empty rows and columns are dropped, sizes are capped. */
export function shape(raw: string[][]): Table {
  const rows = raw.map((r) => r.slice(0, MAX_COLS).map(clean)).filter((r) => r.some((c) => c !== ''));
  if (rows.length < 2) throw new Error('EMPTY');
  const width = Math.max(...rows.map((r) => r.length));
  const keep = Array.from({ length: width }, (_, i) => i).filter((i) => rows.some((r) => (r[i] || '') !== ''));
  const norm = rows.map((r) => keep.map((i) => r[i] || ''));
  const body = norm.slice(1);
  return { cols: norm[0].map((c, i) => c || `عمود ${i + 1}`), rows: body.slice(0, MAX_ROWS), total: body.length, cut: body.length > MAX_ROWS };
}

export async function readTable(f: File): Promise<Table> {
  if (f.size > MAX_BYTES) throw new Error('SIZE');
  if (/\.xlsx$/i.test(f.name)) return shape(await parseXlsx(await f.arrayBuffer()));
  if (/\.(csv|tsv|txt)$/i.test(f.name)) return shape(parseCsv(await f.text()));
  throw new Error('TYPE');
}

/** The reviewed table as CSV text, capped so Najm reads all of it. */
export function toCsv(t: Table, maxChars = 50000): string {
  const q = (s: string) => (/[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s);
  let out = t.cols.map(q).join(',');
  for (const r of t.rows) { const line = '\n' + r.map(q).join(','); if (out.length + line.length > maxChars) break; out += line; }
  return out;
}
