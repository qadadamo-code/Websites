'use client';
import { useEffect, useState } from 'react';
import { SiteHeader, SiteFooter, PageHero } from '@/components/SiteChrome';
import { useUI } from '@/components/providers';

type Check = { id: string; ok: boolean; ms: number };
const NAMES: Record<string, [string, string, string, string]> = {
  site: ['الموقع والمنشئ', 'Site and builder', 'صفحات نجم ولوحة التحكم', 'Najm pages and dashboard'],
  db: ['قاعدة البيانات', 'Database', 'المشاريع والحسابات والنجوم', 'Projects, accounts and stars'],
  auth: ['تسجيل الدخول', 'Sign-in', 'الدخول بالبريد وGoogle', 'Email and Google sign-in'],
  storage: ['الملفات والصور', 'Files and images', 'المرفقات وصور المواقع', 'Attachments and site images'],
  ai: ['نماذج الذكاء الاصطناعي', 'AI models', 'البناء والتعديل والمراجعة', 'Building, editing and review'],
};

export default function Status() {
  const { t } = useUI();
  const [data, setData] = useState<{ at: string; checks: Check[] } | null>(null);
  const [fail, setFail] = useState(false);
  async function load() {
    const t0 = Date.now();
    try {
      const r = await fetch('/api/status', { cache: 'no-store' });
      const j = await r.json();
      setData({ at: j.at, checks: [{ id: 'site', ok: r.ok, ms: Date.now() - t0 }, ...j.checks] }); setFail(false);
    } catch { setFail(true); }
  }
  useEffect(() => { load(); const i = setInterval(load, 60_000); return () => clearInterval(i); }, []);
  const bad = data ? data.checks.filter((c) => !c.ok).length : 0;
  return (
    <div className="site pg">
      <SiteHeader />
      <main>
        <PageHero pill={t('الحالة', 'Status')} title={t('حالة خدمات نجم', 'Najm service status')} sub={t('فحص مباشر يُجرى عند فتح الصفحة ويتجدد كل دقيقة.', 'A live check that runs when you open this page and repeats every minute.')} />
        <section className="sx st-wrap">
          <div className={'st-top' + (fail || bad ? ' bad' : data ? ' ok' : '')}>
            <i />
            <b>{fail ? t('تعذّر الوصول إلى خادم الفحص', 'The check server could not be reached') : !data ? t('جارٍ الفحص…', 'Checking…') : bad ? t(`${bad} من الخدمات لا تستجيب الآن`, `${bad} service(s) not responding now`) : t('جميع الخدمات تعمل', 'All services are working')}</b>
            {data && <span className="muted">{t('آخر فحص', 'Last check')} {new Date(data.at).toLocaleTimeString('en-GB')}</span>}
          </div>
          <div className="st-list">
            {(data?.checks || Object.keys(NAMES).map((id) => ({ id, ok: true, ms: -1 }))).map((c) => (
              <div key={c.id} className="st-row">
                <div><b>{t(NAMES[c.id]?.[0] || c.id, NAMES[c.id]?.[1] || c.id)}</b><small className="muted">{t(NAMES[c.id]?.[2] || '', NAMES[c.id]?.[3] || '')}</small></div>
                {c.ms < 0 ? <span className="muted">…</span> : <span className={'st-pill ' + (c.ok ? 'ok' : 'bad')}>{c.ok ? t('يعمل', 'Working') : t('لا يستجيب', 'Not responding')}<em>{c.ms} ms</em></span>}
              </div>))}
          </div>
          <p className="muted st-note">{t('هذه الصفحة تعرض نتيجة الفحص الحالي فقط، ولا تحتفظ بسجل للأعطال السابقة. إن واجهت مشكلة لا تظهر هنا فراسلنا من محادثة الدعم داخل نجم.', 'This page shows the current check only and keeps no history of past incidents. If you hit a problem that does not show here, write to us from the in-app support chat.')}</p>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
