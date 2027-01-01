'use client';
import { use, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Phone, Navigation, Clock, ShieldCheck, Package, MapPin, Send, Star, CheckCircle2, XCircle, Flag, Camera, Sparkles, Plus, Minus, HandCoins, Timer, BadgeCheck, Handshake } from 'lucide-react';
import { useApp, usePoll, fmt, ago } from '@/lib/ctx';
import { rpc, upload } from '@/lib/api';
import { Top, Avatar, Stars, Level, Sheet, Spin, Skel, TradeIcon, Empty } from '@/components/ui';
import { StatusPill, Steps } from '@/components/order';
import { MapView } from '@/components/Map';
import { AudioChip } from '@/components/Media';
import { useNeedLogin, Loading } from '@/components/guard';

const money = (n: any, L: any) => <><span className="num">{fmt(n)}</span> <small className="muted">{L('ج', 'EGP')}</small></>;

function useAct() {
  const { fail } = useApp(); const [busy, setBusy] = useState<string | null>(null);
  const run = async (k: string, f: () => Promise<any>, after?: (r: any) => void) => {
    setBusy(k); try { const r = await f(); after?.(r); return r; } catch (e) { fail(e); } finally { setBusy(null); }
  };
  return { busy, run };
}

function ProLine({ p, right }: { p: any; right?: React.ReactNode }) {
  const { L } = useApp();
  return (
    <div className="row">
      <Link href={`/p/${p.id}`}><Avatar src={p.photo} name={p.name} /></Link>
      <div className="grow col gap4" style={{ minWidth: 0 }}>
        <div className="row gap6"><b className="ellipsis">{p.name}</b>{p.verified && <BadgeCheck size={16} color="var(--blue)" />}<Level lv={p.level} /></div>
        <div className="row gap6 small muted"><Stars v={p.rating} n={p.rating_n} /><span className="num">{p.jobs} {L('شغلانة', 'jobs')}</span>{p.years > 0 && <span className="num">{p.years} {L('سنة خبرة', 'yrs')}</span>}</div>
      </div>
      {right}
    </div>
  );
}

function Chat({ o, reload }: { o: any; reload: () => void }) {
  const { L, fail, toast } = useApp(); const [t, setT] = useState(''); const [busy, setBusy] = useState(false); const box = useRef<HTMLDivElement>(null);
  const msgs = (o.messages || []).filter((m: any) => !String(m.body || '').startsWith('[system]'));
  useEffect(() => { box.current?.scrollTo({ top: 1e6 }); }, [msgs.length]);
  async function send(e: React.FormEvent) {
    e.preventDefault(); if (!t.trim()) return; setBusy(true);
    try { const r = await rpc('tam_message', { p_order: o.id, p_body: t }); if (r.masked) toast(L('الأرقام بتتخفى في الشات لحمايتك', 'Numbers are hidden in chat to protect you')); setT(''); reload(); }
    catch (er) { fail(er); } finally { setBusy(false); }
  }
  return (
    <div className="card col gap6">
      <b>{L('المحادثة', 'Chat')}</b>
      <div className="chat" ref={box}>
        {msgs.length === 0 && <span className="bubble sys">{L('ابدأ المحادثة، الأرقام بتتخفى لحمايتك', 'Start chatting. Numbers are hidden for your safety')}</span>}
        {msgs.map((m: any) => <div key={m.id} className={`bubble ${m.mine ? 'me' : ''}`} dir="auto">{m.body}{m.media && <img src={m.media} alt="" style={{ borderRadius: 12, marginTop: 6 }} />}</div>)}
      </div>
      <form className="row" onSubmit={send}>
        <input className="input grow" dir="auto" value={t} onChange={(e) => setT(e.target.value)} placeholder={L('اكتب رسالة', 'Message')} maxLength={1000} />
        <button className="iconbtn" style={{ width: 52, height: 52, background: 'var(--fg)', color: 'var(--bg)' }} disabled={busy} aria-label="send">{busy ? <Spin /> : <Send size={18} className="flip" />}</button>
      </form>
    </div>
  );
}

function PriceInput({ v, set, min }: { v: number; set: (n: number) => void; min: number }) {
  return (
    <div className="price" style={{ padding: 0 }}>
      <button type="button" onClick={() => set(Math.max(min, v - 10))} aria-label="-"><Minus /></button>
      <input className="val num" style={{ border: 0, background: 'none', outline: 'none', width: 150, fontSize: 44 }} inputMode="numeric" value={v} onChange={(e) => set(parseInt(e.target.value.replace(/\D/g, '')) || 0)} />
      <button type="button" onClick={() => set(v + 10)} aria-label="+"><Plus /></button>
    </div>
  );
}

