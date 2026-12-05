"use client";

import { useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { TeamMember } from "@/types";
import { cn } from "@/lib/utils";

/**
 * Team carousel — three cards, the centre one lit.
 *
 * Follows the reference's featured-card pattern: the active card is raised,
 * glows and carries full contrast, while its neighbours sit back dimmed and
 * partially clipped. Neighbours are `aria-hidden` and untabbable, so the
 * decorative peek never becomes a screen-reader or keyboard trap.
 *
 * Each card shows a member's portrait where one has been exported, and their
 * initials otherwise. No portrait is invented for a named colleague.
 */
export function TeamCarousel({ members }: { members: TeamMember[] }) {
  const [active, setActive] = useState(0);
  const count = members.length;

  const go = (dir: -1 | 1) => setActive((i) => (i + dir + count) % count);

  // Indices of the three visible cards, centre first in the DOM for focus order.
  const prev = (active - 1 + count) % count;
  const next = (active + 1) % count;

  return (
    <div className="relative">
      {/* Glow behind the featured card */}
      <div
        aria-hidden="true"
        className="glow-source anim-glow"
        style={{
          width: "46%",
          height: "78%",
          left: "50%",
          top: "54%",
          transform: "translate(-50%,-50%)",
        }}
      />

      <div className="relative z-10 grid items-center gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.18fr)_minmax(0,1fr)]">
        <TeamCard member={members[prev]} variant="side" className="hidden lg:flex" />
        <TeamCard member={members[active]} variant="featured" />
        <TeamCard member={members[next]} variant="side" className="hidden lg:flex" />
      </div>

      {/* Controls */}
      <div className="relative z-20 mt-8 flex items-center justify-center gap-3 lg:mt-0">
        <button
          type="button"
          onClick={() => go(-1)}
          aria-label="Previous team member"
          className="grid h-11 w-11 place-items-center rounded-full border border-white/15 bg-white/8 text-white backdrop-blur transition-colors duration-200 hover:border-signal/60 hover:bg-white/12 lg:absolute lg:left-0 lg:top-1/2 lg:-translate-y-1/2"
        >
          <ChevronLeft size={17} strokeWidth={1.75} />
        </button>

        {/* Position indicator, also the accessible status for the control pair */}
        <p className="t-mono text-text-dim lg:hidden" role="status" aria-live="polite">
          {active + 1} / {count}
        </p>

        <button
          type="button"
          onClick={() => go(1)}
          aria-label="Next team member"
          className="grid h-11 w-11 place-items-center rounded-full border border-white/15 bg-white/8 text-white backdrop-blur transition-colors duration-200 hover:border-signal/60 hover:bg-white/12 lg:absolute lg:right-0 lg:top-1/2 lg:-translate-y-1/2"
        >
          <ChevronRight size={17} strokeWidth={1.75} />
        </button>
      </div>

      {/* Dots — desktop position readout */}
      <div className="mt-8 hidden justify-center gap-2 lg:flex">
        {members.map((member, i) => (
          <button
            key={member.name}
            type="button"
            onClick={() => setActive(i)}
            aria-label={`Show ${member.name}, ${member.role}`}
            aria-current={i === active ? "true" : undefined}
            className={cn(
              "h-1.5 rounded-full transition-all duration-300 ease-[var(--ease-gravity)]",
              i === active
                ? "w-6 bg-signal shadow-[0_0_10px_rgba(57,134,211,.9)]"
                : "w-1.5 bg-white/25 hover:bg-white/45",
            )}
          />
        ))}
      </div>
    </div>
  );
}

/** "Youstina Kamel" -> "YK". Falls back to one letter for a single-word name. */
function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase();
}

function TeamCard({
  member,
  variant,
  className,
}: {
  member: TeamMember;
  variant: "featured" | "side";
  className?: string;
}) {
  const featured = variant === "featured";

  return (
    <article
      aria-hidden={!featured}
      className={cn(
        "relative flex flex-col items-center gap-4 rounded-[var(--radius-glass-sm)] p-7 text-center transition-all duration-500 ease-[var(--ease-gravity)] sm:rounded-[var(--radius-glass)] sm:p-9",
        featured
          ? "z-10 border border-white/16 bg-white/[0.07] shadow-[0_34px_90px_-32px_rgba(0,0,0,.9),inset_0_1px_0_rgba(255,255,255,.3)] backdrop-blur-2xl"
          : "scale-[0.94] border border-white/8 bg-white/[0.03] opacity-45 backdrop-blur-xl",
        className,
      )}
    >
      {/* Channel chips */}
      <div className="flex items-center gap-2">
        {["01", "02", "03"].map((slot) => (
          <span
            key={slot}
            aria-hidden="true"
            className={cn(
              "grid h-8 w-8 place-items-center rounded-full border text-[0.5625rem]",
              featured
                ? "border-white/14 bg-white/6 text-text-dim"
                : "border-white/8 bg-white/4 text-text-dim/60",
            )}
          >
            {slot}
          </span>
        ))}
      </div>

      {/* Portrait, or initials until one is exported */}
      <span
        className={cn(
          "relative grid h-16 w-16 place-items-center overflow-hidden rounded-full border",
          featured
            ? "border-ionosphere/25 bg-gradient-to-br from-[#26306a] to-[#0a0f2b]"
            : "border-white/10 bg-gradient-to-br from-[#1a2150] to-[#080c22]",
        )}
      >
        {member.photo ? (
          <Image
            src={member.photo}
            alt={`${member.name}, ${member.role}`}
            fill
            sizes="64px"
            className="object-cover"
          />
        ) : (
          <span className="t-display text-[1.0625rem] text-white/80">{initials(member.name)}</span>
        )}
      </span>

      <div className="flex flex-col gap-1">
        <h3 className="text-body font-semibold text-white">{member.name}</h3>
        <p className="t-mono text-signal">{member.department}</p>
      </div>

      {member.log && (
        <p
          className={cn(
            "max-w-[34ch] text-body-sm leading-relaxed",
            featured ? "text-text-on-dark/80" : "text-text-dim",
          )}
        >
          {member.log}
        </p>
      )}

      {/* Stat pills */}
      <div className="mt-1 flex flex-wrap items-center justify-center gap-2 border-t border-white/8 pt-5">
        <span className="rounded-full border border-white/12 bg-white/5 px-3 py-1.5 text-[0.6875rem] text-text-dim">
          <span className="font-semibold text-white">{member.role}</span>
        </span>
      </div>
    </article>
  );
}
