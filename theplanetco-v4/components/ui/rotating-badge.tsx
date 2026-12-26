import { cn } from "@/lib/utils";
import { Wordmark } from "@/components/ui/wordmark";

/**
 * Circular badge with text set around its edge and the monogram at the centre,
 * per the reference's contact seal. Rotation is CSS-only and stops under
 * reduced motion.
 */
export function RotatingBadge({
  text = "PLANET · CREATIVE MARKETING · NEW CAIRO · ",
  className,
}: {
  text?: string;
  className?: string;
}) {
  const chars = text.split("");
  const step = 360 / chars.length;

  return (
    <div
      className={cn("relative aspect-square w-36 shrink-0 sm:w-44", className)}
      aria-hidden="true"
    >
      <div className="anim-spin-slow absolute inset-0">
        {chars.map((char, i) => (
          <span
            key={i}
            className="t-mono absolute left-1/2 top-1/2 origin-[0_0] text-[0.5625rem] text-text-dim"
            style={{
              transform: `rotate(${i * step}deg) translateY(-4.4rem)`,
            }}
          >
            {char}
          </span>
        ))}
      </div>

      {/* Centre mark — Planet's own artwork, not the letter set in Armstrong.
          Setting "P." as type only approximated the mark: the real one has its
          own counter and dot placement. */}
      <span className="absolute left-1/2 top-1/2 grid h-16 w-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-white/10 bg-white/[0.04]">
        <Wordmark variant="monogram" tone="light" className="h-5" />
      </span>

      {/* Ring */}
      <span className="absolute inset-3 rounded-full border border-white/8" />
    </div>
  );
}