function Rate({ o, reload }: { o: any; reload: () => void }) {
  const { L } = useApp(); const { busy, run } = useAct(); const [s, setS] = useState(5); const [b, setB] = useState('');
  if ((o.reviews || []).some((r: any) => r.mine)) return <div className="card flat center small muted">{L('شكراً على تقييمك', 'Thanks for your review')}</div>;
  return (
    <div className="card col gap16">
      <b>{o.my_role === 'customer' ? L('قيّم الحرفي', 'Rate the pro') : L('قيّم الزبون', 'Rate the customer')}</b>
      <div className="row" style={{ justifyContent: 'center', gap: 8 }}>{[1, 2, 3, 4, 5].map((i) => (
        <button key={i} type="button" onClick={() => setS(i)} aria-label={`${i}`}><Star size={36} fill={i <= s ? '#F5A524' : 'none'} stroke="#F5A524" /></button>))}</div>
      <textarea className="input" dir="auto" value={b} onChange={(e) => setB(e.target.value)} placeholder={L('اكتب رأيك (اختياري)', 'A few words (optional)')} style={{ minHeight: 80 }} />
      <button className="btn block" disabled={!!busy} onClick={() => run('rate', () => rpc('tam_review', { p_order: o.id, p_stars: s, p_body: b }), reload)}>{busy && <Spin />}{L('ابعت التقييم', 'Submit')}</button>
    </div>
  );
}

function Dispute({ o, reload }: { o: any; reload: () => void }) {
  const { L } = useApp(); const { busy, run } = useAct(); const [open, setOpen] = useState(false); const [t, setT] = useState('');
  if (o.dispute) return (
    <div className="card flat col gap4"><b className="row gap6"><Flag size={16} />{L('شكوى', 'Report')} · <span className={`pill ${o.dispute.status === 'open' ? 'warn' : 'ok'}`}>{o.dispute.status === 'open' ? L('تحت المراجعة', 'Under review') : L('اتحلت', 'Resolved')}</span></b>
      <p className="small muted" style={{ margin: 0 }} dir="auto">{o.dispute.reason}</p>{o.dispute.resolution && <p className="small" style={{ margin: 0 }} dir="auto">{o.dispute.resolution}</p>}</div>);
  return (<>
    <button className="btn ghost sm" onClick={() => setOpen(true)}><Flag size={16} />{L('عندي مشكلة', 'Report a problem')}</button>
    <Sheet open={open} onClose={() => setOpen(false)} title={L('إيه المشكلة؟', "What's the problem?")}>
      <div className="col gap16">
        <textarea className="input" dir="auto" value={t} onChange={(e) => setT(e.target.value)} placeholder={L('احكيلنا اللي حصل بالتفصيل', 'Tell us what happened')} />
        <button className="btn block" disabled={!!busy || t.trim().length < 8} onClick={() => run('d', () => rpc('tam_dispute', { p_order: o.id, p_reason: t }), () => { setOpen(false); reload(); })}>{busy && <Spin />}{L('ابعت للدعم', 'Send to support')}</button>
      </div>
    </Sheet>
  </>);
}

