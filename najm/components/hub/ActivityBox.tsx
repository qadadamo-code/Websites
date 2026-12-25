'use client';
import { useCallback, useEffect, useState } from 'react';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import './hub.css';

type A = { at: string; who: string | null; action: string; detail: string | null };

const LABELS: Record<string, [string, string]> = {
  v_build: ['بنى الموقع', 'Built the site'], v_edit: ['عدّل بالمحادثة', 'Edited in chat'], v_fix: ['أصلح خطأ', 'Fixed an error'],
  v_visual: ['عدّل في الاستوديو', 'Edited in Studio'], v_manual: ['عدّل نصاً يدوياً', 'Edited text by hand'], v_code: ['عدّل الكود', 'Edited the code'],
  v_restore: ['استرجع نسخة', 'Restored a version'], v_draft: ['أنشأ مسودة', 'Made a draft'], publish: ['نشر الموقع', 'Published the site'], unpublish: ['أوقف النشر', 'Unpublished the site'],
  rename: ['غيّر الاسم إلى', 'Renamed to'], domain: ['غيّر النطاق', 'Changed the domain'], transfer: ['نقل الملكية', 'Transferred ownership'],
  archive: ['أرشف المشروع', 'Archived the project'], unarchive: ['أعاد المشروع من الأرشيف', 'Restored from archive'],
  member_add: ['أضاف عضواً', 'Added a member'], member_remove: ['أزال عضواً', 'Removed a member'], member_role: ['غيّر دور عضو', 'Changed a member role'],
  file: ['حفظ ملفاً', 'Saved a file'], data_insert: ['أضاف سجلاً', 'Added a record'], data_update: ['عدّل سجلاً', 'Updated a record'], data_delete: ['حذف سجلاً', 'Deleted a record'],
};

/** Team activity for one project: builds, edits, publishing, members, files and data, newest first. */
export function ActivityBox({ projectId }: { projectId: string }) {
  const { t, day } = useUI();
  const [list, setList] = useState<A[]>([]); const [off, setOff] = useState(false); const [more, setMore] = useState(false); const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<'all' | 'site' | 'team' | 'data'>('all');
  const load = useCallback(async (before?: string) => {
    setBusy(true);
    const { data, error } = await sb().rpc('najm_project_activity', { p_project: projectId, p_before: before ?? null });
    setBusy(false);
    if (error) { if (!before) setOff(true); return; }
    const rows = (data as A[]) || [];
    setList((x) => (before ? [...x, ...rows] : rows)); setMore(rows.length >= 60);
  }, [projectId]);
  useEffect(() => { load(); }, [load]);
  if (off) return null;
  const shown = list.filter((a) => filter === 'all' || (filter === 'data' ? a.action.startsWith('data_') : filter === 'team' ? a.action.startsWith('member_') || a.action === 'transfer' : !a.action.startsWith('data_') && !a.action.startsWith('member_')));
  return (
    <div className="card dm-card" style={{ marginTop: 16 }}>
      <h3>{t('سجل النشاط', 'Activity log')}</h3>
      <p className="muted">{t('من بنى أو عدّل أو نشر، ومن أُضيف إلى الفريق أو أُزيل، وتعديلات البيانات والملفات. يبقى السجل بعد حذف النسخ القديمة، حتى آخر 1000 حدث.', 'Who built, edited or published, who joined or left the team, and data and file changes. Kept after old versions are pruned, up to the latest 1,000 events.')}</p>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '8px 0' }}>
        {([['all', 'الكل', 'All'], ['site', 'الموقع', 'Site'], ['team', 'الفريق', 'Team'], ['data', 'البيانات', 'Data']] as const).map(([k, ar, en]) => (
          <button key={k} className={filter === k ? 'btn btn-dark sm' : 'btn btn-ghost sm'} onClick={() => setFilter(k)}>{t(ar, en)}</button>
        ))}
      </div>
      {shown.length ? (
        <ul className="dm-list">{shown.map((a, i) => {
          const l = LABELS[a.action] || (a.action.startsWith('v_') ? ['عدّل الموقع', 'Changed the site'] : [a.action, a.action]);
          return <li key={i} style={{ display: 'block' }}>
            <b>{t(l[0], l[1])}</b>{a.detail ? <span dir="auto"> · {a.detail}</span> : null}
            <div className="muted" style={{ fontSize: 12 }}><span dir="ltr">{a.who || t('تلقائي', 'Automatic')}</span> · {day(a.at, true)}</div>
          </li>;
        })}</ul>
      ) : <p className="muted">{busy ? t('جارٍ التحميل…', 'Loading…') : t('لا نشاط مسجّل بعد. يبدأ التسجيل من الآن.', 'No activity recorded yet. Recording starts now.')}</p>}
      {more && <button className="btn btn-ghost sm" disabled={busy} onClick={() => load(list[list.length - 1]?.at)}>{t('أقدم', 'Older')}</button>}
    </div>
  );
}
