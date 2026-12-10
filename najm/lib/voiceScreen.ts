// What the voice assistant can see and do on the page. Runs in the browser only.
// Every action returns a short English result string that goes back to the assistant.

export const VOICE_PAGES: Record<string, string> = {
  home: '/', pricing: '/pricing', features: '/features', about: '/about', projects: '/dashboard',
  billing: '/billing', account: '/account', login: '/login', signup: '/signup', tools: '/tools', templates: '/templates',
};

// Buttons the assistant may never press: money, deletion and publishing stay with the customer.
const BLOCKED = /(ادفع|الدفع|إتمام|اتمام|اشتر|شراء|اشترك|احذف|حذف|انشر|نشر|تأكيد الطلب|إرسال الإيصال|تسجيل الخروج|pay|purchase|buy|checkout|subscribe|delete|remove|publish|sign out|log out)/i;

const norm = (s: string) => s.replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim().toLowerCase();

function visible(el: Element) {
  if (el.closest('.vc, [aria-hidden="true"], [hidden]')) return false;
  const r = el.getBoundingClientRect();
  if (r.width < 4 || r.height < 4) return false;
  const cs = getComputedStyle(el as HTMLElement);
  return cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05;
}
const inView = (el: Element) => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; };
const label = (el: Element) => ((el as HTMLElement).innerText || el.getAttribute('aria-label') || el.getAttribute('title') || '').replace(/\s+/g, ' ').trim();

function uniq(list: string[], max: number) {
  const out: string[] = []; const seen = new Set<string>();
  for (const x of list) { const k = norm(x); if (!k || seen.has(k) || x.length > 90) continue; seen.add(k); out.push(x); if (out.length >= max) break; }
  return out;
}

export function describeScreen(signedIn: boolean | null) {
  const root = document.querySelector('main') || document.body;
  const heads = uniq(Array.from(root.querySelectorAll('h1,h2,h3')).filter(visible).map(label), 24);
  const nowHeads = uniq(Array.from(root.querySelectorAll('h1,h2,h3')).filter((e) => visible(e) && inView(e)).map(label), 8);
  const acts = uniq(Array.from(document.querySelectorAll('button,a[href],[role="button"],[role="radio"],[role="tab"]')).filter((e) => visible(e) && inView(e) && !(e as HTMLButtonElement).disabled).map(label), 40);
  const texts: string[] = [];
  root.querySelectorAll('p,li,td,th,b,strong,small,label').forEach((e) => { if (texts.length < 60 && visible(e) && inView(e)) { const t = label(e); if (t.length > 2 && t.length < 220) texts.push(t); } });
  const box = requestBox();
  return JSON.stringify({
    path: location.pathname, title: document.title, language: document.documentElement.lang, signed_in: signedIn,
    scroll: Math.round((scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight)) * 100) + '%',
    all_sections: heads, visible_headings: nowHeads, visible_buttons_and_links: acts, visible_text: uniq(texts, 45),
    request_box: box ? { present: true, current_text: box.value.slice(0, 400) } : { present: false },
  }).slice(0, 6000);
}

export function findByText(text: string, clickable: boolean): HTMLElement | null {
  const want = norm(text); if (!want) return null;
  const sel = clickable ? 'button,a[href],[role="button"],[role="radio"],[role="tab"],summary,label' : 'button,a[href],[role="button"],[role="radio"],[role="tab"],h1,h2,h3,h4,summary,label,b,strong,p,li,th,td';
  let best: HTMLElement | null = null; let score = 0;
  document.querySelectorAll(sel).forEach((e) => {
    if (!visible(e)) return;
    const l = norm(label(e)); if (!l) return;
    let s = 0;
    if (l === want) s = 100; else if (l.startsWith(want) || want.startsWith(l)) s = 70; else if (l.includes(want)) s = 55 - Math.min(30, (l.length - want.length) / 4); else if (want.includes(l) && l.length > 3) s = 30;
    if (!s) return;
    if (inView(e)) s += 8;
    if (/^(BUTTON|A)$/.test(e.tagName)) s += 4;
    if (s > score) { score = s; best = e as HTMLElement; }
  });
  return best;
}

export function requestBox(): HTMLTextAreaElement | null {
  const list = Array.from(document.querySelectorAll('.composer textarea, textarea[aria-label], textarea')) as HTMLTextAreaElement[];
  return list.find((e) => visible(e) && !e.disabled && !e.closest('.modal,[role="dialog"]')) || null;
}

// React keeps its own copy of the value; the native setter plus an input event updates both.
export function setBoxValue(box: HTMLTextAreaElement, value: string) {
  const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
  set?.call(box, value); box.dispatchEvent(new Event('input', { bubbles: true }));
}

export function sendButton(box: HTMLTextAreaElement): HTMLButtonElement | null {
  let el: HTMLElement | null = box.parentElement;
  for (let i = 0; i < 5 && el; i++, el = el.parentElement) { const b = el.querySelector('[data-voice-send]'); if (b) return b as HTMLButtonElement; }
  return null;
}

export const isBlocked = (el: HTMLElement) => BLOCKED.test(label(el)) || !!el.closest('.ck-pay, .ck-bar, form[data-pay]');

export function centerOf(el: Element) { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r }; }

export async function bringIntoView(el: Element) {
  const r = el.getBoundingClientRect();
  if (r.top < 70 || r.bottom > innerHeight - 90) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); await new Promise((ok) => setTimeout(ok, 650)); }
}
