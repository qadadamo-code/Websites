export const SYSTEM_PIN_REQUIRED = 'SYSTEM_PIN_REQUIRED';
export function systemPinDigits(value: string) {
  return value.replace(/[٠-٩۰-۹]/g, (c) => String(c.charCodeAt(0) - (c <= '٩' ? 0x660 : 0x6f0)));
}
export function validSystemPin(value: string) { return /^[0-9]{4,12}$/.test(systemPinDigits(value)); }
export function wantsSystemPinHelp(message: string) {
  const line = message.normalize('NFKC').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/\s+/g, ' ').trim();
  if (line.length > 180 || /(?:تصميم|واجهة|صفحة|ابني|ابنِ|create a|build|redesign|screen|page|design)/i.test(line)) return false;
  const pin = /(?:\bpin\b|(?:كود|رمز) (?:ال)?دخول|\baccess code\b)/i.test(line);
  return (pin && /(?:غلط|مش شغال|مش راضي|غير صحيح|مرفوض|وين|فين|كيف|ازاي|شو|ايش|ايه|what|where|wrong|not working|rejected|forgot|reset|نسيت|تغيير|تغير)/i.test(line)) ||
    (/\badmin\b/.test(line) && /(?:غلط|مش شغال|مش راضي|مرفوض|غير صحيح|wrong|invalid|not working|rejected)/i.test(line));
}
