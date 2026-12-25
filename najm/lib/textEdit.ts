// Direct text editing in the builder preview: the preview reports which visible text was clicked,
// and the same text is located in the saved HTML source and replaced, without any AI call.

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', laquo: '«', raquo: '»', copy: '©', reg: '®', trade: '™', hellip: '…', mdash: '—', ndash: '–', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', bull: '•', middot: '·', times: '×' };
export function decodeEntities(s: string) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (m, e: string) => {
    if (e[0] === '#') { const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); try { return Number.isFinite(n) ? String.fromCodePoint(n) : m; } catch { return m; } }
    return NAMED[e] ?? NAMED[e.toLowerCase()] ?? m;
  });
}
export const normText = (s: string) => s.replace(/\s+/g, ' ').trim();
const escapeText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const RAW = /^<(script|style|textarea|title|noscript|template)\b/i;

/** Text runs of the HTML source that the browser shows as text nodes (script, style and similar are skipped). */
export function textSegments(html: string) {
  const out: { start: number; end: number }[] = [];
  const n = html.length; let i = 0;
  while (i < n) {
    if (html[i] === '<' && /[a-zA-Z/!?]/.test(html[i + 1] || '')) {
      if (html.startsWith('<!--', i)) { const e = html.indexOf('-->', i + 4); i = e < 0 ? n : e + 3; continue; }
      const raw = RAW.exec(html.slice(i, i + 12));
      let j = i + 1; let q = '';
      while (j < n) { const c = html[j]; if (q) { if (c === q) q = ''; } else if (c === '"' || c === "'") q = c; else if (c === '>') break; j++; }
      i = j + 1;
      if (raw) { const close = html.toLowerCase().indexOf('</' + raw[1].toLowerCase(), i); if (close < 0) { i = n; } else { const e = html.indexOf('>', close); i = e < 0 ? n : e + 1; } }
      continue;
    }
    let j = i + 1;
    while (j < n && !(html[j] === '<' && /[a-zA-Z/!?]/.test(html[j + 1] || ''))) j++;
    out.push({ start: i, end: j });
    i = j;
  }
  return out;
}

/** Replaces the idx-th visible text equal to `old` with `text`. `total` is how many the preview saw; a mismatch means scripts add or change this text. */
export function replaceText(html: string, old: string, text: string, idx: number, total: number): { html?: string; error?: 'NOT_FOUND' | 'AMBIGUOUS' } {
  const want = normText(old);
  if (!want) return { error: 'NOT_FOUND' };
  const hits = textSegments(html).filter((s) => normText(decodeEntities(html.slice(s.start, s.end))) === want);
  if (!hits.length) return { error: 'NOT_FOUND' };
  let hit = hits[0];
  if (hits.length > 1) { if (hits.length !== total || idx < 0 || idx >= hits.length) return { error: 'AMBIGUOUS' }; hit = hits[idx]; }
  const raw = html.slice(hit.start, hit.end);
  const lead = /^\s*/.exec(raw)![0]; const tail = /\s*$/.exec(raw.slice(lead.length))![0];
  return { html: html.slice(0, hit.start) + lead + escapeText(text.trim()) + tail + html.slice(hit.end) };
}

/** Runs inside the preview iframe. Off until the builder sends {najmMode:true}. */
export const PREVIEW_EDIT = `<script>(function(){var on=false,st=null,last=null;function norm(s){return s.replace(/\\s+/g,' ').trim()}function bad(n){for(var p=n.parentNode;p&&p!==document;p=p.parentNode){if(/^(SCRIPT|STYLE|TEXTAREA|TITLE|NOSCRIPT|TEMPLATE)$/.test(p.nodeName))return true}return false}function pick(e){var n=null;try{if(document.caretRangeFromPoint){var r=document.caretRangeFromPoint(e.clientX,e.clientY);n=r&&r.startContainer}else if(document.caretPositionFromPoint){var c=document.caretPositionFromPoint(e.clientX,e.clientY);n=c&&c.offsetNode}}catch(x){}if(n&&n.nodeType===3&&norm(n.nodeValue)&&!bad(n)&&e.target.contains&&e.target.contains(n))return n;var w=document.createTreeWalker(e.target,4);while((n=w.nextNode())){if(norm(n.nodeValue)&&!bad(n))return n}return null}function mark(el){if(last&&last!==el)last.removeAttribute('data-najm-hl');last=el;if(el)el.setAttribute('data-najm-hl','1')}document.addEventListener('mouseover',function(e){if(!on)return;var t=e.target,ok=false;if(t&&t.childNodes)for(var i=0;i<t.childNodes.length;i++){var c=t.childNodes[i];if(c.nodeType===3&&norm(c.nodeValue)){ok=true;break}}mark(ok?t:null)},true);document.addEventListener('click',function(e){if(!on)return;e.preventDefault();e.stopPropagation();if(e.stopImmediatePropagation)e.stopImmediatePropagation();var n=pick(e);if(!n)return;var want=norm(n.nodeValue),idx=-1,total=0,w=document.createTreeWalker(document.body,4),x;while((x=w.nextNode())){if(bad(x)||norm(x.nodeValue)!==want)continue;if(x===n)idx=total;total++}mark(n.parentNode);parent.postMessage({najmEdit:{text:want,idx:idx,total:total,y:window.scrollY||0}},'*')},true);window.addEventListener('message',function(e){var d=e.data||{};if(typeof d.najmMode==='boolean'){on=d.najmMode;if(on&&!st){st=document.createElement('style');st.textContent='html.najm-edit,html.najm-edit *{cursor:text!important}html.najm-edit [data-najm-hl]{outline:2px solid #7C4DFF!important;outline-offset:3px!important;border-radius:4px}';document.head.appendChild(st)}document.documentElement.classList.toggle('najm-edit',on);if(!on)mark(null)}if(typeof d.najmScroll==='number'){var y=d.najmScroll;window.scrollTo(0,y);setTimeout(function(){window.scrollTo(0,y)},120);setTimeout(function(){window.scrollTo(0,y)},500)}})})()</script>`;
