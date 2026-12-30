'use client';
import { weakPassword, weakPasswordText } from '@/lib/password';
import { payAmount } from '@/lib/paddle';
import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Header } from '@/components/Header';
import { Ico } from '@/components/AccountBar';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import { LOW_CHOICES, lowAt, setLowAt } from '@/lib/lowStars';
import { usePlans } from '@/components/usePlans';
import { PasskeyBox } from '@/components/PasskeyBox';
import { WaBox } from '@/components/WaBox';
import { MfaBox } from '@/components/MfaBox';
import { Team } from './Team';
import { DevKeys } from './DevKeys';
import { ClaudeConnect } from './ClaudeConnect';
import { Partner } from './Partner';
import { AgencyBox } from './AgencyBox';
import { AgencyAccess } from './AgencyAccess';
import { AccountData } from './AccountData';
import { DatePref } from './DatePref';

type Prof = { id: string; full_name: string | null; phone: string | null; company?: string | null; avatar_url?: string | null; credits: number; plan: string; plan_expires_at: string | null; created_at: string; ref_code?: string | null; paddle_customer_id?: string | null; paddle_status?: string | null };
type Log = { id: number; delta: number; reason: string; created_at: string };
type Pay = { id: string; plan: string; amount_egp: number; method: string; status: string; created_at: string };
const TABS = ['profile', 'plan', 'usage', 'team', 'referral', 'developers'] as const;
type Tab = (typeof TABS)[number];

function reasonLabel(r: string, t: (a: string, b: string) => string) {
  const [kind] = r.split(' ');
  const map: Record<string, string> = { build: t('بناء مشروع', 'Site build'), edit: t('تعديل', 'Edit'), payment: t('تفعيل باقة', 'Plan activated'), reward: t('مكافأة', 'Reward'), referral: t('دعوة صديق', 'Referral'), admin: t('من الإدارة', 'From admin'), signup: t('رصيد ترحيبي', 'Welcome stars') };
  // the model behind a charge is Najm's choice and is not shown to customers
  return map[kind] || r.replace(/\s+[\w.-]+\/[\w.:-]+/g, '');
}

