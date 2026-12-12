'use client';
import { useCallback, useEffect, useState } from 'react';
import { sb } from '@/lib/supabase/client';
import { useUI } from '@/components/providers';

type Rep = { id: number; slug: string; url: string; reason: string; details: string; email: string; status: 'new' | 'reviewing' | 'actioned' | 'dismissed'; note: string; created_at: string; handled_at: string | null; project_id: string | null; project: string | null; published: boolean; owner_email: string | null; site_reports: number };
const REASON: Record<string, [string, string]> = { phishing: ['تصيّد', 'Phishing'], scam: ['احتيال', 'Scam'], malware: ['برامج ضارة', 'Malware'], impersonation: ['انتحال', 'Impersonation'], copyright: ['حقوق ملكية', 'Copyright'], illegal: ['مخالف للقانون', 'Illegal'], adult: ['للبالغين', 'Adult'], spam: ['مزعج', 'Spam'], other: ['آخر', 'Other'] };
const STATUS: Record<string, [string, string]> = { new: ['جديد', 'New'], reviewing: ['قيد المراجعة', 'Reviewing'], actioned: ['اتُّخذ إجراء', 'Actioned'], dismissed: ['مرفوض', 'Dismissed'] };

/** Abuse reports about published sites: read what was reported, open the site, then dismiss, keep reviewing or take it offline. */
export function AbuseBox() {
  const { t, day } = useUI();
  const [st, setSt] = useState<string>('new');
  const [list, setList] = useState<Rep[] | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [err, setErr] = useState(''); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(0);
  const load = useCallback(async () => {
    setErr('');
    const { data, error } = await sb().rpc('najm_admin_abuse', { p_status: st === 'all' ? null : st });
    if (error) { setErr(t('تعمل هذه الصفحة بعد تحديث قاعدة البيانات.', 'Needs the database update.')); setList([]); return; }
    const d = data as { counts: Record<string, number> | null; reports: Rep[] };
    setCounts(d.counts || {}); setList(d.reports || []);
  }, [st, t]);
  useEffect(() => { load(); }, [load]);

  async function decide(r: Rep, status: 'reviewing' | 'actioned' | 'dismissed', unpublish = false) {
    if (busy) return;
    if (unpublish && !confirm(t(`سيتوقف نشر «${r.project || r.slug}» فوراً، ويصل صاحبه تنبيه بالسبب، وتُغلق البلاغات المفتوحة الأخرى عليه. متابعة؟`, `“${r.project || r.slug}” goes offline right away, its owner is told why, and the other open reports on it are closed. Continue?`))) return;
    setBusy(r.id); setMsg('');
    const { error } = await sb().rpc('najm_admin_abuse_set', { p_id: r.id, p_status: status, p_note: notes[r.id] || '', p_unpublish: unpublish });
    setBusy(0);
    if (error) { setErr(t('تعذّر الحفظ.', 'Could not save.')); return; }
    setMsg(unpublish ? t('أُوقف نشر الموقع وأُبلغ صاحبه.', 'The site is offline and its owner was told.') : t('حُفظ القرار.', 'Decision saved.'));
    load();
  }

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div><h3 style={{ margin: 0 }}>{t('بلاغات الإساءة', 'Abuse reports')}</h3>
        <p className="muted" style={{ margin: '4px 0 0' }}>{t('بلاغات الزوار عن مواقع منشورة بنجم، من صفحة /report. افتح الموقع وتحقق قبل أي قرار؛ إيقاف النشر يُسجَّل ويصل صاحبه تنبيه.', 'Visitor reports about sites published with Najm, from the /report page. Open the site and check before deciding; taking it offline is logged and its owner is told.')}</p></div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {['new', 'reviewing', 'actioned', 'dismissed', 'all'].map((k) => <button key={k} className={'btn sm ' + (st === k ? 'btn-dark' : 'btn-ghost')} onClick={() => setSt(k)}>{k === 'all' ? t('الكل', 'All') : t(STATUS[k][0], STATUS[k][1])}{k !== 'all' && counts[k] ? ` (${counts[k]})` : ''}</button>)}
      </div>
      {err && <div className="err">{err}</div>}{msg && <div className="ok">{msg}</div>}
      {list === null ? <p className="muted">…</p> : list.length === 0 ? <p className="muted">{t('لا توجد بلاغات هنا.', 'No reports here.')}</p> : list.map((r) => (
        <div key={r.id} style={{ border: '1px solid var(--line)', borderRadius: 12, padding: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <b>#{r.id} · {t(REASON[r.reason]?.[0] || r.reason, REASON[r.reason]?.[1] || r.reason)}</b>
            <span className="muted">{t(STATUS[r.status][0], STATUS[r.status][1])} · {day(r.created_at, true)}</span>
            {r.site_reports > 1 && <span className="err" style={{ padding: '2px 8px' }}>{t(`${r.site_reports} بلاغات على هذا الموقع`, `${r.site_reports} reports on this site`)}</span>}
          </div>
          <div dir="auto"><b>{r.project || r.slug}</b> <small className="muted" dir="ltr">/s/{r.slug}{r.published ? '' : ' · ' + t('غير منشور', 'not published')}{r.owner_email ? ' · ' + r.owner_email : ''}</small></div>
          {r.url && <small className="muted" dir="ltr" style={{ wordBreak: 'break-all' }}>{r.url}</small>}
          <p style={{ margin: 0, whiteSpace: 'pre-wrap' }} dir="auto">{r.details}</p>
          {r.email && <small className="muted" dir="ltr">{t('المُبلِّغ: ', 'Reporter: ')}{r.email}</small>}
          {r.note && <small className="muted" dir="auto">{t('ملاحظة: ', 'Note: ')}{r.note}</small>}
          {(r.status === 'new' || r.status === 'reviewing') && <>
            <input className="input" dir="auto" placeholder={t('ملاحظة للسجل (اختيارية)', 'Note for the log (optional)')} value={notes[r.id] || ''} onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value.slice(0, 1000) })} />
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <a className="btn btn-ghost sm" href={'/s/' + r.slug} target="_blank" rel="noopener noreferrer">{t('افتح الموقع', 'Open the site')}</a>
              {r.status === 'new' && <button className="btn btn-ghost sm" disabled={!!busy} onClick={() => decide(r, 'reviewing')}>{t('قيد المراجعة', 'Mark reviewing')}</button>}
              <button className="btn btn-ghost sm" disabled={!!busy} onClick={() => decide(r, 'dismissed')}>{t('رفض البلاغ', 'Dismiss')}</button>
              {r.published && r.project_id && <button className="btn btn-dark sm" disabled={!!busy} onClick={() => decide(r, 'actioned', true)}>{t('أوقف نشر الموقع', 'Take the site offline')}</button>}
              {!r.published && <button className="btn btn-ghost sm" disabled={!!busy} onClick={() => decide(r, 'actioned')}>{t('أغلقه كإجراء متّخذ', 'Close as actioned')}</button>}
            </div>
          </>}
        </div>))}
    </div>
  );
}
