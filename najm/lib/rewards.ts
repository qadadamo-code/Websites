import { sb } from './supabase/client';

export const REWARDS = [
  { kind: 'profile', credits: 300, ar: 'كمّل بروفايلك', en: 'Complete your profile', hintAr: 'الاسم، الواتساب وصورة', hintEn: 'Name, WhatsApp and photo', href: '/account' },
  { kind: 'first_build', credits: 300, ar: 'ابنِ أول موقع', en: 'Build your first site', hintAr: 'أي موقع أو سستم', hintEn: 'Any website or system', href: '/' },
  { kind: 'first_publish', credits: 500, ar: 'انشر موقعك', en: 'Publish a site', hintAr: 'خلّيه أونلاين على رابط', hintEn: 'Put it online', href: '/dashboard' },
  { kind: 'three_projects', credits: 700, ar: 'ابنِ 3 مشاريع', en: 'Build 3 projects', hintAr: 'مواقع، تطبيقات أو أنظمة', hintEn: 'Sites, apps or systems', href: '/' },
  { kind: 'first_payment', credits: 1000, ar: 'أول اشتراك', en: 'First subscription', hintAr: 'فوق رصيد الباقة نفسها', hintEn: 'On top of the plan credits', href: '/billing' },
] as const;

export type RewardState = Record<string, 'claimed' | 'ready' | 'todo'>;

export async function rewardProgress(uid: string): Promise<RewardState> {
  const s = sb();
  const [prof, projs, pays, got] = await Promise.all([
    s.from('najm_profiles').select('full_name,phone,avatar_url').eq('id', uid).single(),
    s.from('najm_projects').select('html,published').eq('owner', uid),
    s.from('najm_payments').select('status').eq('user_id', uid),
    s.from('najm_rewards').select('kind').eq('user_id', uid),
  ]);
  const built = (projs.data || []).filter((x) => x.html).length;
  const ok: Record<string, boolean> = {
    profile: !!(prof.data?.full_name && prof.data?.phone && (prof.data as { avatar_url?: string | null })?.avatar_url),
    first_build: built >= 1,
    first_publish: (projs.data || []).some((x) => x.published),
    three_projects: built >= 3,
    first_payment: (pays.data || []).some((x) => x.status === 'approved'),
  };
  const claimed = new Set((got.data || []).map((x) => x.kind));
  const out: RewardState = {};
  for (const r of REWARDS) out[r.kind] = claimed.has(r.kind) ? 'claimed' : ok[r.kind] ? 'ready' : 'todo';
  return out;
}
