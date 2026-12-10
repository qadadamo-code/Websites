// WhatsApp activation and sign-in codes: server helpers.
import { createHmac, randomInt } from 'crypto';
import { waReady } from './wa';

const AR = '٠١٢٣٤٥٦٧٨٩';
export const latinDigits = (s: string) => s.replace(/[٠-٩]/g, (c) => String(AR.indexOf(c)));

// International digits without "+". Egyptian local numbers (01xxxxxxxxx) get the country code.
export function normPhone(raw: string): string | null {
  let d = latinDigits(String(raw || '')).replace(/[^\d+]/g, '');
  if (d.startsWith('+')) d = d.slice(1);
  else if (d.startsWith('00')) d = d.slice(2);
  else if (/^01\d{9}$/.test(d)) d = '2' + d;
  d = d.replace(/\D/g, '');
  return /^[1-9]\d{7,14}$/.test(d) ? d : null;
}

const secret = () => process.env.NAJM_CRON_SECRET || '';
export const otpHash = (code: string) => createHmac('sha256', secret()).update('otp:' + code).digest('hex');
export const newCode = () => String(randomInt(0, 1_000_000)).padStart(6, '0');
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newToken = () => Array.from({ length: 8 }, () => ALPHA[randomInt(0, ALPHA.length)]).join('');
export const TOKEN_RE = /NJ-?([A-HJ-NP-Z2-9]{8})(?![A-Z0-9])/i;

export function otpConfig() {
  const base = waReady() && !!secret();
  const num = (process.env.NEXT_PUBLIC_NAJM_WA || '').replace(/\D/g, '');
  const send = base && !!process.env.WA_OTP_TEMPLATE;
  const tap = base && num.length >= 8 && !!process.env.WA_APP_SECRET; // tap-to-confirm needs signed inbound messages
  return { send, tap, login: (send || tap) && !!process.env.SUPABASE_SERVICE_ROLE_KEY, num };
}

export const tapUrl = (num: string, token: string, ar: boolean) =>
  `https://wa.me/${num}?text=${encodeURIComponent((ar ? 'تأكيد رقمي في نجم' : 'Confirm my number on Najm') + `\nNJ-${token}`)}`;

// Only a fixed vocabulary reaches the WhatsApp confirmation, never the raw header.
export function deviceLabel(ua: string | null | undefined, ar = true) {
  const u = ua || '';
  const os = /iPhone|iPad/.test(u) ? 'iPhone' : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'Windows' : /Mac OS X/.test(u) ? 'Mac' : /Linux/.test(u) ? 'Linux' : '';
  const br = /Edg\//.test(u) ? 'Edge' : /Firefox\//.test(u) ? 'Firefox' : /Chrome\//.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : '';
  return [br, os].filter(Boolean).join(ar ? ' على ' : ' on ') || (ar ? 'متصفح غير معروف' : 'an unknown browser');
}
