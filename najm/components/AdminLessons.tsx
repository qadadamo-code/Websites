'use client';
import { useCallback, useEffect, useState } from 'react';
import { sb } from '@/lib/supabase/client';
import { useUI } from './providers';

type Row = { id: number; kind: string; phrase: string; meaning: string; lang: string | null; hits: number; users: string[]; approved: boolean; disabled: boolean; updated_at: string };
const KIND: Record<string, [string, string]> = { term: ['مصطلح', 'Term'], dialect: ['لهجة', 'Dialect'], intent: ['مقصد', 'Intent'] };

/** What Najm learned from owners' wording. A lesson is used once an admin approves it, or after two different accounts used the same expression. */
export function AdminLessons() {
  const { t } = useUI();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [filter, setFilter] = useState<'all' | 'wait' | 'on' | 'off'>('all');
  const load = useCallback(async () => {
    const { data } = await sb().from('najm_lessons').select('id,kind,phrase,meaning,lang,hits,users,approved,disabled,updated_at').order('updated_at', { ascending: false }).limit(500);
    setRows((data as Row[]) || []);
  }, []);
  useEffect(() => { load(); }, [load]);
  const set = async (r: Row, patch: Partial<Row>) => {
    setRows((x) => (x || []).map((y) => (y.id === r.id ? { ...y, ...patch } : y)));
    await sb().from('najm_lessons').update(patch).eq('id', r.id);
  };
  const del = async (r: Row) => { setRows((x) => (x || []).filter((y) => y.id !== r.id)); await sb().from('najm_lessons').delete().eq('id', r.id); };
  const active = (r: Row) => !r.disabled && (r.approved || (r.users?.length || 0) >= 2);
  const list = (rows || []).filter((r) => filter === 'all' || (filter === 'on' && active(r)) || (filter === 'off' && r.disabled) || (filter === 'wait' && !active(r) && !r.disabled));
  return (
    <div className="card" style={{ overflowX: 'auto' }}>
      <div className="ad-tools">
        <b>{t('ما تعلّمه نجم', 'What Najm learned')}</b>
        <span className="muted">{t('تعابير عامة فقط، بلا أسماء أو أرقام أو روابط. يُستخدم الدرس بعد اعتمادك، أو بعد وروده من حسابين مختلفين.', 'General expressions only, no names, numbers or links. A lesson is used after you approve it, or once two different accounts used it.')} {t('«ميزة تخصص» = ميزة طلبها صاحب نشاط من تخصص معيّن، ويقترحها نجم على أصحاب التخصص نفسه.', '“Trade feature” = a feature an owner of a given trade asked for; Najm offers it to owners of the same trade.')}</span>
      </div>
      <div className="seg" style={{ margin: '0 12px 12px' }}>
        {([['all', 'الكل', 'All'], ['wait', 'بانتظار الاعتماد', 'Waiting'], ['on', 'مستخدَم', 'In use'], ['off', 'موقوف', 'Off']] as const).map(([k, ar, en]) => <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{t(ar, en)}</button>)}
      </div>
      {rows === null ? <p className="muted" style={{ padding: 12 }}>{t('جارٍ التحميل…', 'Loading…')}</p> : list.length === 0 ? <p className="muted" style={{ padding: 12 }}>{t('لا توجد دروس هنا بعد. تُضاف تلقائياً مع كل طلب جديد.', 'Nothing here yet. Lessons are added automatically with each new request.')}</p> : (
        <table className="table"><thead><tr><th>{t('النوع', 'Kind')}</th><th>{t('التعبير', 'Expression')}</th><th>{t('المعنى', 'Meaning')}</th><th>{t('اللغة', 'Lang')}</th><th>{t('مرات', 'Hits')}</th><th>{t('حسابات', 'Accounts')}</th><th>{t('الحالة', 'Status')}</th><th /></tr></thead>
          <tbody>{list.map((r) => (
            <tr key={r.id}>
              <td>{r.phrase.startsWith('trade ') ? t('ميزة تخصص', 'Trade feature') : KIND[r.kind] ? t(KIND[r.kind][0], KIND[r.kind][1]) : r.kind}</td>
              <td dir="auto"><b>{r.phrase}</b></td>
              <td dir="auto">{r.meaning}</td>
              <td dir="ltr">{r.lang || '—'}</td>
              <td>{r.hits}</td>
              <td>{r.users?.length || 0}</td>
              <td>{r.disabled ? t('موقوف', 'Off') : active(r) ? t('مستخدَم', 'In use') : t('بانتظار الاعتماد', 'Waiting')}</td>
              <td style={{ whiteSpace: 'nowrap' }}>
                {!r.approved && !r.disabled && <button className="ab-link" onClick={() => set(r, { approved: true })}>{t('اعتماد', 'Approve')}</button>}{' '}
                <button className="ab-link" onClick={() => set(r, { disabled: !r.disabled })}>{r.disabled ? t('تفعيل', 'Enable') : t('إيقاف', 'Disable')}</button>{' '}
                <button className="ab-link" onClick={() => del(r)}>{t('حذف', 'Delete')}</button>
              </td>
            </tr>))}</tbody></table>)}
    </div>
  );
}
