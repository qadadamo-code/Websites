'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Database, Plus, Trash2, Download, Upload, Search, ArrowUpDown, Save, History, ShieldCheck, Table2, Link2, RotateCcw, Network, PenLine, AlertTriangle, FileSpreadsheet, X } from 'lucide-react';
import { DataMap } from './DataMap';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import { parseCsv, parseXlsxBook, inferType, toValue, type ColType, type Sheet } from '@/lib/sheet';
import { toXlsx, downloadBlob, type Cell } from '@/lib/xlsx';
import { csvCell } from '@/lib/csv';
import './hub.css';
import { sampleRows, isSample } from '@/lib/sampleRows';

// The project's data as tables: browse, search, sort, edit cells, add and delete rows (one or many),
// import from Excel/CSV, export CSV/JSON, define each table's fields (type, required, unique, options,
// links to other tables) which the database then enforces, see who changed what, and take or restore backups.
// The map shows every table and the links between them; a field change is checked against the existing rows before
// it is saved; several rows can be changed at once.

type Field = { key: string; label?: string; type: 'text' | 'number' | 'date' | 'bool' | 'email' | 'phone' | 'url' | 'select' | 'ref'; required?: boolean; unique?: boolean; options?: string[]; ref?: string; min?: number | null; max?: number | null };
type Coll = { name: string; count: number; updated?: string };
type Row = { id: number; data: Record<string, unknown>; created_at: string; scope: string | null };
type Log = { id: number; actor: string; op: string; collection: string; record_id: number | null; summary: string | null; at: string };
type Backup = { id: number; kind: string; rows: number; bytes: number; created_at: string };
const TYPES: [Field['type'], string, string][] = [['text', 'نص', 'Text'], ['number', 'رقم', 'Number'], ['date', 'تاريخ', 'Date'], ['bool', 'نعم/لا', 'Yes/No'], ['email', 'بريد', 'Email'], ['phone', 'هاتف', 'Phone'], ['url', 'رابط', 'Link'], ['select', 'اختيار من قائمة', 'Choice'], ['ref', 'ربط بجدول آخر', 'Link to table']];
const REASONS: Record<string, [string, string]> = {
  min: ['أقل من الحد الأدنى المسموح', 'is below the allowed minimum'], max: ['أكبر من الحد الأقصى المسموح', 'is above the allowed maximum'],
  required: ['حقل مطلوب ولم يُملأ', 'is required'], number: ['يجب أن يكون رقماً', 'must be a number'], date: ['يجب أن يكون تاريخاً مثل 2026-12-31', 'must be a date like 2026-12-31'],
  bool: ['يجب أن يكون نعم أو لا', 'must be yes or no'], email: ['بريد غير صحيح', 'is not a valid email'], phone: ['رقم هاتف غير صحيح', 'is not a valid phone'], url: ['يجب أن يبدأ بـ https://', 'must start with https://'],
  option: ['قيمة ليست من الخيارات المسموحة', 'is not one of the allowed choices'], ref: ['يشير إلى سجل غير موجود', 'points to a missing record'], unique: ['القيمة مكرّرة، وهذا الحقل لا يقبل التكرار', 'is a duplicate and must be unique'],
};
const IMPORT_ROWS = 5000, IMPORT_COLS = 60;
type NewCol = { head: string; key: string; type: ColType; options?: string[]; on: boolean };
type FromFile = { file: string; sheets: Sheet[]; pick: number; name: string; cols: NewCol[]; body: string[][] };
const slug = (v: string) => v.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);
/** Reads an Excel (every sheet) or CSV file in the browser, up to 5,000 rows and 60 columns. */
async function readBook(f: File): Promise<Sheet[]> {
  if (f.size > 5 * 1024 * 1024) throw new Error('SIZE');
  if (/\.xlsx$/i.test(f.name)) return parseXlsxBook(await f.arrayBuffer(), { maxRows: IMPORT_ROWS + 1, maxCols: IMPORT_COLS });
  if (/\.(csv|tsv|txt)$/i.test(f.name)) return [{ name: f.name.replace(/\.\w+$/, ''), rows: parseCsv(await f.text(), IMPORT_ROWS + 1) }];
  if (/\.json$/i.test(f.name)) return [{ name: f.name.replace(/\.\w+$/, ''), rows: jsonRows(await f.text()) }];
  throw new Error('TYPE');
}
/** A JSON file as rows: an array of objects (or {"rows": [...]}, or one object of arrays) becomes a header row and one row per object. */
function jsonRows(text: string): string[][] {
  let j: unknown;
  try { j = JSON.parse(text); } catch { throw new Error('TYPE'); }
  if (j && !Array.isArray(j) && typeof j === 'object') {
    const arr = Object.values(j as Record<string, unknown>).find((v) => Array.isArray(v) && v.length && typeof v[0] === 'object');
    j = arr || [j];
  }
  const list = (Array.isArray(j) ? j : []).filter((x): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)).slice(0, IMPORT_ROWS);
  if (!list.length) throw new Error('TYPE');
  const keys: string[] = [];
  for (const o of list) for (const k of Object.keys(o)) if (!keys.includes(k) && keys.length < IMPORT_COLS) keys.push(k);
  return [keys, ...list.map((o) => keys.map((k) => cell(o[k])))];
}
const cell = (v: unknown) => (v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v));
const csvEsc = (s: string) => csvCell(s);
// Minimum and maximum of a number field are enforced by the database from migration v102 on; the inputs show once it is applied.
const LIMITS_ON = process.env.NEXT_PUBLIC_NAJM_LIMITS === '1';

export function invalidText(msg: string, t: (a: string, b: string) => string) {
  const m = /NAJM_INVALID:([^:]+):(\w+)/.exec(msg || '');
  if (!m) return '';
  const r = REASONS[m[2]] || [m[2], m[2]];
  return t(`«${m[1]}»: ${r[0]}`, `"${m[1]}" ${r[1]}`);
}

