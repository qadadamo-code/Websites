// Reads a customer's table (CSV, TSV or Excel .xlsx) in the browser so they can review it before Najm uses it.
// No dependency: .xlsx is a zip of XML files, opened with the browser's own DecompressionStream and DOMParser.
export type Table = { cols: string[]; rows: string[][]; total: number; cut: boolean };
export const MAX_ROWS = 300, MAX_COLS = 20, MAX_CELL = 200, MAX_BYTES = 5 * 1024 * 1024;

const clean = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_CELL);

export function parseCsv(text: string, maxRows = MAX_ROWS + 50): string[][] {
  const src = text.replace(/^﻿/, '');
  const head = src.slice(0, 2000).split(/\r?\n/)[0] || '';
  const sep = [',', ';', '\t'].map((s) => [s, head.split(s).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = []; let row: string[] = []; let cell = ''; let q = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) { if (c === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; continue; }
    if (c === '"' && cell === '') q = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && src[i + 1] === '\n') i++; row.push(cell); cell = ''; rows.push(row); row = []; if (rows.length > maxRows) break; }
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

const DATE_FMT_IDS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 30, 36, 45, 46, 47, 50, 57]);
/** Excel keeps a date as a day number (days since 1899-12-30); its cell style says it is a date. */
function excelDate(serial: number, withTime: boolean): string {
  const ms = Math.round((serial - 25569) * 86400000);
  const d = new Date(ms); if (isNaN(d.getTime())) return String(serial);
  const iso = d.toISOString();
  return withTime && serial % 1 ? iso.slice(0, 16).replace('T', ' ') : iso.slice(0, 10);
}

