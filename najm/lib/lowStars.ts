// Low-balance alert: the owner picks the number of stars below which Najm warns. Kept on this device.
export const LOW_DEFAULT = 300;
export const LOW_CHOICES = [0, 150, 300, 600, 1000];
const KEY = 'najm-low-at';
export function lowAt(): number {
  try { const v = localStorage.getItem(KEY); const n = v === null ? LOW_DEFAULT : Number(v); return Number.isFinite(n) && n >= 0 ? n : LOW_DEFAULT; } catch { return LOW_DEFAULT; }
}
export function setLowAt(n: number) { try { localStorage.setItem(KEY, String(n)); } catch { /* private mode */ } }
