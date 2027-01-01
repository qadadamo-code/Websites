'use client';
import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { LogOut, HardHat, Home, ShieldCheck, MessageCircle, Languages, Moon } from 'lucide-react';
import { useApp } from '@/lib/ctx';
import { rpc } from '@/lib/api';
import { Top, TabBar, Spin, Avatar, Stars } from '@/components/ui';
import { useNeedLogin, Loading } from '@/components/guard';

function Me() {
  const ok = useNeedLogin(); const sp = useSearchParams();
  const { L, me, logout, reloadMe, fail, toast, lang, setLang, dark, setDark, pub } = useApp();
  const [name, setName] = useState(''); const [pass, setPass] = useState(''); const [code, setCode] = useState(''); const [busy, setBusy] = useState<string | null>(null);
  if (!ok || !me) return <Loading />;
  const isPro = me.role === 'pro' || (me.role === 'admin' && me.pro);
  const act = async (k: string, f: () => Promise<any>, msg?: string) => { setBusy(k); try { await f(); await reloadMe(); if (msg) toast(msg); } catch (e) { fail(e); } finally { setBusy(null); } };
  return (
    <main className="shell">
      <Top title={L('حسابي', 'Account')} />
      <div className="col gap16">
        <div className="card row"><Avatar src={me.pro?.photo} name={me.name} size={60} /><div className="grow"><b className="h3">{me.name}</b><div className="small muted num" dir="ltr" style={{ textAlign: 'start' }}>{me.phone}</div><Stars v={me.rating} /></div></div>
        <div className="row gap6">
          <Link href="/app" className="btn ghost grow"><Home size={18} />{L('وضع الزبون', 'Customer mode')}</Link>
          <Link href="/pro" className="btn ghost grow"><HardHat size={18} />{isPro ? L('وضع الحرفي', 'Pro mode') : L('اشتغل كحرفي', 'Become a pro')}</Link>
        </div>
        {me.role === 'admin' && <Link href="/admin" className="btn"><ShieldCheck size={18} />{L('لوحة الإدارة', 'Admin panel')}</Link>}
        <div className="card col gap6">
          <button className="row between" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}><span className="row gap6"><Languages size={18} />{L('اللغة', 'Language')}</span><b>{lang === 'ar' ? 'العربية' : 'English'}</b></button>
          <div className="divider" style={{ margin: '6px 0' }} />
          <button className="row between" onClick={() => setDark(!dark)}><span className="row gap6"><Moon size={18} />{L('الوضع الليلي', 'Dark mode')}</span><b>{dark ? L('شغال', 'On') : L('مقفول', 'Off')}</b></button>
        </div>
        <div className="card col gap6">
          <b>{L('تعديل البيانات', 'Edit details')}</b>
          <input className="input" dir="auto" placeholder={me.name} value={name} onChange={(e) => setName(e.target.value)} />
          <input className="input" dir="ltr" type="password" autoComplete="new-password" placeholder={L('كلمة سر جديدة (اختياري)', 'New password (optional)')} value={pass} onChange={(e) => setPass(e.target.value)} />
          <button className="btn sm" disabled={!!busy || (!name.trim() && pass.length < 6)} onClick={() => act('u', () => rpc('tam_update_me', { p: { name, new_pass: pass } }).then(() => { setName(''); setPass(''); }), L('اتحفظ', 'Saved'))}>{busy === 'u' && <Spin />}{L('حفظ', 'Save')}</button>
        </div>
        {(sp.get('claim') !== null && me.role !== 'admin') && (
          <div className="card col gap6"><b>{L('تفعيل الإدارة', 'Activate admin')}</b>
            <input className="input num" dir="ltr" value={code} onChange={(e) => setCode(e.target.value.trim())} placeholder="code" />
            <button className="btn sm" disabled={!!busy || code.length < 6} onClick={() => act('c', () => rpc('tam_claim_admin', { p_code: code }), L('إنت أدمن دلوقتي', 'You are now an admin'))}>{busy === 'c' && <Spin />}{L('تفعيل', 'Activate')}</button></div>)}
        {pub?.support_wa && <a className="btn ghost" href={`https://wa.me/${pub.support_wa}`} target="_blank" rel="noreferrer"><MessageCircle size={18} />{L('كلم الدعم', 'Contact support')}</a>}
        <button className="btn bad" onClick={logout}><LogOut size={18} className="flip" />{L('خروج', 'Sign out')}</button>
      </div>
      <TabBar kind={isPro ? 'pro' : 'customer'} />
    </main>
  );
}
export default function Page() { return <Suspense><Me /></Suspense>; }