/* ---------------- customer ---------------- */
function Customer({ o, reload, setO }: { o: any; reload: () => void; setO: (x: any) => void }) {
  const { L, pub, lang } = useApp(); const { busy, run } = useAct(); const router = useRouter();
  const [ctr, setCtr] = useState<any>(null); const [cv, setCv] = useState(0); const [cancel, setCancel] = useState(false); const [why, setWhy] = useState('');
  const live = o.offers.filter((f: any) => ['pending', 'countered', 'agreed'].includes(f.status));
  const extrasOk = (o.extras || []).filter((e: any) => e.status === 'approved').reduce((s: number, e: any) => s + Number(e.amount), 0);
  const total = Number(o.final_price || 0) + (o.status === 'completed' ? 0 : extrasOk);
  const booked = ['accepted', 'on_way', 'arrived', 'working', 'done'].includes(o.status);
  return (
    <div className="col gap16">
      {o.status === 'open' && (<>
        {live.length === 0 ? (
          <div className="card center col" style={{ alignItems: 'center', gap: 4 }}>
            <div className="radar"><i /><i /><i /><b><TradeIcon name={o.trade?.icon} size={28} /></b></div>
            <b>{L('بندوّر على حرفيين حواليك', 'Finding pros near you')}</b>
            <span className="small muted">{L('العروض بتوصل هنا أول بأول', 'Offers will appear here live')}</span>
          </div>
        ) : <div className="row between"><h3 className="h3">{L('العروض', 'Offers')} <span className="pill num">{live.length}</span></h3><span className="tiny muted">{L('مرتبة بالسعر', 'Sorted by price')}</span></div>}
        {live.map((f: any) => {
          const left = (o.max_rounds || 2) - f.rounds;
          return (
            <div key={f.id} className="card offer">
              <ProLine p={f.pro} right={<div className="col" style={{ alignItems: 'flex-end', gap: 0 }}><span className="amt">{fmt(f.price)}</span><span className="tiny muted">{L('جنيه', 'EGP')}</span></div>} />
              <div className="row wrap gap6 small">
                <span className="pill"><Timer size={13} /><span className="num">{f.eta_min}</span> {L('دقيقة', 'min')}</span>
                {f.distance_km != null && <span className="pill"><MapPin size={13} /><span className="num">{f.distance_km}</span> {L('كم', 'km')}</span>}
                <span className="pill"><ShieldCheck size={13} /><span className="num">{f.warranty_days}</span> {L('يوم ضمان', 'day warranty')}</span>
                <span className="pill"><Package size={13} />{f.parts_included ? L('شامل قطع الغيار', 'Parts included') : L('القطع على حسابك', 'Parts extra')}</span>
              </div>
              {f.note && <p className="small" style={{ margin: 0 }} dir="auto">{f.note}</p>}
              {f.status === 'countered' && <div className="pill warn" style={{ alignSelf: 'flex-start' }}>{L('عرضت', 'You offered')} <span className="num">{fmt(f.counter_price)}</span> · {L('مستني رده', 'awaiting reply')}</div>}
              {f.status === 'agreed' && <div className="pill ok" style={{ alignSelf: 'flex-start' }}><Handshake size={14} />{L('وافق على سعرك', 'Accepted your price')}</div>}
              <div className="row gap6">
                <button className="btn brand grow" disabled={!!busy || f.status === 'countered'} onClick={() => run('c' + f.id, () => rpc('tam_choose', { p_offer: f.id }), setO)}>{busy === 'c' + f.id && <Spin />}{L('اختار', 'Choose')} · <span className="num">{fmt(f.price)}</span></button>
                {f.status === 'pending' && left > 0 && <button className="btn ghost" onClick={() => { setCtr(f); setCv(Math.max(o.trade?.min_price || 0, Math.round((f.price * 0.9) / 10) * 10)); }}><HandCoins size={18} />{L('فاصل', 'Counter')}</button>}
              </div>
            </div>);
        })}
        <button className="btn ghost sm" style={{ alignSelf: 'center' }} onClick={() => setCancel(true)}>{L('إلغاء الطلب', 'Cancel request')}</button>
      </>)}

      {booked && o.pro && (<>
        <div className="card col gap16">
          <ProLine p={o.pro} right={o.pro.phone && <a className="iconbtn" href={`tel:${o.pro.phone}`} aria-label="call" style={{ background: 'var(--ok)', color: '#fff' }}><Phone size={19} /></a>} />
          <div className="row between"><span className="muted small">{L('السعر المتفق عليه', 'Agreed price')}</span><b style={{ fontSize: 20 }}>{money(o.final_price, L)}</b></div>
          {extrasOk > 0 && <div className="row between"><span className="muted small">{L('إضافات موافق عليها', 'Approved extras')}</span><b>+ {money(extrasOk, L)}</b></div>}
        </div>
        {['accepted', 'on_way', 'arrived'].includes(o.status) && (<>
          <div className="card center col gap6">
            <span className="small muted">{L('ادّي الكود ده للحرفي لما يوصل عشان يبدأ', 'Give this code to the pro to start')}</span>
            <div className="code" dir="ltr">{String(o.start_code || '').split('').map((c, i) => <b key={i}>{c}</b>)}</div>
          </div>
          <MapView height={230} points={[{ lat: o.lat, lng: o.lng, kind: 'job', label: L('إنت', 'You') }, ...(o.pro.lat ? [{ lat: o.pro.lat, lng: o.pro.lng, kind: 'pro' as const, label: o.pro.name }] : [])]} />
        </>)}
        {(o.extras || []).filter((e: any) => e.status === 'pending').map((e: any) => (
          <div key={e.id} className="card col gap6" style={{ borderColor: 'var(--warn)' }}>
            <b>{L('الحرفي بيطلب زيادة', 'The pro asks for an extra')}: {money(e.amount, L)}</b>
            {e.note && <p className="small" style={{ margin: 0 }} dir="auto">{e.note}</p>}{e.photo && <img src={e.photo} alt="" style={{ borderRadius: 14, maxHeight: 220, objectFit: 'cover' }} />}
            <div className="row gap6">
              <button className="btn ok grow" disabled={!!busy} onClick={() => run('ea', () => rpc('tam_extra_answer', { p_extra: e.id, p_ok: true }), setO)}><CheckCircle2 size={18} />{L('موافق', 'Approve')}</button>
              <button className="btn bad grow" disabled={!!busy} onClick={() => run('er', () => rpc('tam_extra_answer', { p_extra: e.id, p_ok: false }), setO)}><XCircle size={18} />{L('مش موافق', 'Decline')}</button>
            </div>
          </div>))}
        {o.status === 'done' && (
          <div className="card col gap16" style={{ borderColor: 'var(--brand)' }}>
            <b className="h3">{L('الحرفي خلّص الشغل', 'The pro finished the job')}</b>
            {o.done_photo && <img src={o.done_photo} alt="" style={{ borderRadius: 16, maxHeight: 260, objectFit: 'cover' }} />}
            <div className="row between"><span>{L('المطلوب كاش', 'Pay in cash')}</span><b style={{ fontSize: 26 }}>{money(total, L)}</b></div>
            <button className="btn brand block" disabled={!!busy} onClick={() => run('cf', () => rpc('tam_order_action', { p_id: o.id, p_action: 'confirm' }), setO)}>{busy === 'cf' && <Spin />}<CheckCircle2 size={19} />{L('أكّد إن الشغل تمام ودفعت', 'Confirm and paid')}</button>
          </div>)}
        <Chat o={o} reload={reload} />
        {o.status !== 'done' && <button className="btn ghost sm" style={{ alignSelf: 'center' }} onClick={() => setCancel(true)}>{L('إلغاء', 'Cancel')}</button>}
      </>)}

      {o.status === 'completed' && (<>
        <div className="card center col gap6" style={{ alignItems: 'center' }}>
          <CheckCircle2 size={44} color="var(--ok)" /><b className="h3">{L('تم', 'Done')}</b>
          <span className="num" style={{ fontSize: 28, fontWeight: 800 }}>{fmt(o.final_price)} <small className="muted">{L('ج', 'EGP')}</small></span>
          {o.warranty_until && <span className="pill ok"><ShieldCheck size={14} />{L('ضمان لحد', 'Warranty until')} {new Date(o.warranty_until).toLocaleDateString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB')}</span>}
        </div>
        {o.pro && <div className="card"><ProLine p={o.pro} /></div>}
        <Rate o={o} reload={reload} />
        <button className="btn line" onClick={() => router.push(`/app/new?trade=${o.trade_id}`)}>{L('اطلب نفس الصنعة تاني', 'Book this trade again')}</button>
      </>)}
      {['accepted', 'on_way', 'arrived', 'working', 'done', 'completed'].includes(o.status) && <div className="center"><Dispute o={o} reload={reload} /></div>}

      <Sheet open={!!ctr} onClose={() => setCtr(null)} title={L('اعرض سعرك', 'Your counter-offer')}>
        {ctr && <div className="col gap16">
          <ProLine p={ctr.pro} right={<b className="num">{fmt(ctr.price)}</b>} />
          <PriceInput v={cv} set={setCv} min={o.trade?.min_price || 0} />
          <span className="small muted center">{L('فاضلك', 'Rounds left')} <span className="num">{(o.max_rounds || 2) - ctr.rounds}</span> · {L('لازم يكون أقل من', 'Must be below')} <span className="num">{fmt(ctr.price)}</span></span>
          <button className="btn brand block" disabled={!!busy || cv >= ctr.price || cv < (o.trade?.min_price || 0)} onClick={() => run('ct', () => rpc('tam_counter', { p_offer: ctr.id, p_price: cv }), () => { setCtr(null); reload(); })}>{busy && <Spin />}{L('ابعت', 'Send')} · <span className="num">{fmt(cv)}</span></button>
        </div>}
      </Sheet>
      <Sheet open={cancel} onClose={() => setCancel(false)} title={L('إلغاء الطلب؟', 'Cancel this request?')}>
        <div className="col gap16">
          {['arrived', 'working'].includes(o.status) && <p className="small" style={{ margin: 0, color: 'var(--bad)' }}>{L('الحرفي وصل بالفعل، فيه رسوم زيارة', 'The pro has arrived, a visit fee applies')}: <b className="num">{pub?.visit_fee}</b> {L('ج', 'EGP')}</p>}
          <textarea className="input" dir="auto" value={why} onChange={(e) => setWhy(e.target.value)} placeholder={L('السبب (اختياري)', 'Reason (optional)')} style={{ minHeight: 80 }} />
          <button className="btn bad block" disabled={!!busy} onClick={() => run('x', () => rpc('tam_order_action', { p_id: o.id, p_action: 'cancel', p: { reason: why } }), (r) => { setCancel(false); setO(r); })}>{busy && <Spin />}{L('أيوه، ألغي', 'Yes, cancel')}</button>
        </div>
      </Sheet>
    </div>
  );
}

/* ---------------- craftsman: bidding ---------------- */
function Bidder({ o, setO, reload }: { o: any; setO: (x: any) => void; reload: () => void }) {
  const { L } = useApp(); const { busy, run } = useAct();
  const mine = o.offers[0];
  const [price, setPrice] = useState<number>(mine?.price ? Number(mine.price) : Number(o.offer_price));
  const [eta, setEta] = useState<number>(mine?.eta_min || 30); const [war, setWar] = useState<number>(mine?.warranty_days ?? o.trade?.warranty_days ?? 30);
  const [parts, setParts] = useState<boolean>(!!mine?.parts_included); const [note, setNote] = useState<string>(mine?.note || '');
  const send = (p = price) => run('of', () => rpc('tam_offer', { p_order: o.id, p: { price: p, eta_min: eta, warranty_days: war, parts_included: parts, note } }), reload);
  if (o.status !== 'open') return <Empty title={L('الطلب ده اتقفل', 'This request is closed')} />;
  return (
    <div className="col gap16">
      {mine?.status === 'countered' && (
        <div className="card col gap6" style={{ borderColor: 'var(--warn)' }}>
          <b>{L('الزبون بيعرض', 'The customer offers')} {money(mine.counter_price, L)}</b>
          <div className="row gap6">
            <button className="btn ok grow" disabled={!!busy} onClick={() => run('ca', () => rpc('tam_counter_reply', { p_offer: mine.id, p_accept: true }), reload)}><Handshake size={18} />{L('موافق', 'Accept')}</button>
            <button className="btn ghost grow" disabled={!!busy} onClick={() => run('cr', () => rpc('tam_counter_reply', { p_offer: mine.id, p_accept: false }), reload)}>{L('متمسك بسعري', 'Keep my price')}</button>
          </div>
        </div>)}
      {mine && mine.status !== 'countered' && <div className={`pill ${mine.status === 'agreed' ? 'ok' : 'brand'}`} style={{ alignSelf: 'flex-start' }}>{mine.status === 'agreed' ? L('اتفقتوا على السعر، مستني الزبون يختار', 'Price agreed, waiting for the customer') : L('عرضك اتبعت', 'Offer sent')} · <span className="num">{fmt(mine.price)}</span></div>}
      <div className="card col gap16">
        <div className="row between"><b>{mine ? L('عدّل عرضك', 'Update your offer') : L('ابعت عرضك', 'Send your offer')}</b><span className="small muted">{L('الزبون عارض', 'Customer offers')} <b className="num">{fmt(o.offer_price)}</b></span></div>
        <PriceInput v={price} set={setPrice} min={o.trade?.min_price || 0} />
        {!mine && <button type="button" className="btn ok block" disabled={!!busy} onClick={() => { setPrice(Number(o.offer_price)); send(Number(o.offer_price)); }}><Handshake size={18} />{L('موافق على سعر الزبون', "Accept customer's price")} · <span className="num">{fmt(o.offer_price)}</span></button>}
        <div className="row gap6">
          <div className="field grow"><label>{L('هتوصل خلال (دقيقة)', 'Arrive in (min)')}</label><input className="input num" inputMode="numeric" value={eta} onChange={(e) => setEta(parseInt(e.target.value) || 0)} /></div>
          <div className="field grow"><label>{L('ضمان (يوم)', 'Warranty (days)')}</label><input className="input num" inputMode="numeric" value={war} onChange={(e) => setWar(parseInt(e.target.value) || 0)} /></div>
        </div>
        <label className="row between card flat" style={{ padding: 12 }}><span>{L('السعر شامل قطع الغيار', 'Price includes parts')}</span><input type="checkbox" checked={parts} onChange={(e) => setParts(e.target.checked)} style={{ width: 22, height: 22, accentColor: 'var(--brand)' }} /></label>
        <textarea className="input" dir="auto" value={note} onChange={(e) => setNote(e.target.value)} placeholder={L('ملاحظة للزبون (اختياري)', 'A note for the customer (optional)')} style={{ minHeight: 70 }} />
        <button className="btn brand block" disabled={!!busy || price < (o.trade?.min_price || 0)} onClick={() => send()}>{busy === 'of' && <Spin />}{mine ? L('حدّث العرض', 'Update offer') : L('ابعت العرض', 'Send offer')} · <span className="num">{fmt(price)}</span></button>
        {mine && ['pending', 'agreed'].includes(mine.status) && <button className="btn ghost sm" onClick={() => run('w', () => rpc('tam_offer_withdraw', { p_offer: mine.id }), reload)}>{L('اسحب العرض', 'Withdraw')}</button>}
      </div>
    </div>
  );
}

/* ---------------- craftsman: the job ---------------- */
function ProJob({ o, setO, reload }: { o: any; setO: (x: any) => void; reload: () => void }) {
  const { L, fail } = useApp(); const { busy, run } = useAct(); const router = useRouter();
  const [code, setCode] = useState(''); const [ex, setEx] = useState(false); const [exA, setExA] = useState(0); const [exN, setExN] = useState(''); const [exP, setExP] = useState<string | null>(null);
  const [drop, setDrop] = useState(false); const [why, setWhy] = useState(''); const [up, setUp] = useState(false);
  const act = (a: string, p: any = {}) => run(a, () => rpc('tam_order_action', { p_id: o.id, p_action: a, p }), setO);
  const extrasOk = (o.extras || []).filter((e: any) => e.status === 'approved').reduce((s: number, e: any) => s + Number(e.amount), 0);
  async function pick(a: (url: string) => void) {
    const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.capture = 'environment';
    i.onchange = async () => { const f = i.files?.[0]; if (!f) return; setUp(true); try { a(await upload(f, 'jobs')); } catch (e) { fail(e); } finally { setUp(false); } };
    i.click();
  }
  // share live location while heading to the job
  useEffect(() => {
    if (!['accepted', 'on_way'].includes(o.status) || !navigator.geolocation) return;
    const id = navigator.geolocation.watchPosition((p) => rpc('tam_pro_loc', { p_lat: p.coords.latitude, p_lng: p.coords.longitude }).catch(() => {}), () => {}, { enableHighAccuracy: true, maximumAge: 15000 });
    return () => navigator.geolocation.clearWatch(id);
  }, [o.status]);
  const c = o.customer;
  return (
    <div className="col gap16">
      <div className="card col gap16">
        <div className="row">
          <Avatar name={c.name} /><div className="grow"><b>{c.name}</b><div className="small"><Stars v={c.rating} n={c.rating_n} /></div></div>
          {c.phone && ['accepted', 'on_way', 'arrived', 'working', 'done'].includes(o.status) && <a className="iconbtn" href={`tel:${c.phone}`} style={{ background: 'var(--ok)', color: '#fff' }} aria-label="call"><Phone size={19} /></a>}
        </div>
        <div className="row between"><span className="muted small">{L('السعر', 'Price')}</span><b style={{ fontSize: 20 }}>{money(Number(o.final_price) + (o.status === 'completed' ? 0 : extrasOk), L)}</b></div>
        {o.address && <div className="row gap6 small"><MapPin size={15} /><span dir="auto">{o.address}</span></div>}
        {['accepted', 'on_way', 'arrived'].includes(o.status) && <a className="btn line sm" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${o.lat},${o.lng}`}><Navigation size={16} />{L('افتح الطريق في الخرائط', 'Navigate')}</a>}
      </div>
      {o.status === 'accepted' && <button className="btn brand block" disabled={!!busy} onClick={() => act('on_way')}>{busy && <Spin />}<Navigation size={18} />{L('أنا في الطريق', "I'm on my way")}</button>}
      {o.status === 'on_way' && <button className="btn brand block" disabled={!!busy} onClick={() => act('arrived')}>{busy && <Spin />}<MapPin size={18} />{L('وصلت', "I've arrived")}</button>}
      {['accepted', 'on_way', 'arrived'].includes(o.status) && (
        <div className="card col gap6">
          <b>{L('كود بدء الشغل من الزبون', "Customer's start code")}</b>
          <div className="row gap6">
            <input className="input num grow center" dir="ltr" inputMode="numeric" maxLength={4} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} placeholder="0000" style={{ fontSize: 26, letterSpacing: '.4em' }} />
            <button className="btn brand" disabled={!!busy || code.length !== 4} onClick={() => act('start', { code })}>{L('ابدأ', 'Start')}</button>
          </div>
        </div>)}
      {o.status === 'working' && (<>
        <button className="btn ghost block" onClick={() => setEx(true)}><Plus size={18} />{L('اطلب زيادة (قطع أو شغل إضافي)', 'Request an extra')}</button>
        <button className="btn brand block" disabled={!!busy || up} onClick={() => pick((u) => act('done', { photo: u }))}>{(busy || up) && <Spin />}<Camera size={18} />{L('خلصت، صوّر الشغل', 'Finished, take a photo')}</button>
        <button className="btn line sm" disabled={!!busy} onClick={() => act('done')}>{L('خلصت من غير صورة', 'Finish without photo')}</button>
      </>)}
      {(o.extras || []).map((e: any) => <div key={e.id} className="card flat row between small"><span dir="auto">{e.note || L('زيادة', 'Extra')}</span><span className={`pill ${e.status === 'approved' ? 'ok' : e.status === 'rejected' ? 'bad' : 'warn'}`}><span className="num">{fmt(e.amount)}</span> · {e.status === 'approved' ? L('اتوافق', 'approved') : e.status === 'rejected' ? L('اترفض', 'declined') : L('مستني', 'pending')}</span></div>)}
      {o.status === 'done' && <div className="card center small">{L('مستني الزبون يأكد ويدفعلك', 'Waiting for the customer to confirm and pay')}</div>}
      {o.status === 'completed' && (<>
        <div className="card center col gap6" style={{ alignItems: 'center' }}><CheckCircle2 size={40} color="var(--ok)" /><b>{L('تم، عاش', 'Done, well done')}</b>
          <span className="small muted">{L('العمولة', 'Commission')}: <b className="num">{fmt(o.commission)}</b> {L('ج من محفظتك', 'EGP from your wallet')}</span></div>
        <Rate o={o} reload={reload} />
      </>)}
      {['accepted', 'on_way', 'arrived', 'working', 'done'].includes(o.status) && <Chat o={o} reload={reload} />}
      {['accepted', 'on_way', 'arrived'].includes(o.status) && <button className="btn ghost sm" style={{ alignSelf: 'center' }} onClick={() => setDrop(true)}>{L('مش هقدر أروح', "I can't make it")}</button>}
      {['working', 'done', 'completed'].includes(o.status) && <div className="center"><Dispute o={o} reload={reload} /></div>}

      <Sheet open={ex} onClose={() => setEx(false)} title={L('طلب زيادة', 'Extra request')}>
        <div className="col gap16">
          <PriceInput v={exA} set={setExA} min={0} />
          <textarea className="input" dir="auto" value={exN} onChange={(e) => setExN(e.target.value)} placeholder={L('إيه الزيادة؟ مثلاً: محبس جديد', 'What for? e.g. a new valve')} style={{ minHeight: 70 }} />
          {exP ? <img src={exP} alt="" style={{ borderRadius: 14, maxHeight: 180, objectFit: 'cover' }} /> : <button type="button" className="btn ghost" disabled={up} onClick={() => pick(setExP)}>{up ? <Spin /> : <Camera size={18} />}{L('صورة (اختياري)', 'Photo (optional)')}</button>}
          <button className="btn brand block" disabled={!!busy || exA <= 0} onClick={() => run('ex', () => rpc('tam_extra', { p_order: o.id, p_amount: exA, p_note: exN, p_photo: exP }), (r) => { setEx(false); setExA(0); setExN(''); setExP(null); setO(r); })}>{L('ابعت للزبون', 'Send to customer')}</button>
        </div>
      </Sheet>
      <Sheet open={drop} onClose={() => setDrop(false)} title={L('هتسيب الطلب؟', 'Drop this job?')}>
        <div className="col gap16">
          <p className="small muted" style={{ margin: 0 }}>{L('الطلب هيرجع للزبون عشان يختار حد تاني، وده بيأثر على تقييمك.', 'The job goes back to the customer and it affects your standing.')}</p>
          <textarea className="input" dir="auto" value={why} onChange={(e) => setWhy(e.target.value)} placeholder={L('السبب', 'Reason')} style={{ minHeight: 70 }} />
          <button className="btn bad block" disabled={!!busy} onClick={() => run('pc', () => rpc('tam_order_action', { p_id: o.id, p_action: 'pro_cancel', p: { reason: why } }), () => router.replace('/pro'))}>{L('أيوه', 'Yes')}</button>
        </div>
      </Sheet>
    </div>
  );
}

export default function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params); const ok = useNeedLogin(); const { L, lang, trades, me } = useApp();
  const { data: o, err, reload, setData } = usePoll<any>(() => rpc('tam_order_get', { p_id: id }), 5000, [id, ok]);
  if (!ok) return <Loading />;
  if (err && !o) return <main className="shell"><Top back="/" title="" /><Empty title={L('مش لاقيين الطلب', 'Request not found')} /></main>;
  if (!o) return <main className="shell"><Top back="/" title="" /><Skel h={140} n={3} /></main>;
  const back = o.my_role === 'customer' ? '/app' : o.my_role === 'admin' ? '/admin' : '/pro';
  const as = o.my_role === 'customer' ? 'customer' : 'pro';
  return (
    <main className="shell">
      <Top back={back} title={<span className="row gap6">{o.trade ? (lang === 'ar' ? o.trade.ar : o.trade.en) : ''} <span className="muted small num">#{o.code}</span></span>} />
      <div className="col gap16">
        <div className="col gap6"><div className="row between"><StatusPill s={o.status} as={as} /><span className="tiny muted">{ago(o.created_at, lang)}</span></div>
          {!['cancelled', 'expired'].includes(o.status) && <Steps s={o.status} />}</div>
        {o.media?.length > 0 && <div className="gallery">{o.media.map((m: string, i: number) => /\.(mp4|webm|mov)$/i.test(m) ? <video key={i} src={m} controls playsInline /> : <a key={i} href={m} target="_blank" rel="noreferrer"><img src={m} alt="" /></a>)}</div>}
        <div className="col gap6">
          {o.title && <h2 className="h2" dir="auto">{o.title}</h2>}
          {o.description && <p style={{ margin: 0 }} dir="auto">{o.description}</p>}
          <div className="row wrap gap6">
            {o.voice && <AudioChip src={o.voice} />}
            {o.urgent ? <span className="pill bad"><Clock size={13} />{L('عاجل', 'Urgent')}</span> : o.when_at && <span className="pill"><Clock size={13} />{new Date(o.when_at).toLocaleString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</span>}
            {o.distance_km != null && <span className="pill"><MapPin size={13} /><span className="num">{o.distance_km}</span> {L('كم منك', 'km away')}</span>}
            {o.my_role === 'bidder' && <span className="pill">{L('الزبون', 'Customer')}: {o.customer.name} · <Stars v={o.customer.rating} /></span>}
          </div>
          {o.ai?.parts?.length > 0 && <div className="card flat small col gap4"><b className="row gap6"><Sparkles size={14} color="var(--brand)" />{L('تشخيص المساعد', 'Assistant diagnosis')}</b><span>{o.ai.parts.join('، ')}</span></div>}
          {['cancelled', 'expired'].includes(o.status) && <div className="card flat small">{o.status === 'expired' ? L('الطلب انتهى من غير ما تختار عرض.', 'The request expired without a choice.') : L('الطلب اتلغى', 'Cancelled')}{o.cancel_reason ? `: ${o.cancel_reason}` : ''}{Number(o.visit_fee) > 0 && <> · {L('رسوم زيارة', 'Visit fee')} <b className="num">{fmt(o.visit_fee)}</b></>}</div>}
        </div>
        {o.my_role === 'customer' && <Customer o={o} reload={reload} setO={setData} />}
        {o.my_role === 'bidder' && <Bidder o={o} reload={reload} setO={setData} />}
        {o.my_role === 'pro' && <ProJob o={o} reload={reload} setO={setData} />}
        {o.my_role === 'admin' && <div className="card small col gap6"><b>{L('عرض الإدارة', 'Admin view')}</b><span>{o.customer.name} · {o.offers.length} {L('عروض', 'offers')}</span>{o.pro && <span>{L('الحرفي', 'Pro')}: {o.pro.name}</span>}</div>}
      </div>
    </main>
  );
}
