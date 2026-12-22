// Saved sections as components with variants. A saved section's name is either "Hero" or "Hero / Dark":
// the part before " / " is the component, the part after it is the variant. No extra table is needed, and the
// library page keeps showing every saved section under its full name.

export type BlockLike = { id: number; name: string; html?: string | null };
export type Component<T extends BlockLike = BlockLike> = { base: string; variants: { label: string; block: T }[] };
const SEP = ' / ';
const tidy = (v: string, n: number) => String(v || '').replace(/\s+/g, ' ').replace(/\s*\/\s*/g, ' ').trim().slice(0, n);

/** Splits a saved name into component and variant ("" for the first, unnamed variant). */
export function splitName(name: string): { base: string; variant: string } {
  const n = String(name || '').replace(/\s+/g, ' ').trim(), at = n.indexOf(SEP);
  if (at <= 0) return { base: n, variant: '' };
  return { base: n.slice(0, at).trim(), variant: n.slice(at + SEP.length).trim() };
}

/** The name a section is saved under (at most 120 characters, the library's limit). A slash typed by the owner is dropped. */
export function variantName(base: string, variant = ''): string {
  const b = tidy(base, 70) || 'section', v = tidy(variant, 45);
  return v ? b + SEP + v : b;
}

/** Saved sections grouped by component, in the order given (newest first); variants oldest first inside a component. */
export function groupBlocks<T extends BlockLike>(blocks: T[]): Component<T>[] {
  const out: Component<T>[] = [], at = new Map<string, Component<T>>();
  for (const b of blocks) {
    const { base, variant } = splitName(b.name); const key = base.toLowerCase();
    let c = at.get(key);
    if (!c) { c = { base, variants: [] }; at.set(key, c); out.push(c); }
    c.variants.unshift({ label: variant, block: b });
  }
  return out;
}

/** A free variant label for a component, so that saving twice never produces two sections with one name. */
export function nextVariant(existing: string[], wanted: string, ar: boolean): string {
  const have = new Set(existing.map((x) => x.toLowerCase()));
  const w = tidy(wanted, 45);
  if (w && !have.has(w.toLowerCase())) return w;
  for (let i = 2; i < 100; i++) { const v = (w || (ar ? 'نسخة' : 'Variant')) + ' ' + i; if (!have.has(v.toLowerCase())) return v; }
  return w;
}
