'use client';
import { sb } from './supabase/client';

/** True when the account has a verified authenticator and this session has not passed the code step yet (aal1 to aal2). */
export async function mfaNeeded(): Promise<boolean> {
  try {
    const { data, error } = await sb().auth.mfa.getAuthenticatorAssuranceLevel();
    if (error || !data) return false;
    return data.nextLevel === 'aal2' && data.currentLevel !== 'aal2';
  } catch { return false; }
}
