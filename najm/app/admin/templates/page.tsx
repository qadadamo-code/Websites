'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Header } from '@/components/Header';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import { TEMPLATES, type Template } from '@/lib/templates';
import { tplBuilt, tplSlug } from '@/lib/tplBuilt';
import { SITES_ORIGIN } from '@/lib/env';

type Row = { id: string; slug: string; published: boolean; has: boolean; building_since: string | null };
type St = 'none' | 'built' | 'live' | 'run' | 'bad';

/** Najm's admin builds each ready template once as a real, complete site. Two run at a time; the page must stay open.
 *  Builds use the normal builder, cost no stars here, and are paid from the AI balance like any build. */
export default function AdminTemplates() {
  const { t } = useUI();
  const [ok, setOk] = useState<boolean | null>(null);
  const [rows, setRows] = useState<Record<string, Row>>({});
  const [run, setRun] = useState<Record<string, 'run' | 'bad'>>({});
  const [all, setAll] = useState(false);
  const stop = useRef(false); const uid = useRef('');
  const load = useCallback(async () => {
    const s = sb();
    const { data: u } = await s.auth.getUser();
    if (!u.user) { setOk(false); return; }
    uid.current = u.user.id;
    const { data: pf } = await s.from('najm_profiles').select('is_admin').eq('id', u.user.id).single();
    if (!pf?.is_admin) { setOk(false); return; }
    setOk(true);
    const { data } = await s.from('najm_projects').select('id,slug,published,building_since,updated_at').eq('owner', u.user.id).like('slug', 'tpl-%');
    const { data: withHtml } = await s.from('najm_projects').select('id').eq('owner', u.user.id).like('slug', 'tpl-%').not('html', 'is', null);
    const has = new Set((withHtml || []).map((x) => x.id));
    const map: Record<string, Row> = {};
    for (const r of (data || []) as { id: string; slug: string; published: boolean; building_since: string | null }[]) map[r.slug.slice(4)] = { id: r.id, slug: r.slug, published: r.published, has: has.has(r.id), building_since: r.building_since };
    setRows(map);
  }, []);
  useEffect(() => { load(); }, [load]);

  const state = (x: Template): St => run[x.id] || (rows[x.id]?.has ? (rows[x.id].published ? 'live' : 'built') : 'none');

  async function build(x: Template): Promise<boolean> {
    setRun((r) => ({ ...r, [x.id]: 'run' }));
    try {
      const s = sb();
      let pid = rows[x.id]?.id;
      if (!pid) {
        const { data, error } = await s.from('najm_projects').insert({ owner: uid.current, name: x.ar, prompt: x.prompt, kind: x.kind, slug: tplSlug(x.id) }).select('id').single();
        if (error || !data) throw new Error(error?.message || 'insert');
        pid = data.id as string;
      }
      const res = await fetch('/api/generate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ projectId: pid, model: 'auto' }) });
      if (!res.ok || !res.body) throw new Error('generate ' + res.status);
      const reader = res.body.getReader(); const dec = new TextDecoder(); let acc = '';
      while (true) { const { done, value } = await reader.read(); if (done) break; acc += dec.decode(value, { stream: true }); if (acc.length > 4000) acc = acc.slice(-4000); }
      if (!/<najm-cost>\d+/.test(acc) || /<najm-error>/.test(acc)) throw new Error('not finished');
      await new Promise((z) => setTimeout(z, 1500));
      const { error: pe } = await s.from('najm_projects').update({ published: true, published_at: new Date().toISOString() }).eq('id', pid);
      if (pe) throw new Error(pe.message);
      setRun((r) => { const n = { ...r }; delete n[x.id]; return n; });
      await load();
      return true;
    } catch (e) {
      console.error('template build', x.id, e);
      setRun((r) => ({ ...r, [x.id]: 'bad' }));
      await load();
      return false;
    }
  }

  async function buildAll() {
    stop.current = false; setAll(true);
    const todo = TEMPLATES.filter((x) => !rows[x.id]?.has);
    let i = 0;
    const worker = async () => { while (!stop.current && i < todo.length) { const x = todo[i++]; await build(x); } };
    await Promise.all([worker(), worker()]);
    setAll(false);
  }

  if (ok === null) return <><Header minimal /><main className="wrap"><p className="muted">…</p></main></>;
  if (!ok) return <><Header minimal /><main className="wrap"><p>{t('هذه الصفحة لإدارة نجم فقط.', 'This page is for Najm admins only.')}</p></main></>;
  const done = TEMPLATES.filter((x) => rows[x.id]?.has).length;
  const busy = Object.values(run).includes('run');
  return (
    <>
      <Header minimal />
      <main className="wrap atp">
        <h1>{t('بناء القوالب الجاهزة', 'Build the ready templates')}</h1>
        <p className="muted" style={{ lineHeight: 1.8, maxWidth: 760 }}>
          {t(`كل قالب يُبنى مرة واحدة موقعاً كاملاً حقيقياً بصوره ومحتواه، ثم يبدأ منه العملاء فوراً. اكتمل ${done} من ${TEMPLATES.length}. يُبنى قالبان في الوقت نفسه، ويستغرق كل قالب بضع دقائق، فاترك هذه الصفحة مفتوحة حتى ينتهي. البناء لا يخصم من نجومك، وكلفته الفعلية تُدفع من رصيد الذكاء الاصطناعي مثل أي بناء (تقدير: نحو 0.5 إلى 0.8 دولار للقالب).`,
            `Each template is built once as a complete real site, then customers start from it at once. ${done} of ${TEMPLATES.length} done. Two build at a time, a few minutes each, so keep this page open. It costs no stars; the real cost is paid from the AI balance like any build (estimate: about $0.5 to $0.8 per template).`)}
        </p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn btn-dark" disabled={busy || done === TEMPLATES.length} onClick={buildAll}>{all ? t('جارٍ البناء…', 'Building…') : t(`ابنِ القوالب غير المبنية (${TEMPLATES.length - done})`, `Build the missing templates (${TEMPLATES.length - done})`)}</button>
          {all && <button className="btn btn-ghost" onClick={() => { stop.current = true; }}>{t('توقف بعد القالبين الحاليين', 'Stop after the current two')}</button>}
          <Link href="/admin" className="btn btn-ghost">{t('رجوع للإدارة', 'Back to admin')}</Link>
        </div>
        <div className="atp-list">
          {TEMPLATES.map((x) => { const st = state(x); return (
            <div key={x.id} className="atp-i">
              <b title={x.ar}>{t(x.ar, x.en)}</b>
              <em className={st === 'run' ? 'run' : st === 'bad' ? 'bad' : st === 'none' ? '' : 'ok'}>{st === 'run' ? t('يُبنى الآن', 'Building') : st === 'bad' ? t('لم يكتمل', 'Failed') : st === 'live' ? (tplBuilt(x.id) ? t('معروض للعملاء', 'Shown to customers') : t('مبني، بانتظار المراجعة', 'Built, awaiting review')) : st === 'built' ? t('مبني', 'Built') : t('غير مبني', 'Not built')}</em>
              {rows[x.id]?.has && rows[x.id].published && <a className="btn btn-ghost sm" href={`${SITES_ORIGIN}/s/${tplSlug(x.id)}`} target="_blank" rel="noreferrer">{t('افتح', 'Open')}</a>}
              {rows[x.id]?.has && <Link className="btn btn-ghost sm" href={'/build/' + rows[x.id].id}>{t('عدّل', 'Edit')}</Link>}
              {st !== 'run' && !all && !rows[x.id]?.has && <button className="btn btn-ghost sm" disabled={busy} onClick={() => build(x)}>{st === 'bad' ? t('أعد المحاولة', 'Retry') : t('ابنِ', 'Build')}</button>}
            </div>); })}
        </div>
      </main>
    </>
  );
}
