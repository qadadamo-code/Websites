export function Star({ size = 20, color = 'var(--mint)' }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="-50 -50 100 100" aria-hidden fill={color}>
      <path d="M0-50C4-18 18-4 50 0 18 4 4 18 0 50-4 18-18 4-50 0-18-4-4-18 0-50Z" />
    </svg>
  );
}
export function Logo({ size = 28 }: { size?: number }) {
  const h = Math.round(size * 1.15);
  return (
    <span className="logo-img" style={{ height: h }} dir="ltr" aria-label="Najm">
      <img src="/najm-logo-white.png" alt="Najm" className="lg-night" style={{ height: h }} />
      <img src="/najm-logo-dark.png" alt="" aria-hidden className="lg-day" style={{ height: h }} />
    </span>
  );
}
