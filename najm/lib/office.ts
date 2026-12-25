// Reads the text of Word, Excel and PowerPoint files on the server, with no dependency:
// each is a zip of XML parts, opened with Node's zlib and read with simple, bounded patterns.
import { inflateRawSync } from 'node:zlib';

const MAX_ENTRY = 8 * 1024 * 1024;

/** The zip's entries whose names pass `want`, as text (stored and deflated entries only). */
export function unzipText(buf: Buffer, want: (name: string) => boolean): Record<string, string> {
  const out: Record<string, string> = {};
  // end of central directory, searched from the end
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) return out;
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let k = 0; k < count && p + 46 <= buf.length; k++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const method = buf.readUInt16LE(p + 10);
    const csize = buf.readUInt32LE(p + 20); const usize = buf.readUInt32LE(p + 24);
    const nlen = buf.readUInt16LE(p + 28); const xlen = buf.readUInt16LE(p + 30); const clen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nlen);
    p += 46 + nlen + xlen + clen;
    if (!want(name) || usize > MAX_ENTRY || local + 30 > buf.length) continue;
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = buf.subarray(start, start + csize);
    try { out[name] = method === 0 ? raw.toString('utf8') : method === 8 ? inflateRawSync(raw, { maxOutputLength: MAX_ENTRY }).toString('utf8') : ''; } catch { /* skip a broken entry */ }
  }
  return out;
}

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
export const unxml = (s: string) => s.replace(/&(#x?[0-9a-f]+|amp|lt|gt|quot|apos);/gi, (m, e: string) => e[0] === '#' ? String.fromCodePoint(parseInt(e.slice(e[1] === 'x' || e[1] === 'X' ? 2 : 1), e[1] === 'x' || e[1] === 'X' ? 16 : 10)) : ENT[e.toLowerCase()] ?? m);
const tidy = (s: string) => s.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

export function docxText(buf: Buffer, max = 60000): string {
  const x = unzipText(buf, (n) => n === 'word/document.xml')['word/document.xml'] || '';
  const t = x.replace(/<w:tab\/>/g, '\t').replace(/<w:br[^>]*\/>/g, '\n').replace(/<\/w:tc>/g, ' | ').replace(/<\/w:tr>/g, '\n').replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '');
  return tidy(unxml(t)).slice(0, max);
}

export function pptxText(buf: Buffer, max = 60000): string {
  const parts = unzipText(buf, (n) => /^ppt\/slides\/slide\d+\.xml$/.test(n));
  const names = Object.keys(parts).sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]));
  return names.map((n, i) => `Slide ${i + 1}: ` + unxml(parts[n].replace(/<\/a:p>/g, '\n').replace(/<[^>]+>/g, '')).replace(/\n+/g, ' / ').trim()).join('\n').slice(0, max);
}

const colIndex = (ref: string) => { let n = 0; for (const ch of ref.replace(/[0-9]/g, '')) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; };
/** Every sheet as tab-separated rows (at most `maxRows` rows and 40 columns per sheet). */
export function xlsxText(buf: Buffer, max = 60000, maxRows = 400): string {
  const z = unzipText(buf, (n) => n === 'xl/workbook.xml' || n === 'xl/_rels/workbook.xml.rels' || n === 'xl/sharedStrings.xml' || /^xl\/worksheets\/sheet\d+\.xml$/.test(n));
  const shared = [...(z['xl/sharedStrings.xml'] || '').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => unxml([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join('')));
  const rels = new Map([...(z['xl/_rels/workbook.xml.rels'] || '').matchAll(/<Relationship\b[^>]*>/g)].map((m) => [m[0].match(/Id="([^"]+)"/)?.[1] || '', (m[0].match(/Target="([^"]+)"/)?.[1] || '').replace(/^\/?xl\//, '')]));
  const sheets = [...(z['xl/workbook.xml'] || '').matchAll(/<sheet\b[^>]*>/g)].map((m) => ({ name: unxml(m[0].match(/name="([^"]*)"/)?.[1] || 'Sheet'), file: 'xl/' + (rels.get(m[0].match(/r:id="([^"]+)"/)?.[1] || '') || '') }));
  const out: string[] = [];
  for (const sh of sheets.length ? sheets : Object.keys(z).filter((n) => /worksheets\/sheet/.test(n)).map((f) => ({ name: f, file: f }))) {
    const x = z[sh.file]; if (!x) continue;
    const rows: string[] = [];
    for (const r of x.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
      if (rows.length >= maxRows) break;
      const cells: string[] = [];
      for (const c of r[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const at = c[1]; const body = c[2] || '';
        const i = colIndex(at.match(/r="([A-Z]+)\d+"/)?.[1] || 'A'); if (i < 0 || i >= 40) continue;
        const type = at.match(/t="([^"]+)"/)?.[1];
        const v = body.match(/<v>([\s\S]*?)<\/v>/)?.[1];
        const val = type === 's' ? shared[Number(v)] ?? '' : type === 'inlineStr' ? unxml([...body.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join('')) : unxml(v ?? '');
        while (cells.length < i) cells.push('');
        cells[i] = val.replace(/[\t\n]+/g, ' ').trim();
      }
      if (cells.some(Boolean)) rows.push(cells.join('\t'));
    }
    if (rows.length) out.push(`Sheet "${sh.name}":\n${rows.join('\n')}`);
  }
  return out.join('\n\n').slice(0, max);
}

/** Text of an Office file by its name or type, or null when it is not one of them. */
export function officeText(buf: Buffer, name: string, type = ''): string | null {
  if (/\.docx$/i.test(name) || type.includes('wordprocessingml')) return docxText(buf);
  if (/\.xlsx$/i.test(name) || type.includes('spreadsheetml')) return xlsxText(buf);
  if (/\.pptx$/i.test(name) || type.includes('presentationml')) return pptxText(buf);
  return null;
}
