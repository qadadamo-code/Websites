'use client';
import { useCallback, useEffect, useState } from 'react';
import { sb } from '@/lib/supabase/client';
import { useUI } from '@/components/providers';
import { ResourcesBox } from '@/components/admin/ResourcesBox';
import { HousekeepingBox } from '@/components/admin/HousekeepingBox';

type Flag = { key: string; enabled: boolean; note: string | null; updated_at: string };
type Build = { id: string; name: string; owner: string; model: string | null; building_since: string; minutes: number };
const FLAG_TEXT: Record<string, [string, string, string, string]> = {
  builds_paused: ['إيقاف البناء بالذكاء الاصطناعي', 'Pause AI builds', 'يمنع بدء أي بناء أو تعديل جديد بالمحادثة للعملاء، ويرى العميل رسالة صيانة دون خصم نجوم. المسؤولون يستطيعون البناء.', 'Stops new builds and chat edits for customers; they see a maintenance note and are not charged. Admins can still build.'],
  studio_paused: ['إيقاف الحفظ من المحرر', 'Pause editor saves', 'يمنع حفظ التعديلات من المحرر البصري ومحرر الكود وتعديل النصوص.', 'Stops saving from the visual editor, the code editor and text edits.'],
  imports_paused: ['إيقاف الاستيراد من رابط', 'Pause imports', 'يمنع استيراد موقع من رابط خارجي.', 'Stops importing a site from an outside link.'],
  mcp_paused: ['إيقاف موصل نجم (MCP)', 'Pause the Najm connector (MCP)', 'يرد موصل نجم على كل الطلبات برسالة صيانة.', 'The Najm connector answers every request with a maintenance note.'],
};

