import { cn } from "@/lib/utils";

/**
 * The Alien — one continuous-line mascot.
 *
 * Permitted on recruiting, 404 and culture surfaces only. Never near client
 * casework or proposals (guidelines 06/13).
 */
export function AlienMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 120 140"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("h-auto", className)}
      role="img"
      aria-label="Planet's Alien mascot"
    >
      {/* Antenna, ending in the brand dot */}
      <path d="M60 34 C60 24, 62 18, 68 12" />
      <circle cx="70" cy="9" r="4.5" fill="currentColor" stroke="none" />

      {/* Head — a soft ellipse, drawn as one path with the body */}
      <path d="M60 34 C82 34, 96 50, 96 70 C96 92, 80 106, 60 106 C40 106, 24 92, 24 70 C24 50, 38 34, 60 34 Z" />

      {/* Eyes — the wink lives in the details */}
      <ellipse cx="46" cy="66" rx="7" ry="9.5" fill="currentColor" stroke="none" />
      <path d="M67 66 C70 62, 76 62, 79 66" />

      {/* Orbit ring around the body — one orbital element */}
      <ellipse cx="60" cy="98" rx="46" ry="14" transform="rotate(-12 60 98)" opacity="0.55" />
      <circle cx="105" cy="88" r="3" fill="currentColor" stroke="none" opacity="0.8" />
    </svg>
  );
}
