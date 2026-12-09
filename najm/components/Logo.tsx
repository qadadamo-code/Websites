export function Star({ size = 20, color = 'var(--mint)' }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="-50 -50 100 100" aria-hidden fill={color}>
      <path d="M0-50C4-18 18-4 50 0 18 4 4 18 0 50-4 18-18 4-50 0-18-4-4-18 0-50Z" />
    </svg>
  );
}
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <span className="logo" style={{ fontSize: size }} dir="ltr">
      na<span className="logo-j">ȷ<span className="logo-star"><Star size={size * 0.34} /></span></span>m
    </span>
  );
}
