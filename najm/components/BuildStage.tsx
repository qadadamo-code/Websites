'use client';
import { NajmChar } from '@/components/NajmChar';
import { withSafeHead, PREVIEW_NAV } from '@/lib/safeRuntime';
import { rewriteImages } from '@/lib/images';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Star } from './Logo';
import { useUI } from './providers';
import { readBuild, useBuildClock, buildPct, buildNow } from './buildPhase';
import { StopBtn } from './BuildBar';
import { parsePlan } from '@/lib/extract';
import { localPlan } from '@/lib/localPlan';

// Live build view: the code being written on one side, the site assembling itself on the other.
const SEC_NAMES: Record<string, [string, string]> = {
  header: ['الترويسة', 'Header'], nav: ['القائمة', 'Navigation'], hero: ['الواجهة', 'Hero'], about: ['من نحن', 'About'], story: ['قصتنا', 'Story'],
  menu: ['القائمة', 'Menu'], products: ['المنتجات', 'Products'], shop: ['المتجر', 'Shop'], services: ['الخدمات', 'Services'], why: ['لماذا نحن', 'Why us'],
  features: ['المزايا', 'Features'], process: ['خطوات العمل', 'Process'], steps: ['الخطوات', 'Steps'], gallery: ['المعرض', 'Gallery'], offers: ['العروض', 'Offers'],
  packages: ['الباقات', 'Packages'], pricing: ['الأسعار', 'Pricing'], testimonials: ['آراء العملاء', 'Reviews'], reviews: ['التقييمات', 'Reviews'], team: ['الفريق', 'Team'],
  faq: ['الأسئلة', 'FAQ'], booking: ['الحجز', 'Booking'], contact: ['تواصل', 'Contact'], location: ['الموقع', 'Location'], stats: ['الأرقام', 'Stats'],
  cart: ['السلة', 'Cart'], footer: ['التذييل', 'Footer'], dashboard: ['لوحة التحكم', 'Dashboard'], orders: ['الطلبات', 'Orders'], customers: ['العملاء', 'Customers'],
  inventory: ['المخزون', 'Inventory'], invoices: ['الفواتير', 'Invoices'], reports: ['التقارير', 'Reports'], pos: ['نقطة البيع', 'POS'], staff: ['الموظفون', 'Staff'],
};
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function paint(line: string) {
  // one pass tokenizer so inserted spans are never re-matched
  return line.replace(/("[^"]*")|(<\/?)([a-zA-Z0-9-]+)|([a-zA-Z-:@]+)(?==)|(--[a-z0-9-]+)|([&<>])/g, (_m, str, lt, tag, attr, cssVar, ch) => {
    if (str) return '<span class="ck-str">' + esc(str) + '</span>';
    if (tag) return esc(lt) + '<span class="ck-tag">' + tag + '</span>';
    if (attr) return '<span class="ck-attr">' + attr + '</span>';
    if (cssVar) return '<span class="ck-var">' + cssVar + '</span>';
    return esc(ch);
  });
}

