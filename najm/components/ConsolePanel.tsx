'use client';
import { useEffect, useRef, useState } from 'react';
import { Play, Trash2, X } from 'lucide-react';
import { useUI } from '@/components/providers';

type Row = { k: 'error' | 'warn' | 'log' | 'net'; m: string; n: number };

// Runs the page code from the editor in a closed test frame (scripts on, no access to Najm or the account) and lists
// what its console prints: errors, warnings, plain logs, failed requests and files that did not load.
const PROBE = (tok: string) => `<script>(function(){var T=${JSON.stringify(tok)};function s(k,a){try{var m=Array.prototype.map.call(a,function(x){if(x instanceof Error)return x.name+': '+x.message;if(typeof x==='object'){try{return JSON.stringify(x).slice(0,400)}catch(e){return String(x)}}return String(x)}).join(' ');parent.postMessage({najmProbe:T,k:k,m:m.slice(0,600)},'*')}catch(e){}}
['error','warn','log','info'].forEach(function(k){var o=console[k];console[k]=function(){s(k==='info'?'log':k,arguments);return o&&o.apply(console,arguments)}});
addEventListener('error',function(e){var t=e.target;if(t&&t!==window&&(t.src||t.href)){s('net',['Failed to load '+(t.tagName||'').toLowerCase()+': '+(t.src||t.href)])}else{s('error',[(e.message||'Error')+(e.lineno?' (line '+e.lineno+')':'')])}},true);
addEventListener('unhandledrejection',function(e){s('error',['Unhandled promise: '+(e.reason&&e.reason.message||e.reason)])});
var f=window.fetch;if(f)window.fetch=function(u,o){var url=typeof u==='string'?u:(u&&u.url)||'';return f.apply(this,arguments).then(function(r){if(!r.ok)s('net',[(o&&o.method||'GET')+' '+url+' → '+r.status]);return r},function(err){s('net',[(o&&o.method||'GET')+' '+url+' → '+(err&&err.message||'failed')]);throw err})};
var X=XMLHttpRequest&&XMLHttpRequest.prototype;if(X){var op=X.open,se=X.send;X.open=function(m,u){this.__n=m+' '+u;return op.apply(this,arguments)};X.send=function(){var x=this;x.addEventListener('loadend',function(){if(!x.status||x.status>=400)s('net',[x.__n+' → '+(x.status||'failed')])});return se.apply(this,arguments)}}
})();</script>`;

function withProbe(html: string, tok: string) {
  const p = PROBE(tok);
  if (/<head[^>]*>/i.test(html)) return html.replace(/<head[^>]*>/i, (h) => h + p);
  if (/<html[^>]*>/i.test(html)) return html.replace(/<html[^>]*>/i, (h) => h + '<head>' + p + '</head>');
  return p + html;
}

export function ConsolePanel({ html, onClose }: { html: string; onClose: () => void }) {
  const { t } = useUI();
  const frame = useRef<HTMLIFrameElement>(null);
  const tok = useRef('');
  const [rows, setRows] = useState<Row[]>([]);
  const [doc, setDoc] = useState('');
  const [show, setShow] = useState<'all' | 'error' | 'net'>('all');
  function run() {
    tok.current = Math.random().toString(36).slice(2) + Date.now().toString(36);
    setRows([]); setDoc(withProbe(html, tok.current));
  }
  useEffect(() => {
    run();
    function on(e: MessageEvent) {
      const d = e.data as { najmProbe?: string; k?: Row['k']; m?: string };
      if (!d || d.najmProbe !== tok.current || e.source !== frame.current?.contentWindow) return;
      const k = d.k === 'error' || d.k === 'warn' || d.k === 'net' ? d.k : 'log';
      setRows((x) => {
        const last = x[x.length - 1];
        if (last && last.k === k && last.m === d.m) return [...x.slice(0, -1), { ...last, n: last.n + 1 }];
        return x.length >= 300 ? x : [...x, { k, m: String(d.m || ''), n: 1 }];
      });
    }
    addEventListener('message', on);
    return () => removeEventListener('message', on);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const errs = rows.filter((r) => r.k === 'error').length, nets = rows.filter((r) => r.k === 'net').length, warns = rows.filter((r) => r.k === 'warn').length;
  const list = rows.filter((r) => show === 'all' || r.k === show);
  return (
    <div className="cp">
      <div className="cp-bar">
        <b>{t('وحدة التحكم', 'Console')}</b>
        <button type="button" className={show === 'all' ? 'on' : ''} onClick={() => setShow('all')}>{t('الكل', 'All')} {rows.length}</button>
        <button type="button" className={show === 'error' ? 'on' : ''} onClick={() => setShow('error')}>{t('أخطاء', 'Errors')} {errs}</button>
        <button type="button" className={show === 'net' ? 'on' : ''} onClick={() => setShow('net')}>{t('الشبكة', 'Network')} {nets}</button>
        {warns > 0 && <span className="muted">{t(`تحذيرات ${warns}`, `${warns} warnings`)}</span>}
        <span style={{ flex: 1 }} />
        <button type="button" onClick={run} title={t('شغّل الكود الحالي من جديد', 'Run the current code again')}><Play size={13} />{t('أعد التشغيل', 'Run again')}</button>
        <button type="button" onClick={() => setRows([])} aria-label={t('امسح', 'Clear')}><Trash2 size={13} /></button>
        <button type="button" onClick={onClose} aria-label={t('إغلاق', 'Close')}><X size={13} /></button>
      </div>
      <div className="cp-body">
        <iframe ref={frame} className="cp-frame" title={t('معاينة الاختبار', 'Test preview')} sandbox="allow-scripts allow-forms" srcDoc={doc} />
        <div className="cp-log" dir="ltr">
          {list.length === 0 ? <div className="cp-empty" dir="auto">{rows.length ? t('لا شيء في هذا القسم.', 'Nothing in this view.') : t('لم تطبع الصفحة شيئاً بعد. جرّب أزرارها في المعاينة، وستظهر هنا أي أخطاء أو طلبات فاشلة.', 'The page has printed nothing yet. Try its buttons in the preview; errors and failed requests show up here.')}</div>
            : list.map((r, i) => <div key={i} className={'cp-row ' + r.k}><span className="cp-k">{r.k === 'net' ? 'NET' : r.k.toUpperCase()}</span><span className="cp-m">{r.m}</span>{r.n > 1 && <span className="cp-n">×{r.n}</span>}</div>)}
        </div>
      </div>
      <p className="muted cp-note">{t('تعمل الصفحة هنا في إطار اختبار مغلق: لا تصل إلى حسابك، وقد تفشل فيه طلبات تحتاج تسجيل دخول الزائر.', 'The page runs here in a closed test frame with no access to your account; requests that need a signed-in visitor may fail here.')}</p>
    </div>
  );
}
