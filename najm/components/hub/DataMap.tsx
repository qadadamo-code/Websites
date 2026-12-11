'use client';
import { useCallback, useEffect, useRef, useState, type PointerEvent as RPE } from 'react';
import { Plus, Key, Link2, Table2, Pencil } from 'lucide-react';
import { sb } from '@/lib/supabase/client';

// The data map (ERD): every table as a card with its fields and types, lines for links between tables, cards you
// can drag into place (the layout is saved for the whole team), and a handle on each field: drag it onto another
// table to make that field a link to it. Changes to fields open in "Fields and rules", where the impact is checked
// before anything is saved.

type Field = { key: string; label?: string; type: string; required?: boolean; unique?: boolean; ref?: string };
type Table = { name: string; label?: string | null; fields: Field[]; pos: { x: number; y: number } | null; count: number; saved: boolean };
type T = (a: string, b: string) => string;
const W = 230, HEAD = 42, ROW = 27;
const TYPE_AR: Record<string, [string, string]> = { text: ['نص', 'text'], number: ['رقم', 'number'], date: ['تاريخ', 'date'], bool: ['نعم/لا', 'yes/no'], email: ['بريد', 'email'], phone: ['هاتف', 'phone'], url: ['رابط', 'link'], select: ['قائمة', 'choice'], ref: ['ربط', 'link'] };

