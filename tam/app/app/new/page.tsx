'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Sparkles, Minus, Plus, Zap, CalendarClock, Info, ShieldAlert, Check } from 'lucide-react';
import { useApp, fmt } from '@/lib/ctx';
import { rpc, getToken } from '@/lib/api';
import { Top, TradeIcon, Spin, Sheet } from '@/components/ui';
import { Shots, Voice, type Shot } from '@/components/Media';
import { MapPick } from '@/components/Map';
import { useNeedLogin, Loading } from '@/components/guard';

type AI = { trade_id: string; title: string; description: string; severity: string; parts: string[]; est_min: number; est_max: number; safety: string };

function NewOrder() {
  const ok = useNeedLogin(); const sp = useSearchParams(); const router = useRouter();
  const { L, lang, trades, fail, toast } = useApp();
  const [step, setStep] = useState(0);
  const [trade, setTrade] = useState(sp.get('trade') || '');
  const [shots, setShots] = useState<Shot[]>([]); const [voice, setVoice] = useState<string | null>(null);
  const [title, setTitle] = useState(''); const [desc, setDesc] = useState('');
  const [ai, setAi] = useState<AI | null>(null); const [aiBusy, setAiBusy] = useState(false);
  const [loc, setLoc] = useState<{ lat: number; lng: number } | null>(null); const [addr, setAddr] = useState(''); const [addr2, setAddr2] = useState('');
  const [urgent, setUrgent] = useState(true); const [when, setWhen] = useState('');
  const [price, setPrice] = useState(0); const [hint, setHint] = useState<any>(null); const [busy, setBusy] = useState(false); const [pickT, setPickT] = useState(false);
  const tr = trades.find((t) => t.id === trade);
  const uploading = shots.some((s) => s.busy);

  useEffect(() => { if (tr && price < tr.min_price) setPrice(Math.max(tr.min_price, ai?.est_min ? Math.round(ai.est_min / 10) * 10 : tr.min_price)); }, [tr?.id]); // eslint-disable-line
  useEffect(() => { if (!trade) return; rpc('tam_price_hint', { p_trade: trade, p_lat: loc?.lat ?? null, p_lng: loc?.lng ?? null }, false).then(setHint).catch(() => {}); }, [trade, step === 2]); // eslint-disable-line

  async function diagnose() {
    const imgs = shots.filter((s) => s.kind === 'img' && s.remote).map((s) => s.remote);
    if (!imgs.length && desc.trim().length < 4) { toast(L('صوّر المشكلة أو اكتب وصف الأول', 'Add a photo or a description first')); return; }
    setAiBusy(true);
    try {
      const r = await fetch('/api/diagnose', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-tam-token': getToken() || '' },
        body: JSON.stringify({ images: imgs, text: desc, lang, trades: trades.map((t) => ({ id: t.id, en: t.en })) }) }).then((x) => x.json());
      if (!r.data) throw new Error(r.error);
      const d: AI = r.data; setAi(d);
      if (d.trade_id && !trade) setTrade(d.trade_id);
      if (!title) setTitle(d.title);
      if (!desc.trim()) setDesc(d.description);
    } catch { toast(L('التشخيص مش متاح دلوقتي، كمّل عادي', 'Diagnosis unavailable now, carry on')); } finally { setAiBusy(false); }
  }

  const can0 = !!trade && !uploading && (shots.length > 0 || desc.trim().length >= 4 || !!voice);
  const can1 = !!loc && (urgent || !!when);
  async function submit() {
    setBusy(true);
    try {
      const r = await rpc<{ id: string }>('tam_order_create', { p: {
        trade_id: trade, title: title || tr?.[lang] || '', description: desc, media: shots.filter((s) => s.remote).map((s) => s.remote),
        voice, ai, lat: loc!.lat, lng: loc!.lng, address: [addr, addr2].filter(Boolean).join(' - '), urgent, when_at: urgent ? null : new Date(when).toISOString(), offer_price: price } });
      router.replace(`/order/${r.id}`);
    } catch (e) { fail(e); setBusy(false); }
  }
  const stepTitle = [L('إيه المشكلة؟', "What's wrong?"), L('فين ومتى؟', 'Where and when?'), L('سعرك', 'Your price')][step];
  const sev = ai?.severity === 'urgent' ? ['bad', L('عاجل', 'Urgent')] : ai?.severity === 'medium' ? ['warn', L('متوسط', 'Medium')] : ['ok', L('بسيط', 'Minor')];
  if (!ok) return <Loading />;
  return (
    <main className="shell" style={{ paddingBottom: 130 }}>
      <Top back={step ? () => setStep(step - 1) : '/app'} title={stepTitle} right={<span className="pill num">{step + 1} / 3</span>} />
      <div className="steps" style={{ marginBottom: 16 }}>{[0, 1, 2].map((i) => <i key={i} className={i <= step ? 'on' : ''} />)}</div>

      {step === 0 && (
        <div className="col gap16">
          <button type="button" className="card row" onClick={() => setPickT(true)} style={{ textAlign: 'start' }}>
            <span className="trade" style={{ padding: 0, border: 0, background: 'none' }} aria-pressed={!!tr}><span className="ic"><TradeIcon name={tr?.icon} /></span></span>
            <div className="grow"><div className="tiny muted">{L('الصنعة', 'Trade')}</div><b>{tr ? (lang === 'ar' ? tr.ar : tr.en) : L('اختار، أو خلّي المساعد يعرفها من الصورة', 'Pick, or let the assistant tell from the photo')}</b></div>
          </button>
          <div className="field"><label>{L('صوّر المشكلة (لحد 6 صور أو فيديو)', 'Photos or video (up to 6)')}</label><Shots items={shots} setItems={setShots} /></div>
          <div className="field"><label htmlFor="d">{L('اوصفها بكلامك', 'Describe it')}</label>
            <textarea id="d" className="input" dir="auto" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder={L('مثلاً: المية بتنقط من تحت الحوض من امبارح', 'e.g. Water dripping under the sink since yesterday')} /></div>
          <Voice value={voice} onChange={setVoice} />
          <button type="button" className="btn line block" onClick={diagnose} disabled={aiBusy || uploading}>
            {aiBusy ? <Spin /> : <Sparkles size={18} color="var(--brand)" />}{L('شخّص المشكلة بالذكاء الاصطناعي', 'Diagnose with AI')}</button>
          {ai && (
            <div className="card col gap6" style={{ borderColor: 'color-mix(in srgb,var(--brand) 40%,transparent)' }}>
              <div className="row between"><b className="row gap6"><Sparkles size={16} color="var(--brand)" />{ai.title}</b><span className={`pill ${sev[0]}`}>{sev[1]}</span></div>
              <p className="small" style={{ margin: 0 }}>{ai.description}</p>
              {ai.parts?.length > 0 && <div className="row wrap gap4">{ai.parts.map((p, i) => <span key={i} className="pill">{p}</span>)}</div>}
              {ai.est_max > 0 && <span className="small muted num">{L('تقدير المصنعية', 'Labour estimate')}: {fmt(ai.est_min)} – {fmt(ai.est_max)} {L('ج', 'EGP')}</span>}
              {ai.safety && <span className="small row gap6" style={{ color: 'var(--bad)' }}><ShieldAlert size={15} />{ai.safety}</span>}
            </div>)}
          <div className="field"><label htmlFor="t">{L('عنوان قصير', 'Short title')}</label>
            <input id="t" className="input" dir="auto" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={L('تسريب تحت الحوض', 'Leak under the sink')} /></div>
        </div>
      )}

      {step === 1 && (
        <div className="col gap16">
          <MapPick value={loc} onChange={(v) => { setLoc({ lat: v.lat, lng: v.lng }); if (v.address) setAddr(v.address); }} height={300} />
          <div className="field"><label htmlFor="a">{L('العنوان', 'Address')}</label><input id="a" className="input" dir="auto" value={addr} onChange={(e) => setAddr(e.target.value)} /></div>
          <div className="field"><label htmlFor="a2">{L('رقم العمارة والدور والشقة', 'Building, floor, flat')}</label><input id="a2" className="input" dir="auto" value={addr2} onChange={(e) => setAddr2(e.target.value)} /></div>
          <div className="seg">
            <button type="button" aria-pressed={urgent} onClick={() => setUrgent(true)}><Zap size={15} style={{ verticalAlign: -2 }} /> {L('دلوقتي', 'Now')}</button>
            <button type="button" aria-pressed={!urgent} onClick={() => setUrgent(false)}><CalendarClock size={15} style={{ verticalAlign: -2 }} /> {L('ميعاد تاني', 'Schedule')}</button>
          </div>
          {!urgent && <input type="datetime-local" className="input num" dir="ltr" value={when} min={new Date(Date.now() + 36e5).toISOString().slice(0, 16)} onChange={(e) => setWhen(e.target.value)} />}
          <p className="tiny muted row gap6" style={{ margin: 0 }}><Info size={14} />{L('العنوان الكامل بيظهر للحرفي اللي تختاره بس.', 'Your full address is shown only to the pro you choose.')}</p>
        </div>
      )}

      {step === 2 && tr && (
        <div className="col gap16">
          <div className="card center col gap6">
            <span className="muted small">{L('إنت بتعرض', 'You offer')}</span>
            <div className="price">
              <button type="button" onClick={() => setPrice((p) => Math.max(tr.min_price, p - 10))} aria-label="-"><Minus /></button>
              <input className="val num" style={{ border: 0, background: 'none', outline: 'none', width: 170 }} inputMode="numeric" value={price}
                onChange={(e) => setPrice(parseInt(e.target.value.replace(/\D/g, '')) || 0)} aria-label={L('السعر', 'Price')} />
              <button type="button" onClick={() => setPrice((p) => p + 10)} aria-label="+"><Plus /></button>
            </div>
            <span className="muted small">{L('جنيه مصري · مصنعية', 'EGP · labour')}</span>
            {price < tr.min_price && <span className="err">{L('أقل سعر للصنعة دي', 'Minimum for this trade')} {tr.min_price}</span>}
            <div className="row wrap gap6" style={{ justifyContent: 'center' }}>
              {[tr.min_price, hint?.p50, ai?.est_max].filter((x, i, a) => x && x >= tr.min_price && a.indexOf(x) === i).map((v) => (
                <button key={v} type="button" className="pill num" onClick={() => setPrice(Math.round(v / 10) * 10)}>{fmt(Math.round(v / 10) * 10)}</button>))}
            </div>
          </div>
          {hint?.n >= 3
            ? <p className="small muted center" style={{ margin: 0 }}>{L('متوسط اللي اتدفع في منطقتك', 'Typical paid nearby')}: <b className="num">{fmt(hint.p25)} – {fmt(hint.p75)}</b> {L('ج', 'EGP')}</p>
            : <p className="small muted center" style={{ margin: 0 }}>{L('الحرفيين يقدروا يوافقوا على سعرك أو يبعتوا سعرهم، وإنت تفاصل.', 'Pros can accept your price or send theirs, then you haggle.')}</p>}
          <div className="card flat col gap6 small">
            <div className="row between"><span className="muted">{L('الصنعة', 'Trade')}</span><b>{lang === 'ar' ? tr.ar : tr.en}</b></div>
            <div className="row between"><span className="muted">{L('المشكلة', 'Problem')}</span><b className="ellipsis" style={{ maxWidth: '60%' }}>{title || '—'}</b></div>
            <div className="row between"><span className="muted">{L('الصور', 'Media')}</span><b className="num">{shots.length}</b></div>
            <div className="row between"><span className="muted">{L('الوقت', 'When')}</span><b>{urgent ? L('دلوقتي', 'Now') : new Date(when).toLocaleString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</b></div>
            <div className="row between"><span className="muted">{L('الدفع', 'Payment')}</span><b>{L('كاش للحرفي بعد الشغل', 'Cash to the pro after the job')}</b></div>
          </div>
        </div>
      )}

      <div style={{ position: 'fixed', bottom: 0, left: 0, right: 0, padding: '12px 16px calc(14px + env(safe-area-inset-bottom))', background: 'linear-gradient(transparent,var(--bg) 30%)', zIndex: 50 }}>
        <div style={{ maxWidth: 528, margin: '0 auto' }}>
          {step < 2
            ? <button className="btn brand block" disabled={step === 0 ? !can0 : !can1} onClick={() => setStep(step + 1)}>{uploading ? <><Spin />{L('بيرفع الصور', 'Uploading')}</> : L('التالي', 'Next')}</button>
            : <button className="btn brand block" disabled={busy || !tr || price < tr.min_price} onClick={submit}>{busy ? <Spin /> : <Check size={19} />}{L('ابعت للحرفيين', 'Send to pros')} · <span className="num">{fmt(price)}</span></button>}
        </div>
      </div>

      <Sheet open={pickT} onClose={() => setPickT(false)} title={L('اختار الصنعة', 'Pick a trade')}>
        <div className="trades">{trades.map((t) => (
          <button key={t.id} type="button" className="trade" aria-pressed={trade === t.id} onClick={() => { setTrade(t.id); setPickT(false); }}>
            <span className="ic"><TradeIcon name={t.icon} /></span>{lang === 'ar' ? t.ar : t.en}</button>))}</div>
      </Sheet>
    </main>
  );
}
export default function Page() { return <Suspense><NewOrder /></Suspense>; }
