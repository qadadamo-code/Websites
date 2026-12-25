// Phone numbers in one shape everywhere (sign-in codes, owner invites): international digits without "+".
// Egyptian local numbers (01xxxxxxxxx) get the country code. Safe in the browser and on the server.
const AR = '٠١٢٣٤٥٦٧٨٩';
export const latinDigits = (s: string) => s.replace(/[٠-٩]/g, (c) => String(AR.indexOf(c)));

export function normPhone(raw: string): string | null {
  let d = latinDigits(String(raw || '')).replace(/[^\d+]/g, '');
  if (d.startsWith('+')) d = d.slice(1);
  else if (d.startsWith('00')) d = d.slice(2);
  else if (/^01\d{9}$/.test(d)) d = '2' + d;
  d = d.replace(/\D/g, '');
  return /^[1-9]\d{7,14}$/.test(d) ? d : null;
}
