'use client';
import { useEffect, useState } from 'react';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';

type Conn = { id: string; client: string; scopes: string[]; created_at: string; last_used_at: string | null; calls: number; active: boolean; revoked_at: string | null; ends_at: string };

/** Account tab: the Claude connector (MCP). Shows the address to paste into Claude and every approved connection. */
export function ClaudeConnect() {
  const { t } = useUI();
  const [list, setList] = useState<Conn[] | null>(null);
  const [copied, setCopied] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const url = typeof window === 'undefined' ? '' : window.location.origin + '/api/mcp';

  async function load() {
    const { data, error } = await sb().rpc('najm_mcp_mine');
    setList(error ? [] : ((data || []) as Conn[]));
  }
  useEffect(() => { load(); }, []); // eslint-disable-line

  async function revoke(c: Conn) {
    if (!window.confirm(t(`إنهاء ربط «${c.client}»؟ سيتوقف وصوله إلى حسابك فوراً.`, `End the connection "${c.client}"? Its access stops at once.`))) return;
    const { error } = await sb().rpc('najm_mcp_revoke_mine', { p_id: c.id });
    setMsg(error ? { ok: false, text: t('تعذّر إنهاء الربط.', 'Could not end the connection.') } : { ok: true, text: t('انتهى الربط.', 'Connection ended.') });
    load();
  }

  return (
    <div className="card acc-card" style={{ marginBottom: 18 }}>
      <span className="eyebrow">MCP</span>
      <h2>{t('ربط نجم بـ Claude', 'Connect Najm to Claude')}</h2>
      <p className="muted">{t('أضف نجم موصّلاً في Claude، ثم اطلب منه بالكلام أن يقرأ مشاريعك أو يبني موقعاً أو يعدّله. يعمل على مشاريعك أنت فقط، وأي تعديل على موقع منشور يُحفظ مسودةً حتى تعتمدها.', 'Add Najm as a connector in Claude, then ask it in plain words to read your projects or build and edit a site. It works on your own projects only, and changes to a published site wait as a draft until you apply them.')}</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
        <input className="input" dir="ltr" readOnly value={url} style={{ flex: 1, minWidth: 240, fontFamily: 'ui-monospace,monospace', fontSize: 13 }} onFocus={(e) => e.target.select()} />
        <button type="button" className="btn btn-ghost" onClick={() => { navigator.clipboard.writeText(url); setCopied(true); }}>{copied ? t('نُسخ', 'Copied') : t('نسخ الرابط', 'Copy link')}</button>
      </div>
      <ol className="muted" style={{ marginTop: 12, paddingInlineStart: 20, lineHeight: 1.9 }}>
        <li>{t('في Claude افتح الإعدادات، ثم «الموصّلات» (Connectors)، ثم «إضافة موصّل مخصّص» (Add custom connector).', 'In Claude open Settings, then Connectors, then Add custom connector.')}</li>
        <li>{t('اكتب الاسم «نجم» والصق الرابط أعلاه، ثم اضغط «إضافة».', 'Name it Najm, paste the link above and press Add.')}</li>
        <li>{t('اضغط «اتصال» (Connect)، وسجّل دخولك إلى نجم ووافق على الربط.', 'Press Connect, sign in to Najm and approve.')}</li>
      </ol>
      {msg && <p className={msg.ok ? 'ab-msg' : 'err'} style={{ marginTop: 10 }}>{msg.text}</p>}
      {list && list.length > 0 && (
        <table className="table" style={{ marginTop: 14 }}>
          <thead><tr><th>{t('التطبيق', 'App')}</th><th>{t('الصلاحية', 'Access')}</th><th>{t('آخر استخدام', 'Last used')}</th><th /></tr></thead>
          <tbody>{list.map((c) => (
            <tr key={c.id} style={c.active ? undefined : { opacity: 0.55 }}>
              <td>{c.client}<br /><small className="muted">{new Date(c.created_at).toLocaleDateString('en-GB')}</small></td>
              <td>{c.scopes.includes('najm.write') ? t('قراءة وتعديل', 'Read and edit') : t('قراءة فقط', 'Read only')}</td>
              <td>{c.last_used_at ? new Date(c.last_used_at).toLocaleString('en-GB') : t('لم يُستخدم', 'Never')}</td>
              <td style={{ textAlign: 'end' }}>{c.active ? <button className="btn btn-ghost sm" onClick={() => revoke(c)}>{t('إنهاء الربط', 'Disconnect')}</button> : <span className="pill rejected">{t('منتهٍ', 'Ended')}</span>}</td>
            </tr>
          ))}</tbody>
        </table>
      )}
    </div>
  );
}