function AccountInner() {
  const { PLANS } = usePlans();
  const { t } = useUI(); const router = useRouter(); const sp = useSearchParams();
  const [tab, setTab] = useState<Tab>((TABS as readonly string[]).includes(sp.get('tab') || '') ? (sp.get('tab') as Tab) : 'profile');
  const [low, setLow] = useState(-1);
  useEffect(() => { setLow(lowAt()); }, []);
  const [p, setP] = useState<Prof | null>(null); const [email, setEmail] = useState('');
  const [logs, setLogs] = useState<Log[]>([]); const [pays, setPays] = useState<Pay[]>([]);
  const [projects, setProjects] = useState(0); const [published, setPublished] = useState(0);
  const [form, setForm] = useState({ name: '', phone: '', company: '', avatar: '' });
  const [note, setNote] = useState(''); const [saving, setSaving] = useState(false);
  const [refs, setRefs] = useState<{ joined: number; earned: number } | null>(null);
  const [pw, setPw] = useState('');
  const [pmSub, setPmSub] = useState<{ state: string | null; next_billing: string | null } | null>(null);

  async function load() {
    const s = sb();
    const { data: u } = await s.auth.getUser();
    if (!u.user) { router.replace('/login?next=/account'); return; }
    setEmail(u.user.email || '');
    const [a, b, c, d, r, ps] = await Promise.all([
      s.from('najm_profiles').select('*').eq('id', u.user.id).single(),
      s.from('najm_credit_log').select('*').eq('user_id', u.user.id).order('created_at', { ascending: false }).limit(200),
      s.from('najm_payments').select('id,plan,amount_egp,method,status,created_at').eq('user_id', u.user.id).order('created_at', { ascending: false }),
      s.from('najm_projects').select('published').eq('owner', u.user.id),
      s.rpc('najm_my_referrals'),
      s.from('najm_paymob_subs').select('state,next_billing').eq('user_id', u.user.id).maybeSingle(),
    ]);
    setPmSub(ps.error ? null : (ps.data as typeof pmSub));
    const prof = a.data as Prof; setP(prof);
    setForm({ name: prof?.full_name || '', phone: prof?.phone || '', company: prof?.company || '', avatar: prof?.avatar_url || '' });
    setLogs((b.data as Log[]) || []); setPays(((c.data as Pay[]) || []).filter((x) => x.method !== 'paymob' || x.status === 'approved'));
    setProjects(d.data?.length || 0); setPublished((d.data || []).filter((x) => x.published).length);
    const rr = Array.isArray(r.data) ? r.data[0] : r.data; setRefs(r.error ? null : { joined: Number(rr?.joined || 0), earned: Number(rr?.earned || 0) });
  }
  useEffect(() => { load(); }, []); // eslint-disable-line
  function go(k: Tab) { setTab(k); setNote(''); router.replace('/account?tab=' + k, { scroll: false }); }

  async function uploadAvatar(f: File) {
    if (!p) return;
    // photos only: a profile picture is shown to admins and teammates, so no SVG or other document types
    const ext = (f.name.split('.').pop() || 'jpg').toLowerCase();
    if (!/^(png|jpe?g|webp|gif|avif|heic|heif)$/.test(ext) || !/^image\/(png|jpeg|webp|gif|avif|heic|heif)$/.test(f.type || '')) { setNote(t('ارفع صورة بصيغة PNG أو JPG أو WebP.', 'Upload a PNG, JPG or WebP photo.')); return; }
    const path = `${p.id}/avatar-${Date.now()}.${ext}`;
    const { error } = await sb().storage.from('najm-uploads').upload(path, f, { contentType: f.type, upsert: false });
    if (error) { setNote(t('تعذّر رفع الصورة', 'Upload failed')); return; }
    setForm((x) => ({ ...x, avatar: sb().storage.from('najm-uploads').getPublicUrl(path).data.publicUrl }));
  }
  async function save() {
    setSaving(true); setNote('');
    const s = sb();
    let { error } = await s.rpc('najm_update_profile', { p_name: form.name, p_phone: form.phone, p_company: form.company, p_avatar: form.avatar });
    if (error) ({ error } = await s.rpc('najm_ensure_profile', { p_name: form.name || null, p_phone: form.phone || null }));
    setSaving(false); setNote(error ? t('لم يُحفظ، حاول مجدداً', 'Not saved, try again') : t('تم الحفظ', 'Saved')); load();
  }
  async function changePassword() {
    const weak = weakPassword(pw); if (weak) { setNote(weakPasswordText(weak, t)); return; }
    const { error } = await sb().auth.updateUser({ password: pw });
    setPw(''); setNote(error ? error.message : t('تم تغيير كلمة المرور', 'Password changed'));
  }

  if (!p) return <main className="wrap"><div className="acc-skel" /></main>;
  const plan = PLANS.find((x) => x.id === p.plan) || PLANS[0];
  const active = p.plan !== 'free' && p.plan_expires_at && new Date(p.plan_expires_at) > new Date();
  const daysLeft = active ? Math.ceil((new Date(p.plan_expires_at!).getTime() - Date.now()) / 86400000) : 0;
  // a monthly Paymob subscription that still renews by itself
  const pmOn = !!pmSub && !['canceled', 'cancelled', 'suspended'].includes(String(pmSub.state || 'active'));
  const confirmStop = () => window.confirm(t('إيقاف التجديد التلقائي؟ تبقى باقتك فعّالة حتى نهاية مدتها الحالية، ولن تُخصم دفعة جديدة.', 'Stop automatic renewal? Your plan stays active until the end of its current period, and no new charge is made.'));
  const spent30 = logs.filter((l) => l.delta < 0 && Date.now() - new Date(l.created_at).getTime() < 30 * 86400000).reduce((a, l) => a - l.delta, 0);
  const builds = logs.filter((l) => /^(build|edit)/.test(l.reason)).length;
  const refLink = p.ref_code ? `https://najm.theplanetco.com/?ref=${p.ref_code}` : '';
  // last 14 days spend bars
  const days = Array.from({ length: 14 }).map((_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - 13 + i); return d; });
  const perDay = days.map((d) => logs.filter((l) => l.delta < 0 && new Date(l.created_at) >= d && new Date(l.created_at) < new Date(d.getTime() + 86400000)).reduce((a, l) => a - l.delta, 0));
  const maxDay = Math.max(1, ...perDay);
  const initials = (p.full_name || email).slice(0, 1).toUpperCase();

  return (
    <main className="wrap acc">
      <aside className="acc-side card">
        <div className="acc-id">
          <span className="ab-av big">{form.avatar ? <img src={form.avatar} alt="" /> : <span>{initials}</span>}</span>
          <b>{p.full_name || email.split('@')[0]}</b><small className="muted" dir="ltr">{email}</small>
          <span className={'acc-plan' + (active ? ' on' : '')}>{t(plan.ar, plan.en)}{active ? ` · ${daysLeft} ${t('يوم', 'days')}` : ''}</span>
        </div>
        <nav>
          {([['profile', t('الملف الشخصي', 'Profile'), 'user'], ['plan', t('الاشتراك والمدفوعات', 'Subscription'), 'card'], ['usage', t('الاستهلاك', 'Usage'), 'bolt'], ['team', t('الفريق', 'Team'), 'user'], ['referral', t('الدعوات والعمولات', 'Referrals'), 'share'], ['developers', t('المطورون', 'Developers'), 'gear']] as const).map(([k, l, ic]) => (
            <button key={k} className={tab === k ? 'on' : ''} onClick={() => go(k)}><Ico d={ic} s={17} /> {l}</button>
          ))}
          <button onClick={() => window.dispatchEvent(new Event('najm-support'))}><Ico d="chat" s={17} /> {t('الدعم الفني', 'Support')}</button>
        </nav>
      </aside>

      <section className="acc-main">
        <div className="acc-kpis">
          <div className="card"><span className="muted">{t('النجوم', 'Stars')}</span><b>{p.credits.toLocaleString('en-US')}</b><Link href="/billing?mode=pack" className="ab-link">{t('شحن', 'Top up')}</Link></div>
          <div className="card"><span className="muted">{t('استهلاك 30 يوماً', 'Used, 30 days')}</span><b>{spent30.toLocaleString('en-US')}</b><small className="muted">{builds} {t('بناء وتعديل', 'builds & edits')}</small></div>
          <div className="card"><span className="muted">{t('المشاريع', 'Projects')}</span><b>{projects}</b><small className="muted">{published} {t('منشور', 'live')}</small></div>
          <div className="card"><span className="muted">{t('عضو منذ', 'Member since')}</span><b style={{ fontSize: 20 }}>{new Date(p.created_at).toLocaleDateString('en-GB')}</b></div>
        </div>

        {tab === 'profile' && (
          <div className="card acc-card">
            <h2>{t('بياناتك', 'Your details')}</h2>
            <div className="acc-avatar">
              <span className="ab-av xl">{form.avatar ? <img src={form.avatar} alt="" /> : <span>{initials}</span>}</span>
              <label className="btn btn-ghost sm">{t('تغيير الصورة', 'Change photo')}<input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/heic,image/heif" hidden onChange={(e) => e.target.files?.[0] && uploadAvatar(e.target.files[0])} /></label>
            </div>
            <div className="acc-grid">
              <label>{t('الاسم', 'Name')}<input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
              <label>{t('رقم واتساب', 'WhatsApp')}<input className="input" dir="ltr" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="01xxxxxxxxx" /></label>
              <label>{t('اسم الشركة أو النشاط', 'Company / business')}<input className="input" value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} /></label>
              <label>{t('البريد الإلكتروني', 'Email')}<input className="input" dir="ltr" value={email} disabled /></label>
            </div>
            <button className="btn btn-mint" onClick={save} disabled={saving}>{saving ? <span className="spin" /> : t('حفظ', 'Save')}</button>
            <h3 style={{ marginTop: 28 }}>{t('الأمان', 'Security')}</h3>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><input className="input" style={{ maxWidth: 320 }} type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder={t('كلمة مرور جديدة', 'New password')} /><button className="btn btn-ghost" onClick={changePassword}>{t('تغيير كلمة المرور', 'Change password')}</button></div>
            <PasskeyBox />
            <MfaBox />
            <WaBox phone={form.phone} />
            <DatePref />
            {email && <AccountData email={email} />}
            {note && <p className="ab-msg">{note}</p>}
          </div>
        )}

        {tab === 'plan' && (
          <>
            <div className="card acc-card acc-sub">
              <div><span className="eyebrow">{t('باقتك الحالية', 'Current plan')}</span><h2>{t(plan.ar, plan.en)}</h2>
                <p className="muted">{active ? t(`فعّالة حتى ${new Date(p.plan_expires_at!).toLocaleDateString('en-GB')} (متبقٍ ${daysLeft} يوماً)${p.paddle_status === 'active' || pmOn ? '، تجديد تلقائي' : p.paddle_status === 'canceled' || pmSub?.state === 'canceled' ? '، أُلغي التجديد' : ''}`, `Active until ${new Date(p.plan_expires_at!).toLocaleDateString('en-GB')} (${daysLeft} days left)`) : t('أنت على الباقة المجانية. رقِّ باقتك لتحصل على نجوم أكثر، وربط نطاقك، وإزالة شارة نجم.', 'You are on the free plan. Upgrade for more stars, your domain, and no badge.')}</p>
                {active && <div className="acc-bar"><i style={{ width: Math.max(4, Math.min(100, (daysLeft / 30) * 100)) + '%' }} /></div>}
              </div>
              <div className="acc-sub-act"><Link href="/billing" className="btn btn-mint">{active ? t('تجديد أو ترقية', 'Renew or upgrade') : t('ترقية الباقة', 'Upgrade')}</Link><Link href="/billing?mode=pack" className="btn btn-ghost">{t('شحن النجوم', 'Top up')}</Link>{p.paddle_customer_id && <button className="btn btn-ghost" onClick={async () => { const r = await fetch('/api/paddle/portal', { method: 'POST' }); const j = await r.json().catch(() => ({})); if (j.url) window.open(j.url, '_blank', 'noopener'); else alert(t('تعذّر فتح صفحة الاشتراك، حاول لاحقاً.', 'Could not open the subscription page.')); }}>{t('إدارة الاشتراك والبطاقة', 'Manage subscription & card')}</button>}{pmOn && <button className="btn btn-ghost" onClick={async () => { if (!confirmStop()) return; const r = await fetch('/api/billing/paymob/cancel', { method: 'POST' }); if (r.ok) { setPmSub((x) => (x ? { ...x, state: 'canceled' } : x)); } else alert(t('تعذّر إيقاف التجديد الآن. حاول لاحقاً أو راسل الدعم.', 'Could not stop the renewal now. Try later or contact support.')); }}>{t('إيقاف التجديد التلقائي', 'Stop automatic renewal')}</button>}</div>
            </div>
            <Coupon onDone={() => location.reload()} />
            <div className="card acc-card">
              <h3>{t('سجل المدفوعات', 'Payment history')}</h3>
              {pays.length === 0 ? <p className="muted">{t('لا توجد مدفوعات بعد.', 'No payments yet.')}</p> : (
                <table className="table"><thead><tr><th>{t('التاريخ', 'Date')}</th><th>{t('الباقة', 'Plan')}</th><th>{t('المبلغ', 'Amount')}</th><th>{t('الطريقة', 'Method')}</th><th>{t('الحالة', 'Status')}</th></tr></thead>
                  <tbody>{pays.map((x) => <tr key={x.id}><td>{new Date(x.created_at).toLocaleDateString('en-GB')}</td><td>{x.plan}</td><td dir="ltr">{payAmount(x)}</td><td>{x.method}</td><td><span className={'pill ' + x.status}>{x.status === 'approved' ? t('مفعّلة', 'Approved') : x.status === 'pending' ? t('قيد المراجعة', 'In review') : t('مرفوضة', 'Rejected')}</span></td></tr>)}</tbody></table>
              )}
            </div>
          </>
        )}

        {tab === 'usage' && (
          <div className="card acc-card">
            <h2>{t('استهلاك النجوم', 'Credit usage')}</h2>
            <div className="acc-low">
              <div><b>{t('تنبيه انخفاض الرصيد', 'Low-balance alert')}</b><small>{t('ينبّهك نجم داخل صفحة البناء عندما يقل رصيدك عن هذا الحد. يُحفظ على هذا الجهاز.', 'Najm warns you in the builder when your balance drops below this. Saved on this device.')}</small></div>
              <div className="md-sw" role="radiogroup" aria-label={t('حد التنبيه', 'Alert level')}>{LOW_CHOICES.map((n) => <button key={n} type="button" role="radio" aria-checked={low === n} className={low === n ? 'on' : ''} onClick={() => { setLow(n); setLowAt(n); }}>{n === 0 ? t('بلا تنبيه', 'Off') : n.toLocaleString('en-US')}</button>)}</div>
            </div>
            <div className="acc-chart">{perDay.map((v, i) => <div key={i} title={`${days[i].toLocaleDateString('en-GB')}: ${v}`}><i style={{ height: Math.max(3, (v / maxDay) * 100) + '%' }} /><small>{days[i].getDate()}</small></div>)}</div>
            <table className="table"><thead><tr><th>{t('التاريخ', 'Date')}</th><th>{t('العملية', 'Activity')}</th><th>{t('النجوم', 'Stars')}</th></tr></thead>
              <tbody>{logs.map((l) => <tr key={l.id}><td>{new Date(l.created_at).toLocaleString('en-GB')}</td><td>{reasonLabel(l.reason, t)}</td><td dir="ltr" className={l.delta < 0 ? 'neg' : 'pos'}>{l.delta > 0 ? '+' : ''}{l.delta.toLocaleString('en-US')}</td></tr>)}</tbody></table>
          </div>
        )}

        {tab === 'referral' && (
          <div className="card acc-card">
            <span className="eyebrow">{t('الدعوات', 'Affiliate program')}</span>
            <h2>{t('ادعُ أصدقاءك واحصل على 1,000 نجمة عن كل دعوة', 'Invite friends, earn 1,000 stars each')}</h2>
            <p className="muted">{t('يسجّل صديقك عبر رابطك بحساب مؤكَّد، وعندما يبني أول موقع تُضاف إليك 1,000 نجمة تلقائياً. الحد 10 دعوات مدفوعة كل 30 يوماً.', 'Your friend signs up with your link using a confirmed account; when they build their first site you get 1,000 stars automatically. Up to 10 paid invitations every 30 days.')}</p>
            {refLink ? (
              <div className="acc-ref"><input className="input" dir="ltr" readOnly value={refLink} /><button className="btn btn-mint" onClick={() => { navigator.clipboard.writeText(refLink); setNote(t('نسخ الرابط', 'Copied')); }}>{t('نسخ', 'Copy')}</button>
                <a className="btn btn-ghost" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(t('ابنِ موقعك بالذكاء الاصطناعي مع نجم: ', 'Build your website with AI on Najm: ') + refLink)}`}>WhatsApp</a></div>
            ) : <p className="muted">{t('رابطك الخاص قيد التجهيز.', 'Your personal link will be ready shortly.')}</p>}
            {note && <p className="ab-msg">{note}</p>}
            <div className="acc-kpis" style={{ marginTop: 18 }}>
              <div className="card"><span className="muted">{t('سجّلوا عبر رابطك', 'Joined')}</span><b>{refs?.joined ?? 0}</b></div>
              <div className="card"><span className="muted">{t('نجوم حصلت عليها', 'Stars earned')}</span><b>{(refs?.earned ?? 0).toLocaleString('en-US')}</b></div>
            </div>
          </div>
        )}
        {tab === 'referral' && <Partner />}
        {tab === 'referral' && <AgencyBox />}

        {tab === 'team' && <><Team /><AgencyAccess /></>}
        {tab === 'developers' && <><ClaudeConnect /><DevKeys /></>}
      </section>
    </main>
  );
}

export default function Account() {
  return (<><Header minimal /><Suspense fallback={null}><AccountInner /></Suspense></>);
}

function Coupon({ onDone }: { onDone: () => void }) {
  const { t } = useUI();
  const [code, setCode] = useState(''); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function redeem() {
    if (!code.trim() || busy) return; setBusy(true); setMsg(null);
    const { data, error } = await sb().rpc('najm_redeem_coupon', { p_code: code.trim() });
    setBusy(false);
    if (error) {
      const m = error.message || '';
      setMsg({ ok: false, text: m.includes('EXPIRED') ? t('انتهت صلاحية هذه القسيمة.', 'This coupon has expired.') : m.includes('USED_UP') ? t('استُنفدت استخدامات هذه القسيمة.', 'This coupon is used up.') : m.includes('ALREADY') ? t('استخدمت هذه القسيمة من قبل.', 'You already used this coupon.') : m.includes('DISCOUNT') ? t('هذا كود خصم، أدخله في صفحة الدفع.', 'This is a discount code; enter it at checkout.') : m.includes('HAS_PLAN') ? t('لديك باقة فعّالة مختلفة. يمكنك استخدام القسيمة بعد انتهائها.', 'You have a different active plan. Use the coupon after it ends.') : m.includes('INVALID') ? t('الرمز غير صحيح.', 'Invalid code.') : t('تعذّر تفعيل القسيمة الآن. حاول لاحقاً.', 'Could not redeem right now. Try later.') });
      return;
    }
    const d = (data || {}) as { kind?: string; stars?: number; plan?: string; days?: number };
    setMsg({ ok: true, text: d.kind === 'plan' ? t(`فُعّلت الباقة لمدة ${d.days} يوماً${d.stars ? ` وأُضيفت ${d.stars.toLocaleString('en-US')} نجمة` : ''}.`, `Plan activated for ${d.days} days${d.stars ? ` and ${d.stars} stars added` : ''}.`) : t(`أُضيفت ${(d.stars || 0).toLocaleString('en-US')} نجمة إلى رصيدك.`, `${d.stars || 0} stars added to your balance.`) });
    setCode(''); setTimeout(onDone, 1800);
  }
  return (
    <div className="card acc-card">
      <h3>{t('لديك قسيمة؟', 'Have a coupon?')}</h3>
      <form className="cpn" onSubmit={(e) => { e.preventDefault(); redeem(); }}>
        <input className="input" dir="ltr" value={code} onChange={(e) => setCode(e.target.value)} placeholder="NAJM-XXXXXX" />
        <button className="btn btn-ghost" disabled={!code.trim() || busy}>{busy ? t('جارٍ التفعيل…', 'Redeeming…') : t('تفعيل', 'Redeem')}</button>
      </form>
      {msg && <p className={'cpn-msg ' + (msg.ok ? 'ok' : 'bad')}>{msg.text}</p>}
    </div>
  );
}
