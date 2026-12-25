'use client';
import { useCallback, useEffect, useState } from 'react';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import './hub.css';

type Log = { id: number; action: 'granted' | 'revoked' | 'viewed'; at: string };

/** The owner lets Najm support look at this project for a few hours, sees every look, and can end it at any time. */
export function SupportAccessBox({ projectId }: { projectId: string }) {
  const { t } = useUI();
  const [until, setUntil] = useState<string | null>(null); const [log, setLog] = useState<Log[]>([]); const [off, setOff] = useState(false);
  const [hours, setHours] = useState(24); const [reason, setReason] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const load = useCallback(async () => {
    const [{ data: g, error }, { data: l }] = await Promise.all([
      sb().from('najm_support_grants').select('expires_at').eq('project_id', projectId).maybeSingle(),
      sb().from('najm_support_log').select('id,action,at').eq('project_id', projectId).order('at', { ascending: false }).limit(20),
    ]);
    if (error) { setOff(true); return; }
    setUntil(g && new Date(g.expires_at) > new Date() ? g.expires_at : null); setLog((l as Log[]) || []);
  }, [projectId]);
  useEffect(() => { load(); }, [load]);
  async function grant() {
    setBusy(true); setErr('');
    const { error } = await sb().rpc('najm_support_grant', { p_project: projectId, p_hours: hours, p_reason: reason.trim() || null });
    setBusy(false); if (error) return setErr(t('تعذّر السماح. السماح لصاحب المشروع فقط.', 'Could not allow it. Only the project owner can.'));
    setReason(''); load();
  }
  async function revoke() { setBusy(true); await sb().rpc('najm_support_revoke', { p_project: projectId }); setBusy(false); load(); }
  if (off) return null;
  const A: Record<Log['action'], [string, string]> = { granted: ['سمحتَ للدعم', 'You allowed support'], revoked: ['أنهيتَ السماح', 'You ended access'], viewed: ['اطّلع فريق الدعم', 'Support looked'] };
  return (
    <div className="card dm">
      <h3>{t('السماح لفريق دعم نجم بالاطلاع', 'Let Najm support look')}</h3>
      <p className="muted">{t('إن احتجت مساعدة في مشروعك، اسمح لفريق نجم بالاطلاع عليه لمدة محددة. الاطلاع للقراءة فقط، ولا يستطيع الفريق تعديل شيء أو رؤية كلمات السر والمفاتيح، ويُسجَّل كل اطلاع هنا.', 'If you need help, let the Najm team look at this project for a limited time. It is read-only: the team cannot change anything or see passwords and keys, and every look is logged here.')}</p>
      {until ? (
        <div className="ok" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <span>{t('مسموح حتى', 'Allowed until')} {new Date(until).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</span>
          <button className="btn btn-ghost sm" disabled={busy} onClick={revoke}>{t('أنهِ السماح الآن', 'End access now')}</button>
        </div>
      ) : (
        <form className="dm-find" onSubmit={(e) => { e.preventDefault(); grant(); }}>
          <input className="input" dir="auto" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('ما المشكلة؟ (اختياري)', 'What is the problem? (optional)')} />
          <select className="mb-role" value={hours} onChange={(e) => setHours(Number(e.target.value))} aria-label={t('المدة', 'Duration')}>{[2, 24, 72].map((h) => <option key={h} value={h}>{h === 2 ? t('ساعتان', '2 hours') : h === 24 ? t('يوم', '1 day') : t('3 أيام', '3 days')}</option>)}</select>
          <button className="btn btn-dark" disabled={busy}>{t('اسمح', 'Allow')}</button>
        </form>)}
      {err && <div className="err">{err}</div>}
      {log.length > 0 && <ul className="dm-list">{log.map((l) => <li key={l.id}><span>{t(...A[l.action])}</span><span className="dm-st">{new Date(l.at).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })}</span></li>)}</ul>}
    </div>
  );
}
