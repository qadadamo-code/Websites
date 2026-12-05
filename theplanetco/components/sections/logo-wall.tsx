import Image from "next/image";
import Link from "next/link";
import { clients } from "@/content/clients";
import { brandCount } from "@/content/about";
import { cn } from "@/lib/utils";
import { clientHref } from "@/lib/client-links";

/**
 * Client logo wall — a continuous marquee in two counter-running rows.
 * Duplicated once so the translate(-50%) loop is seamless; the copy is hidden
 * from assistive technology.
 */
export function LogoWall({
  tone = "light",
  title = "Trusted by",
}: {
  tone?: "dark" | "light";
  title?: string;
}) {
  const isDark = tone === "dark";
  const half = Math.ceil(clients.length / 2);
  const rows = [clients.slice(0, half), clients.slice(half)];

  return (
    <section
      className={cn(
        "relative overflow-hidden py-16 sm:py-20",
        isDark ? "surface-deep grain" : "surface-stratus",
      )}
      aria-label="Selected clients"
    >
      <div className="relative z-10 mx-auto mb-10 max-w-[var(--container-wide)] px-5 sm:px-8">
        <p
          className={cn(
            "t-mono flex items-center gap-2.5",
            isDark ? "text-signal" : "text-nebula",
          )}
        >
          <span className="dot !h-1.5 !w-1.5" aria-hidden="true" />
          {title} — {clients.length} of {brandCount}
        </p>
      </div>

      <div className="marquee-mask relative z-10 flex flex-col gap-4">
        {rows.map((row, rowIndex) => (
          <div key={rowIndex} className="flex w-max">
            {[0, 1].map((copy) => (
              <ul
                key={copy}
                aria-hidden={copy === 1 ? "true" : undefined}
                className={cn(
                  "flex w-max shrink-0 items-center gap-4 pr-4",
                  rowIndex === 0 ? "anim-marquee" : "anim-marquee-slow",
                )}
                style={rowIndex === 1 ? { animationDirection: "reverse" } : undefined}
              >
                {row.map((client) => (
                  <li key={client.name} className="shrink-0">
                    {/* The duplicated marquee copy is hidden from assistive
                        tech and must not be reachable by keyboard either. */}
                    {client.cover ? (
                      /* A cover fills its tile edge to edge. The tile takes the
                         cover's own 4:3 width rather than the 2:1 logo tile,
                         because cropping to 2:1 would slice the top and bottom
                         off artwork whose logo sits in the middle. A marquee row
                         is a flex line, so a wider tile costs nothing.
                         Note the dark variant only dims — the `brightness-0
                         invert` used on logos would flatten a cover to a
                         silhouette. */
                      <Link
                        href={clientHref(client.logo)}
                        tabIndex={copy === 1 ? -1 : undefined}
                        aria-label={`${client.name} — view profile`}
                        className={cn(
                          "group block h-20 overflow-hidden rounded-[var(--radius-card)] border transition-colors duration-300 sm:h-24",
                          isDark
                            ? "border-[var(--line-soft)] hover:border-signal/40"
                            : "border-[var(--line-light)] hover:border-signal/30",
                        )}
                      >
                        <Image
                          src={client.cover}
                          alt={`${client.name} brand cover`}
                          width={830}
                          height={620}
                          loading="lazy"
                          className={cn(
                            "h-full w-auto max-w-none object-cover transition-all duration-300",
                            isDark
                              ? "opacity-80 group-hover:opacity-100"
                              : "opacity-75 grayscale group-hover:opacity-100 group-hover:grayscale-0",
                          )}
                        />
                      </Link>
                    ) : (
                      <Link
                        href={clientHref(client.logo)}
                        tabIndex={copy === 1 ? -1 : undefined}
                        aria-label={`${client.name} — view profile`}
                        className={cn(
                          "group grid h-20 w-40 place-items-center rounded-[var(--radius-card)] border px-6 transition-colors duration-300 sm:h-24 sm:w-48",
                          isDark
                            ? "border-[var(--line-soft)] bg-white/[0.04] hover:border-signal/40"
                            : "border-[var(--line-light)] bg-white hover:border-signal/30",
                        )}
                      >
                        <Image
                          src={client.logo}
                          alt={`${client.name} logo`}
                          width={132}
                          height={44}
                          loading="lazy"
                          style={{ width: "auto", height: "auto" }}
                          className={cn(
                            "max-h-11 max-w-full object-contain transition-all duration-300",
                            isDark
                              ? "opacity-70 brightness-0 invert group-hover:opacity-100"
                              : "opacity-75 grayscale group-hover:opacity-100 group-hover:grayscale-0",
                          )}
                        />
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}
