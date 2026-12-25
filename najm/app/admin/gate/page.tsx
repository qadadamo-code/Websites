'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Header } from '@/components/Header';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';

type Stats = {
  days: number; total: number; by_verdict: Record<string, number>;
  by_channel: { channel: string; runs: number; saved: number; missed: number }[];
  by_engine: { engine: string; target: string; runs: number }[];
  by_craft: { craft: string | null; runs: number; with_problems: number; needs_avg: number | null }[];
  problems: { id: string; runs: number }[];
};
const VERDICT: Record<string, [string, string]> = { save: ['حُفظ', 'Saved'], draft: ['مسودة', 'Draft'], reject: ['رُفض', 'Rejected'], no_change: ['بلا تغيير', 'No change'] };
const CHANNEL: Record<string, [string, string]> = { web: ['الموقع', 'Web'], wa: ['واتساب', 'WhatsApp'], mcp: ['MCP', 'MCP'] };

/** What the quality gate decided for every build and edit (schema v87): counts only, no page or request text. */
export default function AdminGate() {
  const { t } = useUI();
  const [days, setDays] = useState(30);
  const [st, setSt] = useState<Stats | null>(null);
  const [state, setState] = useState<'load' | 'ok' | 'denied'>('load');
  const load = useCallback(async () => {
    const { data, error } = await sb().rpc('najm_admin_gate_stats', { p_days: days });
    if (error || !data) { setState('denied'); return; }
    setSt(data as Stats); setState('ok');
  }, [days]);
  useEffect(() => { load(); }, [load]);
  const pct = (n: number, of: number) => (of ? Math.round((n / of) * 100) + '%' : '0%');

  return (
    <>
      <Header minimal />
      <main className="wrap" style={{ paddingBottom: 60 }}>
        <p><Link href="/admin" className="btn btn-ghost sm">{t('رجوع للوحة الإدارة', 'Back to admin')}</Link></p>
        <h1 style={{ fontSize: 24, margin: '12px 0 4px' }}>{t('نتائج بوابة الجودة', 'Quality gate results')}</h1>
        <p className="muted">{t('قرار البوابة لكل بناء أو تعديل من الموقع وواتساب وMCP. أعداد فقط، بلا نص الطلب ولا الصفحة.', 'The gate verdict for every build or edit from the web, WhatsApp and MCP. Counts only, no request or page text.')}</p>
        {state === 'denied' && <div className="card" style={{ padding: 16 }}>{t('هذه الصفحة للمدير فقط.', 'This page is for admins only.')}</div>}
        {state === 'ok' && st && (
          <>
            <div style={{ display: 'flex', gap: 8, margin: '12px 0' }}>
              {[7, 30, 90].map((d) => <button key={d} className={'btn sm ' + (days === d ? 'btn-primary' : 'btn-ghost')} onClick={() => setDays(d)}>{t(`آخر ${d} يوماً`, `Last ${d} days`)}</button>)}
            </div>
            {st.total === 0 ? <div className="card" style={{ padding: 16 }}>{t('لا بناء ولا تعديل مسجَّل في هذه المدة بعد.', 'No build or edit recorded in this period yet.')}</div> : (
              <div style={{ display: 'grid', gap: 12 }}>
                <div className="card" style={{ padding: 16 }}>
                  <b>{t('القرارات', 'Verdicts')}</b> <span className="muted">({st.total})</span>
                  <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', marginTop: 8 }}>
                    {Object.entries(st.by_verdict).map(([k, n]) => <div key={k}><div style={{ fontSize: 22, fontWeight: 800 }}>{n}</div><div className="muted sm">{VERDICT[k] ? t(VERDICT[k][0], VERDICT[k][1]) : k} · {pct(n, st.total)}</div></div>)}
                  </div>
                </div>
                <div className="card" style={{ padding: 16, overflowX: 'auto' }}>
                  <b>{t('حسب القناة', 'By channel')}</b>
                  <table style={{ width: '100%', marginTop: 8 }}><thead><tr><th style={{ textAlign: 'start' }}>{t('القناة', 'Channel')}</th><th>{t('المرات', 'Runs')}</th><th>{t('حُفظ', 'Saved')}</th><th>{t('تعديلات لم توضع', 'Unplaced edits')}</th></tr></thead><tbody>
                    {st.by_channel.map((c) => <tr key={c.channel}><td>{CHANNEL[c.channel] ? t(CHANNEL[c.channel][0], CHANNEL[c.channel][1]) : c.channel}</td><td style={{ textAlign: 'center' }}>{c.runs}</td><td style={{ textAlign: 'center' }}>{c.saved} ({pct(c.saved, c.runs)})</td><td style={{ textAlign: 'center' }}>{c.missed}</td></tr>)}
                  </tbody></table>
                </div>
                <div className="card" style={{ padding: 16, overflowX: 'auto' }}>
                  <b>{t('حسب نسخة دليل الصنعة', 'By craft guide version')}</b>
                  <table style={{ width: '100%', marginTop: 8 }}><thead><tr><th style={{ textAlign: 'start' }}>{t('النسخة', 'Version')}</th><th>{t('المرات', 'Runs')}</th><th>{t('فيها مشكلة جديدة', 'With a new problem')}</th><th>{t('متوسط ما ينتظر المالك', 'Avg. items waiting on the owner')}</th></tr></thead><tbody>
                    {st.by_craft.map((c) => <tr key={c.craft || '-'}><td dir="ltr" style={{ textAlign: 'start' }}>{c.craft || '-'}</td><td style={{ textAlign: 'center' }}>{c.runs}</td><td style={{ textAlign: 'center' }}>{c.with_problems} ({pct(c.with_problems, c.runs)})</td><td style={{ textAlign: 'center' }}>{c.needs_avg ?? '-'}</td></tr>)}
                  </tbody></table>
                </div>
                <div className="card" style={{ padding: 16 }}>
                  <b>{t('المحرك', 'Engine')}</b>
                  {st.by_engine.map((e) => <div key={e.engine + e.target} className="muted" dir="ltr" style={{ textAlign: 'start' }}>{e.engine}{e.target !== e.engine ? ` (target ${e.target})` : ''}: {e.runs}</div>)}
                </div>
                <div className="card" style={{ padding: 16 }}>
                  <b>{t('أكثر المشكلات الجديدة تكراراً', 'Most frequent new problems')}</b>
                  {st.problems.length === 0 ? <p className="muted">{t('لا مشكلات مسجَّلة.', 'No problems recorded.')}</p> : st.problems.map((p) => <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}><span dir="ltr">{p.id}</span><span>{p.runs}</span></div>)}
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </>
  );
}
