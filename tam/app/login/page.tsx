'use client';
import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Home, HardHat, Eye, EyeOff } from 'lucide-react';
import { useApp } from '@/lib/ctx';
import { rpc, setToken } from '@/lib/api';
import { Top, Spin } from '@/components/ui';

function Form() {
  const sp = useSearchParams(); const router = useRouter(); const { L, reloadMe, fail } = useApp();
  const [mode, setMode] = useState<'login' | 'reg'>(sp.get('role') === 'pro' ? 'reg' : 'login');
  const [role, setRole] = useState<'customer' | 'pro'>(sp.get('role') === 'pro' ? 'pro' : 'customer');
  const [phone, setPhone] = useState(''); const [name, setName] = useState(''); const [pass, setPass] = useState('');
  const [show, setShow] = useState(false); const [busy, setBusy] = useState(false);
  async function go(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    try {
      const r = mode === 'login'
        ? await rpc<{ token: string }>('tam_login', { p_phone: phone, p_pass: pass }, false)
        : await rpc<{ token: string }>('tam_register', { p_phone: phone, p_name: name, p_pass: pass, p_role: role }, false);
      setToken(r.token); await reloadMe();
      const me = await rpc('tam_me');
      router.replace(sp.get('next') || (me.role === 'pro' ? '/pro' : me.role === 'admin' ? '/admin' : '/app'));
    } catch (er) { fail(er); } finally { setBusy(false); }
  }
  return (
    <main className="shell">
      <Top back="/" title="" />
      <div className="col gap16 mt16">
        <div><h2 className="h2" style={{ fontSize: 30 }}>{mode === 'login' ? L('أهلاً بيك تاني', 'Welcome back') : L('حساب جديد', 'New account')}</h2>
          <p className="muted" style={{ margin: '6px 0 0' }}>{mode === 'login' ? L('ادخل برقم موبايلك', 'Sign in with your mobile number') : L('دقيقة واحدة وتبدأ', 'One minute and you are in')}</p></div>
        <div className="seg" role="tablist">
          <button type="button" aria-pressed={mode === 'login'} onClick={() => setMode('login')}>{L('دخول', 'Sign in')}</button>
          <button type="button" aria-pressed={mode === 'reg'} onClick={() => setMode('reg')}>{L('تسجيل', 'Register')}</button>
        </div>
        <form className="col gap16" onSubmit={go}>
          {mode === 'reg' && (<>
            <div className="row gap6">
              {([['customer', Home, L('محتاج حرفي', 'I need a pro')], ['pro', HardHat, L('أنا حرفي', "I'm a craftsman")]] as const).map(([k, I, t]) => (
                <button key={k} type="button" className="trade grow" aria-pressed={role === k} onClick={() => setRole(k)} style={{ padding: 16 }}>
                  <span className="ic"><I size={22} /></span><b>{t}</b></button>))}
            </div>
            <div className="field"><label htmlFor="n">{L('الاسم', 'Name')}</label>
              <input id="n" className="input" dir="auto" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} /></div>
          </>)}
          <div className="field"><label htmlFor="p">{L('رقم الموبايل', 'Mobile number')}</label>
            <input id="p" className="input num" dir="ltr" inputMode="tel" autoComplete="tel" placeholder="01xxxxxxxxx" value={phone} onChange={(e) => setPhone(e.target.value)} required /></div>
          <div className="field"><label htmlFor="s">{L('كلمة السر', 'Password')}</label>
            <div style={{ position: 'relative' }}>
              <input id="s" className="input" dir="ltr" type={show ? 'text' : 'password'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={6} value={pass} onChange={(e) => setPass(e.target.value)} required />
              <button type="button" className="iconbtn" onClick={() => setShow(!show)} aria-label="show" style={{ position: 'absolute', top: 5, insetInlineEnd: 5, background: 'transparent' }}>{show ? <EyeOff size={18} /> : <Eye size={18} />}</button>
            </div></div>
          <button className="btn brand block" disabled={busy}>{busy && <Spin />}{mode === 'login' ? L('دخول', 'Sign in') : L('إنشاء الحساب', 'Create account')}</button>
          <p className="tiny muted center" style={{ margin: 0 }}>{L('بالتسجيل إنت موافق على شروط الاستخدام وسياسة الخصوصية.', 'By registering you accept the terms and privacy policy.')}</p>
        </form>
      </div>
    </main>
  );
}
export default function Page() { return <Suspense><Form /></Suspense>; }
