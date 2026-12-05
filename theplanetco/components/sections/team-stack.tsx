"use client";

import Image from "next/image";
import type { TeamMember } from "@/types";
import { CardStack, type CardStackItem } from "@/components/ui/card-stack";

/**
 * The team, as a fanned card stack.
 *
 * Replaces the three-card carousel, which showed one member at a time and grew
 * a row of 24 dots once the real roster arrived. The stack shows the
 * neighbours, so the team reads as a group rather than a slideshow.
 *
 * A member without a portrait falls back to their initials — Planet supplied 23
 * photographs for 24 people, and no face is invented for the one who is missing.
 */

interface TeamCard extends CardStackItem {
  member: TeamMember;
}

/** "Youstina Kamel" -> "YK". One letter for a single-word name. */
function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase();
}

export function TeamStack({ members }: { members: TeamMember[] }) {
  const items: TeamCard[] = members.map((member, i) => ({
    id: `${member.name}-${i}`,
    title: member.name,
    description: member.role,
    imageSrc: member.photo,
    member,
  }));

  return (
    <CardStack
      items={items}
      label="Team members"
      cardWidth={264}
      cardHeight={344}
      maxVisible={5}
      overlap={0.42}
      spreadDeg={30}
      autoAdvance
      intervalMs={3600}
      renderCard={(item) => <TeamFace item={item} />}
    />
  );
}

function TeamFace({ item }: { item: TeamCard }) {
  const { member } = item;

  return (
    <div className="relative h-full w-full bg-[#0e1238]">
      {member.photo ? (
        <Image
          src={member.photo}
          alt={`${member.name}, ${member.role}`}
          fill
          sizes="264px"
          draggable={false}
          className="object-cover"
        />
      ) : (
        <span className="grid h-full w-full place-items-center">
          <span className="t-display text-[2rem] text-white/70">
            {initials(member.name)}
          </span>
        </span>
      )}

      {/* Floor wash so the name stays legible over any portrait */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-void via-void/45 to-transparent"
      />

      <div className="relative z-10 flex h-full flex-col justify-end gap-1 p-5">
        <p className="t-mono text-signal">{member.department}</p>
        <h3 className="text-body font-semibold leading-tight text-white">{member.name}</h3>
        <p className="text-body-sm leading-snug text-text-on-dark/80">{member.role}</p>
      </div>
    </div>
  );
}
