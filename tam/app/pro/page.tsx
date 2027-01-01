'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Power, MapPin, Clock, IdCard, ScanFace, FileBadge, CheckCircle2, Hourglass, AlertTriangle, Camera, Radar, Wallet } from 'lucide-react';
import { useApp, usePoll, fmt, ago } from '@/lib/ctx';
import { rpc, toDataUrl, upload } from '@/lib/api';
import { Top, TabBar, TradeIcon, Spin, Skel, Empty, Avatar } from '@/components/ui';
import { getPos } from '@/components/Map';
import { useNeedLogin, Loading } from '@/components/guard';

function Onboard() {
  const { L, lang, me, trades, reloadMe, fail, toast } = useApp(); const p = me?.pro || {};
  const [sel, setSel] = useState<string[]>(p.trades || []); const [years, setYears] = useState<number>(p.years || 0);
  const [bio, setBio] = useState(p.bio || ''); const [areas, setAreas] = useState(p.areas || ''); const [kind, setKind] = useState(p.kind || 'solo');
  const [photo, setPhoto] = useState<string | null>(p.photo || null); const [docs, setDocs] = useState<string[]>(p.docs || []);
  const [busy, setBusy] = useState<string | null>(null);
  const pickFile = (cap: 'user' | 'environment', f: (file: File) => void) => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.capture = cap; i.onchange = () => i.files?.[0] && f(i.files[0]); i.click();
  };
  const doc = (k: string) => pickFile(k === 'selfie' ? 'user' : 'environment', async (f) => {
    setBusy(k); try { await rpc('tam_pro_doc', { p_kind: k, p_data: await toDataUrl(f, 1400) }); setDocs((d) => [...new Set([...d, k])]); } catch (e) { fail(e); } finally { setBusy(null); }
  });
  async function save(submit: boolean) {
    setBusy(submit ? 'sub' : 'save');
    try {
      await rpc('tam_pro_save', { p: { trades: sel, years, bio, areas, kind, photo } });
      if (submit) { await rpc('tam_pro_submit'); toast(L('ملفك اتبعت للمراجعة', 'Sent for review')); } else toast(L('اتحفظ', 'Saved'));
      await reloadMe();
    } catch (e) { fail(e); } finally { setBusy(null); }
  }
  const D = [['id_front', IdCard, L('البطاقة (وش)', 'ID front')], ['id_back', IdCard, L('البطاقة (ضهر)', 'ID back')], ['selfie', ScanFace, L('سيلفي', 'Selfie')], ['license', FileBadge, L('رخصة/شهادة (اختياري)', 'License (optional)')]] as const;
  return (
    <div className="col gap16">
      {p.status === 'rejected' && <div className="card" style={{ borderColor: 'var(--bad)' }}><b className="row gap6"><AlertTriangle size={17} color="var(--bad)" />{L('الملف محتاج تعديل', 'Needs changes')}</b><p className="small" style={{ margin: '6px 0 0' }}>{p.reject_reason}</p></div>}
      <div className="row gap16">
        <button type="button" onClick={() => pickFile('user', async (f) => { setBusy('ph'); try { setPhoto(await upload(f, 'pros')); } catch (e) { fail(e); } finally { setBusy(null); } })} style={{ position: 'relative' }}>
          <Avatar src={photo} name={me?.name} size={76} />
          <span className="iconbtn" style={{ position: 'absolute', bottom: -6, insetInlineEnd: -6, width: 32, height: 32, background: 'var(--fg)', color: 'var(--bg)' }}>{busy === 'ph' ? <Spin size={14} /> : <Camera size={15} />}</span>
        </button>
        <div><b className="h3">{me?.name}</b><p className="small muted" style={{ margin: '4px 0 0' }}>{L('صورة واضحة لوشك بتزود ثقة الزباين', 'A clear face photo builds trust')}</p></div>
      </div>
      <div className="field"><label>{L('صنعتك (لحد 6)', 'Your trades (up to 6)')}</label>
        <div className="trades">{trades.map((t) => (
          <button key={t.id} type="button" className="trade" aria-pressed={sel.includes(t.id)} onClick={() => setSel((s) => s.includes(t.id) ? s.filter((x) => x !== t.id) : s.length < 6 ? [...s, t.id] : s)}>
            <span className="ic"><TradeIcon name={t.icon} /></span>{lang === 'ar' ? t.ar : t.en}</button>))}</div></div>
      <div className="seg"><button type="button" aria-pressed={kind === 'solo'} onClick={() => setKind('solo')}>{L('حرفي فردي', 'Individual')}</button><button type="button" aria-pressed={kind === 'company'} onClick={() => setKind('company')}>{L('شركة / ورشة', 'Company / workshop')}</button></div>
      <div className="field"><label>{L('سنين الخبرة', 'Years of experience')}</label><input className="input num" inputMode="numeric" value={years} onChange={(e) => setYears(parseInt(e.target.value) || 0)} /></div>
      <div className="field"><label>{L('المناطق اللي بتشتغل فيها', 'Areas you cover')}</label><input className="input" dir="auto" value={areas} onChange={(e) => setAreas(e.target.value)} placeholder={L('مدينة نصر، مصر الجديدة، التجمع', 'Nasr City, Heliopolis, New Cairo')} /></div>
      <div className="field"><label>{L('نبذة عنك', 'About you')}</label><textarea className="input" dir="auto" value={bio} onChange={(e) => setBio(e.target.value)} placeholder={L('شغلك، تخصصك، إيه اللي يميزك', 'Your work and what sets you apart')} /></div>
      <div className="field"><label>{L('التوثيق (بيفضل سري، الإدارة بس اللي بتشوفه)', 'Verification (private, admins only)')}</label>
        <div className="col gap6">{D.map(([k, I, t]) => (
          <button key={k} type="button" className="card flat row" style={{ padding: 12 }} onClick={() => doc(k)}>
            <I size={20} /><span className="grow" style={{ textAlign: 'start' }}>{t}</span>
            {busy === k ? <Spin /> : docs.includes(k) ? <CheckCircle2 size={20} color="var(--ok)" /> : <Camera size={18} className="muted" />}
          </button>))}</div></div>
      <div className="row gap6">
        <button className="btn ghost" disabled={!!busy} onClick={() => save(false)}>{busy === 'save' && <Spin />}{L('حفظ', 'Save')}</button>
        <button className="btn brand grow" disabled={!!busy || !sel.length || !['id_front', 'id_back', 'selfie'].every((k) => docs.includes(k))} onClick={() => save(true)}>{busy === 'sub' && <Spin />}{L('ابعت للمراجعة', 'Submit for review')}</button>
      </div>
    </div>
  );
}