export function BuildStage({ stream, kind, resuming, stopping, onStop, ask, isEdit }: { stream: string; kind?: string; resuming?: boolean; stopping?: boolean; onStop?: () => void; ask?: string; isEdit?: boolean }) {
  const { t, lang } = useUI();
  const [frame, setFrame] = useState('');
  const [view, setView] = useState<'split' | 'site' | 'code'>('split');
  const codeRef = useRef<HTMLDivElement>(null);
  const lastPaint = useRef(0);
  const start = useRef(Date.now());
  const [sec, setSec] = useState(0);
  useEffect(() => { const iv = setInterval(() => setSec(Math.round((Date.now() - start.current) / 1000)), 1000); return () => clearInterval(iv); }, []);

  const htmlStart = stream.search(/<!DOCTYPE html>/i);
  const patchStart = stream.search(/<najm-patch>/i);
  // keep only the page itself: the summary and suggestions that follow </html> must never render inside the site
  const code = htmlStart >= 0 ? stream.slice(htmlStart).replace(/(<\/html>)[\s\S]*$/i, '$1').replace(/<najm-(note|suggest)>[\s\S]*$/i, '') : patchStart >= 0 ? stream.slice(patchStart).replace(/(<\/najm-patch>)[\s\S]*$/i, '$1').replace(/<najm-(note|suggest|imgs|qa|i|cost|error)\b[\s\S]*$/i, '') : '';
  const styled = htmlStart >= 0 && /<\/style>/i.test(code);

  // repaint the live site at most every 1.4s, once the CSS is complete
  useEffect(() => {
    if (!styled) return;
    const now = Date.now();
    const wait = Math.max(0, 1400 - (now - lastPaint.current));
    const id = setTimeout(() => {
      lastPaint.current = Date.now();
      const follow = '<script>addEventListener("load",function(){document.documentElement.classList.remove("js");document.querySelectorAll("*").forEach(function(e){if(getComputedStyle(e).opacity==="0")e.style.opacity=1});setTimeout(function(){scrollTo({top:document.body.scrollHeight,behavior:"smooth"})},60)})<\/script>';
      // drop an unfinished trailing tag so half-written markup does not show as text
      const safe = code.replace(/<[^>]*$/, '');
      const cut = safe.replace(/<script\b[^>]*>[\s\S]*$/i, (m) => (/<\/script>/i.test(m) ? m : ''));
      setFrame(withSafeHead(rewriteImages(cut + follow)).replace(/<head[^>]*>/i, (m) => m + PREVIEW_NAV));
    }, wait);
    return () => clearTimeout(id);
  }, [code, styled]);

  useEffect(() => { if (codeRef.current) codeRef.current.scrollTop = codeRef.current.scrollHeight; }, [code]);

  const lines = useMemo(() => code.split('\n'), [code]);
  const shown = lines.slice(-140);
  const offset = lines.length - shown.length;

  const found = useMemo(() => {
    const out: string[] = [];
    const re = /<(header|nav|footer)\b|<(?:section|div|main|aside)\b[^>]*\bid=["']([a-z0-9_-]+)["']/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(code))) { const k = (m[1] || m[2] || '').toLowerCase(); const key = Object.keys(SEC_NAMES).find((x) => k.includes(x)) || k; if (key && !out.includes(key)) out.push(key); }
    return out.slice(0, 18);
  }, [code]);

  const b = readBuild(stream);
  const { idle, inPhase } = useBuildClock(stream, b.phase);
  const after = ['wrap', 'images', 'review', 'save', 'done'];
  const past = (p: string) => after.indexOf(b.phase) > after.indexOf(p);
  const steps = [
    { on: !!code, ar: 'فهم الطلب', en: 'Brief' },
    { on: after.includes(b.phase), ar: b.patch ? 'كتابة التعديل' : kind === 'system' ? 'كتابة الوحدات' : 'كتابة الأقسام', en: b.patch ? 'Writing the change' : 'Writing' },
    { on: past('images') || (b.phase !== 'images' && past('wrap')), ar: 'الصور', en: 'Images' },
    { on: past('review'), ar: 'مراجعة الجودة', en: 'Quality review' },
    { on: b.phase === 'done', ar: 'الحفظ', en: 'Saving' },
  ];
  const doneSteps = steps.filter((s) => s.on).length;
  const pct = buildPct(b, kind, inPhase, sec);
  const curKey = found[found.length - 1];
  const curName = curKey ? (SEC_NAMES[curKey] ? (lang === 'ar' ? SEC_NAMES[curKey][0] : SEC_NAMES[curKey][1]) : curKey) : undefined;
  const now = buildNow(b, t, idle, curName);
  const mmss = Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');

  if (!code) {
    const sp = parsePlan(stream);
    const lp = !sp && ask?.trim() ? localPlan(ask, !!isEdit) : null;
    const wp = sp ? { intro: sp.intro, steps: sp.steps.map((x) => x.text) } : lp ? { intro: lp.say, steps: lp.steps } : null;
    return (
      <div className="bs-wait">
        <div className="orbit-w"><div className="orbit" /><NajmChar size={64} mood="think" follow={false} /></div>
        <h3>{resuming ? t('البناء مستمر على الخادم', 'Still building on the server') : wp ? t('هذا ما سينفّذه نجم الآن', 'This is what Najm is doing now') : t('نجم يخطط لمشروعك', 'Najm is planning your site')}</h3>
        {wp ? (
          <div className="bs-plan" dir="auto">
            {wp.intro && <p>{wp.intro}</p>}
            <ol>{wp.steps.map((s, i) => <li key={i} className={i === 0 ? 'cur' : ''}><i>{i + 1}</i><span>{s}</span></li>)}</ol>
            <small className="muted">{sec < 40 ? t('يجهّز نجم الكود الآن، ويظهر هنا مع المعاينة الحية فور بدء كتابته.', 'Najm is preparing the code. It appears here with the live preview as soon as writing starts.') : t('الطلب كبير، فيأخذ نجم وقتاً أطول في التحضير قبل أول سطر. العمل مستمر ولا حاجة إلى أي إجراء منك.', 'This is a large request, so preparation takes longer before the first line. Work continues and nothing is needed from you.')}</small>
          </div>
        ) : <p className="muted">{resuming ? t('لا داعي للانتظار في الصفحة، سيظهر المشروع هنا فور اكتماله.', 'No need to wait here, it will appear as soon as it is done.') : t('يحلل الطلب ويختار الأقسام والألوان والصور، ثم يبدأ كتابة الكود أمامك خلال ثوانٍ.', 'Reading the brief and choosing sections, colors and images… code starts in a few seconds.')}</p>}
        <div className="bs-steps">{steps.map((s, i) => <span key={i} className={i === 0 ? 'cur' : ''}><i />{t(s.ar, s.en)}</span>)}</div>
        <small className="muted" dir="ltr">{sec}s</small>
        {onStop && <div className="bs-stop"><StopBtn onStop={onStop} stopping={!!stopping} t={t} /></div>}
      </div>
    );
  }

  return (
    <div className={'bs v-' + view}>
      <div className="bs-top">
        <div className="bs-prog"><b>{pct}%</b><div className="bs-bar"><i style={{ width: pct + '%' }} /></div><small className="muted" dir="ltr">{lines.length.toLocaleString('en-US')} lines · {sec}s</small></div>
        <div className="bs-views">
          {([['split', t('كلاهما', 'Split')], ['site', t('الموقع', 'Site')], ['code', t('الكود', 'Code')]] as const).map(([k, l]) => <button key={k} className={view === k ? 'on' : ''} onClick={() => setView(k)}>{l}</button>)}
        </div>
      </div>
      <div className={'bs-now' + (b.phase === 'write' && idle < 7 ? '' : ' hold')} role="status" aria-live="polite">
        <span className="bs-now-spin" />
        <div><b>{now.title}</b><p>{now.sub}</p></div>
        <small dir="ltr">{mmss}</small>
        {onStop && <StopBtn onStop={onStop} stopping={!!stopping} t={t} />}
      </div>
      <div className="bs-steps row">{steps.map((s, i) => <span key={i} className={s.on ? 'ok' : i === doneSteps ? 'cur' : ''}><i />{t(s.ar, s.en)}</span>)}</div>
      <p className="bs-leave">{t('يمكنك مغادرة الصفحة أو إغلاقها. البناء مستمر على الخادم، ويظهر مشروعك هنا عند عودتك.', 'You can leave or close this page. The build continues on the server and appears here when you return.')}</p>
      {found.length > 0 && <div className="bs-secs">{found.map((k, i) => <span key={k} style={{ animationDelay: i * 40 + 'ms' }}>{SEC_NAMES[k] ? (lang === 'ar' ? SEC_NAMES[k][0] : SEC_NAMES[k][1]) : k}</span>)}</div>}
      <div className="bs-body">
        <div className="bs-code" ref={codeRef} dir="ltr">
          <div className="bs-code-h"><i /><i /><i /><span>index.html</span></div>
          <pre>{shown.map((l, i) => <div key={offset + i} className="ck-line"><em>{offset + i + 1}</em><span dangerouslySetInnerHTML={{ __html: paint(l) || ' ' }} /></div>)}<div className="ck-line"><em>{lines.length + 1}</em>{b.phase === 'write' ? <span className="ck-caret" /> : <span className="ck-done">{t('اكتمل الكود', 'code complete')}</span>}</div></pre>
        </div>
        <div className="bs-site">
          {frame ? <iframe srcDoc={frame} sandbox="allow-scripts" title="live" /> : <div className="bs-skel"><i /><i /><i /><i /></div>}
          <span className="bs-live"><b />{t('مباشر', 'Live')}</span>
        </div>
      </div>
    </div>
  );
}
