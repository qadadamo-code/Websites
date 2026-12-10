// Password rules enforced in the app before the password is sent to the auth server.
const COMMON = new Set(['password', 'password1', 'password123', '1234567890', '12345678910', 'qwertyuiop', 'qwerty12345', 'qwerty1234', 'iloveyou123', 'admin12345', 'welcome123', 'abc1234567', 'a123456789', '123456789a', 'aa12345678', 'passw0rd123', 'letmein123', 'mohamed123', 'ahmed12345', 'mohamed1234', 'najm123456', '0123456789', '1q2w3e4r5t', 'zaq12wsxcde', '1qaz2wsx3edc', 'asdfghjkl1', 'p@ssw0rd123', 'p@ssword123']);
export const PW_MIN = 10;
/** '' when the password is acceptable, otherwise the reason code. */
export function weakPassword(pw: string, email = ''): '' | 'SHORT' | 'MIX' | 'COMMON' | 'EMAIL' | 'REPEAT' {
  if (pw.length < PW_MIN) return 'SHORT';
  if (!/[A-Za-z؀-ۿ]/.test(pw) || !/\d/.test(pw)) return 'MIX';
  const low = pw.toLowerCase();
  if (COMMON.has(low)) return 'COMMON';
  if (/^(.)\1+$/.test(pw) || /^(..?.?)\1{2,}$/.test(pw) || new Set(pw).size < 5) return 'REPEAT';
  const local = email.split('@')[0]?.toLowerCase() || '';
  if (local.length >= 4 && low.includes(local)) return 'EMAIL';
  return '';
}
export function weakPasswordText(code: string, t: (ar: string, en: string) => string) {
  return ({
    SHORT: t(`يجب أن تتكون كلمة المرور من ${PW_MIN} أحرف أو أكثر.`, `The password must be at least ${PW_MIN} characters.`),
    MIX: t('يجب أن تحتوي كلمة المرور على حروف وأرقام معاً.', 'The password must contain both letters and digits.'),
    COMMON: t('هذه الكلمة شائعة وسهلة التخمين. اختر كلمة أخرى.', 'This password is common and easy to guess. Choose another.'),
    REPEAT: t('كلمة المرور مكرّرة الأحرف وسهلة التخمين.', 'The password repeats the same characters and is easy to guess.'),
    EMAIL: t('لا تستخدم بريدك داخل كلمة المرور.', 'Do not use your email inside the password.'),
  } as Record<string, string>)[code] || '';
}