function Feed() {
  const { L, lang, me, trades, reloadMe, fail } = useApp(); const p = me!.pro;
  const [busy, setBusy] = useState(false);
  const { data } = usePoll<any[]>(() => (p.online ? rpc('tam_feed') : Promise.resolve([])), 6000, [p.online]);
  const low = Number(p.balance) < -Number(p.neg_limit || 300) * 0.7;
  async function toggle() {
    setBusy(true);
    try { const pos = !p.online ? await getPos() : null; await rpc('tam_pro_online', { p_on: !p.online, p_lat: pos?.[0] ?? null, p_lng: pos?.[1] ?? null }); await reloadMe(); }
    catch (e) { fail(e); } finally { setBusy(false); }
  }
  // keep location fresh while online
  useEffect(() => {
    if (!p.online) return; const t = setInterval(async () => { const pos = await getPos(); if (pos) rpc('tam_pro_loc', { p_lat: pos[0], p_lng: pos[1] }).catch(() => {}); }, 120000);
    return () => clearInterval(t);
  }, [p.online]);
  return (
    <div className="col gap16">
      <button className={`card row ${p.online ? '' : ''}`} onClick={toggle} disabled={busy} style={{ padding: 16, background: p.online ? 'var(--ok)' : 'var(--card)', color: p.online ? '#fff' : 'var(--fg)', borderColor: 'transparent' }}>
        <span className="iconbtn" style={{ background: p.online ? 'rgba(255,255,255,.2)' : 'var(--soft)', color: 'inherit' }}>{busy ? <Spin /> : <Power size={20} />}</span>
        <div className="grow" style={{ textAlign: 'start' }}><b>{p.online ? L('إنت متاح، الطلبات بتوصلك', "You're online") : L('إنت مش متاح', "You're offline")}</b>
          <div className="small" style={{ opacity: .8 }}>{p.online ? L('دوس عشان توقف', 'Tap to go offline') : L('دوس عشان تبدأ تستقبل طلبات', 'Tap to start receiving jobs')}</div></div>
      </button>
      {low && <Link href="/pro/wallet" className="card row" style={{ borderColor: 'var(--warn)' }}><Wallet size={20} /><span className="grow small">{L('رصيدك قرب من الحد، اشحن عشان ماتتوقفش', 'Balance near the limit, top up to keep working')}</span><b className="num">{fmt(p.balance)}</b></Link>}
      {!p.online ? <Empty icon={<Radar size={26} />} title={L('اتصل عشان تشوف الطلبات اللي حواليك', 'Go online to see nearby requests')} />
        : !data ? <Skel h={110} n={3} />
        : data.length === 0 ? <Empty icon={<Radar size={26} />} title={L('مفيش طلبات حواليك دلوقتي', 'No requests nearby right now')} sub={L('هنعرض الجديد أول بأول', 'New ones show up here live')} />
        : data.map((o) => { const t = trades.find((x) => x.id === o.trade_id); return (
          <Link key={o.id} href={`/order/${o.id}`} className="card col gap6 offer">
            <div className="row">
              {o.media?.[0] ? <img src={o.media[0]} alt="" style={{ width: 64, height: 64, borderRadius: 16, objectFit: 'cover' }} /> : <span className="trade" style={{ padding: 0, border: 0, background: 'none' }}><span className="ic" style={{ width: 64, height: 64 }}><TradeIcon name={t?.icon} /></span></span>}
              <div className="grow col gap4" style={{ minWidth: 0 }}>
                <b className="ellipsis" dir="auto">{o.title || (t ? (lang === 'ar' ? t.ar : t.en) : '')}</b>
                <div className="row gap6 small muted wrap">
                  {o.distance_km != null && <span className="row gap4"><MapPin size={13} /><span className="num">{o.distance_km}</span> {L('كم', 'km')}</span>}
                  <span className="row gap4"><Clock size={13} />{ago(o.created_at, lang)}</span>{o.urgent && <span className="pill bad">{L('عاجل', 'Urgent')}</span>}
                </div>
              </div>
              <div className="col" style={{ alignItems: 'flex-end', gap: 0 }}><span className="amt num" style={{ fontSize: 22, fontWeight: 800 }}>{fmt(o.offer_price)}</span><span className="tiny muted">{L('عرض الزبون', 'offered')}</span></div>
            </div>
            {o.description && <p className="small muted" style={{ margin: 0 }} dir="auto">{o.description}</p>}
            <div className="row between small"><span className="muted num">{o.offers_n} {L('عروض', 'offers')}</span>
              {o.my_offer ? <span className={`pill ${o.my_offer.status === 'countered' ? 'warn' : 'brand'}`}>{o.my_offer.status === 'countered' ? L('الزبون فاصل', 'Customer countered') : L('عرضك', 'Your offer')} · <span className="num">{fmt(o.my_offer.status === 'countered' ? o.my_offer.counter_price : o.my_offer.price)}</span></span>
                : <span className="pill dark">{L('ابعت عرض', 'Make an offer')}</span>}</div>
          </Link>); })}
    </div>
  );
}