export function DataMap({ projectId, counts, t, onEdit, onLink, onCreate }: {
  projectId: string; counts: { name: string; count: number }[]; t: T;
  onEdit: (table: string, addField?: boolean) => void; onLink: (table: string, field: string, target: string) => void; onCreate: (name: string) => void;
}) {
  const [tables, setTables] = useState<Table[] | null>(null);
  const [drag, setDrag] = useState<{ name: string; dx: number; dy: number } | null>(null);
  const [link, setLink] = useState<{ from: string; key: string; x1: number; y1: number; x2: number; y2: number } | null>(null);
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const box = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const { data } = await sb().from('najm_collections').select('name,label,fields,pos').eq('project_id', projectId);
    const rows = (data as { name: string; label: string | null; fields: Field[]; pos: { x: number; y: number } | null }[]) || [];
    const names = Array.from(new Set([...rows.map((r) => r.name), ...counts.map((c) => c.name)])).sort();
    setTables(names.map((n, i) => {
      const r = rows.find((x) => x.name === n);
      const pos = r?.pos && Number.isFinite(r.pos.x) && Number.isFinite(r.pos.y) ? r.pos : null;
      return { name: n, label: r?.label, fields: ((r?.fields as Field[]) || []).filter((f) => f && f.key), pos: pos || { x: 24 + (i % 3) * (W + 70), y: 24 + Math.floor(i / 3) * 260 }, count: counts.find((c) => c.name === n)?.count || 0, saved: !!pos };
    }));
  }, [projectId, counts]);
  useEffect(() => { load(); }, [load]);

  const at = (e: { clientX: number; clientY: number }) => { const r = box.current!.getBoundingClientRect(); return { x: e.clientX - r.left + box.current!.scrollLeft, y: e.clientY - r.top + box.current!.scrollTop }; };
  const rtl = () => typeof document !== 'undefined' && document.documentElement.dir === 'rtl';

  function startMove(e: RPE, tb: Table) {
    if ((e.target as HTMLElement).closest('button')) return;
    const p = at(e); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDrag({ name: tb.name, dx: p.x - tb.pos!.x, dy: p.y - tb.pos!.y });
  }
  function moving(e: RPE) {
    if (drag) { const p = at(e); setTables((x) => x && x.map((tb) => (tb.name === drag.name ? { ...tb, pos: { x: Math.max(0, Math.round(p.x - drag.dx)), y: Math.max(0, Math.round(p.y - drag.dy)) } } : tb))); }
    if (link) { const p = at(e); setLink({ ...link, x2: p.x, y2: p.y }); }
  }
  async function endMove() {
    if (!drag) return;
    const tb = tables?.find((x) => x.name === drag.name); setDrag(null);
    if (!tb?.pos) return;
    // a table that only has rows gets a fields row with no fields, which checks nothing; it only remembers the position
    const q = tb.saved || tables?.some((x) => x.name === tb.name && x.fields.length)
      ? sb().from('najm_collections').update({ pos: tb.pos }).eq('project_id', projectId).eq('name', tb.name)
      : sb().from('najm_collections').upsert({ project_id: projectId, name: tb.name, fields: [], pos: tb.pos }, { onConflict: 'project_id,name', ignoreDuplicates: false });
    const { error } = await q;
    if (error) setErr(t('تعذّر حفظ مكان الجدول.', 'Could not save the table position.')); else { setErr(''); setTables((x) => x && x.map((y) => (y.name === tb.name ? { ...y, saved: true } : y))); }
  }
  function startLink(e: RPE, tb: Table, f: Field, i: number) {
    e.stopPropagation(); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const x1 = rtl() ? tb.pos!.x : tb.pos!.x + W, y1 = tb.pos!.y + HEAD + i * ROW + ROW / 2; const p = at(e);
    setLink({ from: tb.name, key: f.key, x1, y1, x2: p.x, y2: p.y });
  }
  function endLink(e: RPE) {
    if (!link) return;
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-table]') as HTMLElement | null;
    const target = el?.getAttribute('data-table'); const l = link; setLink(null);
    if (target && target !== l.from) onLink(l.from, l.key, target);
  }

  if (!tables) return <p className="muted">…</p>;
  const pos = (n: string) => tables.find((x) => x.name === n)?.pos;
  const lines = tables.flatMap((tb) => tb.fields.map((f, i) => ({ tb, f, i })).filter(({ f }) => f.type === 'ref' && f.ref && pos(f.ref)).map(({ tb, f, i }) => {
    const to = pos(f.ref!)!, from = tb.pos!;
    const right = to.x > from.x; const x1 = right ? from.x + W : from.x, y1 = from.y + HEAD + i * ROW + ROW / 2;
    const x2 = right ? to.x : to.x + W, y2 = to.y + HEAD / 2;
    const c = Math.max(40, Math.abs(x2 - x1) / 2);
    return { k: tb.name + '.' + f.key, d: `M${x1},${y1} C${x1 + (right ? c : -c)},${y1} ${x2 + (right ? -c : c)},${y2} ${x2},${y2}`, x2, y2 };
  }));
  const wMax = Math.max(900, ...tables.map((x) => x.pos!.x + W + 60)), hMax = Math.max(520, ...tables.map((x) => x.pos!.y + HEAD + Math.max(1, x.fields.length) * ROW + 90));

  return (
    <div className="dm">
      <div className="db-tools">
        <span className="muted sm">{t('اسحب الجداول لترتيبها. اسحب النقطة بجانب أي حقل إلى جدول آخر لتربطهما.', 'Drag tables to arrange them. Drag the dot next to a field onto another table to link them.')}</span>
        <span style={{ flex: 1 }} />
        <input className="input" dir="ltr" value={name} onChange={(e) => setName(e.target.value)} placeholder="products" style={{ height: 34, width: 150, fontSize: 13 }} aria-label={t('اسم جدول جديد', 'New table name')} />
        <button className="btn btn-ghost sm" onClick={() => { if (name.trim()) { onCreate(name); setName(''); } }}><Plus size={14} />{t('جدول', 'Table')}</button>
      </div>
      {err && <div className="err">{err}</div>}
      <div className="dm-board" ref={box} onPointerMove={moving} onPointerUp={(e) => { endMove(); endLink(e); }} onPointerCancel={() => { setDrag(null); setLink(null); }}>
        <div style={{ position: 'relative', width: wMax, height: hMax }}>
          <svg className="dm-svg" width={wMax} height={hMax} aria-hidden>
            <defs><marker id="dm-arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="currentColor" /></marker></defs>
            {lines.map((l) => <path key={l.k} d={l.d} className="dm-ln" markerEnd="url(#dm-arr)" />)}
            {link && <path d={`M${link.x1},${link.y1} L${link.x2},${link.y2}`} className="dm-ln live" />}
          </svg>
          {tables.length === 0 && <p className="muted" style={{ padding: 20 }}>{t('لا توجد جداول بعد. أنشئ أول جدول من الأعلى.', 'No tables yet. Create the first one above.')}</p>}
          {tables.map((tb) => (
            <div key={tb.name} data-table={tb.name} className={'dm-card' + (drag?.name === tb.name ? ' moving' : '') + (link && link.from !== tb.name ? ' target' : '')} style={{ left: tb.pos!.x, top: tb.pos!.y, width: W }}>
              <div className="dm-hd" onPointerDown={(e) => startMove(e, tb)}>
                <Table2 size={14} /><b dir="ltr">{tb.name}</b><em dir="ltr">{tb.count}</em>
                <button className="dm-ic" onClick={() => onEdit(tb.name)} aria-label={t('تعديل الحقول', 'Edit fields')} title={t('تعديل الحقول', 'Edit fields')}><Pencil size={12} /></button>
              </div>
              <div className="dm-row pk"><Key size={11} /><span dir="ltr">id</span><small>{t('المفتاح', 'key')}</small></div>
              {tb.fields.map((f, i) => (
                <div key={f.key} className={'dm-row' + (f.type === 'ref' ? ' fk' : '')}>
                  {f.type === 'ref' ? <Link2 size={11} /> : <i className="dm-dot0" />}
                  <span dir="ltr" title={f.label || f.key}>{f.key}{f.required ? '*' : ''}</span>
                  <small>{f.type === 'ref' ? '→ ' + (f.ref || '?') : t(...(TYPE_AR[f.type] || [f.type, f.type]))}{f.unique ? t(' · فريد', ' · unique') : ''}</small>
                  <span className="dm-h" role="button" tabIndex={-1} aria-label={t('اسحب لربط الحقل بجدول', 'Drag to link this field to a table')} onPointerDown={(e) => startLink(e, tb, f, i)} />
                </div>
              ))}
              {tb.fields.length === 0 && <div className="dm-row muted"><small>{t('لا حقول معرّفة', 'No fields defined')}</small></div>}
              <button className="dm-add" onClick={() => onEdit(tb.name, true)}><Plus size={12} />{t('حقل', 'Field')}</button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
