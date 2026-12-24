/** The number an owner signs in to Najm with is private. A build may use it as the hidden destination of
 *  WhatsApp order links, but must not print it on a public page unless the owner wrote that number in their
 *  own request. This is the last check after the model: it removes what slipped through. No AI. */
const digits = (s: string) => String(s || '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[^\d]/g, '');

export function phoneForms(phone: string | null | undefined): string[] {
  const d = digits(phone || '').replace(/^00/, '');
  if (d.length < 8) return [];
  const out = new Set([d]);
  if (/^01\d{9}$/.test(d)) out.add('2' + d);
  if (/^20\d{10}$/.test(d)) out.add(d.slice(1));
  return [...out].sort((a, b) => b.length - a.length);
}

/** The owner asked for a test or sample site, or for no real data. */
export const NO_REAL = /(?:بدون|بلا|من غير|لا\s+تستخدم|لا\s+تضع|ممنوع)[^.\n]{0,40}(?:حقيقي|حقيقية|الحقيقي|الحقيقية)|بيانات\s+(?:وهمية|اصطناعية|تجريبية)|no\s+real\s+(?:data|info|numbers?|phone)|(?:fake|dummy|synthetic|sample)\s+data/i;

const loose = (form: string) => '\\+?' + form.split('').join('[\\s\\-.()]{0,2}');
const WA_BEFORE = /(?:wa\.me\/|whatsapp\.com\/send\/?\?[^"'\s<>]{0,80}phone=|[?&]phone=)\+?$/i;

function outsideScripts(html: string, fn: (part: string) => string): string {
  return html.split(/(<script\b[\s\S]*?<\/script>)/gi).map((part, i) => (i % 2 ? part : fn(part))).join('');
}

/** Places where the number can be read by a visitor: anything that is not a WhatsApp link target and not script code. */
export function exposedCount(html: string, phone: string | null | undefined): number {
  const forms = phoneForms(phone); if (!forms.length || !html) return 0;
  const re = new RegExp(forms.map(loose).join('|'), 'g'); let n = 0;
  outsideScripts(html, (part) => { for (const m of part.matchAll(re)) if (!WA_BEFORE.test(part.slice(Math.max(0, (m.index || 0) - 120), m.index))) n++; return part; });
  return n;
}

export function hidePrivatePhone(html: string, phone: string | null | undefined, o: { ownerText?: string; baseHtml?: string | null } = {}): { html: string; removed: number } {
  const forms = phoneForms(phone);
  if (!forms.length || !html) return { html, removed: 0 };
  const said = digits(o.ownerText || '');
  if (forms.some((f) => said.includes(f))) return { html, removed: 0 }; // the owner typed it: theirs to publish
  const noReal = NO_REAL.test(o.ownerText || '');
  if (!noReal && o.baseHtml && exposedCount(o.baseHtml, phone) > 0) return { html, removed: 0 }; // already public before this change
  const re = new RegExp(forms.map(loose).join('|'), 'g');
  let removed = 0;
  const NEED = 'اكتب لي الرقم الذي تريد أن يراه عملاؤك';
  const clean = (part: string, all: boolean) => part
    .replace(new RegExp(`href\\s*=\\s*(["'])tel:(?:${forms.map(loose).join('|')})\\1`, 'g'), () => { removed++; return `href="#" data-najm-needs="${NEED}"`; })
    .replace(re, (m, at: number) => { if (!all && WA_BEFORE.test(part.slice(Math.max(0, at - 120), at))) return m; removed++; return ''; });
  const out = noReal ? clean(html, true) : outsideScripts(html, (part) => clean(part, false));
  return { html: removed ? out : html, removed };
}
