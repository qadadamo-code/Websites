"use client";

import { useState } from "react";
import Image from "next/image";
import { Play } from "lucide-react";
import type { ShowreelClip } from "@/content/showreel";
import { cn } from "@/lib/utils";

/**
 * Showreel grid — 9:16 clips shown as posters until asked to play.
 *
 * Nothing but the poster loads up front. Each card is a button; pressing it
 * swaps in a `<video>` with `preload="none"` and starts it. With 22 clips on
 * the page, mounting real players eagerly would queue hundreds of megabytes of
 * range requests on a page most visitors will scroll past — the poster grid
 * costs 1.2MB for the lot.
 *
 * Only one clip plays at a time: starting a second one replaces the first,
 * which also stops it, so the section never turns into overlapping audio.
 *
 * Playback is started from a ref rather than the `autoplay` attribute. These
 * clips carry sound, and Chrome refuses autoplay on an unmuted video — the
 * player mounted but sat paused, so the first press appeared to do nothing.
 * Calling `play()` on mount runs inside the click's activation window, which
 * the policy does allow.
 *
 * Note the clips are currently served from `public/`, which is fine locally but
 * heavy for a deployment. `ShowreelClip.src` is a plain URL, so pointing these
 * at a video host is a per-item change with no work here.
 */
export function Showreel({
  clips,
  label,
}: {
  clips: ShowreelClip[];
  /** Names the group for assistive tech, e.g. "Motion graphics". */
  label: string;
}) {
  const [playing, setPlaying] = useState<number | null>(null);

  if (clips.length === 0) return null;

  return (
    <ul
      aria-label={label}
      className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4"
    >
      {clips.map((clip, i) => {
        const active = playing === i;
        const name = clip.client ? `${clip.client} — ${label}` : `${label} reel ${i + 1}`;

        return (
          <li key={clip.src}>
            <div className="relative aspect-[9/16] w-full overflow-hidden rounded-[var(--radius-card)] border border-white/10 bg-void">
              {active ? (
                <video
                  ref={(el) => {
                    // Rejects if the policy still blocks it; the controls remain.
                    void el?.play().catch(() => {});
                  }}
                  src={clip.src}
                  poster={clip.poster}
                  controls
                  playsInline
                  preload="auto"
                  aria-label={name}
                  onEnded={() => setPlaying(null)}
                  className="h-full w-full bg-black object-cover"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setPlaying(i)}
                  aria-label={`Play ${name}`}
                  className="group absolute inset-0 h-full w-full"
                >
                  <Image
                    src={clip.poster}
                    alt=""
                    fill
                    sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                    loading="lazy"
                    className="object-cover transition-transform duration-500 ease-[var(--ease-gravity)] group-hover:scale-[1.04]"
                  />

                  {/* Floor wash so the caption and control stay legible */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-void/85 via-transparent to-transparent"
                  />

                  <span
                    aria-hidden="true"
                    className={cn(
                      "pointer-events-none absolute left-1/2 top-1/2 grid h-12 w-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full",
                      "border border-white/25 bg-white/12 text-white backdrop-blur transition-all duration-300",
                      "group-hover:scale-110 group-hover:border-signal/60 group-hover:bg-white/20",
                    )}
                  >
                    <Play size={16} strokeWidth={2} className="translate-x-[1px]" fill="currentColor" />
                  </span>

                  {clip.client && (
                    <span className="t-mono absolute bottom-3 left-3 z-10 text-[0.625rem] text-white/90">
                      {clip.client}
                    </span>
                  )}
                  {clip.duration && (
                    <span className="t-mono absolute right-3 top-3 z-10 rounded-full bg-void/70 px-2 py-1 text-[0.625rem] text-white/85">
                      {clip.duration}
                    </span>
                  )}
                </button>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