/** Operations: switches that pause parts of Najm, and the builds running now. */
export function OpsBox({ owner }: { owner: boolean }) {
  const { t } = useUI();
  const [flags, setFlags] = useState<Flag[] | null>(null);
  const [builds, setBuilds] = useState<Build[] | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [err, setErr] = useState(''); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState('');
  const load = useCallback(async () => {
    setErr('');
    const s = sb();
    const [f, b] = await Promise.all([s.rpc('najm_admin_flags'), s.rpc('najm_admin_builds')]);
    if (f.error) { setErr(t('تعمل هذه الصفحة بعد تحديث قاعدة البيانات.', 'Needs the database update.')); setFlags([]); } else setFlags((f.data as Flag[]) || []);
    setBuilds(b.error ? [] : (b.data as Build[]) || []);
  }, [t]);
  useEffect(() => { load(); const iv = setInterval(load, 30_000); return () => clearInterval(iv); }, [load]);

  async function toggle(f: Flag) {
    if (!owner || busy) return;
    const on = !f.enabled;
    if (on && !confirm(t(`تشغيل «${FLAG_TEXT[f.key]?.[0] || f.key}» يؤثر على كل العملاء فوراً. متابعة؟`, `Turning on “${FLAG_TEXT[f.key]?.[1] || f.key}” affects every customer right away. Continue?`))) return;
    setBusy(f.key); setMsg('');
    const { error } = await sb().rpc('najm_admin_set_flag', { p_key: f.key, p_enabled: on, p_note: notes[f.key] || f.note || null });
    setBusy('');
    if (error) { setErr(t('تعذّر التغيير.', 'Could not change it.')); return; }
    setMsg(on ? t('شُغّل المفتاح، ويُطبَّق على الطلبات الجديدة فوراً.', 'Switched on; new requests see it right away.') : t('أُطفئ المفتاح، وعاد العمل طبيعياً.', 'Switched off; things are back to normal.'));
    load();
  }
  async function release(b: Build) {
    if (busy) return;
    if (!confirm(t(`تحرير بناء «${b.name}»؟ إن كان ما زال يعمل فسيتوقف.`, `Release the build of “${b.name}”? If it is still running it will stop.`))) return;
    setBusy(b.id); setMsg('');
    const { error } = await sb().rpc('najm_admin_release_build', { p_project: b.id });
    setBusy('');
    if (error) { setErr(/NOT_STUCK/.test(error.message) ? t('يُحرَّر البناء بعد 10 دقائق من بدئه فقط.', 'A build can be released only after 10 minutes.') : t('تعذّر التحرير.', 'Could not release it.')); return; }
    setMsg(t('حُرّر البناء، ويستطيع صاحبه البدء من جديد.', 'Released; its owner can build again.')); load();
  }

  const on = (flags || []).filter((f) => f.enabled).length;
  const stuck = (builds || []).filter((b) => b.minutes >= 10).length;
  return (
    <>
      <ResourcesBox owner={owner} />
      <HousekeepingBox owner={owner} />
      <div className="card">
        <div className="ad-tools"><b>{t('مفاتيح التشغيل', 'Feature switches')}</b><button className="btn btn-ghost sm" onClick={load}>{t('حدّث', 'Refresh')}</button></div>
        <p className="muted">{on ? t(`${on} مفتاح مشغّل الآن، والجزء المرتبط به متوقف للعملاء.`, `${on} switch(es) on now; that part is paused for customers.`) : t('كل أجزاء نجم تعمل. استخدم هذه المفاتيح عند عطل لدى مزود أو أثناء صيانة. كل تغيير يُسجَّل في سجل الإجراءات.', 'Every part of Najm is running. Use these during a provider outage or maintenance. Every change is written to the action log.')}{!owner && ' ' + t('تغيير المفاتيح لمالك المنصة فقط.', 'Only the platform owner can change them.')}</p>
        {err && <div className="err">{err}</div>}
        {msg && <div className="ok">{msg}</div>}
        {flags === null ? <p className="muted">{t('جارٍ التحميل…', 'Loading…')}</p> : (
          <div className="ops-flags">{flags.map((f) => { const x = FLAG_TEXT[f.key]; return (
            <div key={f.key} className={'ops-flag' + (f.enabled ? ' on' : '')}>
              <div><b>{x ? t(x[0], x[1]) : f.key}</b><span className="muted">{x ? t(x[2], x[3]) : ''}</span>
                {owner && <input className="input" dir="auto" maxLength={200} placeholder={t('سبب مختصر (اختياري)', 'Short reason (optional)')} value={notes[f.key] ?? f.note ?? ''} onChange={(e) => setNotes((n) => ({ ...n, [f.key]: e.target.value }))} />}
                {!owner && f.note && <small className="muted" dir="auto">{f.note}</small>}
                <small className="muted">{t('آخر تغيير', 'Last change')}: {new Date(f.updated_at).toLocaleString('en-GB')}</small></div>
              <button className={'btn sm ' + (f.enabled ? 'btn-dark' : 'btn-ghost')} disabled={!owner || busy === f.key} onClick={() => toggle(f)} aria-pressed={f.enabled}>{f.enabled ? t('مشغّل · أطفئه', 'On · turn off') : t('مطفأ · شغّله', 'Off · turn on')}</button>
            </div>); })}</div>)}
      </div>
      <div className="card">
        <div className="ad-tools"><b>{t('طابور البناء', 'Build queue')}</b><span className="muted">{t('يتحدّث كل 30 ثانية', 'Refreshes every 30 seconds')}</span></div>
        <p className="muted">{builds && builds.length ? (stuck ? t(`${builds.length} بناء جارٍ، منها ${stuck} تجاوز 10 دقائق وقد يكون عالقاً.`, `${builds.length} running, ${stuck} past 10 minutes and maybe stuck.`) : t(`${builds.length} بناء جارٍ الآن.`, `${builds.length} running now.`)) : t('لا يوجد بناء جارٍ الآن.', 'Nothing is building right now.')}</p>
        {builds && builds.length > 0 && (
          <div style={{ overflowX: 'auto' }}><table className="table">
            <thead><tr><th>{t('المشروع', 'Project')}</th><th>{t('النموذج', 'Model')}</th><th>{t('بدأ', 'Started')}</th><th>{t('المدة', 'Running')}</th><th /></tr></thead>
            <tbody>{builds.map((b) => (
              <tr key={b.id}><td dir="auto">{b.name}</td><td dir="ltr">{b.model || '—'}</td><td>{new Date(b.building_since).toLocaleTimeString('en-GB')}</td>
                <td style={{ color: b.minutes >= 10 ? 'var(--danger, #d33)' : undefined, fontWeight: 600 }}>{t(`${b.minutes} دقيقة`, `${b.minutes} min`)}</td>
                <td>{b.minutes >= 10 && <button className="btn btn-ghost sm" disabled={busy === b.id} onClick={() => release(b)}>{t('حرّره', 'Release')}</button>}</td></tr>))}</tbody>
          </table></div>)}
      </div>
    </>
  );
}
