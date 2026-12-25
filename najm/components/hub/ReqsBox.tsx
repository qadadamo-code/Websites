'use client';
import { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useUI } from '@/components/providers';
import { DirectionCards } from '@/components/DirectionCards';
import { DIRECTIONS } from '@/lib/directions';
import '@/components/directions.css';
import './hub.css';

/** The requirements page: the lasting rules Najm checks on every build and edit, and the chosen design direction, editable by the owner and editors. */
export function ReqsBox({ projectId }: { projectId: string }) {
  const { t } = useUI();
  const [reqs, setReqs] = useState<string[] | null>(null); const [orig, setOrig] = useState('');
  const [dir, setDir] = useState<string | null>(null); const [origDir, setOrigDir] = useState<string | null>(null);
  const [canEdit, setCanEdit] = useState(false); const [busy, setBusy] = useState(false);
  const [hist, setHist] = useState<{ at: string; by: 'owner' | 'najm'; reqs: string[] }[]>([]); const [showHist, setShowHist] = useState(false);
  const [msg, setMsg] = useState(''); const [err, setErr] = useState(''); const [add, setAdd] = useState('');
  const load = useCallback(async () => {
    const r = await fetch('/api/reqs?project=' + projectId, { cache: 'no-store' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setErr(t('تعذّر تحميل المتطلبات.', 'Could not load the requirements.')); setReqs([]); return; }
    setReqs(j.reqs || []); setOrig(JSON.stringify(j.reqs || [])); setDir(j.dir || null); setOrigDir(j.dir || null); setCanEdit(!!j.canEdit); setHist(j.hist || []);
  }, [projectId, t]);
  useEffect(() => { load(); }, [load]);
  const list = reqs || [];
  const dirty = JSON.stringify(list.map((x) => x.trim()).filter(Boolean)) !== orig || dir !== origDir;
  const set = (i: number, v: string) => setReqs(list.map((x, k) => (k === i ? v : x)));
  const move = (i: number, d: -1 | 1) => { const j = i + d; if (j < 0 || j >= list.length) return; const n = [...list]; [n[i], n[j]] = [n[j], n[i]]; setReqs(n); };
  function addOne() { const v = add.trim(); if (!v || list.length >= 24) return; setReqs([...list, v.slice(0, 220)]); setAdd(''); }
  async function save() {
    setBusy(true); setMsg(''); setErr('');
    const r = await fetch('/api/reqs', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ projectId, reqs: list.map((x) => x.trim()).filter(Boolean), dir }) });
    const j = await r.json().catch(() => ({})); setBusy(false);
    if (!r.ok) return setErr(j.error === 'BUSY' ? t('نجم يبني المشروع الآن. احفظ بعد انتهائه.', 'Najm is building now. Save after it finishes.') : j.error === 'EDITORS_ONLY' ? t('تعديل المتطلبات لصاحب المشروع والمحرّرين فقط.', 'Only the owner and editors can change requirements.') : t('تعذّر الحفظ.', 'Could not save.'));
    setReqs(j.reqs || []); setOrig(JSON.stringify(j.reqs || [])); setDir(j.dir || null); setOrigDir(j.dir || null); setHist(j.hist || []);
    setMsg(t('حُفظت. يلتزم بها نجم من البناء أو التعديل التالي.', 'Saved. Najm follows them from the next build or edit.'));
  }
  if (!reqs) return <div className="card dm"><p className="muted">{t('جارٍ التحميل…', 'Loading…')}</p></div>;
  return (
    <div className="card dm">
      <h3>{t('متطلبات المشروع', 'Project requirements')}</h3>
      <p className="muted">{t('هذه القواعد الثابتة التي يتأكد منها نجم في كل بناء وتعديل: من يرى ماذا، وما لا يظهر أبداً، والأسماء والعملات وطريقة الحساب. يضيف نجم إليها تلقائياً ما تطلبه في المحادثة، وتستطيع هنا تعديلها أو حذفها أو إضافة غيرها. اكتبها بالعربية أو الإنجليزية.', 'The lasting rules Najm checks on every build and edit: who sees what, what never appears, names, currencies and calculations. Najm adds what you ask for in the chat; here you can edit, remove or add them, in Arabic or English.')}</p>
      {list.length === 0 && <p className="muted">{t('لا توجد متطلبات بعد. أضف أول قاعدة بالأسفل، أو اكتبها لنجم في المحادثة.', 'No requirements yet. Add the first rule below, or tell Najm in the chat.')}</p>}
      <ol className="rq-list">{list.map((r, i) => (
        <li key={i}>
          <span className="rq-n">{i + 1}</span>
          <textarea className="input" dir="auto" rows={2} maxLength={220} value={r} disabled={!canEdit} onChange={(e) => set(i, e.target.value)} aria-label={t('متطلب', 'Requirement') + ' ' + (i + 1)} />
          {canEdit && <span className="rq-acts">
            <button className="chip" disabled={i === 0} onClick={() => move(i, -1)} aria-label="up"><ArrowUp size={13} /></button>
            <button className="chip" disabled={i === list.length - 1} onClick={() => move(i, 1)} aria-label="down"><ArrowDown size={13} /></button>
            <button className="chip" onClick={() => setReqs(list.filter((_, k) => k !== i))} aria-label={t('حذف', 'Delete')}><Trash2 size={13} /></button>
          </span>}
        </li>))}</ol>
      {canEdit && list.length < 24 && (
        <form className="dm-find" onSubmit={(e) => { e.preventDefault(); addOne(); }}>
          <input className="input" dir="auto" maxLength={220} value={add} onChange={(e) => setAdd(e.target.value)} placeholder={t('مثال: الأسعار بالجنيه المصري دائماً، والموظف لا يرى أرباح المحل', 'e.g. Prices always in EGP; staff never see the shop profit')} />
          <button className="btn btn-ghost" disabled={!add.trim()}><Plus size={14} />{t('أضف', 'Add')}</button>
        </form>)}
      {hist.length > 0 && (<div className="rq-hist">
        <button className="btn btn-ghost sm" onClick={() => setShowHist((x) => !x)}>{showHist ? t('إخفاء النسخ السابقة', 'Hide earlier versions') : t(`النسخ السابقة (${hist.length})`, `Earlier versions (${hist.length})`)}</button>
        {showHist && <ul>{hist.map((h, i) => (
          <li key={h.at + i}><span className="muted">{new Date(h.at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })} · {h.by === 'owner' ? t('قبل تعديلك', 'before your edit') : t('قبل تحديث نجم', 'before a Najm update')} · {t(`${h.reqs.length} بنداً`, `${h.reqs.length} items`)}</span>
            <small dir="auto">{h.reqs.slice(0, 3).join(' · ')}{h.reqs.length > 3 ? ' …' : ''}</small>
            {canEdit && <button className="chip" onClick={() => { setReqs([...h.reqs]); setMsg(t('استُرجعت هذه النسخة. اضغط «احفظ» لاعتمادها.', 'Version restored. Press Save to keep it.')); }}>{t('استرجاع', 'Restore')}</button>}</li>))}</ul>}
      </div>)}
      <h3 style={{ marginTop: 18 }}>{t('اتجاه التصميم', 'Design direction')}</h3>
      <p className="muted">{t('الشكل العام الذي يحافظ عليه نجم في كل تعديل. تغييره يظهر في التعديل التالي، ولإعادة التصميم كاملاً بالاتجاه الجديد اطلب ذلك من نجم في المحادثة.', 'The overall look Najm keeps on every edit. A change shows from the next edit; to redesign the whole site in the new direction, ask Najm in the chat.')}</p>
      {canEdit ? <DirectionCards list={DIRECTIONS} value={dir} onPick={setDir} t={t} compact /> : <p>{dir ? t(DIRECTIONS.find((d) => d.id === dir)?.ar || '', DIRECTIONS.find((d) => d.id === dir)?.en || '') : t('نجم يختار', 'Najm chooses')}</p>}
      {msg && <div className="ok">{msg}</div>}
      {err && <div className="err">{err}</div>}
      {canEdit && <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 10 }}><button className="btn btn-dark" disabled={!dirty || busy} onClick={save}>{busy ? t('جارٍ الحفظ…', 'Saving…') : t('احفظ', 'Save')}</button></div>}
    </div>
  );
}