export default function ProHome() {
  const ok = useNeedLogin(); const { L, me, reloadMe, fail } = useApp(); const [busy, setBusy] = useState(false);
  if (!ok || !me) return <Loading />;
  const st = me.pro?.status;
  return (
    <main className="shell">
      <Top title={st === 'approved' ? L('الطلبات', 'Requests') : L('ملف الحرفي', 'Pro profile')} />
      {me.role === 'customer' ? (
        <Empty title={L('عايز تشتغل معانا كحرفي؟', 'Want to work with us as a pro?')} sub={L('هنحتاج صنعتك وبطاقتك عشان نوثقك', "We'll need your trade and ID to verify you")}
          action={<button className="btn brand mt8" disabled={busy} onClick={async () => { setBusy(true); try { await rpc('tam_pro_save', { p: {} }); await reloadMe(); } catch (e) { fail(e); } finally { setBusy(false); } }}>{busy && <Spin />}{L('ابدأ', 'Start')}</button>} />
      ) : !me.pro ? <Skel /> : st === 'approved' ? <Feed />
        : st === 'pending' ? <Empty icon={<Hourglass size={26} />} title={L('ملفك تحت المراجعة', 'Your profile is under review')} sub={L('عادة بتخلص خلال 24 ساعة. هنفعّلك أول ما نراجع البطاقة.', 'Usually within 24 hours.')} />
        : st === 'suspended' ? <Empty icon={<AlertTriangle size={26} />} title={L('حسابك موقوف مؤقتاً', 'Your account is suspended')} sub={L('كلم الدعم لو محتاج تفاصيل', 'Contact support for details')} />
        : <Onboard />}
      {me.role !== 'customer' && st === 'approved' && <TabBar kind="pro" />}
    </main>
  );
}
