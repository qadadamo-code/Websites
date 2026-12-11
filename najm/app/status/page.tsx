'use client';
import { useEffect, useState } from 'react';
import { SiteHeader, SiteFooter, PageHero } from '@/components/SiteChrome';
import { useUI } from '@/components/providers';

type Check = { id: string; ok: boolean; ms: number };
type Day = { day: string; id: string; samples: number; ok: number };
type Incident = { id: number; title: string; component: string | null; impact: 'minor' | 'major'; status: string; auto: boolean; updates: { at: string; status: string; note: string }[]; started_at: string; resolved_at: string | null };
type History = { days: Day[]; open: Incident[]; past: Incident[]; since: string | null };
const NAMES: Record<string, [string, string, string, string]> = {
  site: ['الموقع والمنشئ', 'Site and builder', 'صفحات نجم ولوحة التحكم', 'Najm pages and dashboard'],
  db: ['قاعدة البيانات', 'Database', 'المشاريع والحسابات والنجوم', 'Projects, accounts and stars'],
  auth: ['تسجيل الدخول', 'Sign-in', 'الدخول بالبريد وGoogle', 'Email and Google sign-in'],
  storage: ['الملفات والصور', 'Files and images', 'المرفقات وصور المواقع', 'Attachments and site images'],
  ai: ['نماذج الذكاء الاصطناعي', 'AI models', 'البناء والتعديل والمراجعة', 'Building, editing and review'],
};
const ST: Record<string, [string, string]> = { investigating: ['نتحقق', 'Investigating'], identified: ['عرفنا السبب', 'Identified'], monitoring: ['نراقب بعد الإصلاح', 'Monitoring'], resolved: ['انتهت', 'Resolved'] };
const stName = (s: string, t: (a: string, b: string) => string) => (ST[s] ? t(ST[s][0], ST[s][1]) : s);
const last30 = () => Array.from({ length: 30 }, (_, i) => { const d = new Date(Date.now() - (29 - i) * 86400000); return d.toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' }); });

export default function Status() {
  const { t } = useUI();
  const [data, setData] = useState<{ at: string; checks: Check[] } | null>(null);
  const [hist, setHist] = useState<History | null>(null);
  const [fail, setFail] = useState(false);
  async function load() {
    const t0 = Date.now();
    try {
      const r = await fetch('/api/status', { cache: 'no-store' });
      const j = await r.json();
      setData({ at: j.at, checks: [{ id: 'site', ok: r.ok, ms: Date.now() - t0 }, ...j.checks] }); setFail(false);
    } catch { setFail(true); }
    try { const h = await fetch('/api/status/history', { cache: 'no-store' }); if (h.ok) setHist(await h.json()); } catch { /* history is optional */ }
  }
  useEffect(() => { load(); const i = setInterval(load, 60_000); return () => clearInterval(i); }, []);
  const bad = data ? data.checks.filter((c) => !c.ok).length : 0;
  const days = last30();
  const uptime = (id: string) => {
    const rows = (hist?.days || []).filter((d) => d.id === id);
    const s = rows.reduce((a, d) => a + d.samples, 0), ok = rows.reduce((a, d) => a + d.ok, 0);
    return s ? Math.round((ok / s) * 1000) / 10 : null;
  };
  return (
    <div className="site pg">
      <SiteHeader />
      <main>
        <PageHero pill={t('الحالة', 'Status')} title={t('حالة خدمات نجم', 'Najm service status')} sub={t('فحص مباشر يُجرى عند فتح الصفحة ويتجدد كل دقيقة، مع سجل آخر 30 يوماً والحوادث.', 'A live check that repeats every minute, with the last 30 days and incidents.')} />
        <section className="sx st-wrap">
          <div className={'st-top' + (fail || bad || hist?.open.length ? ' bad' : data ? ' ok' : '')}>
            <i />
            <b>{fail ? t('تعذّر الوصول إلى خادم الفحص', 'The check server could not be reached') : !data ? t('جارٍ الفحص…', 'Checking…') : bad ? t(`${bad} من الخدمات لا تستجيب الآن`, `${bad} service(s) not responding now`) : hist?.open.length ? t('توجد حادثة مفتوحة', 'An incident is open') : t('جميع الخدمات تعمل', 'All services are working')}</b>
            {data && <span className="muted">{t('آخر فحص', 'Last check')} {new Date(data.at).toLocaleTimeString('en-GB')}</span>}
          </div>
          {hist?.open.map((i) => <IncidentCard key={i.id} i={i} t={t} open />)}
          <div className="st-list">
            {(data?.checks || Object.keys(NAMES).map((id) => ({ id, ok: true, ms: -1 }))).map((c) => {
              const u = c.id === 'site' ? null : uptime(c.id);
              return (
                <div key={c.id} className="st-row st-row2">
                  <div className="st-rh">
                    <div><b>{t(NAMES[c.id]?.[0] || c.id, NAMES[c.id]?.[1] || c.id)}</b><small className="muted">{t(NAMES[c.id]?.[2] || '', NAMES[c.id]?.[3] || '')}</small></div>
                    {c.ms < 0 ? <span className="muted">…</span> : <span className={'st-pill ' + (c.ok ? 'ok' : 'bad')}>{c.ok ? t('يعمل', 'Working') : t('لا يستجيب', 'Not responding')}<em>{c.ms} ms</em></span>}
                  </div>
                  {c.id !== 'site' && hist && (
                    <div className="st-bars30">
                      {days.map((d) => { const r = hist.days.find((x) => x.id === c.id && x.day === d); const cls = !r ? 'none' : r.ok === r.samples ? 'ok' : r.ok / r.samples >= 0.9 ? 'mid' : 'bad'; return <i key={d} className={cls} title={r ? `${d}: ${Math.round((r.ok / r.samples) * 100)}%` : `${d}: ${t('لا فحوص', 'no checks')}`} />; })}
                      <span className="muted">{u == null ? t('لا سجل بعد', 'No history yet') : t(`متاحة ${u}% خلال 30 يوماً`, `${u}% available in 30 days`)}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {hist && hist.past.length > 0 && <div className="st-past"><h3>{t('حوادث سابقة', 'Past incidents')}</h3>{hist.past.map((i) => <IncidentCard key={i.id} i={i} t={t} />)}</div>}
          <p className="muted st-note">{t('نحفظ نتيجة فحص كل بضع دقائق حين تُفتح هذه الصفحة أو يعمل الفحص الليلي، فقد لا يظهر عطل قصير جداً. الخدمة التي تفشل فحصين متتاليين تفتح حادثة تلقائياً. إن واجهت مشكلة لا تظهر هنا فراسلنا من محادثة الدعم داخل نجم.', 'A check is kept every few minutes while this page is open or the nightly job runs, so a very short outage may not show. A service that fails two checks in a row opens an incident by itself. If you hit a problem that does not show here, write to us from the in-app support chat.')}</p>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

function IncidentCard({ i, t, open }: { i: Incident; t: (a: string, b: string) => string; open?: boolean }) {
  return (
    <div className={'st-inc' + (open ? ' open' : '') + (i.impact === 'major' ? ' major' : '')}>
      <div className="st-ih"><b>{i.title}</b><span className="st-pill">{stName(i.status, t)}</span></div>
      <small className="muted">{new Date(i.started_at).toLocaleString('en-GB', { timeZone: 'Africa/Cairo' })}{i.resolved_at ? ' → ' + new Date(i.resolved_at).toLocaleString('en-GB', { timeZone: 'Africa/Cairo' }) : ''}</small>
      <ul>{[...i.updates].reverse().map((u, k) => <li key={k}><b>{stName(u.status, t)}</b> · {u.note} <small className="muted">{new Date(u.at).toLocaleTimeString('en-GB', { timeZone: 'Africa/Cairo' })}</small></li>)}</ul>
    </div>
  );
}
