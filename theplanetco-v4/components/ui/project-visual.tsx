import Image from "next/image";
import { imagesForLogo } from "@/content/work-images";
import { coverForLogo } from "@/lib/client-links";
import { ClientPlate } from "@/components/ui/client-plate";
import { cn } from "@/lib/utils";

type Accent = "signal" | "nebula" | "ionosphere" | "solar";

interface ProjectVisualProps {
  logo: string;
  client: string;
  accent?: Accent;
  /** Aspect utility, e.g. "aspect-[4/3]". */
  ratio?: string;
  /** Which of the client's images to show. Wraps if out of range. */
  index?: number;
  /** Mono caption rendered bottom-left. */
  caption?: string;
  /** Show the client logo chip over the image. */
  withLogo?: boolean;
  priority?: boolean;
  sizes?: string;
  className?: string;
}

/**
 * A project's visual.
 *
 * Uses the client's real work where Planet supplied it, then their branded
 * cover, and only falls back to the logo plate when neither exists. Nothing is
 * invented to fill the gap.
 *
 * A cover already carries the client's logo, so the chip is suppressed when one
 * is showing rather than stamping the mark on twice.
 *
 * Source images are 4:5 social creatives, so they are cropped with
 * `object-cover` into whatever ratio the layout asks for.
 */
export function ProjectVisual({
  logo,
  client,
  accent = "signal",
  ratio = "aspect-[4/3]",
  index = 0,
  caption,
  withLogo = true,
  priority = false,
  sizes = "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw",
  className,
}: ProjectVisualProps) {
  const images = imagesForLogo(logo);
  const cover = images.length === 0 ? coverForLogo(logo) : undefined;

  if (images.length === 0 && !cover) {
    return (
      <ClientPlate
        logo={logo}
        client={client}
        caption={caption}
        accent={accent}
        ratio={ratio}
        priority={priority}
        className={className}
      />
    );
  }

  const src = cover ?? images[index % images.length];

  return (
    <div
      className={cn(
        "relative w-full overflow-hidden rounded-[var(--radius-card)] border border-white/10 bg-deep-space",
        ratio,
        className,
      )}
    >
      <Image
        src={src}
        alt={cover ? `${client} brand cover` : `${client} — campaign work by Planet`}
        fill
        sizes={sizes}
        priority={priority}
        className="object-cover"
      />

      {/* Floor gradient so captions and chips stay legible over any crop */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-void/85 to-transparent"
      />

      {withLogo && !cover && (
        <span className="absolute left-3 top-3 z-10 inline-flex items-center rounded-lg bg-white/92 px-2.5 py-1.5">
          <Image
            src={logo}
            alt={`${client} logo`}
            width={72}
            height={26}
            style={{ width: "auto", height: "auto" }}
            className="max-h-4 max-w-[4.5rem] object-contain"
          />
        </span>
      )}

      {caption && (
        <span className="t-mono absolute bottom-3 left-4 z-10 text-[0.625rem] text-white/85">
          {caption}
        </span>
      )}
    </div>
  );
}
