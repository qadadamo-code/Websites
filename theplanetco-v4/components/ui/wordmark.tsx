import Link from "next/link";
import Image from "next/image";
import { site } from "@/content/site";
import { cn } from "@/lib/utils";

/**
 * Planet's logo.
 *
 * Uses the supplied artwork (`assets/planet-logo.png`), which arrived as a
 * stacked lockup — the `P.` mark above the wordmark and tagline — as black ink
 * on an opaque white background. Two things had to be prepared before it could
 * ship:
 *
 *  · The white background is keyed to transparency, otherwise the logo renders
 *    as a white box on every dark surface on the site.
 *  · A light variant recolours the ink white and lifts the accent dot to Signal,
 *    because the original navy dot disappears against the Void ground. The nav
 *    switches between light and dark, so both variants are genuinely needed.
 *
 * The lockup is roughly square, so at nav height the "Creative Marketing" line
 * would be about four pixels tall and illegible. Compact placements therefore
 * use the `P.` monogram — the same responsive step the brand guidelines
 * describe — and the full lockup appears where there is vertical room.
 */

type Variant = "full" | "monogram";
type Tone = "light" | "dark";

interface WordmarkProps {
  /** `full` = stacked lockup · `monogram` = the `P.` mark alone. */
  variant?: Variant;
  /** `light` = white artwork for dark grounds · `dark` = black artwork. */
  tone?: Tone;
  className?: string;
  asLink?: boolean;
  priority?: boolean;
}

/**
 * `w`/`h` are the artwork's ratio expressed at roughly the size the logo is
 * actually drawn at, not its intrinsic 821px width. Next builds the srcset from
 * these, so passing the intrinsic size made a retina browser fetch a 1920px-wide
 * PNG to paint an 81px footer logo.
 */
const art: Record<Variant, Record<Tone, { src: string; w: number; h: number }>> = {
  full: {
    light: { src: "/planet-lockup-light.png", w: 205, h: 202 },
    dark: { src: "/planet-lockup-dark.png", w: 205, h: 202 },
  },
  monogram: {
    light: { src: "/planet-mark-light.png", w: 205, h: 132 },
    dark: { src: "/planet-mark-dark.png", w: 205, h: 132 },
  },
};

export function Wordmark({
  variant = "monogram",
  tone = "light",
  className,
  asLink = false,
  priority = false,
}: WordmarkProps) {
  const { src, w, h } = art[variant][tone];

  const image = (
    <Image
      src={src}
      alt={`${site.legalName} logo`}
      width={w}
      height={h}
      priority={priority}
      // Height drives the size; width follows the artwork's own ratio.
      className={cn("h-8 w-auto", className)}
    />
  );

  if (!asLink) return image;

  return (
    <Link
      href="/"
      aria-label={`${site.name} — home`}
      className="inline-flex items-center rounded transition-opacity duration-200 hover:opacity-80"
    >
      {image}
    </Link>
  );
}
