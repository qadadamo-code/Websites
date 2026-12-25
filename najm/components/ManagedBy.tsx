'use client';
import { useEffect, useState } from 'react';
import { useUI } from './providers';
import { sb } from '@/lib/supabase/client';

/** For a client of an approved agency: the agency's name and logo, shown next to Najm's own as "managed by". */
export function ManagedBy() {
  const { t } = useUI();
  const [m, setM] = useState<{ name: string; logo: string | null } | null>(null);
  useEffect(() => { sb().rpc('najm_my_manager').then(({ data, error }) => { if (!error && data) setM(data as { name: string; logo: string | null }); }); }, []);
  if (!m) return null;
  return (
    <span className="muted" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
      {m.logo && /^https:\/\//.test(m.logo) ? <img src={m.logo} alt="" style={{ height: 22, maxWidth: 90, objectFit: 'contain' }} /> : null}
      <span dir="auto">{t('بإدارة', 'Managed by')} {m.name}</span>
    </span>
  );
}
