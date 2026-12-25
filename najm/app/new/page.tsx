'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { sb } from '@/lib/supabase/client';
import { useUI } from '@/components/providers';
import Link from 'next/link';
import { siteLimit } from '@/lib/plans';
export default function NewProject() {
  const router = useRouter(); const { t } = useUI(); const [err, setErr] = useState(''); const [full, setFull] = useState(0);
  useEffect(() => {
    (async () => {
      const s = sb();
      const { data: u } = await s.auth.getUser();
      if (!u.user) { router.replace('/signup?next=/new'); return; }
      await s.rpc('najm_ensure_profile', { p_name: null, p_phone: null });
      // A plan covers a set number of built sites: say so here instead of opening a project that cannot be built.
      const [{ data: pf }, { count }] = await Promise.all([
        s.from('najm_profiles').select('plan,is_admin').eq('id', u.user.id).single(),
        s.from('najm_projects').select('id', { count: 'exact', head: true }).eq('owner', u.user.id).not('html', 'is', null).is('archived_at', null),
      ]);
      const lim = siteLimit(pf?.plan, pf?.is_admin);
      if (lim !== null && (count ?? 0) >= lim) { setFull(lim); return; }
      let pending: { prompt?: string; kind?: string; mode?: string; name?: string; refs?: unknown[] } = {};
      try { pending = JSON.parse(localStorage.getItem('najm-pending') || '{}'); } catch {}
      const prompt = pending.prompt || '';
      const name = (typeof pending.name === 'string' && pending.name.trim()) ? pending.name.trim().slice(0, 60) : prompt ? prompt.split(/[،,.\n]/)[0].slice(0, 40) : 'مشروع جديد';
      // A design screenshot or PDF chosen in "start from my current site" is kept for the first build (see /api/generate).
      const refs = Array.isArray(pending.refs) ? pending.refs.slice(0, 3) : [];
      const memory = refs.length ? { import_refs: JSON.stringify(refs) } : undefined;
      const { data, error } = await s.from('najm_projects').insert({ owner: u.user.id, name, prompt, kind: pending.kind || 'website', ...(memory ? { memory } : {}) }).select('id').single();
      if (error) { setErr(error.message); return; }
      localStorage.removeItem('najm-pending');
      router.replace('/build/' + data.id + (prompt ? (pending.mode === 'plan' ? '?plan=1' : '?auto=1') : ''));
    })();
  }, [router]);
  if (full) return (
    <div className="gen" style={{ minHeight: '100vh', padding: 24, textAlign: 'center' }}>
      <h2 style={{ margin: 0 }}>{full === 1 ? t('باقتك تشمل موقعاً واحداً', 'Your plan covers one site') : t('وصلت إلى عدد المواقع في باقتك', 'You reached the number of sites in your plan')}</h2>
      <p className="muted" style={{ maxWidth: 440, lineHeight: 1.8 }}>{full === 1 ? t('نجومك تُستخدم لتعديل موقعك الحالي وتطويره. لبناء مواقع أخرى رقِّ باقتك إلى «أعمال»، أو احذف موقعك الحالي من «مشاريعي». طلبك محفوظ ولم تُخصم أي نجوم.', 'Your stars go to editing and growing your current site. To build more sites, upgrade to Business, or delete your current site from My projects. Your request is kept and no stars were charged.') : t(`باقة «أعمال» تشمل ${full} مواقع. احذف موقعاً لا تحتاجه من «مشاريعي»، أو راسل الدعم لباقة أكبر.`, `Business covers ${full} sites. Delete one you no longer need from My projects, or message support for a larger plan.`)}</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
        <Link href="/dashboard" className="btn btn-dark">{t('افتح مشاريعي', 'Open my projects')}</Link>
        {full === 1 && <Link href="/billing?plan=business" className="btn btn-ghost">{t('الترقية إلى «أعمال»', 'Upgrade to Business')}</Link>}
      </div>
    </div>);
  return <div className="gen" style={{ minHeight: '100vh' }}><div className="orbit" /><p>{err || t('جارٍ تجهيز مشروعك…', 'Setting up your project…')}</p></div>;
}
