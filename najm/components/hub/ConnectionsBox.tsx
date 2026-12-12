'use client';
import { useEffect, useState } from 'react';
import { useUI } from '@/components/providers';
import './hub.css';

type Conn = { kind: 'telegram' | 'slack' | 'stripe' | 'github' | 'resend' | 'twilio' | 'hubspot' | 'odoo' | 'gitlab' | 'bitbucket' | 'sendgrid' | 'mailgun' | 'paypal'; info: Record<string, unknown>; verified_at: string };

/** Telegram, Slack and Stripe with the owner's own accounts. Credentials are checked with the service before saving and are never shown again. */
export function ConnectionsBox({ projectId }: { projectId: string }) {
  const { t } = useUI();
  const [list, setList] = useState<Conn[] | null>(null); const [off, setOff] = useState(false);
  const [tg, setTg] = useState({ token: '', chat: '' }); const [sl, setSl] = useState(''); const [st, setSt] = useState(''); const [gh, setGh] = useState({ token: '', repo: '', branch: 'main' });
  const [rs, setRs] = useState({ key: '', from: '' }); const [sg, setSg] = useState({ key: '', from: '' }); const [pp, setPp] = useState({ id: '', secret: '', mode: 'live' }); const [mg, setMg] = useState({ key: '', domain: '', region: 'us', from: '' }); const [tw, setTw] = useState({ sid: '', token: '', from: '' }); const [hs, setHs] = useState(''); const [od, setOd] = useState({ url: '', db: '', user: '', key: '' }); const [gl, setGl] = useState({ token: '', repo: '', branch: 'main' }); const [bb, setBb] = useState({ token: '', repo: '', branch: 'main' });
  const [busy, setBusy] = useState(''); const [msg, setMsg] = useState(''); const [err, setErr] = useState('');
  async function load() {
    const r = await fetch('/api/connections?project=' + projectId, { cache: 'no-store' });
    if (r.status === 503) { setOff(true); return; }
    if (r.ok) setList(((await r.json()).connections as Conn[]) || []);
  }
  useEffect(() => { load(); }, [projectId]); // eslint-disable-line
  const E: Record<string, [string, string]> = {
    TG_TOKEN: ['رمز البوت غير صحيح. انسخه كما أعطاك إياه BotFather.', 'The bot token is not valid. Copy it exactly as BotFather gave it.'],
    TG_CHAT: ['اكتب معرّف المحادثة رقماً أو @اسم_القناة.', 'Enter the chat id as a number or @channel_name.'],
    TG_CHAT_UNREACHABLE: ['البوت لا يرى هذه المحادثة. أضفه إلى المجموعة أو القناة، أو أرسل له رسالة أولاً، ثم أعد المحاولة.', 'The bot cannot see this chat. Add it to the group or channel, or message it first, then try again.'],
    SLACK_URL: ['الرابط ليس رابط Incoming Webhook من Slack.', 'This is not a Slack incoming webhook link.'],
    STRIPE_KEY: ['مفتاح Stripe غير صحيح أو لا يعمل.', 'The Stripe key is not valid or does not work.'],
    UNREACHABLE: ['تعذّر الوصول إلى الخدمة الآن. حاول بعد قليل.', 'Could not reach the service right now. Try again shortly.'],
    GH_TOKEN: ['رمز GitHub غير صحيح أو منتهي.', 'The GitHub token is not valid or has expired.'],
    GH_REPO: ['لم نجد المستودع. اكتبه بالشكل owner/name وتأكد أن الرمز يصل إليه.', 'Repository not found. Write it as owner/name and make sure the token can reach it.'],
    GH_PUSH: ['الرمز لا يملك صلاحية الكتابة في هذا المستودع. فعّل Contents: Read and write.', 'The token cannot write to this repository. Turn on Contents: Read and write.'],
    RATE: ['محاولات كثيرة. انتظر عشر دقائق.', 'Too many tries. Wait ten minutes.'],
    RESEND_KEY: ['مفتاح Resend غير صحيح.', 'The Resend key is not valid.'],
    FROM_EMAIL: ['اكتب عنوان المُرسِل كاملاً، مثل orders@yourdomain.com.', 'Enter the full sender address, like orders@yourdomain.com.'],
    RESEND_DOMAIN: ['نطاق عنوان المُرسِل غير موثّق في حسابك على Resend. وثّقه من Resend ثم أعد المحاولة.', 'The sender domain is not verified in your Resend account. Verify it there and try again.'],
    TW_KEY: ['رقم الحساب (Account SID) أو رمز Twilio غير صحيح.', 'The Twilio Account SID or token is not valid.'],
    TW_FROM: ['اكتب رقم الإرسال بالصيغة الدولية مثل +201…، أو معرّف Messaging Service.', 'Enter the sending number in international format like +1…, or a Messaging Service id.'],
    ODOO_URL: ['عنوان Odoo غير صحيح. اكتب عنوان شركتك مثل mycompany.odoo.com.', 'The Odoo address is not valid. Enter your address, like mycompany.odoo.com.'],
    ODOO_LOGIN: ['تعذّر الدخول إلى Odoo. تأكد من اسم قاعدة البيانات والبريد ومفتاح API.', 'Could not sign in to Odoo. Check the database name, the email and the API key.'],
    ODOO_ERROR: ['ردّ Odoo بخطأ. تأكد أن الحساب يملك صلاحية العملاء المحتملين.', 'Odoo answered with an error. Check that the user can create leads.'],
    BB_TOKEN: ['رمز Bitbucket غير صحيح. أنشئ Repository Access Token بصلاحية القراءة والكتابة.', 'The Bitbucket token is not valid. Create a repository access token with read and write.'],
    BB_REPO: ['لم أجد المستودع على Bitbucket أو الفرع غير صالح. اكتبه مثل workspace/repository.', 'Repository not found on Bitbucket or the branch is not valid. Write it like workspace/repository.'],
    GL_TOKEN: ['رمز GitLab غير صحيح. أنشئ Access Token بصلاحية api.', 'The GitLab token is not valid. Create an access token with the api scope.'],
    GL_REPO: ['لم أجد المستودع على GitLab أو الفرع غير صالح. اكتبه مثل group/project.', 'Repository not found on GitLab or the branch is not valid. Write it like group/project.'],
    GL_PUSH: ['الرمز لا يملك صلاحية الكتابة في المستودع.', 'The token cannot write to the repository.'],
    HS_TOKEN: ['رمز HubSpot غير صحيح أو لا يملك صلاحية جهات الاتصال.', 'The HubSpot token is not valid or cannot reach contacts.'],
    PP_KEY: ['بيانات تطبيق PayPal غير صحيحة، أو اخترت الوضع الخطأ (حقيقي أو تجريبي).', 'The PayPal app credentials are not valid, or the mode (live or sandbox) is wrong.'],
    SG_KEY: ['مفتاح SendGrid غير صحيح.', 'The SendGrid key is not valid.'],
    SG_SCOPE: ['مفتاح SendGrid لا يملك صلاحية Mail Send. أنشئ مفتاحاً بهذه الصلاحية.', 'The SendGrid key cannot send mail. Create a key with Mail Send.'],
    SG_SENDER: ['عنوان المُرسِل غير موثّق في SendGrid. وثّق النطاق أو المُرسِل هناك ثم أعد المحاولة.', 'The sender is not verified in SendGrid. Verify the domain or sender there and try again.'],
    MG_KEY: ['مفتاح Mailgun غير صحيح، أو اخترت المنطقة الخطأ.', 'The Mailgun key is not valid, or the region is wrong.'],
    MG_DOMAIN: ['لم أجد هذا النطاق في حسابك على Mailgun.', 'This domain is not in your Mailgun account.'],
    MG_UNVERIFIED: ['النطاق غير مفعّل بعد في Mailgun. أكمل توثيقه هناك.', 'The domain is not active yet in Mailgun. Finish verifying it there.'],
    MG_FROM: ['عنوان المُرسِل يجب أن يكون على نطاق Mailgun نفسه.', 'The sender address must be on the Mailgun domain.'],
    NO_PHONE: ['أضف رقم جوالك بالصيغة الدولية في حسابك لتصلك رسالة الاختبار.', 'Add your mobile number in international format to your account to get the test.'],
  };
  async function post(body: Record<string, unknown>) {
    const r = await fetch('/api/connections', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ project: projectId, ...body }) });
    return { ok: r.ok, j: (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string } };
  }
  async function save(kind: Conn['kind'], body: Record<string, unknown>) {
    setBusy(kind); setErr(''); setMsg('');
    const r = await post({ action: 'save', kind, ...body });
    setBusy('');
    if (!r.ok) { const e = E[r.j.error || ''] || ['تعذّر الحفظ. حاول مرة أخرى.', 'Could not save. Try again.']; setErr(t(e[0], e[1])); return; }
    setMsg(t('تم الربط بعد التحقق.', 'Connected after checking.')); setTg({ token: '', chat: '' }); setSl(''); setSt(''); setGh({ token: '', repo: '', branch: 'main' }); setRs({ key: '', from: '' }); setSg({ key: '', from: '' }); setPp({ id: '', secret: '', mode: 'live' }); setMg({ key: '', domain: '', region: 'us', from: '' }); setTw({ sid: '', token: '', from: '' }); setHs(''); setOd({ url: '', db: '', user: '', key: '' }); setGl({ token: '', repo: '', branch: 'main' }); setBb({ token: '', repo: '', branch: 'main' }); load();
  }
  async function test(kind: Conn['kind']) { setBusy('t' + kind); setErr(''); setMsg(''); const r = await post({ action: 'test', kind }); setBusy(''); r.j.ok ? setMsg(t('أُرسلت رسالة الاختبار.', 'Test message sent.')) : setErr(t('لم تصل رسالة الاختبار.', 'The test message did not go through.')); }
  async function remove(kind: Conn['kind']) { if (!window.confirm(t('إلغاء الربط؟ تتوقف خطوات الأتمتة التي تستخدمه.', 'Disconnect? Automation steps using it will stop.'))) return; await post({ action: 'remove', kind }); load(); }
  const c = (k: Conn['kind']) => list?.find((x) => x.kind === k);
  if (off) return null;
  const Row = ({ k, title, desc, children }: { k: Conn['kind']; title: string; desc: string; children: React.ReactNode }) => {
    const x = c(k); const i = (x?.info || {}) as Record<string, string | boolean>;
    return (
      <div className="cn-row">
        <div className="cn-h"><b>{title}</b>{x ? <span className="cn-on">{t('متصل', 'Connected')}</span> : null}</div>
        <small className="muted">{desc}</small>
        {x ? (
          <div className="cn-info">
            {k === 'telegram' && <span dir="auto">@{String(i.bot)} → {String(i.chat)}</span>}
            {k === 'slack' && <span dir="ltr">{String(i.hint)}</span>}
            {k === 'github' && <span dir="ltr">{String(i.repo)} · {String(i.branch)}{i.private ? ' · private' : ''}</span>}
            {(k === 'resend' || k === 'sendgrid' || k === 'mailgun') && <span dir="ltr">{String(i.from)}{i.checked === false ? ' · ' + t('يُتحقق من المُرسِل عند أول رسالة', 'sender checked on the first email') : ''}</span>}
            {k === 'twilio' && <span dir="auto">{String(i.name || '')} · {String(i.from)}</span>}
            {k === 'hubspot' && <span dir="ltr">HubSpot {String(i.hint || '')}</span>}
            {k === 'bitbucket' && <span dir="ltr">{String(i.repo || '')} · {String(i.branch || '')}</span>}
            {k === 'gitlab' && <span dir="ltr">{String(i.repo || '')} · {String(i.branch || '')}</span>}
            {k === 'odoo' && <span dir="ltr">{String(i.host || '')} · {String(i.db || '')} · {String(i.user || '')}{i.crm === false ? ' · ' + t('بلا تطبيق CRM: تُضاف جهات اتصال', 'no CRM app: contacts are added') : ''}</span>}
            {k === 'paypal' && <span dir="auto">PayPal {String(i.hint || '')} · {i.live ? t('حساب حقيقي', 'Live') : t('وضع التجربة', 'Sandbox')}</span>}
            {k === 'stripe' && <span dir="auto">{[String(i.name || i.account || '') || t('مفتاح مقيّد', 'Restricted key'), String(i.country || '').toUpperCase(), String(i.currency || '').toUpperCase(), i.live ? t('حساب حقيقي', 'Live') : t('وضع التجربة', 'Test mode')].filter(Boolean).join(' · ')}</span>}
            <div className="cn-act">{k !== 'stripe' && k !== 'paypal' && k !== 'github' && k !== 'hubspot' && k !== 'odoo' && k !== 'gitlab' && k !== 'bitbucket' && <button className="btn btn-ghost sm" disabled={!!busy} onClick={() => test(k)}>{t('أرسل رسالة اختبار', 'Send a test')}</button>}<button className="btn btn-ghost sm" onClick={() => remove(k)}>{t('إلغاء الربط', 'Disconnect')}</button></div>
          </div>
        ) : children}
      </div>
    );
  };
  return (
    <div className="card db cn">
      <h3>{t('ربط خدماتك', 'Connect your services')}</h3>
      <p className="muted">{t('تُربط هذه الخدمات بحساباتك أنت. نتحقق من كل مفتاح مع الخدمة قبل حفظه، ولا يظهر بعد الحفظ لأحد، حتى أنت.', 'These use your own accounts. Each key is checked with the service before saving and is never shown again, not even to you.')}</p>
      {msg && <div className="ok">{msg}</div>}{err && <div className="err">{err}</div>}
      <Row k="telegram" title="Telegram" desc={t('تنبيهات الطلبات والحجوزات في محادثة أو مجموعة أو قناة على Telegram. أنشئ بوتاً من @BotFather وأضفه إلى المحادثة.', 'Order and booking alerts in a Telegram chat, group or channel. Create a bot with @BotFather and add it to the chat.')}>
        <div className="cn-f"><input className="input" dir="ltr" placeholder="123456789:AA…" value={tg.token} onChange={(e) => setTg({ ...tg, token: e.target.value })} autoComplete="off" /><input className="input" dir="ltr" placeholder="-1001234567890 / @channel" value={tg.chat} onChange={(e) => setTg({ ...tg, chat: e.target.value })} /><button className="btn btn-primary sm" disabled={busy === 'telegram' || !tg.token || !tg.chat} onClick={() => save('telegram', tg)}>{t('تحقق واربط', 'Check and connect')}</button></div>
      </Row>
      <Row k="slack" title="Slack" desc={t('رسائل في قناة Slack لفريقك. أنشئ Incoming Webhook من إعدادات تطبيق Slack والصق رابطه.', 'Messages in a Slack channel for your team. Create an Incoming Webhook in your Slack app settings and paste its link.')}>
        <div className="cn-f"><input className="input" dir="ltr" placeholder="https://hooks.slack.com/services/…" value={sl} onChange={(e) => setSl(e.target.value)} autoComplete="off" /><button className="btn btn-primary sm" disabled={busy === 'slack' || !sl} onClick={() => save('slack', { url: sl })}>{t('اربط', 'Connect')}</button></div>
      </Row>
      <Row k="stripe" title="Stripe" desc={t('الدفع بالبطاقة بعملات متعددة عبر حسابك في Stripe، إلى جانب Paymob. يُفضّل مفتاح مقيد (rk_) بصلاحية إنشاء جلسات الدفع وقراءتها فقط.', 'Card payments in many currencies through your own Stripe account, alongside Paymob. A restricted key (rk_) that can only create and read Checkout Sessions is best.')}>
        <div className="cn-f"><input className="input" dir="ltr" placeholder="rk_live_… / sk_live_…" value={st} onChange={(e) => setSt(e.target.value)} autoComplete="off" /><button className="btn btn-primary sm" disabled={busy === 'stripe' || !st} onClick={() => save('stripe', { key: st })}>{t('تحقق واربط', 'Check and connect')}</button></div>
      </Row>
      <Row k="paypal" title="PayPal" desc={t('الدفع عبر PayPal في متجر موقعك بحسابك التجاري، ويصلك المال مباشرة. يعمل حين تكون عملة المتجر الدولار أو اليورو أو الجنيه الإسترليني أو الدولار الكندي أو الأسترالي. من developer.paypal.com أنشئ تطبيق REST وانسخ Client ID و Secret.', 'PayPal checkout in your site store with your business account; the money comes straight to you. Works when the store currency is USD, EUR, GBP, CAD or AUD. At developer.paypal.com create a REST app and copy its Client ID and Secret.')}>
        <div className="cn-f"><input className="input" dir="ltr" placeholder="Client ID" value={pp.id} onChange={(e) => setPp({ ...pp, id: e.target.value })} autoComplete="off" /><input className="input" dir="ltr" placeholder="Secret" value={pp.secret} onChange={(e) => setPp({ ...pp, secret: e.target.value })} autoComplete="off" /><select className="input" style={{ maxWidth: 130 }} value={pp.mode} onChange={(e) => setPp({ ...pp, mode: e.target.value })} aria-label={t('الوضع', 'Mode')}><option value="live">{t('حقيقي', 'Live')}</option><option value="sandbox">{t('تجريبي', 'Sandbox')}</option></select><button className="btn btn-primary sm" disabled={!!busy || !pp.id || !pp.secret} onClick={() => save('paypal', pp)}>{busy === 'paypal' ? '…' : t('تحقق واربط', 'Check and connect')}</button></div>
      </Row>
      <Row k="github" title="GitHub" desc={t('ارفع ملفات المشروع إلى مستودعك على GitHub أو اسحبها منه، من تبويب «الملفات والكود». أنشئ رمزاً دقيقاً (Fine-grained token) لمستودع واحد بصلاحية Contents: Read and write.', 'Push the project files to your GitHub repository or pull them back, from the Files and code tab. Create a fine-grained token for one repository with Contents: Read and write.')}>
        <div className="cn-f"><input className="input" dir="ltr" placeholder="github_pat_…" value={gh.token} onChange={(e) => setGh({ ...gh, token: e.target.value })} autoComplete="off" /><input className="input" dir="ltr" placeholder="owner/repository" value={gh.repo} onChange={(e) => setGh({ ...gh, repo: e.target.value })} /><input className="input" dir="ltr" style={{ maxWidth: 140 }} placeholder="main" value={gh.branch} onChange={(e) => setGh({ ...gh, branch: e.target.value })} /><button className="btn btn-primary sm" disabled={busy === 'github' || !gh.token || !gh.repo} onClick={() => save('github', gh)}>{t('تحقق واربط', 'Check and connect')}</button></div>
      </Row>
      <Row k="gitlab" title="GitLab" desc={t('ارفع ملفات المشروع إلى مستودعك على GitLab أو اسحبها منه، من تبويب «الملفات والكود». أنشئ Access Token للمشروع بصلاحية api ودور Developer على الأقل.', 'Push the project files to your GitLab repository or pull them back, from the Files and code tab. Create a project access token with the api scope and at least the Developer role.')}>
        <div className="cn-f"><input className="input" dir="ltr" placeholder="glpat-…" value={gl.token} onChange={(e) => setGl({ ...gl, token: e.target.value })} autoComplete="off" /><input className="input" dir="ltr" placeholder="group/project" value={gl.repo} onChange={(e) => setGl({ ...gl, repo: e.target.value })} /><input className="input" dir="ltr" style={{ maxWidth: 140 }} placeholder="main" value={gl.branch} onChange={(e) => setGl({ ...gl, branch: e.target.value })} /><button className="btn btn-primary sm" disabled={!!busy || !gl.token || !gl.repo} onClick={() => save('gitlab', gl)}>{busy === 'gitlab' ? '…' : t('تحقق واربط', 'Check and connect')}</button></div>
      </Row>
      <Row k="bitbucket" title="Bitbucket" desc={t('ارفع ملفات المشروع إلى مستودعك على Bitbucket أو اسحبها منه. من إعدادات المستودع أنشئ Repository Access Token بصلاحية Repositories: Read و Write.', 'Push the project files to your Bitbucket repository or pull them back. In the repository settings create a repository access token with Repositories: Read and Write.')}>
        <div className="cn-f"><input className="input" dir="ltr" placeholder="Access token" value={bb.token} onChange={(e) => setBb({ ...bb, token: e.target.value })} autoComplete="off" /><input className="input" dir="ltr" placeholder="workspace/repository" value={bb.repo} onChange={(e) => setBb({ ...bb, repo: e.target.value })} /><input className="input" dir="ltr" style={{ maxWidth: 140 }} placeholder="main" value={bb.branch} onChange={(e) => setBb({ ...bb, branch: e.target.value })} /><button className="btn btn-primary sm" disabled={!!busy || !bb.token || !bb.repo} onClick={() => save('bitbucket', bb)}>{busy === 'bitbucket' ? '…' : t('تحقق واربط', 'Check and connect')}</button></div>
      </Row>
      <Row k="resend" title={t('بريد من نطاقك (Resend)', 'Email from your domain (Resend)')} desc={t('رسائل البريد للعملاء وأكواد الدخول لمستخدمي موقعك تخرج من عنوانك أنت، مثل orders@نطاقك. أنشئ مفتاحاً من Resend ووثّق نطاقك هناك.', 'Customer emails and sign-in codes for your site users go out from your own address. Create a key in Resend and verify your domain there.')}>
        <div className="cn-f"><input className="input" dir="ltr" placeholder="re_…" value={rs.key} onChange={(e) => setRs({ ...rs, key: e.target.value })} autoComplete="off" /><input className="input" dir="ltr" placeholder="orders@yourdomain.com" value={rs.from} onChange={(e) => setRs({ ...rs, from: e.target.value })} autoComplete="off" /><button className="btn btn-primary sm" disabled={!!busy || !rs.key || !rs.from} onClick={() => save('resend', rs)}>{busy === 'resend' ? '…' : t('اربط', 'Connect')}</button></div>
      </Row>
      <Row k="sendgrid" title={t('بريد من نطاقك (SendGrid)', 'Email from your domain (SendGrid)')} desc={t('بديل لـResend: رسائل العملاء وأكواد الدخول من عنوانك عبر SendGrid. أنشئ مفتاح API بصلاحية Mail Send، ووثّق النطاق أو المُرسِل هناك. إن ربطت أكثر من خدمة بريد تُستخدم Resend أولاً ثم SendGrid ثم Mailgun.', 'An alternative to Resend: customer emails and sign-in codes from your address through SendGrid. Create an API key with Mail Send and verify the domain or sender there. With more than one email service, Resend is used first, then SendGrid, then Mailgun.')}>
        <div className="cn-f"><input className="input" dir="ltr" placeholder="SG.…" value={sg.key} onChange={(e) => setSg({ ...sg, key: e.target.value })} autoComplete="off" /><input className="input" dir="ltr" placeholder="orders@yourdomain.com" value={sg.from} onChange={(e) => setSg({ ...sg, from: e.target.value })} autoComplete="off" /><button className="btn btn-primary sm" disabled={!!busy || !sg.key || !sg.from} onClick={() => save('sendgrid', sg)}>{busy === 'sendgrid' ? '…' : t('تحقق واربط', 'Check and connect')}</button></div>
      </Row>
      <Row k="mailgun" title={t('بريد من نطاقك (Mailgun)', 'Email from your domain (Mailgun)')} desc={t('بديل آخر: البريد من نطاقك عبر Mailgun. اكتب مفتاح API الخاص ونطاق الإرسال الموثّق ومنطقة الحساب.', 'Another alternative: email from your domain through Mailgun. Enter the private API key, the verified sending domain and the account region.')}>
        <div className="cn-f"><input className="input" dir="ltr" placeholder="Private API key" value={mg.key} onChange={(e) => setMg({ ...mg, key: e.target.value })} autoComplete="off" /><input className="input" dir="ltr" placeholder="mg.yourdomain.com" value={mg.domain} onChange={(e) => setMg({ ...mg, domain: e.target.value })} autoComplete="off" /><select className="input" style={{ maxWidth: 110 }} value={mg.region} onChange={(e) => setMg({ ...mg, region: e.target.value })} aria-label={t('المنطقة', 'Region')}><option value="us">US</option><option value="eu">EU</option></select><input className="input" dir="ltr" placeholder="orders@mg.yourdomain.com" value={mg.from} onChange={(e) => setMg({ ...mg, from: e.target.value })} autoComplete="off" /><button className="btn btn-primary sm" disabled={!!busy || !mg.key || !mg.domain || !mg.from} onClick={() => save('mailgun', mg)}>{busy === 'mailgun' ? '…' : t('تحقق واربط', 'Check and connect')}</button></div>
      </Row>
      <Row k="twilio" title={t('رسائل SMS (Twilio)', 'Text messages (Twilio)')} desc={t('رسائل نصية لك أو لعملائك من الأتمتة، وأكواد الدخول لمستخدمي موقعك برسالة نصية عندما لا يكون واتساب مفعّلاً.', 'Text messages to you or your customers from automations, and sign-in codes for your site users by SMS when WhatsApp is not set up.')}>
        <div className="cn-f"><input className="input" dir="ltr" placeholder="AC…" value={tw.sid} onChange={(e) => setTw({ ...tw, sid: e.target.value })} autoComplete="off" /><input className="input" dir="ltr" placeholder="Auth token" value={tw.token} onChange={(e) => setTw({ ...tw, token: e.target.value })} autoComplete="off" /><input className="input" dir="ltr" placeholder="+1… / MG…" value={tw.from} onChange={(e) => setTw({ ...tw, from: e.target.value })} autoComplete="off" /><button className="btn btn-primary sm" disabled={!!busy || !tw.sid || !tw.token || !tw.from} onClick={() => save('twilio', tw)}>{busy === 'twilio' ? '…' : t('اربط', 'Connect')}</button></div>
      </Row>
      <Row k="hubspot" title="HubSpot" desc={t('يضيف عملاء موقعك إلى جهات الاتصال في HubSpot من خطوة في الأتمتة. أنشئ Private App بصلاحية crm.objects.contacts والصق رمزه.', 'Adds your site customers to HubSpot contacts from an automation step. Create a Private App with crm.objects.contacts and paste its token.')}>
        <div className="cn-f"><input className="input" dir="ltr" placeholder="pat-…" value={hs} onChange={(e) => setHs(e.target.value)} autoComplete="off" /><button className="btn btn-primary sm" disabled={!!busy || !hs} onClick={() => save('hubspot', { token: hs })}>{busy === 'hubspot' ? '…' : t('اربط', 'Connect')}</button></div>
      </Row>
      <Row k="odoo" title="Odoo" desc={t('يضيف عملاء موقعك عملاءً محتملين في Odoo CRM من خطوة في الأتمتة. في Odoo افتح «تفضيلاتي» ثم «الأمان الخاص بالحساب» وأنشئ مفتاح API.', 'Adds your site customers as leads in Odoo CRM from an automation step. In Odoo open My Preferences, then Account Security, and create an API key.')}>
        <div className="cn-f"><input className="input" dir="ltr" placeholder="mycompany.odoo.com" value={od.url} onChange={(e) => setOd({ ...od, url: e.target.value })} autoComplete="off" /><input className="input" dir="ltr" style={{ maxWidth: 160 }} placeholder={t('اسم قاعدة البيانات', 'Database name')} value={od.db} onChange={(e) => setOd({ ...od, db: e.target.value })} autoComplete="off" /><input className="input" dir="ltr" placeholder="you@company.com" value={od.user} onChange={(e) => setOd({ ...od, user: e.target.value })} autoComplete="off" /><input className="input" dir="ltr" placeholder="API key" value={od.key} onChange={(e) => setOd({ ...od, key: e.target.value })} autoComplete="off" /><button className="btn btn-primary sm" disabled={!!busy || !od.url || !od.db || !od.user || !od.key} onClick={() => save('odoo', od)}>{busy === 'odoo' ? '…' : t('تحقق واربط', 'Check and connect')}</button></div>
      </Row>
    </div>
  );
}
