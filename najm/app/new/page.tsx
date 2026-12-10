'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { sb } from '@/lib/supabase/client';
import { useUI } from '@/components/providers';
export default function NewProject() {
  const router = useRouter(); const { t } = useUI(); const [err, setErr] = useState('');
  useEffect(() => {
    (async () => {
      const s = sb();
      const { data: u } = await s.auth.getUser();
      if (!u.user) { router.replace('/signup?next=/new'); return; }
      await s.rpc('najm_ensure_profile', { p_name: null, p_phone: null });
      let pending: { prompt?: string; kind?: string; mode?: string } = {};
      try { pending = JSON.parse(localStorage.getItem('najm-pending') || '{}'); } catch {}
      const prompt = pending.prompt || '';
      const name = prompt ? prompt.split(/[،,.\n]/)[0].slice(0, 40) : 'مشروع جديد';
      const { data, error } = await s.from('najm_projects').insert({ owner: u.user.id, name, prompt, kind: pending.kind || 'website' }).select('id').single();
      if (error) { setErr(error.message); return; }
      localStorage.removeItem('najm-pending');
      router.replace('/build/' + data.id + (prompt ? (pending.mode === 'plan' ? '?plan=1' : '?auto=1') : ''));
    })();
  }, [router]);
  return <div className="gen" style={{ minHeight: '100vh' }}><div className="orbit" /><p>{err || t('جارٍ تجهيز مشروعك…', 'Setting up your project…')}</p></div>;
}
