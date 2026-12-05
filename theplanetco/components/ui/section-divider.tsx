"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { DitheringShader } from "@/components/ui/dithering-shader";

/** Surface colours the divider can bridge, matching the section classes. */
const surfaces = {
  void: "#06091a",
  deep: "#0a0d2e",
  light: "#ffffff",
  stratus: "#e9edf4",
} as const;

export type DividerTone = keyof typeof surfaces;

interface SectionDividerProps {
  /** Surface above the divider. */
  from?: DividerTone;
  /** Surface below it. Defaults to `from` for a same-tone break. */
  to?: DividerTone;
  className?: string;
}

/**
 * Animated dithered transition between two sections.
 *
 * The wave dithers directly between the two surface colours: the section above
 * is the shader's background, the section below its foreground, and the Bayer
 * pattern scatters the boundary between them.
 *
 * An earlier version painted a blue wave over a separate CSS gradient. That
 * asked one band to be both a colour transition and a graphic — the wave's
 * filled region landed as a solid slab with a hard lower edge, while the
 * gradient underneath went grey behind it. Dithering between the real section
 * colours removes both faults at once: there is nothing left to blend
 * *against*, because the transition is the effect.
 *
 * Note the shader's polarity — the wave fills upward from the bottom, so
 * `colorFront` is the lower surface and `colorBack` the upper one.
 *
 * Each instance holds a WebGL context. The measured ceiling in Chrome is 16
 * live contexts before the oldest are evicted, and no page here carries more
 * than four dividers, so they mount eagerly. The shader still pauses its own
 * loop when off-screen or backgrounded.
 */
export function SectionDivider({
  from = "void",
  to,
  className,
}: SectionDividerProps) {
  const [supported, setSupported] = useState(true);

  const topColour = surfaces[from];
  const bottomColour = surfaces[to ?? from];

  return (
    <div
      role="separator"
      aria-hidden="true"
      className={cn(
        "relative h-[clamp(5rem,8vw,8rem)] w-full overflow-hidden",
        className,
      )}
      /* Also the WebGL-less fallback, and what shows before the first frame —
         a plain gradient between the same two colours, so a failure degrades
         to a soft transition rather than a visible seam. */
      style={{
        background: `linear-gradient(180deg, ${topColour} 0%, ${bottomColour} 100%)`,
      }}
    >
      {supported && (
        <div className="absolute inset-0">
          <DitheringShader
            shape="wave"
            type="8x8"
            colorBack={topColour}
            colorFront={bottomColour}
            pxSize={2.5}
            speed={0.9}
            onUnsupported={() => setSupported(false)}
          />
        </div>
      )}
    </div>
  );
}
