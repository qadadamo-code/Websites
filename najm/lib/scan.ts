// Static safety scan of a built page. Pure string checks, runs in the browser, costs nothing.
// It reports what it finds in the page code; it is not a penetration test and says so in the UI.
export type Finding = { id: string; level: 'high' | 'mid' | 'low'; ar: string; en: string; fixAr: string; fixEn: string; count: number; sample?: string };

const SAFE_HOSTS = /(^|\.)(jsdelivr\.net|cdnjs\.cloudflare\.com|unpkg\.com|googleapis\.com|gstatic\.com|theplanetco\.com|supabase\.co|gsap\.com|tailwindcss\.com)$/i;
const SECRETS: [RegExp, string][] = [
  [/sk_live_[A-Za-z0-9]{16,}/g, 'Stripe secret key'],
  [/\bsk-[A-Za-z0-9_-]{24,}/g, 'API secret key'],
  [/\bAKIA[0-9A-Z]{16}\b/g, 'AWS access key'],
  [/\bgh[pousr]_[A-Za-z0-9]{30,}/g, 'GitHub token'],
  [/-----BEGIN (RSA |EC )?PRIVATE KEY-----/g, 'Private key'],
  [/\bAIza[0-9A-Za-z_-]{35}\b/g, 'Google API key'],
  [/eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}/g, 'JWT token'],
  [/\bxox[baprs]-[A-Za-z0-9-]{10,}/g, 'Slack token'],
];
const host = (u: string) => { try { return new URL(u, 'https://x.invalid').hostname; } catch { return ''; } };
const mask = (v: string) => v.slice(0, 6) + '…' + v.slice(-3);

