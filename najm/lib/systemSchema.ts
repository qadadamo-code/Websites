/** A system Najm builds says, inside its own page, what each of its tables holds:
 *    <script type="application/json" id="najm-schema">{"invoices":[{"key":"qty","type":"number","required":true,"min":1}]}</script>
 *  Najm turns that into the table's server rules, so a wrong value is refused whichever way it is written
 *  (the system's own screens, the owner's data panel, an import). Reading is strict: anything odd is dropped. */
export type SchemaField = { key: string; label?: string; type: 'text' | 'number' | 'date' | 'bool' | 'email' | 'phone' | 'url' | 'select'; required?: boolean; unique?: boolean; options?: string[]; min?: number; max?: number };
const TYPES = ['text', 'number', 'date', 'bool', 'email', 'phone', 'url', 'select'];

export function readSchema(html: string | null | undefined): { name: string; fields: SchemaField[] }[] {
  const m = String(html || '').match(/<script[^>]*\bid\s*=\s*["']najm-schema["'][^>]*>([\s\S]*?)<\/script>/i);
  if (!m) return [];
  let raw: unknown;
  try { raw = JSON.parse(m[1]); } catch { return []; }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return [];
  const out: { name: string; fields: SchemaField[] }[] = [];
  for (const [name, list] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^[a-z0-9_]{1,40}$/.test(name) || !Array.isArray(list)) continue;
    const fields: SchemaField[] = []; const seen = new Set<string>();
    for (const f of list.slice(0, 40)) {
      if (!f || typeof f !== 'object') continue;
      const o = f as Record<string, unknown>;
      const key = String(o.key ?? '').trim();
      if (!/^[A-Za-z0-9_\u0600-\u06FF]{1,40}$/.test(key) || seen.has(key) || key.startsWith('_')) continue;
      const type = TYPES.includes(String(o.type)) ? (String(o.type) as SchemaField['type']) : 'text';
      const fld: SchemaField = { key, type };
      if (typeof o.label === 'string' && o.label.trim()) fld.label = o.label.trim().slice(0, 60);
      if (o.required === true) fld.required = true;
      if (o.unique === true) fld.unique = true;
      if (type === 'select') { const opts = Array.isArray(o.options) ? [...new Set(o.options.map((x) => String(x ?? '').trim()).filter(Boolean))].slice(0, 40) : []; if (!opts.length) fld.type = 'text'; else fld.options = opts; }
      if (type === 'number') {
        if (typeof o.min === 'number' && Number.isFinite(o.min)) fld.min = o.min;
        if (typeof o.max === 'number' && Number.isFinite(o.max)) fld.max = o.max;
        if (fld.min != null && fld.max != null && fld.min > fld.max) { delete fld.min; delete fld.max; }
      }
      seen.add(key); fields.push(fld);
    }
    if (fields.length) out.push({ name, fields });
    if (out.length >= 30) break;
  }
  return out;
}

/** Which declared tables may get their rules now: only a table that has no rules yet AND no records yet, so rules
 *  never appear over data that was saved without them and never replace what the owner set. */
export function schemaToSeed(declared: { name: string; fields: SchemaField[] }[], ruled: string[], withRows: string[]): { name: string; fields: SchemaField[] }[] {
  const skip = new Set([...ruled, ...withRows]);
  return declared.filter((d) => !skip.has(d.name));
}
