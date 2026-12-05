"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from "framer-motion";

/**
 * Hero gallery — the studio's work orbiting the astronaut.
 *
 * Adapted from a scroll-morph hero. Two things in the original had to change
 * before it could sit on a real page:
 *
 *  · It captured `wheel` and `touchmove` and called `preventDefault()`, driving
 *    a virtual scroll of its own. On a landing page that traps the visitor —
 *    the page cannot scroll past the hero. This reads the page's real scroll
 *    instead, so the ring reacts while the page behaves normally.
 *  · It re-rendered every card on every animation frame by pushing spring
 *    values through `useState`. Here each card derives its own transform from
 *    the shared motion value, so the ring animates without React re-rendering.
 *
 * The ring sits at the astronaut's depth, behind the glass panel, so it never
 * intercepts clicks meant for the hero's buttons. Cards outside the panel stay
 * reachable, and each links to that client's work.
 */

export interface GalleryItem {
  src: string;
  href: string;
  client: string;
}

export function HeroGallery({ items }: { items: GalleryItem[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const [radius, setRadius] = useState(0);

  /* Radius is bounded by the height as well as the width. Sizing on width
     alone pushed the topmost card above the section and under the floating nav
     — the ring has to fit the shorter axis, not the wider one. */
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const { width, height } = el.getBoundingClientRect();
      setRadius(Math.min(width * 0.38, height * 0.34, 340));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start start", "end start"],
  });
  const progress = useSpring(scrollYProgress, { stiffness: 60, damping: 22, mass: 0.4 });

  return (
    <div
      ref={ref}
      aria-hidden={reduced ? "true" : undefined}
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
    >
      {/* Centred on the astronaut rather than the section: the figure sits high
          in the band, so a ring on the true centre hung too low. */}
      <div className="absolute left-1/2 top-[46%] h-0 w-0">
        {items.map((item, i) => (
          <Card
            key={item.src}
            item={item}
            index={i}
            total={items.length}
            radius={radius}
            progress={progress}
            reduced={Boolean(reduced)}
          />
        ))}
      </div>
    </div>
  );
}

function Card({
  item,
  index,
  total,
  radius,
  progress,
  reduced,
}: {
  item: GalleryItem;
  index: number;
  total: number;
  radius: number;
  progress: MotionValue<number>;
  reduced: boolean;
}) {
  // Start at the top and run clockwise, so the first card sits above the figure.
  const angle = (index / total) * Math.PI * 2 - Math.PI / 2;

  /* Scrolling opens the ring outward and turns it a little — enough to feel
     alive without the cards racing past the copy. */
  const x = useTransform(progress, (p) => Math.cos(angle + p * 0.5) * radius * (1 + p * 0.42));
  const y = useTransform(progress, (p) => Math.sin(angle + p * 0.5) * radius * (1 + p * 0.42));
  const scale = useTransform(progress, [0, 1], [1, 1.16]);
  const fade = useTransform(progress, [0, 0.75, 1], [1, 1, 0]);

  const style = reduced
    ? {
        x: Math.cos(angle) * radius,
        y: Math.sin(angle) * radius,
      }
    : { x, y, scale, opacity: fade };

  return (
    <motion.div
      className="absolute -ml-[2.25rem] -mt-[3rem] h-24 w-18 sm:-ml-[2.75rem] sm:-mt-[3.5rem] sm:h-28 sm:w-[5.5rem]"
      style={style}
      /* One-shot entrance only. Anything per-frame lives in the motion values
         above, which never touch React state. */
      initial={reduced ? false : { opacity: 0, scale: 0.6 }}
      animate={reduced ? undefined : { opacity: 1, scale: 1 }}
      transition={{ delay: 0.25 + index * 0.045, duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
    >
      <Link
        href={item.href}
        tabIndex={-1}
        aria-hidden="true"
        className="pointer-events-auto group block h-full w-full overflow-hidden rounded-xl border border-white/60 bg-white shadow-[0_12px_30px_-14px_rgba(18,21,58,.45)] transition-transform duration-300 ease-[var(--ease-gravity)] hover:scale-105"
      >
        <Image
          src={item.src}
          alt=""
          width={160}
          height={214}
          loading="lazy"
          sizes="88px"
          className="h-full w-full object-cover"
        />
      </Link>
    </motion.div>
  );
}
