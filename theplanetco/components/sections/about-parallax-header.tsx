"use client";

import Image from "next/image";
import { useRef } from "react";
import { motion, useReducedMotion, useScroll, useSpring, useTransform } from "framer-motion";

/**
 * About header — the moon scene, with PLANET rising from behind the figure.
 *
 * Built from the three layers in HEADER.psd. One thing about that file drives
 * the whole construction: the astronaut is *also* painted into the background.
 * The cut-out layer exists only so the wordmark can sit between the two. So the
 * scene and the figure must share one transform — parallaxing them apart would
 * show two astronauts — and only the word moves independently.
 *
 * Stack, bottom to top: background (with the figure baked in) → PLANET →
 * the same figure cut out. As the word rises it passes behind the astronaut,
 * because the astronaut is redrawn on top of it.
 *
 * Driven by framer-motion, already in the bundle, rather than GSAP +
 * ScrollTrigger + Lenis. Lenis in particular replaces scrolling for the whole
 * document, and four things on this site already read scroll — the reveals,
 * the section dividers, the About wave and the homepage gallery.
 */
export function AboutParallaxHeader() {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start start", "end start"],
  });
  const p = useSpring(scrollYProgress, { stiffness: 70, damping: 26, mass: 0.3 });

  /* The scene drifts slowly; the word travels further and faster, so it climbs
     out from behind the figure rather than the whole picture sliding. */
  const sceneY = useTransform(p, [0, 1], ["0%", "14%"]);
  const sceneScale = useTransform(p, [0, 1], [1, 1.08]);
  const wordY = useTransform(p, [0, 1], ["26%", "-22%"]);
  const wordOpacity = useTransform(p, [0, 0.12, 0.9, 1], [0, 1, 1, 0.35]);

  const still = Boolean(reduced);

  return (
    <div
      ref={ref}
      className="relative h-[78svh] min-h-[30rem] w-full overflow-hidden bg-void sm:h-[88svh]"
    >
      {/* Background — carries the figure already */}
      <motion.div
        aria-hidden="true"
        style={still ? undefined : { y: sceneY, scale: sceneScale }}
        className="absolute inset-0"
      >
        <Image
          src="/about-header/background.jpg"
          alt=""
          fill
          priority
          sizes="100vw"
          className="object-cover object-center"
        />
      </motion.div>

      {/* The word, between the scene and the cut-out figure */}
      <motion.div
        aria-hidden="true"
        style={still ? { opacity: 1 } : { y: wordY, opacity: wordOpacity }}
        className="absolute inset-0"
      >
        <Image
          src="/about-header/planet-word.png"
          alt=""
          fill
          priority
          sizes="100vw"
          className="object-cover object-center"
        />
      </motion.div>

      {/* The same figure, cut out, so the word passes behind it */}
      <motion.div
        aria-hidden="true"
        style={still ? undefined : { y: sceneY, scale: sceneScale }}
        className="absolute inset-0"
      >
        <Image
          src="/about-header/astronaut.png"
          alt=""
          fill
          priority
          sizes="100vw"
          className="object-cover object-center"
        />
      </motion.div>

      {/* Floor fade into the section below */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-void via-void/70 to-transparent"
      />

      {/* The scene is decorative; the page's real heading lives below it. */}
      <h1 className="sr-only">About Planet</h1>
    </div>
  );
}
