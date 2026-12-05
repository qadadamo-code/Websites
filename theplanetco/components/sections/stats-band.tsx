import { stats } from "@/content/about";
import { Counter } from "@/components/animations/counter";
import { Reveal } from "@/components/animations/reveal";
import { PlaceholderTag } from "@/components/ui/chip";
import { cn } from "@/lib/utils";

export function StatsBand({ tone = "light" }: { tone?: "dark" | "light" }) {
  const isDark = tone === "dark";

  return (
    <section
      className={cn(
        "py-16 sm:py-20",
        isDark ? "surface-deep grain" : "surface-stratus",
      )}
      aria-label="Planet in numbers"
    >
      <ul className="mx-auto grid max-w-[var(--container-wide)] gap-x-6 gap-y-10 px-5 sm:grid-cols-2 sm:px-8 lg:grid-cols-4">
        {stats.map((stat, i) => (
          <li key={stat.label}>
            <Reveal delay={i * 70} className="flex flex-col gap-2">
              <span className="flex items-start gap-2">
                <Counter
                  value={stat.value}
                  className={cn(
                    "t-display text-[clamp(2.25rem,1.6rem+2.4vw,3.25rem)] leading-none",
                    isDark ? "text-white" : "text-ink",
                  )}
                />
                {stat.isPlaceholder && <PlaceholderTag className="mt-1" />}
              </span>
              <span className={cn("t-mono", isDark ? "text-signal" : "text-nebula")}>
                {stat.label}
              </span>
            </Reveal>
          </li>
        ))}
      </ul>
    </section>
  );
}