export type Sheet = { name: string; rows: string[][] };
/** Every sheet of an Excel file, with dates read as dates. Sizes are capped by maxRows and maxCols. */
export async function parseXlsxBook(buf: ArrayBuffer, opts: { maxRows?: number; maxCols?: number } = {}): Promise<Sheet[]> {
  const maxRows = opts.maxRows ?? MAX_ROWS + 50, maxCols = opts.maxCols ?? MAX_COLS;
  const files = await unzip(buf, (n) => n === 'xl/sharedStrings.xml' || n === 'xl/workbook.xml' || n === 'xl/styles.xml' || n === 'xl/_rels/workbook.xml.rels' || /^xl\/worksheets\/sheet\d+\.xml$/.test(n));
  const xml = (s: string) => new DOMParser().parseFromString(s, 'application/xml');
  const shared = files['xl/sharedStrings.xml'] ? Array.from(xml(files['xl/sharedStrings.xml']).getElementsByTagName('si')).map((si) => Array.from(si.getElementsByTagName('t')).map((t) => t.textContent || '').join('')) : [];
  // which cell styles are dates (built-in date formats, or custom formats with day/month/year letters)
  const dateStyle: boolean[] = [], timeStyle: boolean[] = [];
  if (files['xl/styles.xml']) {
    const st = xml(files['xl/styles.xml']);
    const custom: Record<number, string> = {};
    for (const f of Array.from(st.getElementsByTagName('numFmt'))) custom[Number(f.getAttribute('numFmtId'))] = f.getAttribute('formatCode') || '';
    const xfs = st.getElementsByTagName('cellXfs')[0];
    if (xfs) Array.from(xfs.getElementsByTagName('xf')).forEach((xf, i) => {
      const id = Number(xf.getAttribute('numFmtId') || 0), code = (custom[id] || '').replace(/"[^"]*"|\\.|\[[^\]]*\]/g, '');
      dateStyle[i] = DATE_FMT_IDS.has(id) || (!!code && /[dy]/i.test(code) && !/^[#0.,%]+$/.test(code));
      timeStyle[i] = dateStyle[i] && (/[h]/i.test(code) || id === 22);
    });
  }
  // sheet names in the order the workbook lists them
  const rels: Record<string, string> = {};
  if (files['xl/_rels/workbook.xml.rels']) for (const r of Array.from(xml(files['xl/_rels/workbook.xml.rels']).getElementsByTagName('Relationship'))) rels[r.getAttribute('Id') || ''] = 'xl/' + (r.getAttribute('Target') || '').replace(/^\/?xl\//, '').replace(/^\//, '');
  let order: { name: string; file: string }[] = [];
  if (files['xl/workbook.xml']) order = Array.from(xml(files['xl/workbook.xml']).getElementsByTagName('sheet')).map((sh, i) => ({ name: sh.getAttribute('name') || 'Sheet' + (i + 1), file: rels[sh.getAttribute('r:id') || sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || ''] || `xl/worksheets/sheet${i + 1}.xml` }));
  if (!order.length) order = Object.keys(files).filter((n) => n.startsWith('xl/worksheets/')).sort((a, b) => (parseInt(a.replace(/\D/g, '')) || 0) - (parseInt(b.replace(/\D/g, '')) || 0)).map((f, i) => ({ name: 'Sheet' + (i + 1), file: f }));
  const out: Sheet[] = [];
  for (const { name, file } of order) {
    if (!files[file]) continue;
    const rows: string[][] = [];
    for (const r of Array.from(xml(files[file]).getElementsByTagName('row'))) {
      const row: string[] = [];
      for (const c of Array.from(r.getElementsByTagName('c'))) {
        const i = colIndex(c.getAttribute('r') || ''); if (i < 0 || i >= maxCols) continue;
        const t = c.getAttribute('t'), si = Number(c.getAttribute('s') || -1); const val = c.getElementsByTagName('v')[0]?.textContent || '';
        row[i] = t === 's' ? shared[Number(val)] || '' : t === 'inlineStr' ? Array.from(c.getElementsByTagName('t')).map((x) => x.textContent || '').join('') : t === 'b' ? (val === '1' ? 'TRUE' : 'FALSE')
          : !t && val !== '' && dateStyle[si] && isFinite(Number(val)) ? excelDate(Number(val), !!timeStyle[si]) : val;
      }
      rows.push(Array.from(row, (x) => x ?? ''));
      if (rows.length > maxRows) break;
    }
    out.push({ name, rows });
  }
  if (!out.length) throw new Error('SHEET');
  return out;
}

/** The first sheet of an Excel file. */
export async function parseXlsx(buf: ArrayBuffer, opts: { maxRows?: number; maxCols?: number } = {}): Promise<string[][]> {
  return (await parseXlsxBook(buf, opts))[0].rows;
}

// ── A table from a file: guess each column's type, and turn the cells into values the database accepts ──
export type ColType = 'text' | 'number' | 'date' | 'bool' | 'email' | 'phone' | 'url' | 'select';
const AR_DIGITS = /[٠-٩۰-۹]/g;
const latin = (v: string) => v.replace(AR_DIGITS, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d) >= 0 ? '٠١٢٣٤٥٦٧٨٩'.indexOf(d) : '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
const BOOL_T = ['true', 'yes', 'y', '1', 'نعم', 'صح', '✓'], BOOL_F = ['false', 'no', 'n', '0', 'لا', 'خطأ', '✗'];
function asNumber(v: string): string | null {
  const x = latin(v).replace(/[,\s٬]/g, '').replace('٫', '.').replace(/^(EGP|SAR|AED|USD|\$|ج\.?م|ر\.?س|د\.?إ)|(EGP|SAR|AED|USD|\$|جنيه|ريال|درهم|ج\.?م|ر\.?س|د\.?إ)$/gi, '');
  return /^-?\d+(\.\d+)?$/.test(x) ? String(Number(x)) : null;
}
function asDate(v: string): string | null {
  const x = latin(v).trim();
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/.exec(x);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}${m[4] ? ` ${m[4].padStart(2, '0')}:${m[5]}` : ''}`;
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(x); // day/month/year, as written in Egypt and the Gulf
  if (m && Number(m[2]) <= 12 && Number(m[1]) <= 31) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return null;
}
const isEmail = (v: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.trim());
const isPhone = (v: string) => /^\+?[\d\s()-]{7,20}$/.test(latin(v).trim()) && latin(v).replace(/\D/g, '').length >= 7 && latin(v).replace(/\D/g, '').length <= 15;
const isUrl = (v: string) => /^https?:\/\/\S+$/i.test(v.trim());

/** The best type for a column, from its filled cells. A mostly-matching column stays text, so no row is lost. */
export function inferType(values: string[]): { type: ColType; options?: string[] } {
  const vals = values.map((v) => String(v ?? '').trim()).filter(Boolean);
  if (!vals.length) return { type: 'text' };
  const all = (f: (v: string) => boolean) => vals.every(f);
  if (all(isEmail)) return { type: 'email' };
  if (all(isUrl)) return { type: 'url' };
  if (all((v) => BOOL_T.includes(v.toLowerCase()) || BOOL_F.includes(v.toLowerCase())) && !all((v) => /^[01]$/.test(v))) return { type: 'bool' };
  if (all((v) => asDate(v) !== null)) return { type: 'date' };
  if (all((v) => /^\+|^0\d/.test(latin(v).trim()) && isPhone(v))) return { type: 'phone' };
  if (all((v) => asNumber(v) !== null)) return { type: 'number' };
  const distinct = Array.from(new Set(vals));
  if (vals.length >= 8 && distinct.length <= Math.min(12, Math.floor(vals.length / 3)) && distinct.every((d) => d.length <= 40)) return { type: 'select', options: distinct.slice(0, 40) };
  return { type: 'text' };
}

/** One cell turned into the stored value for its type; null leaves the cell empty, undefined keeps the text as it is. */
export function toValue(v: string, type: ColType): string | null {
  const x = String(v ?? '').trim();
  if (!x) return null;
  if (type === 'number') return asNumber(x) ?? x;
  if (type === 'date') return asDate(x) ?? x;
  if (type === 'bool') return BOOL_T.includes(x.toLowerCase()) ? 'true' : BOOL_F.includes(x.toLowerCase()) ? 'false' : x;
  if (type === 'phone') return latin(x).replace(/[^\d+]/g, '');
  if (type === 'email') return x.toLowerCase();
  return x;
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
