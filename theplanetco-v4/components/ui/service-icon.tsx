import {
  Compass,
  Orbit,
  Layers,
  Megaphone,
  Clapperboard,
  Monitor,
  TrendingUp,
  Handshake,
  GraduationCap,
  KanbanSquare,
  Bot,
  Smartphone,
} from "lucide-react";
import type { IconName } from "@/types";

const icons = {
  compass: Compass,
  orbit: Orbit,
  layers: Layers,
  megaphone: Megaphone,
  clapperboard: Clapperboard,
  monitor: Monitor,
  trending: TrendingUp,
  handshake: Handshake,
  graduation: GraduationCap,
  pipeline: KanbanSquare,
  bot: Bot,
  smartphone: Smartphone,
} as const;

/** Line icons — 1.5px stroke on a 24px grid, per the bespoke icon rules. */
export function ServiceIcon({
  name,
  size = 22,
  className,
}: {
  name: IconName;
  size?: number;
  className?: string;
}) {
  const Icon = icons[name];
  return <Icon size={size} strokeWidth={1.5} className={className} aria-hidden="true" />;
}
