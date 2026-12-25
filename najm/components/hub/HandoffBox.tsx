'use client';
import { useEffect, useState } from 'react';
import { Send, LayoutTemplate } from 'lucide-react';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import { GALLERY_CATS, GALLERY_LICENSES } from '@/components/GalleryList';
import './hub.css';

type Tr = { id: number; to_email: string; keep_access: boolean; status: string; created_at: string };
type Gal = { id: number; title: string; status: string; uses: number; note: string | null; price?: number; sales?: number; earned?: number; license?: string; rating?: number | null; ratings?: number; comments?: { stars: number; comment: string; at: string }[] };

/** For agencies and designers: hand the project to a client's account, or offer the design to the community gallery. */
export function HandoffBox({ projectId, owner }: { projectId: string; owner: boolean }) {
  const { t } = useUI();
  const [tr, setTr] = useState<Tr | null>(null); const [gal, setGal] = useState<Gal[]>([]);
  const [email, setEmail] = useState(''); const [keep, setKeep] = useState(true);
  const [g, setG] = useState({ title: '', desc: '', cat: 'other', license: '', rights: false });
  const [busy, setBusy] = useState(''); const [msg, setMsg] = useState(''); const [err, setErr] = useState('');
  async function load() {
    const s = sb();
    const [a, b, c] = await Promise.all([
      s.from('najm_transfers').select('id,to_email,keep_access,status,created_at').eq('project_id', projectId).eq('status', 'pending').maybeSingle(),
      s.from('najm_gallery').select('id,title,status,uses,note,price,license').eq('project_id', projectId).order('id', { ascending: false }),
      s.rpc('najm_gallery_mine'),
    ]);
    const mine = (c.data as Gal[] | null) || [];
    setTr((a.data as Tr) || null); setGal(((b.data as Gal[]) || []).map((x) => ({ ...x, ...(mine.find((m) => m.id === x.id) || {}) })));
  }
  useEffect(() => { if (owner) load(); }, [projectId, owner]); // eslint-disable-line
  if (!owner) return <div className="card db"><p className="muted">{t('التسليم والمعرض متاحان لصاحب المشروع فقط.', 'Handoff and the gallery are for the project owner only.')}</p></div>;

  const e2 = (m: string) => m.includes('PLAN') ? t('هذه الميزة متاحة في الباقات المدفوعة.', 'This is available on paid plans.') : m.includes('SELF') ? t('هذا بريدك أنت.', 'That is your own email.') : m.includes('EMAIL') ? t('اكتب بريداً صحيحاً.', 'Enter a valid email.') : m.includes('TITLE') ? t('اكتب عنواناً للقالب من 3 أحرف على الأقل.', 'Give the template a title of at least 3 letters.') : m.includes('LIMIT') ? t('لديك عشرة قوالب في المعرض. اسحب واحداً أولاً.', 'You have ten templates in the gallery. Withdraw one first.') : m.includes('LICENSE') ? t('اختر ترخيص القالب.', 'Choose a licence for the template.') : m.includes('RIGHTS') ? t('أكّد أنك تملك حقوق التصميم وصوره.', 'Confirm you hold the rights to the design and its pictures.') : m.includes('TOO_BIG') ? t('الصفحة أكبر من أن تُنشر كقالب.', 'The page is too large to share as a template.') : t('تعذّر التنفيذ. حاول مرة أخرى.', 'Could not do that. Try again.');
  async function start() {
    if (!email.trim()) return;
    if (!window.confirm(t(`سيصبح ${email.trim()} مالك المشروع بعد قبوله، ويُدفع للمشروع من حسابه. مفاتيح الدفع والتكاملات المرتبطة بحسابك تُزال من المشروع عند القبول. متابعة؟`, `${email.trim()} becomes the owner once they accept, and the project is paid from their account. Payment keys and integrations tied to your account are removed from the project on acceptance. Continue?`))) return;
    setBusy('tr'); setErr(''); setMsg('');
    const { data, error } = await sb().rpc('najm_transfer_start', { p_project: projectId, p_email: email.trim(), p_keep: keep });
    setBusy('');
    if (error) { setErr(e2(error.message || '')); return; }
    setMsg(data === 'notified' ? t('أُرسل الطلب ووصل للعميل إشعار في حسابه.', 'Sent. The client got a notification in their account.') : t('أُرسل الطلب. سيظهر للعميل حين ينشئ حساباً في نجم بهذا البريد خلال 14 يوماً.', 'Sent. The client sees it once they sign up to Najm with this email within 14 days.'));
    setEmail(''); load();
  }
  async function cancel() { await sb().rpc('najm_transfer_cancel', { p_project: projectId }); load(); }
  async function submit() {
    setBusy('g'); setErr(''); setMsg('');
    const { error } = await sb().rpc('najm_gallery_submit', { p_project: projectId, p_title: g.title, p_desc: g.desc, p_cat: g.cat, p_license: g.license, p_rights: g.rights });
    setBusy('');
    if (error) { setErr(e2(error.message || '')); return; }
    setMsg(t('أُرسل القالب للمراجعة. يصلك إشعار حين يُنشر.', 'Sent for review. You will be notified when it goes live.')); setG({ title: '', desc: '', cat: 'other', license: '', rights: false }); load();
  }
  async function setPrice(x: Gal, v: string) {
    const n = Math.max(0, Math.min(2000, Math.round(Number(v) || 0)));
    if (n === (x.price || 0)) return;
    const { error } = await sb().rpc('najm_gallery_set_price', { p_id: x.id, p_price: n });
    if (error) { setErr(t('تعذّر حفظ السعر.', 'Could not save the price.')); return; }
    setMsg(n ? t(`سعر القالب ${n} نجمة. تحصل على 70% من كل بيعة نجوماً في رصيدك.`, `Template price: ${n} stars. You get 70% of each sale as stars.`) : t('القالب مجاني الآن.', 'The template is free now.')); load();
  }
  async function setLicense(x: Gal, v: string) {
    if (v === (x.license || 'commercial')) return;
    const { error } = await sb().rpc('najm_gallery_set_license', { p_id: x.id, p_license: v });
    if (error) { setErr(t('تعذّر حفظ الترخيص.', 'Could not save the licence.')); return; }
    setMsg(t('حُفظ الترخيص. يسري على من يبدأ من القالب من الآن.', 'Licence saved. It applies to people who start from the template from now on.')); load();
  }
  async function withdraw(x: Gal) { await sb().rpc('najm_gallery_withdraw', { p_id: x.id }); load(); }
  const GS: Record<string, [string, string]> = { pending: ['قيد المراجعة', 'In review'], live: ['منشور', 'Live'], hidden: ['مسحوب', 'Withdrawn'] };

  return (
    <div className="card db ho">
      {msg && <div className="ok">{msg}</div>}{err && <div className="err">{err}</div>}
      <h3><Send size={18} /> {t('تسليم المشروع لعميل', 'Hand the project to a client')}</h3>
      <p className="muted">{t('إن بنيت هذا المشروع لعميل، انقل ملكيته إلى حسابه في نجم. يبقى الموقع والنطاق والطلبات كما هي، ويصبح العميل هو صاحب المشروع ويدفع من رصيده. يمكنك أن تبقى عضواً محرراً لتكمل الدعم.', 'If you built this for a client, move it to their Najm account. The site, domain and orders stay as they are; the client becomes the owner and pays from their balance. You can stay on as an editor to keep supporting them.')}</p>
      {tr ? (
        <div className="ho-pend"><span>{t('بانتظار قبول', 'Waiting for')} <b dir="ltr">{tr.to_email}</b></span><button className="btn btn-ghost sm" onClick={cancel}>{t('إلغاء الطلب', 'Cancel')}</button></div>
      ) : (
        <div className="ho-form">
          <input className="input" dir="ltr" type="email" placeholder="client@company.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          <label className="ho-ck"><input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} /> {t('أبقِني عضواً محرراً بعد النقل', 'Keep me as an editor after the handoff')}</label>
          <div><button className="btn btn-primary sm" disabled={busy === 'tr' || !email.trim()} onClick={start}>{t('أرسل طلب النقل', 'Send handoff request')}</button></div>
        </div>
      )}

      <h3 style={{ marginTop: 22 }}><LayoutTemplate size={18} /> {t('شارك التصميم في معرض القوالب', 'Share the design in the template gallery')}</h3>
      <p className="muted">{t('تُرسل نسخة من الصفحة الحالية لتصبح قالباً يبدأ منه الآخرون. استبدل قبل الإرسال أي بيانات حقيقية مثل الهاتف والعنوان والأسعار، لأن القالب يُنسخ كما هو. يراجعه فريق نجم قبل النشر.', 'A copy of the current page becomes a template others can start from. Replace any real details such as phone, address and prices first, because the template is copied as is. The Najm team reviews it before it goes live.')}</p>
      {gal.length > 0 && <ul className="ho-gal">{gal.map((x) => <li key={x.id}><b>{x.title}</b> <span className="muted">· {t(...(GS[x.status] || [x.status, x.status]))}{x.status === 'live' ? ` · ${x.uses} ${t('استخدام', 'uses')}` : ''}{x.note ? ` · ${x.note}` : ''}{x.sales ? ` · ${t(`${x.sales} بيعة، ربحت ${x.earned} نجمة`, `${x.sales} sales, ${x.earned} stars earned`)}` : ''}</span>
            {x.status !== 'hidden' && <label className="ho-price">{t('السعر بالنجوم', 'Price in stars')}<input className="input" type="number" min={0} max={2000} defaultValue={x.price || 0} onBlur={(e) => setPrice(x, e.target.value)} aria-label={t('سعر القالب بالنجوم، 0 للمجاني', 'Template price in stars, 0 for free')} /></label>}{x.status !== 'hidden' && <label className="ho-price">{t('الترخيص', 'Licence')}<select className="input" value={x.license || 'commercial'} onChange={(e) => setLicense(x, e.target.value)}>{GALLERY_LICENSES.map(([v, a, b]) => <option key={v} value={v}>{t(a, b)}</option>)}</select></label>}{x.status !== 'hidden' && <button className="ab-link" onClick={() => withdraw(x)}>{t('اسحب', 'Withdraw')}</button>}
            {(x.ratings || 0) > 0 && <div className="muted" style={{ fontSize: 13 }}>{t(`التقييم ${x.rating} من 5 (${x.ratings} تقييم)`, `Rated ${x.rating} of 5 (${x.ratings} ratings)`)}{x.comments && x.comments.length > 0 && <ul className="ho-cm">{x.comments.map((c, i) => <li key={i}>{c.stars}/5 · {c.comment}</li>)}</ul>}</div>}</li>)}</ul>}
      <div className="ho-form">
        <input className="input" maxLength={80} placeholder={t('عنوان القالب، مثل: مطعم مشويات عصري', 'Template title, e.g. Modern grill restaurant')} value={g.title} onChange={(e) => setG({ ...g, title: e.target.value })} />
        <input className="input" maxLength={400} placeholder={t('وصف قصير (اختياري)', 'Short description (optional)')} value={g.desc} onChange={(e) => setG({ ...g, desc: e.target.value })} />
        <select className="input" value={g.cat} onChange={(e) => setG({ ...g, cat: e.target.value })}>{GALLERY_CATS.map(([v, a, b]) => <option key={v} value={v}>{t(a, b)}</option>)}</select>
        <select className="input" value={g.license} onChange={(e) => setG({ ...g, license: e.target.value })} aria-label={t('ترخيص القالب', 'Template licence')}><option value="">{t('اختر الترخيص (مطلوب)', 'Choose a licence (required)')}</option>{GALLERY_LICENSES.map(([v, a, b]) => <option key={v} value={v}>{t(a, b)}</option>)}</select>
        <label className="ho-ck"><input type="checkbox" checked={g.rights} onChange={(e) => setG({ ...g, rights: e.target.checked })} /> {t('أؤكد أن التصميم من عملي أو أملك حق مشاركته، وأن صوره ونصوصه لا تخص غيري دون إذن.', 'I confirm the design is my own work or I have the right to share it, and its pictures and text belong to no one else without permission.')}</label>
        <div><button className="btn btn-ghost sm" disabled={busy === 'g' || g.title.trim().length < 3 || !g.license || !g.rights} onClick={submit}>{t('أرسل للمراجعة', 'Send for review')}</button></div>
      </div>
    </div>
  );
}
