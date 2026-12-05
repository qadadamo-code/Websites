import Image from "next/image";
import { cn } from "@/lib/utils";

type Accent = "signal" | "nebula" | "ionosphere" | "solar";

const accentGlow: Record<Accent, string> = {
  signal: "rgba(57,134,211,.42)",
  nebula: "rgba(85,94,174,.42)",
  ionosphere: "rgba(156,202,249,.34)",
  solar: "rgba(255,181,71,.26)",
};

interface ClientPlateProps {
  logo: string;
  client: string;
  /** Mono caption under the mark, e.g. industry or year. */
  caption?: string;
  accent?: Accent;
  /** Aspect utility, e.g. "aspect-[16/7]". */
  ratio?: string;
  /** Larger mark for hero-scale plates. */
  size?: "sm" | "md" | "lg";
  priority?: boolean;
  className?: string;
}

/**
 * Client brand plate.
 *
 * The client's own logo is the visual — the only real imagery Planet has. It
 * sits on a light plate because several supplied logo files carry opaque white
 * backgrounds; on a dark surface those render as blank rectangles.
 *
 * This replaced the drawn `BrandComposition` in every slot where a project
 * image belongs. The compositions were abstract marks on a near-black ground,
 * so at hero scale they read as empty space rather than as artwork.
 */
export function ClientPlate({
  logo,
  client,
  caption,
  accent = "signal",
  ratio = "aspect-[16/9]",
  size = "md",
  priority = false,
  className,
}: ClientPlateProps) {
  const plateSize = {
    sm: "w-[46%] max-w-[9rem] p-4",
    md: "w-[38%] max-w-[13rem] p-6",
    lg: "w-[30%] max-w-[17rem] p-8",
  }[size];

  return (
    <div
      className={cn(
        "relative w-full overflow-hidden rounded-[var(--radius-card)] border border-white/10 bg-deep-space grain",
        ratio,
        className,
      )}
    >
      {/* One glow, behind the mark */}
      <div
        aria-hidden="true"
        className="glow-source anim-glow"
        style={{
          width: "62%",
          height: "88%",
          left: "50%",
          top: "50%",
          transform: "translate(-50%,-50%)",
          background: `radial-gradient(circle, ${accentGlow[accent]} 0%, transparent 68%)`,
        }}
      />

      {/* Hairline measurement frame */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-5 rounded-[10px] border border-white/8"
      />

      <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4">
        <span
          className={cn(
            "grid place-items-center rounded-[12px] bg-white/95 shadow-[0_18px_44px_-18px_rgba(0,0,0,.8)]",
            plateSize,
          )}
        >
          <Image
            src={logo}
            alt={`${client} logo`}
            width={260}
            height={110}
            priority={priority}
            style={{ width: "auto", height: "auto" }}
            className="max-h-[5.5rem] w-auto max-w-full object-contain"
          />
        </span>

        {caption && (
          <span className="t-mono text-[0.625rem] text-text-dim">{caption}</span>
        )}
      </div>
    </div>
  );
}