export function scanHtml(html: string): Finding[] {
  const out: Finding[] = [];
  const add = (f: Finding) => { if (f.count > 0) out.push(f); };
  if (!html) return out;

  let sec = 0; let secSample = '';
  for (const [re, name] of SECRETS) { const m = html.match(re); if (m) { sec += m.length; if (!secSample) secSample = name + ': ' + mask(m[0]); } }
  add({ id: 'secret', level: 'high', count: sec, sample: secSample, ar: 'مفتاح سري مكتوب داخل كود الصفحة', en: 'A secret key is written in the page code', fixAr: 'أي زائر يستطيع قراءته. احذفه من الصفحة وغيّر المفتاح عند مزوّده.', fixEn: 'Any visitor can read it. Remove it from the page and rotate the key at its provider.' });

  const http = html.match(/\b(?:src|href|action)\s*=\s*["']http:\/\/[^"']+/gi) || [];
  const httpRes = http.filter((x) => !/^href/i.test(x) || /\.(css|js)(\?|$)/i.test(x));
  add({ id: 'mixed', level: 'mid', count: httpRes.length, sample: httpRes[0]?.replace(/^[^"']+["']/, '').slice(0, 80), ar: 'ملفات تُحمَّل عبر http غير المشفَّر', en: 'Files loaded over unencrypted http', fixAr: 'المتصفح يحجبها في المواقع الآمنة. استبدل https بها.', fixEn: 'Browsers block them on secure sites. Switch them to https.' });

  const scripts = Array.from(html.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi)).map((m) => m[1]).filter((u) => /^(https?:)?\/\//i.test(u));
  const odd = Array.from(new Set(scripts.map((u) => host(u.startsWith('//') ? 'https:' + u : u)).filter((h) => h && !SAFE_HOSTS.test(h))));
  add({ id: 'script', level: 'mid', count: odd.length, sample: odd.slice(0, 3).join(', '), ar: 'سكربتات خارجية من مصادر غير معروفة لدينا', en: 'External scripts from sources we do not recognise', fixAr: 'السكربت الخارجي يتحكم في الصفحة كلها. أبقِ فقط ما تثق بمصدره.', fixEn: 'An external script controls the whole page. Keep only sources you trust.' });

  const code = Array.from(html.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)).map((m) => m[1]).join('\n');
  const dyn = (code.match(/\beval\s*\(|\bnew\s+Function\s*\(|\bdocument\.write\s*\(/g) || []).length;
  add({ id: 'eval', level: 'mid', count: dyn, ar: 'تنفيذ كود من نص (eval أو document.write)', en: 'Code executed from text (eval or document.write)', fixAr: 'قد يُستغل لحقن كود. اطلب من نجم استبداله بكود مباشر.', fixEn: 'It can be abused to inject code. Ask Najm to replace it with direct code.' });

  const inner = (code.match(/\.innerHTML\s*=\s*[^;]*(location\.|URLSearchParams|\.search\b|\.hash\b|document\.referrer)/g) || []).length;
  add({ id: 'xss', level: 'high', count: inner, ar: 'نص من رابط الصفحة يُكتب مباشرة داخل المحتوى', en: 'Text from the page address is written straight into the content', fixAr: 'يسمح بحقن كود عبر رابط مُعدّ. اطلب من نجم عرضه كنص فقط.', fixEn: 'It allows code injection through a crafted link. Ask Najm to show it as plain text.' });

  // Data written as HTML with no escaping helper anywhere in the page: a visitor or a record could carry markup.
  const rawWrites = (code.match(/(?:\.innerHTML\s*\+?=|\.outerHTML\s*=|insertAdjacentHTML\s*\(\s*['"][a-z]+['"]\s*,)\s*[^;]*?(?:\$\{|['"`]\s*\+\s*[A-Za-z_$]|[A-Za-z_$\])]\s*\+\s*['"`])/g) || []).length;
  const hasEsc = /\b(?:function\s+|const\s+|let\s+|var\s+)(?:esc|escape|escapeHtml|escapeHTML|escHtml|safe|sanitize|h)\b\s*(?:=|\()/.test(code) && /&lt;/.test(code);
  const takesInput = /najm\.db\.|<input\b|<textarea\b|fetch\s*\(|FormData|localStorage/.test(html);
  add({ id: 'rawhtml', level: 'mid', count: rawWrites && takesInput && !hasEsc ? rawWrites : 0, ar: 'بيانات تُكتب داخل الصفحة كـ HTML بلا تنظيف', en: 'Data is written into the page as HTML with no escaping', fixAr: 'لو كتب زائر أو موظف نصاً فيه كود فقد يُنفَّذ عند من يفتح الصفحة. اطلب من نجم: «اعرض كل نص يأتي من الزوار أو السجلات كنص عادي».', fixEn: 'If a visitor or staff member types code, it may run for whoever opens the page. Ask Najm: "show every text that comes from visitors or records as plain text".' });

  const forms = Array.from(html.matchAll(/<form\b[^>]*\baction\s*=\s*["'](https?:\/\/[^"']+)["']/gi)).map((m) => host(m[1])).filter((h) => h && !SAFE_HOSTS.test(h));
  add({ id: 'form', level: 'mid', count: forms.length, sample: Array.from(new Set(forms)).slice(0, 3).join(', '), ar: 'نموذج يرسل بيانات الزوار إلى موقع خارجي', en: 'A form sends visitor data to an outside site', fixAr: 'تأكد أن هذه الجهة هي التي تريدها فعلاً.', fixEn: 'Make sure this is the destination you intend.' });

  const pw = (html.match(/<input\b[^>]*type\s*=\s*["']password["']/gi) || []).length;
  add({ id: 'password', level: 'low', count: pw, ar: 'حقل كلمة مرور في الصفحة', en: 'A password field on the page', fixAr: 'لا تُخزَّن كلمات المرور داخل كود الصفحة. استخدم نظام الدخول الذي يوفره نجم.', fixEn: 'Passwords must not be kept in page code. Use the sign-in Najm provides.' });

  const blank = (html.match(/<a\b[^>]*target\s*=\s*["']_blank["'][^>]*>/gi) || []).filter((a) => !/rel\s*=\s*["'][^"']*noopener/i.test(a)).length;
  add({ id: 'blank', level: 'low', count: blank, ar: 'روابط تفتح في نافذة جديدة بلا حماية noopener', en: 'Links opening a new tab without noopener', fixAr: 'المتصفحات الحديثة تحمي منها تلقائياً. إصلاحها تحسين لا ضرورة.', fixEn: 'Modern browsers protect against it by default. Fixing it is a nicety.' });

  const frames = Array.from(html.matchAll(/<iframe\b[^>]*\bsrc\s*=\s*["'](https?:\/\/[^"']+)["']/gi)).map((m) => host(m[1])).filter((h) => h && !/(youtube|youtube-nocookie|google|vimeo|openstreetmap)\./i.test(h) && !SAFE_HOSTS.test(h));
  add({ id: 'iframe', level: 'low', count: frames.length, sample: Array.from(new Set(frames)).slice(0, 3).join(', '), ar: 'محتوى مضمَّن من موقع خارجي', en: 'Embedded content from an outside site', fixAr: 'تأكد أنك تثق بالموقع المضمَّن.', fixEn: 'Make sure you trust the embedded site.' });

  const order = { high: 0, mid: 1, low: 2 } as const;
  return out.sort((a, b) => order[a.level] - order[b.level]);
}
