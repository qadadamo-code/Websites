/**
 * Showreel — motion graphics and video editing.
 *
 * Real work supplied by Planet. Every clip is a 9:16 social reel; the masters
 * were ~15 Mbit/s exports, so each is transcoded to a 540x960 web copy with a
 * poster frame lifted from the first frame.
 *
 * `client` is set only where the source filename names a client already listed
 * on the site. The rest are left unattributed rather than guessed at.
 *
 * `src` is a plain URL, so moving a clip to a video host later is a one-line
 * change per item — see the note in `components/sections/showreel.tsx` about
 * why that is likely worth doing.
 */

export interface ShowreelClip {
  src: string;
  poster: string;
  /** Only where the filename identified a known client. */
  client?: string;
  /** "m:ss", read from the file. */
  duration?: string;
}

/** Motion graphics — animated identity, titles and graphic-led reels. */
export const motionClips: ShowreelClip[] = [
  { src: "/showreel/motion/01-05-2026.mp4", poster: "/showreel/motion/01-05-2026.jpg", duration: "0:16" },
  { src: "/showreel/motion/01-07-2026-1.mp4", poster: "/showreel/motion/01-07-2026-1.jpg", duration: "0:13" },
  { src: "/showreel/motion/03-06-2026.mp4", poster: "/showreel/motion/03-06-2026.jpg", duration: "0:10" },
  { src: "/showreel/motion/09-05-2026.mp4", poster: "/showreel/motion/09-05-2026.jpg", duration: "0:29" },
  { src: "/showreel/motion/1.mp4", poster: "/showreel/motion/1.jpg", duration: "0:34" },
  { src: "/showreel/motion/13-08-2026.mp4", poster: "/showreel/motion/13-08-2026.jpg", duration: "0:08" },
  { src: "/showreel/motion/14-08-2026.mp4", poster: "/showreel/motion/14-08-2026.jpg", duration: "0:12" },
  { src: "/showreel/motion/19-08-2026-1.mp4", poster: "/showreel/motion/19-08-2026-1.jpg", duration: "0:18" },
  { src: "/showreel/motion/21-07-2026-1.mp4", poster: "/showreel/motion/21-07-2026-1.jpg", duration: "0:45" },
  { src: "/showreel/motion/24-07-2026.mp4", poster: "/showreel/motion/24-07-2026.jpg", duration: "0:10" },
  { src: "/showreel/motion/25-04-2026.mp4", poster: "/showreel/motion/25-04-2026.jpg", duration: "0:39" },
];

/** Video editing — shot footage cut for social. */
export const videoClips: ShowreelClip[] = [
  { src: "/showreel/video/al-shawwa-14-7.mp4", poster: "/showreel/video/al-shawwa-14-7.jpg", client: "Al Shawa", duration: "0:27" },
  { src: "/showreel/video/al-shawwa-opening.mp4", poster: "/showreel/video/al-shawwa-opening.jpg", client: "Al Shawa", duration: "0:37" },
  { src: "/showreel/video/chicken-stick-burger-2-1.mp4", poster: "/showreel/video/chicken-stick-burger-2-1.jpg", duration: "0:22" },
  { src: "/showreel/video/jamala-14-8.mp4", poster: "/showreel/video/jamala-14-8.jpg", client: "Al Jamalla", duration: "0:20" },
  { src: "/showreel/video/jamala-21-8.mp4", poster: "/showreel/video/jamala-21-8.jpg", client: "Al Jamalla", duration: "0:20" },
  { src: "/showreel/video/planet-clients-3.mp4", poster: "/showreel/video/planet-clients-3.jpg", client: "Planet", duration: "1:17" },
  { src: "/showreel/video/planet-team-final.mp4", poster: "/showreel/video/planet-team-final.jpg", client: "Planet", duration: "1:31" },
  { src: "/showreel/video/uber-17-8.mp4", poster: "/showreel/video/uber-17-8.jpg", client: "Uber Energy Drink", duration: "0:08" },
  { src: "/showreel/video/west-dance.mp4", poster: "/showreel/video/west-dance.jpg", duration: "0:12" },
  { src: "/showreel/video/westreos-21-8.mp4", poster: "/showreel/video/westreos-21-8.jpg", client: "Westeros", duration: "0:26" },
  { src: "/showreel/video/westreos-22-7.mp4", poster: "/showreel/video/westreos-22-7.jpg", client: "Westeros", duration: "0:16" },
];
