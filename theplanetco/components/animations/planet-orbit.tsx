import { cn } from "@/lib/utils";

interface OrbitRing {
  /** Ring diameter as a % of the container. */
  size: number;
  /** Vertical squash — produces the ellipse. */
  squash: number;
  /** Seconds for one full revolution. */
  duration: number;
  /** Satellite colour. */
  tone: "signal" | "ionosphere" | "nebula";
  reverse?: boolean;
}

const rings: OrbitRing[] = [
  { size: 100, squash: 0.34, duration: 38, tone: "nebula" },
  { size: 76, squash: 0.4, duration: 26, tone: "ionosphere", reverse: true },
  { size: 52, squash: 0.46, duration: 18, tone: "signal" },
];

const toneColor = {
  signal: "#3986D3",
  ionosphere: "#9CCAF9",
  nebula: "#555EAE",
} as const;

/**
 * The hero's orbital system.
 *
 * Built entirely from the brand's graphic language — elliptical orbit rings at
 * −20°, satellites on each path, and a levitated core with a single under-glow.
 * Pure CSS transforms so it costs nothing on the main thread, and all motion
 * stops under `prefers-reduced-motion` while the composition stays intact.
 */
export function PlanetOrbit({ className }: { className?: string }) {
  return (
    <div
      className={cn("relative aspect-square w-full", className)}
      aria-hidden="true"
    >
      {/* The one glow — behind the core */}
      <div
        className="glow-source anim-glow"
        style={{
          width: "58%",
          height: "58%",
          left: "50%",
          top: "50%",
          transform: "translate(-50%, -50%)",
        }}
      />

      {rings.map((ring) => (
        <div
          key={ring.size}
          className="absolute left-1/2 top-1/2"
          style={{
            width: `${ring.size}%`,
            height: `${ring.size}%`,
            transform: `translate(-50%, -50%) rotate(-20deg) scaleY(${ring.squash})`,
          }}
        >
          {/* The path */}
          <div
            className="absolute inset-0 rounded-full border"
            style={{ borderColor: `${toneColor[ring.tone]}40` }}
          />

          {/* The satellite — a circular sweep, squashed by the parent into an ellipse */}
          <div
            className="absolute inset-0"
            style={{
              animation: `spin ${ring.duration}s linear infinite${ring.reverse ? " reverse" : ""}`,
            }}
          >
            <span
              className="absolute left-1/2 top-0 block rounded-full"
              style={{
                width: ring.size > 80 ? 9 : 7,
                height: ring.size > 80 ? 9 : 7,
                marginLeft: -4,
                marginTop: -4,
                background: toneColor[ring.tone],
                boxShadow: `0 0 14px ${toneColor[ring.tone]}`,
                // Counter the parent squash so the satellite stays round
                transform: `scaleY(${1 / ring.squash})`,
              }}
            />
          </div>
        </div>
      ))}

      {/* The core — levitated, rim-lit in Ionosphere */}
      <div className="absolute left-1/2 top-1/2 h-[26%] w-[26%] -translate-x-1/2 -translate-y-1/2 anim-float">
        <div
          className="h-full w-full rounded-full"
          style={{
            background:
              "radial-gradient(circle at 32% 28%, #1b2154 0%, #0d1130 45%, #06091a 100%)",
            boxShadow:
              "inset -6px -8px 26px rgba(6,9,26,.9), inset 8px 10px 30px rgba(156,202,249,.14), 0 0 60px -12px rgba(57,134,211,.6)",
            border: "1px solid rgba(156,202,249,.18)",
          }}
        />
      </div>
    </div>
  );
}
