'use client';
import { useEffect, useMemo, useState } from 'react';
import { Flame, Smartphone, Monitor } from 'lucide-react';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import { rewriteImages } from '@/lib/images';
import './hub.css';

type Rep = { pages: { path: string; visits: number }[]; visits: number; points: [number, number][]; depth: { at: number; share: number | null }[] };

// Draws the click points on top of the page itself, inside a sandboxed frame (the page's scripts cannot reach Najm).
const OVERLAY = (pts: [number, number][]) => `<script>(function(){var P=${JSON.stringify(pts).replace(/</g, '\\u003c')};
function draw(){var d=document.documentElement,w=Math.max(d.scrollWidth,1),h=Math.max(d.scrollHeight,document.body?document.body.scrollHeight:0);
var c=document.getElementById('nj-heat');if(!c){c=document.createElement('canvas');c.id='nj-heat';c.style.cssText='position:absolute;left:0;top:0;pointer-events:none;z-index:2147483647;mix-blend-mode:multiply';document.body.appendChild(c);}
c.width=w;c.height=h;c.style.width=w+'px';c.style.height=h+'px';var x=c.getContext('2d');x.clearRect(0,0,w,h);
var a=document.createElement('canvas');a.width=w;a.height=h;var g=a.getContext('2d');
P.forEach(function(p){var px=p[0]/1000*w,py=p[1],r=28;var gr=g.createRadialGradient(px,py,0,px,py,r);gr.addColorStop(0,'rgba(0,0,0,.35)');gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(px-r,py-r,r*2,r*2);});
var im=g.getImageData(0,0,w,h),D=im.data;for(var i=0;i<D.length;i+=4){var v=D[i+3];if(!v)continue;var t=Math.min(1,v/200);D[i]=255;D[i+1]=Math.round(220*(1-t));D[i+2]=Math.round(60*(1-t));D[i+3]=Math.min(210,40+v);}
x.putImageData(im,0,0);}
window.addEventListener('load',function(){setTimeout(draw,600)});setTimeout(draw,2500);})();</script>`;

/** Where visitors click and how far they scroll, per page and device, over the last 30 days. */
export function HeatmapBox({ projectId }: { projectId: string }) {
  const { t } = useUI();
  const [path, setPath] = useState('/'); const [mobile, setMobile] = useState(false); const [days, setDays] = useState(30);
  const [rep, setRep] = useState<Rep | null>(null); const [off, setOff] = useState(false); const [html, setHtml] = useState('');
  useEffect(() => {
    sb().rpc('najm_heat_report', { p_project: projectId, p_path: path, p_mobile: mobile, p_days: days }).then(({ data, error }) => { if (error) setOff(true); else setRep(data as Rep); });
  }, [projectId, path, mobile, days]);
  useEffect(() => {
    (async () => {
      const c = sb();
      if (path === '/') { const { data } = await c.from('najm_projects').select('html').eq('id', projectId).maybeSingle(); setHtml(String(data?.html || '')); }
      else { const { data } = await c.from('najm_files').select('content').eq('project_id', projectId).eq('path', path.replace(/^\//, '')).maybeSingle(); setHtml(String(data?.content || '')); }
    })();
  }, [projectId, path]);
  const doc = useMemo(() => {
    if (!html || !rep) return '';
    const page = rewriteImages(html);
    return /<\/body>/i.test(page) ? page.replace(/<\/body>/i, OVERLAY(rep.points) + '</body>') : page + OVERLAY(rep.points);
  }, [html, rep]);
  if (off) return null;
  const width = mobile ? 390 : 1280, scale = mobile ? 1 : 0.6;
  const pages = rep?.pages?.length ? rep.pages : [{ path: '/', visits: 0 }];
  return (
    <div className="card db hm">
      <div className="db-top"><h3><Flame size={18} /> {t('أين يضغط زوارك', 'Where visitors click')}</h3>
        <div className="db-views">
          <button className={!mobile ? 'on' : ''} onClick={() => setMobile(false)}><Monitor size={14} />{t('الكمبيوتر', 'Desktop')}</button>
          <button className={mobile ? 'on' : ''} onClick={() => setMobile(true)}><Smartphone size={14} />{t('الهاتف', 'Phone')}</button>
        </div>
      </div>
      <div className="db-tools">
        <select value={path} onChange={(e) => setPath(e.target.value)}>{pages.map((p) => <option key={p.path} value={p.path}>{p.path === '/' ? t('الرئيسية', 'Home') : p.path} ({p.visits})</option>)}</select>
        <select value={days} onChange={(e) => setDays(Number(e.target.value))}>{[7, 14, 30].map((d) => <option key={d} value={d}>{t(`آخر ${d} يوماً`, `Last ${d} days`)}</option>)}</select>
        <span className="muted sm">{rep ? t(`${rep.visits} زيارة · ${rep.points.length} ضغطة`, `${rep.visits} visits · ${rep.points.length} clicks`) : '…'}</span>
      </div>
      <p className="muted sm">{t('تُجمع من نصف زيارات الموقع المنشور، بلا أي بيانات شخصية، وتُحفظ 30 يوماً. اللون الأحمر حيث يضغط الزوار أكثر.', 'Collected from half of the visits to the published site, with no personal data, kept 30 days. Red is where visitors click most.')}</p>
      {rep && rep.visits === 0 ? <p className="muted db-empty">{t('لا بيانات لهذه الصفحة بعد. تظهر بعد زيارات على الموقع المنشور.', 'No data for this page yet. It appears after visits to the published site.')}</p> : (
        <div className="hm-g">
          <div className="hm-f" style={{ width: width * scale, height: 640 }}>
            {doc && <iframe title="heatmap" sandbox="allow-scripts" srcDoc={doc} style={{ width, height: 640 / scale, transform: `scale(${scale})`, transformOrigin: '0 0', border: 0 }} />}
          </div>
          <div className="hm-d"><b>{t('إلى أين ينزلون', 'How far they scroll')}</b>
            {(rep?.depth || []).map((x) => <div key={x.at} className="hm-r"><span dir="ltr">{x.at}%</span><i><em style={{ width: `${x.share ?? 0}%` }} /></i><span dir="ltr">{x.share ?? 0}%</span></div>)}
            <small className="muted">{t('نسبة الزوار الذين وصلوا إلى كل عمق من الصفحة.', 'Share of visitors who reached each depth of the page.')}</small>
          </div>
        </div>
      )}
    </div>
  );
}