export function DataBox({ projectId, member = false }: { projectId: string; member?: boolean }) {
  const { t, lang, day } = useUI();
  const [colls, setColls] = useState<Coll[] | null>(null);
  const [cur, setCur] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  const [fields, setFields] = useState<Field[]>([]);
  const [view, setView] = useState<'rows' | 'schema' | 'map' | 'log' | 'backups'>('rows');
  const [orig, setOrig] = useState<Field[]>([]);
  const [impact, setImpact] = useState<{ total: number; problems: { key: string; reason: string; count: number }[] } | null>(null);
  const [bulk, setBulk] = useState<{ k: string; v: string } | null>(null);
  const [qField, setQField] = useState('');
  // a change asked for from the map, applied once that table's fields have loaded
  const pending = useRef<{ table: string; apply: (f: Field[]) => Field[] } | null>(null);
  const [q, setQ] = useState(''); const [sort, setSort] = useState<{ k: string; dir: 1 | -1 } | null>(null);
  const [sel, setSel] = useState<number[]>([]);
  const [edit, setEdit] = useState<{ id: number; k: string; v: string } | null>(null);
  const [adding, setAdding] = useState<Record<string, string> | null>(null);
  const [newName, setNewName] = useState('');
  const [msg, setMsg] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [logs, setLogs] = useState<Log[]>([]); const [backups, setBackups] = useState<Backup[]>([]);
  const [ask, setAsk] = useState<{ id: number; what: 'data' | 'site' | 'all' } | null>(null);
  const [delAsk, setDelAsk] = useState(false);
  const [fromFile, setFromFile] = useState<FromFile | null>(null);
  const say = (m: string, e = '') => { setMsg(m); setErr(e); };

  const loadColls = useCallback(async () => {
    const { data, error } = await sb().rpc('najm_collections_stats', { p_project: projectId });
    if (error) { setColls([]); return; }
    const list = (data as Coll[]) || []; setColls(list);
    setCur((c) => c || list[0]?.name || '');
  }, [projectId]);
  // Links that point at a record that is no longer there (possible after restoring an older backup).
  const [orphans, setOrphans] = useState<{ collection: string; field: string; ref: string; count: number }[]>([]);
  const checkLinks = useCallback(async () => {
    const { data, error } = await sb().rpc('najm_data_orphans', { p_project: projectId });
    setOrphans(!error && Array.isArray(data) ? (data as typeof orphans) : []);
  }, [projectId]);
  useEffect(() => { checkLinks(); }, [checkLinks]);
  const loadRows = useCallback(async () => {
    if (!cur) { setRows([]); setFields([]); return; }
    const [{ data: r }, { data: c }] = await Promise.all([
      sb().from('najm_records').select('id,data,created_at,scope').eq('project_id', projectId).eq('collection', cur).order('id', { ascending: false }).limit(2000),
      sb().from('najm_collections').select('fields').eq('project_id', projectId).eq('name', cur).maybeSingle(),
    ]);
    const fl = ((c?.fields as Field[]) || []).filter((f) => f && f.key);
    const p = pending.current; if (p && p.table === cur) pending.current = null;
    setRows((r as Row[]) || []); setFields(p && p.table === cur ? p.apply(fl) : fl); setOrig(fl); setImpact(null); setSel([]); setBulk(null);
  }, [projectId, cur]);
  useEffect(() => { loadColls(); }, [loadColls]);
  useEffect(() => { loadRows(); }, [loadRows]);
  useEffect(() => {
    if (view === 'log') sb().from('najm_db_log').select('*').eq('project_id', projectId).order('id', { ascending: false }).limit(150).then(({ data }) => setLogs((data as Log[]) || []));
    if (view === 'backups') sb().from('najm_backups').select('id,kind,rows,bytes,created_at').eq('project_id', projectId).order('id', { ascending: false }).then(({ data }) => setBackups((data as Backup[]) || []));
  }, [view, projectId]);

  const cols = useMemo(() => {
    const keys = fields.map((f) => f.key);
    for (const r of rows.slice(0, 300)) for (const k of Object.keys(r.data || {})) if (!k.startsWith('_') && !keys.includes(k) && keys.length < 14) keys.push(k);
    return keys;
  }, [rows, fields]);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    let out = s ? rows.filter((r) => (qField ? cell(r.data[qField]) : JSON.stringify(r.data)).toLowerCase().includes(s)) : rows;
    if (sort) out = [...out].sort((a, b) => { const x = cell(a.data[sort.k]), y = cell(b.data[sort.k]); const nx = Number(x), ny = Number(y); return (x !== '' && y !== '' && !isNaN(nx) && !isNaN(ny) ? nx - ny : x.localeCompare(y, 'ar')) * sort.dir; });
    return out;
  }, [rows, q, sort, qField]);

  async function saveCell() {
    if (!edit) return;
    const r = rows.find((x) => x.id === edit.id); if (!r) return;
    const data = { ...r.data, [edit.k]: edit.v };
    const { error } = await sb().from('najm_records').update({ data, updated_at: new Date().toISOString() }).eq('id', edit.id);
    // a refused edit closes the box, so the old value is what stays on screen
    if (error) { setEdit(null); say('', t('لم يُحفظ التعديل وبقيت القيمة السابقة. ', 'The edit was not saved and the old value stays. ') + (invalidText(error.message, t) || '')); return; }
    setRows((x) => x.map((y) => (y.id === edit.id ? { ...y, data } : y))); setEdit(null); say(t('حُفظ.', 'Saved.'));
  }
  async function addRow() {
    if (!adding || !cur) return;
    const data = Object.fromEntries(Object.entries(adding).filter(([, v]) => v.trim() !== ''));
    const { error } = await sb().from('najm_records').insert({ project_id: projectId, collection: cur, data });
    if (error) { say('', invalidText(error.message, t) || t('تعذّرت الإضافة.', 'Could not add.')); return; }
    setAdding(null); say(t('أُضيف السجل.', 'Row added.')); loadRows(); loadColls();
  }
  const samples = useMemo(() => rows.filter((r) => isSample(r.data)).length, [rows]);
  async function addSamples() {
    if (!cur || member) return;
    setBusy(true); say('');
    const refIds: Record<string, string[]> = {};
    for (const f of fields) if (f.type === 'ref' && f.ref && !refIds[f.ref]) {
      const { data } = await sb().from('najm_records').select('id').eq('project_id', projectId).eq('collection', f.ref).order('id').limit(20);
      refIds[f.ref] = ((data as { id: number }[]) || []).map((x) => String(x.id));
    }
    const list = sampleRows(fields.length ? fields : cols.map((k) => ({ key: k, type: 'text' })), 5, refIds);
    let ok = 0; let firstErr = '';
    for (const data of list) {
      const { error } = await sb().from('najm_records').insert({ project_id: projectId, collection: cur, data });
      if (error) { if (!firstErr) firstErr = invalidText(error.message, t) || error.message.slice(0, 80); } else ok++;
    }
    setBusy(false);
    if (ok) say(t(`أُضيف ${ok} صفاً تجريبياً. تحذفها كلها بزر واحد متى أضفت بياناتك الحقيقية.`, `Added ${ok} sample rows. Delete them all with one button once your real data is in.`), ok < list.length ? firstErr : '');
    else say('', firstErr || t('تعذّرت إضافة الصفوف التجريبية.', 'Could not add sample rows.'));
    loadRows(); loadColls();
  }
  async function removeSamples() {
    if (!cur || member) return;
    if (!window.confirm(t(`حذف ${samples} صفاً تجريبياً من هذا الجدول؟ بياناتك الحقيقية لا تتأثر.`, `Delete ${samples} sample rows from this table? Your real data is not affected.`))) return;
    setBusy(true);
    const { error } = await sb().from('najm_records').delete().eq('project_id', projectId).eq('collection', cur).eq('data->>_sample', '1');
    setBusy(false);
    if (error) return say('', t('تعذّر حذف الصفوف التجريبية.', 'Could not delete the sample rows.'));
    say(t('حُذفت الصفوف التجريبية.', 'Sample rows deleted.')); loadRows(); loadColls();
  }
  async function removeSel() {
    if (!sel.length) return;
    if (!delAsk) { setDelAsk(true); return; }
    setDelAsk(false); setBusy(true);
    const { error } = await sb().from('najm_records').delete().in('id', sel).eq('project_id', projectId);
    setBusy(false);
    if (error) { say('', t('تعذّر الحذف.', 'Could not delete.')); return; }
    say(t(`حُذف ${sel.length} سجل. تستطيع استرجاعها من النسخ الاحتياطية.`, `${sel.length} row(s) deleted. You can get them back from a backup.`)); loadRows(); loadColls();
  }
  // Creating a table answers right beside the box: a clear success, or the exact reason it did not happen.
  const [mk, setMk] = useState<{ busy?: boolean; ok?: string; err?: string }>({});
  const newBox = useRef<HTMLInputElement>(null);
  async function createTable(given?: string) {
    // what is really in the box wins: a value typed by an extension or a tool does not always reach the state
    const raw = (given ?? newBox.current?.value ?? newName).trim();
    if (mk.busy) return;
    if (!raw) { setMk({ err: t('اكتب اسم الجدول أولاً، بأحرف إنجليزية مثل products.', 'Type the table name first, in latin letters, e.g. products.') }); newBox.current?.focus(); return; }
    const name = raw.toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);
    if (!name) { setMk({ err: t('الاسم يُكتب بأحرف إنجليزية صغيرة وأرقام وشرطة سفلية فقط، مثل products أو stock_moves.', 'Use lowercase latin letters, digits and underscores only, e.g. products or stock_moves.') }); return; }
    if ((colls || []).some((c) => c.name === name)) { setMk({ err: t(`الجدول ${name} موجود. فتحته لك.`, `The table ${name} already exists. It is open now.`) }); setCur(name); setView('rows'); return; }
    setMk({ busy: true }); say('');
    let failed = '';
    try {
      const { data, error } = await sb().from('najm_collections').upsert({ project_id: projectId, name, fields: [] }).select('name');
      if (error) failed = /row-level security|permission|42501/i.test(error.message + ' ' + (error.code || '')) ? t('صلاحيتك في هذا المشروع لا تسمح بإنشاء جداول.', 'Your role in this project cannot create tables.') : t('تعذّر إنشاء الجدول: ', 'Could not create the table: ') + error.message;
      else if (!data || !data.length) failed = t('لم يُحفظ الجدول. صلاحيتك في هذا المشروع لا تسمح بإنشاء جداول.', 'The table was not saved. Your role in this project cannot create tables.');
    } catch { failed = t('تعذّر الاتصال. تأكد من الإنترنت وحاول مرة أخرى.', 'Connection failed. Check your internet and try again.'); }
    if (failed) { setMk({ err: failed }); if (given) say('', failed); return; }
    setNewName(''); if (newBox.current) newBox.current.value = '';
    setMk({ ok: t(`أُنشئ الجدول ${name}. أضف حقوله الآن.`, `Table ${name} created. Add its fields now.`) });
    await loadColls(); setCur(name); setView('schema');
  }
  const cleanFields = () => fields.map((f) => ({ ...f, key: f.key.trim().slice(0, 40), options: f.type === 'select' ? (f.options || []).map((o) => o.trim()).filter(Boolean).slice(0, 40) : undefined, ref: f.type === 'ref' ? f.ref : undefined, min: f.type === 'number' && f.min != null && Number.isFinite(Number(f.min)) ? Number(f.min) : undefined, max: f.type === 'number' && f.max != null && Number.isFinite(Number(f.max)) ? Number(f.max) : undefined })).filter((f) => f.key);
  async function saveSchema(force = false) {
    const clean = cleanFields();
    if (!force) {
      // check what the new rules would say about the rows already in the table, before saving anything
      const { data, error } = await sb().rpc('najm_collection_check', { p_project: projectId, p_name: cur, p_fields: clean });
      const r = data as { total: number; problems: { key: string; reason: string; count: number }[] } | null;
      if (!error && r && r.problems.length) { setImpact(r); say(''); return; }
    }
    const { error } = await sb().from('najm_collections').upsert({ project_id: projectId, name: cur, fields: clean, updated_at: new Date().toISOString() });
    if (error) { say('', t('تعذّر حفظ الحقول.', 'Could not save the fields.')); return; }
    setImpact(null); setOrig(clean as Field[]);
    say(t('حُفظت الحقول. من الآن يتحقق نجم من كل سجل جديد أو معدّل في هذا الجدول.', 'Fields saved. Every new or changed row in this table is now checked.')); loadRows();
  }
  async function bulkSave() {
    if (!bulk || !bulk.k || !sel.length) return;
    setBusy(true); say('');
    let ok = 0; const bad: string[] = [];
    for (const id of sel.slice(0, 500)) {
      const r = rows.find((x) => x.id === id); if (!r) continue;
      const data = { ...r.data, [bulk.k]: bulk.v };
      const { error } = await sb().from('najm_records').update({ data, updated_at: new Date().toISOString() }).eq('id', id).eq('project_id', projectId);
      if (error) { if (bad.length < 3) bad.push('#' + id + ': ' + (invalidText(error.message, t) || t('تعذّر', 'failed'))); } else ok++;
    }
    setBusy(false); setBulk(null);
    say(t(`عُدّل ${ok} سجل من ${sel.length}.`, `Changed ${ok} of ${sel.length} rows.`), bad.join(' · ')); loadRows();
  }
  function editFrom(table: string, apply: (f: Field[]) => Field[]) {
    setView('schema');
    if (table === cur) { setFields(apply); return; }
    pending.current = { table, apply }; setCur(table);
  }
  const openSchema = (table: string, addField = false) => editFrom(table, (x) => (addField ? [...x, { key: '', type: 'text' }] : x));
  function linkField(table: string, key: string, target: string) {
    editFrom(table, (x) => x.map((f) => (f.key === key ? ({ ...f, type: 'ref', ref: target } as Field) : f)));
    say(t(`«${key}» في ${table} سيرتبط بالجدول ${target}. اضغط «احفظ الحقول» لأتحقق من السجلات ثم أحفظ.`, `"${key}" in ${table} will link to ${target}. Press Save fields to check the rows and save.`));
  }
  async function importFile(f?: File) {
    if (!f || !cur) return;
    setBusy(true); say('');
    try {
      const raw = (await readBook(f))[0].rows;
      const body = raw.filter((r) => r.some((c) => String(c || '').trim()));
      // a header that matches a field's name or label fills that field; each value is read the way its field expects
      const byName = new Map<string, Field>();
      fields.forEach((x) => { byName.set(x.key.toLowerCase(), x); if (x.label) byName.set(x.label.toLowerCase(), x); });
      const head = (body[0] || []).map((h, i) => { const n = String(h || '').trim() || 'col' + (i + 1); return byName.get(n.toLowerCase())?.key || n; });
      const typeOf = (k: string) => { const x = fields.find((y) => y.key === k); return x && x.type !== 'ref' ? (x.type as ColType) : null; };
      const items = body.slice(1, IMPORT_ROWS + 1).map((r) => Object.fromEntries(head.map((h, i) => { const v = String(r[i] ?? '').trim(); const ty = typeOf(h); return [h, ty ? toValue(v, ty) ?? '' : v]; }).filter(([, v]) => v !== '')));
      const { ok, bad } = await insertRows(cur, items);
      say(t(`استوردتُ ${ok} صفاً من ${items.length}.`, `Imported ${ok} of ${items.length} rows.`), bad.join(' · '));
      loadRows(); loadColls();
    } catch (e) { say('', (e as Error).message === 'SIZE' ? t('الملف أكبر من 5 ميجابايت.', 'The file is over 5 MB.') : t('تعذّرت قراءة الملف. استخدم Excel ‏(xlsx) أو CSV.', 'Could not read the file. Use Excel (xlsx) or CSV.')); }
    setBusy(false);
  }
  async function insertRows(table: string, items: Record<string, string>[]) {
    let ok = 0; const bad: string[] = [];
    for (let i = 0; i < items.length; i += 200) {
      const chunk = items.slice(i, i + 200).map((data) => ({ project_id: projectId, collection: table, data }));
      const { error } = await sb().from('najm_records').insert(chunk);
      if (!error) { ok += chunk.length; continue; }
      // one bad row stops a whole chunk: insert that chunk row by row to keep the good ones
      for (let j = 0; j < chunk.length; j++) { const { error: e1 } = await sb().from('najm_records').insert(chunk[j]); if (e1) { if (bad.length < 5) bad.push(t(`الصف ${i + j + 2}: `, `Row ${i + j + 2}: `) + (invalidText(e1.message, t) || e1.message.slice(0, 80))); } else ok++; }
    }
    return { ok, bad };
  }
  // A new table from a file: each column becomes a field with the type guessed from its cells, which you can change.
  function shapeSheet(ff: Omit<FromFile, 'cols' | 'body' | 'name'> & { name?: string }, pick: number): FromFile {
    const rows = (ff.sheets[pick]?.rows || []).filter((r) => r.some((c) => String(c || '').trim()));
    const width = Math.min(IMPORT_COLS, Math.max(0, ...rows.map((r) => r.length)));
    const keep = Array.from({ length: width }, (_, i) => i).filter((i) => rows.some((r) => String(r[i] || '').trim() !== ''));
    const head = keep.map((i, n) => String(rows[0]?.[i] || '').trim() || t('عمود ', 'Column ') + (n + 1));
    const body = rows.slice(1, IMPORT_ROWS + 1).map((r) => keep.map((i) => String(r[i] ?? '').trim()));
    const seen = new Set<string>();
    const cols: NewCol[] = head.map((h, k) => {
      let key = h.slice(0, 40); let n = 2; while (seen.has(key.toLowerCase())) key = h.slice(0, 36) + '_' + n++; seen.add(key.toLowerCase());
      const g = inferType(body.map((r) => r[k]));
      return { head: h, key, type: g.type, options: g.options, on: true };
    });
    const taken = new Set((colls || []).map((c) => c.name));
    let name = slug(ff.sheets.length > 1 ? ff.sheets[pick].name : ff.file) || 'imported'; if (/^\d/.test(name)) name = 't_' + name;
    for (let n = 2; taken.has(name); n++) name = name.replace(/_\d+$/, '') + '_' + n;
    return { file: ff.file, sheets: ff.sheets, pick, name: name.slice(0, 40), cols, body };
  }
  async function openFromFile(f?: File) {
    if (!f) return;
    setBusy(true); say('');
    try {
      const sheets = (await readBook(f)).filter((x) => x.rows.length > 1);
      if (!sheets.length) throw new Error('EMPTY');
      setFromFile(shapeSheet({ file: f.name.replace(/\.\w+$/, ''), sheets, pick: 0 }, 0));
    } catch (e) {
      const m = (e as Error).message;
      say('', m === 'SIZE' ? t('الملف أكبر من 5 ميجابايت.', 'The file is over 5 MB.') : m === 'EMPTY' ? t('الملف لا يحتوي صفوفاً تحت العناوين.', 'The file has no rows under its headers.') : t('تعذّرت قراءة الملف. استخدم Excel ‏(xlsx) أو CSV.', 'Could not read the file. Use Excel (xlsx) or CSV.'));
    }
    setBusy(false);
  }
  /** A products table from a Shopify or WooCommerce store's public catalogue. */
  async function fromStore() {
    const url = window.prompt(t('رابط المتجر على Shopify أو WooCommerce (مثل mystore.com)', 'The Shopify or WooCommerce store link (like mystore.com)'))?.trim();
    if (!url) return;
    setBusy(true); say('');
    const r = await fetch('/api/import/store', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r || !r.ok) return say('', j.error === 'NOT_FOUND' ? t('لم أجد قائمة منتجات عامة في هذا الرابط. يعمل هذا مع متاجر Shopify وWooCommerce.', 'No public product list at this link. This works with Shopify and WooCommerce stores.') : j.error === 'RATE' ? t('محاولات كثيرة. انتظر عشر دقائق.', 'Too many tries. Wait ten minutes.') : t('تعذّر قراءة المتجر.', 'Could not read the store.'));
    setFromFile(shapeSheet({ file: 'products', sheets: [{ name: 'products', rows: [j.cols, ...j.rows] }], pick: 0 }, 0));
    say(t(`وجدت ${j.rows.length} منتجاً في متجر ${j.platform === 'shopify' ? 'Shopify' : 'WooCommerce'}. راجع الأعمدة ثم أنشئ الجدول.`, `Found ${j.rows.length} products on ${j.platform}. Check the columns, then create the table.`));
  }
  /** A table from a Google Sheet shared with "anyone with the link", or any public CSV link. */
  async function fromSheetLink() {
    const url = window.prompt(t('رابط Google Sheets (مشارَك لأي شخص لديه الرابط) أو رابط ملف CSV', 'A Google Sheets link (shared with anyone with the link) or a CSV link'))?.trim();
    if (!url) return;
    setBusy(true); say('');
    const r = await fetch('/api/import/sheet', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r || !r.ok) return say('', j.error === 'PRIVATE' ? t('الجدول غير مشارَك. في Google Sheets اختر «مشاركة» ثم «أي شخص لديه الرابط» وأعد المحاولة.', 'The sheet is not shared. In Google Sheets choose Share, then Anyone with the link, and try again.') : j.error === 'BAD_URL' ? t('الرابط ليس رابط Google Sheets أو ملف CSV.', 'This is not a Google Sheets or CSV link.') : j.error === 'EMPTY' ? t('الجدول فارغ.', 'The sheet is empty.') : j.error === 'RATE' ? t('محاولات كثيرة. انتظر عشر دقائق.', 'Too many tries. Wait ten minutes.') : t('تعذّر قراءة الجدول.', 'Could not read the sheet.'));
    setFromFile(shapeSheet({ file: j.source === 'google' ? 'sheet' : 'data', sheets: [{ name: j.source === 'google' ? 'Google Sheets' : 'CSV', rows: j.rows }], pick: 0 }, 0));
    say(t(`قرأت ${j.rows.length - 1} صفاً. راجع الأعمدة ثم أنشئ الجدول.`, `Read ${j.rows.length - 1} rows. Check the columns, then create the table.`));
  }
  async function createFromFile() {
    const ff = fromFile; if (!ff) return;
    const name = slug(ff.name);
    if (!name || /^\d/.test(name)) { say('', t('اكتب اسم الجدول بأحرف إنجليزية، مثل customers.', 'Name the table in latin letters, e.g. customers.')); return; }
    if ((colls || []).some((c) => c.name === name)) { say('', t('يوجد جدول بهذا الاسم. اختر اسماً آخر.', 'A table with this name exists. Pick another name.')); return; }
    const on = ff.cols.map((c, i) => ({ ...c, i })).filter((c) => c.on && c.key.trim());
    if (!on.length) { say('', t('اختر عموداً واحداً على الأقل.', 'Pick at least one column.')); return; }
    const keys = on.map((c) => c.key.trim().toLowerCase());
    if (new Set(keys).size !== keys.length) { say('', t('اسمان متشابهان لحقلين. غيّر أحدهما.', 'Two fields have the same name. Change one.')); return; }
    setBusy(true); say('');
    const flds: Field[] = on.map((c) => ({ key: c.key.trim().slice(0, 40), ...(c.head !== c.key.trim() ? { label: c.head.slice(0, 60) } : {}), type: c.type, ...(c.type === 'select' && c.options?.length ? { options: c.options } : {}) }));
    const { error } = await sb().from('najm_collections').insert({ project_id: projectId, name, fields: flds });
    if (error) { setBusy(false); say('', t('تعذّر إنشاء الجدول.', 'Could not create the table.')); return; }
    const items = ff.body.map((r) => Object.fromEntries(on.map((c) => [c.key.trim().slice(0, 40), toValue(r[c.i], c.type)]).filter((x): x is [string, string] => x[1] != null)));
    const { ok, bad } = await insertRows(name, items.filter((x) => Object.keys(x).length));
    setBusy(false); setFromFile(null); setCur(name); setView('rows');
    say(t(`أنشأتُ الجدول ${name} بـ ${flds.length} حقلاً، واستوردتُ ${ok} صفاً من ${ff.body.length}.`, `Created ${name} with ${flds.length} fields and imported ${ok} of ${ff.body.length} rows.`), bad.length ? t('صفوف لم تُضف لأنها لا تطابق نوع الحقل: ', 'Rows left out because they do not fit the field type: ') + bad.join(' · ') : '');
    loadColls();
  }
  function exportAs(kind: 'csv' | 'json' | 'xlsx') {
    const name = `${cur}-${new Date().toISOString().slice(0, 10)}.${kind}`;
    if (kind === 'xlsx') {
      const val = (v: unknown): Cell => (typeof v === 'number' || typeof v === 'boolean' ? v : cell(v));
      return downloadBlob(toXlsx([['id', ...cols, 'created_at'], ...rows.map((r) => [String(r.id), ...cols.map((k) => val(r.data[k])), r.created_at])], { sheet: cur, rtl: lang === 'ar' }), name);
    }
    const body = kind === 'json' ? JSON.stringify(rows.map((r) => ({ id: r.id, ...r.data, created_at: r.created_at })), null, 2)
      : '﻿' + [['id', ...cols, 'created_at'].map(csvEsc).join(','), ...rows.map((r) => [String(r.id), ...cols.map((k) => cell(r.data[k])), r.created_at].map(csvEsc).join(','))].join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([body], { type: kind === 'json' ? 'application/json' : 'text/csv;charset=utf-8' })); a.download = name; a.click();
  }
  async function backupNow() {
    setBusy(true);
    const { error } = await sb().rpc('najm_backup_now', { p_project: projectId });
    setBusy(false);
    if (error) { say('', /too_many/.test(error.message) ? t('أخذت 5 نسخ خلال ساعة. انتظر قليلاً.', 'You took 5 backups this hour. Wait a little.') : t('تعذّر أخذ النسخة.', 'Could not take the backup.')); return; }
    say(t('أخذتُ نسخة احتياطية من الصفحة والبيانات.', 'Backed up the page and the data.'));
    const { data } = await sb().from('najm_backups').select('id,kind,rows,bytes,created_at').eq('project_id', projectId).order('id', { ascending: false }); setBackups((data as Backup[]) || []);
  }
  async function restore() {
    if (!ask) return;
    setBusy(true);
    const { data, error } = await sb().rpc('najm_backup_restore', { p_backup: ask.id, p_what: ask.what });
    setBusy(false); setAsk(null);
    if (error) {
      const reason = error.message;
      say('', reason.includes('NAJM_RESTORE_INCOMPLETE_SNAPSHOT') ? t('قد تكون نسخة البيانات غير مكتملة. لم تتغيّر بياناتك. يمكنك استعادة الموقع فقط.', 'This data snapshot may be incomplete. Your data was not changed. You can restore the site only.')
        : reason.includes('NAJM_RESTORE_UNSAFE_UNDO') ? t('عدد السجلات الحالي يتجاوز حدّ الاستعادة الآمنة. لم تُستبدل البيانات.', 'The current record count exceeds the safe restore limit. No data was replaced.')
        : reason.includes('NAJM_RESTORE_LEGACY_LINKS') ? t('هذه النسخة القديمة لا تحفظ معرّفات السجلات المرتبطة. لم تُستبدل البيانات حتى لا تنقطع الروابط.', 'This older backup has no record IDs for linked tables. No data was replaced, to avoid breaking the links.')
        : reason.includes('NAJM_RESTORE_ID_CONFLICT') || reason.includes('NAJM_RESTORE_INVALID_SNAPSHOT') ? t('النسخة غير آمنة للاستعادة. لم تتغيّر بياناتك.', 'This snapshot cannot be safely restored. Your data was not changed.')
        : t('تعذّرت الاستعادة.', 'Could not restore.')); return;
    }
    say(t(`تمت الاستعادة${(data as { rows?: number })?.rows ? ` (${(data as { rows: number }).rows} سجل)` : ''}. أخذتُ قبلها نسخة من الحالة السابقة فتستطيع التراجع.`, 'Restored. A copy of the previous state was saved first, so you can undo.'));
    loadColls(); loadRows(); checkLinks();
  }
  const who = (a: string) => a === 'site:admin' ? t('صاحب النظام (رمز الدخول)', 'System owner (PIN)') : a.startsWith('site:member:') ? t('عضو #', 'Member #') + a.split(':')[2] : a.startsWith('user:') ? t('من لوحة نجم', 'From the Najm dashboard') : a === 'restore' ? t('استعادة نسخة', 'Backup restore') : a;
  const when = (s: string) => day(s, true);
  const refs = fields.filter((f) => f.type === 'ref' && f.ref);

  return (
    <div className="card db">
      <div className="db-top">
        <h3><Database size={18} /> {t('البيانات', 'Data')}</h3>
        <div className="db-views" role="tablist">
          {([['rows', Table2, t('السجلات', 'Rows')], ['schema', ShieldCheck, t('الحقول والقواعد', 'Fields and rules')], ['map', Network, t('مخطط الجداول', 'Data map')], ['log', History, t('سجل النشاط', 'Activity')], ['backups', RotateCcw, t('النسخ الاحتياطية', 'Backups')]] as const).filter(([k]) => !member || (k !== 'log' && k !== 'backups')).map(([k, I, l]) => (
            <button key={k} role="tab" aria-selected={view === k} className={view === k ? 'on' : ''} onClick={() => setView(k)}><I size={14} />{l}</button>))}
        </div>
      </div>
      {msg && <div className="ok">{msg}</div>}{err && <div className="err">{err}</div>}
      {fromFile && (
        <div className="db-imp">
          <div className="db-imp-hd"><b><FileSpreadsheet size={16} /> {t('جدول جديد من ', 'New table from ')}<span dir="ltr">{fromFile.file}</span></b>
            <button className="btn btn-ghost sm" onClick={() => setFromFile(null)} aria-label={t('إلغاء', 'Cancel')}><X size={14} /></button></div>
          <p className="muted sm">{t(`قرأتُ ${fromFile.body.length} صفاً. خمّنتُ نوع كل عمود من محتواه، وتستطيع تغييره أو استبعاد أي عمود. بعد الإنشاء يتحقق نجم من كل سجل جديد بهذه الأنواع.`, `I read ${fromFile.body.length} rows and guessed each column's type from its cells; change any type or leave a column out. After it is created, Najm checks every new row against these types.`)}</p>
          <div className="db-imp-top">
            {fromFile.sheets.length > 1 && <label>{t('الورقة', 'Sheet')}<select value={fromFile.pick} onChange={(e) => setFromFile(shapeSheet(fromFile, Number(e.target.value)))}>{fromFile.sheets.map((x, i) => <option key={i} value={i}>{x.name} ({Math.max(0, x.rows.length - 1)})</option>)}</select></label>}
            <label>{t('اسم الجدول', 'Table name')}<input className="input" dir="ltr" value={fromFile.name} onChange={(e) => setFromFile({ ...fromFile, name: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_').slice(0, 40) })} /></label>
          </div>
          <div className="db-imp-cols">
            <table><thead><tr><th>{t('يُضاف', 'Use')}</th><th>{t('اسم الحقل', 'Field')}</th><th>{t('النوع', 'Type')}</th><th>{t('أمثلة', 'Examples')}</th></tr></thead>
              <tbody>{fromFile.cols.map((c, i) => {
                const upd = (p: Partial<NewCol>) => setFromFile({ ...fromFile, cols: fromFile.cols.map((x, k) => (k === i ? { ...x, ...p } : x)) });
                return (
                  <tr key={i} className={c.on ? '' : 'off'}>
                    <td><input type="checkbox" checked={c.on} onChange={(e) => upd({ on: e.target.checked })} aria-label={t('استخدم العمود', 'Use column')} /></td>
                    <td><input className="input" dir="auto" value={c.key} onChange={(e) => upd({ key: e.target.value.slice(0, 40) })} aria-label={t('اسم الحقل', 'Field name')} /></td>
                    <td><select value={c.type} onChange={(e) => upd({ type: e.target.value as ColType, options: e.target.value === 'select' ? Array.from(new Set(fromFile.body.map((r) => r[i]).filter(Boolean))).slice(0, 40) : c.options })}>
                      {TYPES.filter(([k]) => k !== 'ref').map(([k, ar, en]) => <option key={k} value={k}>{t(ar, en)}</option>)}</select></td>
                    <td className="muted" dir="auto">{fromFile.body.slice(0, 3).map((r) => r[i]).filter(Boolean).join(' · ').slice(0, 80)}</td>
                  </tr>);
              })}</tbody></table>
          </div>
          <div className="db-imp-ft"><button className="btn btn-primary sm" onClick={createFromFile} disabled={busy}>{busy ? t('جارٍ الإنشاء…', 'Creating…') : t(`أنشئ الجدول واستورد ${fromFile.body.length} صفاً`, `Create the table and import ${fromFile.body.length} rows`)}</button></div>
        </div>
      )}
      {(view === 'rows' || view === 'schema') && (
        <div className="db-body">
          <aside className="db-colls">
            {colls === null ? <p className="muted">…</p> : colls.length === 0 ? <p className="muted">{t('لا توجد جداول بعد. الأنظمة تنشئها تلقائياً عند أول حفظ، أو أنشئ جدولاً هنا.', 'No tables yet. Systems create them on first save, or create one here.')}</p>
              : colls.map((c) => <button key={c.name} className={cur === c.name ? 'on' : ''} onClick={() => { setCur(c.name); setQ(''); setSort(null); }}><span dir="ltr">{c.name}</span><em dir="ltr">{c.count}</em></button>)}
            {orphans.length > 0 && <div className="err db-new-msg" role="alert" style={{ marginBottom: 10 }}>
              <b>{t('روابط تشير إلى سجلات غير موجودة', 'Links pointing at missing records')}</b>
              {orphans.map((o) => <div key={o.collection + o.field}><span dir="ltr">{o.collection}.{o.field} → {o.ref}</span>: {o.count} {t('سجل', 'records')}</div>)}
              <span>{t('افتح الجدول وصحّح رقم السجل المرتبط في هذه الصفوف. باقي الحقول تُعدّل عادي.', 'Open the table and correct the linked record number in those rows. Other fields can be edited as usual.')}</span>
            </div>}
            <form className="db-new" onSubmit={(e) => { e.preventDefault(); createTable(); }}>
              <input ref={newBox} className="input" dir="ltr" value={newName} onChange={(e) => { setNewName(e.target.value); if (mk.err || mk.ok) setMk({}); }} placeholder="products" aria-label={t('اسم الجدول الجديد', 'New table name')} />
              <button type="submit" className="btn btn-dark sm" disabled={mk.busy} title={t('أنشئ جدولاً جديداً بهذا الاسم', 'Create a new table with this name')}>{mk.busy ? <span className="spin" /> : <Plus size={14} />}{t('جدول جديد', 'New table')}</button>
            </form>
            {mk.err && <p className="err db-new-msg" role="alert">{mk.err}</p>}
            {mk.ok && <p className="ok db-new-msg" role="status">{mk.ok}</p>}
            <button className="btn btn-ghost sm" disabled={busy} onClick={fromSheetLink}>{t('من Google Sheets أو رابط CSV', 'From Google Sheets or a CSV link')}</button>
            <button className="btn btn-ghost sm" disabled={busy} onClick={fromStore}>{t('منتجات من متجر Shopify أو WooCommerce', 'Products from Shopify or WooCommerce')}</button>
            <label className="btn btn-ghost sm db-fromfile"><FileSpreadsheet size={14} />{t('جدول من ملف Excel', 'Table from Excel')}<input type="file" hidden accept=".xlsx,.csv,.json,text/csv,application/json" onChange={(e) => { openFromFile(e.target.files?.[0]); e.target.value = ''; }} /></label>
          </aside>
          {!cur ? <div className="muted db-empty">{t('اختر جدولاً أو أنشئ واحداً.', 'Pick or create a table.')}</div> : view === 'rows' ? (
            <section className="db-main">
              <div className="db-tools">
                <label className="db-q"><Search size={14} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('ابحث في السجلات…', 'Search rows…')} /></label>
                <select className="db-sel" value={qField} onChange={(e) => setQField(e.target.value)} aria-label={t('ابحث في حقل', 'Search in field')}><option value="">{t('كل الحقول', 'All fields')}</option>{cols.map((k) => <option key={k} value={k}>{fields.find((f) => f.key === k)?.label || k}</option>)}</select>
                <button className="btn btn-ghost sm" onClick={() => setAdding(Object.fromEntries(cols.map((k) => [k, ''])))}><Plus size={14} />{t('سجل جديد', 'New row')}</button>
                <label className="btn btn-ghost sm"><Upload size={14} />{t('استيراد', 'Import')}<input type="file" hidden accept=".csv,.xlsx,.json,text/csv,application/json" onChange={(e) => { importFile(e.target.files?.[0]); e.target.value = ''; }} /></label>
                <button className="btn btn-ghost sm" onClick={() => exportAs('xlsx')} disabled={!rows.length}><Download size={14} />Excel</button>
                <button className="btn btn-ghost sm" onClick={() => exportAs('csv')} disabled={!rows.length}><Download size={14} />CSV</button>
                <button className="btn btn-ghost sm" onClick={() => exportAs('json')} disabled={!rows.length}><Download size={14} />JSON</button>
                {!member && <button className="btn btn-ghost sm" onClick={addSamples} disabled={busy}><Plus size={14} />{t('صفوف تجريبية', 'Sample rows')}</button>}
                {!member && samples > 0 && <button className="btn btn-ghost sm db-del" onClick={removeSamples} disabled={busy}><Trash2 size={14} />{t(`احذف التجريبية (${samples})`, `Delete samples (${samples})`)}</button>}
                {sel.length > 0 && <button className="btn btn-ghost sm" onClick={() => setBulk(bulk ? null : { k: cols[0] || '', v: '' })}><PenLine size={14} />{t(`تعديل ${sel.length} معاً`, `Edit ${sel.length} at once`)}</button>}
                {sel.length > 0 && <button className="btn btn-ghost sm db-del" onClick={removeSel} disabled={busy}><Trash2 size={14} />{delAsk ? t(`اضغط مجدداً لحذف ${sel.length}`, `Press again to delete ${sel.length}`) : t(`حذف ${sel.length}`, `Delete ${sel.length}`)}</button>}
              </div>
              {bulk && sel.length > 0 && (<div className="db-bulk">
                <span>{t(`ضع في ${sel.length} سجل:`, `Set in ${sel.length} rows:`)}</span>
                <select className="db-sel" value={bulk.k} onChange={(e) => setBulk({ ...bulk, k: e.target.value })}>{cols.map((k) => <option key={k} value={k}>{fields.find((f) => f.key === k)?.label || k}</option>)}</select>
                {(() => { const f = fields.find((x) => x.key === bulk.k); return f?.type === 'select'
                  ? <select className="db-sel" value={bulk.v} onChange={(e) => setBulk({ ...bulk, v: e.target.value })}><option value="">—</option>{(f.options || []).map((o) => <option key={o}>{o}</option>)}</select>
                  : <input className="input" dir="auto" value={bulk.v} onChange={(e) => setBulk({ ...bulk, v: e.target.value })} placeholder={t('القيمة الجديدة', 'New value')} />; })()}
                <button className="btn btn-dark sm" onClick={bulkSave} disabled={busy || !bulk.k}><Save size={14} />{t('طبّق', 'Apply')}</button>
                <button className="btn btn-ghost sm" onClick={() => setBulk(null)}>{t('إلغاء', 'Cancel')}</button>
              </div>)}
              {adding && (<div className="db-add">{cols.length === 0 && <small className="muted">{t('عرّف الحقول أولاً من «الحقول والقواعد».', 'Define the fields first in Fields and rules.')}</small>}
                {cols.map((k) => { const f = fields.find((x) => x.key === k); return (
                  <label key={k}><span dir="auto">{f?.label || k}{f?.required ? ' *' : ''}</span>
                    {f?.type === 'select' ? <select value={adding[k] || ''} onChange={(e) => setAdding({ ...adding, [k]: e.target.value })}><option value="">—</option>{(f.options || []).map((o) => <option key={o}>{o}</option>)}</select>
                      : <input className="input" dir="auto" type={f?.type === 'number' ? 'number' : f?.type === 'date' ? 'date' : 'text'} value={adding[k] || ''} onChange={(e) => setAdding({ ...adding, [k]: e.target.value })} />}</label>); })}
                <div style={{ display: 'flex', gap: 6 }}><button className="btn btn-dark sm" onClick={addRow}><Save size={14} />{t('أضف', 'Add')}</button><button className="btn btn-ghost sm" onClick={() => setAdding(null)}>{t('إلغاء', 'Cancel')}</button></div></div>)}
              <div className="db-tb"><table><thead><tr>
                <th><input type="checkbox" aria-label="all" checked={!!shown.length && sel.length === shown.length} onChange={(e) => setSel(e.target.checked ? shown.map((r) => r.id) : [])} /></th>
                <th dir="ltr">id</th>
                {cols.map((k) => <th key={k}><button onClick={() => setSort((s) => (s?.k === k ? { k, dir: s.dir === 1 ? -1 : 1 } : { k, dir: 1 }))}><span dir="auto">{fields.find((f) => f.key === k)?.label || k}</span><ArrowUpDown size={11} /></button></th>)}
                {rows.some((r) => r.scope) && <th>{t('العضو', 'Member')}</th>}
              </tr></thead><tbody>{shown.slice(0, 500).map((r) => (
                <tr key={r.id} className={sel.includes(r.id) ? 'on' : ''}>
                  <td><input type="checkbox" aria-label={'row ' + r.id} checked={sel.includes(r.id)} onChange={(e) => setSel((x) => (e.target.checked ? [...x, r.id] : x.filter((y) => y !== r.id)))} /></td>
                  <td dir="ltr" className="muted">{r.id}</td>
                  {cols.map((k) => <td key={k} onDoubleClick={() => setEdit({ id: r.id, k, v: cell(r.data[k]) })}>{edit && edit.id === r.id && edit.k === k
                    ? <input className="input" dir="auto" autoFocus value={edit.v} onChange={(e) => setEdit({ ...edit, v: e.target.value })} onBlur={saveCell} onKeyDown={(e) => { if (e.key === 'Enter') saveCell(); if (e.key === 'Escape') setEdit(null); }} />
                    : <span dir="auto">{cell(r.data[k]).slice(0, 80)}</span>}</td>)}
                  {rows.some((x) => x.scope) && <td dir="ltr" className="muted">{r.scope || ''}</td>}
                </tr>))}</tbody></table>
                {shown.length === 0 && <p className="muted db-empty">{q ? t('لا نتائج لهذا البحث.', 'No rows match.') : t('الجدول فارغ.', 'The table is empty.')}</p>}
              </div>
              <small className="muted">{t(`${shown.length} سجل. انقر مرتين على أي خانة لتعديلها.`, `${shown.length} row(s). Double-click a cell to edit it.`)}{rows.length >= 2000 ? t(' تُعرض أحدث 2000 سجل.', ' Showing the newest 2,000.') : ''}</small>
            </section>
          ) : (
            <section className="db-main">
              <p className="muted">{t('عرّف حقول الجدول وقواعدها. قاعدة البيانات نفسها ترفض أي سجل يخالفها، سواء جاء من موقعك أو من هنا.', 'Define the table fields and rules. The database itself refuses any row that breaks them, from your site or from here.')}</p>
              <div className="db-fields">{fields.map((f, i) => (
                <div key={i} className="db-f">
                  <input className="input" dir="ltr" value={f.key} onChange={(e) => setFields((x) => x.map((y, j) => (j === i ? { ...y, key: e.target.value.replace(/\s+/g, '_') } : y)))} placeholder="price" aria-label={t('اسم الحقل', 'Field key')} />
                  <input className="input" dir="auto" value={f.label || ''} onChange={(e) => setFields((x) => x.map((y, j) => (j === i ? { ...y, label: e.target.value } : y)))} placeholder={t('الاسم الظاهر', 'Label')} />
                  <select value={f.type} onChange={(e) => setFields((x) => x.map((y, j) => (j === i ? { ...y, type: e.target.value as Field['type'] } : y)))}>{TYPES.map(([k, ar, en]) => <option key={k} value={k}>{t(ar, en)}</option>)}</select>
                  {LIMITS_ON && f.type === 'number' && <>
                    <input className="input st-qty" type="number" dir="ltr" value={f.min ?? ''} onChange={(e) => setFields((x) => x.map((y, j) => (j === i ? { ...y, min: e.target.value === '' ? null : Number(e.target.value) } : y)))} placeholder={t('أدنى', 'Min')} aria-label={t('الحد الأدنى', 'Minimum')} />
                    <input className="input st-qty" type="number" dir="ltr" value={f.max ?? ''} onChange={(e) => setFields((x) => x.map((y, j) => (j === i ? { ...y, max: e.target.value === '' ? null : Number(e.target.value) } : y)))} placeholder={t('أقصى', 'Max')} aria-label={t('الحد الأقصى', 'Maximum')} />
                  </>}
                  {f.type === 'select' && <input className="input" dir="auto" value={(f.options || []).join('، ')} onChange={(e) => setFields((x) => x.map((y, j) => (j === i ? { ...y, options: e.target.value.split(/[,،]/) } : y)))} placeholder={t('الخيارات مفصولة بفاصلة', 'Choices, comma separated')} />}
                  {f.type === 'ref' && <select value={f.ref || ''} onChange={(e) => setFields((x) => x.map((y, j) => (j === i ? { ...y, ref: e.target.value } : y)))}><option value="">{t('اختر الجدول', 'Pick table')}</option>{(colls || []).filter((c) => c.name !== cur).map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}</select>}
                  <label className="db-ck"><input type="checkbox" checked={!!f.required} onChange={(e) => setFields((x) => x.map((y, j) => (j === i ? { ...y, required: e.target.checked } : y)))} />{t('مطلوب', 'Required')}</label>
                  <label className="db-ck"><input type="checkbox" checked={!!f.unique} onChange={(e) => setFields((x) => x.map((y, j) => (j === i ? { ...y, unique: e.target.checked } : y)))} />{t('بلا تكرار', 'Unique')}</label>
                  <button className="chip" onClick={() => setFields((x) => x.filter((_, j) => j !== i))} aria-label="remove"><Trash2 size={13} /></button>
                </div>))}</div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button className="btn btn-ghost sm" onClick={() => setFields((x) => [...x, { key: '', type: 'text' }])}><Plus size={14} />{t('حقل', 'Field')}</button>
                {fields.length === 0 && cols.length > 0 && <button className="btn btn-ghost sm" onClick={() => setFields(cols.map((k) => ({ key: k, type: rows.every((r) => r.data[k] == null || !isNaN(Number(r.data[k]))) ? 'number' : 'text' })))}>{t('استنتج الحقول من السجلات', 'Infer fields from rows')}</button>}
                <button className="btn btn-dark sm" onClick={() => saveSchema()}><Save size={14} />{t('احفظ الحقول', 'Save fields')}</button>
              </div>
              {orig.some((o) => !fields.some((f) => f.key.trim() === o.key)) && <small className="muted">{t('حذف حقل من هنا لا يمسح بياناته من السجلات، فقط يوقف التحقق منه.', 'Removing a field here keeps its data in the rows; it only stops checking it.')}</small>}
              {impact && (<div className="db-impact" role="alert">
                <b><AlertTriangle size={15} /> {t(`قبل الحفظ: ${impact.problems.reduce((n, p) => n + p.count, 0)} حالة في السجلات الحالية (${impact.total} سجل) لا توافق القواعد الجديدة`, `Before saving: ${impact.problems.reduce((n, p) => n + p.count, 0)} cases in the current ${impact.total} rows break the new rules`)}</b>
                <ul>{impact.problems.map((p) => <li key={p.key + p.reason}>{invalidText(`NAJM_INVALID:${p.key}:${p.reason}`, t)} · {t(`${p.count} سجل`, `${p.count} rows`)}</li>)}</ul>
                <small className="muted">{t('السجلات الحالية تبقى كما هي، لكن أي تعديل عليها سيُرفض حتى تُصحَّح. الأفضل أن تصحّحها أولاً أو تخفّف القاعدة.', 'The current rows stay as they are, but any change to them is refused until they are fixed. Better fix them first or relax the rule.')}</small>
                <div style={{ display: 'flex', gap: 6 }}><button className="btn btn-ghost sm" onClick={() => setImpact(null)}>{t('رجوع للتعديل', 'Back to editing')}</button><button className="btn btn-dark sm" onClick={() => saveSchema(true)}>{t('احفظ رغم ذلك', 'Save anyway')}</button></div>
              </div>)}
              {refs.length > 0 && <div className="db-rel"><b><Link2 size={14} /> {t('العلاقات', 'Relations')}</b>{refs.map((f) => <span key={f.key} dir="ltr">{cur}.{f.key} → {f.ref}.id</span>)}</div>}
            </section>
          )}
        </div>
      )}
      {view === 'map' && <DataMap projectId={projectId} counts={colls || []} t={t} onEdit={openSchema} onLink={linkField} onCreate={(n) => createTable(n)} />}
      {view === 'log' && (<div className="db-log">{logs.length === 0 ? <p className="muted">{t('لا نشاط بعد. يُسجَّل هنا كل إضافة وتعديل وحذف في البيانات.', 'No activity yet. Every add, change and delete is recorded here.')}</p> : (
        <table><tbody>{logs.map((l) => <tr key={l.id}><td className="muted" dir="ltr">{when(l.at)}</td><td>{who(l.actor)}</td><td>{({ insert: t('أضاف', 'added'), update: t('عدّل', 'changed'), delete: t('حذف', 'deleted') } as Record<string, string>)[l.op] || l.op}</td><td dir="ltr">{l.collection}#{l.record_id}</td><td className="muted" dir="auto">{l.summary}</td></tr>)}</tbody></table>)}</div>)}
      {view === 'backups' && (<div className="db-bk">
        <p className="muted">{t('يأخذ نجم كل ليلة نسخة من صفحتك وبياناتك إن تغيّرت، ويحتفظ بآخر 14 نسخة. قبل أي استعادة يأخذ نسخة من الحالة الحالية.', 'Every night Najm backs up your page and data if they changed and keeps the last 14. Before any restore it saves the current state.')}</p>
        <div><button className="btn btn-dark sm" onClick={backupNow} disabled={busy}><Save size={14} />{t('خذ نسخة الآن', 'Back up now')}</button></div>
        <ul>{backups.map((b) => <li key={b.id}><span><b>{({ manual: t('يدوية', 'Manual'), auto: t('تلقائية', 'Nightly'), before_restore: t('قبل استعادة', 'Before a restore') } as Record<string, string>)[b.kind] || b.kind}</b> · <span dir="ltr">{when(b.created_at)}</span> · {t(`${b.rows} سجل`, `${b.rows} rows`)} · <span dir="ltr">{Math.max(1, Math.round(b.bytes / 1024))} KB</span></span>
          <span className="db-bk-a">{ask?.id === b.id ? (<><small>{t('سيُستبدل الحالي. متأكد؟', 'The current one is replaced. Sure?')}</small><button className="btn btn-dark sm" onClick={restore} disabled={busy}>{t('نعم، استعد', 'Yes, restore')}</button><button className="btn btn-ghost sm" onClick={() => setAsk(null)}>{t('إلغاء', 'Cancel')}</button></>)
            : (<><button className="btn btn-ghost sm" onClick={() => setAsk({ id: b.id, what: 'data' })}>{t('البيانات', 'Data')}</button><button className="btn btn-ghost sm" onClick={() => setAsk({ id: b.id, what: 'site' })}>{t('الصفحة', 'Page')}</button><button className="btn btn-ghost sm" onClick={() => setAsk({ id: b.id, what: 'all' })}>{t('الكل', 'All')}</button></>)}</span></li>)}</ul>
        {backups.length === 0 && <p className="muted">{t('لا نسخ بعد.', 'No backups yet.')}</p>}
      </div>)}
    </div>
  );
}
