import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

type Variant = "plinth" | "frame" | "grid" | "orbit";
type Accent = "signal" | "nebula" | "ionosphere" | "solar";

const accentHex: Record<Accent, string> = {
  signal: "#3986D3",
  nebula: "#555EAE",
  ionosphere: "#9CCAF9",
  solar: "#FFB547",
};

interface BrandCompositionProps {
  variant?: Variant;
  accent?: Accent;
  /** Mono caption rendered inside the frame. */
  label?: string;
  className?: string;
  /** Aspect ratio utility, e.g. "aspect-[4/3]". */
  ratio?: string;
}

/**
 * Generated brand composition.
 *
 * Planet's guidelines forbid stock imagery ("No stock, ever"), and no
 * photography has been supplied. Rather than introduce fake imagery, project
 * and article visuals are drawn from the brand's own graphic language:
 * levitation plinths, measurement frames, dot grids and orbit rings — one
 * glow source per composition.
 *
 * Replace with real night-graded photography once the first shoot is done.
 */
export function BrandComposition({
  variant = "plinth",
  accent = "signal",
  label,
  className,
  ratio = "aspect-[4/3]",
}: BrandCompositionProps) {
  const hex = accentHex[accent];

  return (
    <div
      className={cn(
        "relative w-full overflow-hidden rounded-[var(--radius-card)] bg-void grain",
        ratio,
        className,
      )}
    >
      {/* The one sanctioned glow, behind the subject */}
      <div
        aria-hidden="true"
        className="glow-source anim-glow"
        style={{
          width: "62%",
          height: "62%",
          left: "50%",
          top: variant === "plinth" ? "42%" : "50%",
          transform: "translate(-50%, -50%)",
          background: `radial-gradient(circle, ${hex}55 0%, ${hex}1f 38%, transparent 70%)`,
        }}
      />

      <svg
        viewBox="0 0 400 300"
        className="absolute inset-0 h-full w-full"
        role="presentation"
        aria-hidden="true"
        preserveAspectRatio="xMidYMid slice"
      >
        {variant === "plinth" && (
          <g>
            {/* Levitated object above a dark pedestal with under-glow */}
            <ellipse cx="200" cy="228" rx="86" ry="12" fill={hex} opacity="0.18" />
            <rect
              x="140"
              y="228"
              width="120"
              height="8"
              rx="4"
              fill="#0E1238"
              stroke="rgba(85,94,174,.4)"
              strokeWidth="0.75"
            />
            <g className="anim-float">
              <rect
                x="158"
                y="118"
                width="84"
                height="84"
                rx="14"
                fill="rgba(255,255,255,.06)"
                stroke="rgba(255,255,255,.16)"
                strokeWidth="1"
              />
              <circle cx="200" cy="160" r="17" fill="none" stroke={hex} strokeWidth="1.25" />
              <circle cx="200" cy="160" r="3.5" fill={hex} />
            </g>
          </g>
        )}

        {variant === "frame" && (
          <g>
            <rect
              x="52"
              y="52"
              width="296"
              height="196"
              rx="10"
              fill="none"
              stroke="rgba(85,94,174,.42)"
              strokeWidth="1"
            />
            {/* node dots */}
            {[
              [52, 52],
              [348, 52],
              [52, 248],
              [348, 248],
            ].map(([x, y]) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r="2.5" fill={hex} />
            ))}
            <line x1="52" y1="108" x2="348" y2="108" stroke="rgba(85,94,174,.24)" strokeWidth="1" />
            <line x1="128" y1="52" x2="128" y2="248" stroke="rgba(85,94,174,.24)" strokeWidth="1" />
            <circle cx="128" cy="108" r="5" fill={hex} opacity="0.9" />
            <rect x="152" y="132" width="92" height="6" rx="3" fill="rgba(255,255,255,.22)" />
            <rect x="152" y="150" width="140" height="6" rx="3" fill="rgba(255,255,255,.12)" />
            <rect x="152" y="168" width="64" height="6" rx="3" fill="rgba(255,255,255,.12)" />
          </g>
        )}

        {variant === "grid" && (
          <g>
            {Array.from({ length: 9 }).map((_, i) => {
              const col = i % 3;
              const row = Math.floor(i / 3);
              const isAccent = i === 4;
              return (
                <rect
                  key={i}
                  x={68 + col * 92}
                  y={44 + row * 72}
                  width="76"
                  height="56"
                  rx="8"
                  fill={isAccent ? `${hex}22` : "rgba(255,255,255,.045)"}
                  stroke={isAccent ? hex : "rgba(255,255,255,.12)"}
                  strokeWidth="1"
                />
              );
            })}
          </g>
        )}

        {variant === "orbit" && (
          <g>
            <g transform="rotate(-20 200 150)">
              <ellipse cx="200" cy="150" rx="150" ry="62" fill="none" stroke="rgba(85,94,174,.4)" strokeWidth="1" />
              <ellipse cx="200" cy="150" rx="104" ry="42" fill="none" stroke="rgba(85,94,174,.28)" strokeWidth="1" />
              <ellipse cx="200" cy="150" rx="58" ry="23" fill="none" stroke="rgba(85,94,174,.2)" strokeWidth="1" />
              {/* Two bodies travelling their rings. Each path traces the exact
                  ellipse the body sits on and starts at the body's resting
                  position, so the first frame matches the static composition.
                  The periods are deliberately not multiples of one another —
                  the pair never falls into a repeating alignment. */}
              <circle
                r="4.5"
                fill={hex}
                className="anim-orbit"
                style={
                  {
                    "--orbit-path":
                      'path("M 350,150 A 150,62 0 1 1 50,150 A 150,62 0 1 1 350,150")',
                    "--orbit-dur": "34s",
                  } as CSSProperties
                }
              />
              <circle
                r="3"
                fill="#9CCAF9"
                opacity="0.85"
                className="anim-orbit"
                style={
                  {
                    "--orbit-path":
                      'path("M 96,150 A 104,42 0 1 1 304,150 A 104,42 0 1 1 96,150")',
                    "--orbit-dur": "21s",
                  } as CSSProperties
                }
              />
            </g>
            <circle cx="200" cy="150" r="21" fill="#0E1238" stroke="rgba(255,255,255,.16)" strokeWidth="1" />
            <circle cx="200" cy="150" r="4" fill={hex} />
          </g>
        )}
      </svg>

      {label && (
        <span className="t-mono absolute bottom-3 left-4 z-10 text-[0.625rem] text-text-dim">
          {label}
        </span>
      )}
    </div>
  );
}
